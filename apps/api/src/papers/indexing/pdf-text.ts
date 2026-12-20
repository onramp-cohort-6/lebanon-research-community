import { execFile } from 'child_process';
import { pathToFileURL } from 'url';

// Reads a PDF's text page by page with pdf-parse (Mozilla's PDF.js inside),
// and its title for a draft (task-20, ARCHITECTURE.md Decision Log).

export interface PdfText {
  pages: string[];
  title: string | null;
}

/** Below this many characters, a PDF has no real text layer (a scan). */
export const MIN_TEXT_CHARS = 200;

interface TextItem {
  str: string;
  transform: number[]; // [a, b, c, d, x, y]: d is the height of upright text
}

/**
 * The title: the PDF's own Title field, else the largest upright text on the
 * first page (arXiv's sideways margin stamp is left out), else null, so the
 * paper stays "Untitled".
 */
export function pickTitle(
  metadataTitle: string | null | undefined,
  firstPageItems: TextItem[],
): string | null {
  const own = metadataTitle?.trim();
  // Some tools write a file name or "untitled" there, which is no title
  if (
    own &&
    own.length >= 4 &&
    !/^(untitled|microsoft word|.*\.(pdf|docx?|tex))/i.test(own)
  )
    return own.slice(0, 300);

  const upright = firstPageItems.filter(
    (item) =>
      item.str.trim() &&
      Math.abs(item.transform[1] ?? 0) < 0.01 &&
      Math.abs(item.transform[2] ?? 0) < 0.01,
  );
  if (upright.length === 0) return null;
  const size = (item: TextItem) => Math.abs(item.transform[3] ?? 0);
  // A loop, not Math.max(...): a page can hold more items than a call takes
  const largest = upright.reduce((max, item) => Math.max(max, size(item)), 0);
  const title = upright
    .filter((item) => size(item) >= largest - 0.5)
    .map((item) => item.str.trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return title.length >= 4 ? title.slice(0, 300) : null;
}

/** A PDF that takes longer than this to read is given up on. */
export const READ_TIMEOUT_MS = 60_000;
/**
 * The child's JavaScript heap (MB). This is V8's heap only: buffers outside
 * it are not counted, so the real bounds are the input size (50 MB at most,
 * MAX_PAPER_PDF_BYTES), the output buffer and the timeout. A hard cap on the
 * whole process needs the container's memory limit.
 */
const READ_HEAP_MB = 512;
/** The JSON answer follows this line, so a stray warning on stdout is skipped. */
export const RESULT_MARKER = '--CEDAR-PDF-RESULT--';

// Runs in its own Node process: reads the PDF from stdin, prints JSON.
// PDF.js is an ES module that loads its worker with a dynamic import, which
// a CommonJS app under Jest cannot do; a child process can. It also keeps an
// untrusted file away from the API (review of #48): the child gets no
// environment (no database URL, keys or credentials), and Node's permission
// model lets it read only node_modules and start no process, so even a
// PDF.js exploit finds nothing to take. A PDF that hangs is killed.
function childScript(pdfParseUrl: string): string {
  return [
    `const { PDFParse } = await import(${JSON.stringify(pdfParseUrl)});`,
    'const chunks = []; for await (const c of process.stdin) chunks.push(c);',
    // verbosity 0: PDF.js prints font warnings on many real papers
    'const parser = new PDFParse({ data: new Uint8Array(Buffer.concat(chunks)), verbosity: 0 });',
    'try {',
    '  const info = await parser.getInfo();',
    '  const text = await parser.getText();',
    '  const doc = await parser.load();',
    '  const content = await (await doc.getPage(1)).getTextContent();',
    '  const items = content.items.filter((i) => "str" in i).map((i) => ({ str: i.str, transform: i.transform }));',
    `  process.stdout.write("\\n${RESULT_MARKER}\\n" + JSON.stringify({ title: info.info?.Title ?? null, pages: text.pages.map((p) => p.text), items }));`,
    '} finally { await parser.destroy(); }',
  ].join('\n');
}

/**
 * The child's whole environment: PATH, and SystemRoot, which Windows needs
 * to start a process. Nothing else: no database URL, AI key or bucket key.
 */
export function childEnv(
  env: Record<string, string | undefined>,
): Record<string, string> {
  return {
    PATH: env.PATH ?? '',
    ...(env.SystemRoot ? { SystemRoot: env.SystemRoot } : {}),
  };
}

/** The JSON after the marker; anything else on stdout is ignored. */
export function parseChildOutput(stdout: string): {
  title: string | null;
  pages: string[];
  items: TextItem[];
} {
  const at = stdout.lastIndexOf(RESULT_MARKER);
  if (at < 0)
    throw new Error('Could not read the PDF: no result from the reader');
  try {
    return JSON.parse(stdout.slice(at + RESULT_MARKER.length)) as {
      title: string | null;
      pages: string[];
      items: TextItem[];
    };
  } catch {
    throw new Error(
      'Could not read the PDF: the reader gave an unreadable result',
    );
  }
}

/** The text of every page, and the title. Throws on a file that is no PDF. */
export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  // pdf-parse's ES module build, found from here so the child uses the same copy
  const resolved = require.resolve('pdf-parse');
  const entry = resolved.replace(
    /dist[\\/]pdf-parse[\\/]cjs[\\/]index\.cjs$/,
    'dist/pdf-parse/esm/index.js',
  );
  // The node_modules folder holding pdf-parse, pdfjs-dist and the canvas addon
  const modules = resolved.slice(
    0,
    resolved.lastIndexOf('node_modules') + 'node_modules'.length,
  );
  const output = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      reject(
        new Error(`Could not read the PDF: ${reason.trim().slice(0, 300)}`),
      );
    };
    const child = execFile(
      process.execPath,
      [
        `--max-old-space-size=${READ_HEAP_MB}`,
        '--permission',
        `--allow-fs-read=${modules.replace(/\\/g, '/')}/*`,
        // PDF.js needs the canvas addon for DOMMatrix; it loads from node_modules only
        '--allow-addons',
        '--no-warnings',
        '--input-type=module',
        '-e',
        childScript(pathToFileURL(entry).href),
      ],
      {
        timeout: READ_TIMEOUT_MS,
        maxBuffer: 64 * 1024 * 1024,
        encoding: 'utf8',
        // execFile wants ProcessEnv, which this repo extends with its own
        // required variables: a smaller environment is the point here
        env: childEnv(process.env) as NodeJS.ProcessEnv,
      },
      (error, stdout, stderr) => {
        if (error) {
          fail(
            error.killed
              ? `reading the PDF took longer than ${READ_TIMEOUT_MS / 1000} s`
              : (stderr.split('\n').find((l) => /Error|Exception/.test(l)) ??
                  error.message),
          );
        } else if (!settled) {
          settled = true;
          resolve(stdout);
        }
      },
    );
    // A child that dies before reading the whole file breaks the pipe
    // (EPIPE): that is this PDF failing, never the API crashing
    child.stdin?.on('error', (error) => fail(error.message));
    child.stdin?.end(Buffer.from(bytes));
  });
  const parsed = parseChildOutput(output);
  return { pages: parsed.pages, title: pickTitle(parsed.title, parsed.items) };
}

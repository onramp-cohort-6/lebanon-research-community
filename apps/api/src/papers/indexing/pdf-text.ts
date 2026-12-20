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
  const largest = Math.max(...upright.map(size));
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
/** The child process may use at most this much memory (MB). */
const READ_MEMORY_MB = 512;

// Runs in its own Node process: reads the PDF from stdin, prints JSON.
// PDF.js is an ES module that loads its worker with a dynamic import, which
// a CommonJS app under Jest cannot do; a child process can. It also keeps an
// untrusted file away from the API: a PDF that hangs or eats memory kills
// only the child.
function childScript(pdfParseUrl: string): string {
  return [
    `const { PDFParse } = await import(${JSON.stringify(pdfParseUrl)});`,
    'const chunks = []; for await (const c of process.stdin) chunks.push(c);',
    'const parser = new PDFParse({ data: new Uint8Array(Buffer.concat(chunks)) });',
    'try {',
    '  const info = await parser.getInfo();',
    '  const text = await parser.getText();',
    '  const doc = await parser.load();',
    '  const content = await (await doc.getPage(1)).getTextContent();',
    '  const items = content.items.filter((i) => "str" in i).map((i) => ({ str: i.str, transform: i.transform }));',
    '  process.stdout.write(JSON.stringify({ title: info.info?.Title ?? null, pages: text.pages.map((p) => p.text), items }));',
    '} finally { await parser.destroy(); }',
  ].join('\n');
}

/** The text of every page, and the title. Throws on a file that is no PDF. */
export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  // pdf-parse's ES module build, found from here so the child uses the same copy
  const entry = require
    .resolve('pdf-parse')
    .replace(
      /dist[\\/]pdf-parse[\\/]cjs[\\/]index\.cjs$/,
      'dist/pdf-parse/esm/index.js',
    );
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile(
      process.execPath,
      [
        `--max-old-space-size=${READ_MEMORY_MB}`,
        '--input-type=module',
        '-e',
        childScript(pathToFileURL(entry).href),
      ],
      {
        timeout: READ_TIMEOUT_MS,
        maxBuffer: 64 * 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        if (error) {
          const reason = error.killed
            ? `reading the PDF took longer than ${READ_TIMEOUT_MS / 1000} s`
            : (stderr.split('\n').find((l) => /Error|Exception/.test(l)) ??
              error.message);
          reject(
            new Error(`Could not read the PDF: ${reason.trim().slice(0, 300)}`),
          );
        } else resolve(stdout);
      },
    );
    child.stdin?.end(Buffer.from(bytes));
  });
  const parsed = JSON.parse(output) as {
    title: string | null;
    pages: string[];
    items: TextItem[];
  };
  return { pages: parsed.pages, title: pickTitle(parsed.title, parsed.items) };
}

import {
  childEnv,
  parseChildOutput,
  pickTitle,
  readPdf,
  RESULT_MARKER,
} from './pdf-text';
import { buildPdf } from './test-pdf';

// These tests parse real PDFs: under a full parallel run they can pass Jest's 5 s default (task-89)
jest.setTimeout(30_000);

const upright = (str: string, size: number) => ({
  str,
  transform: [size, 0, 0, size, 56, 700],
});

describe('pickTitle', () => {
  it("takes the PDF's own title field first", () => {
    expect(pickTitle('A Study of Cedar Trees', [upright('Other', 20)])).toBe(
      'A Study of Cedar Trees',
    );
  });

  it('ignores a file name in the title field and takes the largest text', () => {
    expect(
      pickTitle('draft_v3.docx', [
        upright('Provided proper attribution is provided', 9),
        upright('Attention Is All', 17),
        upright('You Need', 17),
        upright('Ashish Vaswani', 11),
      ]),
    ).toBe('Attention Is All You Need');
  });

  it("leaves out sideways text such as arXiv's margin stamp", () => {
    const stamp = {
      str: 'arXiv:1706.03762v7',
      transform: [0, 20, -20, 0, 10, 300],
    };
    expect(pickTitle(null, [stamp, upright('Real Title', 17)])).toBe(
      'Real Title',
    );
  });

  it('gives null when there is nothing to use, so the draft stays Untitled', () => {
    expect(pickTitle('', [])).toBeNull();
  });
});

describe('readPdf', () => {
  it('reads every page and the title from a real PDF', async () => {
    const pdf = buildPdf([
      [
        { text: 'Cedar Growth in Mount Lebanon', size: 20 },
        { text: 'Abstract' },
        { text: 'We measure how fast cedars grow.' },
      ],
      [{ text: '1 Introduction' }, { text: 'Cedars are slow.' }],
    ]);

    const result = await readPdf(pdf);

    expect(result.title).toBe('Cedar Growth in Mount Lebanon');
    expect(result.pages).toHaveLength(2);
    expect(result.pages[1]).toContain('Cedars are slow.');
  });

  it('refuses a file that is not a PDF', async () => {
    await expect(
      readPdf(new Uint8Array(Buffer.from('not a pdf at all'))),
    ).rejects.toThrow(/Could not read the PDF/);
  });
});

describe('the PDF reader process', () => {
  it('gets none of the API secrets', () => {
    // Made-up values: only the names matter
    const env = childEnv({
      PATH: '/usr/bin',
      DATABASE_URL: 'made-up',
      GEMINI_API_KEY: 'made-up',
      S3_SECRET_ACCESS_KEY: 'made-up',
    });

    expect(env).toEqual({ PATH: '/usr/bin' });
  });

  it('skips warnings PDF.js prints before the result', () => {
    const stdout = `Warning: TT: undefined function: 32\n${RESULT_MARKER}\n{"title":null,"pages":["text"],"items":[]}`;

    expect(parseChildOutput(stdout)).toEqual({
      title: null,
      pages: ['text'],
      items: [],
    });
  });

  it('turns a missing or broken result into "Could not read the PDF"', () => {
    expect(() => parseChildOutput('Warning: only noise')).toThrow(
      /Could not read the PDF/,
    );
    expect(() => parseChildOutput(`${RESULT_MARKER}\n{"title":`)).toThrow(
      /Could not read the PDF/,
    );
  });
});

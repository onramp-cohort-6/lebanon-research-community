import { chunkSections, toSections, type ReaderSection } from './paper-text';

const para = (words: number, word = 'word') =>
  Array.from({ length: words }, () => word).join(' ') + '.';

describe('toSections', () => {
  it('splits numbered and named headings into sections with paragraph ids', () => {
    const pages = [
      [
        'Attention Is All You Need',
        'Ashish Vaswani',
        'Abstract',
        'The dominant sequence transduction models are based on recurrent networks.',
        '1 Introduction',
        'Recurrent neural networks have been firmly established as the state of the art.',
        '3.2 Attention',
        'An attention function maps a query to an output.',
      ].join('\n'),
    ];

    const sections = toSections(pages);

    expect(sections.map((s) => [s.number, s.heading])).toEqual([
      ['', ''],
      ['', 'Abstract'],
      ['1', 'Introduction'],
      ['3.2', 'Attention'],
    ]);
    expect(sections[2]!.paragraphs).toEqual([
      {
        id: 's2p0',
        text: 'Recurrent neural networks have been firmly established as the state of the art.',
      },
    ]);
  });

  it('joins wrapped lines into one paragraph and mends hyphenated words', () => {
    const pages = [
      '1 Method\nWe train the model on eight GPUs for twelve hours in to-\ntal, using the Adam optimizer.\nA second paragraph starts here.',
    ];

    // No front matter: the text opens with a heading
    const [method] = toSections(pages);

    expect(method!.paragraphs.map((p) => p.text)).toEqual([
      'We train the model on eight GPUs for twelve hours in total, using the Adam optimizer.',
      'A second paragraph starts here.',
    ]);
  });

  it('marks the references so they are shown but not indexed', () => {
    const sections = toSections([
      '1 Results\nIt works.\nReferences\n[1] A. Author. A paper. 2017.',
    ]);

    expect(sections.map((s) => [s.heading, s.isReferences])).toEqual([
      ['Results', false],
      ['References', true],
    ]);
  });
});

describe('chunkSections', () => {
  it('ends a sentence only at punctuation followed by a space', () => {
    // Found by the e2e test: "10.5555" was cut in two at its dot
    const chunks = chunkSections(
      [
        section(0, 'Abstract', [
          'Fake title for 10.5555/x. See section 3.2 too.',
        ]),
      ],
      // 25 characters (7 tokens) and 20 (5); together 46 (12), over 8
      { targetTokens: 8, overlapTokens: 0 },
    );

    expect(chunks.map((c) => c.text)).toEqual([
      'Fake title for 10.5555/x.',
      'See section 3.2 too.',
    ]);
  });

  const section = (
    index: number,
    heading: string,
    paragraphs: string[],
  ): ReaderSection => ({
    number: '',
    heading,
    isReferences: false,
    paragraphs: paragraphs.map((text, p) => ({ id: `s${index}p${p}`, text })),
  });

  it('keeps a short section in one chunk', () => {
    const chunks = chunkSections([section(0, 'Abstract', [para(20)])], {
      targetTokens: 800,
      overlapTokens: 100,
    });

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      position: 0,
      sectionHeading: 'Abstract',
      firstParagraphId: 's0p0',
      lastParagraphId: 's0p0',
    });
  });

  it('never lets a chunk cross a section heading', () => {
    const chunks = chunkSections(
      [section(0, 'Intro', [para(10)]), section(1, 'Method', [para(10)])],
      { targetTokens: 800, overlapTokens: 100 },
    );

    expect(chunks.map((c) => c.sectionHeading)).toEqual(['Intro', 'Method']);
    expect(chunks.map((c) => c.position)).toEqual([0, 1]);
  });

  it('splits a long section near the target size, with overlap', () => {
    // 12 sentences of 40 words: 40 x "word" (160) + 39 spaces + "." = 200
    // characters, 50 tokens at 4 characters a token
    const sentences = Array.from({ length: 12 }, () => para(40));
    const chunks = chunkSections([section(0, 'Body', [sentences.join(' ')])], {
      targetTokens: 200,
      overlapTokens: 50,
    });

    // 200 tokens = 800 characters: 3 sentences joined are 602, 4 are 803, so
    // a chunk holds 3; the next repeats the last one (200 characters, 50
    // tokens) and adds 2: sentences 1-3, 3-5, 5-7, 7-9, 9-11, 11-12
    expect(chunks.map((c) => c.text.split('.').length - 1)).toEqual([
      3, 3, 3, 3, 3, 2,
    ]);
    expect(chunks.every((c) => c.tokenCount <= 200)).toBe(true);
  });

  it('leaves the references out', () => {
    const refs = { ...section(1, 'References', [para(5)]), isReferences: true };
    const chunks = chunkSections([section(0, 'Body', [para(5)]), refs], {
      targetTokens: 800,
      overlapTokens: 100,
    });

    expect(chunks.map((c) => c.sectionHeading)).toEqual(['Body']);
  });

  it('splits one very long sentence that alone passes the target', () => {
    const chunks = chunkSections([section(0, 'Body', [para(400)])], {
      targetTokens: 200,
      overlapTokens: 0,
    });

    // 400 words, 2,000 characters, 500 tokens: in pieces of at most 200
    expect(chunks.length).toBe(3);
    expect(chunks.every((c) => c.tokenCount <= 200)).toBe(true);
  });
});

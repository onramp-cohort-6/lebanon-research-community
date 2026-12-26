import {
  chunkSections,
  splitChunk,
  toSections,
  type ReaderSection,
} from './paper-text';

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

describe('toSections, review of #48', () => {
  it('drops page numbers and running headers, so a word split across pages is mended', () => {
    // The same header on all 3 pages and a page number at each foot
    const pages = [
      'Cedar Study 2026\n1 Method\nWe measure to-\n1',
      'Cedar Study 2026\ntal growth.\n2',
      'Cedar Study 2026\n2 Results\nCedars grow slowly.\n3',
    ];

    const sections = toSections(pages);

    expect(
      sections.map((s) => [s.heading, s.paragraphs.map((p) => p.text)]),
    ).toEqual([
      ['Method', ['We measure total growth.']],
      ['Results', ['Cedars grow slowly.']],
    ]);
  });

  it('keeps a wrapped line that starts with a number in its paragraph', () => {
    const pages = [
      [
        '3 Training',
        'For the large model,',
        '8 GPUs were used for training with a',
        'batch size of 32.',
      ].join('\n'),
    ];

    const sections = toSections(pages);

    expect(sections.map((s) => s.heading)).toEqual(['Training']);
    expect(sections[0]!.paragraphs[0]!.text).toBe(
      'For the large model, 8 GPUs were used for training with a batch size of 32.',
    );
  });

  it('finds a heading after a footnote mark, a closing quote or a table row', () => {
    // The lines before three headings the stricter rule lost in two real papers
    const pages = [
      [
        '1 Introduction',
        'the models can be updated as the world changes.1',
        '2 Methods',
        'We call this procedure “Fast Decoding.”',
        '3 Experiments',
        'Self-Attention (restricted) O(r · n · d) O(1) O(n/r)',
        '3.5 Positional Encoding',
        'Text.',
      ].join('\n'),
    ];

    expect(toSections(pages).map((s) => s.heading)).toEqual([
      'Introduction',
      'Methods',
      'Experiments',
      'Positional Encoding',
    ]);
  });

  it('refuses a number that goes back or jumps far ahead', () => {
    const pages = [
      '3 Training\nWe trained it.\n1 Data Sources\nOld text.\n9 Final Notes\nMore text.',
    ];

    expect(toSections(pages).map((s) => s.heading)).toEqual(['Training']);
  });

  it('keeps numbered entries inside the references', () => {
    const pages = [
      '1 Introduction\nText.\nReferences\n1. Smith A\nA cedar study.\n2. Haddad R\nAnother study.',
    ];

    const sections = toSections(pages);

    expect(sections.map((s) => [s.heading, s.isReferences])).toEqual([
      ['Introduction', false],
      ['References', true],
    ]);
    // So none of it is indexed
    expect(chunkSections(sections).map((c) => c.sectionHeading)).toEqual([
      'Introduction',
    ]);
  });
});

describe('chunkSections', () => {
  it('never repeats the last chunk when the overlap leaves no room (review of #48)', () => {
    // Mohamad's case: units of 3, 3 and 7 tokens, target 8, overlap 4.
    // A and B are 12 characters (3 tokens) each, C 28 (7 tokens). A+B is
    // 25 characters (7 tokens); B+C is 41 (11), over 8, so after A+B the
    // overlap B cannot sit beside C: the old code made a chunk of B alone.
    const a = 'Aaaaaaaaaaa.';
    const b = 'Bbbbbbbbbbb.';
    const c = 'Ccccccccccccccccccccccccccc.';
    const chunks = chunkSections([section(0, 'Body', [`${a} ${b} ${c}`])], {
      targetTokens: 8,
      overlapTokens: 4,
    });

    expect(chunks.map((ch) => ch.text)).toEqual([`${a} ${b}`, c]);
  });

  it('cuts a word longer than the target by characters (review of #48)', () => {
    // 40 characters with no space: 10 tokens, over a target of 8 (32 characters)
    const word = 'x'.repeat(40);
    const chunks = chunkSections([section(0, 'Body', [word])], {
      targetTokens: 8,
      overlapTokens: 0,
    });

    expect(chunks.map((ch) => ch.text.length)).toEqual([32, 8]);
    expect(Math.max(...chunks.map((ch) => ch.tokenCount))).toBeLessThanOrEqual(
      8,
    );
  });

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

describe('splitChunk (task-97)', () => {
  const options = { targetTokens: 30, overlapTokens: 10 };
  const paragraphs = Array.from({ length: 12 }, (_, i) => ({
    id: `s1p${i}`,
    // Repeated sentences: matching text alone would label the wrong paragraph
    text: `We thank them. Paragraph ${i} has its own claim here. It is short.`,
  }));
  const sections: ReaderSection[] = [
    { number: '1', heading: 'Results', isReferences: false, paragraphs },
  ];

  it('gives back every paragraph of every chunk, with its own id', () => {
    const chunks = chunkSections(sections, options);
    expect(chunks.length).toBeGreaterThan(3);

    for (const chunk of chunks) {
      const parts = splitChunk(sections, chunk, options)!;
      expect(parts.map((p) => p.text).join(' ')).toBe(chunk.text);
      expect(parts[0]!.id).toBe(chunk.firstParagraphId);
      expect(parts.at(-1)!.id).toBe(chunk.lastParagraphId);
      for (const part of parts) {
        const whole = paragraphs.find((p) => p.id === part.id)!.text;
        expect(whole).toContain(part.text);
      }
    }
  });

  it('is null for a text these paragraphs do not make', () => {
    const [chunk] = chunkSections(sections, options);
    expect(splitChunk(sections, { ...chunk!, text: 'Other text.' })).toBeNull();
    expect(
      splitChunk(sections, { ...chunk!, firstParagraphId: 's9p9' }),
    ).toBeNull();
  });

  it('does not stop at an earlier copy of the same sentences', () => {
    const repeated: ReaderSection[] = [
      {
        number: '1',
        heading: 'Results',
        isReferences: false,
        paragraphs: [
          { id: 's0p0', text: `A. B. ${'x'.repeat(3190)}. A.` },
          { id: 's0p1', text: 'B.' },
        ],
      },
    ];
    const last = chunkSections(repeated).at(-1)!;
    expect(last).toMatchObject({ text: 'A. B.', lastParagraphId: 's0p1' });
    expect(splitChunk(repeated, last)).toEqual([
      { id: 's0p0', text: 'A.' },
      { id: 's0p1', text: 'B.' },
    ]);
  });
});

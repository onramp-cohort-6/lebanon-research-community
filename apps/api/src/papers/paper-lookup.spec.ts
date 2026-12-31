import { HttpPaperLookup, parseArxiv, parseCrossref } from './paper-lookup';

describe('paper lookup parsers', () => {
  it('reads a Crossref work', () => {
    expect(
      parseCrossref({
        DOI: '10.1038/NATURE14539',
        type: 'journal-article',
        title: ['Deep learning'],
        author: [
          { given: 'Yann', family: 'LeCun' },
          { name: 'The Consortium' },
        ],
        issued: { 'date-parts': [[2015, 5, 27]] },
        'container-title': ['Nature'],
        abstract:
          '<jats:p>Deep learning allows <jats:italic>models</jats:italic>.</jats:p>',
        'is-referenced-by-count': 40123,
      }),
    ).toEqual({
      title: 'Deep learning',
      authors: ['Yann LeCun', 'The Consortium'],
      year: 2015,
      venue: 'Nature',
      abstract: 'Deep learning allows models .',
      citationCount: 40123,
      type: 'PUBLISHED_PAPER',
    });
  });

  it('treats a Crossref work with no title as not found', () => {
    expect(parseCrossref({ title: [] })).toBeNull();
  });

  it('reads an arXiv Atom entry', () => {
    const atom = `<feed><entry>
      <title>Attention Is All
        You Need</title>
      <summary> The dominant sequence &amp; transduction models. </summary>
      <published>2017-06-12T17:57:34Z</published>
      <author><name>Ashish Vaswani</name></author>
      <author><name>Noam Shazeer</name></author>
    </entry></feed>`;
    expect(parseArxiv(atom)).toEqual({
      title: 'Attention Is All You Need',
      authors: ['Ashish Vaswani', 'Noam Shazeer'],
      year: 2017,
      venue: 'arXiv',
      abstract: 'The dominant sequence & transduction models.',
      citationCount: null,
      type: 'PREPRINT',
    });
  });

  it('keeps escaped < and > in an arXiv abstract', () => {
    const atom = `<feed><entry>
      <title>A trial</title>
      <summary>Significant at p &lt; 0.05 and n &gt; 100.</summary>
      <published>2020-01-01T00:00:00Z</published>
    </entry></feed>`;
    expect(parseArxiv(atom)?.abstract).toBe(
      'Significant at p < 0.05 and n > 100.',
    );
  });

  it('treats an arXiv answer with no entry, or an Error entry, as not found', () => {
    expect(parseArxiv('<feed></feed>')).toBeNull();
    expect(
      parseArxiv('<feed><entry><title>Error</title></entry></feed>'),
    ).toBeNull();
  });
});

describe('HttpPaperLookup.types', () => {
  it('asks nothing when no DOI can be put in a filter', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockRejectedValue('asked');
    await expect(new HttpPaperLookup().types(['10.1/a,b'])).resolves.toEqual(
      new Map(),
    );
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });
});

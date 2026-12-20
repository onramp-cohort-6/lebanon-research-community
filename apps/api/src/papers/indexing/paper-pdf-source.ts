import { Logger } from '@nestjs/common';
import {
  ARXIV_PDF_URL,
  ARXIV_PDF_TIMEOUT_MS,
  LOOKUP_USER_AGENT,
  MAX_PAPER_PDF_BYTES,
} from '../papers.constants';
import { buildPdf } from './test-pdf';

/**
 * arXiv has no such paper (404 or 410): asking again cannot help, so the
 * paper fails at once instead of after three tries.
 */
export class PdfNotFoundError extends Error {}

/** Where an arXiv paper's full text comes from (task-20, decision Q1 A). */
export interface PaperPdfSource {
  /** The paper's PDF; throws with a reason a member may read. */
  arxivPdf(arxivId: string): Promise<Uint8Array>;
}

/** arXiv's own PDF: free and open, served at arxiv.org/pdf/<id>. */
export class HttpPaperPdfSource implements PaperPdfSource {
  private readonly logger = new Logger(HttpPaperPdfSource.name);

  async arxivPdf(arxivId: string): Promise<Uint8Array> {
    const url = `${ARXIV_PDF_URL}${encodeURIComponent(arxivId)}`;
    const started = Date.now();
    const res = await fetch(url, {
      headers: { 'User-Agent': LOOKUP_USER_AGENT },
      signal: AbortSignal.timeout(ARXIV_PDF_TIMEOUT_MS),
      redirect: 'follow',
    });
    const declared = Number(res.headers.get('content-length') ?? 0);
    this.logger.log(
      `GET ${url}: ${res.status}, ${declared || '?'} bytes declared, ${Date.now() - started} ms`,
    );
    if (res.status === 404 || res.status === 410) {
      throw new PdfNotFoundError(
        `arXiv has no paper with the ID ${arxivId}, so there is no PDF to index.`,
      );
    }
    if (!res.ok) {
      throw new Error(`arXiv did not send the PDF (HTTP ${res.status}).`);
    }
    if (declared > MAX_PAPER_PDF_BYTES) {
      throw new Error('The arXiv PDF is too large to index.');
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > MAX_PAPER_PDF_BYTES) {
      throw new Error('The arXiv PDF is too large to index.');
    }
    // "%PDF": arXiv sometimes answers with an HTML page instead
    if (Buffer.from(bytes.subarray(0, 4)).toString('latin1') !== '%PDF') {
      throw new Error('arXiv sent something that is not a PDF.');
    }
    return bytes;
  }
}

/**
 * Tests never download papers: a small generated PDF stands in. An id
 * starting with "0000." answers like a paper arXiv does not have.
 */
export class FakePaperPdfSource implements PaperPdfSource {
  arxivPdf(arxivId: string): Promise<Uint8Array> {
    if (arxivId.startsWith('0000.')) {
      return Promise.reject(
        new PdfNotFoundError(
          `arXiv has no paper with the ID ${arxivId}, so there is no PDF to index.`,
        ),
      );
    }
    return Promise.resolve(
      buildPdf([
        [
          { text: `Fake arXiv paper ${arxivId}`, size: 18 },
          { text: 'Abstract' },
          { text: 'A fake paper stands in for arXiv in tests, so no test' },
          { text: 'downloads a real paper. It has enough text to be indexed.' },
          { text: '1 Introduction' },
          { text: 'Its sections are short, so each one makes a single chunk.' },
          {
            text: 'A scanned PDF has no text at all; this one has a few lines.',
          },
          { text: '2 Results' },
          { text: 'Chunks keep their section heading and their paragraphs.' },
        ],
      ]),
    );
  }
}

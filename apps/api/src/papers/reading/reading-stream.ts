import type { Response } from 'express';
import type { ReadingOutcome } from './reading.service';

/** How often a waiting stream writes a comment, so no proxy closes it as idle. */
export const KEEP_ALIVE_MS = 15_000;

/**
 * Answers a reading mode as Server-Sent Events (task-22). A cached answer and
 * a live one share one client code path: the cached one is a single `done`
 * event. Called only after the paper and indexing checks passed, so errors
 * before this point are ordinary JSON responses with their status; from here
 * on every failure (a wait that runs out, the monthly quota, a failed
 * generation) is an `error` event. The headers go out at once, so a member
 * waiting for another's answer gets bytes immediately, and a `: keep-alive`
 * comment follows every `keepAliveMs` while the stream is open.
 *
 * If the browser goes away, writing stops; the generation does not: it runs on
 * its own and saves the answer for the next member (ReadingService).
 */
export async function writeReadingStream(
  res: Response,
  outcome: ReadingOutcome,
  keepAliveMs = KEEP_ALIVE_MS,
): Promise<void> {
  // The response's close, not the request's: since Node 16 a request emits
  // `close` once its body is read, which for a GET is at once
  let open = true;
  res.on('close', () => {
    open = false;
  });

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Nginx must not hold the stream back
  res.flushHeaders();

  const send = (event: string, data: unknown) => {
    if (open) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  if (outcome.kind === 'ready') {
    send('done', outcome.summary);
    res.end();
    return;
  }
  const keepAlive = setInterval(() => {
    if (open) res.write(': keep-alive\n\n');
  }, keepAliveMs);
  try {
    for await (const event of outcome.events) {
      if (!open) break; // keep no reader: the queue fills and is dropped
      if (event.type === 'point') {
        send('point', { heading: event.heading, point: event.point });
      } else if (event.type === 'done') {
        send('done', event.summary);
      } else {
        send('error', { message: event.message });
      }
    }
  } finally {
    clearInterval(keepAlive);
  }
  res.end();
}

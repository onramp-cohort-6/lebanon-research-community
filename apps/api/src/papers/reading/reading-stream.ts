import type { Response } from 'express';
import type { ReadingOutcome } from './reading.service';

/**
 * Answers a reading mode as Server-Sent Events (task-22). A cached answer and
 * a live one share one client code path: the cached one is a single `done`
 * event. Called only after every check passed, so errors before this point
 * are ordinary JSON responses with their status.
 *
 * If the browser goes away, writing stops; the generation does not: it runs on
 * its own and saves the answer for the next member (ReadingService).
 */
export async function writeReadingStream(
  res: Response,
  outcome: ReadingOutcome,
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

  if (outcome.kind !== 'generating') {
    send('done', outcome.summary);
    res.end();
    return;
  }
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
  res.end();
}

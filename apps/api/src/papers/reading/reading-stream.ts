import type { Response } from 'express';
import type { ReadingOutcome } from './reading.service';

/** How often a waiting stream writes a comment, so no proxy closes it as idle. */
export const KEEP_ALIVE_MS = 15_000;

/** One frame of a Server-Sent Events stream. */
export interface SseFrame {
  event: string;
  data: unknown;
}

/**
 * Writes the events of a stream as Server-Sent Events (task-22, task-27). The
 * headers go out at once and a `: keep-alive` comment follows every
 * `keepAliveMs` while the stream is open, so no proxy closes it as idle. If
 * the browser goes away, writing stops; the producer does not (it runs on its
 * own, over an EventQueue, and saves its answer).
 */
export async function writeEventStream<T>(
  res: Response,
  events: AsyncIterable<T>,
  toFrame: (event: T) => SseFrame,
  keepAliveMs = KEEP_ALIVE_MS,
): Promise<void> {
  const send = openEventStream(res);
  const keepAlive = setInterval(() => send.comment('keep-alive'), keepAliveMs);
  try {
    for await (const event of events) {
      if (!send.open()) break; // keep no reader: the queue fills and is dropped
      const frame = toFrame(event);
      send.event(frame.event, frame.data);
    }
  } finally {
    clearInterval(keepAlive);
  }
  res.end();
}

/** Sends the headers and returns the writers; `open` is false once the browser left. */
function openEventStream(res: Response) {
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

  return {
    open: () => open,
    event: (event: string, data: unknown) => {
      if (open) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    comment: (text: string) => {
      if (open) res.write(`: ${text}\n\n`);
    },
  };
}

/**
 * Answers a reading mode as Server-Sent Events (task-22). A cached answer and
 * a live one share one client code path: the cached one is a single `done`
 * event. Called only after the paper and indexing checks passed, so errors
 * before this point are ordinary JSON responses with their status; from here
 * on every failure (a wait that runs out, the monthly quota, a failed
 * generation) is an `error` event.
 */
export async function writeReadingStream(
  res: Response,
  outcome: ReadingOutcome,
  keepAliveMs = KEEP_ALIVE_MS,
): Promise<void> {
  if (outcome.kind === 'ready') {
    const send = openEventStream(res);
    send.event('done', outcome.summary);
    res.end();
    return;
  }
  await writeEventStream(
    res,
    outcome.events,
    (event) => {
      if (event.type === 'point') {
        return {
          event: 'point',
          data: { heading: event.heading, point: event.point },
        };
      }
      if (event.type === 'done') return { event: 'done', data: event.summary };
      return { event: 'error', data: { message: event.message } };
    },
    keepAliveMs,
  );
}

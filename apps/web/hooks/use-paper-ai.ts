'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  paperSummaryResponseSchema,
  readingErrorEventSchema,
  readingPointEventSchema,
  type AiMode,
  type AskPaperRequest,
  type AskPaperResponse,
  type PaperSummaryResponse,
} from '@repo/contracts';
import { API_URL, apiPost } from '@/lib/api';

type Blocks = PaperSummaryResponse['blocks'];

export interface ReadingModeState {
  status: 'loading' | 'streaming' | 'done' | 'error';
  blocks: Blocks;
  cached: boolean;
  generatedAt: string | Date | null;
  error: { status: number | null; message: string } | null;
}

const LOADING: ReadingModeState = {
  status: 'loading',
  blocks: [],
  cached: false,
  generatedAt: null,
  error: null,
};

const GENERIC_ERROR = 'The answer could not be generated. Try again.';

/** Why the stream could not open: the API's own message, read from a plain request. */
async function openingError(url: string) {
  try {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    // It may have opened this time: the stream is the answer, not an error
    if (res.ok) {
      await res.body?.cancel(); // not read: the stream's answer is kept for the next open
      return { status: null, message: GENERIC_ERROR };
    }
    const body = (await res.json().catch(() => null)) as {
      message?: string;
    } | null;
    return { status: res.status, message: body?.message || GENERIC_ERROR };
  } catch {
    return { status: null, message: GENERIC_ERROR };
  }
}

/**
 * One reading mode of a club's paper, streamed over Server-Sent Events
 * (task-22). Points are added as they arrive; a cached answer arrives as one
 * `done`. Returns `retry`, which opens the stream again. Key the component
 * that calls it by mode and paper: a new mode starts from a fresh state.
 */
export function useReadingMode(
  workspaceId: string | undefined,
  paperId: string,
  mode: AiMode,
) {
  const [state, setState] = useState<ReadingModeState>(LOADING);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!workspaceId) return;
    const url = `${API_URL}/workspaces/${workspaceId}/papers/${paperId}/ai/${mode}`;
    const source = new EventSource(url, { withCredentials: true });
    // After done or error the server closes the stream; closing here too
    // stops EventSource from reconnecting and asking for it again
    let finished = false;
    let cancelled = false;
    const finish = () => {
      finished = true;
      source.close();
    };

    source.addEventListener('point', (e) => {
      const parsed = readingPointEventSchema.safeParse(
        JSON.parse((e as MessageEvent<string>).data),
      );
      if (!parsed.success) return;
      const { heading, point } = parsed.data;
      setState((prev) => {
        const blocks = prev.blocks.map((b) => ({ ...b }));
        const block = blocks.find((b) => b.heading === heading);
        if (block) block.points = [...block.points, point];
        else blocks.push({ heading, points: [point] });
        return { ...prev, status: 'streaming', blocks };
      });
    });

    source.addEventListener('done', (e) => {
      finish();
      const parsed = paperSummaryResponseSchema.safeParse(
        JSON.parse((e as MessageEvent<string>).data),
      );
      setState(
        parsed.success
          ? {
              status: 'done',
              blocks: parsed.data.blocks,
              cached: parsed.data.cached,
              generatedAt: parsed.data.generatedAt,
              error: null,
            }
          : {
              ...LOADING,
              status: 'error',
              error: { status: null, message: GENERIC_ERROR },
            },
      );
    });

    // The server's own `error` event carries data; a failed connection does not
    source.addEventListener('error', (e) => {
      if (finished) return;
      const data = (e as MessageEvent<string | undefined>).data;
      finish();
      if (data) {
        const parsed = readingErrorEventSchema.safeParse(JSON.parse(data));
        // The points streamed so far are incomplete: drop them
        setState({
          ...LOADING,
          status: 'error',
          error: {
            status: null,
            message: parsed.success ? parsed.data.message : GENERIC_ERROR,
          },
        });
        return;
      }
      // EventSource reports no status code: ask the same URL once for the reason
      void openingError(url).then((error) => {
        if (!cancelled)
          setState((prev) => ({ ...prev, status: 'error', error }));
      });
    });

    return () => {
      finished = true;
      cancelled = true;
      source.close();
    };
  }, [workspaceId, paperId, mode, attempt]);

  const retry = useCallback(() => {
    setState(LOADING);
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, retry };
}

export function useAskPaper(workspaceId: string | undefined, paperId: string) {
  return useCallback(
    (body: AskPaperRequest) =>
      apiPost<AskPaperResponse>(
        `/workspaces/${workspaceId}/papers/${paperId}/ask`,
        body,
      ),
    [workspaceId, paperId],
  );
}

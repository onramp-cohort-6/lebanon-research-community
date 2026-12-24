'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import {
  askChatEventSchema,
  askPaperResponseSchema,
  askPointEventSchema,
  paperSummaryResponseSchema,
  readingErrorEventSchema,
  readingPointEventSchema,
  type AiMode,
  type AskPaperRequest,
  type PaperChatListResponse,
  type PaperChatResponse,
  type PaperSummaryResponse,
  type SummaryPoint,
} from '@repo/contracts';
import { API_URL, ApiError, apiDelete, fetcher } from '@/lib/api';
import { useUser } from './use-auth';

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

/** The saved chats of the caller on a paper, newest first (task-27). */
export function usePaperChats(
  workspaceId: string | undefined,
  paperId: string,
) {
  const userId = useUserId();
  const { data, error, isLoading, mutate } = useSWR<
    PaperChatListResponse,
    ApiError
  >(
    workspaceId && userId
      ? chatKey(userId, chatsKey(workspaceId, paperId))
      : null,
    fetchChat,
  );
  return { chats: data, error, isLoading, reload: () => void mutate() };
}

/** One saved chat with its messages; null `chatId` is a chat not started yet. */
export function usePaperChat(
  workspaceId: string | undefined,
  paperId: string,
  chatId: string | null,
) {
  const userId = useUserId();
  const { data, error, isLoading, mutate } = useSWR<
    PaperChatResponse,
    ApiError
  >(
    workspaceId && chatId && userId
      ? chatKey(userId, `${chatsKey(workspaceId, paperId)}/${chatId}`)
      : null,
    fetchChat,
    // Focus must not reload it mid-answer: the new question is already saved
    { revalidateOnFocus: false },
  );
  return { chat: data, error, isLoading, reload: () => void mutate() };
}

/** Deletes one of the caller's chats and refreshes the list. */
export function useDeletePaperChat(
  workspaceId: string | undefined,
  paperId: string,
) {
  const { mutate } = useSWRConfig();
  const userId = useUserId();
  return useCallback(
    async (chatId: string) => {
      const key = chatsKey(workspaceId ?? '', paperId);
      await apiDelete(`${key}/${chatId}`);
      if (userId) await mutate(chatKey(userId, key));
    },
    [workspaceId, paperId, userId, mutate],
  );
}

const chatsKey = (workspaceId: string, paperId: string) =>
  `/workspaces/${workspaceId}/papers/${paperId}/chats`;

/**
 * A chat's cache key carries the signed-in user, so a tab that outlives a
 * sign-in as someone else never shows the previous person's chats from cache.
 */
const chatKey = (userId: string, url: string) => [url, userId] as const;
const fetchChat = <T>([url]: readonly [string, string]) => fetcher<T>(url);
const useUserId = () => useUser({ redirectOnUnauthenticated: false }).user?.id;

/** The answer being written: what has streamed so far. */
export interface AskPending {
  question: string;
  points: SummaryPoint[];
}

/** One frame of a Server-Sent Events stream, comment lines left out. */
function parseFrame(frame: string): { event: string; data: string } | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith(':')) continue; // a keep-alive comment
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
  }
  return data.length > 0 ? { event, data: data.join('\n') } : null;
}

/**
 * Asks a question and streams the answer over Server-Sent Events (task-27).
 * EventSource cannot POST, so this reads the response body itself. `ask`
 * resolves with the chat's id when the answer is saved (done) or failed
 * (error: the saved chat shows it), after the list and the chat are
 * refreshed, and throws an `ApiError` for a refusal before the stream (404,
 * 409, 400, 429). The request is aborted when the component unmounts; the
 * server finishes and saves the answer anyway.
 */
export function useAsk(workspaceId: string | undefined, paperId: string) {
  const { mutate } = useSWRConfig();
  const userId = useUserId();
  const [pending, setPending] = useState<AskPending | null>(null);
  // Questions left this hour in the club when the last answer finished
  const [remaining, setRemaining] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const ask = useCallback(
    async (body: AskPaperRequest): Promise<string | null> => {
      if (!workspaceId || !userId) return null;
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const key = chatsKey(workspaceId, paperId);
      // Fetched and stored, so the chat is on screen the moment the stream's
      // pending answer goes. The answer is saved by then: a failed refresh
      // must not look like a failed question (the chat id is still returned)
      const refresh = async (chatId: string | null) => {
        const url = chatId ? `${key}/${chatId}` : null;
        await Promise.all([
          mutate(chatKey(userId, key)),
          url
            ? mutate(chatKey(userId, url), fetcher<PaperChatResponse>(url))
            : null,
        ]).catch(() => undefined); // the chat shows a reload button instead
      };
      setPending({ question: body.question, points: [] });
      try {
        const res = await fetch(
          `${API_URL}/workspaces/${workspaceId}/papers/${paperId}/ask`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(body),
            signal: abort.signal,
          },
        );
        if (!res.ok || !res.body) {
          // The number from the last answer is out of date: the message says it
          if (res.status === 429) setRemaining(null);
          const error = (await res.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new ApiError(res.status, error?.message || GENERIC_ERROR);
        }

        let chatId: string | null = body.chatId ?? null;
        const reader = res.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const raw of frames) {
            const frame = parseFrame(raw);
            if (!frame) continue;
            const data: unknown = JSON.parse(frame.data);
            if (frame.event === 'chat') {
              const parsed = askChatEventSchema.safeParse(data);
              if (parsed.success) chatId = parsed.data.chatId;
            } else if (frame.event === 'point') {
              const parsed = askPointEventSchema.safeParse(data);
              if (parsed.success) {
                const { point } = parsed.data;
                setPending((p) => p && { ...p, points: [...p.points, point] });
              }
            } else if (frame.event === 'done' || frame.event === 'error') {
              const parsed = askPaperResponseSchema.safeParse(data);
              if (parsed.success) setRemaining(parsed.data.remainingQuestions);
              // The saved chat has the answer (or the failure): show that
              await refresh(chatId);
              return chatId;
            }
          }
        }
        // The stream ended with no done or error: show what was saved
        await refresh(chatId);
        return chatId;
      } finally {
        if (controller.current === abort) setPending(null);
      }
    },
    [workspaceId, paperId, userId, mutate],
  );
  return { ask, pending, remaining };
}

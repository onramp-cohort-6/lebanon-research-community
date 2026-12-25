'use client';

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowUp,
  Loader2,
  Plus,
  RotateCw,
  SearchX,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  askPaperRequestSchema,
  type AiMode,
  type AskPaperRequest,
  type Citation,
  type PaperChatListItem,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import {
  useAsk,
  useDeletePaperChat,
  usePaperChat,
  usePaperChats,
  useReadingMode,
} from '@/hooks/use-paper-ai';
import { ApiError } from '@/lib/api';
import { formatDate, plural, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { CachedMark, CitationMark, Mark } from '@/components/provenance';
import { IndexStatus } from '@/components/index-status';

type Tab = AiMode | 'ASK';

const tabs: { value: Tab; label: string; hint: string }[] = [
  {
    value: 'SUMMARY',
    label: 'Summary',
    hint: 'Problem, method, results and why it matters.',
  },
  {
    value: 'PLAIN_ENGLISH',
    label: 'Plain English',
    hint: 'No jargon, plus what to know first.',
  },
  {
    value: 'TECHNICAL',
    label: 'Technical',
    hint: 'Setup, data, metrics, strengths and limits.',
  },
  {
    value: 'GAPS',
    label: 'Gaps',
    hint: 'Stated limitations and open questions.',
  },
  {
    value: 'ASK',
    label: 'Ask',
    hint: 'Answers cite passages from this paper.',
  },
];

function Answer({
  points,
  onCite,
}: {
  points: { text: string; citations: Citation[] }[];
  onCite: (c: Citation) => void;
}) {
  return (
    <ul className="space-y-2.5">
      {points.map((pt, i) => (
        <li key={i} className="text-[14.5px] leading-relaxed text-gray-800">
          {pt.text}{' '}
          <span className="inline-flex flex-wrap gap-1">
            {pt.citations.map((c) => (
              <CitationMark
                key={`${c.sectionNumber}-${c.paragraphId}`}
                citation={c}
                onSelect={onCite}
              />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ModeView({
  workspaceId,
  paperId,
  mode,
  onCite,
}: {
  workspaceId: string;
  paperId: string;
  mode: AiMode;
  onCite: (c: Citation) => void;
}) {
  const reading = useReadingMode(workspaceId, paperId, mode);
  if (reading.status === 'error') {
    // The paper not read yet (409) waits for indexing; every other failure
    // can be tried again
    return (
      <div className="space-y-3">
        <p
          role="alert"
          className="rounded-md bg-error-light p-3 text-sm text-error-dark"
        >
          {reading.error?.message}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={reading.retry}
        >
          <RotateCw className="h-3.5 w-3.5" /> Try again
        </Button>
      </div>
    );
  }
  if (reading.status === 'loading') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Generating">
        <p className="flex items-center gap-2 text-xs text-cedar-800">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading the paper…
        </p>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-14" />
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-20" />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {reading.status === 'done' && reading.generatedAt && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          {reading.cached && <CachedMark />}
          <span>Generated {formatDate(reading.generatedAt)}</span>
        </div>
      )}
      {reading.blocks.map((b) => (
        <section key={b.heading}>
          <h3 className="mb-2 font-sans text-[13px] font-semibold tracking-wide text-ink uppercase">
            {b.heading}
          </h3>
          <Answer points={b.points} onCite={onCite} />
        </section>
      ))}
      {reading.status === 'streaming' && (
        <p
          className="flex items-center gap-2 text-xs text-cedar-800"
          aria-live="polite"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Writing…
        </p>
      )}
    </div>
  );
}

const SUGGESTIONS = [
  'Why does the model not need recurrence?',
  'What are the main limitations?',
];

/** The chat picker above the thread: a new chat, and the member's saved ones. */
function ChatPicker({
  chats,
  activeId,
  busy,
  onOpen,
  onNew,
  onDelete,
}: {
  chats: PaperChatListItem[];
  activeId: string | null;
  busy: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onNew}
        disabled={busy || (activeId === null && chats.length === 0)}
      >
        <Plus className="h-3.5 w-3.5" /> New chat
      </Button>
      {chats.length > 0 && (
        <ul
          className="max-h-40 space-y-1 overflow-y-auto"
          aria-label="Your chats on this paper"
        >
          {chats.map((c) => (
            <li
              key={c.id}
              className={cn(
                'flex items-center gap-1 rounded-md border border-transparent px-2 py-1.5',
                c.id === activeId
                  ? 'border-cedar-700/30 bg-cedar-50'
                  : 'hover:bg-gray-50',
              )}
            >
              {confirming === c.id ? (
                <>
                  <span className="flex-1 text-xs text-gray-700">
                    Delete this chat?
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setConfirming(null);
                      onDelete(c.id);
                    }}
                  >
                    Delete
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setConfirming(null)}
                  >
                    Keep
                  </Button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpen(c.id)}
                    aria-current={c.id === activeId}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm text-gray-800">
                      {c.title}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {timeAgo(c.updatedAt)}
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-gray-500"
                    disabled={busy}
                    onClick={() => setConfirming(c.id)}
                    aria-label={`Delete chat: ${c.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A list or a chat that failed to load, with a way to try again. */
function LoadProblem({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-md bg-warning-light p-3 text-sm text-gray-800"
    >
      <span>{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        <RotateCw className="h-3.5 w-3.5" /> Try again
      </Button>
    </div>
  );
}

function AskView({
  workspaceId,
  paperId,
  onCite,
}: {
  workspaceId: string;
  paperId: string;
  onCite: (c: Citation) => void;
}) {
  const { ask, pending, remaining } = useAsk(workspaceId, paperId);
  const {
    chats,
    error: chatsError,
    reload: reloadChats,
  } = usePaperChats(workspaceId, paperId);
  const deleteChat = useDeletePaperChat(workspaceId, paperId);
  // null: a chat not started yet (the next question starts it)
  const [chatId, setChatId] = useState<string | null>(null);
  const {
    chat,
    error: chatError,
    isLoading: chatLoading,
    reload: reloadChat,
  } = usePaperChat(workspaceId, paperId, chatId);
  const [problem, setProblem] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors },
  } = useForm<AskPaperRequest>({
    resolver: zodResolver(askPaperRequestSchema),
  });
  const busy = pending !== null;
  // Set at once, before the pending answer renders: the Enter key and a
  // suggestion click must not send a second question in the same moment
  const sending = useRef(false);

  const send = async (question: string) => {
    if (sending.current) return true; // the first one is still on its way
    sending.current = true;
    setProblem(null);
    try {
      const id = await ask({ question, chatId: chatId ?? undefined });
      if (id) setChatId(id);
    } catch (e) {
      // A refusal before the stream (the paper is not read yet, a limit): the
      // question stays in the box, nothing was saved
      setProblem(
        e instanceof ApiError
          ? e.message
          : 'The answer could not be generated. Try again.',
      );
      return false;
    } finally {
      sending.current = false;
    }
    return true;
  };
  const onSubmit = async (data: AskPaperRequest) => {
    if (sending.current) return;
    const question = data.question;
    reset();
    // Put the question back, unless the member has typed a new one meanwhile
    if (!(await send(question)) && !getValues('question')) {
      reset({ question });
    }
  };

  const onDelete = async (id: string) => {
    try {
      await deleteChat(id);
      if (id === chatId) setChatId(null);
    } catch {
      toast.error('The chat could not be deleted. Try again.');
    }
  };

  const messages = chat?.messages ?? [];
  const lastMessage = messages.at(-1);
  // A chat that could not load is not an empty one: no suggestions then
  const empty = messages.length === 0 && !pending && !chatLoading && !chatError;

  return (
    <div className="space-y-4">
      <ChatPicker
        chats={chats ?? []}
        activeId={chatId}
        busy={busy}
        onOpen={(id) => {
          setProblem(null);
          setChatId(id);
        }}
        onNew={() => {
          setProblem(null);
          setChatId(null);
        }}
        onDelete={(id) => void onDelete(id)}
      />
      {chatsError && (
        <LoadProblem
          message="Your saved chats could not be loaded."
          onRetry={reloadChats}
        />
      )}
      {chatError && (
        <LoadProblem
          message="This chat could not be opened."
          onRetry={reloadChat}
        />
      )}
      {empty && (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">Try one of these:</p>
          {SUGGESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => void send(q)}
              className="block w-full rounded-md border border-border px-3 py-2 text-left text-sm text-gray-700 hover:border-cedar-700/40 hover:bg-cedar-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <ol className="space-y-5" aria-live="polite">
        {chatLoading && (
          <li className="flex items-center gap-2 text-xs text-cedar-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Opening the chat…
          </li>
        )}
        {messages.map((m, i) =>
          m.role === 'USER' ? (
            <li key={m.id}>
              <p className="ml-auto w-fit max-w-[90%] rounded-lg rounded-br-sm bg-cedar-700 px-3 py-2 text-sm text-white">
                {m.text}
              </p>
            </li>
          ) : (
            <li key={m.id} className="space-y-2">
              <div className="rounded-lg rounded-bl-sm bg-gray-100 px-3 py-2.5">
                {m.status === 'FAILED' ? (
                  <div className="space-y-2">
                    <p role="alert" className="text-sm text-error-dark">
                      {m.points?.[0]?.text ??
                        'The answer could not be generated.'}
                    </p>
                    <p className="text-xs text-gray-600">
                      This question did not count toward your hourly limit.
                    </p>
                    {m === lastMessage && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          const asked = messages[i - 1];
                          if (asked?.text) void send(asked.text);
                        }}
                      >
                        <RotateCw className="h-3.5 w-3.5" /> Try again
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Answer points={m.points ?? []} onCite={onCite} />
                    {m.grounded === false && (
                      <Mark tone="pending" icon={SearchX}>
                        No source found
                      </Mark>
                    )}
                  </div>
                )}
              </div>
            </li>
          ),
        )}
        {pending && (
          <li className="space-y-2">
            {/* A follow-up's question is not in the saved chat yet */}
            <p className="ml-auto w-fit max-w-[90%] rounded-lg rounded-br-sm bg-cedar-700 px-3 py-2 text-sm text-white">
              {pending.question}
            </p>
            <div className="space-y-2 rounded-lg rounded-bl-sm bg-gray-100 px-3 py-2.5">
              {pending.points.length > 0 && (
                <Answer points={pending.points} onCite={onCite} />
              )}
              <p className="flex items-center gap-2 text-xs text-cedar-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />{' '}
                {pending.points.length > 0
                  ? 'Writing…'
                  : 'Finding relevant passages…'}
              </p>
            </div>
          </li>
        )}
      </ol>
      {problem && (
        <p
          role="alert"
          className="rounded-md bg-warning-light p-3 text-sm text-gray-800"
        >
          {problem}
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-1.5">
        <label htmlFor="ask" className="sr-only">
          Ask this paper
        </label>
        <div className="relative">
          <Textarea
            id="ask"
            rows={2}
            placeholder="Ask a question about this paper"
            className="resize-none pr-12 shadow-none"
            aria-invalid={!!errors.question}
            {...register('question')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(onSubmit)();
              }
            }}
          />
          <Button
            type="submit"
            size="icon"
            disabled={busy}
            className="absolute right-2 bottom-2 h-8 w-8"
            aria-label="Send question"
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-xs text-gray-500">
          {errors.question?.message ??
            'Enter to send, Shift+Enter for a new line. Your chats are saved, and only you see them.'}
        </p>
        {remaining !== null && (
          <p className="text-xs text-gray-500" aria-live="polite">
            After your last answer: {plural(remaining, 'question')} left this
            hour in this club.
          </p>
        )}
      </form>
    </div>
  );
}

export function AiPanel({
  workspaceId,
  paper,
  onCite,
}: {
  workspaceId: string;
  paper: WorkspacePaperResponse;
  onCite: (c: Citation) => void;
}) {
  const [tab, setTab] = useState<Tab>('SUMMARY');
  const ready = paper.index.status === 'INDEXED';
  const active = tabs.find((t) => t.value === tab);

  return (
    <section
      aria-labelledby="ai-title"
      className="overflow-hidden rounded-3xl border border-border bg-card"
    >
      <header className="border-b border-border bg-cedar-50/60 px-4 pt-4 pb-3">
        <h2
          id="ai-title"
          className="flex items-center gap-2 font-sans text-sm font-semibold text-ink"
        >
          AI reading help
        </h2>
        <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-gray-600">
          Uses only this paper, inside {paper.workspace.name}. The AI provider
          reads the paper&apos;s text to write the answers.
        </p>
      </header>

      {!ready ? (
        <div className="space-y-2 p-4 text-sm text-gray-700">
          <IndexStatus index={paper.index} />
          <p>
            {paper.index.status === 'FAILED'
              ? 'AI help is unavailable until the paper is indexed. Retry indexing above.'
              : 'AI help opens as soon as indexing finishes. Keyword search already works.'}
          </p>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="AI mode"
            className="flex gap-1 overflow-x-auto border-b border-border px-3 pt-2 [scrollbar-width:none]"
          >
            {tabs.map((t) => (
              <button
                key={t.value}
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => setTab(t.value)}
                className={cn(
                  '-mb-px shrink-0 border-b-2 px-2.5 pb-2 text-[13px] font-medium whitespace-nowrap transition-colors',
                  tab === t.value
                    ? 'border-cedar-700 text-cedar-800'
                    : 'border-transparent text-gray-600 hover:text-ink',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            className="max-h-none p-4 lg:max-h-[calc(100vh-17rem)] lg:overflow-y-auto"
          >
            <p className="mb-4 text-xs text-gray-500">{active?.hint}</p>
            {tab === 'ASK' ? (
              <AskView
                workspaceId={workspaceId}
                paperId={paper.id}
                onCite={onCite}
              />
            ) : (
              <ModeView
                key={`${paper.id}-${tab}`}
                workspaceId={workspaceId}
                paperId={paper.id}
                mode={tab}
                onCite={onCite}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}

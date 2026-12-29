/** Meilisearch answered with an error, or a task it accepted failed. */
export class MeiliError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

interface Task {
  status: 'enqueued' | 'processing' | 'succeeded' | 'failed' | 'canceled';
  error?: { message: string; code: string } | null;
}

/** Longest wait for one indexing request; a big batch takes seconds. */
const TASK_TIMEOUT_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * The few Meilisearch calls we use, over fetch. Its official client is an ES
 * module only, which this CommonJS build and Jest cannot load without a second
 * compile step.
 */
export class MeiliClient {
  constructor(
    private readonly url: string,
    private readonly apiKey: string,
  ) {}

  async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<T> {
    const response = await fetch(new URL(path, this.url), {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    if (!response.ok) {
      let error: { message?: string; code?: string } = {};
      try {
        error = JSON.parse(text) as typeof error;
      } catch {
        // A proxy's error page, not Meilisearch's JSON
      }
      throw new MeiliError(
        error.message ?? `HTTP ${response.status}`,
        response.status,
        error.code ?? 'unknown',
      );
    }
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** Sends a write and waits until it is applied; throws if it was refused. */
  async write(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<void> {
    await this.finished(await this.enqueue(method, path, body));
  }

  /** Sends a write without waiting. Returns its task, for `finished`. */
  async enqueue(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<number> {
    const { taskUid } = await this.request<{ taskUid: number }>(
      method,
      path,
      body,
    );
    return taskUid;
  }

  async finished(taskUid: number): Promise<void> {
    const deadline = Date.now() + TASK_TIMEOUT_MS;
    for (let wait = 10; ; wait = Math.min(wait * 2, 500)) {
      const task = await this.request<Task>('GET', `/tasks/${taskUid}`);
      if (task.status === 'succeeded') return;
      if (task.status === 'failed' || task.status === 'canceled') {
        throw new MeiliError(
          `task ${taskUid} ${task.status}: ${task.error?.message ?? 'no reason given'}`,
          0,
          task.error?.code ?? task.status,
        );
      }
      if (Date.now() > deadline) {
        throw new MeiliError(`task ${taskUid} is still running`, 0, 'timeout');
      }
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

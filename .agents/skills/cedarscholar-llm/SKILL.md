---
name: cedarscholar-llm
description: Use when calling a model in CedarScholar or changing apps/api/src/ai: writing a prompt, adding a feature to AiService, structured (JSON) output, streaming over SSE, generation settings, prompt caching, cost and model choice, or any tool-calling loop. From the course's LLM Fundamentals (LLM1), LLM Engineering (LLM2) and RAG Engineering (RAGE §12–13) handbooks.
---

# Calling models (CedarScholar)

Sources:

- _LLM Fundamentals for Full-Stack Developers_ (`LLM1 §n`)
- _LLM Engineering Handbook_ (`LLM2 §n`)
- _RAG Systems and AI Engineering Handbook_ (`RAGE §n`)

The repo's decisions come first. They're in `ARCHITECTURE.md` (the AI section and the Decision Log, 2026-12-14 to 12-17) and `apps/api/src/ai/`. For retrieval, see the `cedarscholar-rag` skill.

## The one way in: `AiService`

- **Every model call goes through `AiService`** (`embed`, `streamChat`). Never import `@google/genai` in a feature.
  - `AiService` writes one `ai_run` row per call (counts, cost, latency; never the prompt or the answer).
  - It enforces `Workspace.aiMonthlyLimit`.
  - It picks the real or fake provider. Tests and laptops without `GEMINI_API_KEY` run on `FakeProvider`.
- **Models are code constants** in `ai.constants.ts`: `CHAT_MODEL = gemini-3.5-flash-lite`, `EMBEDDING_MODEL = gemini-embedding-001`, `EMBEDDING_DIMENSIONS = 1536`. Changing one is a reviewed change with a Decision Log line, never a flag.
- **Pass an `AiCallContext`:** `feature` (from `aiFeatureSchema` in contracts), `promptVersion`, `userId`, and `workspaceId` for anything inside a workspace. Bump `promptVersion` when the prompt changes, because caches key on it (task-22).
- **Batch embeddings.** Pass every text the job has to one `embed` call; it sends up to 100 per request. Never loop one chunk at a time.
- **If a feature needs something the provider interface lacks** (temperature, an output-token cap, a JSON schema), add it to `ChatRequest` in `ai-provider.ts`, implement it in both `GeminiProvider` and `FakeProvider`, and test it. Don't work around the interface.

## How the model behaves, and what follows (LLM1 §3–7)

- **It predicts one token at a time.** Output costs time and money per token, and output tokens cost more than input tokens. Gemini Flash-Lite is $0.30 in and $2.50 out per million. So:
  - Ask for concise output.
  - Cap it with an output-token limit.
  - Prefer structured output over prose that has to be parsed (LLM2 §3.1).
- **Context window vs. output limit.** The window holds everything: the system prompt, history, retrieved passages and the answer. Send only what's relevant. Long contexts lose detail in the middle, so don't paste a whole paper when the right chunks will do (LLM1 §5).
- **Sampling.** Use low temperature for extraction, classification and factual Q&A (achievement extraction, citations, summaries of a paper); keep the default for open writing. Change temperature **or** top-P, not both.
  - Check what each model accepts: some reject sampling settings, and reasoning modes often ignore them (LLM1 §7.3).
  - Never build logic that depends on identical output, even at temperature 0.
- **Hallucination is expected behaviour, not a rare bug** (RAGE §11.1). Design every prompt with an explicit "I don't know" path.

## Structured output (LLM1 §8.1)

1. Give the model a schema through the provider's structured-output setting (Gemini: a response JSON schema), not just "respond in JSON".
2. **Validate every response with the Zod schema from `@repo/contracts`** before using it (`achievementExtractResponseSchema.safeParse(...)`).
3. If validation fails, retry once, then fall back or throw a clear error, and record the failure in `ai_run`. Never pass unvalidated model output to the database or the client.
4. Receive structured output whole, not streamed.

## Streaming (LLM1 §8.2)

- Answers people read (the reading modes in task-22, Ask this paper in task-27) stream over SSE from `AiService.streamChat`, which yields the answer's text piece by piece.
- Total time is the same, but the first words appear at once. Time to first token is the number to watch.
- When streaming, the `ai_run` row is written when the stream ends or fails. Don't bypass that.

## Prompt layout for caching (LLM2 §4, RAGE §12.1)

Providers cache an exact prefix of the prompt. Order every prompt from most static to most variable:

```
[1] system instructions        identical byte for byte on every request
[2] fixed reference material   (tool schemas, a style guide)
[3] the paper's chunks / history   (changes per paper or conversation)
[4] the user's question        (changes every request)
```

- **Never put a timestamp, user id, request id or workspace name in the system prompt.** One changed byte invalidates the cache from that point on.
- Only input tokens benefit; output is never cached.
- Gemini's caching rules (whether it's implicit or explicit, and the minimum size) differ from OpenAI's and Anthropic's, so check the current Gemini docs. The ordering rule holds either way.

## Choosing a model (LLM2 §3.2, RAGE §12.2)

- Use the smallest model that does the task reliably.
- Small and fast: query rewriting, reranking, classification, simple extraction.
- Mid-sized: summaries and answers.
- Large: only where reasoning clearly needs it. Each tier change is a Decision Log line.
- Compare candidates on input and output price, context length, time to first token, latency and throughput (OpenRouter, Artificial Analysis). Check current prices before writing them into `PRICES_PER_MILLION`.

## Long conversations (RAGE §12.3)

Chats grow, and every turn resends the history. Keep the last N messages verbatim, and replace older ones with a summary generated once and stored. Rebuild the context from the summary plus recent messages before each call.

## Tool calling and agent loops (LLM1 §9, LLM2 §2, RAGE §13)

- The model only *requests* a tool. Our code runs it, after validating the arguments with Zod.
- Every round trip resends the full context, so cost grows with each step.
- **Any loop needs all of these guards:**
  - a step limit
  - a cost limit
  - a time limit
  - bounded retries with backoff and jitter for transient errors (a `503` must not loop forever)
  - an idempotency key on any side effect
- **Ask the user before consequential actions,** such as sending, deleting or inviting.
- Return tool failures to the model as a clear error result, so it can answer properly instead of retrying blindly.
- Tools that read data filter by the caller's `workspaceId` in the query, never "in the prompt".

## Privacy (ARCHITECTURE.md, AI section)

- What leaves our system is the request text only: a passage, a question, the passages an answer is built from.
- Never send another workspace's content, personal data a feature doesn't need, or secrets.
- `ai_run` stores counts, never content.

## Checklist

- [ ] The call goes through `AiService` with a full `AiCallContext` and a bumped `promptVersion` if the prompt changed
- [ ] The system prompt is static, and variable content comes last
- [ ] Output is capped, and structured output is validated with the contracts schema
- [ ] There's an explicit "I don't know" path in the prompt
- [ ] Tests run on `FakeProvider` with no network
- [ ] Any loop has step, cost and time limits and bounded retries

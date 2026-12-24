import { z } from 'zod';
import { summaryPointSchema } from './summary-point.schema';

// The `done` event of POST /workspaces/:id/papers/:paperId/ask (task-27), which
// answers as Server-Sent Events:
//   event: chat   data: AskChatEvent    first: the chat's id, at once
//   event: point  data: AskPointEvent   one per point, as it is written
//   event: done   data: AskPaperResponse the whole saved answer
//   event: error  data: ReadingErrorEvent the answer could not be made
//   : keep-alive                         a comment every 15 s; not an event
// Only errors found before the stream starts (404 for the paper or the chat,
// 409 for a paper not read yet, 400, 429 with no question left this hour, and
// the guards' 403/404/429) are JSON.
export const askPaperResponseSchema = z.object({
  chatId: z.uuid(),
  messageId: z.uuid(),
  points: z.array(summaryPointSchema),
  // False: no passage of the paper was close enough ("No source found")
  grounded: z.boolean(),
  // Questions the member could still ask in this club this hour when the
  // answer finished (task-28)
  remainingQuestions: z.number().int(),
});
export type AskPaperResponse = z.infer<typeof askPaperResponseSchema>;

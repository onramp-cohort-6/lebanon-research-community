import { z } from 'zod';

// The caller's relationship to another researcher
export const connectionStatusSchema = z.enum([
  'SELF',
  'NONE',
  'PENDING_SENT',
  'PENDING_RECEIVED',
  'CONNECTED',
]);
export type ConnectionStatus = z.infer<typeof connectionStatusSchema>;

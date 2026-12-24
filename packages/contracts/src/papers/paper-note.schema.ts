import { z } from 'zod';

// PRIVATE: its author only. WORKSPACE: every member of the club.
export const noteVisibilitySchema = z.enum(['PRIVATE', 'WORKSPACE']);
export type NoteVisibility = z.infer<typeof noteVisibilitySchema>;

export const noteBodySchema = z
  .string()
  .trim()
  .min(1, 'Write a note first')
  .max(5000, 'Keep a note under 5,000 characters');

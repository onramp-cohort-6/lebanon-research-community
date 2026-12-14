import { z } from 'zod';

export const workspaceKindSchema = z.enum(['CLUB', 'LAB']);
export type WorkspaceKind = z.infer<typeof workspaceKindSchema>;

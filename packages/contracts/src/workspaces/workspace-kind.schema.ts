import { z } from 'zod';

export const workspaceKindSchema = z.enum(['CLUB', 'LAB', 'PERSONAL']);
export type WorkspaceKind = z.infer<typeof workspaceKindSchema>;

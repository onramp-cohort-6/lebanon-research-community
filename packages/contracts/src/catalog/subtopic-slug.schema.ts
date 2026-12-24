import { z } from 'zod';

// How the wire names a subtopic (task-25), in requests and responses alike.
// The API checks it against the fixed list.
export const subtopicSlugSchema = z.string().trim().min(1).max(80);

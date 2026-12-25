import { z } from 'zod';

// Lowercase, as the database returns ids: the API compares them as text
const userId = z.uuid().toLowerCase();

// Body of PUT /organizations/:id/admins
export const organizationAdminsUpdateRequestSchema = z.object({
  // Exactly who the admins of the whole institution are after the call. At
  // least one, so an institution never loses its last admin
  userIds: z
    .array(userId)
    .min(1, 'An institution needs at least one admin')
    .max(20, 'At most 20 admins')
    .refine((ids) => new Set(ids).size === ids.length, 'Name each person once'),
  // Who they were when the caller loaded the list: a change since is a 409.
  // Wider than userIds: a list that is already too long can still be cut
  previousUserIds: z.array(userId).max(200),
});
export type OrganizationAdminsUpdateRequest = z.infer<
  typeof organizationAdminsUpdateRequestSchema
>;

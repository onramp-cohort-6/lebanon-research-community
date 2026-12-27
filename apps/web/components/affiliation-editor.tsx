'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import type { UserResponse } from '@repo/contracts';
import { useUpdateMe } from '@/hooks/use-me';
import { useInstitutions } from '@/hooks/use-institutions';
import { useResearcher } from '@/hooks/use-researchers';
import { ApiError } from '@/lib/api';
import { RequestInstitutionDialog } from '@/components/request-institution-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Institution and title in Settings (task-94). */
export function AffiliationEditor({ user }: { user: UserResponse }) {
  const updateMe = useUpdateMe();
  // PATCH /me saves the whole form, so the headline, city and location are
  // sent back as they are
  const { researcher } = useResearcher(user.id);
  const { institutions } = useInstitutions();
  const current = user.primaryAffiliation;
  const savedId = current?.organizationId ?? '';
  const savedTitle = current?.title ?? '';
  const [organizationId, setOrganizationId] = useState(savedId);
  const [title, setTitle] = useState(savedTitle);
  const [saving, setSaving] = useState(false);
  const changed =
    organizationId !== savedId ||
    (!!organizationId && title.trim() !== savedTitle);
  // The current institution may no longer be in the list of active ones
  const unlisted =
    current && !institutions?.some((i) => i.id === current.organizationId);

  const save = async () => {
    if (!researcher) return;
    setSaving(true);
    try {
      const updated = await updateMe({
        name: user.name,
        headline: researcher.headline,
        city: researcher.city,
        isAbroad: researcher.isAbroad,
        organizationId: organizationId || null,
        title: organizationId ? title.trim() || undefined : undefined,
      });
      setOrganizationId(updated.primaryAffiliation?.organizationId ?? '');
      setTitle(updated.primaryAffiliation?.title ?? '');
      toast.success('Institution saved.');
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The institution could not be saved.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="affiliation-institution">Institution</Label>
          <select
            id="affiliation-institution"
            className="h-14 w-full rounded-[10px] border border-gray-300 bg-card px-5 text-sm shadow-xs"
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
          >
            <option value="">None</option>
            {institutions?.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
            {unlisted && (
              <option value={current.organizationId}>
                {current.organizationName}
              </option>
            )}
          </select>
          <RequestInstitutionDialog />
        </div>
        <div className="space-y-2">
          <Label htmlFor="affiliation-title">Title</Label>
          <Input
            id="affiliation-title"
            maxLength={100}
            placeholder={
              organizationId
                ? 'Associate Professor'
                : 'Choose an institution first'
            }
            disabled={!organizationId}
            value={organizationId ? title : ''}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Changing this does not change achievements that are already verified.
      </p>
      <Button
        className="rounded-full"
        disabled={!changed || !researcher || saving}
        onClick={save}
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
        institution
      </Button>
    </div>
  );
}

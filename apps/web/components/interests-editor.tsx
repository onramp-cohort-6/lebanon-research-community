'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import type { UserResponse } from '@repo/contracts';
import { useUpdateMe } from '@/hooks/use-me';
import { useResearcher } from '@/hooks/use-researchers';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { SubtopicPicker } from '@/components/subtopic-picker';

/** Research interests in Settings (task-25). */
export function InterestsEditor({ user }: { user: UserResponse }) {
  const updateMe = useUpdateMe();
  // PATCH /me saves the whole form, so the headline, city and location are
  // sent back as they are
  const { researcher } = useResearcher(user.id);
  const saved = user.interests.map((i) => i.slug);
  const [chosen, setChosen] = useState(saved);
  const [saving, setSaving] = useState(false);
  const changed = [...chosen].sort().join() !== [...saved].sort().join();

  const save = async () => {
    if (!researcher) return;
    setSaving(true);
    try {
      await updateMe({
        name: user.name,
        headline: researcher.headline,
        city: researcher.city,
        isAbroad: researcher.isAbroad,
        interests: chosen,
      });
      toast.success('Interests saved.');
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The interests could not be saved.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 p-4">
      <SubtopicPicker
        id="interests"
        label="Research interests"
        value={chosen}
        onChange={setChosen}
        max={10}
      />
      <Button
        className="rounded-full"
        disabled={!changed || !researcher || saving}
        onClick={save}
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save interests
      </Button>
    </div>
  );
}

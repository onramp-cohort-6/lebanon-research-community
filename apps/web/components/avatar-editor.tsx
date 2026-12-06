'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Trash2, Upload } from 'lucide-react';
import { fileRules, type UserResponse } from '@repo/contracts';
import { useAvatar } from '@/hooks/use-me';
import { ApiError } from '@/lib/api';
import { acceptFor, fileUrl } from '@/lib/upload';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { Button } from '@/components/ui/button';

const MAX_MB = fileRules.AVATAR.maxBytes / (1024 * 1024);

/** Upload, replace or remove the profile photo. */
export function AvatarEditor({ user }: { user: UserResponse }) {
  const input = useRef<HTMLInputElement>(null);
  const { upload, remove } = useAvatar();
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);

  const run = async (
    kind: 'upload' | 'remove',
    action: () => Promise<unknown>,
  ) => {
    setBusy(kind);
    try {
      await action();
      toast.success(kind === 'upload' ? 'Photo updated' : 'Photo removed');
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'The photo could not be saved. Try again.',
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4 px-4 py-4">
      <ResearcherAvatar
        name={user.name || user.email}
        src={fileUrl(user.avatarUrl)}
        size="lg"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-medium text-ink">Profile photo</p>
        <p className="text-[13px] text-muted-foreground">
          JPG, PNG or WebP, up to {MAX_MB} MB. Shown next to your posts and on
          your profile.
        </p>
      </div>
      <div className="flex gap-2">
        <input
          ref={input}
          type="file"
          accept={acceptFor('AVATAR')}
          className="sr-only"
          aria-label="Choose a profile photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // choosing the same file again still fires
            if (file) void run('upload', () => upload(file));
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy !== null}
          onClick={() => input.current?.click()}
        >
          {busy === 'upload' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          {user.avatarUrl ? 'Replace photo' : 'Upload photo'}
        </Button>
        {user.avatarUrl && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy !== null}
            onClick={() => void run('remove', remove)}
          >
            {busy === 'remove' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}

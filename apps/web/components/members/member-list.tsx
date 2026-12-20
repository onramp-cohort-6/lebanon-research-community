'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Shield, ShieldCheck } from 'lucide-react';
import {
  membershipRoleSchema,
  type MemberListResponse,
  type MembershipRole,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { formatDate, plural, roleLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ResearcherAvatar } from '@/components/researcher-avatar';

type Member = MemberListResponse['members'][number];

const roleIcon = { ADMIN: ShieldCheck, MODERATOR: Shield, MEMBER: null };

/** The members, with a role picker for an admin and a summary of the roles. */
export function MemberList({
  members,
  viewerId,
  isAdmin,
  clubName,
  changeRole,
}: {
  members: Member[];
  viewerId: string | undefined;
  isAdmin: boolean;
  clubName: string | undefined;
  changeRole: (userId: string, role: MembershipRole) => Promise<void>;
}) {
  // An admin stepping down asks first; the choice waits here
  const [steppingDown, setSteppingDown] = useState<MembershipRole | null>(null);

  const { admins, moderators } = useMemo(
    () => ({
      admins: members.filter((m) => m.role === 'ADMIN').length,
      moderators: members.filter((m) => m.role === 'MODERATOR').length,
    }),
    [members],
  );
  const summary = [
    plural(members.length, 'member'),
    plural(admins, 'admin'),
    ...(moderators ? [plural(moderators, 'moderator')] : []),
  ].join(' · ');

  const apply = async (m: Member, role: MembershipRole) => {
    try {
      await changeRole(m.user.id, role);
      toast.success(`${m.user.name} is now ${roleLabel[role]}.`);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The role could not be changed.',
      );
    }
  };

  const pick = (m: Member, value: string) => {
    const role = membershipRoleSchema.parse(value);
    if (role === m.role) return;
    if (m.user.id === viewerId && m.role === 'ADMIN') {
      setSteppingDown(role);
      return;
    }
    void apply(m, role);
  };

  const me = members.find((m) => m.user.id === viewerId);
  const confirmStepDown = () => {
    const role = steppingDown;
    setSteppingDown(null);
    if (me && role) void apply(me, role);
  };

  return (
    <section>
      <h2 className="text-lg">Members</h2>
      <p className="mb-3 text-sm text-gray-600">{summary}</p>
      <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card">
        {members.map((m) => {
          const Icon = roleIcon[m.role];
          const onlyAdmin =
            m.user.id === viewerId && m.role === 'ADMIN' && admins <= 1;
          const picker = (
            <Select
              value={m.role}
              onValueChange={(value) => pick(m, value)}
              disabled={onlyAdmin}
            >
              <SelectTrigger
                size="sm"
                className="w-32 bg-card"
                aria-label={`Role of ${m.user.name}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {membershipRoleSchema.options.map((role) => (
                  <SelectItem key={role} value={role}>
                    {roleLabel[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
          return (
            <li key={m.user.id} className="flex items-center gap-3 px-4 py-3">
              <ResearcherAvatar name={m.user.name} size="sm" />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/community/${m.user.id}`}
                  className="block truncate text-sm font-medium text-ink hover:text-cedar-800"
                >
                  {m.user.name}
                </Link>
                <p className="truncate text-xs text-gray-600">
                  {m.user.headline}
                </p>
                <p className="text-xs text-gray-500">
                  Joined {formatDate(m.joinedAt)}
                </p>
              </div>
              {!isAdmin ? (
                <span className="eyebrow flex items-center gap-1">
                  {Icon && <Icon className="size-3.5" aria-hidden />}
                  {roleLabel[m.role]}
                </span>
              ) : onlyAdmin ? (
                <Tooltip>
                  {/* A disabled control takes no focus or hover: the span does */}
                  <TooltipTrigger asChild>
                    <span tabIndex={0}>{picker}</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    You are the only admin. Make someone else an admin first.
                  </TooltipContent>
                </Tooltip>
              ) : (
                picker
              )}
            </li>
          );
        })}
      </ul>
      <Dialog
        open={steppingDown !== null}
        onOpenChange={(open) => !open && setSteppingDown(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Step down as admin?</DialogTitle>
            <DialogDescription>
              You will lose admin rights in {clubName ?? 'this club'}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSteppingDown(null)}>
              Cancel
            </Button>
            <Button onClick={confirmStepDown}>Step down</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

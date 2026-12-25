'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  Loader2,
  Lock,
  MapPin,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  ClubDetailResponse,
  ClubRatingCreateRequest,
} from '@repo/contracts';
import { useClub } from '@/hooks/use-clubs';
import { ApiError } from '@/lib/api';
import { joinPolicyLabel, kindLabel, roleLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ClubSettingsDialog } from '@/components/club-settings-dialog';
import { StarDisplay, StarInput } from '@/components/stars';
import { RankingExplainer } from '@/components/ranking-explainer';
import { ErrorPanel } from '@/components/state-panel';

function JoinAction({
  club,
  join,
  cancelJoin,
}: {
  club: ClubDetailResponse;
  join: (b?: { message?: string }) => Promise<ClubDetailResponse>;
  cancelJoin: () => Promise<ClubDetailResponse>;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const updated = await join(message ? { message } : {});
      toast.success(
        updated.myRole
          ? `You joined ${club.name}.`
          : 'Join request sent. An admin will review it.',
      );
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The request could not be sent.',
      );
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await cancelJoin();
      toast.success('Request cancelled.');
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The request could not be cancelled.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (club.myRole) {
    return (
      <Button asChild className="w-full">
        <Link href={`/w/${club.slug}`}>
          Open workspace <ArrowRight className="h-4 w-4" />
        </Link>
      </Button>
    );
  }
  if (club.hasPendingJoinRequest) {
    return (
      <div className="space-y-2">
        <Button disabled variant="outline" className="w-full">
          <Clock3 className="h-4 w-4" /> Request pending
        </Button>
        <Button
          variant="outline"
          onClick={cancel}
          disabled={busy}
          className="w-full"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <X className="h-4 w-4" />
          )}{' '}
          Cancel request
        </Button>
      </div>
    );
  }
  if (club.joinPolicy === 'INVITE_ONLY') {
    return (
      <p className="rounded-md bg-gray-100 px-3 py-2.5 text-sm text-gray-700">
        Invite only. Ask an admin for an invitation.
      </p>
    );
  }
  if (club.joinPolicy === 'OPEN') {
    return (
      <Button onClick={submit} disabled={busy} className="w-full">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Join club
      </Button>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="w-full">Request to join</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Request to join {club.name}
          </DialogTitle>
          <DialogDescription>
            Admins see your message, your verified achievements and mutual
            connections.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="join-msg">Message to the admins (optional)</Label>
          <Textarea
            id="join-msg"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={500}
            rows={4}
            placeholder="What do you hope to read or contribute?"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Why the viewer cannot rate the club, and what they can do about it. */
function rateBlockedText(club: ClubDetailResponse) {
  switch (club.rateBlockedReason) {
    case 'IS_ADMIN':
      return 'Admins cannot rate their own club, which keeps rankings fair. Ask your members to rate it.';
    case 'IS_FOUNDER':
      return 'Founders cannot rate their own club, which keeps rankings fair. Ask your members to rate it.';
    case 'NOT_MEMBER':
      if (club.hasPendingJoinRequest) {
        return 'Only members can rate this club. You can rate it once an admin accepts your request.';
      }
      return club.joinPolicy === 'INVITE_ONLY'
        ? 'Only members can rate this club. You can rate it once an admin invites you.'
        : 'Only members can rate this club. Join it first.';
    default:
      return null;
  }
}

type SubScoreKey = 'clarity' | 'activity' | 'mentorship';
const SUB_SCORES: { key: SubScoreKey; label: string }[] = [
  { key: 'clarity', label: 'Clarity' },
  { key: 'activity', label: 'Activity' },
  { key: 'mentorship', label: 'Mentorship' },
];

function RateAction({
  club,
  rate,
}: {
  club: ClubDetailResponse;
  rate: (b: ClubRatingCreateRequest) => Promise<ClubDetailResponse>;
}) {
  const mine = club.myRating;
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(mine?.stars ?? 0);
  // 0 means not given; the request sends null for it
  const [subs, setSubs] = useState<Record<SubScoreKey, number>>({
    clarity: mine?.clarity ?? 0,
    activity: mine?.activity ?? 0,
    mentorship: mine?.mentorship ?? 0,
  });
  const [review, setReview] = useState(mine?.review ?? '');
  const [busy, setBusy] = useState(false);

  // Opening the editor starts from the saved rating, which may have changed
  // since this component mounted (another device); edits stay while it is open
  const openEditor = (next: boolean) => {
    if (next) {
      setStars(mine?.stars ?? 0);
      setSubs({
        clarity: mine?.clarity ?? 0,
        activity: mine?.activity ?? 0,
        mentorship: mine?.mentorship ?? 0,
      });
      setReview(mine?.review ?? '');
    }
    setOpen(next);
  };

  const blockedText = rateBlockedText(club);
  if (blockedText) {
    return <p className="text-sm text-gray-600">{blockedText}</p>;
  }

  const submit = async () => {
    setBusy(true);
    try {
      await rate({
        stars,
        clarity: subs.clarity || null,
        activity: subs.activity || null,
        mentorship: subs.mentorship || null,
        review: review.trim() || null,
      });
      toast.success('Rating saved.');
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The rating could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={openEditor}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full bg-card">
          {mine
            ? `Your rating: ${mine.stars} star${mine.stars === 1 ? '' : 's'} · Edit`
            : 'Rate this club'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Rate {club.name}
          </DialogTitle>
          <DialogDescription>
            One rating per member. You can change it later.
          </DialogDescription>
        </DialogHeader>
        <StarInput value={stars} onChange={setStars} label="Overall rating" />
        <div className="space-y-3">
          <p className="text-sm font-medium text-ink">
            Details{' '}
            <span className="font-normal text-gray-600">(optional)</span>
          </p>
          {SUB_SCORES.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <span className="w-24 text-sm text-gray-700">{label}</span>
              <StarInput
                value={subs[key]}
                onChange={(v) => setSubs((prev) => ({ ...prev, [key]: v }))}
                label={label}
                size="sm"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-16 px-2"
                disabled={subs[key] === 0}
                onClick={() => setSubs((prev) => ({ ...prev, [key]: 0 }))}
                aria-label={`Clear ${label.toLowerCase()}`}
              >
                <X className="h-3.5 w-3.5" /> Clear
              </Button>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <Label htmlFor="review">Review (optional)</Label>
          <Textarea
            id="review"
            value={review}
            onChange={(e) => setReview(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="What makes the sessions useful?"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy || stars === 0}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save rating
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SubScore({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="grid grid-cols-[88px_1fr_32px] items-center gap-3 text-sm">
      <span className="text-gray-600">{label}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-gray-200">
        <span
          className="block h-full rounded-full bg-foreground"
          style={{ width: `${((value ?? 0) / 5) * 100}%` }}
        />
      </span>
      <span className="text-right font-mono text-xs text-gray-700 tabular-nums">
        {value?.toFixed(1) ?? '–'}
      </span>
    </div>
  );
}

export default function ClubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { club, error, isLoading, join, cancelJoin, rate, update } =
    useClub(slug);

  if (error && !club) return <ErrorPanel error={error} />;
  if (isLoading || !club) return <Skeleton className="h-80 rounded-lg" />;

  return (
    <div className="space-y-5">
      <Link
        href="/clubs"
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> All clubs
      </Link>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <header className="space-y-3">
            <p className="eyebrow">
              {kindLabel[club.kind]}
              {club.institution && ` · ${club.institution}`}
              {club.myRole && (
                <span className="text-cedar-700">
                  {' '}
                  · You are {roleLabel[club.myRole].toLowerCase()}
                </span>
              )}
            </p>
            <h1>{club.name}</h1>
            <p className="max-w-2xl text-[15px] leading-relaxed text-gray-700">
              {club.description}
            </p>
          </header>

          <dl className="grid gap-4 rounded-3xl border border-border bg-card p-4 sm:grid-cols-2">
            {[
              {
                icon: club.city ? MapPin : Video,
                label: 'Where',
                value: club.city ?? 'Online',
              },
              { icon: CalendarDays, label: 'Cadence', value: club.cadence },
              {
                icon: Users,
                label: 'Members',
                value: `${club.memberCount} members`,
              },
              {
                icon: Lock,
                label: 'Joining',
                value: joinPolicyLabel[club.joinPolicy],
              },
            ].map((row) => (
              <div key={row.label} className="flex items-start gap-3">
                <row.icon className="mt-0.5 h-4 w-4 text-cedar-700" />
                <div>
                  <dt className="eyebrow">{row.label}</dt>
                  <dd className="text-sm font-medium text-ink">{row.value}</dd>
                </div>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap gap-1.5">
            {club.subtopics.map((t) => (
              <span
                key={t}
                className="rounded-full bg-cedar-50 px-2.5 py-0.5 text-xs text-cedar-800"
              >
                {t}
              </span>
            ))}
          </div>

          <p className="text-sm text-gray-600">
            {club.founder && (
              <>
                Founded by{' '}
                <Link
                  href={`/community/${club.founder.id}`}
                  className="font-medium text-cedar-700 hover:underline"
                >
                  {club.founder.name}
                </Link>
                .{' '}
              </>
            )}
            The paper library, notes and AI reading help are private to members.
          </p>
        </div>

        <aside className="space-y-4">
          <section className="rounded-3xl border border-border bg-card p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow">Ranked score</p>
                <p className="font-display text-4xl leading-tight font-semibold text-ink tabular-nums">
                  {club.score.toFixed(2)}
                </p>
              </div>
              <RankingExplainer />
            </div>
            <p className="mt-1 flex items-center gap-2 text-sm text-gray-600">
              <StarDisplay value={club.ratingAverage} />
              {club.ratingCount > 0
                ? `${club.ratingAverage?.toFixed(2)} average from ${club.ratingCount} rating${club.ratingCount === 1 ? '' : 's'}`
                : 'No ratings yet'}
            </p>
            <div className="mt-5 space-y-2.5 border-t border-gray-200 pt-4">
              <SubScore label="Clarity" value={club.subScores.clarity} />
              <SubScore label="Activity" value={club.subScores.activity} />
              <SubScore label="Mentorship" value={club.subScores.mentorship} />
            </div>
          </section>
          <section className="space-y-3 rounded-3xl border border-border bg-card p-4">
            <JoinAction club={club} join={join} cancelJoin={cancelJoin} />
            {club.myRole === 'ADMIN' && (
              <ClubSettingsDialog club={club} update={update} />
            )}
            <RateAction
              key={club.myRating?.stars ?? 0}
              club={club}
              rate={rate}
            />
          </section>
        </aside>
      </div>
    </div>
  );
}

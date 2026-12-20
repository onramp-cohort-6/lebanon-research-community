import Link from 'next/link';
import type { ClubSessionResponse } from '@repo/contracts';
import { Clock, MapPin, Video } from 'lucide-react';
import { formatSessionTime } from '@/lib/format';

export function SessionItem({
  session,
  showWorkspace = true,
  action,
}: {
  session: ClubSessionResponse;
  showWorkspace?: boolean;
  action?: React.ReactNode;
}) {
  const t = formatSessionTime(session.startsAt);
  return (
    <li className="flex gap-4 py-3.5">
      <div className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-md border border-border bg-card">
        <span className="font-display text-xl leading-none font-semibold text-ink">
          {t.day}
        </span>
        <span className="mt-0.5 font-mono text-[10px] text-gray-500 uppercase">
          {t.month}
        </span>
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium leading-snug text-ink">{session.title}</p>
        <p className="flex items-center gap-1 text-xs text-gray-600">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          {t.weekdayTime}
          {session.host && ` · hosted by ${session.host.name}`}
        </p>
        <p className="flex items-center gap-1 text-xs text-gray-500">
          {session.location ? (
            <MapPin className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Video className="h-3.5 w-3.5 shrink-0" />
          )}
          {session.location}
          {session.location && session.meetingUrl && (
            <span aria-hidden="true">·</span>
          )}
          {session.meetingUrl && (
            <a
              href={session.meetingUrl}
              className="text-cedar-700 hover:underline"
              target="_blank"
              rel="noreferrer"
            >
              Join online
            </a>
          )}
          {showWorkspace && (
            <>
              <span aria-hidden="true">·</span>
              <Link
                href={`/w/${session.workspace.slug}`}
                className="truncate text-cedar-700 hover:underline"
              >
                {session.workspace.name}
              </Link>
            </>
          )}
        </p>
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </li>
  );
}

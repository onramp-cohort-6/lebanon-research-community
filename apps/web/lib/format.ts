import type {
  AchievementType,
  DateField,
  JoinPolicy,
  MembershipRole,
  OrganizationKind,
  OrganizationStatus,
  OrganizationUnitKind,
  PaperAddPolicy,
  PaperType,
  WorkspaceKind,
} from '@repo/contracts';

export const achievementTypeLabel: Record<AchievementType, string> = {
  PUBLICATION: 'Publication',
  GRANT: 'Grant',
  AWARD: 'Award',
  PATENT: 'Patent',
  CONFERENCE: 'Conference talk',
  DATASET: 'Dataset',
};

export const joinPolicyLabel: Record<JoinPolicy, string> = {
  OPEN: 'Open to join',
  APPROVAL_REQUIRED: 'Approval required',
  INVITE_ONLY: 'Invite only',
};

export const paperAddPolicyLabel: Record<PaperAddPolicy, string> = {
  MODERATORS: 'Admins and moderators',
  MEMBERS: 'All members',
};

export const roleLabel: Record<MembershipRole, string> = {
  ADMIN: 'Admin',
  MODERATOR: 'Moderator',
  MEMBER: 'Member',
};

export const kindLabel: Record<WorkspaceKind, string> = {
  CLUB: 'Club',
  LAB: 'Lab',
};

export const organizationKindLabel: Record<OrganizationKind, string> = {
  UNIVERSITY: 'University',
  COMPANY: 'Company',
  RESEARCH_CENTRE: 'Research centre',
  NGO: 'NGO',
  GOVERNMENT: 'Government body',
};

export const unitKindLabel: Record<OrganizationUnitKind, string> = {
  FACULTY: 'Faculty',
  SCHOOL: 'School',
  DEPARTMENT: 'Department',
  DIVISION: 'Division',
  CENTRE: 'Centre',
  OTHER: 'Unit',
};

export const organizationStatusLabel: Record<OrganizationStatus, string> = {
  PENDING: 'Request waiting',
  ACTIVE: 'Listed',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
};

export function formatDate(
  value: DateField,
  opts: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  },
) {
  return new Date(value).toLocaleDateString('en-GB', opts);
}

export function formatSessionTime(value: DateField) {
  const d = new Date(value);
  return {
    day: d.toLocaleDateString('en-GB', { day: '2-digit' }),
    month: d.toLocaleDateString('en-GB', { month: 'short' }),
    weekdayTime: d.toLocaleString('en-GB', {
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export function authorLine(authors: string[], max = 3) {
  if (authors.length === 0) return 'Authors pending';
  return authors.length > max
    ? `${authors.slice(0, max).join(', ')} et al.`
    : authors.join(', ');
}

const compact = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** 1224 -> "1.2K" */
export function compactNumber(n: number) {
  return compact.format(n);
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "3 days ago", "yesterday", "in 2 hours" */
export function timeAgo(value: DateField) {
  const seconds = (new Date(value).getTime() - Date.now()) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['week', 604_800],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size)
      return relative.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

/** plural(1, 'paper') -> "1 paper", plural(3, 'paper') -> "3 papers" */
export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** "Verified" is not used here: it means an institution confirmed something. */
export const paperTypeLabel: Record<PaperType, string | null> = {
  PUBLISHED_PAPER: 'Published',
  PREPRINT: 'Preprint, not peer reviewed',
  REPORT: 'Report, not peer reviewed',
  THESIS: 'Thesis, not peer reviewed',
  OTHER: null, // a dataset or a whole journal
};

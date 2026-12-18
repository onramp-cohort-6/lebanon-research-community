/**
 * Mock verification queue for institution admins. The demo viewer administers
 * AUB. The real API returns 403 to anyone who is not an OrganizationAdmin and
 * only lists entries that name an institution the caller administers.
 */
import {
  achievementReviewRequestSchema,
  verificationQueueRequestSchema,
  type AchievementResponse,
  type VerificationItemResponse,
  type VerificationQueueResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import * as db from './fixtures';
import type { Handler } from './index';
import { parse } from './index';

const daysAgo = (d: number) =>
  new Date(Date.now() - d * 86_400_000).toISOString();

const time = (d: string | Date | null) => (d ? new Date(d).getTime() : 0);

const administered = [db.institutions.aub];
const reviewer = { id: db.id(990), name: 'You' };

function item(
  n: number,
  ownerN: number,
  type: AchievementResponse['type'],
  title: string,
  year: number,
  submittedDaysAgo: number,
  proofUrl: string | null,
  decided?: {
    status: 'VERIFIED' | 'REJECTED';
    daysAgo: number;
    reason?: string;
  },
): VerificationItemResponse {
  const r = db.researchers.find((x) => x.id === db.id(ownerN));
  if (!r) throw new Error(`fixture researcher ${ownerN} missing`);
  const institution = db.institutions.aub;
  return {
    id: db.id(n),
    type,
    title,
    year,
    proofUrl,
    institution,
    unit: null,
    status: decided?.status ?? 'PENDING',
    verifiedAt:
      decided?.status === 'VERIFIED' ? daysAgo(decided.daysAgo) : null,
    rejectionReason: decided?.reason ?? null,
    owner: {
      id: r.id,
      name: r.name,
      headline: r.headline,
      primaryAffiliation: r.primaryAffiliation,
    },
    affiliationMatches: r.primaryAffiliation?.id === institution.id,
    submittedAt: daysAgo(submittedDaysAgo),
    reviewedAt: decided ? daysAgo(decided.daysAgo) : null,
    reviewedBy: decided ? { id: db.id(991), name: 'Samir Khalil' } : null,
  };
}

const items: VerificationItemResponse[] = [
  item(
    714,
    1,
    'PUBLICATION',
    'Dialect robustness of Arabic language models',
    2026,
    0.2,
    'https://doi.org/10.18653/v1/2026.acl-long.214',
  ),
  item(
    711,
    3,
    'PUBLICATION',
    'Self-supervised segmentation of fetal ultrasound',
    2026,
    1,
    'https://doi.org/10.1109/tmi.2026.0711',
  ),
  item(
    712,
    4,
    'DATASET',
    'Beirut traffic sensor dataset',
    2025,
    2,
    'https://doi.org/10.5281/zenodo.712',
  ),
  item(713, 6, 'GRANT', 'Arabic speech corpus extension', 2026, 3, null),
  item(
    715,
    1,
    'AWARD',
    'AUB Teaching Excellence Award',
    2025,
    4,
    'https://www.aub.edu.lb/news/2025/teaching-awards',
  ),
  item(
    716,
    1,
    'CONFERENCE',
    'Invited talk: evaluating Arabic LLMs, ArabicNLP 2025',
    2025,
    12,
    'https://arabicnlp2025.example.org/program',
    { status: 'VERIFIED', daysAgo: 10 },
  ),
  item(
    717,
    5,
    'PUBLICATION',
    'Vaccination coverage gaps in North Lebanon',
    2024,
    15,
    'https://doi.org/10.0000/demo.717',
    {
      status: 'REJECTED',
      daysAgo: 13,
      reason:
        'This paper lists Lebanese University as the only affiliation. Please ask LU to verify it.',
    },
  ),
];

export const verificationRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/achievements/verification-queue',
    ({ query }): VerificationQueueResponse => {
      const req = parse(
        verificationQueueRequestSchema,
        Object.fromEntries(query.entries()),
      );
      if (
        req.institutionId &&
        !administered.some((i) => i.id === req.institutionId)
      )
        throw new ApiError(403, 'You are not an admin of this institution.');
      const institutionId = req.institutionId ?? administered[0]!.id;
      const mine = items.filter((a) => a.institution?.id === institutionId);
      const q = req.q?.toLowerCase();
      const filtered = mine
        .filter((a) => a.status === req.status)
        .filter((a) => !req.type || a.type === req.type)
        .filter(
          (a) =>
            !q ||
            a.title.toLowerCase().includes(q) ||
            a.owner.name.toLowerCase().includes(q),
        )
        // Oldest first while waiting (fair order), newest decision first in history
        .sort((a, b) =>
          req.status === 'PENDING'
            ? time(a.submittedAt) - time(b.submittedAt)
            : time(b.reviewedAt) - time(a.reviewedAt),
        );
      const count = (s: VerificationItemResponse['status']) =>
        mine.filter((a) => a.status === s).length;
      return {
        items: filtered,
        counts: {
          pending: count('PENDING'),
          verified: count('VERIFIED'),
          rejected: count('REJECTED'),
        },
        institutions: administered,
      };
    },
  ],

  [
    'PATCH',
    '/achievements/:id/review',
    ({ params, body }): AchievementResponse => {
      const a = items.find((x) => x.id === params.id);
      if (!a) throw new ApiError(404, 'Achievement not found.');
      if (!administered.some((i) => i.id === a.institution?.id))
        throw new ApiError(
          403,
          'Only an admin of the named institution can review this entry.',
        );
      if (a.status !== 'PENDING')
        throw new ApiError(409, 'This entry has already been reviewed.');
      const input = parse(achievementReviewRequestSchema, body);
      const now = new Date().toISOString();
      Object.assign(a, {
        status: input.decision === 'VERIFY' ? 'VERIFIED' : 'REJECTED',
        verifiedAt: input.decision === 'VERIFY' ? now : null,
        rejectionReason: input.decision === 'REJECT' ? input.reason : null,
        reviewedAt: now,
        reviewedBy: reviewer,
      });
      return a;
    },
  ],
];

/** m in the Bayesian score: how many ratings a club needs before its own average outweighs the platform's. */
export const RANKING_WEIGHT = 10;

/** A rating as the member gave it; a sub-score they left out is null. */
export type Scores = {
  stars: number;
  clarity: number | null;
  activity: number | null;
  mentorship: number | null;
};

/** What one rating adds to the counters on `workspace`. */
export type Deltas = {
  count: number;
  sum: number;
  clarityCount: number;
  claritySum: number;
  activityCount: number;
  activitySum: number;
  mentorshipCount: number;
  mentorshipSum: number;
};

/**
 * The club's score: (sum + m·C) / (count + m), the same as
 * v/(v+m)·R + m/(v+m)·C with v the count, R the average and C the platform
 * average. A club with no ratings gets C.
 */
export function bayesianScore(
  count: number,
  sum: number,
  platformAverage: number,
): number {
  return (sum + RANKING_WEIGHT * platformAverage) / (count + RANKING_WEIGHT);
}

const present = (value: number | null) => (value === null ? 0 : 1);

/**
 * The change a rating makes to the counters: a first rating (previous is
 * null) adds one to the count, an edit adds none. A sub-score counts when it
 * is given, so adding one adds 1 to its count, changing it adds 0 and
 * removing it subtracts 1.
 */
export function ratingDeltas(previous: Scores | null, next: Scores): Deltas {
  const sub = (key: 'clarity' | 'activity' | 'mentorship') => ({
    count: present(next[key]) - present(previous?.[key] ?? null),
    sum: (next[key] ?? 0) - (previous?.[key] ?? 0),
  });
  const clarity = sub('clarity');
  const activity = sub('activity');
  const mentorship = sub('mentorship');
  return {
    count: previous ? 0 : 1,
    sum: next.stars - (previous?.stars ?? 0),
    clarityCount: clarity.count,
    claritySum: clarity.sum,
    activityCount: activity.count,
    activitySum: activity.sum,
    mentorshipCount: mentorship.count,
    mentorshipSum: mentorship.sum,
  };
}

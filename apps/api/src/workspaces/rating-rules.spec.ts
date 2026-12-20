import {
  RANKING_WEIGHT,
  bayesianScore,
  ratingDeltas,
  type Scores,
} from './rating-rules';

const bare = (stars: number): Scores => ({
  stars,
  clarity: null,
  activity: null,
  mentorship: null,
});

describe('bayesianScore', () => {
  it('uses m = 10', () => {
    expect(RANKING_WEIGHT).toBe(10);
  });

  it('scores 25 ratings summing 120 at 4.60 when C is 4.1', () => {
    expect(bayesianScore(25, 120, 4.1)).toBeCloseTo(4.6, 2);
  });

  it('scores one rating of 5 at 4.18 when C is 4.1', () => {
    expect(bayesianScore(1, 5, 4.1)).toBeCloseTo(4.18, 2);
  });

  it('gives a club with no ratings the platform average', () => {
    expect(bayesianScore(0, 0, 4.1)).toBeCloseTo(4.1, 10);
  });
});

describe('ratingDeltas', () => {
  it('counts a first rating, with the sub-scores it gives', () => {
    expect(
      ratingDeltas(null, {
        stars: 4,
        clarity: 5,
        activity: null,
        mentorship: 3,
      }),
    ).toEqual({
      count: 1,
      sum: 4,
      clarityCount: 1,
      claritySum: 5,
      activityCount: 0,
      activitySum: 0,
      mentorshipCount: 1,
      mentorshipSum: 3,
    });
  });

  it('adds no rating on an edit, only the change in stars', () => {
    expect(ratingDeltas(bare(4), bare(2))).toEqual({
      count: 0,
      sum: -2,
      clarityCount: 0,
      claritySum: 0,
      activityCount: 0,
      activitySum: 0,
      mentorshipCount: 0,
      mentorshipSum: 0,
    });
  });

  it('adds, changes and removes sub-scores on an edit', () => {
    const previous: Scores = {
      stars: 3,
      clarity: 4,
      activity: 2,
      mentorship: null,
    };
    const next: Scores = {
      stars: 5,
      clarity: null, // removed
      activity: 5, // changed
      mentorship: 3, // added
    };
    expect(ratingDeltas(previous, next)).toEqual({
      count: 0,
      sum: 2,
      clarityCount: -1,
      claritySum: -4,
      activityCount: 0,
      activitySum: 3,
      mentorshipCount: 1,
      mentorshipSum: 3,
    });
  });
});

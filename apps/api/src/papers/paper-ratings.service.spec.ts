import { toRatingResponse } from './paper-ratings.service';

describe('toRatingResponse', () => {
  it('rounds the mean to one decimal', () => {
    expect(toRatingResponse(29 / 7, 7, 5)).toEqual({
      average: 4.1,
      count: 7,
      mine: 5,
    });
    expect(toRatingResponse(14 / 3, 3, 4).average).toBe(4.7);
    expect(toRatingResponse(4.25, 4, 4).average).toBe(4.3);
  });

  it('has no average and no rating of mine when nobody has rated', () => {
    expect(toRatingResponse(null, 0, undefined)).toEqual({
      average: null,
      count: 0,
      mine: null,
    });
  });

  it('gives the club average to a member who has not rated', () => {
    expect(toRatingResponse(3, 2, undefined)).toEqual({
      average: 3,
      count: 2,
      mine: null,
    });
  });
});

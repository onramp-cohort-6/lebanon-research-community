import { schedulesDailyEmail } from './club-updates.module';

describe('schedulesDailyEmail', () => {
  it('schedules the daily summary in production and development', () => {
    expect(schedulesDailyEmail('production')).toBe(true);
    expect(schedulesDailyEmail('development')).toBe(true);
    expect(schedulesDailyEmail(undefined)).toBe(true);
  });

  it('leaves it out of test runs', () => {
    expect(schedulesDailyEmail('test')).toBe(false);
  });
});

export const PAPER_SUBMISSION_QUEUE = 'paper-submission';

export const PAPER_SUBMISSION_JOBS = { CHECK: 'check', SWEEP: 'sweep' };

/** A sweep this often queues again a check still waiting after this long. */
export const SUBMISSION_SWEEP_EVERY_MS = 5 * 60 * 1000;
export const STUCK_SUBMISSION_AFTER_MS = 5 * 60 * 1000;
export const SUBMISSION_SWEEP_BATCH = 200;

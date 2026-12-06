import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Job, median, seconds, summarize } from '../scripts/lib/timings.ts';

test('median of odd and even counts', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('seconds between two timestamps, null when one is missing', () => {
  assert.equal(seconds('2026-12-06T20:00:00Z', '2026-12-06T20:00:31Z'), 31);
  assert.equal(seconds('2026-12-06T20:00:00Z', null), null);
});

test('summarize groups jobs by name, counts failures and takes step medians', () => {
  const job = (name: string, s: number, conclusion = 'success'): Job => ({
    name,
    conclusion,
    started_at: '2026-12-06T20:00:00Z',
    completed_at: new Date(Date.parse('2026-12-06T20:00:00Z') + s * 1000).toISOString(),
    steps: [
      {
        name: 'tests',
        conclusion,
        started_at: '2026-12-06T20:00:00Z',
        completed_at: `2026-12-06T20:00:0${s % 10}Z`,
      },
    ],
  });
  const [services, compose] = summarize([
    job('services', 30),
    job('services', 34),
    job('services', 32),
    job('compose', 40, 'failure'),
  ]);
  assert.deepEqual(
    {
      job: services.job,
      runs: services.runs,
      failed: services.failed,
      median: services.medianSeconds,
    },
    { job: 'services', runs: 3, failed: 0, median: 32 },
  );
  assert.equal(services.steps[0].medianSeconds, 2);
  assert.equal(compose.failed, 1);
});

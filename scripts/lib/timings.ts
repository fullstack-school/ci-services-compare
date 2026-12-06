// Turns GitHub Actions job records into the numbers the article quotes.

export type Step = {
  name: string;
  conclusion: string | null;
  started_at: string | null;
  completed_at: string | null;
};
export type Job = {
  name: string;
  conclusion: string | null;
  started_at: string;
  completed_at: string | null;
  steps?: Step[];
};

export function seconds(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  return (Date.parse(end) - Date.parse(start)) / 1000;
}

export function median(values: number[]): number {
  if (values.length === 0) throw new Error('median of nothing');
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// #region summarize
export function summarize(jobs: Job[]) {
  const byName = new Map<string, Job[]>();
  for (const job of jobs) byName.set(job.name, [...(byName.get(job.name) ?? []), job]);

  return [...byName].map(([name, runs]) => {
    const done = runs.filter((j) => j.completed_at);
    const steps = new Map<string, number[]>();
    for (const job of done) {
      for (const step of job.steps ?? []) {
        const s = seconds(step.started_at, step.completed_at);
        if (s !== null) steps.set(step.name, [...(steps.get(step.name) ?? []), s]);
      }
    }
    return {
      job: name,
      runs: done.length,
      failed: done.filter((j) => j.conclusion !== 'success').length,
      medianSeconds: median(done.map((j) => seconds(j.started_at, j.completed_at) ?? 0)),
      minSeconds: Math.min(...done.map((j) => seconds(j.started_at, j.completed_at) ?? 0)),
      maxSeconds: Math.max(...done.map((j) => seconds(j.started_at, j.completed_at) ?? 0)),
      steps: [...steps].map(([step, values]) => ({ step, medianSeconds: median(values) })),
    };
  });
}
// #endregion

// #region serviceWait
// How long the runner waited for service health checks before the first step, from a job's log:
// "##[group]Waiting for all services to be ready" until the last "service is healthy." line.
export function serviceWait(log: string): number | null {
  const stamp = (line: string | undefined) => (line ? Date.parse(line.slice(0, 28)) : Number.NaN);
  const lines = log.split('\n');
  const start = stamp(lines.find((l) => l.includes('Waiting for all services to be ready')));
  const end = stamp(lines.findLast((l) => /service is healthy\.$/.test(l.trimEnd())));
  return Number.isNaN(start) || Number.isNaN(end) ? null : Math.round((end - start) / 100) / 10;
}
// #endregion

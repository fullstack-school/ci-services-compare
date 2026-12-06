// Reads the latest runs of the compare workflow from the GitHub API and writes results/timings.json.
// Usage: node scripts/measure.ts [runs=12] [commit]   (default commit: the newest one with a run)
// GITHUB_TOKEN raises the rate limit and lets it read job logs for the service-container waits.
import { writeFileSync } from 'node:fs';
import { type Job, median, serviceWait, summarize } from './lib/timings.ts';

const repo = process.env.GITHUB_REPOSITORY ?? 'fullstack-school/ci-services-compare';
const want = Number(process.argv[2] ?? 12);
const headers: Record<string, string> = { accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(path: string) {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, { headers });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const { workflow_runs } = await get(
  `/actions/workflows/compare.yml/runs?branch=main&status=completed&per_page=100`,
);
// Only runs of one commit, so every number comes from the same code.
const prefix = process.argv[3] ?? workflow_runs[0]?.head_sha ?? '';
const runs = workflow_runs
  .filter((r: { head_sha: string }) => r.head_sha.startsWith(prefix))
  .slice(0, want);
const jobs: Job[] = [];
for (const run of runs) jobs.push(...(await get(`/actions/runs/${run.id}/jobs?per_page=50`)).jobs);

const summary = summarize(jobs);

// Job logs need a token (any token that can read public repos). Without one, skip the service waits.
const waits: Record<string, number[]> = {};
if (process.env.GITHUB_TOKEN) {
  for (const job of jobs as (Job & { id: number })[]) {
    if (!job.name.startsWith('services')) continue;
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${job.id}/logs`, {
      headers,
    });
    const wait = res.ok ? serviceWait(await res.text()) : null;
    if (wait !== null) waits[job.name] = [...(waits[job.name] ?? []), wait];
  }
}
const serviceWaits = Object.entries(waits).map(([job, values]) => ({
  job,
  medianSeconds: median(values),
  minSeconds: Math.min(...values),
  maxSeconds: Math.max(...values),
  runs: values.length,
}));
writeFileSync(
  'results/timings.json',
  `${JSON.stringify(
    {
      repo,
      runs: runs.map(
        (r: { id: number; html_url: string; created_at: string; head_sha: string }) => ({
          id: r.id,
          url: r.html_url,
          created: r.created_at,
          sha: r.head_sha,
        }),
      ),
      summary,
      serviceWaits,
    },
    null,
    2,
  )}\n`,
);
for (const w of serviceWaits) {
  console.log(`${w.job.padEnd(21)} waited for healthy Postgres: median ${w.medianSeconds}s`);
}
for (const s of summary) {
  console.log(
    `${s.job.padEnd(21)} median ${s.medianSeconds}s  (${s.minSeconds}-${s.maxSeconds}s, ${s.runs} runs, ${s.failed} failed)`,
  );
}

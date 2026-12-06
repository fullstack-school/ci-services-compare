// Reads the latest runs of the compare workflow from the GitHub API and writes results/timings.json.
// Usage: node scripts/measure.ts [runs=10]   (GITHUB_TOKEN is optional; it only raises the rate limit)
import { writeFileSync } from 'node:fs';
import { type Job, summarize } from './lib/timings.ts';

const repo = process.env.GITHUB_REPOSITORY ?? 'fullstack-school/ci-services-compare';
const want = Number(process.argv[2] ?? 10);
const headers: Record<string, string> = { accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(path: string) {
  const res = await fetch(`https://api.github.com/repos/${repo}${path}`, { headers });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const { workflow_runs } = await get(
  `/actions/workflows/compare.yml/runs?branch=main&status=completed&per_page=${want}`,
);
const runs = workflow_runs.slice(0, want);
const jobs: Job[] = [];
for (const run of runs) jobs.push(...(await get(`/actions/runs/${run.id}/jobs?per_page=50`)).jobs);

const summary = summarize(jobs);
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
    },
    null,
    2,
  )}\n`,
);
for (const s of summary) {
  console.log(
    `${s.job.padEnd(28)} median ${s.medianSeconds}s  (${s.minSeconds}-${s.maxSeconds}s, ${s.runs} runs, ${s.failed} failed)`,
  );
}

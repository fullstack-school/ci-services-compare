# ci-services-compare

[![ci](https://github.com/fullstack-school/ci-services-compare/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/ci-services-compare/actions/workflows/ci.yml) [![compare](https://github.com/fullstack-school/ci-services-compare/actions/workflows/compare.yml/badge.svg)](https://github.com/fullstack-school/ci-services-compare/actions/workflows/compare.yml) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/github-actions-services-vs-docker-compose/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/ci-services-compare)

One API, one suite of HTTP permission tests, and five GitHub Actions jobs that get Postgres running in different ways (service containers, Docker Compose, Testcontainers), timed over 16 runs.

```console
$ GITHUB_TOKEN=… npm run measure -- 16 27c48b1
services-docs-options        waited for healthy Postgres: median 13.9s
services                     waited for healthy Postgres: median 2s
services-docs-options        median 48.5s  (34-57s, 16 runs, 0 failed)
compose                      median 42.5s  (31-63s, 16 runs, 0 failed)
services                     median 36.5s  (29-48s, 16 runs, 0 failed)
testcontainers               median 34s  (25-45s, 16 runs, 0 failed)
compose-no-wait              median 39s  (24-54s, 16 runs, 0 failed)
```

## What it shows

Measured on 6 December 2026 on GitHub's `ubuntu-24.04` runners (image 20261129.29.1, Node 24.22.3, Docker 28.0.4, Compose v2.38.2, `postgres:18-alpine`, testcontainers 12.2.2), 16 runs of commit `27c48b1`. The article is [GitHub Actions services vs Docker Compose vs Testcontainers](https://fullstack.school/github-actions-services-vs-docker-compose/).

- The three approaches finish within a few seconds of each other: median job times of 34 s for Testcontainers, 36.5 s for service containers and 42.5 s for Compose, which builds the API's image. The ranges overlap.
- The health options from GitHub's PostgreSQL tutorial (`--health-interval 10s`) cost 12 s a job. The runner waited a median 13.9 s for Postgres to be healthy, against 2 s with a 1 s interval.
- `docker compose up -d` without `--wait` failed 0 of 16 runs, because `depends_on` with `condition: service_healthy` already holds the API until Postgres is healthy.

## Run it

Needs Node 24 and Docker.

<!-- run -->
```console
$ docker compose up -d --wait --build
…
$ npm run test:http
…
ℹ pass 4
ℹ fail 0
…
```

`npm run test:tc` runs the same tests with Testcontainers starting its own Postgres, and `npm test` runs the unit tests of the timing script. `docker compose down` stops the stack.

## Use it in your project

Service containers take `command` since April 2026, so Postgres can start with test settings straight from the workflow. Keep the health interval short: the runner waits for `healthy` before the first step.

<!-- include: .github/workflows/compare.yml#services -->
```yaml
services:
  runs-on: ubuntu-24.04
  services:
    postgres:
      image: postgres:18-alpine
      command: postgres -c fsync=off -c synchronous_commit=off
      env:
        POSTGRES_PASSWORD: postgres
      ports: ['5432:5432']
      options: >-
        --health-cmd "pg_isready -U postgres"
        --health-interval 1s --health-timeout 3s --health-retries 30
  env:
    DATABASE_URL: postgres://postgres:postgres@localhost:5432/postgres
  steps:
    - uses: actions/checkout@v7
    - uses: actions/setup-node@v7
      with: { node-version-file: .nvmrc, cache: npm }
    - run: npm ci
    - name: Start the API on the runner
      run: |
        node src/server.ts > api.log 2>&1 &
        for i in $(seq 50); do curl -sf localhost:3000/health && exit 0; sleep 0.2; done
        cat api.log; exit 1
    - run: npm run test:http
```

## How it works

| File | What it does |
|---|---|
| [`src/app.ts`](src/app.ts) | The notes API on `node:http`: bearer-token users, another user's note answers 404 |
| [`src/db.ts`](src/db.ts) | The `pg` pool, the two tables and two seeded users |
| [`test/permissions.ts`](test/permissions.ts) | The four HTTP tests every job runs |
| [`test/testcontainers/permissions.test.ts`](test/testcontainers/permissions.test.ts) | Starts Postgres from the test, then the API in the same process |
| [`compose.yaml`](compose.yaml) | Postgres and the API image, each with a health check |
| [`.github/workflows/compare.yml`](.github/workflows/compare.yml) | The five jobs: `services`, `services-docs-options`, `compose`, `testcontainers`, `compose-no-wait` |
| [`scripts/measure.ts`](scripts/measure.ts) | Reads one commit's runs from the Actions API and writes [`results/timings.json`](results/timings.json) |

To collect more runs, send a `repository_dispatch` event of type `measure` (or run the workflow by hand), then run `npm run measure`. Job logs need a token, so without `GITHUB_TOKEN` the service waits are skipped.

## What the tests prove

- Postgres runs with the flags the job passed: `/health` reports `fsync` as `off` in every job, so `command:` reached the service container.
- A request without a token gets 401.
- Another user's note is a 404 to read and to delete, and it is still there afterwards.
- A list holds only the caller's notes.
- The timing script takes medians, groups jobs by name and reads the service wait from a job log (`test/timings.test.ts`).

## Limits

- 16 runs on shared hosted runners: job times varied by as much as 32 s between runs of the same job, so read the medians as a few seconds apart, not as a ranking to the second.
- GitHub records step times to the second.
- One small suite of four tests. A suite that runs for minutes makes the setup differences matter less, and a database per test file is where Testcontainers pays off.
- Service containers need Linux runners, and `command` and `entrypoint` are documented for GitHub.com, not for GitHub Enterprise Server.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/ci-services-compare/issues).

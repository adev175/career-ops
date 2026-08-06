# Mercari crawl demo

A self-contained sandbox for crawling Mercari's job boards through career-ops'
real provider layer, with a **mock profile** so nothing here touches your own
`cv.md`, `config/profile.yml`, `portals.yml`, or `data/`.

```
demo/mercari/
├── crawl-mercari.mjs          # the demo crawler
├── portals.mercari.yml        # scanner config, Mercari only
├── profile/
│   ├── cv.md                  # MOCK CV — fictional
│   └── profile.yml            # MOCK profile — fictional
├── fixtures/                  # recorded/synthetic ATS payloads for offline runs
│   ├── greenhouse-mercari.json
│   └── workable-mercari.jobs.md
└── output/                    # crawl results (gitignored)
```

## Run it

```bash
npm install                                   # once — needs js-yaml

node demo/mercari/crawl-mercari.mjs           # offline, from fixtures
node demo/mercari/crawl-mercari.mjs --live    # real HTTP against the ATS APIs
node demo/mercari/crawl-mercari.mjs --json    # machine-readable stdout
node demo/mercari/crawl-mercari.mjs --company greenhouse   # one surface only
node demo/mercari/crawl-mercari.mjs --no-write             # skip output/

# Rank against your real profile instead of the mock:
node demo/mercari/crawl-mercari.mjs --profile config/profile.yml
```

Offline output looks like this:

```
🔍 Mercari crawl demo — OFFLINE (fixtures)
   profile: Test Candidate · Tokyo, Japan
   surfaces: Mercari (Greenhouse), Mercari (Workable)

   ✅ Mercari (Greenhouse): 10 postings
   ✅ Mercari (Workable): 7 postings

📊 17 fetched → 10 kept (5 title, 2 location, 0 dup rejected)

      1  Backend Engineer, Marketplace
         Tokyo, Japan · https://job-boards.greenhouse.io/mercari/jobs/9000001
   0.67  Software Engineer, Machine Learning
         Tokyo, Japan · https://job-boards.greenhouse.io/mercari/jobs/9000002
   ...
```

Writes two files to `output/`:
- `mercari-jobs.json` — full result with counts, per-job fit, and any errors
- `pipeline-snippet.md` — paste into `data/pipeline.md` to feed the survivors
  into `/career-ops pipeline`

You can also drive the **real** scanner with this config, without touching your
own `portals.yml`:

```bash
CAREER_OPS_PORTALS=demo/mercari/portals.mercari.yml node scan.mjs --dry-run
CAREER_OPS_PORTALS=demo/mercari/portals.mercari.yml node validate-portals.mjs
```

## Network status — read this first

**`--live` does not work from inside a Claude Code web session by default.**
The egress proxy denies both endpoints:

```
❌ Mercari (Greenhouse): HTTP 403: Host not in allowlist: boards-api.greenhouse.io
❌ Mercari (Workable):   HTTP 403: Host not in allowlist: apply.workable.com
```

`careers.mercari.com` is blocked the same way. To run live, either run locally,
or add these hosts to the environment's network allowlist:

- `boards-api.greenhouse.io`
- `job-boards.greenhouse.io`
- `apply.workable.com`

That is why the fixtures exist — the whole pipeline (fetch → parse → title
filter → location filter → dedup → profile scoring → output) is exercisable
with zero network.

## About the fixtures

⚠️ **The fixtures are synthetic, not a capture of Mercari's live board.** Titles,
job IDs, and dates are invented to exercise the parsers and filters. They are
not real openings and must not be treated as such — both files say so in a
header comment.

Once you're on a network that allows the ATS hosts, replace them with a real
capture:

```bash
node demo/mercari/crawl-mercari.mjs --live --save-fixture
```

That tees each raw response into `fixtures/` before parsing, so subsequent
offline runs replay real data.

The fixtures do encode a few deliberate edge cases:

| Fixture row | Exercises |
|---|---|
| `Senior Software Engineer, Payments` — Palo Alto, US | `location_filter.block` |
| `Staff Software Engineer, Search Ranking` — Bengaluru | `location_filter.block` |
| `Software Engineer (New Graduate 2027)` | `title_filter.negative` |
| `Marketing Manager` / `Customer Support` / `Legal` / `Recruiter` | `title_filter.negative` |
| `Site Reliability Engineer` — "Tokyo, Japan (Remote in Japan available)" | multi-location string passing via `always_allow` |
| Workable row whose `[View]` link points at `greenhouse.io` | `parseWorkableMarkdown` off-domain rejection (8 table rows → 7 postings) |

## How Mercari is wired up

Mercari publishes through two ATS surfaces:

| Surface | Endpoint | Provider |
|---|---|---|
| Greenhouse | `https://boards-api.greenhouse.io/v1/boards/mercari/jobs` | `providers/greenhouse.mjs` |
| Workable | `https://apply.workable.com/mercari/jobs.md` | `providers/workable.mjs` |

The branded page, `careers.mercari.com`, is a JS-rendered SPA with no public
JSON feed, so ATS-hosted URLs are the correct `careers_url` here — the
documented "no branded machine-readable page" exception in
`templates/portals.example.yml`. Crawling the SPA would need Playwright or a
local parser under `providers/local-parser.mjs`; the JSON/markdown endpoints are
cheaper, more stable, and the reason `scan.mjs` is zero-token.

`crawl-mercari.mjs` imports those two providers and the filter builders
(`buildTitleFilter`, `buildLocationFilter`) directly from `scan.mjs`, so the demo
tests the shipped code rather than a copy of it. The only thing it swaps is the
transport: providers receive the same `{transport, fetchJson, fetchText}` context
either way — backed by `providers/_http.mjs` in live mode, or by `fixtures/`
offline.

## The mock profile

`profile/profile.yml` and `profile/cv.md` describe a **fictional** Tokyo-based
backend/platform engineer — invented employers, metrics, and contact details,
all on `.invalid` domains. They exist so the crawler has something to score
against.

Fit scoring here is intentionally shallow: it reads job *titles* only, because a
title is all a list endpoint returns. Real fit scoring happens downstream in
`modes/oferta.md`, which reads the full JD.

How a title scores:

- Role matching is token-based and order-independent, so a profile target of
  `"Machine Learning Engineer"` still matches a posting titled `"Software
  Engineer, Machine Learning"`.
- Only the **strongest** role hit counts — five overlapping synonyms of the same
  job are one match, not five.
- Archetype `fit` scales the hit: `primary` ×1, `secondary` ×0.6, `adjacent`
  ×0.3. A role you flagged as adjacent therefore cannot outrank a primary one on
  title match alone.
- A primary role match = `0.67`; primary role plus a keyword = `1.0`.

Targets are read from either schema, so both profiles work:

| | Real `config/profile.yml` | Mock `demo/mercari/profile/profile.yml` |
|---|---|---|
| Roles | `target_roles.primary`, `target_roles.archetypes[].name` | `target.roles` |
| Keywords | `target_roles.keywords` | `target.keywords` |

`target_roles.keywords` is an extra key this demo reads; the rest of career-ops
ignores it. Keep it to terms that plausibly appear in a job *title* — stack
details belong in `cv.md`.

To turn the mock into your own setup:

```bash
cp demo/mercari/profile/cv.md cv.md              # then rewrite it
cp config/profile.example.yml config/profile.yml # then fill it in
cp templates/portals.example.yml portals.yml     # then add your companies
```

## Scope

This demo reads public job-board endpoints — the same JSON and markdown feeds
Greenhouse and Workable publish for aggregators. It is rate-limit-friendly (one
request per surface, no pagination hammering) and does not submit anything.
Per the project's ethical-use rules, nothing here applies to a job: the output is
a shortlist for you to review.

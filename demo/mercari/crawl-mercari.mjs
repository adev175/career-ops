#!/usr/bin/env node

/**
 * crawl-mercari.mjs — Mercari job-board crawl demo.
 *
 * Runs the repo's real provider layer (providers/greenhouse.mjs,
 * providers/workable.mjs) and the real filter builders exported by scan.mjs
 * against Mercari's two ATS surfaces, then scores each surviving job against a
 * mock profile. Nothing outside demo/mercari/output/ is written.
 *
 * Two transports, same pipeline:
 *   offline (default) — providers are handed a ctx whose fetchJson/fetchText
 *                       read demo/mercari/fixtures/. No network at all.
 *   --live            — providers are handed the production HTTP ctx from
 *                       providers/_http.mjs and hit the real endpoints.
 *
 * Usage:
 *   node demo/mercari/crawl-mercari.mjs                    # offline, fixtures
 *   node demo/mercari/crawl-mercari.mjs --live             # real HTTP
 *   node demo/mercari/crawl-mercari.mjs --live --save-fixture  # refresh fixtures from live
 *   node demo/mercari/crawl-mercari.mjs --json             # machine-readable stdout
 *   node demo/mercari/crawl-mercari.mjs --company greenhouse   # one surface only
 *   node demo/mercari/crawl-mercari.mjs --no-write          # don't touch output/
 *
 * Exit codes: 0 = crawl completed, 1 = every configured surface failed.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import yaml from 'js-yaml';

import { buildTitleFilter, buildLocationFilter } from '../../scan.mjs';
import { makeHttpCtx } from '../../providers/_http.mjs';
import greenhouse from '../../providers/greenhouse.mjs';
import workable from '../../providers/workable.mjs';

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORTALS_PATH = path.join(DEMO_DIR, 'portals.mercari.yml');
const PROFILE_PATH = path.join(DEMO_DIR, 'profile', 'profile.yml');
const FIXTURES_DIR = path.join(DEMO_DIR, 'fixtures');
const OUTPUT_DIR = path.join(DEMO_DIR, 'output');

const PROVIDERS = { greenhouse, workable };

// Which fixture file backs which live endpoint, in offline mode. Keyed by the
// exact URL the provider derives, so a provider changing its endpoint breaks
// loudly here instead of silently serving stale data.
const FIXTURE_MAP = {
  'https://boards-api.greenhouse.io/v1/boards/mercari/jobs': 'greenhouse-mercari.json',
  'https://apply.workable.com/mercari/jobs.md': 'workable-mercari.jobs.md',
};

// ── Transports ──────────────────────────────────────────────────────

/**
 * Offline ctx. Implements the same {transport, fetchJson, fetchText} contract
 * scan.mjs passes to providers, so provider code runs unmodified.
 */
function makeFixtureCtx() {
  const read = (url) => {
    const file = FIXTURE_MAP[url];
    if (!file) {
      throw new Error(
        `no fixture for ${url} — add it to FIXTURE_MAP in crawl-mercari.mjs, or run with --live`
      );
    }
    return readFileSync(path.join(FIXTURES_DIR, file), 'utf8');
  };
  return {
    transport: 'fixture',
    fetchText: async (url) => read(url),
    fetchJson: async (url) => JSON.parse(read(url)),
  };
}

/**
 * Live ctx that also tees each raw response to disk when --save-fixture is on.
 * Recording happens before parsing, so a fixture is captured even if the
 * provider later rejects the payload.
 */
function makeRecordingCtx(save) {
  const http = makeHttpCtx();
  if (!save) return http;
  const record = (url, body) => {
    const file = FIXTURE_MAP[url];
    if (!file) {
      console.error(`   ⚠️  no fixture slot for ${url} — not saved`);
      return;
    }
    writeFileSync(path.join(FIXTURES_DIR, file), body, 'utf8');
    console.error(`   💾 saved fixture ${file}`);
  };
  return {
    transport: 'http',
    fetchText: async (url, opts) => {
      const text = await http.fetchText(url, opts);
      record(url, text);
      return text;
    },
    fetchJson: async (url, opts) => {
      const text = await http.fetchText(url, opts);
      record(url, text);
      return JSON.parse(text);
    },
  };
}

// ── Profile matching ────────────────────────────────────────────────

// Words that carry no signal when matching a role phrase against a title.
const ROLE_STOPWORDS = new Set(['senior', 'staff', 'lead', 'principal', 'junior', 'and', 'of', 'the']);

/**
 * A role matches when every significant token of the role phrase appears in the
 * title, order-independent. Substring matching alone would miss the common ATS
 * reordering: profile "Machine Learning Engineer" vs posting "Software
 * Engineer, Machine Learning".
 */
function roleMatches(role, title) {
  const tokens = role.split(/[^a-z0-9+#]+/).filter(t => t && !ROLE_STOPWORDS.has(t));
  return tokens.length > 0 && tokens.every(t => title.includes(t));
}

/**
 * Score a job title against the mock profile, 0..1 (2dp).
 *
 * Deliberately shallow — it reads titles only, because a title is all a list
 * endpoint gives you. Real fit scoring happens downstream in modes/oferta.md,
 * which reads the full JD. This exists to prove the profile is wired in and to
 * rank the shortlist so the highest-signal rows surface first.
 *
 * Scale: one role match = 0.67, role + one keyword = 1.0. Normalizing against
 * the whole profile instead would squash every real job into the low tenths,
 * since no single title can contain all ten keywords.
 */
const SCORE_CEILING = 3;

function scoreAgainstProfile(job, profile) {
  const roles = (profile?.target?.roles || []).map(r => String(r).toLowerCase());
  const keywords = (profile?.target?.keywords || []).map(k => String(k).toLowerCase());
  const title = String(job.title || '').toLowerCase();

  const roleHits = roles.filter(r => roleMatches(r, title));
  const keywordHits = keywords.filter(k => title.includes(k));

  // Roles are worth more than keywords: matching "Backend Engineer" says more
  // than the word "data" appearing somewhere in a title.
  const raw = roleHits.length * 2 + keywordHits.length;
  return {
    score: Math.round(Math.min(1, raw / SCORE_CEILING) * 100) / 100,
    roleHits,
    keywordHits,
  };
}

// ── Crawl ───────────────────────────────────────────────────────────

async function crawlEntry(entry, ctx) {
  const provider = PROVIDERS[entry.provider];
  if (!provider) {
    throw new Error(
      `unknown provider "${entry.provider}" — this demo wires up ${Object.keys(PROVIDERS).join(', ')}`
    );
  }
  const jobs = await provider.fetch(entry, ctx);
  if (!Array.isArray(jobs)) throw new Error(`${entry.provider}: fetch() did not return an array`);
  return jobs;
}

function toPipelineMarkdown(jobs) {
  const lines = [
    '# Pipeline — Mercari crawl demo',
    '',
    '<!-- Generated by demo/mercari/crawl-mercari.mjs. Paste into data/pipeline.md',
    '     to feed these into `/career-ops pipeline`. -->',
    '',
  ];
  for (const job of jobs) {
    lines.push(`- [ ] ${job.url}  <!-- ${job.company} — ${job.title} (${job.location || 'location n/a'}) fit=${job.fit} -->`);
  }
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const live = args.includes('--live');
  const saveFixture = args.includes('--save-fixture');
  const asJson = args.includes('--json');
  const noWrite = args.includes('--no-write');
  const companyArg = (args.find(a => a.startsWith('--company')) || '').split('=')[1]
    || (args.includes('--company') ? args[args.indexOf('--company') + 1] : null);

  if (saveFixture && !live) {
    console.error('--save-fixture requires --live (there is nothing to record offline).');
    process.exit(1);
  }

  const config = yaml.load(readFileSync(PORTALS_PATH, 'utf8'));
  const profile = yaml.load(readFileSync(PROFILE_PATH, 'utf8'));

  const passesTitle = buildTitleFilter(config.title_filter);
  const passesLocation = buildLocationFilter(config.location_filter);

  let entries = (config.tracked_companies || []).filter(e => e.enabled !== false);
  if (companyArg) {
    const needle = companyArg.toLowerCase();
    entries = entries.filter(
      e => e.name.toLowerCase().includes(needle) || String(e.provider).toLowerCase() === needle
    );
    if (entries.length === 0) {
      console.error(`No enabled company matches "${companyArg}".`);
      process.exit(1);
    }
  }

  const ctx = live ? makeRecordingCtx(saveFixture) : makeFixtureCtx();

  const log = asJson ? (...a) => console.error(...a) : (...a) => console.log(...a);
  log(`\n🔍 Mercari crawl demo — ${live ? 'LIVE (real HTTP)' : 'OFFLINE (fixtures)'}`);
  log(`   profile: ${profile?.personal?.name} · ${profile?.personal?.location}`);
  log(`   surfaces: ${entries.map(e => e.name).join(', ')}\n`);

  const raw = [];
  const errors = [];

  for (const entry of entries) {
    try {
      const jobs = await crawlEntry(entry, ctx);
      log(`   ✅ ${entry.name}: ${jobs.length} postings`);
      raw.push(...jobs);
    } catch (err) {
      // A blocked or renamed endpoint must not look like "zero openings".
      log(`   ❌ ${entry.name}: ${err.message}`);
      errors.push({ company: entry.name, provider: entry.provider, error: err.message });
    }
  }

  if (errors.length === entries.length) {
    log('\nEvery surface failed — nothing to report.');
    if (asJson) console.log(JSON.stringify({ live, errors, jobs: [] }, null, 2));
    process.exit(1);
  }

  // Filter chain mirrors scan.mjs order: title → location → dedup by URL.
  const rejected = { title: [], location: [], duplicate: [] };
  const seen = new Set();
  const kept = [];

  for (const job of raw) {
    if (!passesTitle(job.title)) { rejected.title.push(job); continue; }
    if (!passesLocation(job.location)) { rejected.location.push(job); continue; }
    if (seen.has(job.url)) { rejected.duplicate.push(job); continue; }
    seen.add(job.url);
    const { score, roleHits, keywordHits } = scoreAgainstProfile(job, profile);
    kept.push({ ...job, fit: score, roleHits, keywordHits });
  }

  kept.sort((a, b) => b.fit - a.fit || a.title.localeCompare(b.title));

  const result = {
    generated_at: new Date().toISOString(),
    mode: live ? 'live' : 'fixtures',
    profile: { name: profile?.personal?.name, location: profile?.personal?.location, mock: true },
    counts: {
      fetched: raw.length,
      kept: kept.length,
      rejected_title: rejected.title.length,
      rejected_location: rejected.location.length,
      duplicates: rejected.duplicate.length,
    },
    errors,
    jobs: kept,
  };

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      `\n📊 ${raw.length} fetched → ${kept.length} kept ` +
      `(${rejected.title.length} title, ${rejected.location.length} location, ${rejected.duplicate.length} dup rejected)\n`
    );
    for (const job of kept) {
      console.log(`   ${String(job.fit).padStart(4)}  ${job.title}`);
      console.log(`         ${job.location || '—'} · ${job.url}`);
    }
    if (rejected.title.length || rejected.location.length) {
      console.log('\n   Rejected:');
      for (const j of rejected.title) console.log(`     title     ✗ ${j.title}`);
      for (const j of rejected.location) console.log(`     location  ✗ ${j.title} (${j.location})`);
    }
  }

  if (!noWrite) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
    writeFileSync(path.join(OUTPUT_DIR, 'mercari-jobs.json'), JSON.stringify(result, null, 2) + '\n');
    writeFileSync(path.join(OUTPUT_DIR, 'pipeline-snippet.md'), toPipelineMarkdown(kept));
    log(`\n📁 Wrote demo/mercari/output/mercari-jobs.json and pipeline-snippet.md`);
  }

  if (errors.length > 0) log(`\n⚠️  ${errors.length} surface(s) failed — results are partial.`);
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});

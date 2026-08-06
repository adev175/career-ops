#!/usr/bin/env node

/**
 * test-demo.mjs — smoke tests for the Mercari crawl demo.
 *
 * Offline only: asserts the fixtures still parse through the shipped providers
 * and that the filter chain rejects what it should. Catches the case where a
 * provider changes its endpoint or output shape and silently starts returning
 * zero jobs.
 *
 *   node demo/mercari/test-demo.mjs
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { parseWorkableMarkdown } from '../../providers/workable.mjs';

const DEMO_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(DEMO_DIR, '..', '..');

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failures.push({ name, message: err.message });
    console.log(`  ❌ ${name}\n     ${err.message}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

console.log('\nMercari demo — smoke tests\n');

// Run the crawler offline once; every assertion below reads its JSON.
const stdout = execFileSync(
  process.execPath,
  [path.join(DEMO_DIR, 'crawl-mercari.mjs'), '--json', '--no-write'],
  { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }
);
const result = JSON.parse(stdout);

check('runs offline against fixtures', () => {
  assert(result.mode === 'fixtures', `expected mode "fixtures", got "${result.mode}"`);
  assert(result.errors.length === 0, `unexpected errors: ${JSON.stringify(result.errors)}`);
});

check('both ATS surfaces return jobs', () => {
  const companies = new Set(result.jobs.map(j => j.company));
  assert(companies.has('Mercari (Greenhouse)'), 'no jobs from the Greenhouse surface');
  assert(companies.has('Mercari (Workable)'), 'no jobs from the Workable surface');
});

check('every job has a title and an absolute https URL', () => {
  for (const job of result.jobs) {
    assert(job.title?.trim(), `empty title on ${job.url}`);
    const url = new URL(job.url);
    assert(url.protocol === 'https:', `non-https URL: ${job.url}`);
  }
});

check('title filter rejects excluded roles', () => {
  assert(result.counts.rejected_title > 0, 'title filter rejected nothing');
  const kept = result.jobs.map(j => j.title.toLowerCase());
  for (const bad of ['new graduate', 'marketing', 'customer support', 'legal counsel', 'recruiter']) {
    assert(!kept.some(t => t.includes(bad)), `"${bad}" survived the title filter`);
  }
});

check('location filter rejects blocked geographies', () => {
  assert(result.counts.rejected_location > 0, 'location filter rejected nothing');
  for (const job of result.jobs) {
    const loc = (job.location || '').toLowerCase();
    assert(!loc.includes('united states'), `US role survived: ${job.title}`);
    assert(!loc.includes('india'), `India role survived: ${job.title}`);
  }
});

check('always_allow rescues multi-location Tokyo postings', () => {
  const sre = result.jobs.find(j => j.title.includes('Site Reliability'));
  assert(sre, '"Site Reliability Engineer" was dropped — always_allow regressed');
});

check('URLs are deduped', () => {
  const urls = result.jobs.map(j => j.url);
  assert(new Set(urls).size === urls.length, 'duplicate URLs in the kept set');
});

check('profile scoring produces a usable spread', () => {
  const scores = result.jobs.map(j => j.fit);
  assert(scores.every(s => s >= 0 && s <= 1), `fit outside 0..1: ${scores}`);
  assert(new Set(scores).size > 1, 'every job scored identically — scoring is not discriminating');
  const top = result.jobs[0];
  assert(top.fit === Math.max(...scores), 'results are not sorted by fit');
});

check('token-based role matching survives ATS title reordering', () => {
  const reordered = result.jobs.find(j => j.title === 'Software Engineer, Machine Learning');
  assert(reordered, 'fixture "Software Engineer, Machine Learning" missing');
  assert(
    reordered.roleHits.includes('machine learning engineer'),
    'reordered title did not match the "Machine Learning Engineer" target role'
  );
});

check('workable parser drops off-domain [View] links', () => {
  const feed = readFileSync(path.join(DEMO_DIR, 'fixtures', 'workable-mercari.jobs.md'), 'utf8');
  const rows = feed.split('\n').filter(l => l.startsWith('|') && l.includes('[View]'));
  const jobs = parseWorkableMarkdown(feed, 'Mercari');
  assert(
    jobs.length === rows.length - 1,
    `expected exactly 1 off-domain row dropped (${rows.length} rows → ${jobs.length} jobs)`
  );
  assert(
    jobs.every(j => new URL(j.url).hostname === 'apply.workable.com'),
    'an off-domain URL survived the workable parser'
  );
});

check('demo portals config passes validate-portals', () => {
  const out = execFileSync(process.execPath, ['validate-portals.mjs'], {
    cwd: REPO_ROOT,
    env: { ...process.env, CAREER_OPS_PORTALS: 'demo/mercari/portals.mercari.yml' },
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  });
  assert(/0 errors/.test(out), `validate-portals reported errors:\n${out}`);
});

check('fixtures are labelled synthetic', () => {
  const gh = readFileSync(path.join(DEMO_DIR, 'fixtures', 'greenhouse-mercari.json'), 'utf8');
  const wk = readFileSync(path.join(DEMO_DIR, 'fixtures', 'workable-mercari.jobs.md'), 'utf8');
  assert(JSON.parse(gh)._fixture?.synthetic === true, 'greenhouse fixture missing synthetic marker');
  assert(/SYNTHETIC DATA/.test(wk), 'workable fixture missing synthetic marker');
});

console.log(`\n${passed} passed, ${failures.length} failed\n`);
process.exit(failures.length > 0 ? 1 : 0);

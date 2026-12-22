// RH-06 · Real Hall View measurement harness. Usage (from platform/): npm run test:realhall
//
// Measures every target in platform/docs/REAL-HALL-VIEW.md section 7 from the outside (Playwright + CDP), against
// the viewer's test hooks at window.__tbzTest (contract in docs/TESTING.md → "Real Hall View"):
//   sizes     every halls/*/manifest.json (and app/src/lib/halls.ts): full .spz ≤ 6 MB, detail ≤ 2 MB, coarse ≤ 400 KB, still ≤ 60 KB
//   loading   CDP 20 Mbit/s down, 40 ms RTT, 4× CPU, phone viewport: first frame (still) ≤ 0.3 s, coarse interactive
//             ≤ 1.5 s, full detail ≤ 6 s (median of REALHALL_RUNS cold runs); the Lighthouse 4G profile is reported
//   switch    seat-to-seat ≤ 550 ms including the 400 ms glide (median of 5 switches, same throttling)
//   fps       requestAnimationFrame over 10 s: p50 and p10 fps (SwiftShader software proxy, NOT a real phone; reported)
//   audio     live panners + listener replayed in an OfflineAudioContext, facing the screen and turned 90° right:
//             left ear ≥ 6 dB above right; every AudioContext closed after the view closes
//   eye       every row: camera Y = row floor + 1.12 m ± 1 cm; lean clamped to ± 0.15 m
//   gyro      synthetic deviceorientation: camera moves within 1 frame; yaw ± 35°, pitch ± 20° relative to the seat; drag adds on top;
//             gyroscope off by default with prefers-reduced-motion
//   dark      lights down: hall luminance < 25 % of lights up; red trailer frame: near seats redder than far seats;
//             lights-up toggle restores the bright hall
//   memory    10 open/close cycles: no live WebGL context, no open AudioContext
//
// Skips with "viewer not present" (exit 0) when the commit has no Real Hall viewer yet, so the suite can merge first.
// Timing gates are scaled by a CPU calibration against perf/realhall/reference.json (B-018 method, factor 1–1.5).
// Env: REALHALL_RUNS (3) · REALHALL_LH_RUNS (1, 0 = skip) · REALHALL_ENFORCE_TIMING (1; 0 = report timings only) ·
//      REALHALL_WRITE_REFERENCE=1 · REALHALL_MAX_SCALE (1.5) · ports PERF_API_PORT 8830 / PERF_WEB_PORT 8831 /
//      PERF_DATABASE tbz_realhall / PERF_WEB_DIR dist-realhall (set here unless given) · PERF_SKIP_BUILD=1.
// Results: perf/results/realhall-<time>.json, realhall-latest.json, realhall-summary.md, realhall-*.png.
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { SIZE_BUDGETS, checkSizes, discoverHalls, hallsTs, kb, mb, platformDir } from './assets.mjs';

process.env.PERF_API_PORT ??= '8830';
process.env.PERF_WEB_PORT ??= '8831';
process.env.PERF_DATABASE ??= 'tbz_realhall';
process.env.PERF_WEB_DIR ??= 'dist-realhall';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = `${platformDir}perf/results`;
mkdirSync(outDir, { recursive: true });
const at = new Date().toISOString();
const RUNS = Number(process.env.REALHALL_RUNS ?? 3);
const LH_RUNS = Number(process.env.REALHALL_LH_RUNS ?? 1);
const ENFORCE_TIMING = process.env.REALHALL_ENFORCE_TIMING !== '0';
const MAX_SCALE = Number(process.env.REALHALL_MAX_SCALE ?? 1.5);
export const TARGETS = { still: 300, coarse: 1500, full: 6000, fps: 30, switch: 550, audioDb: 6, eye: 1.12, eyeTol: 0.01, lean: 0.15, yaw: 35, pitchMin: -20, pitchMax: 20, darkRatio: 0.25 };

let commit = process.env.GITHUB_SHA;
try { commit ??= execSync('git rev-parse HEAD', { encoding: 'utf8', cwd: platformDir }).trim(); } catch {}

/** Rows of the result table: one per Section 7 check. status: pass | FAIL | info | skip. */
const results = [];
const bugs = [];
const add = (check, target, measured, status, note = '') => { results.push({ check, target, measured, status, note }); console.log(`${status.toUpperCase().padEnd(4)} ${check}: ${measured} (target ${target})${note ? ` · ${note}` : ''}`); };
const bug = (target, measured, cause, owner) => bugs.push({ target, measured, cause, owner });

// ---------------------------------------------------------------------------------------------------------------------
// 0. Is there a viewer on this commit?
const halls = await discoverHalls();
// Present = the app mounts the Real Hall viewer (halls.ts, or an app file that uses the realhall module) AND the
// viewer exposes the test hooks. The viewer maths or hooks alone in platform/seatview do not count yet.
const grepFiles = (pattern, dirs) => { try { return execSync(`grep -rliE "${pattern}" ${dirs} 2>/dev/null || true`, { cwd: platformDir, encoding: 'utf8' }).trim().split('\n').filter(Boolean); } catch { return []; } };
const appUses = grepFiles('realhall|real-hall|RealHall', 'app/src app/app');
const hookFiles = grepFiles('__tbzTest', 'app/src app/app seatview/src');
const viewerPresent = (existsSync(hallsTs) || appUses.length > 0) && hookFiles.length > 0;
console.log(`Halls with a capture: ${halls.map((h) => `${h.id} (${h.source})`).join(', ') || 'none'} · halls.ts ${existsSync(hallsTs) ? 'present' : 'absent'} · app files using the viewer: ${appUses.join(', ') || 'none'} · __tbzTest hook in ${hookFiles.join(', ') || 'no file'}`);

// 1. Sizes (no browser needed).
if (halls.length) {
  const rows = await checkSizes(halls);
  for (const r of rows) {
    const fmt = r.kind === 'still' ? kb : mb;
    if (r.kind === 'still' && rows.filter((x) => x.kind === 'still').length > 6 && r.pass) continue; // many per-seat stills: list failures only
    const status = r.budget == null ? 'info' : r.pass ? 'pass' : 'FAIL';
    add(`Size ${r.kind} · ${r.hall}`, r.budget == null ? 'reported (fallback format)' : `≤ ${fmt(r.budget)}`, r.error ? `error: ${r.error}` : `${fmt(r.bytes)} (${r.how}${r.declared ? `, manifest says ${fmt(r.declared)}` : ''})`, status, r.ref);
    if (status === 'FAIL') bug(`${r.kind} splat size ≤ ${fmt(r.budget)} (${r.hall})`, r.error ?? fmt(r.bytes), r.error ? 'file missing or unreachable from the manifest URL' : 'splat not pruned / too many splats or SH degree too high', '2 Data researcher');
  }
  const stills = rows.filter((x) => x.kind === 'still');
  if (stills.length > 6) add(`Size still · ${stills.length} files`, `≤ ${kb(SIZE_BUDGETS.still)} each`, `max ${kb(Math.max(...stills.map((s) => s.bytes)))}`, stills.every((s) => s.pass) ? 'pass' : 'FAIL');
} else {
  add('Splat sizes', '≤ 6 MB full, ≤ 2 MB detail, ≤ 400 KB coarse', 'no halls/*/manifest.json on this commit', viewerPresent ? 'FAIL' : 'skip');
  if (viewerPresent) bug('Splat sizes', 'no hall manifest', 'viewer present but no halls/<screen-id>/manifest.json committed', '2 Data researcher');
}

// 2. Browser measurements.
let calibration = null;
let browserReport = null;
if (!viewerPresent) {
  console.log('\nReal Hall View: viewer not present on this commit (the app does not mount a Real Hall viewer with window.__tbzTest hooks). Browser checks skipped; the suite passes until the viewer (RH-02…RH-05) merges.');
  add('Browser checks (load, fps, switch, audio, eye, gyro, dark room, memory)', 'Section 7', 'viewer not present', 'skip');
} else {
  calibration = calibrate();
  const { measureBrowser } = await import('./browser.mjs');
  browserReport = await measureBrowser({ halls, calibration, add, bug, TARGETS, RUNS, LH_RUNS, ENFORCE_TIMING, outDir });
}

// ---------------------------------------------------------------------------------------------------------------------
// Report.
const failed = results.filter((r) => r.status === 'FAIL');
const report = {
  at, commit, viewerPresent, machine: { cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, ci: !!process.env.CI },
  calibration, targets: TARGETS, results, bugs, halls: halls.map((h) => ({ id: h.id, source: h.source, refs: h.refs })), browser: browserReport,
};
writeFileSync(`${outDir}/realhall-${at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 2));
writeFileSync(`${outDir}/realhall-latest.json`, JSON.stringify(report, null, 2));
const md = [
  `# RH-06 Real Hall View measurements, ${at}`, '',
  `Commit ${commit ?? 'unknown'} · ${report.machine.cpu} × ${report.machine.cores} · ${viewerPresent ? `${RUNS} cold runs` : '**viewer not present: browser checks skipped**'}`,
  browserReport ? `Device: ${browserReport.device} · network ${browserReport.network} · ${browserReport.renderer}` : '',
  calibration ? `Calibration: CPU ${calibration.cpuMs.toFixed(0)} ms vs reference ${calibration.referenceMs ?? '–'} ms → timing gates × ${calibration.factor.toFixed(2)}${ENFORCE_TIMING ? '' : ' (timings reported only, REALHALL_ENFORCE_TIMING=0)'}` : '', '',
  '| Check | Target | Measured | Result | Note |', '| --- | --- | --- | --- | --- |',
  ...results.map((r) => `| ${r.check} | ${r.target} | ${r.measured} | ${r.status === 'FAIL' ? '**FAIL**' : r.status} | ${r.note} |`), '',
  bugs.length ? ['Bugs:', ...bugs.map((b) => `- **${b.target}**: measured ${b.measured}. Likely cause: ${b.cause}. Owner: ${b.owner}.`)].join('\n') : 'No bugs.', '',
].filter((l) => l !== null).join('\n');
writeFileSync(`${outDir}/realhall-summary.md`, md);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: 'a' });
console.log(`\n${md}`);
process.exit(failed.length ? 1 : 0);

// ---------------------------------------------------------------------------------------------------------------------
/** CPU micro-benchmark (B-018): 20,000 × SHA-256 of 1 KB, best of 5, vs perf/realhall/reference.json. */
function calibrate() {
  const buf = Buffer.alloc(1024, 7);
  let best = Infinity;
  for (let r = 0; r < 5; r++) {
    const t = performance.now();
    for (let i = 0; i < 20_000; i++) createHash('sha256').update(buf).update(String(i)).digest();
    best = Math.min(best, performance.now() - t);
  }
  const refFile = `${here}reference.json`;
  if (process.env.REALHALL_WRITE_REFERENCE === '1') {
    writeFileSync(refFile, JSON.stringify({ updated: at, commit, cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, cpuMs: Math.round(best) }, null, 2) + '\n');
    console.log(`Reference written to ${refFile}`);
  }
  const ref = existsSync(refFile) ? JSON.parse(readFileSync(refFile, 'utf8')) : null;
  const raw = ref ? best / ref.cpuMs : 1;
  const factor = Math.min(MAX_SCALE, Math.max(1, raw));
  console.log(`Calibration: CPU ${best.toFixed(0)} ms vs reference ${ref?.cpuMs ?? '(none)'} ms → raw ×${raw.toFixed(2)}, used ×${factor.toFixed(2)} (max ${MAX_SCALE})`);
  return { cpuMs: best, referenceMs: ref?.cpuMs, raw, factor, maxScale: MAX_SCALE };
}

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// `scripts/measure-run.mjs` exists because `/usr/bin/time -v` measures the
// WRONG property for this repository's verification cost: its "Maximum resident
// set size" is getrusage(RUSAGE_CHILDREN) ru_maxrss — the peak RSS of the
// single largest child, never the sum across concurrently live children. The
// audit's causal claim about the OOM is about AGGREGATE concurrent memory, so a
// largest-child metric would report reassuring numbers in exactly the failing
// scenario.
//
// This file is the standing evidence that the replacement actually measures the
// aggregate. It is deliberately one behavioural test plus two contract tests:
// the tool gates one decision (the worker cap), so its proof burden is sized to
// that decision, not to the product's.

const restrictedSandbox = process.env.ESHYRA_TEST_SANDBOX === '1';
const isWindows = process.platform === 'win32';

// Resolved from this file, not process.cwd(): under Vitest the cwd is the repo
// root, but that is a property of the runner, not of this test.
const MEASURE_RUN = fileURLToPath(
  new URL('../../../scripts/measure-run.mjs', import.meta.url),
);

/**
 * Workload exercising the two lifecycle shapes the sampler must survive.
 *
 * `attached` children are ordinary forks. `detached` children lead their own
 * process group and session, so they escape any sampler summing one group.
 * When `orphanMb` is set, one detached holder is launched by an intermediary
 * that EXITS while the run continues, re-parenting it away from the measured
 * root, and it allocates only afterwards, so a sampler that rebuilds
 * membership from each snapshot never attributes that memory to the run.
 *
 * Both shapes were live defects, not hypotheticals: the first escaped a
 * group-only sampler, the second escaped its snapshot-local replacement.
 *
 * Nothing here depends on timing (eshyra-0uyj). The workload reads the
 * sampler's own `--trace` and moves on only when the sampler has observed what
 * the next step needs:
 *
 *   start-up  the intermediary exits only once a sample shows its holder
 *             owned, so the orphan is admitted while still linked to the run.
 *             An intermediary that exits before ANY sample is the KNOWN LIMIT
 *             in scripts/measure-run.mjs, which this test does not claim.
 *   hold      every holder keeps its allocation until ONE sample shows all of
 *             them at full size together; only then does the root release.
 *
 * Each phase is bounded by PHASE_MS, checked before its condition, so a late
 * success cannot slip past the bound. On a missed bound the root writes
 * `abort`, SIGKILLs every fixture process registered so far (launched,
 * spawned, or ready), and exits non-zero (1 = start-up, 2 = hold). Every role
 * watches for `abort`, and no child inherits the caller's pipes, so a failure
 * ends promptly instead of hanging the test. `stallOrphan` makes the orphan
 * never allocate, to exercise that path.
 */
function holdMemoryScript(
  mb: number,
  attached: number,
  detached: number,
  orphanMb = 0,
  { phaseMs = 15000, stallOrphan = false } = {},
): string {
  const holders = attached + detached + (orphanMb > 0 ? 1 : 0);
  return `
import { fork, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const self = new URL(import.meta.url).pathname;
const barrier = join(dirname(self), 'barrier');
const tracePath = join(dirname(self), 'trace.jsonl');
const releasePath = join(barrier, 'release');
const abortPath = join(barrier, 'abort');
const PHASE_MS = ${phaseMs};
const quiet = { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] };

const samples = () => {
  if (!existsSync(tracePath)) return [];
  const parsed = [];
  for (const line of readFileSync(tracePath, 'utf8').split('\\n')) {
    try { parsed.push(JSON.parse(line)); } catch {}
  }
  return parsed;
};
const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch { return false; }
};
// Poll until pred() holds, then run next. Any role exits on abort, and gives
// up with exit 4 when its own bound passes. The bound is checked first.
const waitFor = (pred, ms, next, onTimeout = () => process.exit(4)) => {
  const deadline = Date.now() + ms;
  const poll = setInterval(() => {
    if (existsSync(abortPath)) { clearInterval(poll); process.exit(3); }
    if (Date.now() > deadline) { clearInterval(poll); onTimeout(); }
    else if (pred()) { clearInterval(poll); next(); }
  }, 25);
};
const register = (pid) => writeFileSync(join(barrier, 'spawned-' + pid), '');
const hold = (role, megabytes) => {
  const buf = Buffer.alloc(megabytes * 1024 * 1024, 1);
  writeFileSync(join(barrier, 'ready-' + role + '-' + megabytes + '-' + process.pid), '');
  // Outlasts both of the root's phases, which are counted from earlier.
  waitFor(() => existsSync(releasePath), 2 * PHASE_MS + 5000, () => {
    if (buf[0] !== 1) throw new Error('unreachable');
    process.exit(0);
  });
};

const role = process.argv[2];
if (role === 'attached' || role === 'detached') {
  hold(role, ${mb});
} else if (role === 'late') {
  // Allocates only AFTER the intermediary that launched it has exited, so its
  // memory is attributable solely through durable ownership.
  register(process.pid);
  const mid = Number(process.argv[3]);
  ${
    stallOrphan
      ? 'waitFor(() => false, 10 * PHASE_MS, () => {});'
      : `waitFor(() => !alive(mid), PHASE_MS, () => hold('orphan', ${orphanMb}));`
  }
} else if (role === 'mid') {
  const late = spawn(process.execPath, [self, 'late', String(process.pid)], {
    detached: true,
    stdio: 'ignore',
  });
  late.unref();
  register(late.pid);
  waitFor(
    () => samples().some((s) => s.members.some(([pid]) => pid === late.pid)),
    PHASE_MS,
    () => process.exit(0),
  );
} else {
  mkdirSync(barrier);
  const launched = [];
  for (let i = 0; i < ${attached}; i += 1) launched.push(fork(self, ['attached'], quiet).pid);
  for (let i = 0; i < ${detached}; i += 1) {
    const c = spawn(process.execPath, [self, 'detached'], { detached: true, stdio: 'ignore' });
    c.unref();
    launched.push(c.pid);
  }
  ${orphanMb > 0 ? "launched.push(fork(self, ['mid'], quiet).pid);" : ''}
  const ready = () =>
    readdirSync(barrier)
      .filter((name) => name.startsWith('ready-'))
      .map((name) => {
        const [, , megabytes, pid] = name.split('-');
        return { pid: Number(pid), kb: Number(megabytes) * 1024 };
      });
  const registered = () =>
    readdirSync(barrier)
      .filter((name) => name.startsWith('spawned-'))
      .map((name) => Number(name.slice('spawned-'.length)));
  const abort = (code) => {
    writeFileSync(abortPath, '');
    for (const pid of [...launched, ...registered(), ...ready().map((h) => h.pid)]) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
    process.exit(code);
  };
  waitFor(() => ready().length >= ${holders}, PHASE_MS, () => {
    const holdersNow = ready();
    const after = samples().length;
    waitFor(
      () =>
        samples()
          .slice(after)
          .some((s) => {
            const rss = new Map(s.members);
            return holdersNow.every((h) => (rss.get(h.pid) ?? 0) >= h.kb);
          }),
      PHASE_MS,
      () => {
        writeFileSync(releasePath, '');
        setTimeout(() => process.exit(0), 300);
      },
      () => abort(2),
    );
  }, () => abort(1));
}
`;
}

interface Holder {
  readonly role: string;
  readonly pid: number;
  readonly kb: number;
}

// The caller's own bound, past both of the fixture's 15 s phases: a
// measurement stalled outside the fixture's control (a hung `ps`, say) is
// terminated rather than blocking the test, and measure-run forwards the
// SIGTERM to the whole owned workload.
const CALLER_DEADLINE_MS = 45000;

function runMeasured(scriptBody: string): {
  stdout: string;
  record: Record<string, unknown>;
  trace: { rssKb: number; processes: number; members: [number, number][] }[];
  holders: Holder[];
  registered: number[];
} {
  const dir = mkdtempSync(join(tmpdir(), 'measure-run-'));
  const script = join(dir, 'workload.mjs');
  const out = join(dir, 'record.jsonl');
  const tracePath = join(dir, 'trace.jsonl');
  writeFileSync(script, scriptBody);
  let stdout: string;
  try {
    stdout = execFileSync(
      process.execPath,
      [
        MEASURE_RUN,
        '--label',
        'probe',
        '--out',
        out,
        '--trace',
        tracePath,
        '--',
        process.execPath,
        script,
      ],
      { encoding: 'utf8', timeout: CALLER_DEADLINE_MS },
    );
  } catch (error) {
    const failure = error as { code?: string; stdout?: unknown };
    if (failure.code === 'ETIMEDOUT') {
      throw new Error(
        `measure-run exceeded the caller deadline of ${CALLER_DEADLINE_MS} ms`,
      );
    }
    // A non-zero exit still writes the record; keep it so the exitCode
    // assertion, not a raw command error, reports which phase failed.
    stdout = String(failure.stdout ?? '');
  }
  const record = JSON.parse(readFileSync(out, 'utf8').trim());
  const trace = readFileSync(tracePath, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const holders = readdirSync(join(dir, 'barrier'))
    .filter((name) => name.startsWith('ready-'))
    .map((name) => {
      const [, role, megabytes, pid] = name.split('-');
      return { role, pid: Number(pid), kb: Number(megabytes) * 1024 };
    });
  const registered = readdirSync(join(dir, 'barrier'))
    .filter((name) => name.startsWith('spawned-'))
    .map((name) => Number(name.slice('spawned-'.length)));
  return { stdout, record, trace, holders, registered };
}

describe('measure-run', () => {
  // The load-bearing test. It distinguishes every known bad sampler at once,
  // and it proves membership directly: the peak sample must count the
  // directly detached child and the orphan, each with its own allocation, so
  // the aggregate floor is not the only evidence.
  //
  // Sized to the smallest footprint that still separates the cases cleanly:
  // this probe runs inside a memory-constrained gate, and AGENTS.md "Permanent
  // Test Evidence" makes a proof mechanism's own cost part of its
  // proportionality.
  it.skipIf(restrictedSandbox || isWindows)(
    'reports whole-tree memory, including detached and orphaned descendants',
    () => {
      // Three small children (~60 MB each) plus one detached-then-orphaned
      // child holding ~400 MB, whose allocation overlaps the others. The small
      // children are sized NOT to reach the threshold on their own, so the
      // orphan decides the assertion and each weaker sampler fails on its own
      // merits (measured, not estimated):
      //
      //   largest-child metric (/usr/bin/time -v)  ~400 MB   FAILS
      //   process-group-only sampler                ~48 MB   FAILS
      //   snapshot-local descendant sampler        ~400 MB   FAILS (loses orphan)
      //   durable-ownership sampler                ~820 MB   passes
      const { record, trace, holders } = runMeasured(
        holdMemoryScript(60, 2, 1, 400),
      );

      // Exit 0 means the sampler observed every holder at full size in one
      // sample; a sampler that dropped any of them makes the workload abort.
      expect(record.exitCode).toBe(0);
      const peak = record.peakTreeRssMb as number;

      expect(peak).toBeGreaterThan(600);
      // And bounded, so a runaway sampler that double-counts also fails.
      expect(peak).toBeLessThan(1400);
      expect(record.peakProcesses as number).toBeGreaterThanOrEqual(4);

      // Membership, not just a floor: the peak sample counted the directly
      // detached child AND the orphan, each with its own allocation, so a
      // sampler that omits either path fails here even if the total passes.
      expect(holders.map((h) => h.role).sort()).toEqual([
        'attached',
        'attached',
        'detached',
        'orphan',
      ]);
      const peakSample = trace.reduce((a, b) => (b.rssKb > a.rssKb ? b : a));
      const counted = new Map(peakSample.members);
      for (const holder of holders) {
        expect(
          counted.get(holder.pid) ?? 0,
          `${holder.role} ${holder.pid} in the peak sample`,
        ).toBeGreaterThanOrEqual(holder.kb);
      }
      // The aggregate is the sum of the members it lists, so a sampler that
      // lists a member without adding its memory fails too. And the record's
      // peak is the trace's peak, not a separately derived number.
      expect(peakSample.rssKb).toBe(
        peakSample.members.reduce((sum, [, kb]) => sum + kb, 0),
      );
      expect(peakSample.processes).toBe(peakSample.members.length);
      expect(peak).toBe(Math.round(peakSample.rssKb / 1024));
    },
    60000,
  );

  // A fixture that cannot finish must end promptly and leave nothing running,
  // including a holder that registered but never became ready. A short phase
  // bound keeps this cheap; the bound itself is what is under test.
  it.skipIf(restrictedSandbox || isWindows)(
    'aborts a stalled workload within its phase bound and kills every registered process',
    async () => {
      const started = Date.now();
      const { record, registered } = runMeasured(
        holdMemoryScript(20, 1, 0, 20, { phaseMs: 1500, stallOrphan: true }),
      );

      expect(record.exitCode).toBe(1);
      expect(Date.now() - started).toBeLessThan(10000);
      expect(registered.length).toBeGreaterThan(0);
      const alive = (pid: number) => {
        try {
          process.kill(pid, 0);
          return true;
        } catch {
          return false;
        }
      };
      for (let i = 0; i < 40 && registered.some(alive); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(registered.filter(alive)).toEqual([]);
    },
    30000,
  );

  // The trace is diagnostic: failing to write it must not change the
  // measured command's exit status or suppress the record.
  it.skipIf(restrictedSandbox || isWindows)(
    'keeps the exit status and record when the trace cannot be written',
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'measure-run-'));
      const script = join(dir, 'fail.mjs');
      const out = join(dir, 'record.jsonl');
      writeFileSync(script, 'setTimeout(() => process.exit(3), 600);\n');

      let status: number | undefined;
      try {
        execFileSync(
          process.execPath,
          [
            MEASURE_RUN,
            '--out',
            out,
            '--trace',
            join(dir, 'missing', 'trace.jsonl'),
            '--',
            process.execPath,
            script,
          ],
          { encoding: 'utf8', stdio: 'pipe' },
        );
      } catch (error) {
        status = (error as { status?: number }).status;
      }

      expect(status).toBe(3);
      const record = JSON.parse(readFileSync(out, 'utf8').trim());
      expect(record.exitCode).toBe(3);
      expect(record.samples as number).toBeGreaterThan(0);
    },
    30000,
  );

  // The record must say what it covers. An unqualified number invites being
  // read as a guarantee the mechanism cannot make — see KNOWN LIMIT in
  // scripts/measure-run.mjs.
  it.skipIf(restrictedSandbox || isWindows)(
    'states the boundary of what it measured',
    () => {
      const { record } = runMeasured(holdMemoryScript(20, 1, 0));

      expect(record.boundary).toBe('process-tree-sampling');
      expect(String(record.unmeasured)).toContain('orphaned');
    },
    30000,
  );

  it.skipIf(restrictedSandbox || isWindows)(
    'propagates the measured command exit code',
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'measure-run-'));
      const script = join(dir, 'fail.mjs');
      writeFileSync(script, 'process.exit(3);\n');

      let status: number | undefined;
      try {
        execFileSync(
          process.execPath,
          [MEASURE_RUN, '--', process.execPath, script],
          { encoding: 'utf8', stdio: 'pipe' },
        );
      } catch (error) {
        status = (error as { status?: number }).status;
      }

      // A measurement wrapper that swallowed a non-zero exit would silently
      // turn a red gate green.
      expect(status).toBe(3);
    },
    30000,
  );

  // Node ignores SIGPIPE, so re-raising it does nothing. A suite killed by a
  // broken pipe (`npm test | head`) must still not look like a pass.
  it.skipIf(restrictedSandbox || isWindows)(
    'fails when the command dies by a signal the wrapper cannot die by',
    () => {
      const out = join(
        mkdtempSync(join(tmpdir(), 'measure-run-')),
        'record.jsonl',
      );
      const { status } = spawnSync(process.execPath, [
        MEASURE_RUN,
        '--out',
        out,
        '--',
        '/bin/sh',
        '-c',
        'kill -PIPE $$',
      ]);

      expect(status).toBe(141);
      expect(JSON.parse(readFileSync(out, 'utf8')).signal).toBe('SIGPIPE');
    },
    30000,
  );

  // Distinguishes "the root died" from "the owned workload died". Signalling
  // only the immediate child leaves grandchildren running: POSIX delivers a
  // signal to its target alone, and a parent's death does not kill its
  // children. Before the repair, a grandchild kept writing after the wrapper
  // took SIGTERM.
  //
  // The stalled case covers a `ps` that blocks: it must cost only samples, so
  // the last known workload is still terminated and the record still written.
  // Both cases require death BY the signal: exiting 0 here would report a
  // killed suite as a green gate (eshyra-500o).
  it.skipIf(restrictedSandbox || isWindows).each(['healthy', 'stalled'])(
    'terminates the whole owned workload on interruption, not just its root (%s ps)',
    async (ps) => {
      const dir = mkdtempSync(join(tmpdir(), 'measure-run-'));
      const script = join(dir, 'heartbeat.mjs');
      const beat = join(dir, 'beat.txt');
      writeFileSync(
        script,
        `
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const self = new URL(import.meta.url).pathname;
if (process.argv[2] === 'grandchild') {
  setInterval(() => appendFileSync(${JSON.stringify(beat)}, 'x'), 100);
  setTimeout(() => process.exit(0), 20000);
} else {
  spawn(process.execPath, [self, 'grandchild'], { stdio: 'ignore' });
  setTimeout(() => {}, 20000);
}
`,
      );
      writeFileSync(beat, '');

      // Passes through to the real ps until `stall` exists, then blocks.
      const bin = join(dir, 'bin');
      const stall = join(dir, 'stall');
      mkdirSync(bin);
      writeFileSync(
        join(bin, 'ps'),
        `#!/bin/sh\nPATH=\${PATH#*:}\n[ -e '${stall}' ] && exec sleep 30\nexec ps "$@"\n`,
        { mode: 0o755 },
      );

      const out = join(dir, 'record.jsonl');
      const tracePath = join(dir, 'trace.jsonl');
      const wrapper = spawn(
        process.execPath,
        [
          MEASURE_RUN,
          '--out',
          out,
          '--trace',
          tracePath,
          '--',
          process.execPath,
          script,
        ],
        {
          stdio: 'ignore',
          env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
        },
      );
      const exited = new Promise<NodeJS.Signals | null>((resolve) => {
        wrapper.on('exit', (_code, signal) => resolve(signal));
      });
      const wait = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms));

      // Interrupt only once the grandchild is beating and a sample owns it.
      const owned = () =>
        existsSync(tracePath) &&
        readFileSync(tracePath, 'utf8').includes('"processes":2');
      while (statSync(beat).size === 0 || !owned()) await wait(50);

      if (ps === 'stalled') writeFileSync(stall, '');
      wrapper.kill('SIGTERM');
      expect(await exited).toBe('SIGTERM');
      expect(JSON.parse(readFileSync(out, 'utf8')).signal).toBe('SIGTERM');

      // The grandchild is silent because it was terminated, not because the
      // root exited: the root's death alone would leave it beating.
      await wait(200);
      const afterExit = statSync(beat).size;
      await wait(800);
      expect(statSync(beat).size).toBe(afterExit);
    },
    30000,
  );

  it('rejects an invocation with no command to measure', () => {
    expect(() =>
      execFileSync(process.execPath, [MEASURE_RUN, '--label', 'x'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    ).toThrow();
  });
});

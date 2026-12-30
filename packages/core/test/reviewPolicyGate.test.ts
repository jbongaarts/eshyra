import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Permanent evidence for eshyra-bfwh: review work cannot start in a Claude
// context that has not read the review policy, and ordinary work is untouched.
describe('review policy gate hook', () => {
  const script = join(process.cwd(), '.claude/hooks/review-policy-gate.mjs');
  const policy = join(process.cwd(), 'docs/design-and-pr-review-policy.md');
  let tmp: string;

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'eshyra-review-gate-'));
  });
  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  function run(input: string): string {
    return execFileSync(process.execPath, [script], {
      input,
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
    });
  }
  function hook(event: string, fields: object = {}): string {
    return run(
      JSON.stringify({ session_id: 's1', hook_event_name: event, ...fields }),
    );
  }
  const pre = (tool_name: string, tool_input: object, extra: object = {}) =>
    hook('PreToolUse', { tool_name, tool_input, ...extra });
  const bash = (command: string, extra: object = {}) =>
    pre('Bash', { command }, extra);
  const readPolicy = (tool_input: object = {}, extra: object = {}) =>
    hook('PostToolUse', {
      tool_name: 'Read',
      tool_input: { file_path: policy, ...tool_input },
      ...extra,
    });
  const denied = (output: string) =>
    output !== '' &&
    JSON.parse(output).hookSpecificOutput.permissionDecision === 'deny';

  it('denies review actions until the whole policy is read', () => {
    const actions = [
      () => bash('gh pr review 12 --approve'),
      () => bash('gh pr diff 12'),
      () => bash('gh pr view 12 --json reviews'),
      () => bash('gh api repos/o/r/pulls/12/comments'),
      () => pre('Skill', { skill: 'code-review' }),
    ];
    for (const action of actions) expect(denied(action())).toBe(true);

    readPolicy({ limit: 20 });
    expect(denied(bash('gh pr diff 12'))).toBe(true);

    readPolicy();
    for (const action of actions) expect(action()).toBe('');
  });

  it('leaves ordinary work alone', () => {
    expect(hook('UserPromptSubmit', { prompt: 'Fix the dice parser' })).toBe(
      '',
    );
    for (const command of [
      'gh pr create --fill',
      'gh pr view 12 --json state',
      'git commit -m x && git push',
    ]) {
      expect(bash(command)).toBe('');
    }
    expect(pre('Edit', { file_path: '/x' })).toBe('');
  });

  it.each([
    '<ci-monitor-event>a review comment</ci-monitor-event>',
    'Address the review findings',
    'Please review PR 12',
    '/code-review high',
  ])(
    'holds changes after the review prompt %j until the policy is read',
    (prompt) => {
      expect(hook('UserPromptSubmit', { prompt })).toContain(
        'docs/design-and-pr-review-policy.md',
      );
      expect(denied(pre('Edit', { file_path: '/x' }))).toBe(true);
      expect(denied(bash('git -C /x push'))).toBe(true);
      expect(bash('npm test')).toBe('');
      readPolicy();
      expect(pre('Edit', { file_path: '/x' })).toBe('');
    },
  );

  it('tracks each context separately and closes again after compaction', () => {
    readPolicy();
    expect(bash('gh pr diff 12')).toBe('');
    expect(denied(bash('gh pr diff 12', { agent_id: 'a1' }))).toBe(true);
    expect(denied(bash('gh pr diff 12', { session_id: 's2' }))).toBe(true);

    hook('SessionStart', { source: 'resume' });
    expect(bash('gh pr diff 12')).toBe('');
    hook('SessionStart', { source: 'compact' });
    expect(denied(bash('gh pr diff 12'))).toBe(true);
  });

  it('fails open on malformed input', () => {
    expect(run('not json')).toBe('');
    expect(run('{}')).toBe('');
  });

  it('is registered for every event it handles and names a real file', () => {
    expect(existsSync(policy)).toBe(true);
    const { hooks } = JSON.parse(
      readFileSync(join(process.cwd(), '.claude/settings.json'), 'utf8'),
    );
    const matcherFor = (event: string) =>
      hooks[event].find((entry: { hooks: { command: string }[] }) =>
        entry.hooks.some((h) => h.command.includes('review-policy-gate.mjs')),
      )?.matcher;
    expect(matcherFor('PreToolUse')).toBe('Bash|Skill|Edit|Write|NotebookEdit');
    expect(matcherFor('PostToolUse')).toBe('Read');
    expect(matcherFor('SessionStart')).toBe('compact|clear');
    expect(hooks.UserPromptSubmit).toHaveLength(1);
  });
});

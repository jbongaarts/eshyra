#!/usr/bin/env node
// Review-policy gate (eshyra-bfwh): make a Claude Code session read
// docs/design-and-pr-review-policy.md before it reviews a pull request or acts
// on review feedback.
//
// AGENTS.md links the policy but does not load it, and the policy exceeds the
// 10,000-character cap on hook-injected context, so injecting it would leave
// only a preview. The gate instead denies the first review action, and names
// the file to read. Once the file has been read, nothing further is denied.
//
// Events (registered in .claude/settings.json):
//   UserPromptSubmit   a prompt that starts review work, including a desktop
//                      <ci-monitor-event>, marks review work as pending and
//                      tells the session to read the policy.
//   PreToolUse         denies review commands and review skills until the
//                      policy is read; while review work is pending, also
//                      denies edits, commits and pushes.
//   PostToolUse        a whole-file Read of the policy opens the gate.
//   SessionStart       compaction drops the text from context, so it closes
//                      the gate again.
//
// State is per context: the session id plus the subagent id, because a subagent
// does not see what its parent read. The gate checks that the policy was read,
// not that it was followed. It FAILS OPEN on malformed input or a state error:
// a broken reminder must not wedge a session. Codex does not run these hooks.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const POLICY = 'docs/design-and-pr-review-policy.md';

const REVIEW_PROMPT = [
  /<ci-monitor-event\b/,
  /^\s*\/(?:code-review|security-review|review)\b/,
  /\bchanges[ _]requested\b/i,
  /\breview (?:comment|finding|feedback)s?\b/i,
  /\breview(?:ing)?\b[^.\n]{0,40}(?:\bPR\b|\bpull request\b|\/pull\/\d+|#\d+)/i,
];

// Commands that read a PR for review, read its review feedback, or publish one.
const REVIEW_COMMAND = [
  /\bgh\s+pr\s+(?:review|diff|comment)\b/,
  /\bgh\s+pr\s+view\b[^\n;|&]*(?:--comments\b|\b(?:reviews|comments|latestReviews)\b)/,
  /\bgh\s+api\b[^\n;|&]*\/(?:pulls|issues)\/[^/\s]+\/(?:reviews|comments)\b/,
  /\bgh\s+api\s+graphql\b[\s\S]*\breview(?:Threads|s)\b/,
];
const REVIEW_SKILL = /^(?:code-review|security-review|review)$/;
const CHANGE_COMMAND = /\bgit\b[^\n;|&]*\s(?:commit|push)\b/;
const CHANGE_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit']);

const matchesAny = (patterns, text) => patterns.some((p) => p.test(text));

function emit(hookEventName, fields) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName, ...fields } }),
  );
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (typeof input.session_id !== 'string' || !input.session_id) return;

  const key = createHash('sha256')
    .update(JSON.stringify([input.session_id, input.agent_id ?? '']))
    .digest('hex');
  const dir = join(tmpdir(), 'eshyra-review-policy');
  const readMarker = join(dir, `${key}.read`);
  const pendingMarker = join(dir, `${key}.pending`);
  const mark = (path) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path, '');
  };
  const tool = input.tool_name;
  const args = input.tool_input ?? {};

  switch (input.hook_event_name) {
    case 'SessionStart':
      if (input.source === 'compact' || input.source === 'clear') {
        rmSync(readMarker, { force: true });
      }
      return;

    case 'UserPromptSubmit':
      if (!matchesAny(REVIEW_PROMPT, String(input.prompt ?? ''))) return;
      if (existsSync(readMarker)) return;
      mark(pendingMarker);
      emit('UserPromptSubmit', {
        additionalContext: `This looks like pull request review work. Before evaluating or acting on any finding, read all of ${POLICY} with the Read tool (no offset or limit). Edits, commits and pushes are blocked until then.`,
      });
      return;

    case 'PostToolUse':
      if (
        tool === 'Read' &&
        String(args.file_path ?? '')
          .replaceAll('\\', '/')
          .endsWith(`/${POLICY}`) &&
        args.offset === undefined &&
        args.limit === undefined
      ) {
        mark(readMarker);
        rmSync(pendingMarker, { force: true });
      }
      return;

    case 'PreToolUse': {
      if (existsSync(readMarker)) return;
      const command = tool === 'Bash' ? String(args.command ?? '') : '';
      const reviews =
        matchesAny(REVIEW_COMMAND, command) ||
        (tool === 'Skill' && REVIEW_SKILL.test(String(args.skill ?? '')));
      const changes = CHANGE_TOOLS.has(tool) || CHANGE_COMMAND.test(command);
      if (!reviews && !(changes && existsSync(pendingMarker))) return;
      emit('PreToolUse', {
        permissionDecision: 'deny',
        permissionDecisionReason: `Read all of ${POLICY} with the Read tool (no offset or limit), then retry this call. The repository requires that policy to be in context before reviewing a pull request or acting on review feedback.`,
      });
      return;
    }
  }
}

try {
  main();
} catch {
  // Fail open; see the header.
}

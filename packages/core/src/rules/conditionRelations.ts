/**
 * Condition-relation semantics for `mechanics.conditions` entries in generated
 * rules packs.
 *
 * A `mechanics.conditions` entry records what an effect's source text SAYS
 * about a condition, not just that the condition was mentioned. Raw
 * condition-name matches conflate "this effect applies the condition" with
 * prevention clauses, removal clauses, advantage clauses, immunity clauses,
 * targeting exclusions, and incidental prose (eshyra-qqyj, eshyra-o9bd.18.3) —
 * unsafe for deterministic game-state logic: a tool acting on Branding Smite's
 * "can't become invisible" as "apply Invisible" would do the opposite of the
 * SRD effect.
 *
 * This module owns only the closed relation vocabulary and the lexical fact of
 * which SRD condition names a text contains. WHICH relation a sentence asserts
 * is a judgment about prose intent, so it is not computed here: it is recorded
 * once in the reviewed, source-quoting census
 * (`conditionRelationCensus.ts`), which the SRD importer emits from and
 * `srdAudit.ts` checks the committed pack against (eshyra-rv4f). `kindSchemas`
 * validates against the vocabulary below.
 *
 * ## Relation vocabulary (closed) — contract for deterministic consumers
 *
 * State mutations (a consumer may act on these):
 * - `applies`  — the effect inflicts the condition ("becomes frightened",
 *                "is knocked prone", "must succeed ... or be poisoned").
 * - `removes`  — the effect ends the condition ("is no longer charmed",
 *                "end ... The condition can be blinded, deafened, ...").
 *
 * Non-mutating relations (descriptive; a consumer must NOT apply or remove
 * the condition from these — consult the source text):
 * - `prevents`     — the effect blocks the condition from being applied
 *                    ("can't be charmed, frightened, or possessed by them",
 *                    "can't become invisible until the spell ends").
 * - `suppresses`   — the effect temporarily suppresses an existing condition
 *                    without ending it ("You can suppress any effect causing
 *                    a target to be charmed or frightened").
 * - `immune`       — an immunity/protection statement ("immune to being
 *                    frightened", "unaffected by ...").
 * - `advantage`    — grants advantage on saves/checks against the condition.
 * - `disadvantage` — imposes disadvantage related to the condition.
 * - `exclusion`    — a targeting/benefit exclusion ("ignoring unconscious
 *                    creatures", "if you are incapacitated ... you lose this
 *                    benefit", "already restrained").
 * - `gates`        — the condition is a precondition or targeting gate, not
 *                    an output ("while the vampire is incapacitated in its
 *                    resting place", "a creature that is grappled",
 *                    "creatures that can't be charmed are immune").
 * - `mention`      — any other mention; no structured claim at all.
 *
 * The eshyra-o9bd.18.3 acceptance vocabulary maps onto these names as:
 * inflicts=`applies`, prevents=`prevents`, removes=`removes`,
 * suppresses=`suppresses`, protectsFrom/immunizesAgainst=`immune`,
 * grantsAdvantageAgainst=`advantage`, excludes=`exclusion`, gatesOn=`gates`,
 * mentions=`mention`.
 */

import { deepFreeze } from './censusCore.js';

/**
 * The closed vocabulary and the lexical condition-name list are frozen, and the
 * importer, census checker and audit read module-private frozen copies rather
 * than the exports below, so no consumer can reorder or extend what a genuine
 * build resolves against through an exported alias (eshyra-rv4f.9, S7).
 */
const RELATION_VALUES = Object.freeze([
  'applies',
  'removes',
  'prevents',
  'suppresses',
  'immune',
  'advantage',
  'disadvantage',
  'exclusion',
  'gates',
  'mention',
] as const);

/** Closed relation vocabulary; `kindSchemas` validates against this list. */
export const CONDITION_RELATION_VALUES = Object.freeze([
  ...RELATION_VALUES,
]) as typeof RELATION_VALUES;

/** Module-private frozen copy for the census checker (never exported). */
export function relationVocabulary(): ReadonlySet<string> {
  return new Set(RELATION_VALUES);
}

export type ConditionRelation = (typeof RELATION_VALUES)[number];

/**
 * The 14 SRD 5.1 condition names that appear as adjectives in effect prose
 * (Appendix A. Exhaustion never reads as "is exhaustion", but it IS applied
 * by its own phrasing — "suffer(s) one level of exhaustion" (Berserker
 * Frenzy, Sewer Plague, Cackle Fever) — so it is recognized lexically here like
 * the adjectives, and its relation is a reviewed census row like any other;
 * eshyra-o9bd.18.7.5, eshyra-rv4f.)
 */
const CONDITION_NAMES = Object.freeze([
  'blinded',
  'charmed',
  'deafened',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
] as const);

/** Frozen public view of the lexical list; `namedConditions` reads the private one. */
export const MECHANICS_CONDITION_NAMES = Object.freeze([
  ...CONDITION_NAMES,
]) as typeof CONDITION_NAMES;

/** The lexical condition names as a fresh set, for the census checker. */
export function lexicalConditionNames(): ReadonlySet<string> {
  return new Set(CONDITION_NAMES);
}

/**
 * The SRD condition names a text contains, in `MECHANICS_CONDITION_NAMES`
 * order. This is lexical name presence (a fact about the text), not intent:
 * the relation each named condition carries comes from the census.
 */
export function namedConditions(text: string): readonly string[] {
  return CONDITION_NAMES.filter((condition) =>
    new RegExp(`\\b${condition}\\b`, 'i').test(text),
  );
}

// Every exported function and list is frozen, so nothing a genuine build or
// audit calls can be replaced or extended through an export alias
// (eshyra-rv4f.11, S7).
deepFreeze(relationVocabulary);
deepFreeze(lexicalConditionNames);
deepFreeze(namedConditions);
deepFreeze(CONDITION_RELATION_VALUES);
deepFreeze(MECHANICS_CONDITION_NAMES);

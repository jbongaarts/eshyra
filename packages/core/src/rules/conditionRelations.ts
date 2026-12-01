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
 * This module is the single shared implementation: the SRD importer's
 * mechanics projection derives relations from it, `kindSchemas` validates
 * against its closed vocabulary, and the `condition-relation-safety` audit
 * gate in `srdAudit.ts` re-derives every emitted relation from the record's
 * own source text so importer output and audit expectations cannot drift
 * (same pattern as `SRD_5_1_TABLE_OWNERS`).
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

/** Closed relation vocabulary; `kindSchemas` validates against this list. */
export const CONDITION_RELATION_VALUES = [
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
] as const;

export type ConditionRelation = (typeof CONDITION_RELATION_VALUES)[number];

/**
 * The 14 SRD 5.1 condition names that appear as adjectives in effect prose
 * (Appendix A. Exhaustion never reads as "is exhaustion", but it IS applied
 * by its own phrasing — "suffer(s) one level of exhaustion" (Berserker
 * Frenzy, Sewer Plague, Cackle Fever) — which the applies grammar
 * recognizes; eshyra-o9bd.18.7.5.)
 */
export const MECHANICS_CONDITION_NAMES = [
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
] as const;

// "can't" / "cannot" with straight or curly apostrophe.
const CANT = `(?:can(?:['’])?t|cannot)`;

// A comma-separated condition list tail, so list phrasings resolve for every
// listed condition, not just the first: "can't be charmed, frightened, or
// possessed" must classify `frightened` too. Items are single words only, so
// the wildcard cannot swallow an unrelated clause.
const LIST = String.raw`(?:\w+(?:,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+))*`;

// Sentence adverbs that may sit between a copular verb and the condition it
// inflicts: "be magically charmed", "is also paralyzed", "is instantly
// petrified", "is either blinded or deafened", "are both restrained". A
// closed set (eshyra-mx0d). It is deliberately not "any -ly word": "The glyph
// is nearly invisible" describes concealment, not the Invisible condition.
// "stable but" is the one non-adverb lead-in ("the target is stable but
// poisoned" — giant centipede, eshyra-xogv).
const APPLIES_ADVERBS = String.raw`(?:(?:magically|instantly|immediately|permanently|automatically|already|also|either|both|then|instead|stable\s+but)\s+)*`;

// A closed qualifier that may trail an earlier condition-list member before the
// list continues (eshyra-xogv): a printed save-DC parenthetical ("grappled
// (escape DC 13) and restrained" — otyugh), a chosen-option parenthetical
// ("charmed (if you chose awe) or frightened" — Draconic Presence) or a
// duration ("poisoned for 5 (1d10) minutes and unconscious" — homunculus).
// Each form is a fixed shape, not a free parenthetical or open phrase.
const APPLIES_MEMBER_QUALIFIER = String.raw`(?:\s+\((?:escape DC \d+|if you chose \w+)\)|\s+for\s+\d+(?:\s*\(\w+\))?\s+(?:minute|hour|round|day)s?)?`;

// A condition list tail that accepts the same closed member qualifiers as the
// applies grammar (eshyra-mx0d.3): "causing you to be charmed (if you chose
// awe) or frightened" keeps every alternative under its governing operation.
const LIST_Q = String.raw`(?:\w+${APPLIES_MEMBER_QUALIFIER}(?:,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+))*`;

// What may follow a classified condition word (eshyra-mx0d.3): the end of the
// text, clause punctuation, a bullet, or a closed set of continuation words.
// A condition adjective followed by anything else is modifying a new noun
// phrase ("frightened creatures can approach it"), not completing the
// predicate, so the list-prefix grammar must not reach it.
const CONDITION_TAIL = String.raw`(?=\s*$|\s*[,.;:)•]|\s+(?:for|until|while|and|or|but|on|if|when|at|by|of|after|before|unless|as|with|to|in|from|\()|\s*\()`;

// Earlier members of a condition list that precede the classified condition:
// "is deafened and frightened" must classify `frightened` as well as
// `deafened`; the gate/exclusion grammars use it too, so "a creature that is
// charmed, frightened, or possessed" gates `frightened` rather than reading
// as an application. Members are SRD condition names only.
const APPLIES_CONDITION_LIST_PREFIX = String.raw`(?:(?:${MECHANICS_CONDITION_NAMES.join('|')})${APPLIES_MEMBER_QUALIFIER}(?:,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+))*`;

/**
 * Negation immediately preceding an applies-shaped phrase ("it isn't knocked
 * unconscious", "doesn't fall prone", "can't become invisible"). Tested
 * against the text BEFORE a candidate applies match; part of the guard that
 * prevention/negation phrasing can never be emitted as `applies`.
 */
const NEGATION_BEFORE_RE = new RegExp(
  String.raw`(?:\b(?:is|are|was|were|does|do|did|has|have|had|would|will|could|should)n(?:['’])?t|\bnot|\bnever|\bnor|\bno longer|\b${CANT}|\bwon(?:['’])?t)\s+(?:\w+\s+)?$`,
  'i',
);

// Negation anywhere earlier in the same clause of a cure/release/end
// operation: "is not cured of any effect making it blinded", "cannot release
// a restrained creature" (eshyra-mx0d.3). Such a clause asserts no removal.
const CLAUSE_NEGATION_RE =
  /\b(?:not|never|nor|neither|cannot|can(?:['’])?t|won(?:['’])?t|unable|without|\w+n(?:['’])?t)\b/i;

function clausePrefix(sentence: string, index: number): string {
  return (
    sentence
      .slice(0, index)
      .split(/[,;:.]/)
      .pop() ?? ''
  );
}

/** Whether `re` matches with no negation earlier in the same clause. */
function matchesAffirmatively(sentence: string, re: RegExp): boolean {
  for (const match of sentence.matchAll(re)) {
    if (!CLAUSE_NEGATION_RE.test(clausePrefix(sentence, match.index))) {
      return true;
    }
  }
  return false;
}

// A governing operation earlier in the sentence that makes an embedded
// "be <condition>" a description of the operation's object, not an
// infliction: "end one effect ... causing you to be charmed", "suppress any
// effect causing a target to be charmed", "can't cause it to be restrained"
// (eshyra-mx0d.3).
const GOVERNING_OPERATION_BEFORE_RE = new RegExp(
  String.raw`\b(?:end|ends|suppress\w*)\s+(?:one|any|an?|the)\s+(?:\w+\s+){0,3}effects?\b|\b(?:neither|nor|${CANT})\b[^,;:.]*\bcause[sd]?\b`,
  'i',
);

// Subordinate gates, relative clauses and contrary operations that make a
// non-copular infliction form a precondition, trigger or description rather
// than an affirmative infliction (eshyra-mx0d.3).
const NONCOPULAR_BLOCK_RE =
  /\b(?:if|unless|while|until|once|when|whenever|that|who|whom|which|cures?|cured|removes?|removed|ends?|ending|restores?|restored|suppress\w*|prevents?|immune|immunity|unaffected)\b/i;

/**
 * Non-copular infliction forms ("subjected to the petrified condition",
 * "trapped under the net and restrained") count only inside an affirmative
 * main clause: not negated, not under a subordinate gate, relative clause,
 * early-end trigger or contrary governing operation.
 */
function matchesInflictionClause(sentence: string, re: RegExp): boolean {
  for (const match of sentence.matchAll(re)) {
    const prefix = clausePrefix(sentence, match.index);
    if (CLAUSE_NEGATION_RE.test(prefix)) continue;
    if (NONCOPULAR_BLOCK_RE.test(prefix)) continue;
    if (NEGATION_BEFORE_RE.test(sentence.slice(0, match.index))) continue;
    return true;
  }
  return false;
}

function matchesCopularInfliction(sentence: string, re: RegExp): boolean {
  for (const match of sentence.matchAll(re)) {
    const before = sentence.slice(0, match.index);
    if (NEGATION_BEFORE_RE.test(before)) continue;
    if (GOVERNING_OPERATION_BEFORE_RE.test(before)) continue;
    return true;
  }
  return false;
}

// Checked in this order per sentence; the first matching relation wins. Order
// matters three ways: an advantage-against-conditions list ("...or knocked
// unconscious") must be `advantage`, not `applies`; a relative-clause immunity
// gate ("creatures that can't be charmed are immune") must be `gates`, not
// `prevents`; and `exclusion` stays ahead of `gates` so the established
// exclusion phrasings keep their classification.
const RELATION_PATTERNS: readonly {
  readonly relation: ConditionRelation;
  readonly test: (sentence: string, condition: string) => boolean;
}[] = [
  {
    relation: 'removes',
    test: (s, c) =>
      // Stillness of Mind (SRD p.28): the governing operation ends the
      // causing effect; the embedded "be charmed" does not inflict it.
      // Keep this source grammar bounded, including each list alternative.
      matchesAffirmatively(
        s,
        new RegExp(
          `\\bend one effect on yourself that is causing you to be ${APPLIES_ADVERBS}${LIST_Q}${c}\\b${CONDITION_TAIL}`,
          'gi',
        ),
      ) ||
      new RegExp(`\\bno longer\\s+(?:being\\s+)?${LIST}${c}\\b`, 'i').test(s) ||
      new RegExp(`\\bceases?\\s+to\\s+be\\s+${c}\\b`, 'i').test(s) ||
      new RegExp(`\\b${c}\\s+condition\\s+(?:also\\s+)?ends\\b`, 'i').test(s) ||
      new RegExp(`\\bremoves?\\s+the\\s+${c}\\b`, 'i').test(s) ||
      // Mass Heal (eshyra-53fm): "cured of all diseases and any effect making
      // them blinded or deafened" — the cure ends the causing effect. Closed
      // form: the object must be "any effect making/causing" the condition.
      matchesAffirmatively(
        s,
        new RegExp(
          `\\bcured\\s+of\\s+(?:\\w+\\s+){0,4}any\\s+effects?\\s+(?:making|causing)\\s+(?:\\w+\\s+)?${LIST}${c}\\b`,
          'gi',
        ),
      ) ||
      // Speak with Plants (eshyra-53fm): "cause the plants created by the
      // entangle spell to release a restrained creature" frees the creature.
      // Only restrained is source-justified: releasing a creature from
      // confinement does not cure poison, end fear or wake it (S4).
      (c === 'restrained' &&
        matchesAffirmatively(
          s,
          /\breleases?\s+an?\s+restrained\s+creature\b/gi,
        )) ||
      // Swallow actions (eshyra-53fm): "that creature is swallowed, and the
      // grapple ends" ends the grappled condition.
      (c === 'grappled' &&
        /\bswallowed,\s+and\s+the\s+grapple\s+ends\b/i.test(s)) ||
      // Lesser Restoration's removal list: "end either one disease or one
      // condition afflicting it. The condition can be blinded, deafened,
      // paralyzed, or poisoned."
      new RegExp(`\\bcondition\\s+can\\s+be\\s+${LIST}${c}\\b`, 'i').test(s) ||
      // Greater Restoration (eshyra-o9bd.18.7.9): "You can reduce the
      // target's exhaustion level by one, or end one of the following
      // effects on the target: • One effect that charmed or petrified the
      // target …" — both clauses remove, not apply.
      new RegExp(`\\breduces?\\b[^.;:]*\\b${c}\\s+level\\b`, 'i').test(s) ||
      new RegExp(
        `\\bend\\s+one\\s+of\\s+the\\s+following\\s+effects\\b[^.]*\\b${c}\\b`,
        'i',
      ).test(s),
  },
  {
    relation: 'suppresses',
    // Calm Emotions: "You can suppress any effect causing a target to be
    // charmed or frightened." Suppression pauses the condition's effect; it
    // neither applies nor ends it.
    test: (s, c) =>
      new RegExp(`\\bsuppress\\w*\\b[^.;]*\\b${c}\\b`, 'i').test(s),
  },
  {
    relation: 'immune',
    // Broad like `advantage` below: SRD immunity clauses are often a list
    // ("immunity to being charmed and frightened"), so the condition can sit
    // several words after "immune"/"immunity", not immediately after it.
    test: (s, c) =>
      new RegExp(`\\bimmun(?:e|ity)\\b[^.]*\\b${c}\\b`, 'i').test(s) ||
      new RegExp(`\\bunaffected\\s+by\\b[^.]*\\b${c}\\b`, 'i').test(s),
  },
  {
    relation: 'advantage',
    test: (s, c) => new RegExp(`\\badvantage\\b[^.]*\\b${c}\\b`, 'i').test(s),
  },
  {
    relation: 'disadvantage',
    test: (s, c) =>
      new RegExp(`\\bdisadvantage\\b[^.]*\\b${c}\\b`, 'i').test(s),
  },
  {
    relation: 'exclusion',
    test: (s, c) =>
      new RegExp(`\\bignoring\\s+(?:\\w+\\s+){0,2}${c}\\b`, 'i').test(s) ||
      // "knocked"/"fall(s)" may carry the condition inside a benefit-end or
      // revert trigger ("It ends early if you are knocked unconscious" —
      // Rage; "ends early only if you fall unconscious" — Persistent Rage;
      // "You automatically revert if you fall unconscious" — Wild Shape).
      // The benefit/form ends when the condition arrives; the feature does
      // not apply it (eshyra-o9bd.18.7.5).
      new RegExp(
        `\\bif\\s+(?:\\w+\\s+){0,3}(?:(?:are|is)\\s+${APPLIES_ADVERBS}(?:knocked\\s+)?|falls?\\s+)${APPLIES_CONDITION_LIST_PREFIX}${c}\\b`,
        'i',
      ).test(s) ||
      // Benefit-eligibility gate phrased as a can't-be list ("To gain this
      // benefit, you can't be blinded, deafened, or incapacitated" — Danger
      // Sense). The absence of the condition gates the benefit; nothing is
      // prevented (eshyra-o9bd.18.7.5).
      new RegExp(
        `\\bTo gain (?:this|the) benefit[^.]*\\b${CANT}\\s+be\\b[^.]*\\b${c}\\b`,
        'i',
      ).test(s) ||
      new RegExp(`\\balready\\s+${c}\\b`, 'i').test(s),
  },
  {
    relation: 'gates',
    test: (s, c) =>
      // Subordinate-clause precondition: "unless the creature is
      // incapacitated", "while the vampire is incapacitated in its resting
      // place", "until the devil is incapacitated or dies". The wildcard
      // cannot cross a comma, so "If the target is a Large or smaller
      // creature, it is grappled" keeps its `applies` reading.
      new RegExp(
        `\\b(?:if|unless|while|until|once)\\s+[^,;:.]*\\b(?:is|are|was|were|becomes?)\\s+${APPLIES_ADVERBS}${APPLIES_CONDITION_LIST_PREFIX}${c}\\b`,
        'i',
      ).test(s) ||
      // Relative-clause targeting gate: "a creature that is grappled by the
      // vampire, incapacitated, or restrained".
      new RegExp(
        `\\b(?:that|who)\\s+(?:is|are)\\s+${APPLIES_ADVERBS}${APPLIES_CONDITION_LIST_PREFIX}${c}\\b`,
        'i',
      ).test(s) ||
      // Immunity/auto-success gate on the condition: "Creatures that can't be
      // charmed are immune to this spell", "automatically succeeds ... if it
      // can't be charmed". The spell doesn't prevent the condition; it is
      // gated on the target's existing immunity to it.
      new RegExp(
        `\\b(?:that|who|if\\s+\\w+)\\s+${CANT}\\s+be(?:come)?\\s+${APPLIES_ADVERBS}${LIST_Q}${c}\\b`,
        'i',
      ).test(s) ||
      // Non-copular infliction forms inside a subordinate gate or early-end
      // trigger ("The effect ends early if you are subjected to the petrified
      // condition", "While the target is trapped under the net and
      // restrained") are preconditions, not applications (eshyra-mx0d.3).
      new RegExp(
        `\\b(?:if|unless|while|until|once|when)\\s+[^,;:.]*\\b(?:subjected\\s+to\\s+the\\s+${c}\\s+condition|trapped\\s+(?:\\w+\\s+){0,3}and\\s+${APPLIES_CONDITION_LIST_PREFIX}${c}\\b)`,
        'i',
      ).test(s),
  },
  {
    relation: 'prevents',
    test: (s, c) =>
      // "The target also can't be charmed, frightened, or possessed by them",
      // "can't become invisible until the spell ends", "The devil can't be
      // frightened while it can see an allied creature".
      new RegExp(
        `\\b${CANT}\\s+(?:be(?:come)?|being)\\s+${APPLIES_ADVERBS}${LIST_Q}${c}\\b`,
        'i',
      ).test(s) ||
      // Negated causation: "magical effects can't reduce its speed or cause
      // it to be restrained" (Kraken's Freedom of Movement trait).
      new RegExp(
        `\\b(?:${CANT}|neither|nor)\\b[^,;:.]*\\bcause[sd]?\\b[^,;:.]*\\bbe(?:come)?\\s+${APPLIES_ADVERBS}${LIST_Q}${c}\\b`,
        'i',
      ).test(s),
  },
  {
    relation: 'applies',
    test: (s, c) =>
      // Copular/passive infliction: "becomes frightened", "is knocked
      // prone", "or be magically charmed by the aboleth", "is deafened and
      // frightened", "is also paralyzed", "becoming petrified"
      // (eshyra-mx0d). Between the verb and the condition the grammar allows
      // sentence adverbs (APPLIES_ADVERBS) and earlier members of a condition
      // list (APPLIES_CONDITION_LIST_PREFIX); both are closed sets. The
      // classified condition must end its predicate (CONDITION_TAIL), so a
      // condition adjective modifying a new subject ("blinded, and frightened
      // creatures can approach it") is not a list member (eshyra-mx0d.3).
      // A governing end/suppress/negated-cause operation earlier in the
      // sentence keeps the embedded "be <condition>" from inflicting it.
      // "both" may interpose ("you and the creature are both restrained" —
      // the Grappler feat's pin; eshyra-o9bd.18.7.5). The levels-of
      // alternative is Cackle Fever's "gains one level of exhaustion"
      // (eshyra-o9bd.18.7.9).
      matchesCopularInfliction(
        s,
        new RegExp(
          `\\b(?:becom(?:es?|ing)|falls?|be|is|are|knocked)\\s+${APPLIES_ADVERBS}${APPLIES_CONDITION_LIST_PREFIX}${c}\\b${CONDITION_TAIL}|\\b(?:suffers?|gains?)(?:\\s+\\w+)?\\s+levels?\\s+of\\s+${c}\\b`,
          'gi',
        ),
      ) ||
      // eshyra-xogv non-copular infliction printed in the SRD: "subjected to
      // the petrified condition" (Flesh to Stone, Prismatic Spray/Wall) and
      // "trapped under the net and restrained" (Falling Net). Anchored to an
      // affirmative main clause (eshyra-mx0d.3): "ends early if you are
      // subjected to ...", "While the target is trapped ..." and negated or
      // relative forms do not apply.
      matchesInflictionClause(
        s,
        new RegExp(
          `\\bsubjected\\s+to\\s+the\\s+${c}\\s+condition\\b|\\btrapped\\s+(?:\\w+\\s+){0,3}and\\s+${APPLIES_CONDITION_LIST_PREFIX}${c}\\b${CONDITION_TAIL}`,
          'gi',
        ),
      ) ||
      // Divine Word's hit-point-threshold effect bullets: only under "suffers
      // an effect based on its current hit points", never under a cure or
      // other governing operation ("The spell cures the following
      // conditions: • 40 hit points or fewer: deafened and blinded").
      new RegExp(
        `\\bsuffers?\\s+an?\\s+effects?\\b[^.•]*(?:•[^•.]*)*•\\s*\\d+\\s+hit\\s+points\\s+or\\s+fewer:\\s+${APPLIES_CONDITION_LIST_PREFIX}${c}\\b${CONDITION_TAIL}`,
        'i',
      ).test(s) ||
      // eshyra-sexr: the swallow corpse escape ("can escape from the corpse
      // using 5 feet of movement, exiting prone") leaves the creature prone.
      // Closed to that printed shape: a bare "exiting prone" precondition
      // ("If exiting prone, ...") is not infliction.
      new RegExp(
        `\\bescape\\s+from\\s+the\\s+corpse\\s+(?:by\\s+)?using\\s+\\d+\\s+feet\\s+of\\s+movement,\\s+exiting\\s+${c}\\b`,
        'i',
      ).test(s),
  },
];

// A condition can be mentioned in more than one sentence with different
// relations (sleep's "ignoring unconscious creatures" exclusion clause vs.
// its "falls unconscious" effect clause; hallow's frightened is removed,
// prevented, AND inflicted by different chosen effects). When that happens,
// the state mutation the source text actually performs is what matters most
// to a deterministic consumer, so `applies`/`removes` outrank the merely
// descriptive relations — independent of RELATION_PATTERNS' per-sentence
// match order, which is tuned to avoid false positives within one sentence.
const AGGREGATION_PRIORITY: readonly ConditionRelation[] = [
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
];

export function splitConditionSentences(text: string): readonly string[] {
  return text.split(/(?<=[.!?])\s+/).filter((sentence) => sentence.length > 0);
}

export function classifyConditionRelation(
  sentences: readonly string[],
  condition: string,
): ConditionRelation {
  const found = new Set<ConditionRelation>();
  for (const sentence of sentences) {
    if (!new RegExp(`\\b${condition}\\b`, 'i').test(sentence)) continue;
    const match = RELATION_PATTERNS.find(({ test }) =>
      test(sentence, condition),
    );
    found.add(match?.relation ?? 'mention');
  }
  for (const relation of AGGREGATION_PRIORITY) {
    if (found.has(relation)) return relation;
  }
  return 'mention';
}

/**
 * Derive the full `mechanics.conditions` projection for one effect text:
 * one entry per SRD condition name mentioned anywhere in the text, with the
 * aggregated relation.
 */
export function deriveConditionMechanics(
  text: string,
): readonly { condition: string; relation: ConditionRelation }[] {
  const sentences = splitConditionSentences(text);
  const out: { condition: string; relation: ConditionRelation }[] = [];
  for (const condition of MECHANICS_CONDITION_NAMES) {
    if (new RegExp(`\\b${condition}\\b`, 'i').test(text)) {
      out.push({
        condition,
        relation: classifyConditionRelation(sentences, condition),
      });
    }
  }
  return out;
}

import { SRD_5_1_SKILLS } from '../../../src/character/srdCreationChoices.js';
import { namedConditions } from '../../../src/rules/conditionRelations.js';
import type { ProficiencyGrantEffect } from '../../../src/rules/featureChoices.js';
import { camelCase } from './classProgression.js';
import {
  parseCreatureSpellcasting,
  type SpellRefResolver,
} from './creatureSpellcasting.js';
import { normalizePdfHyphenCluster } from './extract.js';
import { projectS1SummoningMechanics } from './s1SummoningSpecs.js';
import type {
  ActionExtraction,
  FeatExtraction,
  HazardExtraction,
  SpellExtraction,
} from './types.js';

type Mechanics = Record<string, unknown>;
type ActionMechanicsProjection = {
  readonly actionEconomy: {
    readonly cost: 'action';
  };
  readonly effects: readonly Mechanics[];
};

/**
 * Resolves a free-text spell name fragment captured from feature prose to a
 * stable `spell:<slug>` ref, or `undefined` when the fragment is not a known
 * SRD spell. The importer builds this from the emitted spell records so the
 * `spellGrants` projection can fail closed: a captured fragment becomes a
 * structured grant only when it resolves to a real spell. Garbage regex
 * residue (e.g. "two cantrips of your choice from the bard") resolves to
 * `undefined` and is omitted rather than emitted as authoritative data
 * (eshyra-vk23.1).
 */
export type SpellGrantResolver = (candidate: string) => string | undefined;

const ABILITIES = [
  'Strength',
  'Dexterity',
  'Constitution',
  'Intelligence',
  'Wisdom',
  'Charisma',
] as const;

/**
 * The 13 canonical SRD 5.1 damage types (PH ch. 9 "Damage Types"). `mechanics.
 * damage[].type` must be one of these — `parseDamage`'s "<dice> <word>
 * damage" pattern otherwise happily captures non-damage adjectives too, e.g.
 * Enlarge/Reduce's "1d4 extra damage" / "1d4 less damage" weapon-size flavor
 * text (eshyra-erf5.4), which are not dealt damage at all.
 */
const SRD_5_1_DAMAGE_TYPES: ReadonlySet<string> = new Set([
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
]);

/**
 * Typed proficiency grants (eshyra-olc5.7.1). A proficiency effect keeps its
 * verbatim `grant` text and gains OPTIONAL typed fields only when the WHOLE
 * grant phrase parses into a closed vocabulary: saving throws (one ability),
 * SRD skills (canonical Title Case names), or armor categories. Anything else
 * (weapons, tools, languages, "three skills of your choice", conditional
 * grants) stays free text only, so no proficiency is ever invented.
 */
const TYPED_ABILITY_NAMES: readonly string[] = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
];
const TYPED_ARMOR_CATEGORIES: readonly string[] = [
  'light armor',
  'medium armor',
  'heavy armor',
  'shields',
];

export interface TypedProficiencyFields {
  readonly savingThrows?: readonly string[];
  readonly skills?: readonly string[];
  readonly armor?: readonly string[];
}

/** Split an "A, B, and C" / "A and B" list; returns undefined when empty. */
function splitGrantList(list: string): string[] | undefined {
  const items = list
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/)
    .map((item) => item.trim());
  if (items.some((item) => item.length === 0)) return undefined;
  return items;
}

/**
 * Type a verbatim proficiency grant phrase (the text after "proficiency
 * with/in", or "proficiency in all ..."). Returns typed fields only when the
 * entire phrase is in the closed vocabulary; otherwise `{}`.
 */
export function typeProficiencyGrant(grant: string): TypedProficiencyFields {
  const phrase = grant
    .trim()
    .replace(/^the\s+/i, '')
    .trim();

  const save = /^(\w+) saving throws$/i.exec(phrase);
  if (save !== null) {
    const ability = save[1].toLowerCase();
    return TYPED_ABILITY_NAMES.includes(ability)
      ? { savingThrows: [ability] }
      : {};
  }

  const skillPhrase = /^(.+?) skills?$/i.exec(phrase);
  if (skillPhrase !== null) {
    const names = splitGrantList(skillPhrase[1]);
    if (names === undefined) return {};
    const canonical: string[] = [];
    for (const name of names) {
      const match = SRD_5_1_SKILLS.find(
        (skill) => skill.toLowerCase() === name.toLowerCase(),
      );
      if (match === undefined || canonical.includes(match)) return {};
      canonical.push(match);
    }
    return { skills: canonical };
  }

  const armorItems = splitGrantList(phrase.toLowerCase());
  if (
    armorItems !== undefined &&
    armorItems.length > 0 &&
    armorItems.every((item) => TYPED_ARMOR_CATEGORIES.includes(item)) &&
    new Set(armorItems).size === armorItems.length
  ) {
    return { armor: armorItems };
  }
  return {};
}

/**
 * The typed proficiency effect an option's own prose grants (eshyra-olc5.7.1),
 * or undefined when no grant phrase types. Runs only the proficiency grammar
 * (no other projector), so unrelated option prose never gains mechanics.
 */
export function typedProficiencyEffectFromText(
  text: string,
): ProficiencyGrantEffect | undefined {
  const match =
    /\b[Yy]ou (?:have|gain) proficiency (with|in) ([^.]+)\.|\b[Yy]ou are considered proficient in ([^.]+)\./.exec(
      text,
    );
  if (match === null) return undefined;
  const grant = (match[2] ?? match[3]).trim();
  const typed = typeProficiencyGrant(grant);
  if (Object.keys(typed).length === 0) return undefined;
  return { kind: 'proficiency', grant, ...typed };
}

export function compact<T extends Record<string, unknown>>(obj: T): T {
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    if (
      value === undefined ||
      (Array.isArray(value) && value.length === 0) ||
      (typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        Object.keys(value).length === 0)
    ) {
      delete obj[key];
    }
  }
  return obj;
}

/**
 * One "<avg> (<dice>) <type> damage" term. The sign may be ASCII or the
 * printed Unicode minus (U+2212, eshyra-o9bd.19.4.2) or the en dash (U+2013,
 * the Jackal's "1 (1d4 – 1) piercing damage", eshyra-o9bd.19.6.7.11): all
 * normalize to ASCII so a minus is never silently unmatched.
 */
const DAMAGE_TERM_RE =
  /(?:(\d+)\s*\()?(\d+d\d+(?:\s*[+\u2212\u2013-]\s*\d+)?)\)?\s+([a-z]+)\s+damage/gi;

/**
 * One "<avg> (<dice>) <typeA> or <typeB> damage (<chooser>'s choice)" term: one
 * roll whose type is the attacker's choice between two printed types — the SRD
 * Djinni Scimitar's "plus 3 (1d6) lightning or thunder damage (djinni's
 * choice)" (eshyra-roge). Projected as a `typeOptions` entry, the same
 * representation spell Fire Shield uses; both options carry the printed
 * parenthetical as their condition.
 */
const CHOICE_TYPE_DAMAGE_TERM_RE =
  /(?:(\d+)\s*\()?(\d+d\d+(?:\s*[+\u2212\u2013-]\s*\d+)?)\)?\s+([a-z]+) or ([a-z]+)\s+damage\s*\(([^()]*\bchoice)\)/gi;

/**
 * One flat "<N> <type> damage" term with no dice ("Hit: 1 piercing damage").
 * Only meaningful outside a dice term's span (see `projectHitDamage`).
 */
const FLAT_DAMAGE_TERM_RE = /(?<![\w(])(\d+)\s+([a-z]+)\s+damage/gi;

/** Normalize a printed dice expression to ASCII ("1d4 − 1" -> "1d4 - 1"). */
function normalizeDice(dice: string): string {
  return dice.replace(/[\u2212\u2013]/g, '-').replace(/\s+/g, ' ');
}

/** Parse a printed signed integer, accepting the Unicode minus. */
function signedNumber(text: string): number {
  return Number(text.replace(/\u2212/g, '-'));
}

function parseDamage(text: string): readonly Mechanics[] {
  const out: Mechanics[] = [];
  for (const match of text.matchAll(DAMAGE_TERM_RE)) {
    const type = match[3].toLowerCase();
    if (!SRD_5_1_DAMAGE_TYPES.has(type)) continue;
    out.push(
      compact({
        average: match[1] === undefined ? undefined : Number(match[1]),
        dice: normalizeDice(match[2]),
        type,
      }),
    );
  }
  return out;
}

/**
 * A single damage roll whose damage TYPE is one of two printed alternatives,
 * each with its own verbatim condition: "2d8 fire damage from a warm shield, or
 * 2d8 cold damage from a cold shield" (spell:fire-shield) and "3d8 radiant
 * damage (if you are good or neutral) or 3d8 necrotic damage (if you are
 * evil)" (spell:spirit-guardians). Only one of the two types applies, so they
 * are one damage entry with `typeOptions`, not two cumulative entries
 * (eshyra-o9bd.19.3.1.1, O3b). Requires identical dice on both sides.
 */
const ALTERNATIVE_TYPE_DAMAGE_RE =
  /\b(\d+d\d+(?:\s*[+-]\s*\d+)?) ([a-z]+) damage( (?:from|if|when|while) [^,.;()]+| \((?:if|when|while) [^)]+\))?,? or \1 ([a-z]+) damage( (?:from|if|when|while) [^,.;()]+| \((?:if|when|while) [^)]+\))?/gi;

function alternativeTypeCondition(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.startsWith('(') && trimmed.endsWith(')')
    ? trimmed.slice(1, -1)
    : trimmed;
}

/**
 * Spell damage: the `parseDamage` entries, with each printed alternative-type
 * pair folded into one `typeOptions` entry at the first member's position.
 */
function parseSpellDamage(text: string): Mechanics[] {
  const out: Mechanics[] = [...parseDamage(text)];
  for (const match of text.matchAll(ALTERNATIVE_TYPE_DAMAGE_RE)) {
    const [, rawDice, firstType, firstCondition, secondType, secondCondition] =
      match;
    const first = firstType.toLowerCase();
    const second = secondType.toLowerCase();
    if (
      firstCondition === undefined ||
      secondCondition === undefined ||
      first === second ||
      !SRD_5_1_DAMAGE_TYPES.has(first) ||
      !SRD_5_1_DAMAGE_TYPES.has(second)
    ) {
      continue;
    }
    const dice = rawDice.replace(/\s+/g, ' ');
    const firstIndex = out.findIndex(
      (entry) => entry.dice === dice && entry.type === first,
    );
    const secondIndex = out.findIndex(
      (entry) => entry.dice === dice && entry.type === second,
    );
    if (firstIndex < 0 || secondIndex < 0) {
      throw new Error(
        `alternative damage ${dice} ${first}/${second} unmatched`,
      );
    }
    const merged: Mechanics = {
      dice,
      typeOptions: [
        { type: first, condition: alternativeTypeCondition(firstCondition) },
        { type: second, condition: alternativeTypeCondition(secondCondition) },
      ],
    };
    const kept = out.filter(
      (_, index) => index !== firstIndex && index !== secondIndex,
    );
    kept.splice(Math.min(firstIndex, secondIndex), 0, merged);
    out.splice(0, out.length, ...kept);
  }
  return out;
}

/**
 * A weapon-damage-die MODIFIER, not dealt damage itself — e.g. Enlarge's
 * "attacks with them deal 1d4 extra damage" / Reduce's "deal 1d4 less damage"
 * (eshyra-erf5.4). Distinct from `mechanics.damage`, which is always damage a
 * creature/effect directly deals.
 */
const WEAPON_DAMAGE_DELTA_RE =
  /\battacks with (?:it|them) deal (\d+d\d+(?:\s*[+\u2212-]\s*\d+)?) (extra|less) damage/gi;

function parseWeaponDamageModifiers(text: string): readonly Mechanics[] {
  const out: Mechanics[] = [];
  for (const match of text.matchAll(WEAPON_DAMAGE_DELTA_RE)) {
    out.push({
      dice: normalizeDice(match[1]),
      operation: match[2].toLowerCase() === 'extra' ? 'increase' : 'decrease',
    });
  }
  return out;
}

/**
 * The save's success branch halves the damage: one printed sentence pairs a
 * success with half damage — "…or half as much damage on a successful one",
 * "On a successful save, it takes half damage and isn't poisoned", "half the
 * bludgeoning damage and isn't stunned" (eshyra-o9bd.19.4.3.1). Sentence-scoped
 * so a success and a halving in different sentences never combine.
 */
function hasHalfDamageOnSuccess(text: string): boolean {
  return text
    .split(/(?<=[.!?])\s+/)
    .some(
      (sentence) =>
        /\bhalf (?:as much (?:extra )?|the (?:[a-z]+ )?)?damage\b/i.test(
          sentence,
        ) && /\bsuccess(?:ful)?\b/i.test(sentence),
    );
}

/**
 * The single save a text projects, carrying its source success branch when the
 * same text prints one.
 */
function parseSaveWithSuccessBranch(text: string): Mechanics | undefined {
  const save = parseSave(text);
  if (save === undefined || !hasHalfDamageOnSuccess(text)) return save;
  return { ...save, damageOnSuccess: 'half' };
}

/**
 * A printed alternative-ability save: "DC 16 Strength or Dexterity saving
 * throw (target's choice)" (creature:bulette, Deadly Leap). The target picks
 * which of the printed abilities to roll, so the projection carries the exact
 * printed abilities in printed order instead of one of them (eshyra-o9bd.19.3.1.1).
 */
const ALTERNATIVE_SAVE_RE = new RegExp(
  `\\b((?:${ABILITIES.join('|')})(?:\\s+or\\s+(?:${ABILITIES.join('|')}))+)\\s+saving throw\\b(\\s*\\(target[’']s choice\\))?`,
  'i',
);

function parseSave(text: string): Mechanics | undefined {
  const alternative = ALTERNATIVE_SAVE_RE.exec(text);
  if (alternative !== null) {
    const abilityOptions = alternative[1]
      .split(/\s+or\s+/i)
      .map((ability) => ability.toLowerCase());
    if (new Set(abilityOptions).size !== abilityOptions.length) {
      throw new Error(`save lists a repeated ability: ${alternative[0]}`);
    }
    const dc =
      /\bDC\s+(\d+)\s+(?:[A-Z][a-z]+\s+or\s+)+[A-Z][a-z]+\s+saving throw\b/.exec(
        text,
      );
    return compact({
      abilityOptions,
      chosenBy: alternative[2] === undefined ? undefined : 'target',
      dc: dc === null ? undefined : Number(dc[1]),
    });
  }
  const ability = ABILITIES.find((candidate) =>
    new RegExp(`\\b${candidate}\\s+saving throw\\b`, 'i').test(text),
  );
  const dc = /\bDC\s+(\d+)\s+([A-Z][a-z]+)\s+saving throw\b/.exec(text);
  if (ability === undefined && dc === null) return undefined;
  return compact({
    ability: ability?.toLowerCase(),
    dc: dc === null ? undefined : Number(dc[1]),
  });
}

/**
 * Condition leaves carry only the lexically named condition here: which SRD
 * condition names a text contains is a fact about the text. The relation each
 * leaf asserts is a reviewed judgment recorded in the source-quoting census
 * (`src/rules/conditionRelationCensus.ts`); `buildPackWithFieldProvenance`
 * resolves it via `applyConditionRelationCensus` and fails closed on any
 * missing row, stale row, or non-verbatim quote (eshyra-rv4f).
 */
function parseConditions(text: string): readonly Mechanics[] {
  return namedConditions(text).map((condition) => ({ condition }));
}

const STANDARD_ACTION_MECHANICS: ReadonlyMap<
  string,
  ActionMechanicsProjection
> = new Map([
  [
    'attack',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'makeAttack',
          count: 1,
          attackKinds: ['melee', 'ranged'],
          ruleRef: 'rule:making-an-attack',
          extraAttacksFromFeatures: true,
        },
      ],
    },
  ],
  [
    'cast a spell',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'castSpell',
          castingTime: '1 action',
          ruleRef: 'rule:casting-a-spell',
          note: 'Only spells with a casting time of 1 action use this action in combat.',
        },
      ],
    },
  ],
  [
    'dash',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'extraMovement',
          amount: 'speed-after-modifiers',
          duration: 'current-turn',
        },
      ],
    },
  ],
  [
    'disengage',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'preventOpportunityAttacks',
          scope: 'your-movement',
          duration: 'rest-of-turn',
          ruleRef: 'rule:opportunity-attacks',
        },
      ],
    },
  ],
  [
    'dodge',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'attackRollModifier',
          subject: 'against-actor',
          mode: 'disadvantage',
          condition: 'you-can-see-the-attacker',
          duration: 'until-start-of-your-next-turn',
        },
        {
          kind: 'savingThrowModifier',
          subject: 'actor',
          mode: 'advantage',
          roll: 'saving-throw',
          abilities: ['dexterity'],
          duration: 'until-start-of-your-next-turn',
        },
        {
          kind: 'benefitEndsWhen',
          conditions: ['you-are-incapacitated', 'your-speed-is-0'],
        },
      ],
    },
  ],
  [
    'help',
    {
      actionEconomy: { cost: 'action' },
      // The source offers the attack aid as an "Alternatively": one Help
      // action grants one of these, never both (eshyra-o9bd.19.3.4).
      effects: [
        {
          kind: 'abilityCheckModifier',
          subject: 'helped-creature',
          mode: 'advantage',
          timing: 'next-ability-check-before-start-of-your-next-turn',
          constraint: 'check-must-perform-the-task-you-helped-with',
          choice: { groupId: 'help:use', optionId: 'aid-task' },
        },
        {
          kind: 'attackRollModifier',
          subject: 'helped-friendly-creature',
          mode: 'advantage',
          timing: 'before-your-next-turn',
          appliesTo: 'first-attack-roll-against-target',
          targetConstraint: 'target-creature-within-5-feet-of-you',
          choice: { groupId: 'help:use', optionId: 'aid-attack' },
        },
      ],
    },
  ],
  [
    'hide',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'makeAbilityCheck',
          ability: 'dexterity',
          skill: 'stealth',
          purpose: 'hide',
          ruleRef: 'rule:hiding',
        },
        {
          kind: 'gainRuleBenefitsOnSuccess',
          ruleRef: 'rule:unseen-attackers-and-targets',
        },
      ],
    },
  ],
  [
    'ready',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'readyAction',
          trigger: 'perceivable-circumstance',
          responseOptions: ['action', 'move-up-to-speed'],
          releaseCost: 'reaction',
          timing: 'after-trigger-finishes-before-start-of-your-next-turn',
          mayIgnoreTrigger: true,
          // eshyra-t8gw.1: rule:ready retired (duplicate of the Actions in
          // Combat "Ready" heading action:ready already owns); this effect's
          // own record IS action:ready, so the ref now names itself as the
          // rule authority for the readied-trigger clause.
          ruleRef: 'action:ready',
        },
        {
          kind: 'readySpell',
          spellCastingTime: '1 action',
          heldByConcentration: true,
          releaseCost: 'reaction',
          failure: 'spell-dissipates-if-concentration-breaks',
          ruleRef: 'rule:concentration',
        },
      ],
    },
  ],
  [
    'search',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'makeAbilityCheck',
          // Paired, not two independent lists: the source names Wisdom
          // (Perception) or Intelligence (Investigation), never a cross
          // product such as Wisdom (Investigation) (eshyra-o9bd.19.3.4).
          checkOptions: [
            { ability: 'wisdom', skill: 'perception' },
            { ability: 'intelligence', skill: 'investigation' },
          ],
          purpose: 'find-something',
          chosenBy: 'gm',
          ruleRef: 'rule:ability-checks',
        },
      ],
    },
  ],
  [
    'use an object',
    {
      actionEconomy: { cost: 'action' },
      effects: [
        {
          kind: 'objectInteraction',
          useWhen: 'object-requires-your-action',
          alsoUseWhen: 'interact-with-more-than-one-object-on-your-turn',
          ordinaryInteractionRuleRef: 'rule:other-activity-on-your-turn',
        },
      ],
    },
  ],
]);

/**
 * Attack lead-in and Hit clause (eshyra-o9bd.19.4.2). The optional
 * parenthetical is a mode-specific bonus printed in the lead-in: "+2 to hit
 * (+4 to hit with shillelagh)". The sign may be the Unicode minus.
 */
const ATTACK_CLAUSE_RE =
  /\b(Melee|Ranged|Melee or Ranged) (Weapon|Spell) Attack:\s*([+\u2212-]\d+) to hit(?: \(\s*([+\u2212-]\d+) to hit\s+([^)]+?)\s*\))?,\s*(.*?(?:targets?|creatures?).*?)\.\s*Hit:\s*([^.]*)\./i;

/** "range 150 ft.", "range 80 ft./320 ft.", "ranged 150/600 ft.", "range 20/60 ft." */
const ATTACK_RANGE_RE =
  /\b(?:range|ranged)\s+(\d+)(?:\s*ft\.?)?(?:\s*\/\s*(\d+)\s*ft\.?)?/i;

/** A damage term that continues the Hit clause after "or" (e.g. "in melee or"). */
const ALTERNATIVE_LEAD_RE = /(?:^|,)\s*(?:[a-z]+\s+){0,3}or\s*$/i;
const RIDER_LEAD_RE = /(?:^|,)\s*plus\s*$/i;

/**
 * Project the Hit clause's damage. A printed "X, or Y if <condition>" makes Y
 * a MUTUALLY EXCLUSIVE mode of X, not a cumulative term; a comma-only list
 * ("3 (1d6) ..., 4 (1d8) ... if wielded with two hands, or 6 (...) ...") is
 * the same shape. A "plus N (XdY) type damage" rider after the modes applies
 * to every mode (Azer's fire, Erinyes' poison). Each mode's condition is the
 * printed text verbatim; no condition is interpreted.
 */
function projectHitDamage(hit: string):
  | {
      readonly hitDamage: readonly Mechanics[];
      readonly alternatives?: readonly Mechanics[];
      /** How many printed damage terms (dice and flat) were projected. */
      readonly termCount: number;
    }
  | undefined {
  const terms: { start: number; end: number; damage: Mechanics }[] = [];
  for (const match of hit.matchAll(DAMAGE_TERM_RE)) {
    const type = match[3].toLowerCase();
    if (!SRD_5_1_DAMAGE_TYPES.has(type)) continue;
    terms.push({
      start: match.index,
      end: match.index + match[0].length,
      damage: compact({
        average: match[1] === undefined ? undefined : Number(match[1]),
        dice: normalizeDice(match[2]),
        type,
      }),
    });
  }
  // Choice-of-type terms ("3 (1d6) lightning or thunder damage (djinni's
  // choice)"): one roll, the type chosen by the attacker among printed options.
  for (const match of hit.matchAll(CHOICE_TYPE_DAMAGE_TERM_RE)) {
    const first = match[3].toLowerCase();
    const second = match[4].toLowerCase();
    if (
      first === second ||
      !SRD_5_1_DAMAGE_TYPES.has(first) ||
      !SRD_5_1_DAMAGE_TYPES.has(second)
    ) {
      continue;
    }
    const condition = match[5].trim();
    terms.push({
      start: match.index,
      end: match.index + match[0].length,
      damage: compact({
        average: match[1] === undefined ? undefined : Number(match[1]),
        dice: normalizeDice(match[2]),
        typeOptions: [
          { type: first, condition },
          { type: second, condition },
        ],
      }),
    });
  }
  // Flat terms ("1 piercing damage plus 7 (3d4) poison damage"): a flat match
  // inside a dice term's span is that term's own tail, not a second component.
  for (const match of hit.matchAll(FLAT_DAMAGE_TERM_RE)) {
    const type = match[2].toLowerCase();
    if (!SRD_5_1_DAMAGE_TYPES.has(type)) continue;
    const start = match.index;
    const end = start + match[0].length;
    if (terms.some((term) => start < term.end && end > term.start)) continue;
    terms.push({
      start,
      end,
      damage: { amount: Number(match[1]), type },
    });
  }
  terms.sort((a, b) => a.start - b.start);
  if (terms.length === 0) return undefined;
  // kinds[k]: 'alternative' starts a new mode; 'rider' is shared by all modes.
  const kinds: ('first' | 'alternative' | 'rider')[] = ['first'];
  const conditions: string[] = [''];
  for (let k = 1; k < terms.length; k++) {
    const lead = hit.slice(terms[k - 1].end, terms[k].start);
    const orLead = ALTERNATIVE_LEAD_RE.exec(lead);
    const plusLead = RIDER_LEAD_RE.exec(lead);
    if (orLead !== null) {
      kinds.push('alternative');
      conditions[k - 1] = lead.slice(0, orLead.index).trim();
    } else if (/^\s*,\s*$/.test(lead)) {
      kinds.push('alternative');
      conditions[k - 1] = '';
    } else if (plusLead !== null) {
      kinds.push('rider');
      conditions[k - 1] = lead.slice(0, plusLead.index).trim();
    } else {
      if (kinds[k - 1] === 'alternative') {
        throw new Error(
          `attack Hit clause has an unrecognized connector after an alternative: ${JSON.stringify(hit)}`,
        );
      }
      kinds.push('rider');
    }
  }
  if (kinds.every((kind) => kind !== 'alternative')) {
    return {
      hitDamage: terms.map((term) => term.damage),
      termCount: terms.length,
    };
  }
  const last = terms.length - 1;
  if (kinds[last] === 'alternative') {
    conditions[last] = hit.slice(terms[last].end).trim();
  }
  const modeOf = (own: number): Mechanics[] =>
    terms
      .map((term, index) => ({ term, index }))
      .filter(({ index }) => index === own || kinds[index] === 'rider')
      .map(({ term }) => term.damage);
  const defaultIndex = 0;
  return {
    termCount: terms.length,
    hitDamage: modeOf(defaultIndex),
    alternatives: terms.flatMap((_, index) =>
      kinds[index] === 'alternative'
        ? [
            compact({
              condition: conditions[index],
              hitDamage: modeOf(index),
            }),
          ]
        : [],
    ),
  };
}

/**
 * A saving throw clause INSIDE the Hit sentence: "and the target must succeed
 * on a DC 11 Constitution saving throw or take 10 (3d6) poison damage", "the
 * target must make a DC 15 Constitution saving throw, taking 45 (10d8) poison
 * damage on a failed save, or half as much damage on a successful one" (the
 * Imp prints the typo "must make on a DC 11").
 */
const HIT_SAVE_CLAUSE_RE =
  /\bmust (?:succeed on|make)(?: on)? a DC \d+ [A-Z][a-z]+ saving throw\b/;

/**
 * Split a Hit sentence at its save clause (eshyra-o9bd.16.7.1, L1-F5). Damage
 * printed after the save clause is governed by the save (dealt only on a failed
 * save, halved or negated on a success), never unconditional hit damage: the
 * `direct` text is what the hit itself deals, `saveOwned` the damage terms the
 * save owns. A sentence with no save clause, or whose save clause prints no
 * damage (condition-only saves: Bone Devil, Erinyes, Balor), is unchanged.
 */
function splitHitSaveDamage(hit: string): {
  readonly direct: string;
  readonly saveOwned: readonly Mechanics[];
} {
  const save = HIT_SAVE_CLAUSE_RE.exec(hit);
  if (save === null) return { direct: hit, saveOwned: [] };
  const saveOwned = parseDamage(hit.slice(save.index));
  if (saveOwned.length === 0) return { direct: hit, saveOwned: [] };
  return { direct: hit.slice(0, save.index), saveOwned };
}

/** The save-owned damage printed in an attack's Hit sentence, if any. */
function hitSaveOwnedDamage(text: string): readonly Mechanics[] {
  const match = ATTACK_CLAUSE_RE.exec(text);
  return match === null ? [] : splitHitSaveDamage(match[7]).saveOwned;
}

function parseAttack(text: string): Mechanics | undefined {
  const match = ATTACK_CLAUSE_RE.exec(text);
  if (match === null) return undefined;
  const [
    ,
    kind,
    weaponOrSpell,
    bonus,
    modeBonus,
    modeCondition,
    middle,
    fullHit,
  ] = match;
  // Damage owned by an in-sentence save is projected on the save, not here.
  const hit = splitHitSaveDamage(fullHit).direct;
  const reach = /\breach\s+(\d+)\s*ft\./i.exec(middle);
  const range = ATTACK_RANGE_RE.exec(middle);
  // The target phrase runs from its quantifier to the end of the lead-in
  // (eshyra-o9bd.19.4.2.4): "one target in the swarm's space", "one creature
  // not grappled by the crocodile", and the vampire's "one willing creature, or
  // a creature that is grappled ...". A number followed by "ft"/"feet" is a
  // range, never the quantifier.
  const target =
    /\b((?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?!(?:ft|feet)\b)[\s\S]*)$/i.exec(
      middle,
    );
  const projected = projectHitDamage(hit);
  // In-band disclosure (eshyra-o9bd.19.6.7.11): a Hit clause that prints more
  // damage than the grammar projected must say so, never silently omit it.
  const printedDamage = (hit.match(/\bdamage\b/gi) ?? []).length;
  const hitDamageNotProjected =
    printedDamage > (projected?.termCount ?? 0) ? hit.trim() : undefined;
  const alternatives = projected?.alternatives?.map((alternative) => ({
    ...alternative,
  }));
  if (modeBonus !== undefined) {
    // The printed mode bonus must land on the alternative it names; a bonus
    // with no matching mode is a grammar we do not model, so fail loudly.
    const wanted = modeCondition.toLowerCase().replace(/\s+/g, ' ');
    const owner = (alternatives ?? []).find(
      (alternative) =>
        String(alternative.condition).toLowerCase().replace(/\s+/g, ' ') ===
        wanted,
    );
    if (owner === undefined) {
      throw new Error(
        `attack lead-in mode bonus "${modeCondition}" matches no Hit alternative: ${JSON.stringify(text)}`,
      );
    }
    owner.attackBonus = signedNumber(modeBonus);
  }
  const attack = compact({
    attackType: `${kind.toLowerCase().replaceAll(' ', '-')}-${weaponOrSpell.toLowerCase()}`,
    attackBonus: signedNumber(bonus),
    reachFeet: reach === null ? undefined : Number(reach[1]),
    rangeFeet:
      range === null
        ? undefined
        : range[2] === undefined
          ? { normal: Number(range[1]) }
          : { normal: Number(range[1]), long: Number(range[2]) },
    target: target?.[1].trim().toLowerCase(),
    hitDamage: projected?.hitDamage ?? [],
    hitDamageNotProjected,
    alternatives:
      alternatives === undefined || alternatives.length === 0
        ? undefined
        : alternatives,
  });
  return attack;
}

/**
 * A Hit clause that prints a flat component beside a dice component ("1
 * piercing damage plus 7 (3d4) poison damage") or a choice-of-type component
 * (`typeOptions`). `parseDamage` matches neither, so the entry's top-level
 * damage must come from the attack's own hitDamage.
 */
function hitDamageMixesFlat(attack: Mechanics): boolean {
  const hitDamage =
    (attack.hitDamage as readonly Mechanics[] | undefined) ?? [];
  return (
    hitDamage.some((entry) => entry.typeOptions !== undefined) ||
    (hitDamage.some((entry) => entry.dice === undefined) &&
      hitDamage.some((entry) => entry.dice !== undefined))
  );
}

/**
 * Top-level damage projection for an entry carrying an attack (eshyra-o9bd.
 * 19.4.2). With mutually exclusive modes, top-level `damage` is the DEFAULT
 * mode plus the entry's damage outside the attack clause, so nothing reads the
 * alternatives as cumulative. Entries without alternatives are unchanged.
 */
function projectEntryDamage(
  text: string,
  attack: Mechanics | undefined,
): readonly Mechanics[] {
  if (attack === undefined) return parseDamage(text);
  if (attack.alternatives === undefined) {
    // Damage the Hit sentence leaves to a save is not unconditional entry
    // damage either (eshyra-o9bd.16.7.1): keep the direct hit terms plus any
    // damage printed outside the attack clause.
    return hitSaveOwnedDamage(text).length === 0 && !hitDamageMixesFlat(attack)
      ? parseDamage(text)
      : [
          ...((attack.hitDamage as readonly Mechanics[] | undefined) ?? []),
          ...parseDamage(outsideAttackClause(text)),
        ];
  }
  // Top-level damage is the default hit mode only (eshyra-o9bd.19.4.2 C3).
  // Damage printed outside the Hit sentence belongs to its own clause and is
  // carried by projectSaveDamage, never merged into the default mode.
  return [...(attack.hitDamage as readonly Mechanics[])];
}

/** Text outside the attack's lead-in + Hit sentence. */
function outsideAttackClause(text: string): string {
  const clause = ATTACK_CLAUSE_RE.exec(text);
  return clause === null
    ? text
    : text.slice(0, clause.index) + text.slice(clause.index + clause[0].length);
}

/**
 * Damage printed outside the attack clause on an alternative-bearing entry is
 * save-governed (eshyra-o9bd.19.4.2.4): e.g. Swarm of Poisonous Snakes' "The
 * target must make a DC 10 Constitution saving throw, taking 14 (4d6) poison
 * damage on a failed save". It attaches to the entry's save as
 * `damageOnFailure`. Fail closed: outside damage with no save to own it throws.
 */
function projectSaveDamage(
  save: Mechanics | undefined,
  text: string,
  attack: Mechanics | undefined,
): Mechanics | undefined {
  const hitOwned = hitSaveOwnedDamage(text);
  if (attack === undefined || attack.alternatives === undefined) {
    if (hitOwned.length === 0) return save;
    if (save === undefined) {
      throw new Error(
        `Hit sentence prints save-owned damage but the entry projects no save: ${JSON.stringify(text)}`,
      );
    }
    return { ...save, damageOnFailure: [...hitOwned] };
  }
  const outsideDamage: Mechanics[] = [...hitOwned];
  for (const sentence of outsideAttackClause(text).split(/(?<=[.!?])\s+/)) {
    const damage = parseDamage(sentence);
    if (damage.length === 0) continue;
    if (save === undefined || !/\bsaving throw\b/i.test(sentence)) {
      throw new Error(
        `alternative-bearing attack has save-free damage outside the Hit clause: ${JSON.stringify(sentence)}`,
      );
    }
    outsideDamage.push(...damage);
  }
  if (save === undefined || outsideDamage.length === 0) return save;
  return { ...save, damageOnFailure: outsideDamage };
}

function parseRecharge(name: string): Mechanics | undefined {
  // The SRD prints recharge ranges with an en dash ("Recharge 5–6"), not an
  // ASCII hyphen; match both plus em dash so PDF-extracted text round-trips.
  const match = /\bRecharge\s+(\d)(?:[-–—](\d))?\b/i.exec(name);
  if (match === null) return undefined;
  return compact({
    roll: 'd6',
    minimum: Number(match[1]),
    maximum: match[2] === undefined ? Number(match[1]) : Number(match[2]),
  });
}

// ---------------------------------------------------------------------------
// Spell effect projections (eshyra-o9bd.18.7.4). Anchored grammars over the
// SRD's closed phrasings; unmatched prose contributes nothing (fail-closed).
// ---------------------------------------------------------------------------

/** Structured duration from the closed SRD duration vocabulary. */
function parseSpellDuration(duration: string): Mechanics | undefined {
  const trimmed = duration.trim().replace(/\.$/, '');
  if (/^Instantaneous$/i.test(trimmed)) return { kind: 'instantaneous' };
  if (/^Special$/i.test(trimmed)) return { kind: 'special' };
  const dispelled = /^Until dispelled( or triggered)?$/i.exec(trimmed);
  if (dispelled !== null) {
    return compact({
      kind: 'until-dispelled',
      orTriggered: dispelled[1] === undefined ? undefined : true,
    });
  }
  const timed =
    /^(Concentration,? )?[Uu]p to (\d+|one) (round|minute|hour|day)s?$/.exec(
      trimmed,
    ) ?? /^()(\d+) (round|minute|hour|day)s?$/.exec(trimmed);
  if (timed !== null) {
    return compact({
      kind: 'timed',
      amount: timed[2] === 'one' ? 1 : Number(timed[2]),
      unit: timed[3],
      upTo: /up to/i.test(trimmed) ? true : undefined,
      concentration: timed[1] ? true : undefined,
    });
  }
  return undefined;
}

/** Structured area from the Range parenthetical ("Self (15-foot cone)"). */
function parseSpellArea(range: string): Mechanics | undefined {
  const match =
    /^Self \((\d+)-(foot|mile)(?:-radius)?\s?(cone|line|cube|sphere|hemisphere|radius)?\)$/.exec(
      range.trim(),
    );
  if (match === null) return undefined;
  return compact({
    shape: match[3] ?? 'radius',
    size: Number(match[1]),
    unit: match[2],
    origin: 'self',
  });
}

/**
 * Area of effect printed in a spell's description (eshyra-o9bd.19.4.1.1,
 * repaired by eshyra-o9bd.19.4.1.3).
 *
 * The DEFINING area clause is a description sentence that prints exactly one
 * N-foot area shape AND the anchor the area is measured from: a point within
 * range ("centered on a point you choose within range", or a back-reference
 * "centered on that point" to such a point) or the caster ("around you",
 * "centered on you"). Sentences that print a dimension without an anchor
 * (secondary light radii, burning 5-foot cubes, object or image bounds, sense
 * radii) are subordinate and never veto an identified defining area. Genuinely
 * competing defining clauses (different shapes, several origins, "each point",
 * a shape sentence with two shapes) fail closed, as does a description with no
 * defining clause. Every projected value is read from the defining sentence.
 */
const SPELL_SHAPE_RE = new RegExp(
  [
    '(?<cyl>(\\d+)-foot[- ]radius,? (\\d+)-foot[- ](?:high|tall) cylinder)',
    '(?<tallcyl>(\\d+)-foot[- ](?:high|tall) cylinder with an? (\\d+)-foot radius)',
    '(?<round>(\\d+)-foot[- ]radius (?<rshape>sphere|hemisphere))',
    '(?<circle>(\\d+)-foot[- ]radius circle)',
    '(?<flat>(\\d+)-foot (?<fshape>cube|cone))',
    '(?<widelong>(\\d+)-foot-wide, (\\d+)-foot-long line)',
    '(?<longline>line (?:of [a-z ]+ )?(\\d+) feet long and (\\d+) feet wide)',
    '(?<bare>(\\d+)-foot[- ]radius\\b)',
    '(?<radiusof>radius of (\\d+) feet)',
    '(?<mile>(?:half|\\d+)-mile radius)',
  ].join('|'),
  'gi',
);
const SPELL_POINT_ANCHOR_RE = /\bpoint\b[^.]{0,80}?\bwithin range\b/i;

interface SpellShape {
  readonly shape: string;
  readonly size: number;
  readonly height?: number;
  readonly width?: number;
}

/** Every area-shape phrase a sentence prints, in order. */
function spellShapesIn(sentence: string): readonly SpellShape[] {
  const shapes: SpellShape[] = [];
  for (const match of sentence.matchAll(SPELL_SHAPE_RE)) {
    const g = match.groups ?? {};
    const n = match.slice(1).filter((x) => x !== undefined && /^\d+$/.test(x));
    const num = (i: number) => Number(n[i]);
    if (g.cyl !== undefined)
      shapes.push({ shape: 'cylinder', size: num(0), height: num(1) });
    else if (g.tallcyl !== undefined)
      shapes.push({ shape: 'cylinder', size: num(1), height: num(0) });
    else if (g.round !== undefined)
      shapes.push({
        shape: (g.rshape ?? '').toLowerCase(),
        size: num(0),
      });
    else if (g.circle !== undefined || g.bare !== undefined)
      shapes.push({ shape: 'radius', size: num(0) });
    else if (g.mile !== undefined)
      // A mile-scale radius is a competing alternative the foot-unit area
      // cannot represent (Plant Growth's second use); kept so it vetoes.
      shapes.push({ shape: 'mile-radius', size: 0 });
    else if (g.radiusof !== undefined)
      shapes.push({ shape: 'radius', size: num(0) });
    else if (g.flat !== undefined)
      shapes.push({ shape: (g.fshape ?? '').toLowerCase(), size: num(0) });
    else if (g.widelong !== undefined)
      shapes.push({ shape: 'line', size: num(1), width: num(0) });
    else if (g.longline !== undefined)
      shapes.push({ shape: 'line', size: num(0), width: num(1) });
  }
  return shapes;
}

/** The origin a sentence prints for its area, or undefined when none. */
function spellAnchorOf(
  sentence: string,
  pointPrinted: boolean,
): string | 'ambiguous' | undefined {
  if (/\beach point\b/i.test(sentence)) return 'ambiguous';
  if (
    SPELL_POINT_ANCHOR_RE.test(sentence) ||
    (pointPrinted && /\b(?:that|the) point\b/i.test(sentence))
  )
    return 'point-within-range';
  if (/\b(?:around|centered on) you\b/i.test(sentence)) return 'self';
  return undefined;
}

function parseSpellDescriptionArea(
  rawDescription: string,
): Mechanics | undefined {
  // Raw extraction text can carry the PDF hyphen-space cluster ("20- foot-
  // radius") that the emitted record text later joins, so match the same
  // normalized text the record prints.
  const description = normalizePdfHyphenCluster(rawDescription);
  const pointPrinted = SPELL_POINT_ANCHOR_RE.test(description);
  const defining: { shape: SpellShape; origin: string }[] = [];
  for (const sentence of description.split(/(?<=\.)\s+/)) {
    const shapes = spellShapesIn(sentence);
    if (shapes.length === 0) continue;
    const origin = spellAnchorOf(sentence, pointPrinted);
    if (origin === undefined) continue; // subordinate dimension: no anchor
    if (origin === 'ambiguous' || shapes.length !== 1) return undefined;
    defining.push({ shape: shapes[0], origin });
  }
  if (defining.length === 0) return undefined;
  const first = JSON.stringify(defining[0]);
  if (defining.some((item) => JSON.stringify(item) !== first)) return undefined;
  const { shape, origin } = defining[0];
  return compact({
    shape: shape.shape,
    size: shape.size,
    height: shape.height,
    width: shape.width,
    unit: 'foot',
    origin,
  });
}

/**
 * A Self-range line prints only its length in the Range parenthetical; the
 * description prints the width ("a line 100 feet long and 5 feet wide").
 * Adds that width when the printed length agrees with the range length.
 */
function withPrintedLineWidth(
  area: Mechanics | undefined,
  rawDescription: string,
): Mechanics | undefined {
  if (area === undefined || area.shape !== 'line') return area;
  const widths = new Set<number>();
  for (const shape of spellShapesIn(
    normalizePdfHyphenCluster(rawDescription),
  )) {
    if (shape.shape === 'line' && shape.size === area.size && shape.width)
      widths.add(shape.width);
  }
  if (widths.size !== 1) return area;
  return { ...area, width: [...widths][0] };
}

/**
 * Magic Missile's printed base count (eshyra-o9bd.19.4.1.1). Only the printed
 * creation/call sentence with an explicit count word projects; a singular
 * "a beam" or a level-scaled count is left to the source text.
 */
const SPELL_PROJECTILE_COUNT_RE =
  /\b(?:create|creates|call|calls) (two|three|four|five|six|seven|eight|nine|ten) (?:glowing )?(darts?|rays?|bolts?)\b/gi;
const SPELL_COUNT_WORDS: ReadonlyMap<string, number> = new Map([
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
]);

function parseSpellProjectiles(description: string): Mechanics | undefined {
  const matches = [
    ...normalizePdfHyphenCluster(description).matchAll(
      SPELL_PROJECTILE_COUNT_RE,
    ),
  ];
  if (matches.length !== 1) return undefined;
  const [, count, noun] = matches[0];
  return {
    count: SPELL_COUNT_WORDS.get(count.toLowerCase()),
    noun: noun.toLowerCase().replace(/s$/, ''),
  };
}

/**
 * Advantage/disadvantage verbs and the subject vocabulary. The subject is
 * resolved as the NEAREST candidate before the verb within the sentence — a
 * lazy any-gap match would bind "If you … are fighting it, it has advantage"
 * to `you` instead of `it` (Dominate Monster) — so the modifier is never
 * emitted with the wrong holder.
 */
const SPELL_MODIFIER_VERB_RE =
  /\b(?:ha(?:s|ve)|gains?) (advantage|disadvantage)(?: on ([^.;]+))?/gi;

const SPELL_MODIFIER_SUBJECT_RE =
  /\b(you|the target|the creature|each target|any creature|it)\b(?![^.;]*\b(?:you|the target|the creature|each target|any creature|it)\b)/i;

/**
 * A subject candidate is NOT the grammatical subject of the modifier verb when
 * it is (a) the object of a preposition ("made against this target", "to it"),
 * (b) inside an embedded clause ("when you cast this spell", "if it ..."), or
 * (c) followed, before the verb, by a different noun phrase that takes the
 * verb ("..., other creatures have", "and the next attack roll ... has").
 * The modifier is then omitted instead of bound to the nearest pronoun
 * (eshyra-o9bd.16.7.1, L1-F3); a compound predicate ("takes 1d4 psychic damage
 * and has disadvantage") keeps its subject.
 */
const SPELL_MODIFIER_OBJECT_LEAD_RE =
  /\b(?:against|to|of|at|with|from|on|for|by|when|if|after|before|while|until|unless|once|as)\s+$/i;
const SPELL_MODIFIER_NEW_SUBJECT_RE =
  /(?:^|[,;]|\band)\s*(?:the|a|an|other|each|any|another|creatures?)\s/i;

/**
 * Other creatures' advantage/disadvantage on attack rolls against the spell's
 * affected creature, printed with an explicit non-caster subject: Irresistible
 * Dance, "other creatures have advantage on attack rolls against it". The
 * holder is the ATTACKER, so the subject is `attackers-against-target`.
 */
const SPELL_OTHER_CREATURES_ATTACKERS_RE =
  /\bother creatures have (advantage|disadvantage) on attack rolls against (?:the target|it)\b/i;

/**
 * An attack roll made against the target, as the modifier's own subject:
 * Guiding Bolt, "the next attack roll made against this target before the end
 * of your next turn has advantage". The printed limit stays verbatim in scope.
 */
const SPELL_NEXT_ATTACK_AGAINST_TARGET_RE =
  /\b(the next attack roll made against (?:this|the) target\b[^.;,]*?) (?:has|have) (advantage|disadvantage)\b/i;

const SPELL_MODIFIER_SUBJECTS: ReadonlyMap<string, string> = new Map([
  ['you', 'caster'],
  ['the target', 'target'],
  ['the creature', 'target'],
  ['it', 'target'],
  ['each target', 'target'],
  ['any creature', 'other-creatures'],
]);

function parseSpellEffects(text: string): readonly Mechanics[] {
  const effects: Mechanics[] = [];
  if (
    /\bYou gain the ability to comprehend and verbally communicate with beasts for the duration\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'communication', with: ['beasts'] });
  }
  if (
    /\bYou forge a telepathic link among up to eight willing creatures of your choice within range\b/.test(
      text,
    ) &&
    /\bCreatures with Intelligence scores of 2 or less aren['\u2019]t affected by this spell\b/.test(
      text,
    ) &&
    /\bThe communication is possible over any distance, though it can['\u2019]t extend to other planes of existence\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'telepathy',
      maxCreatures: 8,
      willingOnly: true,
      minIntelligence: 3,
      samePlaneOnly: true,
    });
  }
  // Healing: dice ("regains a number of hit points equal to 1d8 + your
  // spellcasting ability modifier"), dice-with-average, or flat ("regains
  // 70 hit points").
  const diceHeal =
    /\bregains? (?:a number of )?hit points equal to (\d+d\d+(?:\s*\+\s*\d+)?)( \+ your spellcasting ability modifier)?/.exec(
      text,
    );
  if (diceHeal !== null) {
    effects.push(
      compact({
        kind: 'healing',
        dice: diceHeal[1].replace(/\s+/g, ' '),
        addSpellcastingAbilityModifier:
          diceHeal[2] === undefined ? undefined : true,
      }),
    );
  } else {
    const directDice = /\bregains? (\d+d\d+(?:\s*\+\s*\d+)?) hit points\b/.exec(
      text,
    );
    const flatHeal = /\b(?:regains?|restores?) (\d+) hit points?\b/.exec(text);
    if (directDice !== null) {
      effects.push({
        kind: 'healing',
        dice: directDice[1].replace(/\s+/g, ' '),
      });
    } else if (flatHeal !== null) {
      effects.push({ kind: 'healing', amount: Number(flatHeal[1]) });
    }
  }
  const revive =
    /\b(?:returns? to life|is restored to life) with (all its hit points|\d+ hit points?)\b/.exec(
      text,
    );
  if (revive !== null) {
    effects.push({
      kind: 'revive',
      hitPoints: revive[1].startsWith('all')
        ? 'all'
        : Number(/\d+/.exec(revive[1])?.[0]),
    });
  }
  const extraOnHit =
    /\bdeal an extra (\d+d\d+) damage to (?:the target|it) whenever you hit it with (?:a|an) ([a-z]+) attack\b/.exec(
      text,
    );
  if (extraOnHit !== null) {
    effects.push({
      kind: 'extraDamageOnHit',
      dice: extraOnHit[1],
      attackType: extraOnHit[2],
    });
  }
  const attackDamageBonus =
    /(?<![\w+\u2212-])([+\u2212-]\d+) bonus to attack rolls and damage rolls\b/.exec(
      text,
    );
  if (attackDamageBonus !== null) {
    effects.push({
      kind: 'attackAndDamageBonus',
      amount: signedNumber(attackDamageBonus[1]),
    });
  }
  const checkBonus =
    /(?<![\w+\u2212-])([+\u2212-]\d+) bonus to (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) checks\b/.exec(
      text,
    );
  if (checkBonus !== null) {
    effects.push({
      kind: 'checkBonus',
      amount: signedNumber(checkBonus[1]),
      ability: checkBonus[2].toLowerCase(),
      skill: checkBonus[3].toLowerCase().replaceAll(' ', '-'),
    });
  }
  const deathThreshold = /\bhas (\d+) hit points or fewer, it dies\b/.exec(
    text,
  );
  if (deathThreshold !== null) {
    effects.push({
      kind: 'death',
      hitPointThreshold: Number(deathThreshold[1]),
    });
  }
  const tempHp =
    /\bgains? (\d+d\d+(?:\s*\+\s*\d+)?|\d+) temporary hit points\b/.exec(text);
  if (tempHp !== null) {
    const value = tempHp[1].replace(/\s+/g, ' ');
    effects.push(
      compact({
        kind: 'temporaryHitPoints',
        dice: value.includes('d') ? value : undefined,
        amount: value.includes('d') ? undefined : Number(value),
      }),
    );
  } else if (
    /\bgains? temporary hit points equal to your spellcasting ability modifier\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'temporaryHitPoints',
      amount: 'spellcasting-ability-modifier',
    });
  }
  const maxHp =
    /\bhit point maximum and current hit points increase by (\d+)\b/.exec(text);
  if (maxHp !== null) {
    effects.push({
      kind: 'hitPointMaximumIncrease',
      amount: Number(maxHp[1]),
      alsoCurrentHitPoints: true,
    });
  }
  const light =
    /\bsheds (bright|dim) light in a (\d+)-\s?foot(?:-radius)? (?:radius|sphere)(?: and dim light for an additional (\d+) feet)?/.exec(
      text,
    );
  if (light !== null) {
    effects.push(
      compact({
        kind: 'light',
        level: light[1],
        radiusFeet: Number(light[2]),
        dimAdditionalFeet:
          light[3] === undefined ? undefined : Number(light[3]),
      }),
    );
  }
  const obscured = /\b(heavily|lightly) obscured\b/.exec(text);
  if (obscured !== null) {
    effects.push({ kind: 'obscurement', level: obscured[1] });
  }
  const darkvision =
    /\b(?:has|have|gains?|grants? (?:it|the target)?) ?darkvision out to a range of (\d+) feet\b/.exec(
      text,
    );
  if (darkvision !== null) {
    effects.push({
      kind: 'sense',
      sense: 'darkvision',
      rangeFeet: Number(darkvision[1]),
    });
  }
  if (/\bspeed is doubled\b/.test(text)) {
    effects.push({ kind: 'speedMultiplier', multiplier: 2 });
  }
  if (/\bspeed is halved\b/.test(text)) {
    effects.push({ kind: 'speedMultiplier', multiplier: 0.5 });
  }
  const speedBonus = /\bspeed increases by (\d+) feet\b/.exec(text);
  if (speedBonus !== null) {
    effects.push({ kind: 'speedBonus', amountFeet: Number(speedBonus[1]) });
  }
  // Bless/Bane/Guidance/Resistance-style roll riders.
  const rollDice =
    /\broll a (d\d+) and (add|subtract) the number rolled (?:to|from) (?:the |one )?(attack roll or saving throw|attack rolls?|saving throws?|ability checks?)\b/.exec(
      text,
    );
  if (rollDice !== null) {
    const applies =
      rollDice[3] === 'attack roll or saving throw'
        ? ['attack-rolls', 'saving-throws']
        : [rollDice[3].replace(/s?$/, 's').replaceAll(' ', '-')];
    effects.push({
      kind: rollDice[2] === 'add' ? 'rollBonusDice' : 'rollPenaltyDice',
      dice: rollDice[1],
      applies,
    });
  }
  if (
    /\bmake an ability check using your spellcasting ability\. The DC equals 10 \+ the spell[\u2019']s level\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'makeAbilityCheck',
      ability: 'spellcasting-ability',
      dcFormula: '10 + spell level',
    });
  }
  // Recurring saves, in all four SRD phrasings: "repeat the saving throw at
  // the end of each of its turns", "can make another Wisdom saving throw at
  // the end of each of its turns / its turn", and the inverted "At the end
  // of each of its turns(, and each time it takes damage), the target can
  // make another Wisdom saving throw."
  const repeatSave =
    /\brepeat (?:the|its) saving throw at the end of each of (?:its|their) turns\b/.test(
      text,
    ) ||
    /\bmakes? another (?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw at the end of (?:each of its turns|its turn)\b/.test(
      text,
    ) ||
    /\bAt the end of (?:each of its turns|its turn)(?:, and each time it takes damage)?, (?:it|the target|the creature) can make another (?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw\b/.test(
      text,
    );
  if (repeatSave) {
    effects.push(
      compact({
        kind: 'repeatSave',
        timing: 'end-of-each-of-its-turns',
        alsoWhenTakingDamage: /, and each time it takes damage,/.test(text)
          ? true
          : undefined,
        endsOnSuccess:
          /On a success, the spell ends|ending the effect on itself on a success|On a successful save, the (?:spell|effect) ends/.test(
            text,
          )
            ? true
            : undefined,
      }),
    );
  }
  const push = /\bpushed (?:up to )?(\d+) feet (away from|toward)\b/.exec(text);
  if (push !== null) {
    effects.push({
      kind: 'forcedMovement',
      distanceFeet: Number(push[1]),
      direction: push[2] === 'away from' ? 'away' : 'toward',
    });
  }
  // No \b before the sign: "+" is a non-word char, so a word boundary never
  // fires between the preceding space and the "+" (Shield's "a +5 bonus").
  const acBonus = /(?<![\w+\u2212-])([+\u2212-]\d+) bonus to AC\b/.exec(text);
  if (acBonus !== null) {
    effects.push({ kind: 'acBonus', amount: signedNumber(acBonus[1]) });
  }
  const acFormula = /\bbase AC becomes (\d+) \+ its Dexterity modifier\b/.exec(
    text,
  );
  if (acFormula !== null) {
    // Same payload contract as the feature-side acFormula (abilities is
    // always a list): one effect kind, one shape.
    effects.push({
      kind: 'acFormula',
      base: Number(acFormula[1]),
      abilities: ['dexterity'],
    });
  }
  const acMinimum = /\bAC can[\u2019']t be less than (\d+)\b/.exec(text);
  if (acMinimum !== null) {
    effects.push({ kind: 'acMinimum', value: Number(acMinimum[1]) });
  }
  const resistance =
    /\b(?:you have|has|gains?|grants? it) resistance to ([a-z]+(?:(?:,| and|, and) [a-z]+)*) damage\b/.exec(
      text,
    );
  if (resistance !== null) {
    const types = resistance[1]
      .split(/,\s*(?:and\s+)?|\s+and\s+/)
      .map((type) => type.trim())
      .filter((type) => SRD_5_1_DAMAGE_TYPES.has(type));
    if (types.length > 0) {
      effects.push({ kind: 'damageResistance', types });
    }
  }
  // Advantage/disadvantage with an explicit subject, sentence by sentence.
  for (const sentence of text.split(/(?<=\.)\s+/)) {
    const trimmedSentence = sentence.trim();
    const attackersForm =
      /\battack rolls against (?:the target|it|you) have (advantage|disadvantage)\b/i.exec(
        trimmedSentence,
      );
    if (attackersForm !== null) {
      effects.push({
        kind: 'rollModifier',
        subject: 'attackers-against-target',
        mode: attackersForm[1].toLowerCase(),
        scope: 'attack-rolls',
      });
      continue;
    }
    const otherCreatures =
      SPELL_OTHER_CREATURES_ATTACKERS_RE.exec(trimmedSentence);
    if (otherCreatures !== null) {
      effects.push({
        kind: 'rollModifier',
        subject: 'attackers-against-target',
        mode: otherCreatures[1].toLowerCase(),
        scope: 'attack-rolls',
      });
      continue;
    }
    const nextAttack =
      SPELL_NEXT_ATTACK_AGAINST_TARGET_RE.exec(trimmedSentence);
    if (nextAttack !== null) {
      effects.push({
        kind: 'rollModifier',
        subject: 'attackers-against-target',
        mode: nextAttack[2].toLowerCase(),
        scope: nextAttack[1],
      });
      continue;
    }
    SPELL_MODIFIER_VERB_RE.lastIndex = 0;
    for (const verb of trimmedSentence.matchAll(SPELL_MODIFIER_VERB_RE)) {
      const prefix = trimmedSentence.slice(0, verb.index);
      const nearest = SPELL_MODIFIER_SUBJECT_RE.exec(prefix);
      if (nearest === null) continue;
      if (
        SPELL_MODIFIER_OBJECT_LEAD_RE.test(prefix.slice(0, nearest.index)) ||
        SPELL_MODIFIER_NEW_SUBJECT_RE.test(
          prefix.slice(nearest.index + nearest[0].length),
        )
      ) {
        continue;
      }
      const subject = SPELL_MODIFIER_SUBJECTS.get(nearest[1].toLowerCase());
      if (subject === undefined) continue;
      effects.push(
        compact({
          kind: 'rollModifier',
          subject,
          mode: verb[1].toLowerCase(),
          scope: verb[2] ? verb[2].trim().replace(/[,.]$/, '') : 'attack-rolls',
        }),
      );
    }
  }
  // Metadata-only re-audit grammars (eshyra-o9bd.18.7.9): deterministic
  // semantics that previously hid inside accepted metadata-only spells. Each
  // is one anchored pattern for one reviewed SRD phrasing.
  const jumpMultiplier = /\bjump distance is (doubled|tripled)\b/.exec(text);
  if (jumpMultiplier !== null) {
    effects.push({
      kind: 'jumpDistanceMultiplier',
      multiplier: jumpMultiplier[1] === 'doubled' ? 2 : 3,
    });
  }
  if (
    /\bYou touch a living creature that has 0 hit points\. The creature becomes stable\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'stabilize',
      target: 'living-creature-at-0-hit-points',
    });
  }
  if (
    /\bas a bonus action on each of your turns until the spell ends, you can take the Dash action\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'bonusAction',
      options: ['dash'],
      frequency: 'each-turn',
    });
  }
  const moveLights =
    /\bAs a bonus action on your turn, you can move the lights? up to (\d+) feet to a new spot within range\b/.exec(
      text,
    );
  if (moveLights !== null) {
    effects.push({
      kind: 'bonusAction',
      options: [`move-lights-up-to-${moveLights[1]}-feet`],
    });
  }
  if (
    /\bA flame, equivalent in brightness to a torch, springs forth from an object\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'light', equivalentTo: 'torch' });
  }
  const daylightSphere =
    /\bA (\d+)-\s?foot-radius sphere of light spreads out from a point\b[\s\S]*?\bThe sphere is bright light and sheds dim light for an additional (\d+) feet\b/.exec(
      text,
    );
  if (daylightSphere !== null) {
    effects.push({
      kind: 'light',
      level: 'bright',
      radiusFeet: Number(daylightSphere[1]),
      dimAdditionalFeet: Number(daylightSphere[2]),
    });
  }
  const magicalDarkness =
    /\bMagical darkness spreads from a point you choose within range to fill a (\d+)-\s?foot-radius sphere\b/.exec(
      text,
    );
  if (magicalDarkness !== null) {
    effects.push(
      compact({
        kind: 'obscurement',
        level: 'heavily',
        source: 'magical-darkness',
        radiusFeet: Number(magicalDarkness[1]),
        blocksDarkvision:
          /\bA creature with darkvision can['’]t see through this darkness\b/.test(
            text,
          )
            ? true
            : undefined,
      }),
    );
  }
  const spellTeleport =
    /\byou teleport up to (\d+) feet to an unoccupied space (?:that )?you can see\b/.exec(
      text,
    );
  if (spellTeleport !== null) {
    effects.push({ kind: 'teleport', distanceFeet: Number(spellTeleport[1]) });
  }
  if (
    /\bAny creature that enters the portal instantly appears within \d+ feet of the destination circle\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'teleport',
      destination: 'linked-permanent-teleportation-circle',
    });
  }
  if (
    /\binstantly teleport to a previously designated sanctuary\b/.test(text)
  ) {
    effects.push({ kind: 'teleport', destination: 'designated-sanctuary' });
  }
  const plantTransport =
    /\bany creature can step into the target plant and exit from the destination plant by using (\d+) feet of movement\b/.exec(
      text,
    );
  if (plantTransport !== null) {
    effects.push({
      kind: 'teleport',
      via: 'plants',
      destination: 'linked-plant',
      movementCostFeet: Number(plantTransport[1]),
    });
  }
  const treeStride =
    /\bability to enter a tree and move from inside it to inside another tree of the same kind within (\d+) feet\b/.exec(
      text,
    );
  if (treeStride !== null) {
    effects.push(
      compact({
        kind: 'teleport',
        via: 'trees',
        distanceFeet: Number(treeStride[1]),
        movementCostFeet:
          /\bYou must use (\d+) feet of movement to enter a tree\b/.exec(text)
            ? Number(
                /\bYou must use (\d+) feet of movement to enter a tree\b/.exec(
                  text,
                )?.[1],
              )
            : undefined,
      }),
    );
  }
  const blink =
    /\bOn a roll of (\d+) or higher, you vanish from your current plane of existence and appear in the Ethereal Plane\b/.exec(
      text,
    );
  if (blink !== null) {
    const returnRange =
      /\byou return to an unoccupied space of your choice that you can see within (\d+) feet\b/.exec(
        text,
      );
    effects.push(
      compact({
        kind: 'planeShift',
        planes: ['material', 'ethereal'],
        roll: 'd20',
        threshold: Number(blink[1]),
        trigger: 'end-of-each-of-your-turns',
        returnRangeFeet:
          returnRange === null ? undefined : Number(returnRange[1]),
      }),
    );
  }
  if (/\bYou step into the border regions of the Ethereal Plane\b/.test(text)) {
    effects.push({ kind: 'planeShift', planes: ['material', 'ethereal'] });
  }
  const understand =
    /\byou understand the literal meaning of any spoken language that you hear\b/.test(
      text,
    ) || /\bability to understand any spoken language it hears\b/.test(text);
  if (understand) {
    effects.push(
      compact({
        kind: 'understandLanguages',
        spoken: true,
        written:
          /\bYou also understand any written language that you see\b/.test(text)
            ? true
            : undefined,
        speechUnderstood:
          /\bany creature that knows at least one language and can hear the target understands what it says\b/.test(
            text,
          )
            ? true
            : undefined,
      }),
    );
  }
  const truesight =
    /\bhas truesight, notices secret doors hidden by magic, and can see into the Ethereal Plane, all out to a range of (\d+) feet\b/.exec(
      text,
    );
  if (truesight !== null) {
    effects.push({
      kind: 'sense',
      sense: 'truesight',
      rangeFeet: Number(truesight[1]),
    });
  }
  const detectTypes =
    /\byou know if there is an aberration, celestial, elemental, fey, fiend, or undead within (\d+) feet of you\b/.exec(
      text,
    );
  if (detectTypes !== null) {
    effects.push({
      kind: 'sense',
      sense: 'detect-creature-types',
      detects:
        'aberrations, celestials, elementals, fey, fiends, undead, and consecrated or desecrated places and objects',
      rangeFeet: Number(detectTypes[1]),
    });
  }
  const senseMagicSpell =
    /\byou sense the presence of magic within (\d+) feet of you\b/.exec(text);
  if (senseMagicSpell !== null) {
    effects.push({
      kind: 'sense',
      sense: 'detect-magic',
      rangeFeet: Number(senseMagicSpell[1]),
    });
  }
  const detectPoison =
    /\byou can sense the presence and location of poisons, poisonous creatures, and diseases within (\d+) feet of you\b/.exec(
      text,
    );
  if (detectPoison !== null) {
    effects.push({
      kind: 'sense',
      sense: 'detect-poison-and-disease',
      rangeFeet: Number(detectPoison[1]),
    });
  }
  if (
    /\bYou sense the presence of any trap within range that is within line of sight\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'sense', sense: 'detect-traps' });
  }
  const locateNature =
    /\byou learn the direction and distance to the closest creature or plant of that kind within (\d+) miles\b/.exec(
      text,
    );
  if (locateNature !== null) {
    effects.push({
      kind: 'sense',
      sense: 'locate-named-beast-or-plant',
      rangeMiles: Number(locateNature[1]),
    });
  }
  const locateThing =
    /\bYou sense the direction to the (creature|object)['’]s location, as long as that (?:creature|object) is within ([\d,]+) feet of you\b/.exec(
      text,
    );
  if (locateThing !== null) {
    effects.push({
      kind: 'sense',
      sense: `locate-${locateThing[1]}`,
      rangeFeet: Number(locateThing[2].replaceAll(',', '')),
    });
  }
  if (/\byou know how far it is and in what direction it lies\b/.test(text)) {
    effects.push({
      kind: 'sense',
      sense: 'direction-and-distance-to-destination',
    });
  }
  if (/\b(?:ability to|You can) breathe underwater\b/.test(text)) {
    // Water Breathing: "Affected creatures also retain their normal mode of
    // respiration."; Alter Self's Aquatic Adaptation likewise adds water.
    effects.push({ kind: 'breathes', environments: ['air', 'water'] });
  }
  if (
    /\bgains? a swimming speed equal to (?:your|its) walking speed\b/.test(text)
  ) {
    effects.push({ kind: 'speedSet', mode: 'swim', value: 'walking-speed' });
  }
  const naturalWeapons =
    /\bYour unarmed strikes deal (\d+d\d+) bludgeoning, piercing, or slashing damage\b[\s\S]*?\+(\d+) bonus to the attack and damage rolls you make using it\b/.exec(
      text,
    );
  if (naturalWeapons !== null) {
    effects.push({
      kind: 'naturalWeaponDamage',
      dice: naturalWeapons[1],
      typeChoice: ['bludgeoning', 'piercing', 'slashing'],
      attackAndDamageBonus: Number(naturalWeapons[2]),
      magical: true,
      proficient: true,
    });
  }
  if (
    /\bability to move across any liquid surface[—-]such as water, acid, mud, snow, quicksand, or lava[—-]as if it were harmless solid ground\b/.test(
      text,
    )
  ) {
    const surfacing =
      /\bcarries the target to the surface of the liquid at a rate of (\d+) feet per round\b/.exec(
        text,
      );
    effects.push(
      compact({
        kind: 'walkOnLiquids',
        surfacingFeetPerRound:
          surfacing === null ? undefined : Number(surfacing[1]),
      }),
    );
  }
  if (
    /\bability to move up, down, and across vertical surfaces and upside down along ceilings, while leaving its hands free\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'climbAnywhere' });
  }
  if (/\bgains a climbing speed equal to its walking speed\b/.test(text)) {
    effects.push({ kind: 'speedSet', mode: 'climb', value: 'walking-speed' });
  }
  const featherFall =
    /\bfalling creature['’]s rate of descent slows to (\d+) feet per round\b/.exec(
      text,
    );
  if (featherFall !== null) {
    effects.push(
      compact({
        kind: 'slowFall',
        descentFeetPerRound: Number(featherFall[1]),
        noFallingDamageOnLanding:
          /\bit takes no falling damage and can land on its feet\b/.test(text)
            ? true
            : undefined,
      }),
    );
  }
  const dcIncrease =
    /\bthe DC to break it or pick any locks on it increases by (\d+)\b/.exec(
      text,
    );
  if (dcIncrease !== null) {
    effects.push({
      kind: 'dcIncrease',
      amount: Number(dcIncrease[1]),
      appliesTo: 'break-or-pick-locks',
    });
  }
  if (/\bbecomes unlocked, unstuck, or unbarred\b/.test(text)) {
    const audible = /\baudible from as far away as (\d+) feet\b/.exec(text);
    const suppress = /\bthat spell is suppressed for (\d+) minutes\b/.exec(
      text,
    );
    effects.push(
      compact({
        kind: 'unlock',
        audibleRangeFeet: audible === null ? undefined : Number(audible[1]),
        suppressesArcaneLockMinutes:
          suppress === null ? undefined : Number(suppress[1]),
      }),
    );
  }
  const glibness =
    /\bwhen you make a Charisma check, you can replace the number you roll with a (\d+)\b/.exec(
      text,
    );
  if (glibness !== null) {
    effects.push({
      kind: 'rollFloor',
      treatAs: Number(glibness[1]),
      scope: 'charisma-checks',
    });
  }
  if (
    /\bmagic that would determine if you are telling the truth indicates that you are being truthful\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'immunity',
      to: 'magical lie detection (always indicates truthful)',
    });
  }
  if (
    /\bThe first time the target would drop to 0 hit points as a result of taking damage, the target instead drops to 1 hit point\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'triggeredEffect',
      trigger:
        'the first time the target would drop to 0 hit points as a result of taking damage',
      result: 'the target drops to 1 hit point instead and the spell ends',
    });
  }
  if (
    /\bsubjected to an effect that would kill it instantaneously without dealing damage, that effect is instead negated\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'triggeredEffect',
      trigger:
        'the target is subjected to an effect that would kill it instantaneously without dealing damage',
      result: 'that effect is negated and the spell ends',
    });
  }
  if (
    /\bthe target is protected from decay and can['’]t become undead\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'immunity', to: 'decay and becoming undead' });
  }
  if (
    /\bAt your touch, all curses affecting one creature or object end\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'endsCurses' });
  }
  if (
    /\bcan['’]t be targeted by any divination magic or perceived through magical scrying sensors\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'immunity',
      to: 'divination magic targeting and magical scrying sensors',
    });
  }
  const globe =
    /\bAny spell of (\d+)(?:st|nd|rd|th) level or lower cast from outside the barrier can['’]t affect creatures or objects within it\b/.exec(
      text,
    );
  if (globe !== null) {
    effects.push({
      kind: 'immunity',
      to: `spells of ${globe[1]}th level or lower cast from outside the barrier`,
    });
  }
  if (
    /\bhedging out creatures other than undead and constructs\b/.test(text) &&
    /\bThe barrier prevents an affected creature from passing or reaching through\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'movementRestriction',
      restriction: 'cannot-pass-or-reach-through-barrier',
      subject: 'creatures-other-than-undead-and-constructs',
    });
  }
  if (
    /\bcreatures can['’]t teleport into the area or use portals\b/.test(text)
  ) {
    effects.push({
      kind: 'movementRestriction',
      restriction: 'no-teleportation-or-planar-travel-into-area',
      subject: 'all-creatures',
    });
  }
  const wardDamage =
    /\bthe creature takes (\d+d\d+) (radiant or necrotic|[a-z]+) damage \(your choice when you cast this spell\)/.exec(
      text,
    );
  if (wardDamage !== null) {
    effects.push({
      kind: 'recurringDamage',
      dice: wardDamage[1],
      typeChoice: wardDamage[2].split(/\s+or\s+/),
      trigger:
        'a chosen creature type enters the area for the first time on a turn or starts its turn there',
    });
  }
  const resistChoice =
    /\bresistance to one damage type of your choice: ([a-z]+(?:, [a-z]+)*, or [a-z]+)\b/.exec(
      text,
    );
  if (resistChoice !== null) {
    effects.push({
      kind: 'damageResistance',
      chooseOne: resistChoice[1]
        .split(/,\s*(?:or\s+)?/)
        .map((type) => type.trim())
        .filter((type) => SRD_5_1_DAMAGE_TYPES.has(type)),
    });
  }
  if (
    /\bresistance to nonmagical bludgeoning, piercing, and slashing damage\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'damageResistance',
      types: ['bludgeoning', 'piercing', 'slashing'],
      nonmagicalOnly: true,
    });
  }
  const shillelagh =
    /\byou can use your spellcasting ability instead of Strength for the attack and damage rolls of melee attacks using that weapon, and the weapon['’]s damage die becomes a (d\d+)\b/.exec(
      text,
    );
  if (shillelagh !== null) {
    effects.push({
      kind: 'abilitySubstitution',
      use: 'spellcasting-ability',
      insteadOf: 'strength',
      for: ['attack-rolls', 'damage-rolls'],
      appliesTo: 'melee attacks using that weapon',
    });
    effects.push({
      kind: 'damageDieReplacement',
      die: shillelagh[1],
      appliesTo: 'that weapon',
    });
    if (/\bThe weapon also becomes magical\b/.test(text)) {
      effects.push({ kind: 'weaponAttacksMagical', scope: 'weapon-attacks' });
    }
  }
  const mirrorImages =
    /\bThree illusory duplicates of yourself appear in your space\b[\s\S]*?\bIf you have three duplicates, you must roll a (\d+) or higher[\s\S]*?\bWith two duplicates, you must roll an? (\d+) or higher\. With one duplicate, you must roll an? (\d+) or higher\b/.exec(
      text,
    );
  if (mirrorImages !== null) {
    effects.push(
      compact({
        kind: 'mirrorImages',
        images: 3,
        redirectThresholds: [
          { duplicates: 3, minimumRoll: Number(mirrorImages[1]) },
          { duplicates: 2, minimumRoll: Number(mirrorImages[2]) },
          { duplicates: 1, minimumRoll: Number(mirrorImages[3]) },
        ],
        duplicateAcFormula:
          /\bA duplicate['’]s AC equals (\d+) \+ your Dexterity modifier\b/.test(
            text,
          )
            ? '10 + your Dexterity modifier'
            : undefined,
      }),
    );
  }
  const maze =
    /\bYou banish a creature that you can see within range into a labyrinthine demiplane\b[\s\S]*?\bit makes a DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) check\. If it succeeds, it escapes\b/.exec(
      text,
    );
  if (maze !== null) {
    effects.push({
      kind: 'banishment',
      destination: 'labyrinthine-demiplane',
      escapeDc: Number(maze[1]),
      escapeAbility: maze[2].toLowerCase(),
      escapeCost: 'action',
    });
  }
  const timeStop = /\byou take (\d+d\d+(?:\s*\+\s*\d+)?) turns in a row\b/.exec(
    text,
  );
  if (timeStop !== null) {
    effects.push({
      kind: 'extraTurns',
      turnsDice: timeStop[1].replace(/\s+/g, ' '),
    });
  }
  const overgrowth =
    /\bmust spend (\d+) feet of movement for every 1 foot it moves\b/.exec(
      text,
    );
  if (overgrowth !== null) {
    effects.push({
      kind: 'movementCostMultiplier',
      feetPerFoot: Number(overgrowth[1]),
    });
  }
  // The standard illusion adjudication clause is deterministic: an
  // Intelligence (Investigation) check against the caster's spell save DC.
  if (
    /\bIntelligence \(Investigation\) check against your spell save DC\b/.test(
      text,
    )
  ) {
    effects.push(
      compact({
        kind: 'illusionDiscernment',
        ability: 'intelligence',
        skill: 'investigation',
        dc: 'spell-save-dc',
        cost: /\buses? its action to (?:examine|inspect)\b/.test(text)
          ? 'action'
          : undefined,
      }),
    );
  }
  const cloneRevival =
    /\bif the original creature dies, its soul transfers to the clone, provided that the soul is free and willing to return\b/.exec(
      text,
    );
  if (cloneRevival !== null) {
    effects.push({ kind: 'revive', via: 'clone-body' });
  }
  if (
    /\bthe spell forms a new adult body for it and then calls the soul to enter that body\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'revive', via: 'new-body' });
  }
  return effects;
}

function projectReviewedS2SpellEffects(
  spell: SpellExtraction,
): readonly Mechanics[] {
  const requireClauses = (
    clauses: readonly { readonly label: string; readonly pattern: RegExp }[],
  ): void => {
    const missing = clauses.find(
      ({ pattern }) => !pattern.test(spell.description),
    );
    if (missing !== undefined) {
      throw new Error(
        `S2 spell projection for ${spell.name} is missing reviewed source clause: ${missing.label}`,
      );
    }
  };
  switch (spell.name.toLowerCase().replaceAll('’', "'")) {
    case 'animal messenger':
      requireClauses([
        {
          label: '25-word message',
          pattern: /\bmessage of up to twenty-five words\b/,
        },
        {
          label: 'messenger travel rates',
          pattern:
            /\bcovering about 50 miles per 24 hours for a flying messenger, or 25 miles for other animals\b/,
        },
        {
          label: 'message lost if undelivered',
          pattern:
            /\bIf the messenger doesn[’']t reach its destination before the spell ends, the message is lost\b/,
        },
      ]);
      return [
        {
          kind: 'messengerTravel',
          ratesMilesPer24h: { flying: 50, other: 25 },
          maxWords: 25,
          lostIfUndelivered: true,
        },
      ];
    case "arcanist's magic aura":
      requireClauses([
        {
          label: '30-day permanence',
          pattern:
            /\bIf you cast this spell on the same creature or object every day for 30 days, placing the same effect on it each time, the illusion lasts until it is dispelled\b/,
        },
      ]);
      return [
        {
          kind: 'permanenceAfterRepetition',
          period: 'day',
          count: 30,
          result: 'until-dispelled',
        },
      ];
    case 'augury':
      requireClauses([
        {
          label: 'repeat-casting chance',
          pattern:
            /\bthere is a cumulative 25 percent chance for each casting after the first that you get a random reading\b/,
        },
        {
          label: 'secret roll',
          pattern: /\bThe GM makes this roll in secret\b/,
        },
      ]);
      return [
        {
          kind: 'percentChance',
          percent: 25,
          per: 'extra-casting-before-long-rest',
          cumulative: true,
          trigger: 'repeat-cast-before-long-rest',
          resetOn: 'long-rest',
          effect: 'random-reading',
          secret: true,
        },
      ];
    case 'commune':
      requireClauses([
        {
          label: 'three questions',
          pattern:
            /\bask up to three questions that can be answered with a yes or no\b/,
        },
        {
          label: 'repeat-casting chance',
          pattern:
            /\bthere is a cumulative 25 percent chance for each casting after the first that you get no answer\b/,
        },
        {
          label: 'secret roll',
          pattern: /\bThe GM makes this roll in secret\b/,
        },
      ]);
      return [
        { kind: 'questionLimit', maxQuestions: 3 },
        {
          kind: 'percentChance',
          percent: 25,
          per: 'extra-casting-before-long-rest',
          cumulative: true,
          trigger: 'repeat-cast-before-long-rest',
          resetOn: 'long-rest',
          effect: 'no-answer',
          secret: true,
        },
      ];
    case 'control weather':
      requireClauses([
        {
          label: 'onset roll',
          pattern:
            /\bIt takes 1d4 × 10 minutes for the new conditions to take effect\b/,
        },
        {
          label: 'one-stage table shift',
          pattern:
            /\bfind a current condition on the following tables and change its stage by one, up or down\b/,
        },
      ]);
      return [
        { kind: 'onsetTime', roll: '1d4', multiplierMinutes: 10 },
        {
          kind: 'stagedTableShift',
          tableRefs: ['table:precipitation', 'table:temperature', 'table:wind'],
          stepsPerChange: 1,
        },
      ];
    case 'create food and water':
      requireClauses([
        {
          label: 'provision amounts',
          pattern: /\bcreate 45 pounds of food and 30 gallons of water\b/,
        },
        {
          label: 'sustenance limit',
          pattern:
            /\benough to sustain up to fifteen humanoids or five steeds for 24 hours\b/,
        },
        {
          label: 'food spoilage',
          pattern: /\bspoils if uneaten after 24 hours\b/,
        },
      ]);
      return [
        {
          kind: 'createsProvisions',
          food: { pounds: 45, spoilsAfterHours: 24 },
          water: { gallons: 30 },
          sustains: { humanoids: 15, steeds: 5, hours: 24 },
        },
      ];
    case 'create or destroy water':
      requireClauses([
        {
          label: 'water amount',
          pattern: /\bcreate up to 10 gallons of clean water\b/,
        },
        {
          label: 'rain cube extinguishes exposed flames',
          pattern:
            /\bwater falls as rain in a 30-foot cube within range, extinguishing exposed flames in the area\b/,
        },
        {
          label: 'fog destruction',
          pattern: /\byou destroy fog in a 30-foot cube within range\b/,
        },
      ]);
      return [
        {
          kind: 'createsOrDestroysWater',
          gallons: 10,
          areaAlternative: 'rain in a 30-foot cube',
          extinguishesExposedFlames: true,
          destroyAlternative: 'fog in a 30-foot cube',
        },
      ];
    case 'divination':
      requireClauses([
        {
          label: 'repeat-casting chance',
          pattern:
            /\bthere is a cumulative 25 percent chance for each casting after the first that you get a random reading\b/,
        },
        {
          label: 'secret roll',
          pattern: /\bThe GM makes this roll in secret\b/,
        },
      ]);
      return [
        {
          kind: 'percentChance',
          percent: 25,
          per: 'extra-casting-before-long-rest',
          cumulative: true,
          trigger: 'repeat-cast-before-long-rest',
          resetOn: 'long-rest',
          effect: 'random-reading',
          secret: true,
        },
      ];
    case 'floating disk':
      requireClauses([
        {
          label: 'capacity',
          pattern: /\bcan hold up to 500 pounds\b/,
        },
        {
          label: '20-foot following leash',
          pattern:
            /\bIf you move more than 20 feet away from it, the disk follows you so that it remains within 20 feet of you\b/,
        },
        {
          label: '10-foot elevation restriction',
          pattern: /\bcan[’']t cross an elevation change of 10 feet or more\b/,
        },
        {
          label: '100-foot ending distance',
          pattern: /\bIf you move more than 100 feet from the disk\b/,
        },
      ]);
      return [
        {
          kind: 'conjuredUtilityObject',
          capacityPounds: 500,
          leashFeet: 20,
          endsBeyondFeet: 100,
          restrictions: [
            'immobile while you are within 20 feet',
            'follows to remain within 20 feet',
            'cannot cross an elevation change of 10 feet or more',
          ],
        },
      ];
    case 'mage hand':
      requireClauses([
        {
          label: '30-foot leash',
          pattern:
            /\bThe hand vanishes if it is ever more than 30 feet away from you\b/,
        },
        {
          label: 'action control',
          pattern: /\bYou can use your action to control the hand\b/,
        },
        {
          label: '30-foot movement per use',
          pattern:
            /\bYou can move the hand up to 30 feet each time you use it\b/,
        },
        {
          label: 'attack/magic-item/carry restrictions',
          pattern:
            /\bThe hand can[’']t attack, activate magic items, or carry more than 10 pounds\b/,
        },
      ]);
      return [
        {
          kind: 'conjuredUtilityObject',
          capacityPounds: 10,
          endsBeyondFeet: 30,
          moveFeetPerUse: 30,
          restrictions: [
            'requires action to control',
            'cannot attack',
            'cannot activate magic items',
            'cannot carry more than 10 pounds',
          ],
        },
      ];
    case 'message':
      requireClauses([
        {
          label: 'magical silence and material barriers',
          pattern:
            /\bMagical silence, 1 foot of stone, 1 inch of common metal, a thin sheet of lead, or 3 feet of wood blocks the spell\b/,
        },
        {
          label: 'no straight line required',
          pattern: /\bdoesn[’']t have to follow a straight line\b/,
        },
      ]);
      return [
        {
          kind: 'communicationBarriers',
          magicalSilenceBlocks: true,
          noStraightLineRequired: true,
          materials: [
            {
              material: 'stone',
              thickness: { amount: 1, unit: 'foot' },
              threshold: 'blocks-at-or-above',
            },
            {
              material: 'common-metal',
              thickness: { amount: 1, unit: 'inch' },
              threshold: 'blocks-at-or-above',
            },
            { material: 'lead', threshold: 'any-thin-sheet' },
            {
              material: 'wood',
              thickness: { amount: 3, unit: 'foot' },
              threshold: 'blocks-at-or-above',
            },
          ],
        },
      ];
    case 'mirage arcane':
      requireClauses([
        {
          label: 'difficult terrain creation/removal',
          pattern:
            /\bit can turn clear ground into difficult terrain \(or vice versa\) or otherwise impede movement through the area\b/,
        },
        {
          label: 'removed piece disappears',
          pattern:
            /\bAny piece of the illusory terrain .* that is removed from the spell[’']s area disappears immediately\b/,
        },
      ]);
      return [
        {
          kind: 'terrainAlteration',
          canCreate: ['difficult-terrain'],
          canRemove: ['difficult-terrain'],
          removedPiecesDisappear: true,
        },
      ];
    case 'prestidigitation':
      requireClauses([
        {
          label: 'non-instantaneous concurrent limit',
          pattern:
            /\byou can have up to three of its non-instantaneous effects active at a time\b/,
        },
        {
          label: 'dismiss cost',
          pattern: /\byou can dismiss such an effect as an action\b/,
        },
      ]);
      return [
        {
          kind: 'concurrentEffectLimit',
          max: 3,
          scope: 'non-instantaneous-effects',
          dismissCost: 'action',
        },
      ];
    case 'thaumaturgy':
      requireClauses([
        {
          label: 'one-minute concurrent limit',
          pattern:
            /\byou can have up to three of its 1-minute effects active at a time\b/,
        },
        {
          label: 'dismiss cost',
          pattern: /\byou can dismiss such an effect as an action\b/,
        },
      ]);
      return [
        {
          kind: 'concurrentEffectLimit',
          max: 3,
          scope: 'one-minute-effects',
          dismissCost: 'action',
        },
      ];
    case 'secret chest':
      requireClauses([
        {
          label: '60-day cumulative chance',
          pattern:
            /\bAfter 60 days, there is a cumulative 5 percent chance per day that the spell[’']s effect ends\b/,
        },
      ]);
      return [
        {
          kind: 'percentChance',
          percent: 5,
          per: 'day',
          cumulative: true,
          trigger: 'after-60-days',
          effect: 'spell-ends',
        },
      ];
    case 'sending':
      requireClauses([
        {
          label: 'cross-plane delivery chance',
          pattern:
            /\bif the target is on a different plane than you, there is a 5 percent chance that the message doesn[’']t arrive\b/,
        },
      ]);
      return [
        {
          kind: 'percentChance',
          percent: 5,
          per: 'casting',
          trigger: 'crossrealm-recipient',
          effect: 'delivery-failure',
        },
      ];
    case 'speak with dead':
      requireClauses([
        {
          label: 'corpse eligibility',
          pattern:
            /\bThe corpse must still have a mouth and can[’']t be undead\b/,
        },
        {
          label: '10-day recast lockout',
          pattern:
            /\bThe spell fails if the corpse was the target of this spell within the last 10 days\b/,
        },
        {
          label: 'five-question limit',
          pattern: /\byou can ask the corpse up to five questions\b/,
        },
      ]);
      return [
        { kind: 'recastLockout', scope: 'per-target', days: 10 },
        { kind: 'questionLimit', maxQuestions: 5 },
        {
          kind: 'corpseEligibility',
          target: 'corpse',
          requiresMouth: true,
          excludesUndead: true,
        },
      ];
    default:
      return [];
  }
}

function projectReviewedS3aSpellEffects(
  spell: SpellExtraction,
): readonly Mechanics[] {
  const requireClauses = (
    clauses: readonly { readonly label: string; readonly pattern: RegExp }[],
  ): void => {
    const missing = clauses.find(
      ({ pattern }) => !pattern.test(spell.description),
    );
    if (missing !== undefined) {
      throw new Error(
        `S3a spell projection for ${spell.name} is missing reviewed source clause: ${missing.label}`,
      );
    }
  };

  switch (spell.name.toLowerCase().replaceAll('’', "'")) {
    case 'alarm':
      requireClauses([
        {
          label: '20-foot-cube ward boundary',
          pattern:
            /\bChoose a door, a window, or an area within range that is no larger than a 20-foot cube\./,
        },
        {
          label: 'Tiny-or-larger touch/entry trigger',
          pattern:
            /\ban alarm alerts you whenever a Tiny or larger creature touches or enters the warded area\./,
        },
        {
          label: 'designated creature exclusions',
          pattern:
            /\bWhen you cast the spell, you can designate creatures that won’t set off the alarm\./,
        },
        {
          label: 'mental-versus-audible alarm selection',
          pattern: /\bYou also choose whether the alarm is mental or audible\./,
        },
        {
          label: 'mental one-mile waking behavior',
          pattern:
            /\bA mental alarm alerts you with a ping in your mind if you are within 1 mile of the warded area\. This ping awakens you if you are sleeping\./,
        },
        {
          label: 'audible 60-foot ten-second behavior',
          pattern:
            /\bAn audible alarm produces the sound of a hand bell for 10 seconds within 60 feet\./,
        },
      ]);
      return [
        {
          kind: 'triggeredEffect',
          trigger:
            'tiny-or-larger-creature-touches-or-enters-warded-area-excluding-designated-creatures',
          result:
            'chosen-mental-alarm-within-1-mile-that-wakes-caster-or-audible-hand-bell-for-10-seconds-within-60-feet',
          condition: 'warded-door-window-or-area-no-larger-than-20-foot-cube',
        },
      ];
    case 'magic mouth':
      requireClauses([
        {
          label: '25-word message limit',
          pattern: /\bthe message, which must be 25 words or less\b/,
        },
        {
          label: 'visual or audible trigger circumstance',
          pattern:
            /\bthe triggering circumstance[^.]*must be based on visual or audible conditions\b/i,
        },
        {
          label: '30-foot trigger boundary',
          pattern:
            /\bvisual or audible conditions that occur within 30 feet of the object\./,
        },
        {
          label: 'once-versus-repeating choice',
          pattern:
            /\bthe spell end after it delivers its message, or it can remain and repeat its message whenever the trigger occurs\./,
        },
      ]);
      return [
        {
          kind: 'triggeredEffect',
          trigger:
            'specified-visual-or-audible-circumstance-occurs-within-30-feet-of-object',
          result:
            'object-recites-stored-message-up-to-25-words-once-or-repeatedly-as-chosen',
        },
      ];
    case 'contingency':
      requireClauses([
        {
          label: 'stored spell level no higher than 5',
          pattern: /\bChoose a spell of 5th level or lower\b/,
        },
        {
          label: 'one-action casting-time restriction',
          pattern: /\bthat has a casting time of 1 action\b/,
        },
        {
          label: 'self-target eligibility',
          pattern: /\band that can target you\./,
        },
        {
          label: 'triggering-circumstance activation',
          pattern:
            /\bInstead, it takes effect when a certain circumstance occurs\./,
        },
        {
          label: 'immediate first-occurrence activation and termination',
          pattern:
            /\bThe contingent spell takes effect immediately after the circumstance is met for the first time, whether or not you want it to, and then contingency ends\./,
        },
        {
          label: 'one-active-instance replacement rule',
          pattern:
            /\bYou can use only one contingency spell at a time\. If you cast this spell again, the effect of another contingency spell on you ends\./,
        },
        {
          label: 'component-must-remain-on-person termination rule',
          pattern:
            /\bcontingency ends on you if its material component is ever not on your person\./,
        },
      ]);
      if (
        spell.componentMaterials !==
        'a statuette of yourself carved from ivory and decorated with gems worth at least 1,500 gp'
      ) {
        throw new Error(
          `S3a spell projection for ${spell.name} is missing reviewed source clause: ivory statuette component identity`,
        );
      }
      return [
        {
          kind: 'spellStoring',
          maximumSpellLevel: 5,
          capacity: 1,
          castingTime: '1-action',
          target: 'self',
        },
        {
          kind: 'triggeredEffect',
          trigger:
            'specified-circumstance-first-occurs-before-contingency-ends',
          result:
            'stored-spell-immediately-takes-effect-on-self-and-contingency-ends',
        },
        {
          kind: 'exclusiveInstance',
          maxActive: 1,
          replacement: 'previous-ends',
        },
        {
          kind: 'componentPresenceTermination',
          component: 'ivory-statuette-of-self',
          location: 'on-your-person',
        },
      ];
    default:
      return [];
  }
}

function projectReviewedS3bSpellEffects(
  spell: SpellExtraction,
): readonly Mechanics[] {
  const requireClauses = (
    clauses: readonly { readonly label: string; readonly pattern: RegExp }[],
  ): void => {
    const missing = clauses.find(
      ({ pattern }) => !pattern.test(spell.description),
    );
    if (missing !== undefined) {
      throw new Error(
        `S3b spell projection for ${spell.name} is missing reviewed source clause: ${missing.label}`,
      );
    }
  };
  const requireField = (label: string, present: boolean): void => {
    if (!present) {
      throw new Error(
        `S3b spell projection for ${spell.name} is missing reviewed source clause: ${label}`,
      );
    }
  };

  switch (spell.name.toLowerCase().replaceAll('’', "'")) {
    case 'private sanctum':
      requireClauses([
        {
          label: '5-to-100-foot cube dimensions',
          pattern:
            /\bThe area is a cube that can be as small as 5 feet to as large as 100 feet on each side\./,
        },
        {
          label: 'any-or-all security-property selection',
          pattern: /\bchoosing any or all of the following properties:/,
        },
        {
          label: 'sound boundary',
          pattern:
            /\bSound can’t pass through the barrier at the edge of the warded area\./,
        },
        {
          label: 'vision including darkvision boundary',
          pattern: /\bpreventing vision \(including darkvision\) through it\./,
        },
        {
          label: 'divination-sensor boundary',
          pattern:
            /\bSensors created by divination spells can’t appear inside the protected area or pass through the barrier at its perimeter\./,
        },
        {
          label: 'divination-targeting boundary',
          pattern:
            /\bCreatures in the area can’t be targeted by divination spells\./,
        },
        {
          label: 'teleportation boundary',
          pattern: /\bNothing can teleport into or out of the warded area\./,
        },
        {
          label: 'planar-travel boundary',
          pattern: /\bPlanar travel is blocked within the warded area\./,
        },
        {
          label: 'daily repetition for one year permanence',
          pattern:
            /\bCasting this spell on the same spot every day for a year makes this effect permanent\./,
        },
      ]);
      return [
        {
          kind: 'wardedArea',
          dimensions: {
            shape: 'cube',
            minimumSideFeet: 5,
            maximumSideFeet: 100,
          },
          blocks: [
            'sound',
            'vision',
            'divination-sensors',
            'divination-targeting',
            'teleportation',
            'planar-travel',
          ],
          chooseProperties: true,
        },
        {
          kind: 'permanenceAfterRepetition',
          period: 'day',
          count: 365,
          result: 'permanent',
        },
      ];
    case 'tiny hut':
      requireField(
        'exact Self (10-foot-radius hemisphere) range',
        spell.range === 'Self (10-foot-radius hemisphere)',
      );
      requireClauses([
        {
          label: 'caster departure ends spell',
          pattern: /\bThe spell ends if you leave its area\./,
        },
        {
          label: 'nine Medium-or-smaller occupant limit',
          pattern:
            /\bNine creatures of Medium size or smaller can fit inside the dome with you\./,
        },
        {
          label: 'larger-creature or excessive-count casting failure',
          pattern:
            /\bThe spell fails if its area includes a larger creature or more than nine creatures\./,
        },
        {
          label: 'casting-time creatures and objects pass freely',
          pattern:
            /\bCreatures and objects within the dome when you cast this spell can move through it freely\./,
        },
        {
          label: 'other creatures and objects barred',
          pattern:
            /\bAll other creatures and objects are barred from passing through it\./,
        },
        {
          label: 'spells and magical effects cannot cross or be cast through',
          pattern:
            /\bSpells and other magical effects can’t extend through the dome or be cast through it\./,
        },
      ]);
      return [
        {
          kind: 'wardedArea',
          blocks: ['creatures', 'objects', 'spell-effects'],
          occupantLimit: { count: 9, maxSize: 'medium' },
          castingTimeOccupantsExempt: true,
        },
        {
          kind: 'triggeredEffect',
          trigger: 'caster-leaves-warded-area',
          result: 'spell-ends',
        },
      ];
    default:
      return [];
  }
}

function projectReviewedS3cSpellEffects(
  spell: SpellExtraction,
): readonly Mechanics[] {
  const requireClauses = (
    clauses: readonly { readonly label: string; readonly pattern: RegExp }[],
  ): void => {
    const missing = clauses.find(
      ({ pattern }) => !pattern.test(spell.description),
    );
    if (missing !== undefined) {
      throw new Error(
        `S3c spell projection for ${spell.name} is missing reviewed source clause: ${missing.label}`,
      );
    }
  };

  switch (spell.name.toLowerCase().replaceAll('’', "'")) {
    case 'gate':
      requireClauses([
        {
          label: 'cross-plane portal link',
          pattern:
            /\bYou conjure a portal linking an unoccupied space you can see within range to a precise location on a different plane of existence\./,
        },
        {
          label: 'circular portal opening',
          pattern: /\bThe portal is a circular opening\b/,
        },
        {
          label: '5-to-20-foot portal diameter',
          pattern: /\bwhich you can make 5 to 20 feet in diameter\./,
        },
        {
          label: 'front-and-back portal faces',
          pattern:
            /\bThe portal has a front and a back on each plane where it appears\./,
        },
        {
          label: 'front-only traversal',
          pattern:
            /\bTravel through the portal is possible only by moving through its front\./,
        },
        {
          label: 'instant cross-plane transport',
          pattern:
            /\bAnything that does so is instantly transported to the other plane, appearing in the unoccupied space nearest to the portal\./,
        },
      ]);
      return [
        { kind: 'planeShift', planes: ['current-plane', 'different-plane'] },
        {
          kind: 'portal',
          diameterFeetMin: 5,
          diameterFeetMax: 20,
          frontOnly: true,
        },
      ];
    case 'demiplane':
      requireClauses([
        {
          label: 'shadowy door leads to demiplane',
          pattern:
            /\bYou create a shadowy door on a flat solid surface that you can see within range\.[\s\S]*?\bWhen opened, the door leads to a demiplane\b/,
        },
        {
          label: '30-foot room in each dimension',
          pattern: /\bempty room 30 feet in each dimension\b/,
        },
        {
          label: 'occupants and objects trapped when door disappears',
          pattern:
            /\bWhen the spell ends, the door disappears, and any creatures or objects inside the demiplane remain trapped there\b/,
        },
        {
          label: 'reconnect to caster-created previous demiplane',
          pattern:
            /\bconnect to a demiplane you created with a previous casting of this spell\./,
        },
        {
          label: 'reconnect to known other-creature demiplane',
          pattern:
            /\bif you know the nature and contents of a demiplane created by a casting of this spell by another creature, you can have the shadowy door connect to its demiplane instead\./,
        },
      ]);
      return [
        {
          kind: 'extradimensionalSpace',
          dimensionsFeet: 30,
          onEnd: 'occupants-trapped',
          reconnect: 'previous-or-known',
        },
      ];
    case 'passwall':
      requireClauses([
        {
          label: 'passage creation',
          pattern:
            /\bA passage appears at a point of your choice that you can see on a wooden, plaster, or stone surface\b/,
        },
        { label: 'maximum width 5 feet', pattern: /\bup to 5 feet wide\b/ },
        { label: 'maximum height 8 feet', pattern: /\b8 feet tall\b/ },
        { label: 'maximum depth 20 feet', pattern: /\b20 feet deep\b/ },
        {
          label: 'safe ejection on disappearance',
          pattern:
            /\bWhen the opening disappears, any creatures or objects still in the passage created by the spell are safely ejected\b/,
        },
        {
          label: 'nearest unoccupied space by casting surface',
          pattern:
            /\bto an unoccupied space nearest to the surface on which you cast the spell\./,
        },
      ]);
      return [
        {
          kind: 'passage',
          maxWidthFeet: 5,
          maxHeightFeet: 8,
          maxDepthFeet: 20,
          onEnd: 'safe-ejection',
        },
      ];
    default:
      return [];
  }
}

/**
 * Structured upcast scaling (eshyra-o9bd.18.7.4). The verbatim At Higher
 * Levels text always rides along as `sourceText`; the typed fields are added
 * only when the closed SRD phrasings match.
 */
function parseSpellScaling(
  higherLevels: string | undefined,
  description: string,
): Mechanics | undefined {
  const out: Mechanics = {};
  if (higherLevels !== undefined) {
    out.sourceText = higherLevels;
    const perSlot =
      /using a spell slot of (\d+)(?:st|nd|rd|th) level or higher, the (damage|healing)(?: of [^.]*?)? increases by (\d+d\d+|\d+) for each slot level above (\d+)/i.exec(
        higherLevels,
      );
    if (perSlot !== null) {
      out.perSlot = compact({
        stat: perSlot[2].toLowerCase(),
        increase: perSlot[3],
        baseSlotLevel: Number(perSlot[4]),
      });
    }
    const extraTargets =
      /you can target one additional (?:creature|humanoid|willing creature|object) for each slot level above (\d+)/i.exec(
        higherLevels,
      );
    if (extraTargets !== null) {
      out.perSlot = compact({
        ...(out.perSlot as Record<string, unknown> | undefined),
        additionalTargets: 1,
        baseSlotLevel: Number(extraTargets[1]),
      });
    }
  }
  // Cantrip damage tiers ("increases by 1d8 when you reach 5th level (2d8),
  // 11th level (3d8), and 17th level (4d8)").
  const cantrip =
    /increases by (\d+d\d+) when you reach 5th level \((\d+d\d+)\), 11th level \((\d+d\d+)\), and 17th level \((\d+d\d+)\)/.exec(
      description,
    );
  if (cantrip !== null) {
    out.cantripDamageByLevel = {
      '5': cantrip[2],
      '11': cantrip[3],
      '17': cantrip[4],
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function deriveSpellMechanics(spell: SpellExtraction): Mechanics {
  const text = `${spell.description} ${spell.higherLevels ?? ''}`;
  const damage = parseSpellDamage(text);
  const weaponDamageModifiers = parseWeaponDamageModifiers(text);
  const save = parseSaveWithSuccessBranch(text);
  const conditions = parseConditions(text);
  const s1Summoning = projectS1SummoningMechanics(spell);
  const effects = [
    ...parseSpellEffects(spell.description),
    ...s1Summoning.effects,
    ...projectReviewedS2SpellEffects(spell),
    ...projectReviewedS3aSpellEffects(spell),
    ...projectReviewedS3bSpellEffects(spell),
    ...projectReviewedS3cSpellEffects(spell),
  ];
  // "takes force damage equal to 1d8 + your spellcasting ability modifier"
  // (Spiritual Weapon) — a dealt-damage form parseDamage's "<dice> <type>
  // damage" shape cannot see.
  const equalTo =
    /\btakes ([a-z]+) damage equal to (\d+d\d+)( \+ your spellcasting ability modifier)?/.exec(
      text,
    );
  const equalToDamage =
    equalTo !== null && SRD_5_1_DAMAGE_TYPES.has(equalTo[1])
      ? [
          compact({
            dice: equalTo[2],
            type: equalTo[1],
            addSpellcastingAbilityModifier:
              equalTo[3] === undefined ? undefined : true,
          }),
        ]
      : [];
  return compact({
    // The comma is optional: SRD 5.1 p. 173 prints Protection from Evil and
    // Good's duration as "Concentration up to 10 minutes" (a source typo for
    // the usual "Concentration, up to ..." form).
    concentration: /^Concentration,? up to\b/i.test(spell.duration),
    spellAttack: /\b(?:ranged|melee) spell attack\b/i.test(text),
    duration: parseSpellDuration(spell.duration),
    area:
      withPrintedLineWidth(parseSpellArea(spell.range), spell.description) ??
      parseSpellDescriptionArea(spell.description),
    projectiles: parseSpellProjectiles(spell.description),
    saves: save === undefined ? undefined : [save],
    damage: damage.length > 0 ? damage : equalToDamage,
    weaponDamageModifiers,
    conditions,
    effects: effects.length > 0 ? [...effects] : undefined,
    ambiguities: s1Summoning.ambiguities,
    scaling: parseSpellScaling(spell.higherLevels, spell.description),
  });
}

export function deriveActionMechanics(action: ActionExtraction): Mechanics {
  const standardAction = STANDARD_ACTION_MECHANICS.get(
    action.name.toLowerCase(),
  );
  const attack = parseAttack(action.description);
  const save = projectSaveDamage(
    parseSaveWithSuccessBranch(action.description),
    action.description,
    attack,
  );
  const damage = projectEntryDamage(action.description, attack);
  return compact({
    ...standardAction,
    attacks: attack === undefined ? undefined : [attack],
    saves: save === undefined ? undefined : [save],
    damage,
    conditions: parseConditions(action.description),
  });
}

// ---------------------------------------------------------------------------
// Creature entry (trait/action/reaction/legendary-action) projections
// (eshyra-o9bd.18.7.3). Every parser below is anchored to one reviewed SRD
// grammar and fails closed: text outside the grammar simply contributes no
// effect, leaving the verbatim prose authoritative.
// ---------------------------------------------------------------------------

const NUMBER_WORDS: ReadonlyMap<string, number> = new Map([
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['six', 6],
  ['seven', 7],
  ['eight', 8],
  ['nine', 9],
  ['ten', 10],
]);

/**
 * Use-economy qualifiers the SRD prints in the entry NAME parenthetical:
 * "(3/Day)", "(Recharges after a Short or Long Rest)", "(Costs 2 Actions)".
 * The dice form ("Recharge 5-6") stays in the sibling `recharge` field.
 */
function parseUsage(name: string): Mechanics | undefined {
  const perDay = /\((\d+)\/Day(?: each)?\)/i.exec(name);
  const rest = /\(Recharges after a (Short or Long|Long|Short) Rest\)/i.exec(
    name,
  );
  const cost = /\(Costs (\d+) Actions\)/i.exec(name);
  if (perDay === null && rest === null && cost === null) return undefined;
  return compact({
    perDay: perDay === null ? undefined : Number(perDay[1]),
    rechargeAfterRest:
      rest === null
        ? undefined
        : rest[1].toLowerCase().replaceAll(' ', '-').concat('-rest'),
    legendaryActionCost: cost === null ? undefined : Number(cost[1]),
  });
}

/** Split into sentences (period-space boundaries; abbreviation-free SRD prose). */
function sentences(text: string): readonly string[] {
  return text
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Advantage/disadvantage grammars: attack rolls, ability/skill checks, and
 * saving throws. Scanned sentence-by-sentence so a leading "While in
 * sunlight," style qualifier attaches as `condition` to every modifier the
 * sentence grants. Saving-throw clauses of the pure "against being
 * <condition>" form are skipped — the condition-relation classifier already
 * models those as `grantsAdvantage` relations (eshyra-o9bd.18.3).
 */
function parseModifierEffects(text: string): readonly Mechanics[] {
  const out: Mechanics[] = [];
  for (const sentence of sentences(text)) {
    const conditionMatch = /^(While [^,]+|When [^,]+),\s/.exec(sentence);
    const condition = conditionMatch?.[1];
    for (const match of sentence.matchAll(
      /\b(?:ha(?:s|ve)|gives you|you gain) (advantage|disadvantage) on ([^.;]+)/gi,
    )) {
      const mode = match[1].toLowerCase();
      // A coordinated ", but …" continuation is a SEPARATE effect (Reckless
      // Attack's attackers-against-you clause) and must not ride the first
      // modifier's constraint.
      const scopeText = match[2].split(/,\s*but\s+/)[0];
      for (const clause of scopeText.split(/,? as well as (?:on )?/i)) {
        const skillCheck =
          /^(?:an? )?(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+\(([A-Za-z ]+)\) checks?(?: (?:and saving throws )?)?(?:that rely on ([a-z, ]+?(?: (?:and|or) [a-z]+)?))?(?:[ .]|$| if )/.exec(
            clause.trim(),
          );
        // Bare-ability checks, optionally paired with same-ability saves
        // ("advantage on Strength checks and Strength saving throws" — Rage).
        const bareCheck =
          /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) checks(?: and (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throws)?\.?$/.exec(
            clause.trim(),
          );
        if (skillCheck === null && bareCheck !== null) {
          out.push(
            compact({
              kind: 'abilityCheckModifier',
              mode,
              ability: bareCheck[1].toLowerCase(),
              condition,
            }),
          );
          if (bareCheck[2] !== undefined) {
            out.push(
              compact({
                kind: 'savingThrowModifier',
                mode,
                abilities: [bareCheck[2].toLowerCase()],
                condition,
              }),
            );
          }
          continue;
        }
        if (skillCheck !== null) {
          out.push(
            compact({
              kind: 'abilityCheckModifier',
              mode,
              ability: skillCheck[1].toLowerCase(),
              skill: skillCheck[2].toLowerCase().replaceAll(' ', '-'),
              reliesOn:
                skillCheck[3] === undefined
                  ? undefined
                  : skillCheck[3]
                      .split(/,\s*|\s+(?:and|or)\s+/)
                      .map((sense) => sense.trim())
                      .filter((sense) => sense.length > 0),
              condition,
            }),
          );
          continue;
        }
        const attackRoll =
          /^(?:an )?(melee |ranged )?(?:weapon |spell )?attack rolls?\b\s*([^.;]*)/.exec(
            clause.trim(),
          );
        if (attackRoll !== null) {
          const qualifier = attackRoll[2].trim().replace(/[,.]$/, '');
          out.push(
            compact({
              kind: 'attackRollModifier',
              mode,
              attackType: attackRoll[1]?.trim(),
              condition,
              constraint: qualifier.length > 0 ? qualifier : undefined,
            }),
          );
          continue;
        }
        const savingThrow =
          /^(?:all )?(?:((?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)(?:, (?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma))*(?:,? and (?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma))?) )?saving throws( and (?:all )?ability checks)?(?: against (.+?))?\.?$/.exec(
            clause.trim(),
          );
        if (savingThrow !== null) {
          // Keep only the first coordinate clause ("being charmed, and magic
          // can't put the elf to sleep" → "being charmed") so unrelated
          // sentence continuations never ride the scope field.
          const abilities = savingThrow[1]
            ?.split(/,\s*(?:and\s+)?|\s+and\s+/)
            .map((ability) => ability.trim().toLowerCase())
            .filter((ability) => ability.length > 0);
          const against = savingThrow[3]
            ?.split(/,\s*(?:and|but)\s+/)[0]
            .trim()
            .replace(/[,.]$/, '');
          // Pure condition clauses ("against being charmed") are owned by
          // the condition-relation projection; skip to avoid double-counting.
          if (against !== undefined && /^being [a-z]+$/.test(against)) {
            continue;
          }
          out.push(
            compact({
              kind: 'savingThrowModifier',
              mode,
              abilities,
              against,
              condition,
            }),
          );
          // "… saving throws and all ability checks" (Lamia's Intoxicating
          // Touch) grants the check-side modifier in the same clause.
          if (savingThrow[2] !== undefined) {
            out.push(
              compact({
                kind: 'abilityCheckModifier',
                mode,
                scope: 'all',
                condition,
              }),
            );
          }
        }
      }
    }
  }
  return out;
}

/**
 * C1 shape-change grammar (eshyra-o9bd.18.7.9). The 22 reviewed entries use
 * a small, closed set of complete source grammars. Each branch requires every
 * reviewed clause before emitting the projection, so source drift returns the
 * entry to the fail-closed prose-membership gate rather than preserving stale
 * mechanics.
 */
function parseChangeShape(name: string, text: string): Mechanics | undefined {
  const normalized = text.replaceAll('\u2019', "'");
  const effect = (
    forms: readonly Mechanics[],
    statistics: Mechanics,
    equipment: Mechanics,
    extras: Mechanics = {},
  ): Mechanics => ({
    kind: 'changeShape',
    cost: 'action',
    forms,
    statistics,
    equipment,
    reversion: { on: ['death'] },
    ...extras,
  });

  if (
    name === 'Change Shape' &&
    normalized ===
      "The dragon magically polymorphs into a humanoid or beast that has a challenge rating no higher than its own, or back into its true form. It reverts to its true form if it dies. Any equipment it is wearing or carrying is absorbed or borne by the new form (the dragon's choice). In a new form, the dragon retains its alignment, hit points, Hit Dice, ability to speak, proficiencies, Legendary Resistance, lair actions, and Intelligence, Wisdom, and Charisma scores, as well as this action. Its statistics and capabilities are otherwise replaced by those of the new form, except any class features or legendary actions of that form."
  ) {
    return effect(
      [{ kind: 'category', types: ['humanoid', 'beast'], maxChallenge: 'own' }],
      {
        model: 'retain-listed',
        retains: [
          'alignment',
          'hit points',
          'Hit Dice',
          'ability to speak',
          'proficiencies',
          'Legendary Resistance and lair actions',
          'Intelligence, Wisdom, and Charisma scores',
          'this action',
        ],
      },
      { disposition: 'absorbed-or-borne' },
      { excludedCapabilities: ['class-features', 'legendary-actions'] },
    );
  }

  const celestial =
    /^The (couatl|deva) magically polymorphs into a humanoid or beast that has a challenge rating equal to or less than its own, or back into its true form\. It reverts to its true form if it dies\. Any equipment it is wearing or carrying is absorbed or borne by the new form \(the \1's choice\)\. In a new form, the \1 retains its game statistics and ability to speak, but its AC, movement modes, Strength, Dexterity, and (other actions|special senses) are replaced by those of the new form, and it gains any statistics and capabilities \(except class features, legendary actions, and lair actions\) that the new form has but that it lacks\.( If the new form has a bite attack, the couatl can use its bite in that form\.)?$/.exec(
      normalized,
    );
  if (
    name === 'Change Shape' &&
    celestial !== null &&
    ((celestial[1] === 'couatl' &&
      celestial[2] === 'other actions' &&
      celestial[3] !== undefined) ||
      (celestial[1] === 'deva' &&
        celestial[2] === 'special senses' &&
        celestial[3] === undefined))
  ) {
    return effect(
      [{ kind: 'category', types: ['humanoid', 'beast'], maxChallenge: 'own' }],
      {
        model: 'retain-listed',
        retains: ['game statistics', 'ability to speak'],
        replaces: [
          'AC',
          'movement modes',
          'Strength',
          'Dexterity',
          celestial[2],
        ],
        gainsMissingCapabilities: true,
      },
      { disposition: 'absorbed-or-borne' },
      {
        excludedCapabilities: [
          'class-features',
          'legendary-actions',
          'lair-actions',
        ],
        ...(celestial[1] === 'couatl'
          ? {
              retainedCapabilities: [
                { name: 'bite', whenFormHas: { attack: 'bite' } },
              ],
            }
          : {}),
      },
    );
  }

  if (
    name === 'Change Shape' &&
    normalized ===
      "The hag magically polymorphs into a Small or Medium female humanoid, or back into her true form. Her statistics are the same in each form. Any equipment she is wearing or carrying isn't transformed. She reverts to her true form if she dies."
  ) {
    return effect(
      [
        {
          kind: 'descriptor',
          sizes: ['small', 'medium'],
          type: 'humanoid',
          qualifiers: ['female'],
        },
      ],
      { model: 'same-except', except: [] },
      { disposition: 'not-transformed' },
    );
  }

  if (
    name === 'Change Shape' &&
    normalized ===
      'The oni magically polymorphs into a Small or Medium humanoid, into a Large giant, or back into its true form. Other than its size, its statistics are the same in each form. The only equipment that is transformed is its glaive, which shrinks so that it can be wielded in humanoid form. If the oni dies, it reverts to its true form, and its glaive reverts to its normal size.'
  ) {
    return effect(
      [
        { kind: 'descriptor', sizes: ['small', 'medium'], type: 'humanoid' },
        { kind: 'descriptor', sizes: ['large'], type: 'giant' },
      ],
      { model: 'same-except', except: ['size'] },
      {
        disposition: 'specific',
        items: [
          {
            name: 'glaive',
            behavior: 'transforms-with-form',
            revertsOnDeath: true,
          },
        ],
      },
    );
  }

  if (
    name === 'Shapechanger' &&
    normalized ===
      "The doppelganger can use its action to polymorph into a Small or Medium humanoid it has seen, or back into its true form. Its statistics, other than its size, are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies."
  ) {
    return effect(
      [
        {
          kind: 'descriptor',
          sizes: ['small', 'medium'],
          type: 'humanoid',
          qualifiers: ['it has seen'],
        },
      ],
      { model: 'same-except', except: ['size'] },
      { disposition: 'not-transformed' },
    );
  }

  if (
    name === 'Shapechanger' &&
    normalized ===
      "The imp can use its action to polymorph into a beast form that resembles a rat (speed 20 ft.), a raven (20 ft., fly 60 ft.), or a spider (20 ft., climb 20 ft.), or back into its true form. Its statistics are the same in each form, except for the speed changes noted. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies."
  ) {
    return effect(
      [
        { kind: 'fixed', name: 'rat', speedOverrides: { walk: 20 } },
        {
          kind: 'fixed',
          name: 'raven',
          speedOverrides: { walk: 20, fly: 60 },
        },
        {
          kind: 'fixed',
          name: 'spider',
          speedOverrides: { walk: 20, climb: 20 },
        },
      ],
      { model: 'same-except', except: ['speed'] },
      { disposition: 'not-transformed' },
    );
  }

  if (
    name === 'Shapechanger' &&
    normalized ===
      "The quasit can use its action to polymorph into a beast form that resembles a bat (speed 10 ft. fly 40 ft.), a centipede (40 ft., climb 40 ft.), or a toad (40 ft., swim 40 ft.), or back into its true form. Its statistics are the same in each form, except for the speed changes noted. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies."
  ) {
    return effect(
      [
        { kind: 'fixed', name: 'bat', speedOverrides: { walk: 10, fly: 40 } },
        {
          kind: 'fixed',
          name: 'centipede',
          speedOverrides: { walk: 40, climb: 40 },
        },
        { kind: 'fixed', name: 'toad', speedOverrides: { walk: 40, swim: 40 } },
      ],
      { model: 'same-except', except: ['speed'] },
      { disposition: 'not-transformed' },
    );
  }

  if (
    name === 'Shapechanger' &&
    normalized ===
      "The mimic can use its action to polymorph into an object or back into its true, amorphous form. Its statistics are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies."
  ) {
    return effect(
      [{ kind: 'object' }],
      { model: 'same-except', except: [] },
      { disposition: 'not-transformed' },
    );
  }

  if (
    name === 'Shapechanger' &&
    normalized ===
      "The fiend can use its action to polymorph into a Small or Medium humanoid, or back into its true form. Without wings, the fiend loses its flying speed. Other than its size and speed, its statistics are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies."
  ) {
    return effect(
      [{ kind: 'descriptor', sizes: ['small', 'medium'], type: 'humanoid' }],
      { model: 'same-except', except: ['size', 'speed'] },
      { disposition: 'not-transformed' },
      {
        speedConditions: [
          { mode: 'fly', lostUnlessFormHas: { anatomy: 'wings' } },
        ],
      },
    );
  }

  const lycanthropeSpecs: ReadonlyArray<{
    sourceText: string;
    forms: readonly Mechanics[];
    exceptions: readonly string[];
  }> = [
    {
      sourceText:
        "The werebear can use its action to polymorph into a Large bear-humanoid hybrid or into a Large bear, or back into its true form, which is humanoid. Its statistics, other than its size and AC, are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies.",
      forms: [
        {
          kind: 'statline-variant',
          variant: 'bear-humanoid hybrid',
          size: 'large',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in bear and hybrid form',
            },
            { kind: 'speed-variant', condition: 'in bear or hybrid form' },
          ],
        },
        {
          kind: 'statline-variant',
          variant: 'bear',
          size: 'large',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in bear and hybrid form',
            },
            { kind: 'speed-variant', condition: 'in bear or hybrid form' },
          ],
        },
      ],
      exceptions: ['size', 'ac'],
    },
    {
      sourceText:
        "The wereboar can use its action to polymorph into a boar-humanoid hybrid or into a boar, or back into its true form, which is humanoid. Its statistics, other than its AC, are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies.",
      forms: [
        {
          kind: 'statline-variant',
          variant: 'boar-humanoid hybrid',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in boar or hybrid form',
            },
          ],
        },
        {
          kind: 'statline-variant',
          variant: 'boar',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in boar or hybrid form',
            },
            { kind: 'speed-variant', condition: 'in boar form' },
          ],
        },
      ],
      exceptions: ['ac'],
    },
    {
      sourceText:
        "The wererat can use its action to polymorph into a rat-humanoid hybrid or into a giant rat, or back into its true form, which is humanoid. Its statistics, other than its size, are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies.",
      forms: [
        {
          kind: 'statline-variant',
          variant: 'rat-humanoid hybrid',
          size: 'medium',
        },
        { kind: 'statline-variant', variant: 'giant rat', size: 'small' },
      ],
      exceptions: ['size'],
    },
    {
      sourceText:
        "The weretiger can use its action to polymorph into a tiger-humanoid hybrid or into a tiger, or back into its true form, which is humanoid. Its statistics, other than its size, are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies.",
      forms: [
        {
          kind: 'statline-variant',
          variant: 'tiger-humanoid hybrid',
          size: 'medium',
        },
        {
          kind: 'statline-variant',
          variant: 'tiger',
          size: 'large',
          statlineRefs: [{ kind: 'speed-variant', condition: 'in tiger form' }],
        },
      ],
      exceptions: ['size'],
    },
    {
      sourceText:
        "The werewolf can use its action to polymorph into a wolf-humanoid hybrid or into a wolf, or back into its true form, which is humanoid. Its statistics, other than its AC, are the same in each form. Any equipment it is wearing or carrying isn't transformed. It reverts to its true form if it dies.",
      forms: [
        {
          kind: 'statline-variant',
          variant: 'wolf-humanoid hybrid',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in wolf or hybrid form',
            },
          ],
        },
        {
          kind: 'statline-variant',
          variant: 'wolf',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in wolf or hybrid form',
            },
            { kind: 'speed-variant', condition: 'in wolf form' },
          ],
        },
      ],
      exceptions: ['ac'],
    },
  ];
  const lycanthrope =
    name === 'Shapechanger'
      ? lycanthropeSpecs.find((spec) => spec.sourceText === normalized)
      : undefined;
  if (lycanthrope !== undefined) {
    return effect(
      lycanthrope.forms,
      { model: 'same-except', except: lycanthrope.exceptions },
      { disposition: 'not-transformed' },
    );
  }

  return undefined;
}

/**
 * C5 Split grammar (eshyra-o9bd.18.7.9 §1.6.3). Both reviewed reactions
 * carry the same complete deterministic contract; only the source noun and
 * plural differ. Keep the match anchored so any source drift fails closed
 * instead of preserving stale split constants.
 */
function parseSplitOnDamage(name: string, text: string): Mechanics | undefined {
  if (name !== 'Split') return undefined;
  const normalized = text.replaceAll('\u2019', "'");
  const sourceGrammars = [
    "When a pudding that is Medium or larger is subjected to lightning or slashing damage, it splits into two new puddings if it has at least 10 hit points. Each new pudding has hit points equal to half the original pudding's, rounded down. New puddings are one size smaller than the original pudding.",
    "When a jelly that is Medium or larger is subjected to lightning or slashing damage, it splits into two new jellies if it has at least 10 hit points. Each new jelly has hit points equal to half the original jelly's, rounded down. New jellies are one size smaller than the original jelly.",
  ];
  if (!sourceGrammars.includes(normalized)) return undefined;
  return {
    kind: 'splitOnDamage',
    damageTypes: ['lightning', 'slashing'],
    minimumSize: 'medium',
    minimumHitPoints: 10,
    resultingCreatureCount: 2,
    hitPointsFraction: 'half-rounded-down',
    sizeCategoriesDown: 1,
  };
}

/**
 * C6 damage-absorption grammar (eshyra-o9bd.18.7.9 §1.6.4). The four
 * reviewed traits share one closed result contract; Shambling Mound omits
 * the source's "instead" connective, so that wording difference is explicit
 * rather than accepted by a broad regex. Any other text fails closed.
 */
function parseDamageAbsorption(
  name: string,
  text: string,
): Mechanics | undefined {
  const sourceGrammars = new Map([
    ['Acid Absorption', 'acid'],
    ['Lightning Absorption', 'lightning'],
    ['Fire Absorption', 'fire'],
  ]);
  const type = sourceGrammars.get(name);
  if (
    type !== undefined &&
    text ===
      `Whenever the golem is subjected to ${type} damage, it takes no damage and instead regains a number of hit points equal to the ${type} damage dealt.`
  ) {
    return {
      kind: 'damageAbsorption',
      type,
      damageTaken: 'none',
      healing: 'damage-dealt',
    };
  }
  if (
    name === 'Lightning Absorption' &&
    text ===
      'Whenever the shambling mound is subjected to lightning damage, it takes no damage and regains a number of hit points equal to the lightning damage dealt.'
  ) {
    return {
      kind: 'damageAbsorption',
      type: 'lightning',
      damageTaken: 'none',
      healing: 'damage-dealt',
    };
  }
  return undefined;
}

/**
 * C7 Berserk grammar (eshyra-o9bd.18.7.9 §1.6.5). These two complete source
 * clauses describe a state machine, rather than an isolated trigger: entering
 * berserk depends on a low-HP d6 roll, the berserk state owns each-turn target
 * selection, and it has explicit exits. Flesh Golem adds the source's
 * creator-only calming transition and its qualified damage re-entry clause.
 *
 * The grammar is deliberately source-string closed. In particular, the
 * source's final “might go berserk again” does not state another die result,
 * so its model-adjudicated re-entry eligibility preserves that qualified
 * outcome without inventing a second d6 rule or asserting a state transition.
 */
function parseBerserk(name: string, text: string): Mechanics | undefined {
  if (name !== 'Berserk') return undefined;
  const normalized = text.replaceAll('\u2019', "'");
  const specs = new Map<
    string,
    { readonly hitPointsAtMost: number; readonly hasCalming: boolean }
  >([
    [
      'Whenever the golem starts its turn with 60 hit points or fewer, roll a d6. On a 6, the golem goes berserk. On each of its turns while berserk, the golem attacks the nearest creature it can see. If no creature is near enough to move to and attack, the golem attacks an object, with preference for an object smaller than itself. Once the golem goes berserk, it continues to do so until it is destroyed or regains all its hit points.',
      { hitPointsAtMost: 60, hasCalming: false },
    ],
    [
      "Whenever the golem starts its turn with 40 hit points or fewer, roll a d6. On a 6, the golem goes berserk. On each of its turns while berserk, the golem attacks the nearest creature it can see. If no creature is near enough to move to and attack, the golem attacks an object, with preference for an object smaller than itself. Once the golem goes berserk, it continues to do so until it is destroyed or regains all its hit points. The golem's creator, if within 60 feet of the berserk golem, can try to calm it by speaking firmly and persuasively. The golem must be able to hear its creator, who must take an action to make a DC 15 Charisma (Persuasion) check. If the check succeeds, the golem ceases being berserk. If it takes damage while still at 40 hit points or fewer, the golem might go berserk again.",
      { hitPointsAtMost: 40, hasCalming: true },
    ],
  ]);
  const spec = specs.get(normalized);
  if (spec === undefined) return undefined;

  const transitions: Mechanics[] = [
    {
      id: 'low-hit-points-entry',
      from: 'calm',
      to: 'berserk',
      trigger: 'start-of-turn-at-or-below-hit-points',
      hitPointsAtMost: spec.hitPointsAtMost,
      roll: { die: 'd6', entersOn: 6 },
    },
    {
      id: 'berserk-turn-behavior',
      from: 'berserk',
      to: 'berserk',
      trigger: 'each-turn',
      behavior: {
        action: 'attack',
        target: 'nearest-visible-creature',
        fallback: {
          when: 'no-creature-near-enough-to-move-to-and-attack',
          target: 'object',
          preference: 'smaller-than-self',
        },
      },
    },
    {
      id: 'destroyed-exit',
      from: 'berserk',
      to: 'destroyed',
      trigger: 'destroyed',
    },
    {
      id: 'fully-healed-exit',
      from: 'berserk',
      to: 'calm',
      trigger: 'all-hit-points-regained',
    },
  ];
  if (spec.hasCalming) {
    transitions.push({
      id: 'creator-calming-exit',
      from: 'berserk',
      to: 'calm',
      trigger: 'creator-calming-check',
      actor: 'creator',
      rangeFeet: 60,
      requiresHearing: true,
      cost: 'action',
      check: { dc: 15, ability: 'charisma', skill: 'persuasion' },
      outcome: 'on-success',
    });
  }
  return {
    kind: 'berserk',
    initialState: 'calm',
    transitions,
    ...(spec.hasCalming
      ? {
          reentryEligibility: {
            after: 'creator-calming-exit',
            trigger: 'damage-while-at-or-below-hit-points',
            hitPointsAtMost: spec.hitPointsAtMost,
            disposition: 'model-adjudicated',
            sourceOutcome: 'might-go-berserk-again',
          },
        }
      : {}),
  };
}

/**
 * Rampage's complete SRD sentence grants a single, trigger-gated bonus action
 * with two linked results. It is not a `bonusAction.options` menu: movement
 * and the bite are both part of the one granted action, and must remain tied
 * to the reducing-a-creature trigger (eshyra-o9bd.18.7.9 C8).
 */
function parseRampage(name: string, text: string): Mechanics | undefined {
  if (name !== 'Rampage') return undefined;
  const match =
    /^When the (hyena|gnoll) reduces a creature to 0 hit points with a melee attack on its turn, the \1 can take a bonus action to move up to half its speed and make a bite attack\.$/.exec(
      text,
    );
  if (match === null) return undefined;
  return {
    kind: 'triggeredBonusAction',
    trigger: {
      event: 'reduce-creature-to-0-hit-points',
      attackType: 'melee',
      timing: 'on-its-turn',
    },
    action: { movement: 'up-to-half-speed', attack: 'bite' },
  };
}

/**
 * C9 residual creature mechanics (eshyra-o9bd.18.7.9 §1.6.7). These are
 * intentionally exact source gates: the four reviewed entries have three
 * unrelated semantics, so broad phrase matching would create unsupported
 * projections elsewhere in the creature corpus.
 */
function parseC9ResidualEffect(
  name: string,
  text: string,
): Mechanics | undefined {
  if (
    name === 'Shriek' &&
    text ===
      'When bright light or a creature is within 30 feet of the shrieker, it emits a shriek audible within 300 feet of it. The shrieker continues to shriek until the disturbance moves out of range and for 1d4 of the shrieker’s turns afterward.'
  ) {
    return {
      kind: 'soundAlarm',
      rangeFeet: 30,
      audibleFeet: 300,
      trigger: 'bright-light-or-creature-within-range',
      continuesAfterDisturbanceLeavesDice: '1d4',
      continuationUnit: 'shrieker-turns',
    };
  }
  if (
    name === 'Elemental Demise' &&
    (text ===
      'If the djinni dies, its body disintegrates into a warm breeze, leaving behind only equipment the djinni was wearing or carrying.' ||
      text ===
        'If the efreeti dies, its body disintegrates in a flash of fire and puff of smoke, leaving behind only equipment the efreeti was wearing or carrying.')
  ) {
    return {
      kind: 'onDeathBodyDisposal',
      manner: 'disintegrates',
      equipment: 'left-behind',
    };
  }
  if (
    name === 'Shield' &&
    text ===
      'When a creature makes an attack against the wearer of the guardian’s amulet, the guardian grants a +2 bonus to the wearer’s AC if the guardian is within 5 feet of the wearer.'
  ) {
    return {
      kind: 'reactionAcBonus',
      cost: 'reaction',
      trigger: 'attack-against-amulet-wearer',
      amount: 2,
      rangeFeet: 5,
      subject: 'amulet-wearer',
      duration: 'against-triggering-attack',
    };
  }
  return undefined;
}

/** The two reviewed SRD Reckless traits share one exact, fail-closed grammar. */
function parseReckless(name: string, text: string): Mechanics | undefined {
  if (name !== 'Reckless') return undefined;
  const isBerserker =
    text ===
    'At the start of its turn, the berserker can gain advantage on all melee weapon attack rolls during that turn, but attack rolls against it have advantage until the start of its next turn.';
  const isMinotaur =
    text ===
    'At the start of its turn, the minotaur can gain advantage on all melee weapon attack rolls it makes during that turn, but attack rolls against it have advantage until the start of its next turn.';
  if (!isBerserker && !isMinotaur) return undefined;
  return {
    kind: 'recklessAttack',
    activation: { timing: 'start-of-turn', optional: true },
    benefit: {
      rolls: 'all-melee-weapon-attack-rolls',
      mode: 'advantage',
      duration: 'current-turn',
    },
    tradeoff: {
      rolls: 'all-attack-rolls-against-self',
      mode: 'advantage',
      duration: 'until-start-of-next-turn',
    },
  };
}

/**
 * Non-modifier trait/action effect grammars. Each is a single anchored
 * pattern for one reviewed SRD phrasing.
 */
/** Reviewed executable curation, pinned to the exact source trait clause. */
const CURATED_MULTIPLE_HEADS = {
  traitName: 'Multiple Heads',
  sourceText:
    'The hydra has five heads. While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious. Whenever the hydra takes 25 or more damage in a single turn, one of its heads dies. If all its heads die, the hydra dies. At the end of its turn, it grows two heads for each of its heads that died since its last turn, unless it has taken fire damage since its last turn. The hydra regains 10 hit points for each head regrown in this way.',
  mechanic: {
    kind: 'multipleHeads',
    initialHeads: 5,
    headDiesWhenDamageInOneTurnAtLeast: 25,
    headsRegrownPerDeadHead: 2,
    regrowthSuppressedByDamageType: 'fire',
    hitPointsPerRegrownHead: 10,
    deathWhenNoHeads: true,
    sourceSpan: 'The hydra has five heads.',
  },
} as const;

function parseCreatureEntryEffects(name: string, text: string): Mechanics[] {
  const reckless = parseReckless(name, text);
  const effects: Mechanics[] =
    reckless === undefined ? [...parseModifierEffects(text)] : [reckless];
  // Source-grounded curated mechanic: the source's Multiple Heads trait is
  // irregular prose whose tracked lifecycle is consumed by the combat engine.
  // Exact matching makes source drift fail closed.
  if (name === CURATED_MULTIPLE_HEADS.traitName) {
    if (text !== CURATED_MULTIPLE_HEADS.sourceText) {
      throw new Error(
        'Multiple Heads curated mechanic source text drifted; review the SRD clause before changing its values',
      );
    }
    effects.push({ ...CURATED_MULTIPLE_HEADS.mechanic });
  }
  const changeShape = parseChangeShape(name, text);
  if (changeShape !== undefined) {
    effects.push(changeShape);
  }
  const splitOnDamage = parseSplitOnDamage(name, text);
  if (splitOnDamage !== undefined) {
    effects.push(splitOnDamage);
  }
  const damageAbsorption = parseDamageAbsorption(name, text);
  if (damageAbsorption !== undefined) {
    effects.push(damageAbsorption);
  }
  const berserk = parseBerserk(name, text);
  if (berserk !== undefined) {
    effects.push(berserk);
  }
  const rampage = parseRampage(name, text);
  if (rampage !== undefined) {
    effects.push(rampage);
  }
  const c9ResidualEffect = parseC9ResidualEffect(name, text);
  if (c9ResidualEffect !== undefined) {
    effects.push(c9ResidualEffect);
  }
  // Some entries (Surprise Attack, Freeze, the three Rejuvenation variants)
  // attach their trigger directly to the substantive typed effect below
  // instead of emitting the generic bare `triggeredEffect` marker at the end
  // of this function — that marker carries no link back to the effect it
  // governs (eshyra-o9bd.18.7.9 §2 trigger/result linkage). This flag
  // suppresses the generic marker for those specific matches only.
  let suppressGenericTrigger = reckless !== undefined;
  if (splitOnDamage !== undefined) {
    suppressGenericTrigger = true;
  }
  if (damageAbsorption !== undefined) {
    suppressGenericTrigger = true;
  }
  if (berserk !== undefined) {
    suppressGenericTrigger = true;
  }
  if (rampage !== undefined) {
    suppressGenericTrigger = true;
  }
  if (c9ResidualEffect !== undefined) {
    suppressGenericTrigger = true;
  }
  // Computed once and reused both by the specific-effect trigger attachment
  // below and by the generic trailing fallback marker at the end of this
  // function, so both sites agree on the exact same verbatim trigger text.
  const genericTriggerMatch =
    /^(When(?:ever)?|If|The first time|At the start of|At the end of|Immediately after) ([^,]+),/.exec(
      text,
    );
  const genericTriggerText =
    genericTriggerMatch === null
      ? undefined
      : `${genericTriggerMatch[1]} ${genericTriggerMatch[2]}`;
  if (/\bfails a saving throw, it can choose to succeed instead\b/.test(text)) {
    effects.push({ kind: 'legendaryResistance' });
  }
  const regen =
    /\bregains (\d+) hit points at the start of (?:its|the .+?) turn\b( if [^.]+)?/.exec(
      text,
    );
  if (regen !== null) {
    // The suppression clause is captured verbatim (the Vampire's "radiant
    // damage or damage from holy water" is not a bare type list); a clean
    // "<type>[ or <type>] damage" form additionally yields the typed list.
    const suppressed =
      /\bIf (?:the [\w’' ]+?|it) takes (.+?), this trait doesn[’']t function\b/.exec(
        text,
      );
    const typeList =
      suppressed === null
        ? null
        : /^([a-z]+(?: or [a-z]+)*) damage$/.exec(suppressed[1]);
    effects.push(
      compact({
        kind: 'regeneration',
        hitPoints: Number(regen[1]),
        timing: 'start-of-turn',
        condition: regen[2]?.trim(),
        suppressedBy: suppressed === null ? undefined : suppressed[1],
        suppressedByDamageTypes:
          typeList === null
            ? undefined
            : typeList[1]
                .split(/\s+or\s+/)
                .map((type) => type.trim())
                .filter((type) => SRD_5_1_DAMAGE_TYPES.has(type)),
      }),
    );
  }
  if (/^Multiattack\b/.test(name)) {
    // Either/or routines (Medusa) are preserved as option sets; the Hydra's
    // per-head count and the Violet Fungus's dice count are formulas.
    const eitherOr =
      /\bmakes either (one|two|three|four|five|six) melee attacks\b[^.]*?\bor (one|two|three|four|five|six) ranged attacks\b/.exec(
        text,
      );
    const perHead = /\bmakes as many (\w+) attacks as it has heads\b/.exec(
      text,
    );
    const diceCount = /\bmakes (\d+d\d+) [A-Za-z ]+ attacks\b/.exec(text);
    const count =
      /\bmakes (one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b[^.]*?\battacks?\b/.exec(
        text,
      );
    if (eitherOr !== null) {
      effects.push({
        kind: 'multiattack',
        options: [
          {
            attacks: NUMBER_WORDS.get(eitherOr[1].toLowerCase()) ?? 0,
            attackType: 'melee',
          },
          {
            attacks: NUMBER_WORDS.get(eitherOr[2].toLowerCase()) ?? 0,
            attackType: 'ranged',
          },
        ],
      });
    } else if (perHead !== null) {
      effects.push({
        kind: 'multiattack',
        attacksFormula: 'one-per-head',
        attackName: perHead[1],
      });
    } else if (diceCount !== null) {
      effects.push({ kind: 'multiattack', attacksDice: diceCount[1] });
    } else if (count !== null) {
      // A printed routine breakdown ("seven attacks: six with its
      // longswords and one with its tail") is part of the deterministic
      // contract and rides the total.
      const breakdown = [
        ...text.matchAll(
          /\b(one|two|three|four|five|six|seven|eight|nine|ten) with its ([\w ]+?)(?=,| and\b|\.|$)/g,
        ),
      ].map((part) => ({
        attacks: NUMBER_WORDS.get(part[1].toLowerCase()) ?? 0,
        attack: part[2].trim(),
      }));
      const attacks =
        NUMBER_WORDS.get(count[1].toLowerCase()) ?? Number(count[1]);
      // Emit the routine only when the parsed parts account for the whole
      // total; a partial capture (Behir's "one to constrict") would
      // misrepresent the routine as complete.
      const routineComplete =
        breakdown.length > 0 &&
        breakdown.reduce((sum, part) => sum + part.attacks, 0) === attacks;
      effects.push(
        compact({
          kind: 'multiattack',
          attacks,
          routine: routineComplete ? breakdown : undefined,
        }),
      );
    }
  }
  // Deterministic action economy and attack references
  // (eshyra-o9bd.18.7.9): bonus-action option sets, attack-or-ability
  // selections, legendary movement, and extra reactions.
  const bonusActionTake =
    /\bcan (?:take the (.+?) action as a bonus action|use a bonus action to take the (.+?) action)\b/.exec(
      text,
    );
  if (bonusActionTake !== null) {
    effects.push({
      kind: 'bonusAction',
      options: (bonusActionTake[1] ?? bonusActionTake[2])
        .split(/,\s*(?:or\s+)?|\s+or\s+/)
        .map((option) => option.trim().toLowerCase().replaceAll(' ', '-'))
        .filter((option) => option.length > 0),
    });
  }
  if (
    /\bAs a bonus action, the [\w'\u2019 ]+ can move up to its speed toward a hostile creature that it can see\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'bonusAction',
      options: ['move-up-to-speed-toward-hostile-creature'],
    });
  }
  const attackOrUse =
    /\bmakes one ([a-z ]+?) attack or (?:uses its ([A-Za-z' ]+?)|([a-z ]+?) attack)\.?$/.exec(
      text,
    );
  if (attackOrUse !== null) {
    effects.push(
      compact({
        kind: 'makeAttack',
        options: [
          attackOrUse[1].trim(),
          (attackOrUse[2] ?? attackOrUse[3])?.trim(),
        ].filter((option): option is string => option !== undefined),
      }),
    );
  }
  const attackWith =
    /\bmakes one attack with its ([a-z ]+?)(?: or uses its ([A-Za-z' ]+?))?\.?$/.exec(
      text,
    );
  if (attackWith !== null) {
    effects.push(
      compact({
        kind: 'makeAttack',
        attack: attackWith[1].trim(),
        orUses: attackWith[2]?.trim(),
      }),
    );
  }
  if (/^The [\w'\u2019 ]+ makes one unarmed strike\.$/.test(text)) {
    effects.push({ kind: 'makeAttack', attack: 'unarmed strike' });
  }
  if (/^The [\w'\u2019 ]+ casts a cantrip\.$/.test(text)) {
    effects.push({ kind: 'castSpell', spellLevel: 'cantrip' });
  }
  const moveUpTo =
    /^The [\w'\u2019 ]+ moves up to (half its speed|its speed)(?: without provoking opportunity attacks)?\.?$/.exec(
      text,
    );
  if (moveUpTo !== null) {
    effects.push(
      compact({
        kind: 'moveUpTo',
        amount: moveUpTo[1] === 'half its speed' ? 'half-speed' : 'speed',
        withoutOpportunityAttacks: /without provoking opportunity attacks/.test(
          text,
        )
          ? true
          : undefined,
      }),
    );
  }
  if (/\bcan take one reaction on every turn in a combat\b/.test(text)) {
    effects.push({ kind: 'extraReactions', perTurn: 1 });
  }
  if (
    /\bFor each head the [\w'\u2019 ]+ has beyond one, it gets an extra reaction that can be used only for opportunity attacks\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'extraReactions',
      formula: 'one-per-head-beyond-one',
      restrictedTo: 'opportunity-attacks',
    });
  }
  const healing =
    /\bregains (\d+) \((\d+d\d+(?:\s*[+\u2212-]\s*\d+)?)\) hit points\b/.exec(
      text,
    );
  if (healing !== null) {
    effects.push({
      kind: 'healing',
      average: Number(healing[1]),
      dice: normalizeDice(healing[2]),
    });
  }
  const breathes = /\bcan breathe (only )?([a-z]+(?:,? and [a-z]+)?)\b/.exec(
    text,
  );
  if (breathes !== null) {
    const environments = breathes[2]
      .split(/,? and /)
      .map((env) => (env === 'underwater' ? 'water' : env))
      .filter((env) => env === 'air' || env === 'water');
    if (environments.length > 0) {
      effects.push(
        compact({
          kind: 'breathes',
          environments,
          only: breathes[1] === undefined ? undefined : true,
        }),
      );
    }
  }
  const holdBreath = /\bcan hold its breath for (\d+) (minutes?|hours?)\b/.exec(
    text,
  );
  if (holdBreath !== null) {
    effects.push({
      kind: 'holdBreath',
      duration: `${holdBreath[1]} ${holdBreath[2]}`,
    });
  }
  const jump =
    /\blong jump is up to (\d+) feet and (?:its )?high jump is up to (\d+) feet, with or without a running start\b/.exec(
      text,
    );
  if (jump !== null) {
    effects.push({
      kind: 'jumpDistance',
      longJumpFeet: Number(jump[1]),
      highJumpFeet: Number(jump[2]),
      runningStartRequired: false,
    });
  }
  const check =
    /\bmakes an? (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) check\b/.exec(
      text,
    );
  if (check !== null) {
    effects.push({
      kind: 'makeAbilityCheck',
      ability: check[1].toLowerCase(),
      skill: check[2].toLowerCase().replaceAll(' ', '-'),
    });
  }
  const parry =
    /\badds (\d+) to its AC against one melee attack that would hit it\b/.exec(
      text,
    );
  if (parry !== null) {
    effects.push({
      kind: 'acBonus',
      amount: Number(parry[1]),
      scope: 'one-melee-attack-that-would-hit',
    });
  }
  if (/\b(?:Its|The [\w' ]+?['’]s) weapon attacks are magical\b/.test(text)) {
    effects.push({ kind: 'weaponAttacksMagical' });
  }
  if (
    /\bis immune to any spell or effect that would alter its form\b/.test(text)
  ) {
    effects.push({
      kind: 'immunity',
      to: 'form-altering-spells-and-effects',
    });
  }
  if (/\bis immune to (?:features|effects) that turn undead\b/.test(text)) {
    effects.push({ kind: 'immunity', to: 'turn-undead' });
  }
  if (/\bdeals double damage to objects and structures\b/.test(text)) {
    effects.push({
      kind: 'damageMultiplier',
      multiplier: 2,
      against: 'objects-and-structures',
    });
  }
  // Legendary-action references to a named attack ("The dragon makes a tail
  // attack.", "The aboleth makes one tail attack.").
  const namedAttack =
    /^The [\w' ]+ makes (?:one|a|an) ((?:[a-z]+ ){0,2}?)attack\.$/.exec(text);
  if (namedAttack !== null && namedAttack[1].trim().length > 0) {
    const attackName = namedAttack[1].trim();
    if (attackName !== 'melee' && attackName !== 'ranged') {
      effects.push({ kind: 'makeAttack', attack: attackName });
    }
  }
  // Movement traits (eshyra-o9bd.18.7.9).
  if (
    /\bcan climb difficult surfaces, including upside down on ceilings, without needing to make an ability check\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'climbWithoutCheck' });
  }
  if (/\bignores movement restrictions caused by webbing\b/.test(text)) {
    effects.push({ kind: 'ignoreMovementRestriction', source: 'webbing' });
  }
  if (
    /\bcan move across and climb icy surfaces without needing to make an ability check\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'climbWithoutCheck', surfaces: 'icy' });
  }
  if (
    // The SRD prints Ice Walk's clause with a typo ("extra moment"); both
    // spellings are matched so the difficult-terrain rule is preserved.
    /\bdifficult terrain composed of ice or snow doesn['\u2019]t cost it extra mo(?:ve)?ment\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'ignoreDifficultTerrain',
      terrain: ['ice', 'snow'],
    });
  }
  if (
    /\bdoesn['\u2019]t provoke opportunity attacks when it flies out of an enemy['\u2019]s reach\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'preventOpportunityAttacks',
      scope: 'flying-out-of-reach',
    });
  }
  const narrowSpace =
    /\bcan move through a space as narrow as (\d+) inch(?:es)? wide without squeezing\b/.exec(
      text,
    );
  if (narrowSpace !== null) {
    effects.push({
      kind: 'moveThroughNarrowSpaces',
      widthInches: Number(narrowSpace[1]),
    });
  }
  if (
    /\bcan burrow through nonmagical, unworked earth and stone\b/.test(text)
  ) {
    effects.push({ kind: 'earthGlide' });
  }
  const tunneler =
    /\bcan burrow through solid rock at half its burrow speed and leaves a (\d+)-foot-diameter tunnel\b/.exec(
      text,
    );
  if (tunneler !== null) {
    effects.push({
      kind: 'tunneler',
      solidRockBurrowSpeedMultiplier: 0.5,
      tunnelDiameterFeet: Number(tunneler[1]),
    });
  }
  const runningLeap =
    /\bWith a (\d+)-foot running start, the [\w'\u2019 ]+ can long jump up to (\d+) feet\b/.exec(
      text,
    );
  if (runningLeap !== null) {
    effects.push({
      kind: 'jumpDistance',
      longJumpFeet: Number(runningLeap[2]),
      runningStartFeet: Number(runningLeap[1]),
    });
  }
  const creatureTeleport =
    /\bmagically teleports?, along with any equipment it is wearing or carrying, up to (\d+) feet to an unoccupied space it can see\b/.exec(
      text,
    );
  if (creatureTeleport !== null) {
    effects.push({
      kind: 'teleport',
      distanceFeet: Number(creatureTeleport[1]),
    });
  }
  const treeStride =
    /\bcan use (\d+) feet of her movement to step magically into one living tree within her reach and emerge from a second living tree within (\d+) feet of the first\b/.exec(
      text,
    );
  if (treeStride !== null) {
    effects.push({
      kind: 'teleport',
      via: 'living-trees',
      distanceFeet: Number(treeStride[2]),
      movementCostFeet: Number(treeStride[1]),
    });
  }
  if (
    /\benters? the Ethereal Plane from the Material Plane, or vice versa\b/i.test(
      text,
    ) ||
    /\bshift from the Material Plane to the Ethereal Plane, or vice versa\b/i.test(
      text,
    )
  ) {
    effects.push({
      kind: 'planeShift',
      planes: ['material', 'ethereal'],
    });
  }
  // Light and senses (eshyra-o9bd.18.7.9). Raw extraction text can carry a
  // hyphen-space cluster ("10- foot") that output normalization later joins,
  // so the radius patterns tolerate it; "for/in an additional" both occur.
  const entryLight =
    /\bsheds bright light in a (\d+)-\s?foot radius and dim light (?:for|in) an additional (\d+) feet\b/.exec(
      text,
    );
  if (entryLight !== null) {
    effects.push(
      compact({
        kind: 'light',
        level: 'bright',
        radiusFeet: Number(entryLight[1]),
        dimAdditionalFeet: Number(entryLight[2]),
        // Ignited Illumination: the light exists only while ablaze.
        condition: /\bWhile ablaze\b/.test(text) ? 'while-ablaze' : undefined,
      }),
    );
  }
  // Ignited Illumination's ignite/extinguish toggle is a bonus action.
  if (
    /\bAs a bonus action, the [\w'’ ]+ can set itself ablaze or extinguish its flames\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'bonusAction',
      options: ['set-ablaze', 'extinguish-flames'],
    });
  }
  const variableLight =
    /\bsheds bright light in a (\d+)-\s?to (\d+)-\s?foot radius and dim light for an additional number of feet equal to the chosen radius\b/.exec(
      text,
    );
  if (variableLight !== null) {
    effects.push({
      kind: 'light',
      level: 'bright',
      radiusFeetMinimum: Number(variableLight[1]),
      radiusFeetMaximum: Number(variableLight[2]),
      dimAdditionalFeetEqualsRadius: true,
      variable: true,
    });
  }
  // Variable Illumination's radius change is a bonus action.
  if (/\bcan alter the radius as a bonus action\b/.test(text)) {
    effects.push({ kind: 'bonusAction', options: ['alter-light-radius'] });
  }
  if (
    /\bMagical darkness doesn['\u2019]t impede the [\w'\u2019 ]+ darkvision\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'seeInMagicalDarkness' });
  }
  const etherealSight = /\bcan see (\d+) feet into the Ethereal Plane\b/.exec(
    text,
  );
  if (etherealSight !== null) {
    effects.push({
      kind: 'sense',
      sense: 'ethereal-sight',
      rangeFeet: Number(etherealSight[1]),
    });
  }
  const senseMagic = /\bsenses magic within (\d+) feet of it at will\b/.exec(
    text,
  );
  if (senseMagic !== null) {
    effects.push({
      kind: 'sense',
      sense: 'detect-magic',
      rangeFeet: Number(senseMagic[1]),
    });
  }
  const scentPinpoint =
    /\bcan pinpoint, by scent, the location of ([a-z, ]+?(?:, such as [a-z, ]+)?) within (\d+) feet\b/.exec(
      text,
    );
  if (scentPinpoint !== null) {
    effects.push({
      kind: 'sense',
      sense: 'scent-pinpoint',
      detects: scentPinpoint[1].trim(),
      rangeFeet: Number(scentPinpoint[2]),
    });
  }
  if (
    /\bWhile in contact with a web, the [\w'\u2019 ]+ knows the exact location of any other creature in contact with the same web\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'sense', sense: 'web-sense' });
  }
  if (/^The [\w'\u2019 ]+ knows if it hears a lie\.$/.test(text)) {
    effects.push({ kind: 'sense', sense: 'detect-lies' });
  }
  // Damage and defense traits (eshyra-o9bd.18.7.9).
  if (
    /\bA melee weapon deals one extra die of its damage when the [\w'\u2019 ]+ hits with it\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'extraWeaponDamageDie', extraDice: 1 });
  }
  if (
    /\btakes only half the damage dealt to it \(rounded down\), and (?:that|the) creature takes the other half\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'damageTransfer', portion: 'half', rounding: 'down' });
  }
  // Surprise Attack (bugbear, doppelganger): flat extra damage dice on a
  // successful surprise hit during the first round of combat.
  const surpriseAttackExtraDamage =
    /\bIf the [\w'’ ]+ surprises a creature and hits it with an attack during the first round of combat, the target takes an extra (\d+) \((\d+d\d+)\) damage from the attack\b/.exec(
      text,
    );
  if (surpriseAttackExtraDamage !== null) {
    effects.push(
      compact({
        kind: 'extraDamage',
        dice: surpriseAttackExtraDamage[2],
        average: Number(surpriseAttackExtraDamage[1]),
        trigger: genericTriggerText,
      }),
    );
    suppressGenericTrigger = true;
  }
  // Rider extra damage (fable:F3): "takes/deals an extra N (XdY)[ type]
  // damage" on a hit (Charge, Heated/Hellish Weapons, Sneak Attack, Martial
  // Advantage, Divine Eminence). The type is kept only when printed. The
  // trigger is the verbatim generic trigger clause when one exists (the
  // Charge/azer form, which also suppresses the bare marker), otherwise the
  // verbatim rider sentence.
  if (surpriseAttackExtraDamage === null) {
    const rider =
      /\b(?:takes|deals?|deal) an extra (\d+) \((\d+d\d+)\)(?: (\w+))? damage\b/.exec(
        text,
      );
    if (rider !== null) {
      const sentence = text
        .split(/(?<=[.!?])\s+/)
        .find((candidate) => candidate.includes(rider[0]));
      const trigger =
        genericTriggerText ?? sentence?.replace(/[.!?]+$/, '').trim();
      const type =
        rider[3] !== undefined && SRD_5_1_DAMAGE_TYPES.has(rider[3])
          ? rider[3]
          : undefined;
      effects.push(
        compact({
          kind: 'extraDamage',
          dice: rider[2],
          average: Number(rider[1]),
          type,
          frequency:
            /\bOnce per turn\b/.test(text) || /\(1\/Turn\)/.test(name)
              ? 'once-per-turn'
              : undefined,
          trigger,
        }),
      );
      if (genericTriggerText !== undefined) {
        suppressGenericTrigger = true;
      }
    }
  }
  // Infernal wound (bearded/horned devil): the source says the target loses
  // N hit points each turn, which is hit-point loss, not damage, so resistances
  // do not apply and it is not modeled as recurringDamage. Both entries print
  // two termination routes (an action with a DC 12 Wisdom (Medicine) check to
  // stanch the wound, and magical healing); they are kept verbatim as endsWhen.
  // A wound whose termination sentences are missing fails closed.
  const infernalWound =
    /\blose (\d+) \((\d+d\d+)\) hit points at the start of each of its turns due to an infernal wound\b/.exec(
      text,
    );
  if (infernalWound !== null) {
    const termination =
      /\bAny creature can take an action to stanch the wound with a successful DC \d+ Wisdom \(Medicine\) check\. The wound also closes if the target receives magical healing\./.exec(
        text,
      );
    if (termination === null) {
      throw new Error(
        `infernal wound without its printed termination routes: ${JSON.stringify(name)}`,
      );
    }
    effects.push(
      compact({
        kind: 'recurringHitPointLoss',
        dice: infernalWound[2],
        average: Number(infernalWound[1]),
        trigger: 'start of each of its turns',
        endsWhen: termination[0],
      }),
    );
  }
  // Freeze (water elemental): deterministic speed reduction on taking cold
  // damage, expiring at the end of its next turn.
  const coldFreeze =
    /\bIf the [\w'’ ]+ takes cold damage, it partially freezes; its speed is reduced by (\d+) feet until the end of its next turn\b/.exec(
      text,
    );
  if (coldFreeze !== null) {
    effects.push(
      compact({
        kind: 'movementRestriction',
        restriction: `speed-reduced-by-${coldFreeze[1]}-feet`,
        endsBy: 'end-of-next-turn',
        trigger: genericTriggerText,
      }),
    );
    suppressGenericTrigger = true;
  }
  // Shield guardian Bound: ranged half-damage transfer from the amulet's
  // wearer, plus always-known amulet direction/distance.
  const boundTransfer =
    /\bIf the [\w'’ ]+ is within (\d+) feet of the amulet['’]s wearer, half of any damage the wearer takes \(rounded up\) is transferred to the [\w'’ ]+\b/.exec(
      text,
    );
  if (boundTransfer !== null) {
    effects.push({
      kind: 'damageTransfer',
      portion: 'half',
      rounding: 'up',
      from: 'amulet-wearer',
      rangeFeet: Number(boundTransfer[1]),
    });
  }
  if (/\bknows the distance and direction to the amulet\b/.test(text)) {
    effects.push({ kind: 'sense', sense: 'bound-amulet-location' });
  }
  const runningWater =
    /\btakes (\d+) ([a-z]+) damage (?:when|if) it ends its turn in running water\b/.exec(
      text,
    );
  if (runningWater !== null && SRD_5_1_DAMAGE_TYPES.has(runningWater[2])) {
    effects.push({
      kind: 'recurringDamage',
      amount: Number(runningWater[1]),
      type: runningWater[2],
      trigger: 'ends-turn-in-running-water',
    });
  }
  const waterSusceptibility =
    /\bFor every (\d+) feet the [\w'\u2019 ]+ moves in water, or for every gallon of water splashed on it, it takes (\d+) ([a-z]+) damage\b/.exec(
      text,
    );
  if (
    waterSusceptibility !== null &&
    SRD_5_1_DAMAGE_TYPES.has(waterSusceptibility[3])
  ) {
    effects.push({
      kind: 'recurringDamage',
      amount: Number(waterSusceptibility[2]),
      type: waterSusceptibility[3],
      trigger: `every ${waterSusceptibility[1]} feet moved in water or gallon of water splashed on it`,
    });
  }
  const corrosion =
    /\bthe weapon takes a permanent and cumulative [\u2212\u2013-](\d+) penalty to damage rolls\. If its penalty drops to [\u2212\u2013-](\d+), the weapon is destroyed\b/.exec(
      text,
    );
  if (corrosion !== null) {
    effects.push(
      compact({
        kind: 'weaponCorrosion',
        penaltyPerHit: -Number(corrosion[1]),
        destroyedAtPenalty: -Number(corrosion[2]),
        // "Nonmagical ammunition made of metal that hits … is destroyed
        // after dealing damage." rides the same corrosion trait.
        ammunitionDestroyedOnHit:
          /\bammunition made of metal that hits the [\w'’ ]+ is destroyed after dealing damage\b/.test(
            text,
          )
            ? true
            : undefined,
      }),
    );
  }
  const reflect =
    /\broll a d6\. On a 1 to (\d+), the [\w'\u2019 ]+ is unaffected\. On a (\d+), the [\w'\u2019 ]+ is unaffected,? and the effect is reflected\b/.exec(
      text,
    );
  if (reflect !== null) {
    effects.push({
      kind: 'spellReflection',
      roll: 'd6',
      unaffectedOnMaximum: Number(reflect[1]),
      reflectedOn: Number(reflect[2]),
    });
  }
  const rejuvenationHours =
    /\bgains a new body in (\d+) hours if its heart is intact\b/.exec(text);
  if (rejuvenationHours !== null) {
    effects.push({
      kind: 'rejuvenation',
      afterHours: Number(rejuvenationHours[1]),
      condition: 'heart-intact',
    });
  }
  const rejuvenationDice =
    /\bcomes back to life with all its hit points in (\d+d\d+) days\b/.exec(
      text,
    );
  if (rejuvenationDice !== null) {
    effects.push({
      kind: 'rejuvenation',
      afterDaysDice: rejuvenationDice[1],
    });
  }
  // Naga Rejuvenation (guardian naga, spirit naga): dies-then-returns
  // wording distinct from the mummy lord's "comes back to life" phrasing,
  // with the wish-spell suppression clause captured as the condition
  // (eshyra-o9bd.18.7.9 residual membership correction).
  const rejuvenationOnDeathDice =
    /\bIf it dies, the [\w'’ ]+ returns to life in (\d+d\d+) days and regains all its hit points\b/.exec(
      text,
    );
  if (rejuvenationOnDeathDice !== null) {
    effects.push(
      compact({
        kind: 'rejuvenation',
        afterDaysDice: rejuvenationOnDeathDice[1],
        condition:
          /\bOnly a wish spell can prevent this trait from functioning\b/.test(
            text,
          )
            ? 'no-wish-spell-cast-to-prevent-it'
            : undefined,
      }),
    );
    // "If it dies" is inherent to the `rejuvenation` kind itself (it is
    // always a dies-then-returns effect); the generic trailing marker would
    // add no information beyond what afterDaysDice/condition already carry
    // (eshyra-o9bd.18.7.9 §2), so it is suppressed rather than left
    // ambiguously dangling.
    suppressGenericTrigger = true;
  }
  // Lich Rejuvenation: phylactery-conditioned new-body clause.
  const rejuvenationPhylactery =
    /\bIf it has a phylactery, a destroyed [\w'’ ]+ gains a new body in (\d+d\d+) days\b/.exec(
      text,
    );
  if (rejuvenationPhylactery !== null) {
    effects.push({
      kind: 'rejuvenation',
      afterDaysDice: rejuvenationPhylactery[1],
      condition: 'has-a-phylactery',
    });
    // "If it has a phylactery" duplicates the `condition` field above
    // verbatim; the generic trailing marker adds nothing (eshyra-o9bd.18.7.9
    // §2), so it is suppressed rather than left ambiguously dangling.
    suppressGenericTrigger = true;
  }
  if (
    /\bcan grant resistance to fire damage to anyone riding it\b/.test(text)
  ) {
    effects.push({
      kind: 'damageResistance',
      types: ['fire'],
      target: 'rider',
    });
  }
  if (
    /\bThe swarm can occupy another creature['\u2019]s space and vice versa\b/.test(
      text,
    )
  ) {
    effects.push(
      compact({
        kind: 'swarm',
        canOccupyOtherCreaturesSpace: true,
        cannotRegainHitPoints:
          /\bcan['\u2019]t regain hit points or gain temporary hit points\b/.test(
            text,
          )
            ? true
            : undefined,
        cannotGainTemporaryHitPoints:
          /\bcan['\u2019]t regain hit points or gain temporary hit points\b/.test(
            text,
          )
            ? true
            : undefined,
      }),
    );
  }
  const appendage =
    /\bEach (\w+) can be attacked \(AC (\d+); (\d+) hit points?; immunity to ([a-z, ]+? damage)\)/.exec(
      text,
    );
  if (appendage !== null) {
    // Roper tendrils: the maximum count, the action-cost break check, and
    // the next-turn regrowth are all deterministic clauses of the trait.
    const appendageCount =
      /\bcan have up to (one|two|three|four|five|six|seven|eight|nine|ten) (\w+?)s? at a time\b/.exec(
        text,
      );
    const breakCheck =
      /\bcan also be broken if a creature takes an action and succeeds on a DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) check against it\b/.exec(
        text,
      );
    effects.push(
      compact({
        kind: 'attackableAppendage',
        appendage: appendage[1],
        ac: Number(appendage[2]),
        hitPoints: Number(appendage[3]),
        immunities: appendage[4],
        maximumCount:
          appendageCount === null
            ? undefined
            : NUMBER_WORDS.get(appendageCount[1].toLowerCase()),
        breakDc: breakCheck === null ? undefined : Number(breakCheck[1]),
        breakAbility:
          breakCheck === null ? undefined : breakCheck[2].toLowerCase(),
        regrowsNextTurn:
          /\bcan extrude a replacement \w+ on its next turn\b/.test(text)
            ? true
            : undefined,
      }),
    );
  }
  const spotDc =
    /\btakes a successful DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) check to spot\b/.exec(
      text,
    );
  if (spotDc !== null) {
    effects.push({
      kind: 'hiddenFromView',
      spotDc: Number(spotDc[1]),
      ability: spotDc[2].toLowerCase(),
      skill: spotDc[3].toLowerCase().replaceAll(' ', '-'),
    });
  }
  const falseAppearance =
    /\bWhile the [\w'\u2019 -]+ remains ([^,]+), it is indistinguishable from ([^.]+)\./.exec(
      text,
    );
  if (falseAppearance !== null) {
    const whileCondition = falseAppearance[1].replaceAll('\u2019', "'");
    effects.push({
      kind: 'falseAppearance',
      while: name.includes('Object Form Only')
        ? `in object form and ${whileCondition}`
        : whileCondition,
      indistinguishableFrom: falseAppearance[2].replaceAll('\u2019', "'"),
    });
  }
  if (
    name === 'Telepathic Bond' &&
    /\bWhile the homunculus is on the same plane of existence as its master\b/.test(
      text,
    ) &&
    /\bit can magically convey what it senses to its master, and the two can communicate telepathically\b/.test(
      text,
    )
  ) {
    effects.push(
      {
        kind: 'telepathy',
        samePlaneOnly: true,
        audience: 'master',
      },
      {
        kind: 'senseSharing',
        source: 'homunculus',
        recipient: 'master',
        senses: 'what it senses',
        condition: 'same plane of existence',
      },
    );
  }
  if (
    name === 'Limited Telepathy' &&
    /\bThe otyugh can magically transmit simple messages and images to any creature within 120 feet of it that can understand a language\b/.test(
      text,
    )
  ) {
    effects.push(
      compact({
        kind: 'telepathy',
        rangeFeet: 120,
        requiresLanguage: true,
        oneWay:
          /\bThis form of telepathy doesn['\u2019]t allow the receiving creature to telepathically respond\b/.test(
            text,
          )
            ? true
            : undefined,
        content: ['simple-messages', 'images'],
      }),
    );
  }
  if (
    name === 'Limited Telepathy' &&
    /\bThe pseudodragon can magically communicate simple ideas, emotions, and images telepathically with any creature within 100 feet of it that can understand a language\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'telepathy',
      rangeFeet: 100,
      requiresLanguage: true,
      content: ['simple-ideas', 'emotions', 'images'],
    });
  }
  if (
    name === 'Shark Telepathy' &&
    /\bThe sahuagin can magically command any shark within 120 feet of it, using a limited telepathy\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'telepathy',
      rangeFeet: 120,
      audience: 'sharks',
      commands: true,
    });
  }
  if (
    name === 'Speak with Beasts and Plants' &&
    /\bThe dryad can communicate with beasts and plants as if they shared a language\b/.test(
      text,
    )
  ) {
    effects.push({ kind: 'communication', with: ['beasts', 'plants'] });
  }
  if (
    name === 'Probing Telepathy' &&
    /\bIf a creature communicates telepathically with the aboleth, the aboleth learns the creature['\u2019]s greatest desires if the aboleth can see the creature\b/.test(
      text,
    )
  ) {
    suppressGenericTrigger = true;
    effects.push({
      kind: 'triggeredEffect',
      trigger: 'a creature communicates telepathically with the aboleth',
      result: "the aboleth learns the creature's greatest desires",
      condition: 'aboleth can see the creature',
    });
  }
  if (
    name === 'Faultless Tracker' &&
    /\bThe stalker knows the direction and distance to its quarry as long as the two of them are on the same plane of existence\b/.test(
      text,
    ) &&
    /\bThe stalker also knows the location of its summoner\b/.test(text)
  ) {
    effects.push(
      {
        kind: 'locationKnowledge',
        knows: ['direction', 'distance'],
        of: 'designated quarry',
        condition: 'same plane of existence',
      },
      {
        kind: 'locationKnowledge',
        knows: ['location'],
        of: 'summoner',
      },
    );
  }
  if (
    name === 'Labyrinthine Recall' &&
    /\bThe minotaur can perfectly recall any path it has traveled\b/.test(text)
  ) {
    effects.push({
      kind: 'pathMemory',
      scope: 'any-previously-traveled-path',
      recall: 'perfect',
    });
  }
  if (
    name === 'Wakeful' &&
    (/\bWhile the hydra sleeps, at least one of its heads is awake\b/.test(
      text,
    ) ||
      /\bWhen one of the ettin['\u2019]s heads is asleep, its other head is awake\b/.test(
        text,
      ))
  ) {
    suppressGenericTrigger = true;
    effects.push({
      kind: 'sleepException',
      detail: text.replace(/\.$/, '').replaceAll('\u2019', "'"),
    });
  }
  // Transparent's second deterministic clause: entering the unseen cube's
  // space grants it surprise.
  if (
    /\bA creature that tries to enter the [\w'’ ]+ space while unaware of the [\w'’ ]+ is surprised by the [\w'’ ]+\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'triggeredEffect',
      trigger: 'a creature enters its space while unaware of it',
      result: 'that creature is surprised',
    });
  }
  // Illusory Appearance: bonus-action dismissal plus an action-cost
  // inspection check with a fixed discern DC.
  const illusionDiscern =
    /\bmust take an action to visually inspect the illusion and succeed on a DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) check to discern\b/.exec(
      text,
    );
  if (illusionDiscern !== null) {
    effects.push(
      compact({
        kind: 'illusoryDisguise',
        discernDc: Number(illusionDiscern[1]),
        ability: illusionDiscern[2].toLowerCase(),
        skill: illusionDiscern[3].toLowerCase().replaceAll(' ', '-'),
        inspectionCost: 'action',
        endCost:
          /\b(?:illusion|effect) ends if the [\w'’ ]+ takes a bonus action to end it\b/.test(
            text,
          )
            ? 'bonus-action'
            : undefined,
      }),
    );
  }
  const mimicry =
    /\bcan tell they are imitations with a successful DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) check\b/.exec(
      text,
    );
  if (mimicry !== null) {
    effects.push({
      kind: 'mimicry',
      discernDc: Number(mimicry[1]),
      ability: mimicry[2].toLowerCase(),
      skill: mimicry[3].toLowerCase().replaceAll(' ', '-'),
    });
  }
  if (
    /\bhas twenty-four tail spikes\. Used spikes regrow when the [\w'\u2019 ]+ finishes a long rest\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'limitedAmmunition',
      count: 24,
      replenish: 'long-rest',
    });
  }
  const carrySize =
    /\bis considered to be a (Large|Huge|Gargantuan) animal for the purpose of determining its carrying capacity\b/.exec(
      text,
    );
  if (carrySize !== null) {
    effects.push({
      kind: 'carryingCapacitySize',
      size: carrySize[1].toLowerCase(),
    });
  }
  const spellStoring =
    /\bcause the [\w'\u2019 ]+ to store one spell of (\d+)(?:st|nd|rd|th) level or lower\b/.exec(
      text,
    );
  if (spellStoring !== null) {
    effects.push(
      compact({
        kind: 'spellStoring',
        maximumSpellLevel: Number(spellStoring[1]),
        // "When the spell is cast or a new spell is stored, any previously
        // stored spell is lost." — a single stored spell at a time.
        capacity: /\bany previously stored spell is lost\b/.test(text)
          ? 1
          : undefined,
      }),
    );
  }
  const mindImmunity =
    /\bis immune to (scrying and to any effect that would sense its emotions[^.]*|any effect that would sense its emotions or read its thoughts[^.]*)\./.exec(
      text,
    );
  if (mindImmunity !== null) {
    effects.push({
      kind: 'immunity',
      to: mindImmunity[1].trim(),
    });
  }
  // Inscrutable's second deterministic clause: Insight checks against the
  // sphinx's intentions or sincerity have disadvantage.
  const insightDisadvantage =
    /\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) checks made to ascertain the [\w'’ ]+ intentions or sincerity have disadvantage\b/.exec(
      text,
    );
  if (insightDisadvantage !== null) {
    effects.push({
      kind: 'abilityCheckModifier',
      mode: 'disadvantage',
      ability: insightDisadvantage[1].toLowerCase(),
      skill: insightDisadvantage[2].toLowerCase().replaceAll(' ', '-'),
      subject: 'checks-against-it',
      condition: 'made to ascertain its intentions or sincerity',
    });
  }
  // Air Form / Water Form: the elemental can end its move inside a hostile
  // creature's space.
  if (/\bcan enter a hostile creature['’]s space and stop there\b/.test(text)) {
    effects.push({ kind: 'enterHostileSpace' });
  }
  // Read Thoughts: a ranged surface-thought sense plus concentration-gated
  // social-check advantage against the read target.
  const readThoughts =
    /\bmagically reads the surface thoughts of one creature within (\d+) feet of it\b/.exec(
      text,
    );
  if (readThoughts !== null) {
    effects.push({
      kind: 'sense',
      sense: 'read-surface-thoughts',
      rangeFeet: Number(readThoughts[1]),
    });
    const socialAdvantage =
      /\bhas advantage on Wisdom \(Insight\) and Charisma \(([A-Za-z, ]+?)(?:, and ([A-Za-z]+))?\) checks against the target\b/.exec(
        text,
      );
    if (socialAdvantage !== null) {
      const charismaSkills = [
        ...socialAdvantage[1].split(/,\s*/),
        ...(socialAdvantage[2] === undefined ? [] : [socialAdvantage[2]]),
      ]
        .map((skill) => skill.trim().toLowerCase())
        .filter((skill) => skill.length > 0);
      effects.push({
        kind: 'abilityCheckModifier',
        mode: 'advantage',
        ability: 'wisdom',
        skill: 'insight',
        condition: 'while reading the target’s mind',
      });
      for (const skill of charismaSkills) {
        effects.push({
          kind: 'abilityCheckModifier',
          mode: 'advantage',
          ability: 'charisma',
          skill,
          condition: 'while reading the target’s mind',
        });
      }
    }
  }
  // Solar Flying Sword: the hovering weapon's command economy is fixed —
  // a bonus action to fly up to 50 feet and attack or return.
  const hoveringWeapon =
    /\breleases its (\w+) to hover magically in an unoccupied space within (\d+) feet of it\b[\s\S]*?\bcan mentally command it as a bonus action to fly up to (\d+) feet and either make one attack against a target or return to the [\w'’ ]+ hands\b/.exec(
      text,
    );
  if (hoveringWeapon !== null) {
    effects.push({
      kind: 'hoveringWeapon',
      weapon: hoveringWeapon[1],
      releaseRangeFeet: Number(hoveringWeapon[2]),
      commandCost: 'bonus-action',
      commandFlyFeet: Number(hoveringWeapon[3]),
      commandOptions: ['make-one-attack', 'return-to-hand'],
    });
  }
  // Vampire Forbiddance: a deterministic movement prohibition.
  if (
    /\bcan['’]t enter a residence without an invitation from one of the occupants\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'movementRestriction',
      restriction: 'cannot-enter-residence-without-invitation',
    });
  }
  // Will-o'-wisp Ephemeral: a deterministic equipment prohibition.
  if (/\bcan['’]t wear or carry anything\b/.test(text)) {
    effects.push({ kind: 'cannotWearOrCarry' });
  }
  // Wraith Create Specter: typed summon with range, target constraints, and
  // the control cap.
  const createSpecter =
    /\btargets a humanoid within (\d+) feet of it that has been dead for no longer than (\d+) minutes? and died violently\b[\s\S]*?\brises as a (\w+)\b/.exec(
      text,
    );
  if (createSpecter !== null) {
    const controlCap =
      /\bcan have no more than (one|two|three|four|five|six|seven|eight|nine|ten) \w+s? under its control at one time\b/.exec(
        text,
      );
    effects.push(
      compact({
        kind: 'summonCreature',
        creature: createSpecter[3],
        rangeFeet: Number(createSpecter[1]),
        target: `humanoid dead no longer than ${createSpecter[2]} minute${createSpecter[2] === '1' ? '' : 's'} that died violently`,
        maximumControlled:
          controlCap === null
            ? undefined
            : NUMBER_WORDS.get(controlCap[1].toLowerCase()),
      }),
    );
  }
  // Triggered marker: the entry activates on a stated trigger rather than by
  // spending an action. Captures the trigger clause verbatim. Suppressed for
  // Legendary Resistance, whose trigger is already the typed effect itself,
  // and for entries whose specific typed effect above already carries this
  // same trigger directly (`suppressGenericTrigger`) — leaving both would
  // duplicate the trigger ambiguously disconnected from its effect
  // (eshyra-o9bd.18.7.9 §2).
  if (
    !suppressGenericTrigger &&
    !effects.some((effect) => effect.kind === 'legendaryResistance') &&
    genericTriggerMatch !== null
  ) {
    effects.push({
      kind: 'triggeredEffect',
      trigger: genericTriggerText,
    });
  }
  return effects;
}

const CREATURE_SAVE_CLAUSE_RE = /\bDC\s+\d+\s+[A-Z][a-z]+\s+saving throw\b/g;

/**
 * Every printed save of a creature entry, in source order (opus:F-32). An
 * entry printing one save clause keeps the single-save projection unchanged.
 * An entry printing two or more clauses projects each clause with its own
 * DC/ability. A success-branch sentence belongs to the clause whose DC it
 * shares a sentence with; a success-branch sentence naming no DC (air
 * elemental's "If the saving throw is successful, ...") belongs to the first
 * clause, as the census (halfDamageSuccessCensus) already attributes it.
 */
function parseCreatureEntrySaves(text: string): Mechanics[] | undefined {
  const starts = [...text.matchAll(CREATURE_SAVE_CLAUSE_RE)].map(
    (match) => match.index,
  );
  if (starts.length < 2) {
    const save = parseSaveWithSuccessBranch(text);
    return save === undefined ? undefined : [save];
  }
  const saves = starts.map((start, i) =>
    parseSave(text.slice(start, starts[i + 1] ?? text.length)),
  );
  const halved = starts.map(() => false);
  for (const sentence of text.matchAll(/[^.!?]+[.!?]+|[^.!?]+$/g)) {
    const sentenceStart = sentence.index;
    const sentenceText = sentence[0];
    const owned = starts.findIndex(
      (start) =>
        start >= sentenceStart && start < sentenceStart + sentenceText.length,
    );
    const owner = owned === -1 ? 0 : owned;
    if (hasHalfDamageOnSuccess(sentenceText)) halved[owner] = true;
  }
  return saves.map((save, i) => {
    if (save === undefined) {
      throw new Error(`creature save clause ${i} did not parse`);
    }
    return halved[i] ? { ...save, damageOnSuccess: 'half' } : save;
  });
}

export function deriveCreatureEntryMechanics(
  name: string,
  text: string,
  resolveSpellRef?: SpellRefResolver,
): Mechanics {
  const attack = parseAttack(text);
  // Multi-save entries keep one typed save per printed clause (opus:F-32).
  // Damage printed outside an alternative-bearing attack's Hit clause belongs
  // to its save (PR #646); that routing is defined for a single save only, so
  // an alternative-bearing attack with several saves fails closed.
  const parsedSaves = parseCreatureEntrySaves(text);
  if (
    attack?.alternatives !== undefined &&
    parsedSaves !== undefined &&
    parsedSaves.length > 1
  ) {
    throw new Error(
      `alternative-bearing attack with ${parsedSaves.length} saves has no defined save-damage routing: ${JSON.stringify(name)}`,
    );
  }
  const saves =
    parsedSaves === undefined
      ? undefined
      : parsedSaves.length === 1
        ? [projectSaveDamage(parsedSaves[0], text, attack) as Mechanics]
        : parsedSaves;
  const effects = parseCreatureEntryEffects(name, text);
  return compact({
    attacks: attack === undefined ? undefined : [attack],
    recharge: parseRecharge(name),
    usage: parseUsage(name),
    saves,
    damage: projectEntryDamage(text, attack),
    conditions: parseConditions(text),
    effects: effects.length > 0 ? effects : undefined,
    spellcasting: parseCreatureSpellcasting(name, text, resolveSpellRef),
  });
}

/**
 * Project structured spell grants from feature prose. Fail-closed: the loose
 * "you learn/can cast/know the X spell" capture is only kept when `resolve`
 * maps the captured fragment to a real `spell:<slug>` ref. Without a resolver
 * (focused fixtures, non-spell-bearing records) no grants are emitted, so a
 * mechanics-looking field never carries unvalidated natural-language residue
 * (eshyra-vk23.1).
 */
function deriveSpellGrants(
  text: string,
  resolve: SpellGrantResolver | undefined,
): readonly Mechanics[] | undefined {
  if (resolve === undefined) return undefined;
  const grants: Mechanics[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(
    /\byou (?:learn|can cast|know) (?:the )?([a-z][a-z' -]+?) spell\b/gi,
  )) {
    const ref = resolve(match[1]);
    if (ref !== undefined && !seen.has(ref)) {
      seen.add(ref);
      grants.push({ spell: ref });
    }
  }
  return grants.length > 0 ? grants : undefined;
}

/**
 * Feature/trait runtime-effect grammars (eshyra-o9bd.18.7.5). Anchored to the
 * SRD's class-feature and racial-trait phrasings; shared modifier scanning
 * comes from `parseModifierEffects`. Replaces the earlier keyword-presence
 * markers (bare `advantage`/`resistance`/`proficiency`), which fired on any
 * mention and carried no semantics.
 */
function parseFeatureEffects(text: string): readonly Mechanics[] {
  const effects: Mechanics[] = [...parseModifierEffects(text)];
  const acFormula =
    /\b(?:AC|Armor Class) equals (\d+) \+ your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier(?: \+ your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier)?(?: \+ your shield['\u2019]s AC bonus)?/i.exec(
      text,
    );
  if (acFormula !== null) {
    effects.push(
      compact({
        kind: 'acFormula',
        base: Number(acFormula[1]),
        abilities: [
          acFormula[2].toLowerCase(),
          ...(acFormula[3] === undefined ? [] : [acFormula[3].toLowerCase()]),
        ],
        // Shield eligibility is stated either inside the formula ("+ your
        // shield's AC bonus") or as its own sentence (Barbarian Unarmored
        // Defense: "You can use a shield and still gain this benefit.").
        allowsShield:
          /\+ your shield['\u2019]s AC bonus/i.test(text) ||
          /\bYou can use a shield and still gain this benefit\b/i.test(text)
            ? true
            : undefined,
      }),
    );
  }
  const extraAttack = /\battack (twice|three times|four times)\b/i.exec(text);
  if (extraAttack !== null) {
    const attacks =
      extraAttack[1] === 'twice' ? 2 : extraAttack[1] === 'three times' ? 3 : 4;
    // The Fighter's tiers: "The number of attacks increases to three when
    // you reach 11th level in this class and to four when you reach 20th
    // level in this class." Every printed tier is preserved.
    const increases = [
      ...text.matchAll(
        /\bto (two|three|four) when you reach (\d+)(?:st|nd|rd|th) level\b/gi,
      ),
    ].map((tier) => ({
      level: Number(tier[2]),
      attacks: NUMBER_WORDS.get(tier[1].toLowerCase()) ?? 0,
    }));
    effects.push(
      compact({
        kind: 'extraAttack',
        attacks,
        increases: increases.length > 0 ? increases : undefined,
      }),
    );
  }
  const critical =
    /\bcritical hit on a roll of (\d+)(?:[-\u2013]20| or 20)\b/i.exec(text);
  if (critical !== null) {
    effects.push({ kind: 'criticalRange', minimumRoll: Number(critical[1]) });
  }
  if (
    /\binstead take no damage if you succeed on the saving throw, and only half damage if you fail\b/i.test(
      text,
    )
  ) {
    effects.push({ kind: 'evasion' });
  }
  const resistance =
    /\b(?:you (?:have|gain)|gains?) resistance (?:to|against) ([a-z]+(?:(?:,| and|, and) [a-z]+)*) damage\b/i.exec(
      text,
    );
  if (resistance !== null) {
    const types = resistance[1]
      .toLowerCase()
      .split(/,\s*(?:and\s+)?|\s+and\s+/)
      .map((type) => type.trim())
      .filter((type) => SRD_5_1_DAMAGE_TYPES.has(type));
    if (types.length > 0) {
      effects.push({ kind: 'damageResistance', types });
    }
  }
  if (
    /\bresistance to the damage type associated with your draconic ancestry\b/i.test(
      text,
    )
  ) {
    effects.push({ kind: 'damageResistance', typeFrom: 'draconic-ancestry' });
  }
  // Conditional double-proficiency clauses (Stonecunning, the Rock Gnome's
  // Artificer's Lore): "Whenever you make an Intelligence (History) check
  // related to …, you are considered proficient in the History skill and
  // add double your proficiency bonus …". The executable rule is projected
  // structurally — a scoped proficiency grant plus a scoped expertise —
  // never embedded inside a free-text grant string.
  const conditionalExpertise =
    /\bWhenever you make an? (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) check (.*?), you (?:are considered proficient in ([^.]*?) and )?(?:can )?add (?:double|twice) your proficiency bonus\b/.exec(
      text,
    );
  if (conditionalExpertise !== null) {
    if (conditionalExpertise[4] !== undefined) {
      effects.push({
        kind: 'proficiency',
        grant: conditionalExpertise[4].trim(),
        condition: conditionalExpertise[3].trim(),
      });
    }
    effects.push({
      kind: 'expertise',
      ability: conditionalExpertise[1].toLowerCase(),
      skill: conditionalExpertise[2].toLowerCase().replaceAll(' ', '-'),
      condition: conditionalExpertise[3].trim(),
    });
  }
  // Typed proficiency grants ("You have proficiency with the battleaxe, …",
  // "You gain proficiency in the Intimidation skill"). The grant clause is
  // kept verbatim — item/skill vocabularies live in the equipment/skill
  // records. The considered-proficient form is owned by the conditional
  // double-proficiency grammar above.
  const proficiency =
    conditionalExpertise === null
      ? /\b[Yy]ou (?:have|gain) proficiency (with|in) ([^.]+)\.|\b[Yy]ou are considered proficient in ([^.]+)\./.exec(
          text,
        )
      : /\b[Yy]ou (?:have|gain) proficiency (with|in) ([^.]+)\./.exec(text);
  if (proficiency !== null) {
    const grant = (proficiency[2] ?? proficiency[3]).trim();
    effects.push({
      kind: 'proficiency',
      grant,
      ...typeProficiencyGrant(grant),
    });
  }
  // "resistance to all damage but force damage" (Empty Body) is NOT all-damage
  // resistance: the existing `types: 'all'` shape has no exception field, so a
  // following exception omits the effect (eshyra-o9bd.16.7.1, L1-F4).
  if (
    /\bresistance to all damage\b(?!\s+(?:but|except|other than|apart from|aside from)\b)/.test(
      text,
    )
  ) {
    effects.push({ kind: 'damageResistance', types: 'all' });
  }
  const immunity = /\b(?:you are|makes you) immune to ([a-z ]+?)[.,]/.exec(
    text,
  );
  if (immunity !== null) {
    effects.push({ kind: 'immunity', to: immunity[1].trim() });
  }
  const darkvision =
    /\b(?:you (?:have|can see in)|gains?) (?:superior )?darkvision[^.]*?(\d+) feet\b/i.exec(
      text,
    );
  if (darkvision !== null) {
    effects.push({
      kind: 'sense',
      sense: 'darkvision',
      rangeFeet: Number(darkvision[1]),
    });
  }
  const speedBonus = /\bspeed increases by (\d+) feet( while [^.]+)?/i.exec(
    text,
  );
  if (speedBonus !== null) {
    effects.push(
      compact({
        kind: 'speedBonus',
        amountFeet: Number(speedBonus[1]),
        condition: speedBonus[2]?.trim(),
      }),
    );
  }
  if (
    /\bproficiency bonus is doubled\b/i.test(text) ||
    (conditionalExpertise === null &&
      /\badd (?:twice|double) your proficiency bonus\b/i.test(text))
  ) {
    effects.push({ kind: 'expertise' });
  }
  const dcFormula =
    /\bDC (?:for this saving throw )?(?:equals|is) (\d+) \+ your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier( \+ your proficiency bonus)?/i.exec(
      text,
    );
  // The printed "<Ki|Spell> save DC = 8 + your proficiency bonus + your
  // <ability> modifier" form (eshyra-o9bd.19.3.2, F-12).
  const printedDcFormula =
    /\bDC = (\d+) \+ your proficiency bonus \+ your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier\b/i.exec(
      text,
    );
  if (dcFormula !== null) {
    effects.push(
      compact({
        kind: 'saveDcFormula',
        base: Number(dcFormula[1]),
        ability: dcFormula[2].toLowerCase(),
        addProficiencyBonus: dcFormula[3] === undefined ? undefined : true,
      }),
    );
  } else if (printedDcFormula !== null) {
    effects.push({
      kind: 'saveDcFormula',
      base: Number(printedDcFormula[1]),
      ability: printedDcFormula[2].toLowerCase(),
      addProficiencyBonus: true,
    });
  }
  const extraDamage =
    /\b(?:deals?|takes) an extra (\d+d\d+) (?:([a-z]+) )?damage\b/i.exec(text);
  if (
    extraDamage !== null &&
    (extraDamage[2] === undefined || SRD_5_1_DAMAGE_TYPES.has(extraDamage[2]))
  ) {
    effects.push(
      compact({
        kind: 'extraDamage',
        dice: extraDamage[1],
        type: extraDamage[2],
      }),
    );
  }
  const damageBonus =
    /(?<![\w+\u2212-])([+\u2212-]\d+) bonus to the damage roll\b/.exec(text);
  if (damageBonus !== null) {
    effects.push({ kind: 'damageBonus', amount: signedNumber(damageBonus[1]) });
  }
  const attackersAgainst =
    /\battack rolls against you have (advantage|disadvantage)\b/i.exec(text);
  if (attackersAgainst !== null) {
    effects.push({
      kind: 'attackRollModifier',
      subject: 'attackers-against-you',
      mode: attackersAgainst[1].toLowerCase(),
    });
  }
  const brutal =
    /\broll (one|two|three) additional weapon damage (?:die|dice) when determining the extra damage for a critical hit\b/i.exec(
      text,
    );
  if (brutal !== null) {
    // "This increases to two additional dice at 13th level and three
    // additional dice at 17th level." — the level progression is part of
    // the deterministic contract, not flavor.
    const increases = [
      ...text.matchAll(
        /\b(one|two|three|four) additional dice at (\d+)(?:st|nd|rd|th) level\b/gi,
      ),
    ].map((tier) => ({
      level: Number(tier[2]),
      additionalDice: NUMBER_WORDS.get(tier[1].toLowerCase()) ?? 0,
    }));
    effects.push(
      compact({
        kind: 'brutalCritical',
        additionalDice: brutal[1] === 'one' ? 1 : brutal[1] === 'two' ? 2 : 3,
        increases: increases.length > 0 ? increases : undefined,
      }),
    );
  }
  const asiIncrease =
    /\bYour (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) and (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) scores increase by (\d+)\. Your maximum for those scores is now (\d+)\b/.exec(
      text,
    );
  if (asiIncrease !== null) {
    effects.push({
      kind: 'abilityScoreIncrease',
      abilities: [asiIncrease[1].toLowerCase(), asiIncrease[2].toLowerCase()],
      amount: Number(asiIncrease[3]),
      newMaximum: Number(asiIncrease[4]),
    });
  }
  const halfProficiency =
    /\badd half your proficiency bonus(?:, rounded (up|down),| \(round (up|down)\))? to any ([^.]*?) checks? you make that doesn['\u2019]t already (?:include|use) your proficiency bonus\b/i.exec(
      text,
    );
  if (halfProficiency !== null) {
    effects.push(
      compact({
        kind: 'halfProficiencyToChecks',
        round: halfProficiency[1] ?? halfProficiency[2],
        scope: halfProficiency[3].trim().toLowerCase(),
      }),
    );
  }
  const magicalStrikes =
    /\b(unarmed strikes|weapon attacks) count as magical for the purpose of overcoming resistance\b/i.exec(
      text,
    );
  if (magicalStrikes !== null) {
    effects.push({
      kind: 'weaponAttacksMagical',
      scope: magicalStrikes[1].toLowerCase().replaceAll(' ', '-'),
    });
  }
  const damageReduction =
    /\b(?:reduce the damage|the damage (?:you take )?(?:from the attack )?is reduced) by (\d+d\d+) \+ your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier \+ your ([a-z]+) level\b/i.exec(
      text,
    );
  if (damageReduction !== null) {
    effects.push({
      kind: 'damageReduction',
      dice: damageReduction[1],
      addAbilityModifier: damageReduction[2].toLowerCase(),
      addClassLevel: damageReduction[3].toLowerCase(),
    });
  }
  const formulaHeal =
    /\bregain hit points equal to (\d+) \+ your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier\b/i.exec(
      text,
    );
  if (formulaHeal !== null) {
    effects.push({
      kind: 'healing',
      amount: Number(formulaHeal[1]),
      addAbilityModifier: formulaHeal[2].toLowerCase(),
    });
  }
  const poolHeal =
    /\brestore a number of hit points equal to (five|ten) times your ([a-z]+) level\b/i.exec(
      text,
    );
  if (poolHeal !== null) {
    effects.push({
      kind: 'healing',
      amountFormula: `${poolHeal[1] === 'five' ? 5 : 10} × ${poolHeal[2].toLowerCase()}-level`,
    });
  }
  if (/\bcan['\u2019]t be aged magically\b/i.test(text)) {
    effects.push({ kind: 'stopsAging' });
  }
  if (/\b(?:gain|grants you) proficiency in all saving throws\b/i.test(text)) {
    effects.push({
      kind: 'proficiency',
      scope: 'all-saving-throws',
      savingThrows: [
        'strength',
        'dexterity',
        'constitution',
        'intelligence',
        'wisdom',
        'charisma',
      ],
    });
  }
  const rollFloor = /\btreat a d20 roll of (\d+) or lower as an? (\d+)\b/i.exec(
    text,
  );
  if (rollFloor !== null) {
    effects.push({
      kind: 'rollFloor',
      rollOf: Number(rollFloor[1]),
      treatAs: Number(rollFloor[2]),
    });
  }
  // Deterministic action economy (eshyra-o9bd.18.7.5 re-review): bonus
  // actions with fixed option sets, reaction attacks, and turn structure.
  const cunningAction =
    /\bYou can take a bonus action on each of your turns in combat\. This action can be used only to take the (.+?) action\./.exec(
      text,
    );
  if (cunningAction !== null) {
    effects.push({
      kind: 'bonusAction',
      options: cunningAction[1]
        .split(/,\s*(?:or\s+)?|\s+or\s+/)
        .map((option) => option.trim().toLowerCase().replaceAll(' ', '-'))
        .filter((option) => option.length > 0),
      frequency: 'each-turn',
    });
  }
  const hideBonus = /\byou can use the (\w+) action as a bonus action\b/i.exec(
    text,
  );
  if (hideBonus !== null) {
    effects.push({
      kind: 'bonusAction',
      options: [hideBonus[1].toLowerCase()],
    });
  }
  if (
    /\byou can make a single melee weapon attack as a bonus action on each of your turns\b/i.test(
      text,
    )
  ) {
    effects.push({
      kind: 'bonusAction',
      options: ['melee-weapon-attack'],
      frequency: 'each-turn',
    });
  }
  // Martial Arts' benefits share one applicability constraint — "while you
  // are unarmed or wielding only monk weapons and you aren't wearing armor
  // or wielding a shield" — that governs every bulleted benefit, so it rides
  // each projected effect rather than being dropped (eshyra-o9bd.18.7.5
  // re-review).
  const sharedEligibility =
    /\bgain the following benefits while you are unarmed or wielding only monk weapons and you aren['’]t wearing armor or wielding a shield\b/i.test(
      text,
    )
      ? {
          wielding: 'unarmed-or-monk-weapons-only',
          armor: false,
          shield: false,
        }
      : undefined;
  if (/\byou can make one unarmed strike as a bonus action\b/i.test(text)) {
    effects.push(
      compact({
        kind: 'bonusAction',
        options: ['unarmed-strike'],
        // The bonus-action strike is gated on having used the Attack action
        // with an unarmed strike or monk weapon this turn.
        prerequisite:
          /\bWhen you use the Attack action with an unarmed strike or a monk weapon on your turn\b/i.test(
            text,
          )
            ? 'attack-action-with-unarmed-strike-or-monk-weapon'
            : undefined,
        eligibility: sharedEligibility,
      }),
    );
  }
  const cunningVia =
    /\byou can use the bonus action granted by your Cunning Action to (.+?)\./.exec(
      text,
    );
  if (cunningVia !== null) {
    effects.push({
      kind: 'bonusAction',
      options: cunningVia[1]
        .split(/,\s*(?:or\s+)?|\s+or\s+(?=use|take|make)/)
        .map((option) => option.trim())
        .filter((option) => option.length > 0),
      via: 'cunning-action',
    });
  }
  const reactionAttack =
    /\bwhen you take damage from a creature that is within (\d+) feet of you, you can use your reaction to make a melee weapon attack against that creature\b/i.exec(
      text,
    );
  if (reactionAttack !== null) {
    effects.push({
      kind: 'reaction',
      action: 'melee-weapon-attack',
      trigger: `take damage from a creature within ${reactionAttack[1]} feet of you`,
    });
  }
  const abilitySub =
    /\bYou can use (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) instead of (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) for the attack and damage rolls of ([^.•]+)/.exec(
      text,
    );
  if (abilitySub !== null) {
    effects.push(
      compact({
        kind: 'abilitySubstitution',
        use: abilitySub[1].toLowerCase(),
        insteadOf: abilitySub[2].toLowerCase(),
        for: ['attack-rolls', 'damage-rolls'],
        appliesTo: abilitySub[3].trim(),
        eligibility: sharedEligibility,
      }),
    );
  }
  const dieReplacement =
    /\bYou can roll a (d\d+) in place of the normal damage of ([^.•]+)/.exec(
      text,
    );
  if (dieReplacement !== null) {
    // "This die changes as you gain monk levels, as shown in the Martial
    // Arts column of the Monk table." — the die is progression-backed, not
    // fixed. The reference resolves against the class record's structured
    // `progression[].advancement` resourceProgression entries (the single
    // source of progression truth), so every level tier is preserved
    // without duplicating the table here.
    const dieProgression =
      /\bThis die changes as you gain ([a-z]+) levels, as shown in the ([A-Za-z ]+?) column of the [A-Za-z ]+ table\b/.exec(
        text,
      );
    effects.push(
      compact({
        kind: 'damageDieReplacement',
        die: dieReplacement[1],
        appliesTo: dieReplacement[2].trim(),
        progression:
          dieProgression === null
            ? undefined
            : {
                classRef: `class:${dieProgression[1].toLowerCase()}`,
                resource: camelCase(dieProgression[2]),
              },
        eligibility: sharedEligibility,
      }),
    );
  }
  const extraTurn =
    /\bYou can take two turns during the first round of any combat\. You take your first turn at your normal initiative and your second turn at your initiative minus (\d+)\b/.exec(
      text,
    );
  if (extraTurn !== null) {
    effects.push({
      kind: 'extraTurn',
      round: 1,
      secondTurnInitiativeOffset: -Number(extraTurn[1]),
    });
  }
  const resourceRegain =
    /\bwhen you roll (?:for )?initiative and have no (ki points|uses of Bardic Inspiration) (?:remaining|left), you regain (one use|\d+ ki points)\b/i.exec(
      text,
    );
  if (resourceRegain !== null) {
    effects.push({
      kind: 'resourceRegain',
      resource: resourceRegain[1].startsWith('ki')
        ? 'ki-points'
        : 'bardic-inspiration',
      amount:
        resourceRegain[2] === 'one use'
          ? 1
          : Number(/\d+/.exec(resourceRegain[2])?.[0]),
      trigger: 'roll-initiative-with-none-remaining',
    });
  }
  if (
    /\bwhen you would normally roll one or more dice to restore hit points with a spell, you instead use the highest number possible for each die\b/i.test(
      text,
    )
  ) {
    effects.push({ kind: 'maximizeHealingDice', appliesTo: 'spell-healing' });
  }
  if (
    /\bWhen a creature succeeds on a saving throw against your cantrip, the creature takes half the cantrip[\u2019']s damage\b/.test(
      text,
    )
  ) {
    effects.push({
      kind: 'damageOnSuccessfulSave',
      portion: 'half',
      scope: 'your-cantrips',
    });
  }
  const sculpt =
    /\byou can choose a number of them equal to (\d+) \+ the spell[\u2019']s level\. The chosen creatures automatically succeed on their saving throws against the spell\b/.exec(
      text,
    );
  if (sculpt !== null) {
    effects.push({
      kind: 'autoSucceedSave',
      targets: 'chosen-creatures',
      // Printed on the same feature: "other creatures that you can see"
      // (SRD p. 54). Sight is part of the target set, not only the picks.
      requiresSight: /\bother creatures that you can see\b/.test(text)
        ? true
        : undefined,
      // "an evocation spell that affects other creatures ... you can choose a
      // number of them": the pool is the OTHER creatures the spell affects, so
      // the caster is never eligible even when in the area (SRD p. 54).
      mustBeOtherThanYou: /\bother creatures\b/.test(text) ? true : undefined,
      chosenFrom: /\bspell that affects other creatures\b/.test(text)
        ? 'affected-by-the-spell'
        : undefined,
      countFormula: `${sculpt[1]} + spell-level`,
      noDamageInsteadOfHalf:
        /take no damage if they would normally take half damage on a successful save/.test(
          text,
        )
          ? true
          : undefined,
    });
  }
  const checkMinimum =
    /\bif your total for a (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) check is less than your \1 score, you can use that score in place of the total\b/i.exec(
      text,
    );
  if (checkMinimum !== null) {
    effects.push({
      kind: 'checkMinimum',
      ability: checkMinimum[1].toLowerCase(),
      minimum: 'ability-score',
    });
  }
  const slowAging =
    /\bFor every (\d+) years that pass, your body ages only (\d+) years?\b/.exec(
      text,
    );
  if (slowAging !== null) {
    effects.push({
      kind: 'slowAging',
      periodYears: Number(slowAging[1]),
      agesYears: Number(slowAging[2]),
    });
  }
  if (/\bclimbing no longer costs you extra movement\b/i.test(text)) {
    effects.push({ kind: 'climbWithoutExtraMovement' });
  }
  const runningJump =
    /\bwhen you make a running jump, the distance you (?:can )?cover increases by a number of feet equal to your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier\b/i.exec(
      text,
    );
  if (runningJump !== null) {
    effects.push({
      kind: 'jumpDistanceBonus',
      addAbilityModifier: runningJump[1].toLowerCase(),
      appliesTo: 'running-jump',
    });
  }
  if (/\bgaining a flying speed equal to your current speed\b/i.test(text)) {
    // Dragon Wings (eshyra-o9bd.18.7.5 re-review): the feature also fixes
    // the action-economy costs — a bonus action to create the wings and a
    // bonus action to dismiss them — and forbids manifesting them in armor
    // not made to accommodate them. All three clauses are deterministic and
    // ride the speed effect.
    effects.push(
      compact({
        kind: 'speedSet',
        mode: 'fly',
        value: 'current-speed',
        activation: /\bcreate these wings as a bonus action\b/i.test(text)
          ? { cost: 'bonus-action' }
          : undefined,
        deactivation: /\bdismiss them as a bonus action\b/i.test(text)
          ? { cost: 'bonus-action' }
          : undefined,
        eligibility:
          /\bcan['’]t manifest your wings while wearing armor unless the armor is made to accommodate them\b/i.test(
            text,
          )
            ? { armor: 'accommodating-armor-only' }
            : undefined,
      }),
    );
  }
  const abilityDamageBonus =
    /\badd your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier to one damage roll\b/i.exec(
      text,
    );
  if (abilityDamageBonus !== null) {
    effects.push({
      kind: 'damageBonus',
      addAbilityModifier: abilityDamageBonus[1].toLowerCase(),
      scope: 'one-damage-roll',
    });
  }
  const checkBonus =
    /(?<![\w+\u2212-])([+\u2212-]\d+) bonus to (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \(([A-Za-z ]+)\) checks\b/.exec(
      text,
    );
  if (checkBonus !== null) {
    effects.push({
      kind: 'checkBonus',
      amount: signedNumber(checkBonus[1]),
      ability: checkBonus[2].toLowerCase(),
      skill: checkBonus[3].toLowerCase().replaceAll(' ', '-'),
    });
  }
  const saveBonus =
    /\b(you or a friendly creature within (\d+) feet of you )?must make a saving throw, the creature gains a bonus to (?:the|that) saving throw equal to your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier(?: \(with a minimum bonus of \+(\d+)\))?/i.exec(
      text,
    ) ??
    /()()\bgains a bonus to (?:the|that) saving throw equal to your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier(?: \(with a minimum bonus of \+(\d+)\))?/i.exec(
      text,
    );
  if (saveBonus !== null) {
    effects.push(
      compact({
        kind: 'savingThrowBonus',
        addAbilityModifier: saveBonus[3].toLowerCase(),
        minimum: saveBonus[4] === undefined ? undefined : Number(saveBonus[4]),
        subject:
          saveBonus[1] === undefined || saveBonus[1] === ''
            ? undefined
            : 'you-or-friendly-creatures',
        rangeFeet:
          saveBonus[2] === undefined || saveBonus[2] === ''
            ? undefined
            : Number(saveBonus[2]),
      }),
    );
  }
  const smite =
    /\bextra damage is (\d+d\d+) for a 1st-level spell slot, plus (\d+d\d+) for each spell level higher than 1st(?:, to a maximum of (\d+d\d+))?/i.exec(
      text,
    );
  if (smite !== null) {
    const undeadFiend =
      /\bdamage increases by (\d+d\d+) if the target is an undead or a fiend\b/i.exec(
        text,
      );
    effects.push(
      compact({
        kind: 'extraDamage',
        dice: smite[1],
        perSlotLevelIncrease: smite[2],
        maximumDice: smite[3],
        bonusDiceVsUndeadOrFiend: undeadFiend?.[1],
      }),
    );
  }
  const attackOrDamage =
    /\badd your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier to the attack roll or the damage roll\b/i.exec(
      text,
    );
  if (attackOrDamage !== null) {
    effects.push({
      kind: 'attackOrDamageBonus',
      addAbilityModifier: attackOrDamage[1].toLowerCase(),
    });
  }
  const tempFormula =
    /\bgain temporary hit points equal to your (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) modifier(?: \+ your ([a-z]+) level)?\b/i.exec(
      text,
    );
  if (tempFormula !== null) {
    effects.push(
      compact({
        kind: 'temporaryHitPoints',
        addAbilityModifier: tempFormula[1].toLowerCase(),
        addClassLevel: tempFormula[2]?.toLowerCase(),
      }),
    );
  }
  const spellLevelHeal =
    /\bregains? (?:additional )?hit points equal to (\d+) \+ the spell[\u2019']s level\b/i.exec(
      text,
    );
  if (spellLevelHeal !== null) {
    effects.push({
      kind: 'healing',
      amountFormula: `${spellLevelHeal[1]} + spell-level`,
    });
  }
  const fallReduction =
    /\breduce any falling damage you take by an amount equal to (five|ten) times your ([a-z]+) level\b/i.exec(
      text,
    );
  if (fallReduction !== null) {
    effects.push({
      kind: 'damageReduction',
      scope: 'falling',
      amountFormula: `${fallReduction[1] === 'five' ? 5 : 10} × ${fallReduction[2].toLowerCase()}-level`,
    });
  }
  if (/\bhalve the attack[\u2019']s damage against you\b/i.test(text)) {
    effects.push({
      kind: 'damageReduction',
      multiplier: 0.5,
      scope: 'triggering-attack',
    });
  }
  return effects;
}

/**
 * Feature rest resources (eshyra-o9bd.19.3.2). A `resources` entry is emitted
 * ONLY when a governing source relation (one of the sentence patterns below)
 * names the rest that resets the feature's uses or pool. A rest that appears
 * only as an occasion or trigger ("during a short rest", "at the end of a long
 * rest", "when you finish a short rest, the DC resets to 10") matches no
 * relation and yields no resource. The reset is taken from the matched rest,
 * never from the mere presence of a rest phrase elsewhere in the text.
 */
const ARTICLE_REST = '(?:a|an) (short or long|short|long) rests?\\b';
const REGAIN_SUBJECT = '(?:(?:any|all)(?: of)?(?: your)? |your |the )?';
const ABILITY_PATTERN =
  '(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)';
const RESET_BY_REST_WORD: Readonly<Record<string, string>> = {
  'short or long': 'short-or-long-rest',
  short: 'short-rest',
  long: 'long-rest',
};
const COUNT_WORDS: Readonly<Record<string, number>> = {
  once: 1,
  twice: 2,
  'three times': 3,
};

type GoverningResourceRelation = {
  // slots: caster spell-slot restoration (resource 'spell-slots').
  // limit: a use barred until a rest ("you must finish a rest before...").
  // regain: expended uses restored when a rest is finished.
  // pool: a table-style pool replenished by a rest (no use count).
  // day: a per-day use window; the rest named is only the occasion.
  readonly kind: 'slots' | 'limit' | 'regain' | 'pool' | 'day';
  readonly pattern: RegExp;
};

const GOVERNING_RESOURCE_RELATIONS: readonly GoverningResourceRelation[] = [
  {
    kind: 'slots',
    pattern: new RegExp(
      `\\byou regain all expended spell slots when you finish ${ARTICLE_REST}`,
      'i',
    ),
  },
  {
    kind: 'limit',
    pattern: new RegExp(
      `\\byou (?:must|can't|cannot)\\b[^.]*?\\b(?:finish|complete)s? ${ARTICLE_REST}`,
      'i',
    ),
  },
  {
    kind: 'limit',
    pattern: new RegExp(
      `\\byou can use (?:it|this feature|your [\\w ]+?) again after you (?:finish|complete)s? ${ARTICLE_REST}`,
      'i',
    ),
  },
  {
    kind: 'regain',
    pattern: new RegExp(
      `\\byou regain ${REGAIN_SUBJECT}expended uses\\b[^.]*?\\bwhen(?:ever)? you finish ${ARTICLE_REST}`,
      'i',
    ),
  },
  {
    kind: 'regain',
    pattern: new RegExp(
      `\\bwhen you finish ${ARTICLE_REST}, you regain ${REGAIN_SUBJECT}expended uses\\b`,
      'i',
    ),
  },
  {
    kind: 'regain',
    pattern: new RegExp(
      `\\bregain the ability to do so when you finish ${ARTICLE_REST}`,
      'i',
    ),
  },
  {
    kind: 'pool',
    pattern: new RegExp(`\\bunavailable until you finish ${ARTICLE_REST}`, 'i'),
  },
  {
    kind: 'pool',
    pattern: new RegExp(`\\breplenishes when you take ${ARTICLE_REST}`, 'i'),
  },
  {
    kind: 'day',
    pattern: new RegExp(`\\bonce per day when you finish ${ARTICLE_REST}`, 'i'),
  },
];

export type FeatureResourceContext = {
  // The feature's own level; anchors the base count of a usesByLevel table.
  readonly level?: number;
  // Resolves a feature name printed in the text (for example "Bardic
  // Inspiration") to its `feature:` record key. Absent: no appliesTo.
  readonly resolveFeatureKey?: (featureName: string) => string;
};

type ResourceMatch = {
  resource?: 'spell-slots';
  reset: string;
  usesOne: boolean;
  expendedOf?: string;
};

function expendedFeatureName(sentence: string): string | undefined {
  return /expended uses of ((?:[A-Z][A-Za-z']*)(?: [A-Z][A-Za-z']*)*)/.exec(
    sentence,
  )?.[1];
}

// Scaling sentences of the form "Starting at 17th level, you can use it twice
// before a rest", "twice between long rests starting at 13th level", and
// "beginning at 6th level, you can use ... twice between rests".
function scalingUsesByLevel(
  text: string,
): Array<{ level: number; uses: number }> {
  const found: Array<{ level: number; uses: number }> = [];
  for (const m of text.matchAll(
    /\bstarting at (\d+)(?:st|nd|rd|th) level, you can use (?:it|this feature|your [\w ]+?) (once|twice|three times) before a rest\b/gi,
  )) {
    found.push({ level: Number(m[1]), uses: COUNT_WORDS[m[2].toLowerCase()] });
  }
  for (const m of text.matchAll(
    /\b(once|twice|three times) between (?:long )?rests starting at (\d+)(?:st|nd|rd|th) level\b/gi,
  )) {
    found.push({ level: Number(m[2]), uses: COUNT_WORDS[m[1].toLowerCase()] });
  }
  for (const m of text.matchAll(
    /\bbeginning at (\d+)(?:st|nd|rd|th) level, you can use [^.]*?\b(once|twice|three times) between rests\b/gi,
  )) {
    found.push({ level: Number(m[1]), uses: COUNT_WORDS[m[2].toLowerCase()] });
  }
  return found;
}

function deriveFeatureResources(
  text: string,
  context: FeatureResourceContext,
): Record<string, unknown>[] | undefined {
  const matches: ResourceMatch[] = [];
  for (const sentence of text.replace(/’/g, "'").split(/(?<=[.!?])\s+/)) {
    // An "Otherwise" sentence is the alternative branch of a conditional reset
    // ("... you can't use this feature again for 7 days. Otherwise, ... after
    // you finish a long rest"). The reset is not flat, so it is not projected.
    if (/^otherwise\b/i.test(sentence)) continue;
    for (const relation of GOVERNING_RESOURCE_RELATIONS) {
      const m = relation.pattern.exec(sentence);
      if (m === null) continue;
      matches.push({
        ...(relation.kind === 'slots'
          ? { resource: 'spell-slots' as const }
          : {}),
        reset:
          relation.kind === 'day'
            ? 'day'
            : RESET_BY_REST_WORD[m[1].toLowerCase()],
        usesOne:
          relation.kind === 'day' ||
          (relation.kind === 'limit' && /\b(?:use|do so)\b/i.test(sentence)),
        ...(relation.kind === 'regain'
          ? { expendedOf: expendedFeatureName(sentence) }
          : {}),
      });
      break;
    }
  }
  if (matches.length === 0) return undefined;

  const entries: ResourceMatch[] = [];
  for (const match of matches) {
    const existing = entries.find(
      (entry) =>
        (entry.resource ?? 'uses') === (match.resource ?? 'uses') &&
        entry.reset === match.reset,
    );
    if (existing === undefined) {
      entries.push({ ...match });
    } else {
      existing.usesOne ||= match.usesOne;
      existing.expendedOf ??= match.expendedOf;
    }
  }

  // Use counts belong to the use-tracking entry (no `resource`), and only when
  // a governing sentence exists; a table pool (rage, ki) carries no count.
  const usesEntry = entries.find((entry) => entry.resource === undefined);
  // "you can use this feature twice between long rests starting at 13th level"
  // is a scaling clause, not the base count (Indomitable), so it is excluded.
  const countWord =
    /\byou can use this feature (once|twice|three times)\b(?! (?:between|before) )/i.exec(
      text,
    );
  const perAbility = new RegExp(
    `\\ba number of times equal to your ${ABILITY_PATTERN} modifier\\b`,
    'i',
  ).exec(text);
  const plusAbility = new RegExp(
    `\\bequal to 1 \\+ your ${ABILITY_PATTERN} modifier\\b`,
    'i',
  ).exec(text);
  const minimumOnce = /\(a minimum of once\)/i.test(text);
  const scaling = scalingUsesByLevel(text);
  const baseCount: number | string | undefined =
    countWord !== null
      ? COUNT_WORDS[countWord[1].toLowerCase()]
      : perAbility !== null
        ? `${perAbility[1].toLowerCase()}-modifier`
        : plusAbility !== null
          ? `1-plus-${plusAbility[1].toLowerCase()}-modifier`
          : usesEntry?.usesOne === true
            ? 1
            : undefined;

  const resources = entries.map((entry) => {
    const appliesTo =
      entry.expendedOf !== undefined && context.resolveFeatureKey !== undefined
        ? context.resolveFeatureKey(entry.expendedOf)
        : undefined;
    if (entry !== usesEntry) {
      return compact({
        ...(entry.resource === undefined ? {} : { resource: entry.resource }),
        reset: entry.reset,
        appliesTo,
      });
    }
    if (scaling.length > 0) {
      if (context.level === undefined || typeof baseCount !== 'number') {
        throw new Error(
          'feature use scaling requires a feature level and a numeric base count',
        );
      }
      const usesByLevel = [
        { level: context.level, uses: baseCount },
        ...scaling,
      ];
      usesByLevel.forEach((step, i) => {
        if (i > 0 && step.level <= usesByLevel[i - 1].level) {
          throw new Error('feature usesByLevel levels must strictly increase');
        }
      });
      return compact({ usesByLevel, reset: entry.reset, appliesTo });
    }
    return compact({
      uses: baseCount,
      usesMinimum:
        perAbility !== null && minimumOnce && typeof baseCount === 'string'
          ? 1
          : undefined,
      reset: entry.reset,
      appliesTo,
    });
  });
  return resources;
}

export function deriveFeatureMechanics(
  text: string,
  resolveSpellGrant?: SpellGrantResolver,
  resourceContext: FeatureResourceContext = {},
): Mechanics {
  const effects = [...parseFeatureEffects(text)];
  // A permanent always-on spell effect (Oath of Devotion's Purity of
  // Spirit) resolves fail-closed against the emitted spell set, like
  // spellGrants.
  const permanentSpell =
    /\byou are always under the effects of an? ([a-z' ]+?) spell\b/i.exec(text);
  if (permanentSpell !== null && resolveSpellGrant !== undefined) {
    const ref = resolveSpellGrant(permanentSpell[1]);
    if (ref !== undefined) {
      effects.push({ kind: 'permanentSpellEffect', spell: ref });
    }
  }
  const save = parseSaveWithSuccessBranch(text);
  return compact({
    saves: save === undefined ? undefined : [save],
    resources: deriveFeatureResources(text, resourceContext),
    conditions: parseConditions(text),
    effects: effects.length > 0 ? [...effects] : undefined,
    spellGrants: deriveSpellGrants(text, resolveSpellGrant),
  });
}

export function deriveFeatMechanics(
  feat: FeatExtraction,
  resolveSpellGrant?: SpellGrantResolver,
): Mechanics {
  return deriveFeatureMechanics(feat.description, resolveSpellGrant);
}

export function deriveHazardMechanics(hazard: HazardExtraction): Mechanics {
  const save = parseSaveWithSuccessBranch(hazard.description);
  return compact({
    saves: save === undefined ? undefined : [save],
    damage: parseDamage(hazard.description),
    conditions: parseConditions(hazard.description),
  });
}

/**
 * Typed shape of the single advantage/disadvantage roll-modifier effect
 * (`kind: 'rollModifier'`) that the reviewed modifier census emits
 * (eshyra-e36b, applying ADR 0021 and the common census contract of
 * eshyra-o5pb.4).
 *
 * This module is vocabulary only: closed enums, the value type, and the pure
 * collection of every verbatim-quote field. Shape validation lives beside the
 * other effect validators in `kindSchemas.ts` (`validateRollModifierValue`);
 * the check that each quote is a verbatim substring of its row's sourceText
 * lives in `modifierCensusCheck.ts` (`assertModifierQuotesVerbatim`), because
 * only a census row carries the sourceText.
 *
 * Schema round eshyra-o5pb.4.2 (schema only; no census row changed) added:
 *  1. mode `chosen` + `modeQuote`.
 *  2. holders `checkers-against-holder`, `creatures-in-area`; `holderQualifier`
 *     (creatureTypes / attackClass / perceives + quote).
 *  3. `area` (radius feet, quote, optional upgrades).
 *  4. target kinds `self`, `record-target`, `ally-within-5ft-of-target`,
 *     `below-max-hit-points`, `attached-to-self`, `has-not-taken-a-turn`;
 *     `target` also allowed on abilityCheck scopes (with a quote).
 *  5. `rolls[].purposeQuote`.
 *  6. `rolls[].occurrence` (next / first / repeat-save + quote).
 *  7. `gates` (kind + quote, `feet` on distance kinds).
 *  8. `activation` (elective / reaction / resource + quote).
 *  9. `suspensions` and `window.startsAfterQuote`.
 * 10. `exclusions`.
 * 11. `binding.optionQuote`.
 * Every new quote field is walked by `rollModifierQuotes`.
 *
 * Round eshyra-o5pb.4.8 (Sol adjudication eshyra-o5pb.4.7) added:
 * 12. gate kind `within-line-of-sight` (A3).
 * 13. `rolls[].instrumentQuote` (A8, A9, A14).
 * 14. holder `any-roller` (A16).
 * 15. `rolls[].chosenAbilityQuote`, exclusive with `ability` (A17).
 * 16. `target.reverseQuote` (A20).
 * 17. occurrence kind `reroll` (A21).
 *
 * Round eshyra-o5pb.4.10 (Sol final review R1, R5) added:
 * 18. mode `suppress` + `suppresses` + `suppressQuote` (the print forbids
 *     advantage and/or disadvantage, e.g. Elusive).
 * 19. `binding.choiceRef` ({ recordKey, optionId }): an option owned by
 *     another record (inherited options).
 * 20. `endsWhen[]` (early termination), `selectionQuote` (holder chosen at a
 *     printed moment) and `instanceQuote` (beneficiary and target bound to
 *     the same use). All three are walked by `rollModifierQuotes`.
 * Adding a value: if the print needs a value outside an enum, add it to the
 * enum here with a one-line doc comment. Never widen `quoted` to avoid that.
 */

import { deepFreeze } from './censusCore.js';

/** Advantage or disadvantage on the rolls the modifier scopes. */
export const ROLL_MODIFIER_MODES = [
  'advantage',
  'disadvantage',
  /** The caster chooses advantage or disadvantage at use; needs `modeQuote`. */
  'chosen',
  /**
   * The print FORBIDS advantage and/or disadvantage on the scoped rolls
   * ("No attack roll has advantage against you"); needs `suppresses` and
   * `suppressQuote`.
   */
  'suppress',
] as const;
export type RollModifierMode = (typeof ROLL_MODIFIER_MODES)[number];

/** What a `suppress` modifier forbids. */
export const ROLL_MODIFIER_SUPPRESSIBLE = [
  'advantage',
  'disadvantage',
] as const;
export type RollModifierSuppressible =
  (typeof ROLL_MODIFIER_SUPPRESSIBLE)[number];

/** How a printed early termination ends the modifier. */
export const ROLL_MODIFIER_END_KINDS = [
  /** The affected creature succeeds on a (repeat) saving throw. */
  'on-successful-save',
  /** Honest fallback: the print's own words, in `quote`. */
  'quoted',
] as const;
export type RollModifierEndKind = (typeof ROLL_MODIFIER_END_KINDS)[number];

/** Who makes the modified rolls. */
export const ROLL_MODIFIER_HOLDERS = [
  /** The record's own creature, wearer, wielder or caster. */
  'self',
  /** The creature the effect is on. */
  'target',
  /** Creatures attacking the self. */
  'attackers-against-holder',
  /** Creatures attacking the target. */
  'attackers-against-target',
  /** The self's allies. */
  'allies-of-self',
  /** Whoever makes a check against, or to perceive, the self. */
  'checkers-against-holder',
  /** Creatures in the record's `area`; requires `area`. */
  'creatures-in-area',
  /**
   * Any actor making a roll that meets the scope and gates, when the print
   * names no narrower holder.
   */
  'any-roller',
  /** Honest fallback: the print's own words, in `holderQuote`. */
  'quoted',
] as const;
export type RollModifierHolder = (typeof ROLL_MODIFIER_HOLDERS)[number];

/** One printed roll category per scope; never collapsed into one. */
export const ROLL_MODIFIER_CATEGORIES = [
  'attack',
  'abilityCheck',
  'savingThrow',
  'initiative',
  'deathSave',
] as const;
export type RollModifierCategory = (typeof ROLL_MODIFIER_CATEGORIES)[number];

/** Form of the attack a scope covers. */
export const ROLL_MODIFIER_ATTACK_FORMS = [
  'melee',
  'ranged',
  'weapon',
  'spell',
] as const;
export type RollModifierAttackForm =
  (typeof ROLL_MODIFIER_ATTACK_FORMS)[number];

/** A sense the roll must rely on (every printed sense is listed). */
export const ROLL_MODIFIER_SENSES = ['sight', 'hearing', 'smell'] as const;
export type RollModifierSense = (typeof ROLL_MODIFIER_SENSES)[number];

/** The creature an attack scope must be made against. */
export const ROLL_MODIFIER_TARGET_KINDS = [
  /** Any creature. */
  'any',
  /** A creature grappled by the self. */
  'grappled-by-self',
  /** A creature surprised by the self. */
  'surprised-by-self',
  /** A creature charmed by the self. */
  'charmed-by-self',
  /** A creature the self is hidden from. */
  'self-is-hidden-from',
  /** The record's own creature or caster. */
  'self',
  /** The spell's or effect's own target. */
  'record-target',
  /** A creature with an ally of the self within 5 feet of it. */
  'ally-within-5ft-of-target',
  /** A creature below its hit point maximum. */
  'below-max-hit-points',
  /** A creature the self is attached to. */
  'attached-to-self',
  /** A creature that has not taken a turn. */
  'has-not-taken-a-turn',
  /** Honest fallback: the print's own words, in `quote`. */
  'quoted',
] as const;
export type RollModifierTargetKind =
  (typeof ROLL_MODIFIER_TARGET_KINDS)[number];

/** The 14 SRD creature types (closed list for `holderQualifier`). */
export const ROLL_MODIFIER_CREATURE_TYPES = [
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead',
] as const;
export type RollModifierCreatureType =
  (typeof ROLL_MODIFIER_CREATURE_TYPES)[number];

/** The class of attack a holder qualifier narrows to. */
export const ROLL_MODIFIER_ATTACK_CLASSES = ['opportunity'] as const;
export type RollModifierAttackClass =
  (typeof ROLL_MODIFIER_ATTACK_CLASSES)[number];

/** How a printed one-roll or repeat-save limit counts rolls. */
export const ROLL_MODIFIER_OCCURRENCE_KINDS = [
  'next',
  'first',
  'repeat-save',
  /** A selected prior roll made again. */
  'reroll',
] as const;
export type RollModifierOccurrenceKind =
  (typeof ROLL_MODIFIER_OCCURRENCE_KINDS)[number];

/** A printed gate on the modifier. */
export const ROLL_MODIFIER_GATE_KINDS = [
  'on-hit',
  'on-failed-save',
  'can-perceive',
  /** The saving creature is within line of sight of the named source. */
  'within-line-of-sight',
  /** Requires `feet`. */
  'within-distance',
  /** Requires `feet`. */
  'beyond-distance',
  'quoted',
] as const;
export type RollModifierGateKind = (typeof ROLL_MODIFIER_GATE_KINDS)[number];

/** How the modifier is turned on. */
export const ROLL_MODIFIER_ACTIVATION_KINDS = [
  'elective',
  'reaction',
  'resource',
] as const;
export type RollModifierActivationKind =
  (typeof ROLL_MODIFIER_ACTIVATION_KINDS)[number];

/** When the modifier holds. */
export const ROLL_MODIFIER_WINDOW_KINDS = [
  'while',
  'until',
  'first-turn',
  'first-round',
  /** A printed span; carries the typed `duration`. */
  'duration',
] as const;
export type RollModifierWindowKind =
  (typeof ROLL_MODIFIER_WINDOW_KINDS)[number];

/** Ability names (the pack-wide ability vocabulary). */
export const ROLL_MODIFIER_ABILITIES = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
] as const;
export type RollModifierAbility = (typeof ROLL_MODIFIER_ABILITIES)[number];

/** The existing typed duration shape (`mechanics.duration`). */
export interface RollModifierDuration {
  readonly kind: 'instantaneous' | 'timed' | 'until-dispelled' | 'special';
  readonly amount?: number;
  readonly unit?: 'round' | 'minute' | 'hour' | 'day';
  readonly upTo?: boolean;
  readonly concentration?: boolean;
  readonly orTriggered?: boolean;
}

export interface RollModifierScope {
  readonly category: RollModifierCategory;
  readonly ability?: readonly RollModifierAbility[];
  /** SRD skill names (`SRD_5_1_SKILLS`); abilityCheck scopes only. */
  readonly skill?: readonly string[];
  /** Attack scopes only. */
  readonly attackForm?: readonly RollModifierAttackForm[];
  /** ALL printed senses the roll relies on. */
  readonly reliesOn?: readonly RollModifierSense[];
  /** Each printed "against X" item as its own verbatim quote. */
  readonly againstQuotes?: readonly string[];
  /** Printed purpose/circumstance of the roll ("made to hide"). */
  readonly purposeQuote?: string;
  /** Verbatim instrument or means of the roll ("with this weapon"). */
  readonly instrumentQuote?: string;
  /**
   * Verbatim reference to the ability chosen for this effect; exclusive with
   * `ability`.
   */
  readonly chosenAbilityQuote?: string;
  /** One-roll limit or repeat-save-only ("the next attack roll"). */
  readonly occurrence?: {
    readonly kind: RollModifierOccurrenceKind;
    readonly quote: string;
  };
}

export interface RollModifierTarget {
  readonly kind: RollModifierTargetKind;
  /** Required for `quoted`. */
  readonly quote?: string;
  /** Verbatim caster-elected reversal of the target restriction. */
  readonly reverseQuote?: string;
}

/** Narrows any holder (creature types, opportunity attacks, senses). */
export interface RollModifierHolderQualifier {
  readonly creatureTypes?: readonly RollModifierCreatureType[];
  readonly attackClass?: RollModifierAttackClass;
  readonly perceives?: readonly RollModifierSense[];
  /** Verbatim print of the qualifier. */
  readonly quote: string;
}

export interface RollModifierArea {
  readonly shape: 'radius';
  readonly feet: number;
  readonly quote: string;
  readonly upgrades?: readonly {
    readonly feet: number;
    readonly quote: string;
  }[];
}

export interface RollModifierGate {
  readonly kind: RollModifierGateKind;
  readonly quote: string;
  /** Required for, and only valid on, the distance kinds. */
  readonly feet?: number;
}

export interface RollModifierActivation {
  readonly kind: RollModifierActivationKind;
  readonly quote: string;
}

export interface RollModifierWindow {
  readonly kind: RollModifierWindowKind;
  readonly quote: string;
  /** Verbatim print of a delayed start ("heroes' feast"). */
  readonly startsAfterQuote?: string;
  /** Required for, and only valid on, `duration`. */
  readonly duration?: RollModifierDuration;
}

export interface RollModifierBinding {
  /** Option id of a choice already typed on the record. */
  readonly choiceOptionId?: string;
  /**
   * An option owned by ANOTHER record (an inherited option, e.g. Champion's
   * Additional Fighting Style naming the Fighter's fighting-style:protection).
   * Exclusive with `choiceOptionId` and `optionQuote`.
   */
  readonly choiceRef?: {
    readonly recordKey: string;
    readonly optionId: string;
  };
  /** Id of a state already typed on the record. */
  readonly stateId?: string;
  /** Verbatim option name when no typed choice exists; not with choiceOptionId. */
  readonly optionQuote?: string;
}

/** The census value: an effect's payload, without its `kind`. */
export interface RollModifierValue {
  /** Kept for magic-item entries (readiness clauses reference it). */
  readonly id?: string;
  readonly mode: RollModifierMode;
  /** Required for, and only valid on, mode `chosen`. */
  readonly modeQuote?: string;
  /** Required for, and only valid on, mode `suppress`: what is forbidden. */
  readonly suppresses?: readonly RollModifierSuppressible[];
  /** Required for, and only valid on, mode `suppress`: the prohibition. */
  readonly suppressQuote?: string;
  readonly holder: RollModifierHolder;
  /** Required for, and only valid on, holder `quoted`. */
  readonly holderQuote?: string;
  readonly holderQualifier?: RollModifierHolderQualifier;
  /** Required on holder `creatures-in-area`; allowed on any holder. */
  readonly area?: RollModifierArea;
  readonly gates?: readonly RollModifierGate[];
  readonly activation?: RollModifierActivation;
  /** Printed conditions that suspend the modifier ("unless ..."). */
  readonly suspensions?: readonly { readonly quote: string }[];
  /** Printed exceptions to the holder/scope. */
  readonly exclusions?: readonly { readonly quote: string }[];
  /** Non-empty: one scope per printed roll category. */
  readonly rolls: readonly RollModifierScope[];
  /** Attack scopes only. */
  readonly target?: RollModifierTarget;
  readonly window?: RollModifierWindow;
  readonly binding?: RollModifierBinding;
  /** Printed early terminations ("... ends if the creature succeeds"). */
  readonly endsWhen?: readonly {
    readonly kind: RollModifierEndKind;
    readonly quote: string;
  }[];
  /** Verbatim print of a holder selected at a printed moment (at casting). */
  readonly selectionQuote?: string;
  /** Verbatim print binding beneficiary and target to the same use. */
  readonly instanceQuote?: string;
}

/** Every verbatim-quote field in the value, in a stable order. */
export function rollModifierQuotes(
  value: RollModifierValue,
): readonly { readonly field: string; readonly quote: string }[] {
  const out: { field: string; quote: string }[] = [];
  const add = (field: string, quote: string | undefined): void => {
    if (quote !== undefined) out.push({ field, quote });
  };
  add('modeQuote', value.modeQuote);
  add('suppressQuote', value.suppressQuote);
  add('selectionQuote', value.selectionQuote);
  add('instanceQuote', value.instanceQuote);
  value.endsWhen?.forEach((e, i) => {
    add(`endsWhen[${i}].quote`, e.quote);
  });
  add('holderQuote', value.holderQuote);
  add('holderQualifier.quote', value.holderQualifier?.quote);
  add('area.quote', value.area?.quote);
  value.area?.upgrades?.forEach((u, i) => {
    add(`area.upgrades[${i}].quote`, u.quote);
  });
  value.rolls.forEach((scope, i) => {
    scope.againstQuotes?.forEach((quote, j) => {
      add(`rolls[${i}].againstQuotes[${j}]`, quote);
    });
    add(`rolls[${i}].purposeQuote`, scope.purposeQuote);
    add(`rolls[${i}].instrumentQuote`, scope.instrumentQuote);
    add(`rolls[${i}].chosenAbilityQuote`, scope.chosenAbilityQuote);
    add(`rolls[${i}].occurrence.quote`, scope.occurrence?.quote);
  });
  add('target.quote', value.target?.quote);
  add('target.reverseQuote', value.target?.reverseQuote);
  add('window.quote', value.window?.quote);
  add('window.startsAfterQuote', value.window?.startsAfterQuote);
  value.gates?.forEach((g, i) => {
    add(`gates[${i}].quote`, g.quote);
  });
  add('activation.quote', value.activation?.quote);
  value.suspensions?.forEach((x, i) => {
    add(`suspensions[${i}].quote`, x.quote);
  });
  value.exclusions?.forEach((x, i) => {
    add(`exclusions[${i}].quote`, x.quote);
  });
  add('binding.optionQuote', value.binding?.optionQuote);
  return out;
}

// Frozen at module load: the vocabularies and the quote walker validate every
// census row, so none can be rewritten through an export.
deepFreeze(ROLL_MODIFIER_MODES);
deepFreeze(ROLL_MODIFIER_HOLDERS);
deepFreeze(ROLL_MODIFIER_CATEGORIES);
deepFreeze(ROLL_MODIFIER_ATTACK_FORMS);
deepFreeze(ROLL_MODIFIER_SENSES);
deepFreeze(ROLL_MODIFIER_TARGET_KINDS);
deepFreeze(ROLL_MODIFIER_WINDOW_KINDS);
deepFreeze(ROLL_MODIFIER_ABILITIES);
deepFreeze(ROLL_MODIFIER_CREATURE_TYPES);
deepFreeze(ROLL_MODIFIER_ATTACK_CLASSES);
deepFreeze(ROLL_MODIFIER_OCCURRENCE_KINDS);
deepFreeze(ROLL_MODIFIER_GATE_KINDS);
deepFreeze(ROLL_MODIFIER_ACTIVATION_KINDS);
deepFreeze(ROLL_MODIFIER_SUPPRESSIBLE);
deepFreeze(ROLL_MODIFIER_END_KINDS);
deepFreeze(rollModifierQuotes);

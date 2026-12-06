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
 * Adding a value: if the print needs a value outside an enum, add it to the
 * enum here with a one-line doc comment. Never widen `quoted` to avoid that.
 */

import { deepFreeze } from './censusCore.js';

/** Advantage or disadvantage on the rolls the modifier scopes. */
export const ROLL_MODIFIER_MODES = ['advantage', 'disadvantage'] as const;
export type RollModifierMode = (typeof ROLL_MODIFIER_MODES)[number];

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
  /** Honest fallback: the print's own words, in `quote`. */
  'quoted',
] as const;
export type RollModifierTargetKind =
  (typeof ROLL_MODIFIER_TARGET_KINDS)[number];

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
}

export interface RollModifierTarget {
  readonly kind: RollModifierTargetKind;
  /** Required for `quoted`. */
  readonly quote?: string;
}

export interface RollModifierWindow {
  readonly kind: RollModifierWindowKind;
  readonly quote: string;
  /** Required for, and only valid on, `duration`. */
  readonly duration?: RollModifierDuration;
}

export interface RollModifierBinding {
  /** Option id of a choice already typed on the record. */
  readonly choiceOptionId?: string;
  /** Id of a state already typed on the record. */
  readonly stateId?: string;
}

/** The census value: an effect's payload, without its `kind`. */
export interface RollModifierValue {
  /** Kept for magic-item entries (readiness clauses reference it). */
  readonly id?: string;
  readonly mode: RollModifierMode;
  readonly holder: RollModifierHolder;
  /** Required for, and only valid on, holder `quoted`. */
  readonly holderQuote?: string;
  /** Non-empty: one scope per printed roll category. */
  readonly rolls: readonly RollModifierScope[];
  /** Attack scopes only. */
  readonly target?: RollModifierTarget;
  readonly window?: RollModifierWindow;
  readonly binding?: RollModifierBinding;
}

/** Every verbatim-quote field in the value, in a stable order. */
export function rollModifierQuotes(
  value: RollModifierValue,
): readonly { readonly field: string; readonly quote: string }[] {
  const out: { field: string; quote: string }[] = [];
  if (value.holderQuote !== undefined) {
    out.push({ field: 'holderQuote', quote: value.holderQuote });
  }
  value.rolls.forEach((scope, i) => {
    scope.againstQuotes?.forEach((quote, j) => {
      out.push({ field: `rolls[${i}].againstQuotes[${j}]`, quote });
    });
  });
  if (value.target?.quote !== undefined) {
    out.push({ field: 'target.quote', quote: value.target.quote });
  }
  if (value.window !== undefined) {
    out.push({ field: 'window.quote', quote: value.window.quote });
  }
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
deepFreeze(rollModifierQuotes);

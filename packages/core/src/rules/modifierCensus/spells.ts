import type { RollModifierValue } from '../rollModifierShape.js';
import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for the spells emitter group (eshyra-vwcl.2).
 * Every row is an explicit decision by the model named in `decidedBy`, read
 * from the printed sentence of the owning spell (`description` plus
 * `higherLevels`). Kept sorted by (recordKey, path, ordinal).
 *
 * Conventions used by this table, where the schema has no dedicated field:
 * - A spell-wide effect ("for the duration", "until the spell ends") carries
 *   no window: the spell's own typed duration already bounds it. A printed
 *   narrower span is a `window`.
 * - A printed gate with no field of its own (a choice, a failed save, a hit)
 *   is carried verbatim in `window.quote`; the row is `high` and says so.
 * - A holder or an attack target the enums cannot name uses the `quoted`
 *   fallback with the printed words; the row is `high` and says so.
 */

const DECIDER = 'claude-sonnet-5-5';

function row(
  recordKey: string,
  ordinal: number,
  sourceText: string,
  value: RollModifierValue,
  ambiguity: 'low' | 'high',
  extra: { readonly basis?: string; readonly notes?: string } = {},
): ModifierCensusRow {
  return {
    recordKey,
    path: '/mechanics',
    ordinal,
    sourceText,
    value,
    decidedBy: DECIDER,
    ambiguity,
    ...extra,
  };
}

const NEED_GATE =
  'schema has no gate/condition field; the printed gate is carried verbatim as window.quote';
const NEED_SELF_TARGET =
  'schema lacks a target kind for "the self" (attacks against the caster); quoted fallback used';
const NEED_TYPE_HOLDER =
  'schema lacks a creature-type holder; quoted fallback used';
const OMITTED = 'omitted by the heuristic (Sol audit); added by the census';

export const SPELL_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  row(
    'spell:arcane-hand',
    0,
    'Make a check with the hand’s Strength contested by the Strength (Athletics) check of the target. If the target is Medium or smaller, you have advantage on the check.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'abilityCheck', ability: ['strength'] }],
      window: {
        kind: 'while',
        quote: 'If the target is Medium or smaller',
      },
    },
    'high',
    {
      basis: `Forceful Hand contested check; ${NEED_GATE}`,
      notes:
        'heuristic: {subject:caster,mode:advantage,scope:"the check"}; gate was dropped (Sol W56)',
    },
  ),
  row(
    'spell:arcane-hand',
    1,
    'You use the hand’s Strength score to resolve the grapple. If the target is Medium or smaller, you have advantage on the check.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'abilityCheck', ability: ['strength'] }],
      window: {
        kind: 'while',
        quote: 'If the target is Medium or smaller',
      },
    },
    'high',
    {
      basis: `Grasping Hand grapple check; ${NEED_GATE}`,
      notes:
        'heuristic: {subject:caster,mode:advantage,scope:"the check"}; gate was dropped (Sol W57)',
    },
  ),
  row(
    'spell:beacon-of-hope',
    0,
    'For the duration, each target has advantage on Wisdom saving throws and death saving throws, and regains the maximum number of hit points possible from any healing.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        { category: 'savingThrow', ability: ['wisdom'] },
        { category: 'deathSave' },
      ],
    },
    'low',
    {
      notes:
        'heuristic scope swallowed the maximized-healing clause; that is a separate effect (Sol W58)',
    },
  ),
  row(
    'spell:bestow-curse',
    0,
    'Choose one ability score. While cursed, the target has disadvantage on ability checks and saving throws made with that ability score.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck' }, { category: 'savingThrow' }],
      window: {
        kind: 'while',
        quote: 'While cursed',
      },
    },
    'high',
    {
      basis:
        'the cursed ability score is the caster’s choice and no choice is typed on the record, so no ability or binding can be set; the curse option is not typed (Sol W59)',
      notes: 'heuristic: scope string only; no ability or curse window',
    },
  ),
  row(
    'spell:bestow-curse',
    1,
    'While cursed, the target has disadvantage on attack rolls against you.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'against you' },
      window: {
        kind: 'while',
        quote: 'While cursed',
      },
    },
    'high',
    {
      basis: `${NEED_SELF_TARGET}; the curse option is the caster’s choice and is not typed (Sol W60)`,
      notes: 'heuristic: scope "attack rolls against you"; no curse window',
    },
  ),
  row(
    'spell:blight',
    0,
    'If you target a plant creature or a magical plant, it makes the saving throw with disadvantage, and the spell deals maximum damage to it.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'a plant creature or a magical plant',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'high',
    {
      basis: NEED_TYPE_HOLDER,
      notes: `${OMITTED} (Sol O69)`,
    },
  ),
  row(
    'spell:blur',
    0,
    'For the duration, any creature has disadvantage on attack rolls against you. An attacker is immune to this effect if it doesn’t rely on sight, as with blindsight, or can see through illusions, as with truesight.',
    {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack', reliesOn: ['sight'] }],
    },
    'high',
    {
      basis:
        'the immunity of attackers that can see through illusions (truesight) has no typed field; only the sight reliance is typed (Sol W61)',
      notes:
        'heuristic: subject other-creatures, scope "attack rolls against you"',
    },
  ),
  row(
    'spell:charm-person',
    0,
    'It must make a Wisdom saving throw, and does so with advantage if you or your companions are fighting it.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'while',
        quote: 'if you or your companions are fighting it',
      },
    },
    'low',
    { notes: `${OMITTED} (Sol O70)` },
  ),
  row(
    'spell:chill-touch',
    0,
    'If you hit an undead target, it also has disadvantage on attack rolls against you until the end of your next turn.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'against you' },
      window: {
        kind: 'until',
        quote:
          'If you hit an undead target, it also has disadvantage on attack rolls against you until the end of your next turn',
      },
    },
    'high',
    {
      basis: `${NEED_SELF_TARGET}; the on-hit-on-undead gate shares the window quote (Sol W62)`,
      notes:
        'heuristic: scope "attack rolls against you until the end of your next turn"; the undead and on-hit gate was dropped',
    },
  ),
  row(
    'spell:contagion',
    0,
    'Blinding Sickness. Pain grips the creature’s mind, and its eyes turn milky white. The creature has disadvantage on Wisdom checks and Wisdom saving throws and is blinded.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['wisdom'] },
        { category: 'savingThrow', ability: ['wisdom'] },
      ],
      window: { kind: 'while', quote: 'Blinding Sickness' },
    },
    'high',
    {
      basis:
        'the disease is the caster’s choice and no choice is typed on the record; the branch name is carried as window.quote (Sol W63)',
      notes:
        'heuristic scope included "and is blinded", a separate condition, not a roll scope',
    },
  ),
  row(
    'spell:contagion',
    1,
    'Filth Fever. A raging fever sweeps through the creature’s body. The creature has disadvantage on Strength checks, Strength saving throws, and attack rolls that use Strength.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['strength'] },
        { category: 'savingThrow', ability: ['strength'] },
        { category: 'attack', ability: ['strength'] },
      ],
      window: { kind: 'while', quote: 'Filth Fever' },
    },
    'high',
    {
      basis:
        'the disease is the caster’s choice and no choice is typed on the record; the branch name is carried as window.quote (Sol W64)',
    },
  ),
  row(
    'spell:contagion',
    2,
    'Flesh Rot. The creature’s flesh decays. The creature has disadvantage on Charisma checks and vulnerability to all damage.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['charisma'] }],
      window: { kind: 'while', quote: 'Flesh Rot' },
    },
    'high',
    {
      basis:
        'the disease is the caster’s choice and no choice is typed on the record; the branch name is carried as window.quote (Sol W65)',
      notes:
        'heuristic scope included "vulnerability to all damage", a separate effect',
    },
  ),
  row(
    'spell:contagion',
    3,
    'Mindfire. The creature’s mind becomes feverish. The creature has disadvantage on Intelligence checks and Intelligence saving throws, and the creature behaves as if under the effects of the confusion spell during combat.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['intelligence'] },
        { category: 'savingThrow', ability: ['intelligence'] },
      ],
      window: { kind: 'while', quote: 'Mindfire' },
    },
    'high',
    {
      basis:
        'the disease is the caster’s choice and no choice is typed on the record; the branch name is carried as window.quote (Sol W66)',
      notes: 'heuristic scope included the confusion-like behavior clause',
    },
  ),
  row(
    'spell:contagion',
    4,
    'Seizure. The creature is overcome with shaking. The creature has disadvantage on Dexterity checks, Dexterity saving throws, and attack rolls that use Dexterity.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['dexterity'] },
        { category: 'savingThrow', ability: ['dexterity'] },
        { category: 'attack', ability: ['dexterity'] },
      ],
      window: { kind: 'while', quote: 'Seizure' },
    },
    'high',
    {
      basis:
        'the disease is the caster’s choice and no choice is typed on the record; the branch name is carried as window.quote (Sol W67)',
    },
  ),
  row(
    'spell:contagion',
    5,
    'Slimy Doom. The creature begins to bleed uncontrollably. The creature has disadvantage on Constitution checks and Constitution saving throws.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['constitution'] },
        { category: 'savingThrow', ability: ['constitution'] },
      ],
      window: { kind: 'while', quote: 'Slimy Doom' },
    },
    'high',
    {
      basis:
        'the disease is the caster’s choice and no choice is typed on the record; the branch name is carried as window.quote (Sol W68)',
    },
  ),
  row(
    'spell:control-water',
    0,
    'A creature caught in the vortex can use its action to try to swim away from the vortex as described above, but has disadvantage on the Strength (Athletics) check to do so.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A creature caught in the vortex',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          skill: ['Athletics'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'to try to swim away from the vortex',
      },
    },
    'high',
    {
      basis:
        'holder is a caught creature (no enum) and the check applies only to the swim-away attempt (no purpose field); both carried as quotes',
      notes: `${OMITTED} (Sol O71)`,
    },
  ),
  row(
    'spell:dispel-evil-and-good',
    0,
    'For the duration, celestials, elementals, fey, fiends, and undead have disadvantage on attack rolls against you.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'celestials, elementals, fey, fiends, and undead',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'against you' },
    },
    'high',
    {
      basis: `${NEED_TYPE_HOLDER}; ${NEED_SELF_TARGET}`,
      notes: `${OMITTED} (Sol O72)`,
    },
  ),
  row(
    'spell:dominate-beast',
    0,
    'If you or creatures that are friendly to you are fighting it, it has advantage on the saving throw.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'while',
        quote: 'If you or creatures that are friendly to you are fighting it',
      },
    },
    'low',
    {
      notes:
        'heuristic scope "the saving throw" with no gate and no ability (Sol W69); applies to the initial Wisdom save',
    },
  ),
  row(
    'spell:dominate-monster',
    0,
    'If you or creatures that are friendly to you are fighting it, it has advantage on the saving throw.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'while',
        quote: 'If you or creatures that are friendly to you are fighting it',
      },
    },
    'low',
    {
      notes:
        'heuristic scope "the saving throw" with no gate and no ability (Sol W70); applies to the initial Wisdom save',
    },
  ),
  row(
    'spell:dominate-person',
    0,
    'If you or creatures that are friendly to you are fighting it, it has advantage on the saving throw.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'while',
        quote: 'If you or creatures that are friendly to you are fighting it',
      },
    },
    'low',
    {
      notes:
        'heuristic scope "the saving throw" with no gate and no ability (Sol W71); applies to the initial Wisdom save',
    },
  ),
  row(
    'spell:dream',
    0,
    'If you have a body part, lock of hair, clipping from a nail, or similar portion of the target’s body, the target makes its saving throw with disadvantage.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'while',
        quote:
          'If you have a body part, lock of hair, clipping from a nail, or similar portion of the target’s body',
      },
    },
    'high',
    {
      basis: `${NEED_GATE} (caster possesses a portion of the target)`,
      notes: `${OMITTED} (Sol O73)`,
    },
  ),
  row(
    'spell:enhance-ability',
    0,
    'Choose one of the following effects; the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['constitution'] }],
      window: {
        kind: 'until',
        quote:
          'the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks',
      },
    },
    'high',
    {
      basis:
        'only the chosen effect applies and no choice is typed on the record; the option name is carried inside window.quote (Sol W72)',
    },
  ),
  row(
    'spell:enhance-ability',
    1,
    'Choose one of the following effects; the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks. It also gains 2d6 temporary hit points, which are lost when the spell ends. Bull’s Strength. The target has advantage on Strength checks, and his or her carrying capacity doubles.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['strength'] }],
      window: {
        kind: 'until',
        quote: 'the target gains that effect until the spell ends',
      },
    },
    'high',
    {
      basis:
        'only the chosen effect (Bull’s Strength) applies and no choice is typed on the record; the option is not bound (Sol W73)',
      notes: 'heuristic scope included the carrying-capacity clause',
    },
  ),
  row(
    'spell:enhance-ability',
    2,
    'Choose one of the following effects; the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks. It also gains 2d6 temporary hit points, which are lost when the spell ends. Bull’s Strength. The target has advantage on Strength checks, and his or her carrying capacity doubles. Cat’s Grace. The target has advantage on Dexterity checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['dexterity'] }],
      window: {
        kind: 'until',
        quote: 'the target gains that effect until the spell ends',
      },
    },
    'high',
    {
      basis:
        'only the chosen effect (Cat’s Grace) applies and no choice is typed on the record; the option is not bound (Sol W74)',
    },
  ),
  row(
    'spell:enhance-ability',
    3,
    'Choose one of the following effects; the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks. It also gains 2d6 temporary hit points, which are lost when the spell ends. Bull’s Strength. The target has advantage on Strength checks, and his or her carrying capacity doubles. Cat’s Grace. The target has advantage on Dexterity checks. It also doesn’t take damage from falling 20 feet or less if it isn’t incapacitated. Eagle’s Splendor. The target has advantage on Charisma checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['charisma'] }],
      window: {
        kind: 'until',
        quote: 'the target gains that effect until the spell ends',
      },
    },
    'high',
    {
      basis:
        'only the chosen effect (Eagle’s Splendor) applies and no choice is typed on the record; the option is not bound (Sol W75)',
    },
  ),
  row(
    'spell:enhance-ability',
    4,
    'Choose one of the following effects; the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks. It also gains 2d6 temporary hit points, which are lost when the spell ends. Bull’s Strength. The target has advantage on Strength checks, and his or her carrying capacity doubles. Cat’s Grace. The target has advantage on Dexterity checks. It also doesn’t take damage from falling 20 feet or less if it isn’t incapacitated. Eagle’s Splendor. The target has advantage on Charisma checks. Fox’s Cunning. The target has advantage on Intelligence checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['intelligence'] }],
      window: {
        kind: 'until',
        quote: 'the target gains that effect until the spell ends',
      },
    },
    'high',
    {
      basis:
        'only the chosen effect (Fox’s Cunning) applies and no choice is typed on the record; the option is not bound (Sol W76)',
    },
  ),
  row(
    'spell:enhance-ability',
    5,
    'Choose one of the following effects; the target gains that effect until the spell ends. Bear’s Endurance. The target has advantage on Constitution checks. It also gains 2d6 temporary hit points, which are lost when the spell ends. Bull’s Strength. The target has advantage on Strength checks, and his or her carrying capacity doubles. Cat’s Grace. The target has advantage on Dexterity checks. It also doesn’t take damage from falling 20 feet or less if it isn’t incapacitated. Eagle’s Splendor. The target has advantage on Charisma checks. Fox’s Cunning. The target has advantage on Intelligence checks. Owl’s Wisdom. The target has advantage on Wisdom checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['wisdom'] }],
      window: {
        kind: 'until',
        quote: 'the target gains that effect until the spell ends',
      },
    },
    'high',
    {
      basis:
        'only the chosen effect (Owl’s Wisdom) applies and no choice is typed on the record; the option is not bound (Sol W77)',
    },
  ),
  row(
    'spell:enlarge-reduce',
    0,
    'Until the spell ends, the target also has advantage on Strength checks and Strength saving throws.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['strength'] },
        { category: 'savingThrow', ability: ['strength'] },
      ],
      window: { kind: 'until', quote: 'Until the spell ends' },
    },
    'high',
    {
      basis:
        'applies only under the Enlarge option (named in the preceding heading) and no choice is typed on the record (Sol W78)',
    },
  ),
  row(
    'spell:enlarge-reduce',
    1,
    'Until the spell ends, the target also has disadvantage on Strength checks and Strength saving throws.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['strength'] },
        { category: 'savingThrow', ability: ['strength'] },
      ],
      window: { kind: 'until', quote: 'Until the spell ends' },
    },
    'high',
    {
      basis:
        'applies only under the Reduce option (named in the preceding heading) and no choice is typed on the record (Sol W79)',
    },
  ),
  row(
    'spell:enthrall',
    0,
    'if you or your companions are fighting a creature, it has advantage on the save.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'while',
        quote: 'if you or your companions are fighting a creature',
      },
    },
    'low',
    {
      notes:
        'heuristic scope "the save" with no gate and no ability (Sol W80); the can’t-be-charmed automatic success is a separate rule',
    },
  ),
  row(
    'spell:enthrall',
    1,
    'On a failed save, the target has disadvantage on Wisdom (Perception) checks made to perceive any creature other than you until the spell ends or until the target can no longer hear you.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
        },
      ],
      window: {
        kind: 'until',
        quote:
          'On a failed save, the target has disadvantage on Wisdom (Perception) checks made to perceive any creature other than you until the spell ends or until the target can no longer hear you',
      },
    },
    'high',
    {
      basis: `${NEED_GATE}; the perceive-any-creature-other-than-you restriction and the ending on loss of hearing are carried only in that quote (Sol W81)`,
    },
  ),
  row(
    'spell:eyebite',
    0,
    'Sickened. The target has disadvantage on attack rolls and ability checks. At the end of each of its turns, it can make another Wisdom saving throw. If it succeeds, the effect ends.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }, { category: 'abilityCheck' }],
      window: {
        kind: 'until',
        quote:
          'Sickened. The target has disadvantage on attack rolls and ability checks. At the end of each of its turns, it can make another Wisdom saving throw. If it succeeds, the effect ends.',
      },
    },
    'high',
    {
      basis:
        'applies only under the Sickened option after a failed save and ends on a repeat-save success; no option or repeat-save binding exists (Sol W82)',
    },
  ),
  row(
    'spell:faerie-fire',
    0,
    'Any attack roll against an affected creature or object has advantage if the attacker can see it, and the affected creature or object can’t benefit from being invisible.',
    {
      mode: 'advantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack', reliesOn: ['sight'] }],
    },
    'low',
    { notes: `${OMITTED} (Sol O74)` },
  ),
  row(
    'spell:foresight',
    0,
    'For the duration, the target can’t be surprised and has advantage on attack rolls, ability checks, and saving throws.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        { category: 'attack' },
        { category: 'abilityCheck' },
        { category: 'savingThrow' },
      ],
    },
    'low',
    {
      notes:
        'heuristic: scope string "attack rolls, ability checks, and saving throws" (counted correct by Sol)',
    },
  ),
  row(
    'spell:foresight',
    1,
    'Additionally, other creatures have disadvantage on attack rolls against the target for the duration.',
    {
      mode: 'disadvantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack' }],
    },
    'low',
    {
      notes: 'heuristic: scope string "attack-rolls" (counted correct by Sol)',
    },
  ),
  row(
    'spell:gaseous-form',
    0,
    'The target has resistance to nonmagical damage, and it has advantage on Strength, Dexterity, and Constitution saving throws.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['strength', 'dexterity', 'constitution'],
        },
      ],
    },
    'low',
    { notes: 'heuristic: scope string only (counted correct by Sol)' },
  ),
  row(
    'spell:guiding-bolt',
    0,
    'On a hit, the target takes 4d6 radiant damage, and the next attack roll made against this target before the end of your next turn has advantage, thanks to the mystical dim light glittering on the target until then.',
    {
      mode: 'advantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack' }],
      window: {
        kind: 'until',
        quote:
          'On a hit, the target takes 4d6 radiant damage, and the next attack roll made against this target before the end of your next turn has advantage',
      },
    },
    'high',
    {
      basis: `${NEED_GATE} (only on a hit); the one-roll limit ("the next attack roll") has no typed field (Sol W83)`,
    },
  ),
  row(
    'spell:haste',
    0,
    'Until the spell ends, the target’s speed is doubled, it gains a +2 bonus to AC, it has advantage on Dexterity saving throws, and it gains an additional action on each of its turns.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['dexterity'] }],
    },
    'low',
    {
      notes:
        'heuristic scope included the additional-action clause, a separate benefit (Sol W84)',
    },
  ),
  row(
    'spell:heat-metal',
    0,
    'If it doesn’t drop the object, it has disadvantage on attack rolls and ability checks until the start of your next turn.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }, { category: 'abilityCheck' }],
      window: {
        kind: 'until',
        quote:
          'If it doesn’t drop the object, it has disadvantage on attack rolls and ability checks until the start of your next turn',
      },
    },
    'high',
    {
      basis: `${NEED_GATE} (only a creature that holds or wears the object and does not drop it); holder is that creature, not the object (Sol W85)`,
    },
  ),
  row(
    'spell:heroes-feast',
    0,
    'The creature is cured of all diseases and poison, becomes immune to poison and being frightened, and makes all Wisdom saving throws with advantage. Its hit point maximum also increases by 2d10, and it gains the same number of hit points. These benefits last for 24 hours.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: {
        kind: 'duration',
        quote: 'These benefits last for 24 hours',
        duration: { kind: 'timed', amount: 24, unit: 'hour' },
      },
    },
    'high',
    {
      basis:
        'the 24 hours begin only after the feast hour is consumed ("the beneficial effects don’t set in until this hour is over"); the delayed start has no typed field',
      notes: `${OMITTED} (Sol O75)`,
    },
  ),
  row(
    'spell:hideous-laughter',
    0,
    'The target has advantage on the saving throw if it’s triggered by damage.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: { kind: 'while', quote: 'if it’s triggered by damage' },
    },
    'high',
    {
      basis: `${NEED_GATE} (only the repeat save triggered by damage)`,
      notes:
        'heuristic: scope "the saving throw if it’s triggered by damage" (counted correct by Sol)',
    },
  ),
  row(
    'spell:holy-aura',
    0,
    'Creatures of your choice in that radius when you cast this spell shed dim light in a 5-foot radius and have advantage on all saving throws, and other creatures have disadvantage on attack rolls against them until the spell ends.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow' }],
      window: { kind: 'until', quote: 'until the spell ends' },
    },
    'low',
    { notes: `${OMITTED} (Sol O76)` },
  ),
  row(
    'spell:holy-aura',
    1,
    'Creatures of your choice in that radius when you cast this spell shed dim light in a 5-foot radius and have advantage on all saving throws, and other creatures have disadvantage on attack rolls against them until the spell ends.',
    {
      mode: 'disadvantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack' }],
      window: { kind: 'until', quote: 'until the spell ends' },
    },
    'low',
    { notes: `${OMITTED} (Sol O77)` },
  ),
  row(
    'spell:hunters-mark',
    0,
    'Until the spell ends, you deal an extra 1d6 damage to the target whenever you hit it with a weapon attack, and you have advantage on any Wisdom (Perception) or Wisdom (Survival) check you make to find it.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception', 'Survival'],
        },
      ],
      window: { kind: 'until', quote: 'Until the spell ends' },
    },
    'high',
    {
      basis:
        'the check applies only when made to find the marked creature; that purpose has no typed field',
      notes: 'heuristic: scope string only (counted correct by Sol)',
    },
  ),
  row(
    'spell:irresistible-dance',
    0,
    'While the target is affected by this spell, other creatures have advantage on attack rolls against it.',
    {
      mode: 'advantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack' }],
      window: {
        kind: 'while',
        quote: 'While the target is affected by this spell',
      },
    },
    'low',
    {
      notes: 'heuristic: scope string "attack-rolls" (counted correct by Sol)',
    },
  ),
  row(
    'spell:irresistible-dance',
    1,
    'A dancing creature must use all its movement to dance without leaving its space and has disadvantage on Dexterity saving throws and attack rolls.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'savingThrow', ability: ['dexterity'] },
        { category: 'attack' },
      ],
    },
    'low',
    { notes: `${OMITTED} (Sol O78)` },
  ),
  row(
    'spell:magic-circle',
    0,
    'The circle affects a creature of the chosen type in the following ways: • The creature can’t willingly enter the cylinder by nonmagical means. If the creature tries to use teleportation or interplanar travel to do so, it must first succeed on a Charisma saving throw. • The creature has disadvantage on attack rolls against targets within the cylinder.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'a creature of the chosen type',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'targets within the cylinder' },
    },
    'high',
    {
      basis:
        'holder is a creature of the caster-chosen type (no enum, no typed choice); the reverse-direction option (protecting targets outside the cylinder) is not typed (Sol W86)',
      notes:
        'heuristic: subject target (the protected side), scope "attack rolls against targets within the cylinder"',
    },
  ),
  row(
    'spell:meld-into-stone',
    0,
    'While merged with the stone, you can’t see what occurs outside it, and any Wisdom (Perception) checks you make to hear sounds outside it are made with disadvantage.',
    {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing'],
        },
      ],
      window: { kind: 'while', quote: 'While merged with the stone' },
    },
    'low',
    { notes: `${OMITTED} (Sol O79)` },
  ),
  row(
    'spell:modify-memory',
    0,
    'If you are fighting the creature, it has advantage on the saving throw.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      window: { kind: 'while', quote: 'If you are fighting the creature' },
    },
    'low',
    {
      notes:
        'heuristic scope "the saving throw" with no gate and no ability (Sol W87)',
    },
  ),
  row(
    'spell:moonbeam',
    0,
    'A shapechanger makes its saving throw with disadvantage.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A shapechanger',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'high',
    {
      basis: NEED_TYPE_HOLDER,
      notes: `${OMITTED} (Sol O80)`,
    },
  ),
  row(
    'spell:protection-from-evil-and-good',
    0,
    'If the target is already charmed, frightened, or possessed by such a creature, the target has advantage on any new saving throw against the relevant effect.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: [
            'charmed',
            'frightened',
            'possessed by such a creature',
          ],
        },
      ],
      window: {
        kind: 'while',
        quote:
          'If the target is already charmed, frightened, or possessed by such a creature',
      },
    },
    'high',
    {
      basis:
        '"the relevant effect" and "such a creature" refer back to the six listed creature types, which have no typed field here (Sol W88)',
    },
  ),
  row(
    'spell:protection-from-evil-and-good',
    1,
    'Until the spell ends, one willing creature you touch is protected against certain types of creatures: aberrations, celestials, elementals, fey, fiends, and undead. The protection grants several benefits. Creatures of those types have disadvantage on attack rolls against the target.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'Creatures of those types',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'against the target' },
    },
    'high',
    {
      basis: `${NEED_TYPE_HOLDER} (aberrations, celestials, elementals, fey, fiends, undead); target kind for the spell’s own target is also missing`,
      notes: `${OMITTED} (Sol O81)`,
    },
  ),
  row(
    'spell:protection-from-poison',
    0,
    'For the duration, the target has advantage on saving throws against being poisoned, and it has resistance to poison damage.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being poisoned'] }],
    },
    'low',
    {
      notes:
        'heuristic scope included the poison-resistance clause, a separate effect (Sol W89)',
    },
  ),
  row(
    'spell:resurrection',
    0,
    'Casting this spell to restore life to a creature that has been dead for one year or longer taxes you greatly. Until you finish a long rest, you can’t cast spells again, and you have disadvantage on all attack rolls, ability checks, and saving throws.',
    {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        { category: 'attack' },
        { category: 'abilityCheck' },
        { category: 'savingThrow' },
      ],
      window: {
        kind: 'until',
        quote:
          'Casting this spell to restore life to a creature that has been dead for one year or longer taxes you greatly. Until you finish a long rest',
      },
    },
    'high',
    {
      basis: `${NEED_GATE} (only when the creature has been dead for one year or longer) (Sol W90)`,
    },
  ),
  row(
    'spell:shatter',
    0,
    'A creature made of inorganic material such as stone, crystal, or metal has disadvantage on this saving throw.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote:
        'A creature made of inorganic material such as stone, crystal, or metal',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'high',
    {
      basis: NEED_TYPE_HOLDER,
      notes: `${OMITTED} (Sol O82)`,
    },
  ),
  row(
    'spell:shocking-grasp',
    0,
    'Make a melee spell attack against the target. You have advantage on the attack roll if the target is wearing armor made of metal.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'attack', attackForm: ['melee', 'spell'] }],
      target: {
        kind: 'quoted',
        quote: 'the target is wearing armor made of metal',
      },
    },
    'low',
    {
      notes:
        'heuristic: scope "the attack roll if the target is wearing armor made of metal" (counted correct by Sol)',
    },
  ),
  row(
    'spell:sunbeam',
    0,
    'Undead and oozes have disadvantage on this saving throw.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'Undead and oozes',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'high',
    {
      basis: NEED_TYPE_HOLDER,
      notes: `${OMITTED} (Sol O83)`,
    },
  ),
  row(
    'spell:sunburst',
    0,
    'Undead and oozes have disadvantage on this saving throw.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'Undead and oozes',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'high',
    {
      basis: NEED_TYPE_HOLDER,
      notes: `${OMITTED} (Sol O84)`,
    },
  ),
  row(
    'spell:symbol',
    0,
    'Discord. Each target must make a Constitution saving throw. On a failed save, a target bickers and argues with other creatures for 1 minute. During this time, it is incapable of meaningful communication and has disadvantage on attack rolls and ability checks.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }, { category: 'abilityCheck' }],
      window: {
        kind: 'duration',
        quote:
          'On a failed save, a target bickers and argues with other creatures for 1 minute',
        duration: { kind: 'timed', amount: 1, unit: 'minute' },
      },
    },
    'high',
    {
      basis: `${NEED_GATE} (Discord glyph option and a failed Constitution save; the option is not typed) (Sol W91)`,
    },
  ),
  row(
    'spell:true-strike',
    0,
    'On your next turn, you gain advantage on your first attack roll against the target, provided that this spell hasn’t ended.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'against the target' },
      window: { kind: 'first-turn', quote: 'On your next turn' },
    },
    'high',
    {
      basis:
        'schema lacks a target kind for the spell’s own target and a one-roll limit ("your first attack roll"); the "provided that this spell hasn’t ended" proviso is not typed (Sol W92)',
      notes: 'heuristic: scope string without the next-turn timing',
    },
  ),
  row(
    'spell:vicious-mockery',
    0,
    'If the target can hear you (though it need not understand you), it must succeed on a Wisdom saving throw or take 1d4 psychic damage and have disadvantage on the next attack roll it makes before the end of its next turn.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }],
      window: {
        kind: 'until',
        quote:
          'have disadvantage on the next attack roll it makes before the end of its next turn',
      },
    },
    'high',
    {
      basis: `${NEED_GATE} (the target can hear the caster and fails its Wisdom save); the one-roll limit ("the next attack roll") has no typed field (Sol W93)`,
    },
  ),
  row(
    'spell:wish',
    0,
    'You undo a single recent event by forcing a reroll of any roll made within the last round (including your last turn). Reality reshapes itself to accommodate the new result. For example, a wish spell could undo an opponent’s successful save, a foe’s critical hit, or a friend’s failed save. You can force the reroll to be made with advantage or disadvantage, and you can choose whether to use the reroll or the original roll.',
    {
      mode: 'advantage',
      holder: 'quoted',
      holderQuote: 'any roll made within the last round',
      rolls: [
        { category: 'attack' },
        { category: 'abilityCheck' },
        { category: 'savingThrow' },
      ],
    },
    'high',
    {
      basis:
        'the caster CHOOSES advantage or disadvantage; schema has one mode per entry, so two entries (this and index 1) are emitted and neither applies unless chosen; the rerolled roll category is any roll and has no enum',
      notes: `${OMITTED} (Sol O85); advantage half`,
    },
  ),
  row(
    'spell:wish',
    1,
    'You undo a single recent event by forcing a reroll of any roll made within the last round (including your last turn). Reality reshapes itself to accommodate the new result. For example, a wish spell could undo an opponent’s successful save, a foe’s critical hit, or a friend’s failed save. You can force the reroll to be made with advantage or disadvantage, and you can choose whether to use the reroll or the original roll.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'any roll made within the last round',
      rolls: [
        { category: 'attack' },
        { category: 'abilityCheck' },
        { category: 'savingThrow' },
      ],
    },
    'high',
    {
      basis:
        'the caster CHOOSES advantage or disadvantage; schema has one mode per entry, so two entries (index 0 and this) are emitted and neither applies unless chosen; the rerolled roll category is any roll and has no enum',
      notes: `${OMITTED} (Sol O85); disadvantage half`,
    },
  ),
];

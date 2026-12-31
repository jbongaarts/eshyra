import type { RollModifierValue } from '../rollModifierShape.js';
import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for the spells emitter group (eshyra-vwcl.2).
 * Every row is an explicit decision by the model named in `decidedBy`, read
 * from the printed sentence of the owning spell (`description` plus
 * `higherLevels`). Kept sorted by (recordKey, path, ordinal).
 *
 * Conventions used by this table:
 * - A spell-wide effect ("for the duration", "until the spell ends") carries
 *   no window: the spell's own typed duration already bounds it. A printed
 *   narrower span is a `window`.
 * - A printed condition with no enum kind (size, "fighting it", a proviso) is
 *   a `quoted` gate with the printed words; it is not interpretive doubt, so
 *   the row stays `low`.
 * - A holder or an attack target no enum can name uses the `quoted` fallback
 *   with the printed words, and the row is `high` and says so.
 * - A caster-chosen option is carried by `binding.optionQuote`; its row's
 *   sourceText is narrowed to that option.
 */

const DECIDER = 'claude-sonnet-5-5';
const SOL = 'gpt-6.2-sol';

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

const REROLL = {
  kind: 'reroll',
  quote:
    'You undo a single recent event by forcing a reroll of any roll made within the last round (including your last turn).',
} as const;

const OMITTED = 'omitted by the heuristic (Sol audit); added by the census';

export const SPELL_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  row(
    'spell:arcane-hand',
    0,
    'Forceful Hand. The hand attempts to push a creature within 5 feet of it in a direction you choose. Make a check with the hand’s Strength contested by the Strength (Athletics) check of the target. If the target is Medium or smaller, you have advantage on the check.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          purposeQuote:
            'push a creature within 5 feet of it in a direction you choose',
          instrumentQuote: 'the hand’s Strength',
          againstQuotes: [
            'contested by the Strength (Athletics) check of the target',
          ],
        },
      ],
      gates: [{ kind: 'quoted', quote: 'If the target is Medium or smaller' }],
    },
    'low',
    {
      notes:
        'Forceful Hand: the push is a check with the hand’s Strength contested by the target’s Strength (Athletics) check (Sol R8). The size condition is a quoted gate (no size gate kind).',
    },
  ),
  row(
    'spell:arcane-hand',
    1,
    'Grasping Hand. The hand attempts to grapple a Huge or smaller creature within 5 feet of it. You use the hand’s Strength score to resolve the grapple. If the target is Medium or smaller, you have advantage on the check.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          purposeQuote: 'resolve the grapple',
          instrumentQuote: 'the hand’s Strength',
        },
      ],
      gates: [{ kind: 'quoted', quote: 'If the target is Medium or smaller' }],
    },
    'low',
    {
      notes:
        'Grasping Hand: the grapple check uses the hand’s Strength score and is not the contested push of Forceful Hand (Sol R8). The size condition is a quoted gate (no size gate kind).',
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
  {
    recordKey: 'spell:bestow-curse',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Choose one ability score. While cursed, the target has disadvantage on ability checks and saving throws made with that ability score.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
          chosenAbilityQuote: 'made with that ability score',
        },
        {
          category: 'savingThrow',
          chosenAbilityQuote: 'made with that ability score',
        },
      ],
      window: { kind: 'while', quote: 'While cursed' },
      binding: { optionQuote: 'Choose one ability score' },
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A17): the option quote supplies the one selection and both roll scopes refer to that same chosen ability.',
    notes: 'A17: SCHEMA (chosenAbilityQuote).',
  },
  row(
    'spell:bestow-curse',
    1,
    'While cursed, the target has disadvantage on attack rolls against you.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }],
      target: { kind: 'self', quote: 'against you' },
      window: { kind: 'while', quote: 'While cursed' },
      binding: {
        optionQuote:
          'While cursed, the target has disadvantage on attack rolls against you',
      },
    },
    'low',
    {
      notes:
        'curse option is unnamed in print; the option’s own sentence identifies it',
    },
  ),
  {
    recordKey: 'spell:blight',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'The target must make a Constitution saving throw. The target takes 8d8 necrotic damage on a failed save, or half as much damage on a successful one. This spell has no effect on undead or constructs. If you target a plant creature or a magical plant, it makes the saving throw with disadvantage, and the spell deals maximum damage to it.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
      gates: [
        {
          kind: 'quoted',
          quote: 'If you target a plant creature or a magical plant',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A18): a quoted disjunctive gate; a typed plant-creature filter would drop magical plants outside the creature type.',
    notes:
      'A18: CHANGE (holderQualifier replaced by quoted gate; sourceText widened). Sol O69 origin retained.',
  },
  row(
    'spell:blur',
    0,
    'For the duration, any creature has disadvantage on attack rolls against you. An attacker is immune to this effect if it doesn’t rely on sight, as with blindsight, or can see through illusions, as with truesight.',
    {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack', reliesOn: ['sight'] }],
      exclusions: [{ quote: 'can see through illusions, as with truesight' }],
    },
    'low',
    {
      notes:
        'immunity of attackers that do not rely on sight is typed as reliesOn sight; immunity of attackers that see through illusions is an exclusion',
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
      gates: [
        {
          kind: 'quoted',
          quote: 'if you or your companions are fighting it',
        },
      ],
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
      holderQualifier: { creatureTypes: ['undead'], quote: 'an undead target' },
      rolls: [{ category: 'attack' }],
      target: { kind: 'self', quote: 'against you' },
      gates: [{ kind: 'on-hit', quote: 'If you hit an undead target' }],
      window: { kind: 'until', quote: 'until the end of your next turn' },
    },
    'low',
    {
      notes:
        'the hit gate and the undead qualifier overlap in one printed phrase and both are typed',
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
      binding: { optionQuote: 'Blinding Sickness' },
    },
    'low',
    {
      notes:
        'disease option is the caster’s choice; its printed name is the binding. "is blinded" is a separate condition, not a roll scope',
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
      binding: { optionQuote: 'Filth Fever' },
    },
    'low',
    {
      notes:
        'disease option is the caster’s choice; its printed name is the binding',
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
      binding: { optionQuote: 'Flesh Rot' },
    },
    'low',
    {
      notes:
        'disease option is the caster’s choice; its printed name is the binding. "vulnerability to all damage" is a separate effect',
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
      binding: { optionQuote: 'Mindfire' },
    },
    'low',
    {
      notes:
        'disease option is the caster’s choice; its printed name is the binding. the confusion-like behavior is a separate effect',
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
      binding: { optionQuote: 'Seizure' },
    },
    'low',
    {
      notes:
        'disease option is the caster’s choice; its printed name is the binding',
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
      binding: { optionQuote: 'Slimy Doom' },
    },
    'low',
    {
      notes:
        'disease option is the caster’s choice; its printed name is the binding',
    },
  ),
  {
    recordKey: 'spell:control-water',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A creature caught in the vortex can use its action to try to swim away from the vortex as described above, but has disadvantage on the Strength (Athletics) check to do so.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A creature caught in the vortex',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          skill: ['Athletics'],
          purposeQuote: 'to try to swim away from the vortex',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'low',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A19): KEEP. The caught creature has disadvantage on the Strength (Athletics) check to swim away; the holder and purpose quotes preserve the scope.',
    notes: 'Sol O71 origin retained.',
  },
  row(
    'spell:dispel-evil-and-good',
    0,
    'For the duration, celestials, elementals, fey, fiends, and undead have disadvantage on attack rolls against you.',
    {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      holderQualifier: {
        creatureTypes: ['celestial', 'elemental', 'fey', 'fiend', 'undead'],
        quote: 'celestials, elementals, fey, fiends, and undead',
      },
      rolls: [{ category: 'attack' }],
    },
    'low',
    { notes: `${OMITTED} (Sol O72)` },
  ),
  {
    ...row(
      'spell:dominate-beast',
      0,
      'It must succeed on a Wisdom saving throw or be charmed by you for the duration. If you or creatures that are friendly to you are fighting it, it has advantage on the saving throw.',
      {
        mode: 'advantage',
        holder: 'target',
        rolls: [
          {
            category: 'savingThrow',
            ability: ['wisdom'],
            purposeQuote:
              'succeed on a Wisdom saving throw or be charmed by you for the duration',
          },
        ],
        gates: [
          {
            kind: 'quoted',
            quote:
              'If you or creatures that are friendly to you are fighting it',
          },
        ],
      },
      'high',
      {
        basis:
          'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.12): KEEP. The advantage clause names "the saving throw" of the preceding sentence (the initial save to resist the charm). The later "new Wisdom saving throw" each time the target takes damage is a separate printed sentence that prints no advantage, so the row is scoped to the initial save by purposeQuote; whether the fighting clause also governs the damage-triggered save is not printed.',
        notes:
          'Sol R8: the row now separates the initial save (this row) from the damage-triggered new save while the caster is still fighting the target',
      },
    ),
    decidedBy: 'gpt-6.2-sol',
  },
  {
    ...row(
      'spell:dominate-monster',
      0,
      'It must succeed on a Wisdom saving throw or be charmed by you for the duration. If you or creatures that are friendly to you are fighting it, it has advantage on the saving throw.',
      {
        mode: 'advantage',
        holder: 'target',
        rolls: [
          {
            category: 'savingThrow',
            ability: ['wisdom'],
            purposeQuote:
              'succeed on a Wisdom saving throw or be charmed by you for the duration',
          },
        ],
        gates: [
          {
            kind: 'quoted',
            quote:
              'If you or creatures that are friendly to you are fighting it',
          },
        ],
      },
      'high',
      {
        basis:
          'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.12): KEEP. The advantage clause names "the saving throw" of the preceding sentence (the initial save to resist the charm). The later "new Wisdom saving throw" each time the target takes damage is a separate printed sentence that prints no advantage, so the row is scoped to the initial save by purposeQuote; whether the fighting clause also governs the damage-triggered save is not printed.',
        notes:
          'Sol R8: the row now separates the initial save (this row) from the damage-triggered new save while the caster is still fighting the target',
      },
    ),
    decidedBy: 'gpt-6.2-sol',
  },
  {
    ...row(
      'spell:dominate-person',
      0,
      'It must succeed on a Wisdom saving throw or be charmed by you for the duration. If you or creatures that are friendly to you are fighting it, it has advantage on the saving throw.',
      {
        mode: 'advantage',
        holder: 'target',
        rolls: [
          {
            category: 'savingThrow',
            ability: ['wisdom'],
            purposeQuote:
              'succeed on a Wisdom saving throw or be charmed by you for the duration',
          },
        ],
        gates: [
          {
            kind: 'quoted',
            quote:
              'If you or creatures that are friendly to you are fighting it',
          },
        ],
      },
      'high',
      {
        basis:
          'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.12): KEEP. The advantage clause names "the saving throw" of the preceding sentence (the initial save to resist the charm). The later "new Wisdom saving throw" each time the target takes damage is a separate printed sentence that prints no advantage, so the row is scoped to the initial save by purposeQuote; whether the fighting clause also governs the damage-triggered save is not printed.',
        notes:
          'Sol R8: the row now separates the initial save (this row) from the damage-triggered new save while the caster is still fighting the target',
      },
    ),
    decidedBy: 'gpt-6.2-sol',
  },
  row(
    'spell:dream',
    0,
    'If you have a body part, lock of hair, clipping from a nail, or similar portion of the target’s body, the target makes its saving throw with disadvantage.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      gates: [
        {
          kind: 'quoted',
          quote:
            'If you have a body part, lock of hair, clipping from a nail, or similar portion of the target’s body',
        },
      ],
    },
    'low',
    { notes: `${OMITTED} (Sol O73)` },
  ),
  row(
    'spell:enhance-ability',
    0,
    'Bear’s Endurance. The target has advantage on Constitution checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['constitution'] }],
      binding: { optionQuote: 'Bear’s Endurance' },
    },
    'low',
    {
      notes: 'only the chosen option applies; its printed name is the binding',
    },
  ),
  row(
    'spell:enhance-ability',
    1,
    'Bull’s Strength. The target has advantage on Strength checks, and his or her carrying capacity doubles.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['strength'] }],
      binding: { optionQuote: 'Bull’s Strength' },
    },
    'low',
    {
      notes: 'only the chosen option applies; its printed name is the binding',
    },
  ),
  row(
    'spell:enhance-ability',
    2,
    'Cat’s Grace. The target has advantage on Dexterity checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['dexterity'] }],
      binding: { optionQuote: 'Cat’s Grace' },
    },
    'low',
    {
      notes: 'only the chosen option applies; its printed name is the binding',
    },
  ),
  row(
    'spell:enhance-ability',
    3,
    'Eagle’s Splendor. The target has advantage on Charisma checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['charisma'] }],
      binding: { optionQuote: 'Eagle’s Splendor' },
    },
    'low',
    {
      notes: 'only the chosen option applies; its printed name is the binding',
    },
  ),
  row(
    'spell:enhance-ability',
    4,
    'Fox’s Cunning. The target has advantage on Intelligence checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['intelligence'] }],
      binding: { optionQuote: 'Fox’s Cunning' },
    },
    'low',
    {
      notes: 'only the chosen option applies; its printed name is the binding',
    },
  ),
  row(
    'spell:enhance-ability',
    5,
    'Owl’s Wisdom. The target has advantage on Wisdom checks.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'abilityCheck', ability: ['wisdom'] }],
      binding: { optionQuote: 'Owl’s Wisdom' },
    },
    'low',
    {
      notes: 'only the chosen option applies; its printed name is the binding',
    },
  ),
  row(
    'spell:enlarge-reduce',
    0,
    'Enlarge. The target’s size doubles in all dimensions, and its weight is multiplied by eight. This growth increases its size by one category— from Medium to Large, for example. If there isn’t enough room for the target to double its size, the creature or object attains the maximum possible size in the space available. Until the spell ends, the target also has advantage on Strength checks and Strength saving throws.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['strength'] },
        { category: 'savingThrow', ability: ['strength'] },
      ],
      binding: { optionQuote: 'Enlarge' },
    },
    'low',
    {
      notes:
        'applies only under the Enlarge option; its printed name is the binding',
    },
  ),
  row(
    'spell:enlarge-reduce',
    1,
    'Reduce. The target’s size is halved in all dimensions, and its weight is reduced to one-eighth of normal. This reduction decreases its size by one category—from Medium to Small, for example. Until the spell ends, the target also has disadvantage on Strength checks and Strength saving throws.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        { category: 'abilityCheck', ability: ['strength'] },
        { category: 'savingThrow', ability: ['strength'] },
      ],
      binding: { optionQuote: 'Reduce' },
    },
    'low',
    {
      notes:
        'applies only under the Reduce option; its printed name is the binding',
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
      gates: [
        {
          kind: 'quoted',
          quote: 'if you or your companions are fighting a creature',
        },
      ],
    },
    'low',
    {
      notes: 'the can’t-be-charmed automatic success is a separate rule',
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
          purposeQuote: 'to perceive any creature other than you',
        },
      ],
      gates: [{ kind: 'on-failed-save', quote: 'On a failed save' }],
      window: {
        kind: 'until',
        quote:
          'until the spell ends or until the target can no longer hear you',
      },
    },
    'low',
    {},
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
          'it can make another Wisdom saving throw. If it succeeds, the effect ends',
      },
      binding: { optionQuote: 'Sickened' },
    },
    'low',
    {
      notes:
        'applies only under the Sickened option; the effect ends on a repeat-save success',
    },
  ),
  {
    ...row(
      'spell:faerie-fire',
      0,
      'Any attack roll against an affected creature or object has advantage if the attacker can see it, and the affected creature or object can’t benefit from being invisible.',
      {
        mode: 'advantage',
        holder: 'attackers-against-target',
        rolls: [{ category: 'attack' }],
        target: { kind: 'quoted', quote: 'an affected creature or object' },
        gates: [{ kind: 'can-perceive', quote: 'if the attacker can see it' }],
      },
      'low',
      {
        notes: `${OMITTED} (Sol O74); Sol R8: the printed gate is that THIS attacker can see THIS affected creature or object, not a sight-dependent attack scope`,
      },
    ),
    decidedBy: 'claude-opus-5-6',
  },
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
      rolls: [
        {
          category: 'attack',
          occurrence: { kind: 'next', quote: 'the next attack roll' },
        },
      ],
      gates: [{ kind: 'on-hit', quote: 'On a hit' }],
      window: { kind: 'until', quote: 'before the end of your next turn' },
    },
    'low',
    {},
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
    'If a creature is holding or wearing the object and takes the damage from it, the creature must succeed on a Constitution saving throw or drop the object if it can. If it doesn’t drop the object, it has disadvantage on attack rolls and ability checks until the start of your next turn.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote:
        'a creature is holding or wearing the object and takes the damage from it',
      rolls: [{ category: 'attack' }, { category: 'abilityCheck' }],
      gates: [{ kind: 'quoted', quote: 'If it doesn’t drop the object' }],
      window: { kind: 'until', quote: 'until the start of your next turn' },
    },
    'low',
    {
      notes:
        'Sol R8: the spell targets an object; the holder is the creature holding or wearing it that takes the damage and does not drop it (quoted holder, not target)',
    },
  ),
  {
    ...row(
      'spell:heroes-feast',
      0,
      'The feast takes 1 hour to consume and disappears at the end of that time, and the beneficial effects don’t set in until this hour is over. Up to twelve other creatures can partake of the feast. A creature that partakes of the feast gains several benefits. The creature is cured of all diseases and poison, becomes immune to poison and being frightened, and makes all Wisdom saving throws with advantage. Its hit point maximum also increases by 2d10, and it gains the same number of hit points. These benefits last for 24 hours.',
      {
        mode: 'advantage',
        holder: 'quoted',
        holderQuote: 'A creature that partakes of the feast',
        rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
        window: {
          kind: 'duration',
          quote: 'These benefits last for 24 hours',
          startsAfterQuote:
            'the beneficial effects don’t set in until this hour is over',
          duration: { kind: 'timed', amount: 24, unit: 'hour' },
        },
      },
      'low',
      { notes: `${OMITTED} (Sol O75)` },
    ),
    decidedBy: 'claude-opus-5-6',
  },
  row(
    'spell:hideous-laughter',
    0,
    'The target has advantage on the saving throw if it’s triggered by damage.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['wisdom'],
          occurrence: {
            kind: 'repeat-save',
            quote: 'the saving throw if it’s triggered by damage',
          },
        },
      ],
      gates: [{ kind: 'quoted', quote: 'if it’s triggered by damage' }],
    },
    'low',
    {
      notes:
        'the repeat save is the only save that can be triggered by damage; the ability is the spell’s Wisdom save',
    },
  ),
  row(
    'spell:holy-aura',
    0,
    'Divine light washes out from you and coalesces in a soft radiance in a 30-foot radius around you. Creatures of your choice in that radius when you cast this spell shed dim light in a 5-foot radius and have advantage on all saving throws, and other creatures have disadvantage on attack rolls against them until the spell ends.',
    {
      mode: 'advantage',
      holder: 'creatures-in-area',
      area: {
        shape: 'radius',
        feet: 30,
        quote: 'in a 30-foot radius around you',
      },
      selectionQuote:
        'Creatures of your choice in that radius when you cast this spell',
      rolls: [{ category: 'savingThrow' }],
      window: { kind: 'until', quote: 'until the spell ends' },
    },
    'low',
    {
      notes: `${OMITTED} (Sol O76); Sol R8: the holders are the creatures the caster chooses within 30 feet at casting (selectionQuote), so a creature entering later is not a protected holder`,
    },
  ),
  {
    ...row(
      'spell:holy-aura',
      1,
      'Divine light washes out from you and coalesces in a soft radiance in a 30-foot radius around you. Creatures of your choice in that radius when you cast this spell shed dim light in a 5-foot radius and have advantage on all saving throws, and other creatures have disadvantage on attack rolls against them until the spell ends.',
      {
        mode: 'disadvantage',
        holder: 'attackers-against-target',
        area: {
          shape: 'radius',
          feet: 30,
          quote: 'in a 30-foot radius around you',
        },
        selectionQuote:
          'Creatures of your choice in that radius when you cast this spell',
        rolls: [{ category: 'attack' }],
        gates: [
          {
            kind: 'quoted',
            quote:
              'other creatures have disadvantage on attack rolls against them',
          },
        ],
        window: { kind: 'until', quote: 'until the spell ends' },
      },
      'low',
      {
        notes: `${OMITTED} (Sol O77); Sol R8: the attacked targets are the creatures chosen at casting within 30 feet (selectionQuote)`,
      },
    ),
    decidedBy: 'claude-opus-5-6',
  },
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
          purposeQuote: 'to find it',
        },
      ],
      window: { kind: 'until', quote: 'Until the spell ends' },
    },
    'low',
    {},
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
  {
    recordKey: 'spell:magic-circle',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Choose one or more of the following types of creatures: celestials, elementals, fey, fiends, or undead. The circle affects a creature of the chosen type in the following ways: • The creature can’t willingly enter the cylinder by nonmagical means. If the creature tries to use teleportation or interplanar travel to do so, it must first succeed on a Charisma saving throw. • The creature has disadvantage on attack rolls against targets within the cylinder. • Targets within the cylinder can’t be charmed, frightened, or possessed by the creature. When you cast this spell, you can elect to cause its magic to operate in the reverse direction, preventing a creature of the specified type from leaving the cylinder and protecting targets outside it.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'a creature of the chosen type',
      rolls: [{ category: 'attack' }],
      target: {
        kind: 'quoted',
        quote: 'targets within the cylinder',
        reverseQuote:
          'When you cast this spell, you can elect to cause its magic to operate in the reverse direction, preventing a creature of the specified type from leaving the cylinder and protecting targets outside it.',
      },
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A20): the caster-elected reversal of the target restriction is typed in target.reverseQuote; the holder quote refers to the creature types the caster selects from the printed list.',
    notes: 'A20: SCHEMA (target.reverseQuote; sourceText widened).',
  },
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
          purposeQuote: 'to hear sounds outside it',
        },
      ],
      window: { kind: 'while', quote: 'While merged with the stone' },
    },
    'low',
    {
      notes: `${OMITTED} (Sol O79); Sol R8: only checks to hear sounds outside the stone are penalized`,
    },
  ),
  row(
    'spell:modify-memory',
    0,
    'If you are fighting the creature, it has advantage on the saving throw.',
    {
      mode: 'advantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['wisdom'] }],
      gates: [{ kind: 'quoted', quote: 'If you are fighting the creature' }],
    },
    'low',
    {},
  ),
  row(
    'spell:moonbeam',
    0,
    'A shapechanger makes its saving throw with disadvantage.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
      gates: [{ kind: 'quoted', quote: 'A shapechanger' }],
    },
    'low',
    {
      notes: `shapechanger is not one of the 14 creature types, so it is a quoted gate; ${OMITTED} (Sol O80)`,
    },
  ),
  row(
    'spell:protection-from-evil-and-good',
    0,
    'Until the spell ends, one willing creature you touch is protected against certain types of creatures: aberrations, celestials, elementals, fey, fiends, and undead. The protection grants several benefits. Creatures of those types have disadvantage on attack rolls against the target. The target also can’t be charmed, frightened, or possessed by them. If the target is already charmed, frightened, or possessed by such a creature, the target has advantage on any new saving throw against the relevant effect.',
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
          purposeQuote: 'new saving throw against the relevant effect',
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote:
            'If the target is already charmed, frightened, or possessed by such a creature',
        },
      ],
    },
    'low',
    {
      notes:
        'Sol R8: the advantage is on a NEW save against that same pre-existing charm, fright or possession (purposeQuote), so an unrelated ongoing charm save is not eligible; the creature-type antecedent of "such a creature" is now inside sourceText',
    },
  ),
  row(
    'spell:protection-from-evil-and-good',
    1,
    'Until the spell ends, one willing creature you touch is protected against certain types of creatures: aberrations, celestials, elementals, fey, fiends, and undead. The protection grants several benefits. Creatures of those types have disadvantage on attack rolls against the target.',
    {
      mode: 'disadvantage',
      holder: 'attackers-against-target',
      holderQualifier: {
        creatureTypes: [
          'aberration',
          'celestial',
          'elemental',
          'fey',
          'fiend',
          'undead',
        ],
        quote: 'aberrations, celestials, elementals, fey, fiends, and undead',
      },
      rolls: [{ category: 'attack' }],
    },
    'low',
    { notes: `${OMITTED} (Sol O81)` },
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
      gates: [
        {
          kind: 'quoted',
          quote:
            'Casting this spell to restore life to a creature that has been dead for one year or longer',
        },
      ],
      window: { kind: 'until', quote: 'Until you finish a long rest' },
    },
    'low',
    {},
  ),
  row(
    'spell:shatter',
    0,
    'A creature made of inorganic material such as stone, crystal, or metal has disadvantage on this saving throw.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
      gates: [
        {
          kind: 'quoted',
          quote: 'made of inorganic material such as stone, crystal, or metal',
        },
      ],
    },
    'low',
    {
      notes: `inorganic material is not a creature type, so it is a quoted gate; ${OMITTED} (Sol O82)`,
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
      target: { kind: 'record-target', quote: 'against the target' },
      gates: [
        {
          kind: 'quoted',
          quote: 'if the target is wearing armor made of metal',
        },
      ],
    },
    'low',
    {},
  ),
  row(
    'spell:sunbeam',
    0,
    'Undead and oozes have disadvantage on this saving throw.',
    {
      mode: 'disadvantage',
      holder: 'target',
      holderQualifier: {
        creatureTypes: ['undead', 'ooze'],
        quote: 'Undead and oozes',
      },
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'low',
    { notes: `${OMITTED} (Sol O83)` },
  ),
  row(
    'spell:sunburst',
    0,
    'Undead and oozes have disadvantage on this saving throw.',
    {
      mode: 'disadvantage',
      holder: 'target',
      holderQualifier: {
        creatureTypes: ['undead', 'ooze'],
        quote: 'Undead and oozes',
      },
      rolls: [{ category: 'savingThrow', ability: ['constitution'] }],
    },
    'low',
    { notes: `${OMITTED} (Sol O84)` },
  ),
  row(
    'spell:symbol',
    0,
    'Discord. Each target must make a Constitution saving throw. On a failed save, a target bickers and argues with other creatures for 1 minute. During this time, it is incapable of meaningful communication and has disadvantage on attack rolls and ability checks.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [{ category: 'attack' }, { category: 'abilityCheck' }],
      gates: [{ kind: 'on-failed-save', quote: 'On a failed save' }],
      window: {
        kind: 'duration',
        quote: 'for 1 minute',
        duration: { kind: 'timed', amount: 1, unit: 'minute' },
      },
      binding: { optionQuote: 'Discord' },
    },
    'low',
    {},
  ),
  row(
    'spell:true-strike',
    0,
    'On your next turn, you gain advantage on your first attack roll against the target, provided that this spell hasn’t ended.',
    {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          occurrence: { kind: 'first', quote: 'your first attack roll' },
        },
      ],
      target: { kind: 'record-target', quote: 'against the target' },
      gates: [
        {
          kind: 'quoted',
          quote: 'provided that this spell hasn’t ended',
        },
      ],
      window: { kind: 'first-turn', quote: 'On your next turn' },
    },
    'low',
    {},
  ),
  row(
    'spell:vicious-mockery',
    0,
    'If the target can hear you (though it need not understand you), it must succeed on a Wisdom saving throw or take 1d4 psychic damage and have disadvantage on the next attack roll it makes before the end of its next turn.',
    {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'attack',
          occurrence: { kind: 'next', quote: 'the next attack roll' },
        },
      ],
      gates: [
        { kind: 'can-perceive', quote: 'If the target can hear you' },
        {
          kind: 'on-failed-save',
          quote:
            'it must succeed on a Wisdom saving throw or take 1d4 psychic damage',
        },
      ],
      window: { kind: 'until', quote: 'before the end of its next turn' },
    },
    'low',
    {},
  ),
  {
    recordKey: 'spell:wish',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You undo a single recent event by forcing a reroll of any roll made within the last round (including your last turn). Reality reshapes itself to accommodate the new result. For example, a wish spell could undo an opponent’s successful save, a foe’s critical hit, or a friend’s failed save. You can force the reroll to be made with advantage or disadvantage, and you can choose whether to use the reroll or the original roll.',
    value: {
      mode: 'chosen',
      modeQuote: 'with advantage or disadvantage',
      holder: 'quoted',
      holderQuote: 'any roll made within the last round',
      rolls: [
        { category: 'attack', occurrence: REROLL },
        { category: 'abilityCheck', occurrence: REROLL },
        { category: 'savingThrow', occurrence: REROLL },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A21): the caster chooses advantage or disadvantage for one selected reroll (mode chosen); the reroll occurrence quote retains the single event and last-round eligibility; the quoted holder fallback stays valid.',
    notes: 'A21/A24: SCHEMA (occurrence kind reroll); Sol O85 origin retained.',
  },
];

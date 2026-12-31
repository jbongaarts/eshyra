import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for the features emitter group
 * (eshyra-vwcl.4; census contract of eshyra-o5pb.4, schema of eshyra-e36b):
 * actions, ancestry traits, conditions, feats, class/subclass features and
 * hazards. Every row is an explicit decision read from the owning printed
 * sentence; none copies the heuristic's value. Kept sorted by
 * (recordKey, path, ordinal).
 *
 * Rule, table and equipment modifiers are decided in `rules.ts`, `tables.ts`
 * and `equipment.ts`. The nested owners the strict check used to allowlist
 * (Exhaustion's `/mechanics/levels/N`) and the suppression and inherited-option
 * cases (Feral Senses, Elusive, Champion's second Protection) are decided here
 * (eshyra-o5pb.4.11, Sol final review R1, R2).
 */

const DECIDER = 'claude-sonnet-5-5';
const SOL = 'gpt-6.2-sol';

export const FEATURE_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  // ---- actions -----------------------------------------------------------
  {
    recordKey: 'action:dodge',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Until the start of your next turn, any attack roll made against you has disadvantage if you can see the attacker, and you make Dexterity saving throws with advantage.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      gates: [{ kind: 'can-perceive', quote: 'if you can see the attacker' }],
      window: { kind: 'until', quote: 'Until the start of your next turn' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier subject against-actor, condition you-can-see-the-attacker, duration until-start-of-your-next-turn',
  },
  {
    recordKey: 'action:dodge',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'Until the start of your next turn, any attack roll made against you has disadvantage if you can see the attacker, and you make Dexterity saving throws with advantage.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', ability: ['dexterity'] }],
      window: { kind: 'until', quote: 'Until the start of your next turn' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier subject actor, abilities dexterity, duration until-start-of-your-next-turn; the printed loss clause is the separate benefitEndsWhen entry',
  },
  {
    recordKey: 'action:help',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'When you take the Help action, the creature you aid gains advantage on the next ability check it makes to perform the task you are helping with, provided that it makes the check before the start of your next turn.',
    value: {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
          purposeQuote: 'to perform the task you are helping with',
          occurrence: { kind: 'next', quote: 'the next ability check' },
        },
      ],
      window: {
        kind: 'until',
        quote: 'before the start of your next turn',
      },
      binding: {
        optionQuote:
          'When you take the Help action, the creature you aid gains advantage on the next ability check',
      },
      instanceQuote: 'the creature you aid gains advantage',
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was abilityCheckModifier subject helped-creature, timing next-ability-check-before-start-of-your-next-turn, constraint check-must-perform-the-task-you-helped-with. The Help record types no choice, so the former choiceOptionId aid-task resolved to nothing (Sol R4/R6); the variant is now named by its own printed words (binding.optionQuote) and the beneficiary is bound to this Help use by instanceQuote.',
  },
  {
    recordKey: 'action:help',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'Alternatively, you can aid a friendly creature in attacking a creature within 5 feet of you. You feint, distract the target, or in some other way team up to make your ally’s attack more effective. If your ally attacks the target before your next turn, the first attack roll is made with advantage.',
    value: {
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'attack',
          occurrence: { kind: 'first', quote: 'the first attack roll' },
        },
      ],
      target: { kind: 'record-target', quote: 'the target' },
      gates: [
        {
          kind: 'within-distance',
          feet: 5,
          quote: 'a creature within 5 feet of you',
        },
      ],
      window: { kind: 'until', quote: 'before your next turn' },
      binding: {
        optionQuote:
          'Alternatively, you can aid a friendly creature in attacking a creature within 5 feet of you',
      },
      instanceQuote: 'If your ally attacks the target before your next turn',
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier subject helped-friendly-creature, timing before-your-next-turn, appliesTo first-attack-roll-against-target, targetConstraint target-creature-within-5-feet-of-you. Sol R6: target.kind was any, so an ally attacking a different enemy within 5 feet of the helper read as helped. The nominated enemy is "the target" of this Help use (record-target) and instanceQuote binds the aided ally and that one enemy to the same use; the former choiceOptionId aid-attack resolved to nothing and is replaced by the printed words (binding.optionQuote).',
  },

  // ---- ancestry traits ---------------------------------------------------
  {
    recordKey: 'ancestry:dwarf',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText: 'You have advantage on saving throws against poison',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['poison'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was savingThrowModifier against "poison"',
  },
  {
    recordKey: 'ancestry:elf',
    path: '/traits/7/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on saving throws against being charmed, and magic can’t put you to sleep.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being charmed'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O1): the pack had only a charmed/advantage condition link',
  },
  {
    recordKey: 'ancestry:gnome',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on all Intelligence, Wisdom, and Charisma saving throws against magic.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['intelligence', 'wisdom', 'charisma'],
          againstQuotes: ['magic'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier abilities intelligence/wisdom/charisma against "magic"',
  },
  {
    recordKey: 'ancestry:half-elf',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on saving throws against being charmed, and magic can’t put you to sleep.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being charmed'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O2): the pack had only a charmed/advantage condition link',
  },
  {
    recordKey: 'ancestry:halfling',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText: 'You have advantage on saving throws against being frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being frightened'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O3): the pack had only a frightened/advantage condition link',
  },
  {
    recordKey: 'ancestry:high-elf',
    path: '/traits/7/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on saving throws against being charmed, and magic can’t put you to sleep.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being charmed'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O4): the pack had only a charmed/advantage condition link',
  },
  {
    recordKey: 'ancestry:hill-dwarf',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText: 'You have advantage on saving throws against poison',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['poison'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was savingThrowModifier against "poison"',
  },
  {
    recordKey: 'ancestry:lightfoot-halfling',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText: 'You have advantage on saving throws against being frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being frightened'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O5): the pack had only a frightened/advantage condition link',
  },
  {
    recordKey: 'ancestry:rock-gnome',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on all Intelligence, Wisdom, and Charisma saving throws against magic.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['intelligence', 'wisdom', 'charisma'],
          againstQuotes: ['magic'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier abilities intelligence/wisdom/charisma against "magic"',
  },

  // ---- conditions (holder self = the conditioned creature) ---------------
  {
    recordKey: 'condition:blinded',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Attack rolls against the creature have advantage, and the creature’s attack rolls have disadvantage.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },
  {
    recordKey: 'condition:blinded',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'Attack rolls against the creature have advantage, and the creature’s attack rolls have disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject conditioned',
  },
  {
    recordKey: 'condition:charmed',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'The charmer has advantage on any ability check to interact socially with the creature.',
    value: {
      mode: 'advantage',
      holder: 'quoted',
      holderQuote: 'The charmer',
      rolls: [
        {
          category: 'abilityCheck',
          purposeQuote: 'to interact socially with the creature',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'low',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A1): KEEP. The printed charmer makes any ability check for social interaction with the charmed creature; the holder and purpose quotes identify both roles, so no doubt remains.',
    notes:
      'was abilityCheckModifier subject charmer, target conditioned, context social-interaction',
  },
  {
    recordKey: 'condition:exhaustion',
    path: '/mechanics/levels/0',
    proseAt: '/levels/0/effect',
    ordinal: 0,
    sourceText: 'Disadvantage on ability checks',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'abilityCheck' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'migrated from the legacy abilityCheckModifier nested at mechanics.levels[0] (Sol R2). The level row is the printed source; the level applies to the creature at that level and every higher one by mechanics.levelApplication (current-and-lower), which the owning procedure keeps.',
  },
  {
    recordKey: 'condition:exhaustion',
    path: '/mechanics/levels/2',
    proseAt: '/levels/2/effect',
    ordinal: 0,
    sourceText: 'Disadvantage on attack rolls and saving throws',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'migrated from the legacy attackRollModifier nested at mechanics.levels[2] (Sol R2); the saving-throw half of the same printed row is ordinal 1',
  },
  {
    recordKey: 'condition:exhaustion',
    path: '/mechanics/levels/2',
    proseAt: '/levels/2/effect',
    ordinal: 1,
    sourceText: 'Disadvantage on attack rolls and saving throws',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'migrated from the legacy savingThrowModifier nested at mechanics.levels[2] (Sol R2)',
  },
  {
    recordKey: 'condition:frightened',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A frightened creature has disadvantage on ability checks and attack rolls while the source of its fear is within line of sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'abilityCheck' }],
      window: {
        kind: 'while',
        quote: 'while the source of its fear is within line of sight',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was abilityCheckModifier context fear-source-in-line-of-sight; the attack scope of the same printed clause is index 1 (kept as its own entry while the heuristic still emits it)',
  },
  {
    recordKey: 'condition:frightened',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'A frightened creature has disadvantage on ability checks and attack rolls while the source of its fear is within line of sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
      window: {
        kind: 'while',
        quote: 'while the source of its fear is within line of sight',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier context fear-source-in-line-of-sight',
  },
  {
    recordKey: 'condition:invisible',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Attack rolls against the creature have disadvantage, and the creature’s attack rolls have advantage.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },
  {
    recordKey: 'condition:invisible',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'Attack rolls against the creature have disadvantage, and the creature’s attack rolls have advantage.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject conditioned',
  },
  {
    recordKey: 'condition:paralyzed',
    path: '/mechanics',
    ordinal: 0,
    sourceText: 'Attack rolls against the creature have advantage.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },
  {
    recordKey: 'condition:petrified',
    path: '/mechanics',
    ordinal: 0,
    sourceText: 'Attack rolls against the creature have advantage.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },
  {
    recordKey: 'condition:poisoned',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A poisoned creature has disadvantage on attack rolls and ability checks.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier subject conditioned; the ability-check scope of the same clause is index 1',
  },
  {
    recordKey: 'condition:poisoned',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'A poisoned creature has disadvantage on attack rolls and ability checks.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'abilityCheck' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was abilityCheckModifier subject conditioned',
  },
  {
    recordKey: 'condition:prone',
    path: '/mechanics',
    ordinal: 0,
    sourceText: 'The creature has disadvantage on attack rolls.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject conditioned',
  },
  {
    recordKey: 'condition:prone',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'An attack roll against the creature has advantage if the attacker is within 5 feet of the creature.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      gates: [
        {
          kind: 'within-distance',
          feet: 5,
          quote: 'if the attacker is within 5 feet of the creature',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier subject against-conditioned, attackerWithinFeet 5',
  },
  {
    recordKey: 'condition:prone',
    path: '/mechanics',
    ordinal: 2,
    sourceText:
      'An attack roll against the creature has advantage if the attacker is within 5 feet of the creature. Otherwise, the attack roll has disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      gates: [
        {
          kind: 'beyond-distance',
          feet: 5,
          quote: 'if the attacker is within 5 feet of the creature. Otherwise',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier subject against-conditioned, attackerBeyondFeet 5',
  },
  {
    recordKey: 'condition:restrained',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Attack rolls against the creature have advantage, and the creature’s attack rolls have disadvantage.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },
  {
    recordKey: 'condition:restrained',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'Attack rolls against the creature have advantage, and the creature’s attack rolls have disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject conditioned',
  },
  {
    recordKey: 'condition:restrained',
    path: '/mechanics',
    ordinal: 2,
    sourceText: 'The creature has disadvantage on Dexterity saving throws.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', ability: ['dexterity'] }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was savingThrowModifier subject conditioned, abilities dexterity',
  },
  {
    recordKey: 'condition:stunned',
    path: '/mechanics',
    ordinal: 0,
    sourceText: 'Attack rolls against the creature have advantage.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },
  {
    recordKey: 'condition:unconscious',
    path: '/mechanics',
    ordinal: 0,
    sourceText: 'Attack rolls against the creature have advantage.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was attackRollModifier subject against-conditioned',
  },

  // ---- feat --------------------------------------------------------------
  {
    recordKey: 'feat:grappler',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on attack rolls against a creature you are grappling.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'attack' }],
      target: {
        kind: 'grappled-by-self',
        quote: 'a creature you are grappling',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier with free-text constraint "against a creature you are grappling"',
  },

  // ---- class and subclass features ---------------------------------------
  {
    recordKey: 'feature:barbarian:danger-sense',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on Dexterity saving throws against effects that you can see, such as traps and spells. To gain this benefit, you can’t be blinded, deafened, or incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['dexterity'],
          againstQuotes: ['effects that you can see, such as traps and spells'],
        },
      ],
      suspensions: [
        { quote: 'you can’t be blinded, deafened, or incapacitated' },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier abilities dexterity against the effects phrase; the blinded/deafened/incapacitated gate was only on mechanics.conditions',
  },
  {
    recordKey: 'feature:barbarian:feral-instinct',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'By 7th level, your instincts are so honed that you have advantage on initiative rolls.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'initiative' }],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O35): the pack had only an incapacitated link for the surprise clause',
  },
  {
    recordKey: 'feature:barbarian:rage',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While raging, you gain the following benefits if you aren’t wearing heavy armor: • You have advantage on Strength checks and Strength saving throws.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'abilityCheck', ability: ['strength'] }],
      gates: [{ kind: 'quoted', quote: 'if you aren’t wearing heavy armor' }],
      window: { kind: 'while', quote: 'While raging' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was abilityCheckModifier ability strength, condition "While raging" (Sol W29: dropped the heavy-armor gate); the save scope of the same bullet is index 1',
  },
  {
    recordKey: 'feature:barbarian:rage',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While raging, you gain the following benefits if you aren’t wearing heavy armor: • You have advantage on Strength checks and Strength saving throws.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', ability: ['strength'] }],
      gates: [{ kind: 'quoted', quote: 'if you aren’t wearing heavy armor' }],
      window: { kind: 'while', quote: 'While raging' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier abilities strength, condition "While raging" (Sol W30: dropped the heavy-armor gate)',
  },
  {
    recordKey: 'feature:barbarian:reckless-attack',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'When you make your first attack on your turn, you can decide to attack recklessly. Doing so gives you advantage on melee weapon attack rolls using Strength during this turn, but attack rolls against you have advantage until your next turn.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          ability: ['strength'],
          attackForm: ['melee', 'weapon'],
        },
      ],
      activation: {
        kind: 'elective',
        quote:
          'When you make your first attack on your turn, you can decide to attack recklessly',
      },
      window: {
        kind: 'duration',
        quote: 'during this turn',
        duration: { kind: 'special' },
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier attackType melee with free-text constraint "using Strength during this turn" (Sol W31: dropped weapon and activation). Sol R7: the activation quote now carries the printed limit "When you make your first attack on your turn", so electing after an earlier attack this turn is outside the value.',
  },
  {
    recordKey: 'feature:barbarian:reckless-attack',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'When you make your first attack on your turn, you can decide to attack recklessly. Doing so gives you advantage on melee weapon attack rolls using Strength during this turn, but attack rolls against you have advantage until your next turn.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      activation: {
        kind: 'elective',
        quote:
          'When you make your first attack on your turn, you can decide to attack recklessly',
      },
      window: { kind: 'until', quote: 'until your next turn' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was attackRollModifier subject attackers-against-you (Sol W32: dropped the activation and expiry). Sol R7: same first-attack activation limit as ordinal 0.',
  },
  {
    recordKey: 'feature:bard:countercharm',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'As an action, you can start a performance that lasts until the end of your next turn. During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed. A creature must be able to hear you to gain this benefit. The performance ends early if you are incapacitated or silenced or if you voluntarily end it (no action required).',
    value: {
      mode: 'advantage',
      holder: 'self',
      gates: [
        {
          kind: 'can-perceive',
          quote: 'A creature must be able to hear you to gain this benefit',
        },
      ],
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being frightened', 'charmed'],
        },
      ],
      activation: {
        kind: 'elective',
        quote: 'As an action, you can start a performance',
      },
      window: { kind: 'until', quote: 'until the end of your next turn' },
      endsWhen: [
        {
          kind: 'quoted',
          quote:
            'The performance ends early if you are incapacitated or silenced or if you voluntarily end it (no action required)',
        },
      ],
    },
    decidedBy: 'claude-opus-5-6',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.12 item 12: the action that starts the performance is the activation. was savingThrowModifier against "being frightened or charmed" (Sol W33: dropped the allies and the performance window). Sol R7: the hearability requirement ("A creature must be able to hear you") and the early end of the performance now ride on this row as well as the ally row.',
  },
  {
    recordKey: 'feature:bard:countercharm',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'As an action, you can start a performance that lasts until the end of your next turn. During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed. A creature must be able to hear you to gain this benefit. The performance ends early if you are incapacitated or silenced or if you voluntarily end it (no action required).',
    value: {
      mode: 'advantage',
      holder: 'allies-of-self',
      area: { shape: 'radius', feet: 30, quote: 'within 30 feet of you' },
      gates: [
        {
          kind: 'can-perceive',
          quote: 'A creature must be able to hear you to gain this benefit',
        },
      ],
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being frightened', 'charmed'],
        },
      ],
      activation: {
        kind: 'elective',
        quote: 'As an action, you can start a performance',
      },
      window: { kind: 'until', quote: 'until the end of your next turn' },
      endsWhen: [
        {
          kind: 'quoted',
          quote:
            'The performance ends early if you are incapacitated or silenced or if you voluntarily end it (no action required)',
        },
      ],
    },
    decidedBy: 'claude-opus-5-6',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.12 item 12: the action that starts the performance is the activation. added (Sol W33): the friendly-creature half of the printed clause. Sol R7: carries the early end of the performance as well.',
  },
  {
    recordKey: 'feature:champion:additional-fighting-style',
    path: '/mechanics',
    proseAt: '/choices/0/options/4/text',
    ordinal: 0,
    sourceText:
      'When a creature you can see attacks a target other than you that is within 5 feet of you, you can use your reaction to impose disadvantage on the attack roll. You must be wielding a shield.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack' }],
      target: {
        kind: 'quoted',
        quote: 'a target other than you that is within 5 feet of you',
      },
      gates: [
        { kind: 'can-perceive', quote: 'a creature you can see' },
        { kind: 'within-distance', feet: 5, quote: 'within 5 feet of you' },
        { kind: 'quoted', quote: 'You must be wielding a shield' },
      ],
      activation: { kind: 'reaction', quote: 'you can use your reaction' },
      binding: {
        choiceOptionId: 'fighting-style:protection',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    basis:
      'Same reading as the Paladin row, which Sol adjudicated (eshyra-o5pb.4.7 A7): the attack roll belongs to the protected target, distance and other-than-self describe that target, the shield belongs to the reacting fighter and the visibility gate describes the attacker.',
    notes:
      'omitted (Sol O36, R1): the Champion record types its own copy of the Fighter option but no modifier. The row quotes the option text at choices[0].options[4] (proseAt) and binds to that option by the same id the Fighter Fighting Style feature uses; the Fighter keeps its own staged procedure and gets no row.',
  },
  {
    recordKey: 'feature:circle-of-the-land:lands-stride',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'In addition, you have advantage on saving throws against plants that are magically created or manipulated to impede movement, such those created by the entangle spell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: [
            'plants that are magically created or manipulated to impede movement, such those created by the entangle spell',
          ],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was savingThrowModifier against the same plants phrase',
  },
  {
    recordKey: 'feature:hunter:defensive-tactics',
    path: '/mechanics',
    ordinal: 0,
    sourceText: 'Opportunity attacks against you are made with disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      holderQualifier: {
        attackClass: 'opportunity',
        quote: 'Opportunity attacks',
      },
      rolls: [{ category: 'attack' }],
      binding: { choiceOptionId: 'defensive-tactics:escape-the-horde' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O37): the pack had choice prose only; bound to the Escape the Horde option',
  },
  {
    recordKey: 'feature:hunter:defensive-tactics',
    path: '/mechanics',
    ordinal: 1,
    sourceText: 'You have advantage on saving throws against being frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [{ category: 'savingThrow', againstQuotes: ['being frightened'] }],
      binding: { choiceOptionId: 'defensive-tactics:steel-will' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O38): the pack had choice prose only; bound to the Steel Will option',
  },
  {
    recordKey: 'feature:oath-of-devotion:holy-nimbus',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'At 20th level, as an action, you can emanate an aura of sunlight. For 1 minute, bright light shines from you in a 30-foot radius, and dim light shines 30 feet beyond that. Whenever an enemy creature starts its turn in the bright light, the creature takes 10 radiant damage. In addition, for the duration, you have advantage on saving throws against spells cast by fiends or undead.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells cast by fiends or undead'],
        },
      ],
      activation: {
        kind: 'elective',
        quote: 'as an action, you can emanate an aura of sunlight',
      },
      window: {
        kind: 'duration',
        quote: 'for the duration',
        duration: { kind: 'timed', amount: 1, unit: 'minute' },
      },
    },
    decidedBy: 'claude-opus-5-6',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.13 sweep: the action that starts the aura is the activation. was savingThrowModifier against the spells phrase (Sol W34: dropped the duration); "the duration" is the 1-minute aura of the preceding printed sentence "For 1 minute, bright light shines from you"',
  },
  {
    recordKey: 'feature:paladin:fighting-style',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Protection When a creature you can see attacks a target other than you that is within 5 feet of you, you can use your reaction to impose disadvantage on the attack roll. You must be wielding a shield.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-target',
      rolls: [{ category: 'attack' }],
      target: {
        kind: 'quoted',
        quote: 'a target other than you that is within 5 feet of you',
      },
      gates: [
        { kind: 'can-perceive', quote: 'a creature you can see' },
        { kind: 'within-distance', feet: 5, quote: 'within 5 feet of you' },
        { kind: 'quoted', quote: 'You must be wielding a shield' },
      ],
      activation: { kind: 'reaction', quote: 'you can use your reaction' },
      binding: { choiceOptionId: 'fighting-style:protection' },
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A7): the attack roll is bound to the protected target; distance and other-than-self describe that target, the shield belongs to the reacting paladin and the visibility gate describes the attacker.',
    notes:
      'omitted (Sol O39): the pack had choice prose and the shared option id only; the Fighter record keeps its bounded procedure and gets no row',
  },
  {
    recordKey: 'feature:ranger:favored-enemy',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on Wisdom (Survival) checks to track your favored enemies, as well as on Intelligence checks to recall information about them.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Survival'],
          purposeQuote: 'to track your favored enemies',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was abilityCheckModifier ability wisdom skill survival (Sol W35: dropped the tracking limit)',
  },
  {
    recordKey: 'feature:ranger:favored-enemy',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'You have advantage on Wisdom (Survival) checks to track your favored enemies, as well as on Intelligence checks to recall information about them.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['intelligence'],
          purposeQuote: 'to recall information about them',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'omitted (Sol O40): the Intelligence half of the printed clause',
  },
  {
    recordKey: 'feature:ranger:feral-senses',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'When you attack a creature you can’t see, your inability to see it doesn’t impose disadvantage on your attack rolls against it.',
    value: {
      mode: 'suppress',
      suppresses: ['disadvantage'],
      suppressQuote:
        'your inability to see it doesn’t impose disadvantage on your attack rolls against it',
      holder: 'self',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'a creature you can’t see' },
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.12): KEEP. The print forbids only the disadvantage that comes from the inability to see the target; whether a suppress entry removes disadvantage the attack has from independent causes (heavy armor, range) is not typed, and the value follows the print by naming the one cause in suppressQuote.',
    notes:
      'omitted (Sol O41, R1): the pack carried only blinded, deafened and invisible mention links. Disadvantage from independent causes can still apply.',
  },
  {
    recordKey: 'feature:ranger:lands-stride',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'In addition, you have advantage on saving throws against plants that are magically created or manipulated to impede movement, such those created by the entangle spell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: [
            'plants that are magically created or manipulated to impede movement, such those created by the entangle spell',
          ],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'was savingThrowModifier against the same plants phrase',
  },
  {
    recordKey: 'feature:rogue:elusive',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'No attack roll has advantage against you while you aren’t incapacitated.',
    value: {
      mode: 'suppress',
      suppresses: ['advantage'],
      suppressQuote: 'No attack roll has advantage against you',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      window: { kind: 'while', quote: 'while you aren’t incapacitated' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O42, R1): the pack carried only an incapacitated exclusion link',
  },
  {
    recordKey: 'feature:sorcerer:metamagic',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'When you cast a spell that forces a creature to make a saving throw to resist its effects, you can spend 3 sorcery points to give one target of the spell disadvantage on its first saving throw made against the spell.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['the spell'],
          occurrence: { kind: 'first', quote: 'its first saving throw' },
        },
      ],
      activation: {
        kind: 'resource',
        quote: 'you can spend 3 sorcery points',
      },
      binding: { choiceOptionId: 'metamagic:heightened-spell' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol O43): the pack had choice prose only; bound to the Heightened Spell option',
  },
  {
    recordKey: 'feature:thief:supreme-sneak',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Starting at 9th level, you have advantage on a Dexterity (Stealth) check if you move no more than half your speed on the same turn.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote: 'if you move no more than half your speed on the same turn',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was abilityCheckModifier ability dexterity skill stealth (Sol W36: dropped the half-speed gate)',
  },

  // ---- hazards -----------------------------------------------------------
  {
    recordKey: 'hazard:collapsing-roof',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A successful DC 15 Dexterity check using thieves’ tools disables the trip wire harmlessly. A character without thieves’ tools can attempt this check with disadvantage using any edged weapon or edged tool.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A character without thieves’ tools',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          purposeQuote: 'disables the trip wire harmlessly',
          instrumentQuote: 'using any edged weapon or edged tool',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A8): the edged weapon or tool is the instrument of the Dexterity check; the preceding sentence identifies the check.',
    notes: 'omitted (Sol O44)',
  },
  {
    recordKey: 'hazard:falling-net',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A successful DC 15 Dexterity check using thieves’ tools breaks the trip wire harmlessly. A character without thieves’ tools can attempt this check with disadvantage using any edged weapon or edged tool.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A character without thieves’ tools',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          purposeQuote: 'breaks the trip wire harmlessly',
          instrumentQuote: 'using any edged weapon or edged tool',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A9): the edged weapon or tool is the instrument of the Dexterity check; the preceding sentence identifies the check.',
    notes: 'omitted (Sol O45)',
  },
];

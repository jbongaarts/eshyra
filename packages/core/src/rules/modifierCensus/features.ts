import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for the features emitter group
 * (eshyra-vwcl.4; census contract of eshyra-o5pb.4, schema of eshyra-e36b):
 * actions, ancestry traits, conditions, feats, class/subclass features and
 * hazards. Every row is an explicit decision read from the owning printed
 * sentence; none copies the heuristic's value. Kept sorted by
 * (recordKey, path, ordinal).
 *
 * Deliberate omissions, each reported on eshyra-vwcl.4:
 * - `rule:*` and `table:*` printed modifiers: those records carry the prose in
 *   `data.text` / `data.rows` and have no owning `mechanics` object, so the
 *   census machinery (owning-prose binding, `/mechanics` pointers) cannot
 *   address them.
 * - `condition:exhaustion` levels: the entries sit under
 *   `/mechanics/levels/N`, which is not a `/mechanics` pointer.
 * - `feature:champion:additional-fighting-style` Protection: the printed
 *   sentence lives only in an option's `text`, and option-level mechanics
 *   accept proficiency effects only.
 * - `feature:ranger:feral-senses` and `feature:rogue:elusive`: they suppress
 *   disadvantage / advantage rather than grant it; `mode` has no such value.
 */

const DECIDER = 'claude-sonnet-5-5';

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
      window: {
        kind: 'until',
        quote:
          'Until the start of your next turn, any attack roll made against you has disadvantage if you can see the attacker',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The gate "if you can see the attacker" (the dodger sees the attacker) has no typed field; it is carried verbatim inside the window quote.',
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
      rolls: [{ category: 'abilityCheck' }],
      window: {
        kind: 'until',
        quote:
          'the next ability check it makes to perform the task you are helping with, provided that it makes the check before the start of your next turn',
      },
      binding: { choiceOptionId: 'aid-task' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The task qualifier and "next check" limit have no typed field (carried in the window quote), and the "Alternatively" exclusivity with the attack aid survives only as binding option ids (the old choice groupId help:use is not representable).',
    notes:
      'was abilityCheckModifier subject helped-creature, timing next-ability-check-before-start-of-your-next-turn, constraint check-must-perform-the-task-you-helped-with, choice help:use/aid-task',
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
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'a creature within 5 feet of you' },
      window: {
        kind: 'until',
        quote: 'before your next turn, the first attack roll',
      },
      binding: { choiceOptionId: 'aid-attack' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'Only "the first attack roll" gets advantage and the aid is an alternative to the check aid; neither has a typed field (first-attack limit rides in the window quote; the help:use group is not representable).',
    notes:
      'was attackRollModifier subject helped-friendly-creature, timing before-your-next-turn, appliesTo first-attack-roll-against-target, targetConstraint target-creature-within-5-feet-of-you, choice help:use/aid-attack',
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
          againstQuotes: ['to interact socially with the creature'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The holder is the charmer, not the conditioned creature, and the social-interaction purpose has no typed field (carried in againstQuotes).',
    notes:
      'was abilityCheckModifier subject charmer, target conditioned, context social-interaction',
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
      window: {
        kind: 'while',
        quote: 'if the attacker is within 5 feet of the creature',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The 5-foot attacker-distance gate has no typed field (the old attackerWithinFeet); it is carried verbatim as a window quote.',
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
      window: {
        kind: 'while',
        quote: 'if the attacker is within 5 feet of the creature. Otherwise',
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The "otherwise" (attacker beyond 5 feet) gate has no typed field (the old attackerBeyondFeet); the window quote spans the 5-foot sentence boundary to carry the complement.',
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
      window: {
        kind: 'while',
        quote: 'you can’t be blinded, deafened, or incapacitated',
      },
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
      window: {
        kind: 'while',
        quote:
          'While raging, you gain the following benefits if you aren’t wearing heavy armor',
      },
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
      window: {
        kind: 'while',
        quote:
          'While raging, you gain the following benefits if you aren’t wearing heavy armor',
      },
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
      window: {
        kind: 'duration',
        quote: 'during this turn',
        duration: { kind: 'special' },
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The benefit is elective ("you can decide to attack recklessly" on the first attack) and the schema has no activation field; the span "during this turn" is typed as a special duration.',
    notes:
      'was attackRollModifier attackType melee with free-text constraint "using Strength during this turn" (Sol W31: dropped weapon and activation)',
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
      window: { kind: 'until', quote: 'until your next turn' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The drawback applies only if the barbarian elected to attack recklessly; the schema has no activation field.',
    notes:
      'was attackRollModifier subject attackers-against-you (Sol W32: dropped the activation and expiry)',
  },
  {
    recordKey: 'feature:bard:countercharm',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'As an action, you can start a performance that lasts until the end of your next turn. During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed. A creature must be able to hear you to gain this benefit.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being frightened', 'charmed'],
        },
      ],
      window: { kind: 'until', quote: 'until the end of your next turn' },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier against "being frightened or charmed" (Sol W33: dropped the allies and the performance window)',
  },
  {
    recordKey: 'feature:bard:countercharm',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'As an action, you can start a performance that lasts until the end of your next turn. During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed. A creature must be able to hear you to gain this benefit.',
    value: {
      mode: 'advantage',
      holder: 'quoted',
      holderQuote: 'any friendly creatures within 30 feet of you',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being frightened', 'charmed'],
        },
      ],
      window: { kind: 'until', quote: 'until the end of your next turn' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The allies holder carries a 30-foot radius that allies-of-self cannot express, and "must be able to hear you" has no typed field.',
    notes: 'added (Sol W33): the friendly-creature half of the printed clause',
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
      holder: 'quoted',
      holderQuote: 'Opportunity attacks against you',
      rolls: [{ category: 'attack' }],
      binding: { choiceOptionId: 'defensive-tactics:escape-the-horde' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'Only opportunity attacks against the hunter are affected; the attack-class limit has no typed field, so the holder is the printed phrase rather than attackers-against-holder.',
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
      'In addition, for the duration, you have advantage on saving throws against spells cast by fiends or undead.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells cast by fiends or undead'],
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for the duration',
        duration: { kind: 'timed', amount: 1, unit: 'minute' },
      },
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'was savingThrowModifier against the spells phrase (Sol W34: dropped the duration); "the duration" is the 1-minute aura of the preceding printed sentence "For 1 minute, bright light shines from you"',
  },
  {
    recordKey: 'feature:paladin:fighting-style',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Protection When a creature you can see attacks a target other than you that is within 5 feet of you, you can use your reaction to impose disadvantage on the attack roll. You must be wielding a shield.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'a creature you can see',
      rolls: [{ category: 'attack' }],
      target: {
        kind: 'quoted',
        quote: 'a target other than you that is within 5 feet of you',
      },
      window: { kind: 'while', quote: 'You must be wielding a shield' },
      binding: { choiceOptionId: 'fighting-style:protection' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The disadvantage is imposed by the paladin spending a reaction (no activation field), and the attacker holder is none of the closed holder values.',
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
          againstQuotes: ['to track your favored enemies'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The "to track your favored enemies" purpose has no typed field; it is carried in againstQuotes.',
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
          againstQuotes: ['to recall information about them'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      'The "to recall information about them" purpose has no typed field; it is carried in againstQuotes.',
    notes: 'omitted (Sol O40): the Intelligence half of the printed clause',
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
          againstQuotes: ['first saving throw made against the spell'],
        },
      ],
      binding: { choiceOptionId: 'metamagic:heightened-spell' },
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      "The sorcerer opts in by spending 3 sorcery points, and only the target's first save counts; neither has a typed field (the first-save limit is carried in againstQuotes).",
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
      window: {
        kind: 'while',
        quote: 'if you move no more than half your speed on the same turn',
      },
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
      'A character without thieves’ tools can attempt this check with disadvantage using any edged weapon or edged tool.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A character without thieves’ tools',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          againstQuotes: ['using any edged weapon or edged tool'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      '"This check" is the preceding sentence\'s DC 15 Dexterity disable check (ability read from that sentence), and the improvised-tool qualifier has no typed field.',
    notes: 'omitted (Sol O44)',
  },
  {
    recordKey: 'hazard:falling-net',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A character without thieves’ tools can attempt this check with disadvantage using any edged weapon or edged tool.',
    value: {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'A character without thieves’ tools',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          againstQuotes: ['using any edged weapon or edged tool'],
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'high',
    basis:
      '"This check" is the preceding sentence\'s DC 15 Dexterity disable check (ability read from that sentence), and the improvised-tool qualifier has no typed field.',
    notes: 'omitted (Sol O45)',
  },
];

import type { ModifierCensusRow } from './types.js';

const SOL = 'gpt-6.2-sol';

/**
 * Reviewed modifier-census rows for the creatures emitter group (eshyra-vwcl.1;
 * census contract of eshyra-o5pb.4, schema of eshyra-e36b). One row per typed
 * `rollModifier` effect of a creature trait or action, each decided by
 * claude-sonnet-5-5 from the owning entry's printed text. Sorted by
 * (recordKey, path, ordinal).
 *
 * A row's `ordinal` is its 0-based position among the owning object's modifier
 * rows; the census defines the order the importer emits them in.
 */
export const CREATURE_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  {
    recordKey: 'creature:adult-gold-dragon',
    path: '/actions/7/mechanics',
    ordinal: 0,
    sourceText:
      'Each creature in that area must succeed on a DC 21 Strength saving throw or have disadvantage on Strength-based attack rolls, Strength checks, and Strength saving throws for 1 minute. A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'attack',
          ability: ['strength'],
        },
        {
          category: 'abilityCheck',
          ability: ['strength'],
        },
        {
          category: 'savingThrow',
          ability: ['strength'],
        },
      ],
      gates: [
        {
          kind: 'on-failed-save',
          quote:
            'must succeed on a DC 21 Strength saving throw or have disadvantage',
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for 1 minute',
        duration: {
          kind: 'timed',
          amount: 1,
          unit: 'minute',
        },
      },
      endsWhen: [
        {
          kind: 'on-successful-save',
          quote:
            'A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Sol R7: the failed-save gate and the successful repeat-save termination of the one-minute penalty were outside the value; a creature that succeeds on the initial save or ends the effect early no longer reads as penalized.',
  },
  {
    recordKey: 'creature:ancient-gold-dragon',
    path: '/actions/7/mechanics',
    ordinal: 0,
    sourceText:
      'Each creature in that area must succeed on a DC 24 Strength saving throw or have disadvantage on Strength-based attack rolls, Strength checks, and Strength saving throws for 1 minute. A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'attack',
          ability: ['strength'],
        },
        {
          category: 'abilityCheck',
          ability: ['strength'],
        },
        {
          category: 'savingThrow',
          ability: ['strength'],
        },
      ],
      gates: [
        {
          kind: 'on-failed-save',
          quote:
            'must succeed on a DC 24 Strength saving throw or have disadvantage',
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for 1 minute',
        duration: {
          kind: 'timed',
          amount: 1,
          unit: 'minute',
        },
      },
      endsWhen: [
        {
          kind: 'on-successful-save',
          quote:
            'A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Sol R7: the failed-save gate and the successful repeat-save termination of the one-minute penalty were outside the value; a creature that succeeds on the initial save or ends the effect early no longer reads as penalized.',
  },
  {
    recordKey: 'creature:androsphinx',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'Wisdom (Insight) checks made to ascertain the sphinx’s intentions or sincerity have disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'checkers-against-holder',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Insight'],
          purposeQuote:
            'made to ascertain the sphinx’s intentions or sincerity',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"insight","subject":"checks-against-it","condition":"made to ascertain its intentions or sincerity"}. eshyra-o5pb.4.3: holder checkers-against-holder; purpose typed.',
  },
  {
    recordKey: 'creature:ankheg',
    path: '/actions/0/mechanics',
    ordinal: 0,
    sourceText:
      'Until this grapple ends, the ankheg can bite only the grappled creature and has advantage on attack rolls to do so.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'grappled-by-self',
        quote: 'the grappled creature',
      },
      window: {
        kind: 'until',
        quote: 'Until this grapple ends',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"to do so"}.',
  },
  {
    recordKey: 'creature:archmage',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The archmage has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:assassin',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'During its first turn, the assassin has advantage on attack rolls against any creature that hasn’t taken a turn.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'has-not-taken-a-turn',
        quote: 'any creature that hasn’t taken a turn',
      },
      window: {
        kind: 'first-turn',
        quote: 'During its first turn',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against any creature that hasn’t taken a turn"}. eshyra-o5pb.4.3: target kind has-not-taken-a-turn.',
  },
  {
    recordKey: 'creature:baboon',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The baboon has advantage on an attack roll against a creature if at least one of the baboon’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the baboon’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the baboon’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:badger',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The badger has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:balor',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The balor has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:barbed-devil',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The devil has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:bat',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The bat has advantage on Wisdom (Perception) checks that rely on hearing.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:bearded-devil',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The devil has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:berserker',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'At the start of its turn, the berserker can gain advantage on all melee weapon attack rolls during that turn, but attack rolls against it have advantage until the start of its next turn.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee', 'weapon'],
        },
      ],
      activation: {
        kind: 'elective',
        quote: 'At the start of its turn, the berserker can gain advantage',
      },
      window: {
        kind: 'duration',
        quote: 'during that turn',
        duration: { kind: 'special' },
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'migrated from the legacy recklessAttack.benefit nested payload (Sol R2); the elective start-of-turn procedure stays on the recklessAttack effect, which no longer carries the grant',
  },
  {
    recordKey: 'creature:berserker',
    path: '/traits/0/mechanics',
    ordinal: 1,
    sourceText:
      'At the start of its turn, the berserker can gain advantage on all melee weapon attack rolls during that turn, but attack rolls against it have advantage until the start of its next turn.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      activation: {
        kind: 'elective',
        quote: 'At the start of its turn, the berserker can gain advantage',
      },
      window: {
        kind: 'until',
        quote: 'until the start of its next turn',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'migrated from the legacy recklessAttack.tradeoff nested payload (Sol R2); it applies only when the creature elected the grant at the start of its turn',
  },
  {
    recordKey: 'creature:black-bear',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The bear has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:blink-dog',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The dog has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:blood-hawk',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The hawk has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:blood-hawk',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The hawk has advantage on an attack roll against a creature if at least one of the hawk’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the hawk’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the hawk’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:bone-devil',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The devil has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:brown-bear',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The bear has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:cat',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The cat has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:chain-devil',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The devil has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:clay-golem',
    path: '/actions/2/mechanics',
    ordinal: 0,
    sourceText:
      'Until the end of its next turn, the golem magically gains a +2 bonus to its AC, has advantage on Dexterity saving throws, and can use its slam attack as a bonus action.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['dexterity'],
        },
      ],
      window: {
        kind: 'until',
        quote: 'Until the end of its next turn',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:clay-golem',
    path: '/traits/3/mechanics',
    ordinal: 0,
    sourceText:
      'The golem has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:cloaker',
    path: '/actions/1/mechanics',
    ordinal: 0,
    sourceText:
      'While attached, the cloaker can make this attack only against the target and has advantage on the attack roll.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'attached-to-self',
        quote: 'the target',
      },
      window: {
        kind: 'while',
        quote: 'While attached',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'eshyra-o5pb.4.3: target kind attached-to-self.',
  },
  {
    recordKey: 'creature:cloaker',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'While in bright light, the cloaker has disadvantage on attack rolls and Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in bright light',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in bright light","constraint":"and Wisdom (Perception) checks that rely on sight"}.',
  },
  {
    recordKey: 'creature:cloud-giant',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The giant has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:cult-fanatic',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The fanatic has advantage on saving throws against being charmed or frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being charmed', 'frightened'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"being charmed or frightened"}.',
  },
  {
    recordKey: 'creature:cultist',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The cultist has advantage on saving throws against being charmed or frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being charmed', 'frightened'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"being charmed or frightened"}.',
  },
  {
    recordKey: 'creature:darkmantle',
    path: '/actions/0/mechanics',
    ordinal: 0,
    sourceText:
      'While attached to the target, the darkmantle can attack no other creature except the target but has advantage on its attack rolls.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'attached-to-self',
        quote: 'the target',
      },
      window: {
        kind: 'while',
        quote: 'While attached to the target',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'eshyra-o5pb.4.3: target kind attached-to-self.',
  },
  {
    recordKey: 'creature:death-dog',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
        },
        {
          category: 'savingThrow',
          againstQuotes: [
            'being blinded',
            'charmed',
            'deafened',
            'frightened',
            'stunned',
            'knocked unconscious',
          ],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:deva',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The deva has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:dire-wolf',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:dire-wolf',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on an attack roll against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the wolf’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:doppelganger',
    path: '/actions/2/mechanics',
    ordinal: 0,
    sourceText:
      'While reading the target’s mind, the doppelganger has advantage on Wisdom (Insight) and Charisma (Deception, Intimidation, and Persuasion) checks against the target.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Insight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While reading the target’s mind',
      },
      target: {
        kind: 'record-target',
        quote: 'the target',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic abilityCheckModifier {"mode":"advantage","ability":"wisdom","skill":"insight","condition":"while reading the target’s mind"}; abilityCheckModifier {"mode":"advantage","ability":"charisma","skill":"deception","condition":"while reading the target’s mind"}; abilityCheckModifier {"mode":"advantage","ability":"charisma","skill":"intimidation","condition":"while reading the target’s mind"}; abilityCheckModifier {"mode":"advantage","ability":"charisma","skill":"persuasion","condition":"while reading the target’s mind"}. Legacy entries at indices 2, 3, 4 are folded into this entry\'s scopes and remain only until the heuristic is deleted. eshyra-o5pb.4.3: split per ability so each skill keeps its own ability; target typed record-target (no againstQuotes).',
  },
  {
    recordKey: 'creature:doppelganger',
    path: '/actions/2/mechanics',
    ordinal: 1,
    sourceText:
      'While reading the target’s mind, the doppelganger has advantage on Wisdom (Insight) and Charisma (Deception, Intimidation, and Persuasion) checks against the target.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['charisma'],
          skill: ['Deception', 'Intimidation', 'Persuasion'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While reading the target’s mind',
      },
      target: {
        kind: 'record-target',
        quote: 'the target',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic abilityCheckModifier {"mode":"advantage","ability":"wisdom","skill":"insight","condition":"while reading the target’s mind"}; abilityCheckModifier {"mode":"advantage","ability":"charisma","skill":"deception","condition":"while reading the target’s mind"}; abilityCheckModifier {"mode":"advantage","ability":"charisma","skill":"intimidation","condition":"while reading the target’s mind"}; abilityCheckModifier {"mode":"advantage","ability":"charisma","skill":"persuasion","condition":"while reading the target’s mind"}. Legacy entries at indices 2, 3, 4 are folded into this entry\'s scopes and remain only until the heuristic is deleted. eshyra-o5pb.4.3: split per ability so each skill keeps its own ability; target typed record-target (no againstQuotes).',
  },
  {
    recordKey: 'creature:doppelganger',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'In the first round of a combat, the doppelganger has advantage on attack rolls against any creature it has surprised.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'surprised-by-self',
        quote: 'any creature it has surprised',
      },
      window: {
        kind: 'first-round',
        quote: 'In the first round of a combat',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against any creature it has surprised"}.',
  },
  {
    recordKey: 'creature:drider',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The drider has advantage on saving throws against being charmed, and magic can’t put the drider to sleep.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being charmed'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:drider',
    path: '/traits/3/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the drider has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:dryad',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The dryad has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:duergar',
    path: '/actions/0/mechanics',
    ordinal: 0,
    sourceText:
      'While enlarged, the duergar is Large, doubles its damage dice on Strength-based weapon attacks (included in the attacks), and makes Strength checks and Strength saving throws with advantage.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
        },
        {
          category: 'savingThrow',
          ability: ['strength'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While enlarged',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:duergar',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The duergar has advantage on saving throws against poison, spells, and illusions, as well as to resist being charmed or paralyzed.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: [
            'poison',
            'spells',
            'illusions',
            'being charmed',
            'paralyzed',
          ],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"poison, spells"}.',
  },
  {
    recordKey: 'creature:duergar',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the duergar has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:eagle',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The eagle has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:elf-drow',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The drow has advantage on saving throws against being charmed, and magic can’t put the drow to sleep.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being charmed'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:elf-drow',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the drow has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:erinyes',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The erinyes has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:ettin',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
        },
        {
          category: 'savingThrow',
          againstQuotes: [
            'being blinded',
            'charmed',
            'deafened',
            'frightened',
            'stunned',
            'knocked unconscious',
          ],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:flesh-golem',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'If the golem takes fire damage, it has disadvantage on attack rolls and ability checks until the end of its next turn.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
        },
      ],
      gates: [{ kind: 'quoted', quote: 'If the golem takes fire damage' }],
      window: {
        kind: 'until',
        quote: 'until the end of its next turn',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","constraint":"and ability checks until the end of its next turn"}. Sol R7: the fire-damage trigger is now a quoted gate, so an ordinary turn without fire damage carries no penalty.',
  },
  {
    recordKey: 'creature:flesh-golem',
    path: '/traits/4/mechanics',
    ordinal: 0,
    sourceText:
      'The golem has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:gelatinous-cube',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'Other creatures can enter the space, but a creature that does so is subjected to the cube’s Engulf and has disadvantage on the saving throw.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['the cube’s Engulf'],
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote:
            'Other creatures can enter the space, but a creature that does so',
        },
      ],
    },
    decidedBy: 'claude-opus-5-6',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.13 sweep: only a creature that enters the space has the disadvantage; one the cube moves onto with its Engulf action does not. eshyra-o5pb.4.3: holder target: the creature that enters the space is the one subjected to Engulf.',
  },
  {
    recordKey: 'creature:ghast',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The ghast and any ghouls within 30 feet of it have advantage on saving throws against effects that turn undead.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['effects that turn undead'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"effects that turn undead"}.',
  },
  {
    recordKey: 'creature:ghast',
    path: '/traits/1/mechanics',
    ordinal: 1,
    sourceText:
      'The ghast and any ghouls within 30 feet of it have advantage on saving throws against effects that turn undead.',
    value: {
      mode: 'advantage',
      holder: 'quoted',
      holderQuote: 'any ghouls',
      area: { shape: 'radius', feet: 30, quote: 'within 30 feet of it' },
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['effects that turn undead'],
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A2): the 30-foot radius is typed on the ghoul-only holder; ordinal 0 already covers the ghast itself.',
    notes: 'A2: CHANGE (holder quoted "any ghouls" plus typed 30-foot area).',
  },
  {
    recordKey: 'creature:giant-badger',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The badger has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-bat',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The bat has advantage on Wisdom (Perception) checks that rely on hearing.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-eagle',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The eagle has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-goat',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The goat has advantage on Strength and Dexterity saving throws made against effects that would knock it prone.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['strength', 'dexterity'],
          againstQuotes: ['effects that would knock it prone'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-octopus',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The octopus has advantage on Dexterity (Stealth) checks made while underwater.',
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
        quote: 'while underwater',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-owl',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The owl has advantage on Wisdom (Perception) checks that rely on hearing or sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-rat',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The rat has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-rat',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The rat has advantage on an attack roll against a creature if at least one of the rat’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the rat’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the rat’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:giant-shark',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The shark has advantage on melee attack rolls against any creature that doesn’t have all its hit points.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee'],
        },
      ],
      target: {
        kind: 'below-max-hit-points',
        quote: 'any creature that doesn’t have all its hit points',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","attackType":"melee","constraint":"against any creature that doesn’t have all its hit points"}. eshyra-o5pb.4.3: target kind below-max-hit-points.',
  },
  {
    recordKey: 'creature:giant-vulture',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The vulture has advantage on Wisdom (Perception) checks that rely on sight or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:giant-vulture',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The vulture has advantage on an attack roll against a creature if at least one of the vulture’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the vulture’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the vulture’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:giant-weasel',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The weasel has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:glabrezu',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The glabrezu has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:gladiator',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The gladiator has advantage on saving throws against being frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being frightened'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:gnome-deep-svirfneblin',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The gnome has advantage on Dexterity (Stealth) checks made to hide in rocky terrain.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          purposeQuote: 'made to hide in rocky terrain',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: purpose typed as purposeQuote instead of a quoted while-window.',
  },
  {
    recordKey: 'creature:gnome-deep-svirfneblin',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The gnome has advantage on Intelligence, Wisdom, and Charisma saving throws against magic.',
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
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","abilities":["intelligence","wisdom","charisma"],"against":"magic"}.',
  },
  {
    recordKey: 'creature:goat',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The goat has advantage on Strength and Dexterity saving throws made against effects that would knock it prone.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['strength', 'dexterity'],
          againstQuotes: ['effects that would knock it prone'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:gold-dragon-wyrmling',
    path: '/actions/3/mechanics',
    ordinal: 0,
    sourceText:
      'Each creature in that area must succeed on a DC 13 Strength saving throw or have disadvantage on Strength-based attack rolls, Strength checks, and Strength saving throws for 1 minute. A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'attack',
          ability: ['strength'],
        },
        {
          category: 'abilityCheck',
          ability: ['strength'],
        },
        {
          category: 'savingThrow',
          ability: ['strength'],
        },
      ],
      gates: [
        {
          kind: 'on-failed-save',
          quote:
            'must succeed on a DC 13 Strength saving throw or have disadvantage',
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for 1 minute',
        duration: {
          kind: 'timed',
          amount: 1,
          unit: 'minute',
        },
      },
      endsWhen: [
        {
          kind: 'on-successful-save',
          quote:
            'A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Sol R7: the failed-save gate and the successful repeat-save termination of the one-minute penalty were outside the value; a creature that succeeds on the initial save or ends the effect early no longer reads as penalized.',
  },
  {
    recordKey: 'creature:grick',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The grick has advantage on Dexterity (Stealth) checks made to hide in rocky terrain.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          purposeQuote: 'made to hide in rocky terrain',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: purpose typed as purposeQuote instead of a quoted while-window.',
  },
  {
    recordKey: 'creature:griffon',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The griffon has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:grimlock',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The grimlock has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:grimlock',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The grimlock has advantage on Dexterity (Stealth) checks made to hide in rocky terrain.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          purposeQuote: 'made to hide in rocky terrain',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: purpose typed as purposeQuote instead of a quoted while-window.',
  },
  {
    recordKey: 'creature:gynosphinx',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'Wisdom (Insight) checks made to ascertain the sphinx’s intentions or sincerity have disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'checkers-against-holder',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Insight'],
          purposeQuote:
            'made to ascertain the sphinx’s intentions or sincerity',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"insight","subject":"checks-against-it","condition":"made to ascertain its intentions or sincerity"}. eshyra-o5pb.4.3: holder checkers-against-holder; purpose typed.',
  },
  {
    recordKey: 'creature:hawk',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The hawk has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:hell-hound',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The hound has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:hell-hound',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The hound has advantage on an attack roll against a creature if at least one of the hound’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the hound’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the hound’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:hezrou',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The hezrou has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:hippogriff',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The hippogriff has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:horned-devil',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The devil has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:hunter-shark',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The shark has advantage on melee attack rolls against any creature that doesn’t have all its hit points.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee'],
        },
      ],
      target: {
        kind: 'below-max-hit-points',
        quote: 'any creature that doesn’t have all its hit points',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","attackType":"melee","constraint":"against any creature that doesn’t have all its hit points"}. eshyra-o5pb.4.3: target kind below-max-hit-points.',
  },
  {
    recordKey: 'creature:hydra',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: [
            'being blinded',
            'charmed',
            'deafened',
            'frightened',
            'stunned',
            'knocked unconscious',
          ],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While it has more than one head',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"being blinded, charmed, deafened, frightened, stunned","condition":"While it has more than one head"}.',
  },
  {
    recordKey: 'creature:hyena',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The hyena has advantage on an attack roll against a creature if at least one of the hyena’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the hyena’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the hyena’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:ice-devil',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The devil has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:imp',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The imp has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:iron-golem',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The golem has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:jackal',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The jackal has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:jackal',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The jackal has advantage on an attack roll against a creature if at least one of the jackal’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the jackal’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the jackal’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:killer-whale',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The whale has advantage on Wisdom (Perception) checks that rely on hearing.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:knight',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The knight has advantage on saving throws against being frightened.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['being frightened'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:kobold',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the kobold has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:kobold',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The kobold has advantage on an attack roll against a creature if at least one of the kobold’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the kobold’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the kobold’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:lamia',
    path: '/actions/3/mechanics',
    ordinal: 0,
    sourceText:
      'Until the curse ends, the target has disadvantage on Wisdom saving throws and all ability checks.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
        },
        {
          category: 'savingThrow',
          ability: ['wisdom'],
        },
      ],
      window: {
        kind: 'until',
        quote: 'Until the curse ends',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"disadvantage","abilities":["wisdom"]}; abilityCheckModifier {"mode":"disadvantage","scope":"all"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:lich',
    path: '/traits/3/mechanics',
    ordinal: 0,
    sourceText:
      'The lich has advantage on saving throws against any effect that turns undead.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['any effect that turns undead'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"any effect that turns undead"}.',
  },
  {
    recordKey: 'creature:lion',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The lion has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:lion',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The lion has advantage on an attack roll against a creature if at least one of the lion’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the lion’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the lion’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:marilith',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The marilith has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:mastiff',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The mastiff has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:mimic',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'A Huge or smaller creature adhered to the mimic is also grappled by it (escape DC 13). Ability checks made to escape this grapple have disadvantage.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
          purposeQuote: 'made to escape this grapple',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: sourceText widened to the preceding sentence, which names the grappled creature as holder (target); purpose typed.',
  },
  {
    recordKey: 'creature:mimic',
    path: '/traits/3/mechanics',
    ordinal: 0,
    sourceText:
      'The mimic has advantage on attack rolls against any creature grappled by it.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'grappled-by-self',
        quote: 'any creature grappled by it',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against any creature grappled by it"}.',
  },
  {
    recordKey: 'creature:minotaur',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'At the start of its turn, the minotaur can gain advantage on all melee weapon attack rolls it makes during that turn, but attack rolls against it have advantage until the start of its next turn.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee', 'weapon'],
        },
      ],
      activation: {
        kind: 'elective',
        quote: 'At the start of its turn, the minotaur can gain advantage',
      },
      window: {
        kind: 'duration',
        quote: 'during that turn',
        duration: { kind: 'special' },
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'migrated from the legacy recklessAttack.benefit nested payload (Sol R2); the elective start-of-turn procedure stays on the recklessAttack effect, which no longer carries the grant',
  },
  {
    recordKey: 'creature:minotaur',
    path: '/traits/2/mechanics',
    ordinal: 1,
    sourceText:
      'At the start of its turn, the minotaur can gain advantage on all melee weapon attack rolls it makes during that turn, but attack rolls against it have advantage until the start of its next turn.',
    value: {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      activation: {
        kind: 'elective',
        quote: 'At the start of its turn, the minotaur can gain advantage',
      },
      window: {
        kind: 'until',
        quote: 'until the start of its next turn',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'migrated from the legacy recklessAttack.tradeoff nested payload (Sol R2); it applies only when the creature elected the grant at the start of its turn',
  },
  {
    recordKey: 'creature:mule',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The mule has advantage on Strength and Dexterity saving throws made against effects that would knock it prone.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['strength', 'dexterity'],
          againstQuotes: ['effects that would knock it prone'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:mummy-lord',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The mummy lord has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:nalfeshnee',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The nalfeshnee has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:night-hag',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The hag has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:octopus',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The octopus has advantage on Dexterity (Stealth) checks made while underwater.',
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
        quote: 'while underwater',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:owl',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The owl has advantage on Wisdom (Perception) checks that rely on hearing or sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:owlbear',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The owlbear has advantage on Wisdom (Perception) checks that rely on sight or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:panther',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The panther has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:pit-fiend',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The pit fiend has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:planetar',
    path: '/traits/3/mechanics',
    ordinal: 0,
    sourceText:
      'The planetar has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:polar-bear',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The bear has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:pseudodragon',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The pseudodragon has advantage on Wisdom (Perception) checks that rely on sight, hearing, or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight', 'hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:pseudodragon',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The pseudodragon has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:quasit',
    path: '/actions/1/mechanics',
    ordinal: 0,
    sourceText:
      'One creature of the quasit’s choice within 20 feet of it must succeed on a DC 10 Wisdom saving throw or be frightened for 1 minute. The target can repeat the saving throw at the end of each of its turns, with disadvantage if the quasit is within line of sight, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['wisdom'],
          occurrence: {
            kind: 'repeat-save',
            quote: 'repeat the saving throw at the end of each of its turns',
          },
        },
      ],
      gates: [
        {
          kind: 'within-line-of-sight',
          quote: 'if the quasit is within line of sight',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      "Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A3): disadvantage applies to the repeat Wisdom save under Scare when the quasit is within the target's line of sight.",
    notes:
      'A3: SCHEMA (gate kind within-line-of-sight); sourceText widened to the save that is repeated.',
  },
  {
    recordKey: 'creature:quasit',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The quasit has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:quipper',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The quipper has advantage on melee attack rolls against any creature that doesn’t have all its hit points.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee'],
        },
      ],
      target: {
        kind: 'below-max-hit-points',
        quote: 'any creature that doesn’t have all its hit points',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","attackType":"melee","constraint":"against any creature that doesn’t have all its hit points"}. eshyra-o5pb.4.3: target kind below-max-hit-points.',
  },
  {
    recordKey: 'creature:rakshasa',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The rakshasa can’t be affected or detected by spells of 6th level or lower unless it wishes to be. It has advantage on saving throws against all other spells and magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['all other spells and magical effects'],
        },
      ],
      exclusions: [{ quote: 'spells of 6th level or lower' }],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A4): the preceding sentence defines the excluded spell tier; the printed advantage still scopes to the other spells and magical effects.',
    notes: 'A4: CHANGE (exclusion typed; sourceText widened).',
  },
  {
    recordKey: 'creature:rat',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The rat has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:reef-shark',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The shark has advantage on an attack roll against a creature if at least one of the shark’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the shark’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the shark’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:roc',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The roc has advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:roper',
    path: '/actions/2/mechanics',
    ordinal: 0,
    sourceText:
      'Until the grapple ends, the target is restrained and has disadvantage on Strength checks and Strength saving throws, and the roper can’t use the same tendril on another target.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
        },
        {
          category: 'savingThrow',
          ability: ['strength'],
        },
      ],
      window: {
        kind: 'until',
        quote: 'Until the grapple ends',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:saber-toothed-tiger',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The tiger has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:sahuagin',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The sahuagin has advantage on melee attack rolls against any creature that doesn’t have all its hit points.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee'],
        },
      ],
      target: {
        kind: 'below-max-hit-points',
        quote: 'any creature that doesn’t have all its hit points',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","attackType":"melee","constraint":"against any creature that doesn’t have all its hit points"}. eshyra-o5pb.4.3: target kind below-max-hit-points.',
  },
  {
    recordKey: 'creature:satyr',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The satyr has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:scout',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The scout has advantage on Wisdom (Perception) checks that rely on hearing or sight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'sight'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:sea-hag',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'Until the start of its next turn, a creature that averts its eyes has disadvantage on attack rolls against the hag.',
    value: {
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [
        {
          category: 'attack',
        },
      ],
      window: {
        kind: 'until',
        quote: 'Until the start of its next turn',
      },
      activation: {
        kind: 'elective',
        quote: 'averts its eyes',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","constraint":"against the hag"}. eshyra-o5pb.4.3: holder attackers-against-holder; elective activation (the creature chooses to avert its eyes).',
  },
  {
    recordKey: 'creature:sea-hag',
    path: '/traits/1/mechanics',
    ordinal: 1,
    sourceText:
      'Any humanoid that starts its turn within 30 feet of the hag and can see the hag’s true form must make a DC 11 Wisdom saving throw. On a failed save, the creature is frightened for 1 minute. A creature can repeat the saving throw at the end of each of its turns, with disadvantage if the hag is within line of sight, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['wisdom'],
          occurrence: {
            kind: 'repeat-save',
            quote: 'repeat the saving throw at the end of each of its turns',
          },
        },
      ],
      gates: [
        {
          kind: 'within-line-of-sight',
          quote: 'if the hag is within line of sight',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      "Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A5): disadvantage applies to the repeat Wisdom save from Horrific Appearance when the hag is within the saving creature's line of sight.",
    notes:
      'A5: SCHEMA (gate kind within-line-of-sight); sourceText widened to the save that is repeated.',
  },
  {
    recordKey: 'creature:shadow',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the shadow has disadvantage on attack rolls, ability checks, and saving throws.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
        },
        {
          category: 'savingThrow',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight","constraint":", ability checks, and saving throws"}.',
  },
  {
    recordKey: 'creature:solar',
    path: '/traits/3/mechanics',
    ordinal: 0,
    sourceText:
      'The solar has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:specter',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the specter has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:stone-giant',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The giant has advantage on Dexterity (Stealth) checks made to hide in rocky terrain.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          purposeQuote: 'made to hide in rocky terrain',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: purpose typed as purposeQuote instead of a quoted while-window.',
  },
  {
    recordKey: 'creature:stone-golem',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The golem has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:swarm-of-bats',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The swarm has advantage on Wisdom (Perception) checks that rely on hearing.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:swarm-of-quippers',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The swarm has advantage on melee attack rolls against any creature that doesn’t have all its hit points.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['melee'],
        },
      ],
      target: {
        kind: 'below-max-hit-points',
        quote: 'any creature that doesn’t have all its hit points',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","attackType":"melee","constraint":"against any creature that doesn’t have all its hit points"}. eshyra-o5pb.4.3: target kind below-max-hit-points.',
  },
  {
    recordKey: 'creature:swarm-of-rats',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The swarm has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:tarrasque',
    path: '/actions/5/mechanics',
    ordinal: 0,
    sourceText:
      'Each creature of the tarrasque’s choice within 120 feet of it and aware of it must succeed on a DC 17 Wisdom saving throw or become frightened for 1 minute. A creature can repeat the saving throw at the end of each of its turns, with disadvantage if the tarrasque is within line of sight, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['wisdom'],
          occurrence: {
            kind: 'repeat-save',
            quote: 'repeat the saving throw at the end of each of its turns',
          },
        },
      ],
      gates: [
        {
          kind: 'within-line-of-sight',
          quote: 'if the tarrasque is within line of sight',
        },
      ],
    },
    decidedBy: SOL,
    ambiguity: 'high',
    basis:
      "Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.7 A6): disadvantage applies to the repeat Wisdom save from Frightful Presence when the tarrasque is within the saving creature's line of sight.",
    notes:
      'A6: SCHEMA (gate kind within-line-of-sight); sourceText widened to the save that is repeated.',
  },
  {
    recordKey: 'creature:tarrasque',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The tarrasque has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:thug',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The thug has advantage on an attack roll against a creature if at least one of the thug’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the thug’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the thug’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:tiger',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The tiger has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:tribal-warrior',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The warrior has advantage on an attack roll against a creature if at least one of the warrior’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the warrior’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the warrior’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:troll',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The troll has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:unicorn',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The unicorn has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:vampire',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'While in mist form, the vampire can’t take any actions, speak, or manipulate objects. It is weightless, has a flying speed of 20 feet, can hover, and can enter a hostile creature’s space and stop there. In addition, if air can pass through a space, the mist can do so without squeezing, and it can’t pass through water. It has advantage on Strength, Dexterity, and Constitution saving throws, and it is immune to all nonmagical damage, except the damage it takes from sunlight.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['strength', 'dexterity', 'constitution'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in mist form',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'The while-window quote "While in mist form" comes from the earlier sentence of the same trait; the holder "It" is the vampire in mist form.',
  },
  {
    recordKey: 'creature:vampire',
    path: '/traits/9/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, it has disadvantage on attack rolls and ability checks.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight","constraint":"and ability checks"}.',
  },
  {
    recordKey: 'creature:vampire-spawn',
    path: '/traits/6/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, it has disadvantage on attack rolls and ability checks.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight","constraint":"and ability checks"}.',
  },
  {
    recordKey: 'creature:vrock',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The vrock has advantage on saving throws against spells and other magical effects.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic savingThrowModifier {"mode":"advantage","against":"spells and other magical effects"}.',
  },
  {
    recordKey: 'creature:vulture',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The vulture has advantage on Wisdom (Perception) checks that rely on sight or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:vulture',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The vulture has advantage on an attack roll against a creature if at least one of the vulture’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the vulture’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the vulture’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:weasel',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The weasel has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:werebear',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The werebear has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:wererat',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The wererat has advantage on Wisdom (Perception) checks that rely on smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:weretiger',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The weretiger has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:werewolf',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The werewolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:wight',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the wight has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:winter-wolf',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:winter-wolf',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on an attack roll against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the wolf’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:winter-wolf',
    path: '/traits/2/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on Dexterity (Stealth) checks made to hide in snowy terrain.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          purposeQuote: 'made to hide in snowy terrain',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: purpose typed as purposeQuote instead of a quoted while-window.',
  },
  {
    recordKey: 'creature:wolf',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:wolf',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The wolf has advantage on attack rolls against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'ally-within-5ft-of-target',
        quote:
          'a creature if at least one of the wolf’s allies is within 5 feet of the creature',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'the ally isn’t incapacitated',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"advantage","constraint":"against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated"}. eshyra-o5pb.4.3: ally adjacency typed via target kind; incapacitated clause kept as quoted gate.',
    basis:
      'The ally must not be incapacitated, and no gate kind types an ally condition, so that clause stays a quoted gate.',
  },
  {
    recordKey: 'creature:worg',
    path: '/traits/0/mechanics',
    ordinal: 0,
    sourceText:
      'The worg has advantage on Wisdom (Perception) checks that rely on hearing or smell.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['hearing', 'smell'],
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
  },
  {
    recordKey: 'creature:wraith',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'While in sunlight, the wraith has disadvantage on attack rolls, as well as on Wisdom (Perception) checks that rely on sight.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While in sunlight',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Replaces heuristic attackRollModifier {"mode":"disadvantage","condition":"While in sunlight"}; abilityCheckModifier {"mode":"disadvantage","ability":"wisdom","skill":"perception","reliesOn":["sight"],"condition":"While in sunlight"}. Legacy entries at indices 1 are folded into this entry\'s scopes and remain only until the heuristic is deleted.',
  },
  {
    recordKey: 'creature:xorn',
    path: '/traits/1/mechanics',
    ordinal: 0,
    sourceText:
      'The xorn has advantage on Dexterity (Stealth) checks made to hide in rocky terrain.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          purposeQuote: 'made to hide in rocky terrain',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.3: purpose typed as purposeQuote instead of a quoted while-window.',
  },
  {
    recordKey: 'creature:young-gold-dragon',
    path: '/actions/5/mechanics',
    ordinal: 0,
    sourceText:
      'Each creature in that area must succeed on a DC 17 Strength saving throw or have disadvantage on Strength-based attack rolls, Strength checks, and Strength saving throws for 1 minute. A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success.',
    value: {
      mode: 'disadvantage',
      holder: 'target',
      rolls: [
        {
          category: 'attack',
          ability: ['strength'],
        },
        {
          category: 'abilityCheck',
          ability: ['strength'],
        },
        {
          category: 'savingThrow',
          ability: ['strength'],
        },
      ],
      gates: [
        {
          kind: 'on-failed-save',
          quote:
            'must succeed on a DC 17 Strength saving throw or have disadvantage',
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for 1 minute',
        duration: {
          kind: 'timed',
          amount: 1,
          unit: 'minute',
        },
      },
      endsWhen: [
        {
          kind: 'on-successful-save',
          quote:
            'A creature can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Sol R7: the failed-save gate and the successful repeat-save termination of the one-minute penalty were outside the value; a creature that succeeds on the initial save or ends the effect early no longer reads as penalized.',
  },
];

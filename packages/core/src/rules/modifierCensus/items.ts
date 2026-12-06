import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for the items emitter group (eshyra-vwcl.3):
 * every advantage/disadvantage roll modifier on magic-item records (curses
 * included). Each row is an explicit decision by the named model from the
 * printed sentence in the record's `description`; `notes` records the old
 * heuristic value a row replaces. Kept sorted by (recordKey, path, ordinal).
 *
 * Equipment records carry no `mechanics.effects` modifiers: their advantage and
 * disadvantage prints (antitoxin, crowbar, magnifying glass, ram, lance, the
 * armor stealth column) are typed by `useProfile` / armor data and are not
 * roll-modifier effect entries.
 */
export const ITEM_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  {
    recordKey: 'magic-item:belt-of-dwarvenkind',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing this belt, you gain the following benefits: • Your Constitution score increases by 2, to a maximum of 20. • You have advantage on Charisma (Persuasion) checks made to interact with dwarves.',
    value: {
      id: 'c2-residual-dwarven-persuasion',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['charisma'],
          skill: ['Persuasion'],
          againstQuotes: ['interact with dwarves'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this belt',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"made to interact with dwarves" is a check-purpose qualifier with no schema field; carried verbatim in againstQuotes (needs a purpose/audience quote field on roll scopes).',
    notes:
      'Old: kind advantage, roll "Charisma (Persuasion) checks", condition "interacting with dwarves"; wearing gate was absent (Sol W37).',
  },
  {
    recordKey: 'magic-item:belt-of-dwarvenkind',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'If you aren’t a dwarf, you gain the following additional benefits while wearing the belt: • You have advantage on saving throws against poison, and you have resistance against poison damage.',
    value: {
      id: 'c2-residual-dwarven-poison-save',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['poison'],
        },
      ],
      window: {
        kind: 'while',
        quote:
          'If you aren’t a dwarf, you gain the following additional benefits while wearing the belt',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: kind advantage, roll "saving throws", condition "against poison; wearer is not a dwarf". The not-a-dwarf and worn gates are carried by the window quote.',
  },
  {
    recordKey: 'magic-item:berserker-axe',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You also have disadvantage on attack rolls with weapons other than this one, unless no foe is within 60 feet of you that you can see or hear.',
    value: {
      id: 'm7-berserker-other-weapons',
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['weapon'],
        },
      ],
      window: {
        kind: 'while',
        quote:
          'unless no foe is within 60 feet of you that you can see or hear',
      },
      binding: {
        stateId: 'm7-berserker-axe-curse',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'The "unless no foe ..." exception is an inverted gate (disadvantage holds only while a foe is in range) that the window kinds cannot express, and "weapons other than this one" has no scope field; both are carried verbatim and the curse state is bound.',
    notes:
      'Old: kind advantage with mode disadvantage, appliesTo "attack rolls with weapons other than the axe", exception string.',
  },
  {
    recordKey: 'magic-item:boots-of-elvenkind',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you wear these boots, your steps make no sound, regardless of the surface you are moving across. You also have advantage on Dexterity (Stealth) checks that rely on moving silently.',
    value: {
      id: 'c2-residual-elvenkind-stealth',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          againstQuotes: ['moving silently'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear these boots',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"rely on moving silently" is not a sense (reliesOn is sight/hearing/smell only), so it is carried verbatim in againstQuotes as a purpose qualifier.',
    notes:
      'Old: condition "rely on moving silently"; wearing gate absent (Sol W38).',
  },
  {
    recordKey: 'magic-item:boots-of-speed',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'If you do, the boots double your walking speed, and any creature that makes an opportunity attack against you has disadvantage on the attack roll.',
    value: {
      id: 'c2-residual-speed-opportunity-attacks',
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'any creature that makes an opportunity attack against you',
      rolls: [
        {
          category: 'attack',
        },
      ],
      window: {
        kind: 'while',
        quote: 'If you do, the boots double your walking speed',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Holder is attackers against the wearer limited to opportunity attacks; the holder enum has no opportunity-attack qualifier, so the print is quoted.',
    notes:
      'Old: kind rollPenaltyDice, roll "opportunity attacks against wearer", condition "boots active". Not a Sol item (further find).',
  },
  {
    recordKey: 'magic-item:candle-of-invocation',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While lit, the candle sheds dim light in a 30-foot radius. Any creature within that light whose alignment matches that of the candle makes attack rolls, saving throws, and ability checks with advantage.',
    value: {
      id: 'c2-residual-invocation-zone',
      mode: 'advantage',
      holder: 'quoted',
      holderQuote:
        'Any creature within that light whose alignment matches that of the candle',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'savingThrow',
        },
        {
          category: 'abilityCheck',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While lit',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Holder is any creature in an area who matches an alignment; the holder enum has no area-occupant value, so the print is quoted.',
    notes:
      'Old: one advantage entry with roll "attack rolls, saving throws, and ability checks" and a long condition string; now one scope per printed category.',
  },
  {
    recordKey: 'magic-item:cloak-of-displacement',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you wear this cloak, it projects an illusion that makes you appear to be standing in a place near your actual location, causing any creature to have disadvantage on attack rolls against you. If you take damage, the property ceases to function until the start of your next turn. This property is suppressed while you are incapacitated, restrained, or otherwise unable to move.',
    value: {
      id: 'c2-residual-displacement-attacks',
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [
        {
          category: 'attack',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear this cloak',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'The printed suspensions (after taking damage until the start of the wearer’s next turn; while incapacitated, restrained or otherwise unable to move) have no window kind, so only the wearing gate is typed.',
    notes:
      'Old: kind rollPenaltyDice, roll "attack rolls against wearer", condition "displacement active" (Sol W39).',
  },
  {
    recordKey: 'magic-item:cloak-of-elvenkind',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you wear this cloak with its hood up, Wisdom (Perception) checks made to see you have disadvantage, and you have advantage on Dexterity (Stealth) checks made to hide, as the cloak’s color shifts to camouflage you.',
    value: {
      id: 'c2-residual-elvenkind-perception',
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'made to see you',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear this cloak with its hood up',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Holder is whoever makes a check to see the wearer; the holder enum has no observer value, so the print is quoted. reliesOn sight is read from "to see you".',
    notes:
      'Old: kind rollPenaltyDice, roll "Wisdom (Perception) checks", condition "made to see wearer while hood is up". Further find (not a Sol item).',
  },
  {
    recordKey: 'magic-item:cloak-of-elvenkind',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While you wear this cloak with its hood up, Wisdom (Perception) checks made to see you have disadvantage, and you have advantage on Dexterity (Stealth) checks made to hide, as the cloak’s color shifts to camouflage you.',
    value: {
      id: 'c2-residual-elvenkind-stealth',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['dexterity'],
          skill: ['Stealth'],
          againstQuotes: ['made to hide'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear this cloak with its hood up',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"made to hide" is a check-purpose qualifier with no schema field; carried verbatim in againstQuotes.',
    notes:
      'Old: condition "made to hide while hood is up"; the cloak-worn gate was absent (Sol W40).',
  },
  {
    recordKey: 'magic-item:cloak-of-the-bat',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing this cloak, you have advantage on Dexterity (Stealth) checks.',
    value: {
      id: 'c2-residual-bat-stealth',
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
        quote: 'While wearing this cloak',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'Old: no condition; wearing gate was absent (Sol W41).',
  },
  {
    recordKey: 'magic-item:demon-armor',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing the armor, you have disadvantage on attack rolls against demons and on saving throws against their spells and special abilities.',
    value: {
      id: 'm7-demon-armor-disadvantage',
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
        {
          category: 'savingThrow',
          againstQuotes: ['their spells and special abilities'],
        },
      ],
      target: {
        kind: 'quoted',
        quote: 'demons',
      },
      window: {
        kind: 'while',
        quote: 'While wearing the armor',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Sol U1: the print says "While wearing the armor", so the window is the worn state, not the curse state; I bound no stateId, leaving curse-lifecycle persistence after remove curse to the existing curse record.',
    notes:
      'Old: kind advantage with mode disadvantage, appliesTo ["attack rolls against demons","saving throws against demon spells and special abilities"].',
  },
  {
    recordKey: 'magic-item:dragon-scale-mail',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing this armor, you gain a +1 bonus to AC, you have advantage on saving throws against the Frightful Presence and breath weapons of dragons, and you have resistance to one damage type that is determined by the kind of dragon that provided the scales (see the table).',
    value: {
      id: 'c2-residual-dragon-presence-save',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['the Frightful Presence'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this armor',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'The print is one list "the Frightful Presence and breath weapons of dragons" with "of dragons" qualifying both; the pack keeps two entries (ids referenced), so each carries its own item and the shared "of dragons" is not repeated.',
    notes:
      'Old: roll "saving throws", condition "against dragons’ Frightful Presence"; wearing gate absent (Sol W42).',
  },
  {
    recordKey: 'magic-item:dragon-scale-mail',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While wearing this armor, you gain a +1 bonus to AC, you have advantage on saving throws against the Frightful Presence and breath weapons of dragons, and you have resistance to one damage type that is determined by the kind of dragon that provided the scales (see the table).',
    value: {
      id: 'c2-residual-dragon-breath-save',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['breath weapons of dragons'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this armor',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Second half of the same printed list; see the Frightful Presence row for the split.',
    notes:
      'Old: roll "saving throws", condition "against dragon breath weapons"; wearing gate absent (Sol W43).',
  },
  {
    recordKey: 'magic-item:eyes-of-minute-seeing',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing them, you can see much better than normal out to a range of 1 foot. You have advantage on Intelligence (Investigation) checks that rely on sight while searching an area or studying an object within that range.',
    value: {
      id: 'c2-residual-minute-investigation',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['intelligence'],
          skill: ['Investigation'],
          reliesOn: ['sight'],
          againstQuotes: [
            'while searching an area or studying an object within that range',
          ],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing them',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"while searching an area or studying an object within that range" is a purpose and range qualifier with no field; carried verbatim in againstQuotes.',
    notes:
      'Old: condition "rely on sight while searching an area or studying an object within 1 foot"; wearing gate absent (Sol W44).',
  },
  {
    recordKey: 'magic-item:eyes-of-the-eagle',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing them, you have advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      id: 'c2-residual-eagle-perception',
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
      window: {
        kind: 'while',
        quote: 'While wearing them',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'Old: condition "rely on sight"; wearing gate absent (Sol W45).',
  },
  {
    recordKey: 'magic-item:holy-avenger',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you hold the drawn sword, it creates an aura in a 10-foot radius around you. You and all creatures friendly to you in the aura have advantage on saving throws against spells and other magical effects. If you have 17 or more levels in the paladin class, the radius of the aura increases to 30 feet.',
    value: {
      id: 'c2-residual-holy-avenger-aura-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
      window: {
        kind: 'while',
        quote:
          'While you hold the drawn sword, it creates an aura in a 10-foot radius around you',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'The aura radius (10 feet, or 30 with 17 paladin levels) has no field; only the quoted window carries the 10-foot radius, and the 30-foot upgrade is untyped.',
    notes:
      'Old: one entry mixing self and friendly creatures in a free-text condition. Split into self (this row) and allies-of-self (new entry 3).',
  },
  {
    recordKey: 'magic-item:holy-avenger',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While you hold the drawn sword, it creates an aura in a 10-foot radius around you. You and all creatures friendly to you in the aura have advantage on saving throws against spells and other magical effects. If you have 17 or more levels in the paladin class, the radius of the aura increases to 30 feet.',
    value: {
      id: 'c2-residual-holy-avenger-aura-allies-saves',
      mode: 'advantage',
      holder: 'allies-of-self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
      window: {
        kind: 'while',
        quote:
          'While you hold the drawn sword, it creates an aura in a 10-foot radius around you',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Same aura-radius limitation as the self row; "all creatures friendly to you in the aura" is the allies-of-self holder.',
    notes:
      'Added entry: the old pack folded the allies into the self entry’s condition string.',
  },
  {
    recordKey: 'magic-item:iron-flask',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'If the target is native to a plane of existence other than the one you’re on, the target must succeed on a DC 17 Wisdom saving throw or be trapped in the flask. If the target has been trapped by the flask before, it has advantage on the saving throw.',
    value: {
      id: 'c2-residual-iron-flask-known-save',
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['wisdom'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'If the target has been trapped by the flask before',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: roll "the DC 17 Wisdom saving throw to avoid being trapped in the flask", condition "target has been trapped by this flask before".',
  },
  {
    recordKey: 'magic-item:mantle-of-spell-resistance',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You have advantage on saving throws against spells while you wear this cloak.',
    value: {
      id: 'c2-residual-spell-resistance-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'while you wear this cloak',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'Old: condition "against spells"; wearing gate absent (Sol W46).',
  },
  {
    recordKey: 'magic-item:mirror-of-life-trapping',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Any creature other than you that sees its reflection in the activated mirror while within 30 feet of it must succeed on a DC 15 Charisma saving throw or be trapped, along with anything it is wearing or carrying, in one of the mirror’s twelve extradimensional cells. This saving throw is made with advantage if the creature knows the mirror’s nature, and constructs succeed on the saving throw automatically.',
    value: {
      id: 'c2-residual-mirror-known-save',
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'savingThrow',
          ability: ['charisma'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'if the creature knows the mirror’s nature',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: roll "the DC 15 Charisma saving throw to avoid being trapped in the mirror", condition "creature knows mirror’s nature".',
  },
  {
    recordKey: 'magic-item:necklace-of-adaptation',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing this necklace, you can breathe normally in any environment, and you have advantage on saving throws made against harmful gases and vapors (such as cloudkill and stinking cloud effects, inhaled poisons, and the breath weapons of some dragons).',
    value: {
      id: 'c2-residual-adaptation-gas-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['harmful gases and vapors'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this necklace',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: condition "against harmful gases and vapors"; wearing gate absent (Sol W47).',
  },
  {
    recordKey: 'magic-item:oathbow',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'When you make a ranged attack roll with this weapon against your sworn enemy, you have advantage on the roll.',
    value: {
      id: 'c2-residual-oathbow-sworn-enemy-attacks',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['ranged'],
        },
      ],
      target: {
        kind: 'quoted',
        quote: 'your sworn enemy',
      },
      window: {
        kind: 'while',
        quote:
          'When you make a ranged attack roll with this weapon against your sworn enemy',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: roll "attack rolls", condition "ranged attack roll made with this weapon against your sworn enemy".',
  },
  {
    recordKey: 'magic-item:oathbow',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While your sworn enemy lives, you have disadvantage on attack rolls with all other weapons.',
    value: {
      id: 'm7-oathbow-other-weapons',
      mode: 'disadvantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
          attackForm: ['weapon'],
        },
      ],
      window: {
        kind: 'while',
        quote:
          'While your sworn enemy lives, you have disadvantage on attack rolls with all other weapons',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"all other weapons" (excluding the bow itself) has no scope field, so the window quote carries the whole printed clause.',
    notes:
      'Old: kind advantage with mode disadvantage, appliesTo "attack rolls with all other weapons while sworn enemy lives".',
  },
  {
    recordKey: 'magic-item:potion-of-climbing',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'When you drink this potion, you gain a climbing speed equal to your walking speed for 1 hour. During this time, you have advantage on Strength (Athletics) checks you make to climb.',
    value: {
      id: 'c2-residual-potion-climb-checks',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          skill: ['Athletics'],
          againstQuotes: ['you make to climb'],
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for 1 hour',
        duration: {
          kind: 'timed',
          amount: 1,
          unit: 'hour',
        },
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"you make to climb" is a check-purpose qualifier with no field; carried verbatim in againstQuotes. The record carries two entries for this one printed advantage (see index 2).',
    notes: 'Old: condition "checks to climb during one-hour duration".',
  },
  {
    recordKey: 'magic-item:potion-of-climbing',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'When you drink this potion, you gain a climbing speed equal to your walking speed for 1 hour. During this time, you have advantage on Strength (Athletics) checks you make to climb.',
    value: {
      id: 'climb-advantage',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          skill: ['Athletics'],
          againstQuotes: ['you make to climb'],
        },
      ],
      window: {
        kind: 'duration',
        quote: 'for 1 hour',
        duration: {
          kind: 'timed',
          amount: 1,
          unit: 'hour',
        },
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Duplicate of the index-0 advantage; the pack emits both (Sol counts both) and the drink operation references this one by id, so both are typed identically.',
    notes:
      'Old: kind checkBonus {ability strength, skill athletics, mode advantage, scope "checks to climb", duration 1 hour}.',
  },
  {
    recordKey: 'magic-item:ring-of-elemental-command',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing this ring, you have advantage on attack rolls against elementals from the linked plane, and they have disadvantage on attack rolls against you.',
    value: {
      id: 'c2-residual-elemental-command-attacks',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'attack',
        },
      ],
      target: {
        kind: 'quoted',
        quote: 'elementals from the linked plane',
      },
      window: {
        kind: 'while',
        quote: 'While wearing this ring',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: condition "target elemental is from linked plane"; wearing gate absent (Sol W48).',
  },
  {
    recordKey: 'magic-item:ring-of-elemental-command',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While wearing this ring, you have advantage on attack rolls against elementals from the linked plane, and they have disadvantage on attack rolls against you.',
    value: {
      id: 'c2-residual-elemental-command-defense',
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'elementals from the linked plane',
      rolls: [
        {
          category: 'attack',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this ring',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Holder is attackers against the wearer limited to elementals of the linked plane; the holder enum has no creature-type qualifier, so the print is quoted ("they" refers to these elementals).',
    notes:
      'Old: kind rollPenaltyDice, roll "attack rolls against wearer", condition "attacker elemental is from linked plane". Further find (not a Sol item).',
  },
  {
    recordKey: 'magic-item:ring-of-spell-turning',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While wearing this ring, you have advantage on saving throws against any spell that targets only you (not in an area of effect).',
    value: {
      id: 'c2-residual-spell-turning-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: [
            'any spell that targets only you (not in an area of effect)',
          ],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this ring',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: condition "spell that targets only you (not in an area of effect)"; wearing gate absent (Sol W49).',
  },
  {
    recordKey: 'magic-item:robe-of-eyes',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you wear the robe, you gain the following benefits: • The robe lets you see in all directions, and you have advantage on Wisdom (Perception) checks that rely on sight.',
    value: {
      id: 'c2-residual-robe-eyes-perception',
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
      window: {
        kind: 'while',
        quote: 'While you wear the robe',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'Old: condition "rely on sight"; wearing gate absent (Sol W50).',
  },
  {
    recordKey: 'magic-item:robe-of-scintillating-colors',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you wear it, you can use an action and expend 1 charge to cause the garment to display a shifting pattern of dazzling hues until the end of your next turn. During this time, the robe sheds bright light in a 30-foot radius and dim light for an additional 30 feet. Creatures that can see you have disadvantage on attack rolls against you.',
    value: {
      id: 'vwcl-scintillating-colors-attackers-disadvantage',
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'Creatures that can see you',
      rolls: [
        {
          category: 'attack',
        },
      ],
      window: {
        kind: 'until',
        quote: 'until the end of your next turn',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'Holder is attackers against the wearer who can see the wearer; the holder enum has no sight-qualified attacker value, so the print is quoted. The window is the display, which ends at the end of the wearer’s next turn (kind "until").',
    notes:
      'Added entry (Sol O46): the pack had only the activation, charge and stunned payload.',
  },
  {
    recordKey: 'magic-item:robe-of-the-archmagi',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You gain these benefits while wearing the robe: • If you aren’t wearing armor, your base Armor Class is 15 + your Dexterity modifier. • You have advantage on saving throws against spells and other magical effects.',
    value: {
      id: 'c2-residual-archmagi-magic-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'while wearing the robe',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: condition "against spells and magical effects"; worn gate absent (Sol W51).',
  },
  {
    recordKey: 'magic-item:rod-of-alertness',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Alertness. While holding the rod, you have advantage on Wisdom (Perception) checks and on rolls for initiative.',
    value: {
      id: 'vwcl-rod-of-alertness-advantage',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
        },
        {
          category: 'initiative',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While holding the rod',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'Added entry (Sol O47): alertness was in prose only.',
  },
  {
    recordKey: 'magic-item:rope-of-climbing',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While knotted, the rope shortens to a 50-foot length and grants advantage on checks made to climb it.',
    value: {
      id: 'vwcl-rope-of-climbing-climb-advantage',
      mode: 'advantage',
      holder: 'target',
      rolls: [
        {
          category: 'abilityCheck',
          againstQuotes: ['made to climb it'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While knotted',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'The rope grants advantage to whoever makes the climbing check, not to its own wearer; "target" (the creature the effect is on) is the nearest holder, and "made to climb it" is a purpose qualifier carried verbatim in againstQuotes.',
    notes: 'Added entry (Sol O48): knot operation only, no modifier.',
  },
  {
    recordKey: 'magic-item:scarab-of-protection',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'It provides two benefits while it is on your person: • You have advantage on saving throws against spells.',
    value: {
      id: 'c2-residual-scarab-spell-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'while it is on your person',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: condition "against spells while the scarab is on your person".',
  },
  {
    recordKey: 'magic-item:spellguard-shield',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While holding this shield, you have advantage on saving throws against spells and other magical effects, and spell attacks have disadvantage against you.',
    value: {
      id: 'c2-residual-spellguard-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While holding this shield',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: condition "against spells and magical effects"; holding gate absent (Sol W52).',
  },
  {
    recordKey: 'magic-item:spellguard-shield',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'While holding this shield, you have advantage on saving throws against spells and other magical effects, and spell attacks have disadvantage against you.',
    value: {
      id: 'c2-residual-spellguard-attacks',
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      rolls: [
        {
          category: 'attack',
          attackForm: ['spell'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While holding this shield',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Old: kind rollPenaltyDice, roll "spell attacks against wearer" (the print says holder, Sol W53).',
  },
  {
    recordKey: 'magic-item:staff-of-the-magi',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Spell Absorption. While holding the staff, you have advantage on saving throws against spells.',
    value: {
      id: 'c2-residual-magi-spell-saves',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While holding the staff',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes: 'Old: condition "against spells"; holding gate absent (Sol W54).',
  },
  {
    recordKey: 'magic-item:wand-of-binding',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Assisted Escape. While holding the wand, you can use your reaction to expend 1 charge and gain advantage on a saving throw you make to avoid being paralyzed or restrained, or you can expend 1 charge and gain advantage on any check you make to escape a grapple.',
    value: {
      id: 'c2-residual-assisted-escape-save',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['to avoid being paralyzed or restrained'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While holding the wand',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"to avoid being paralyzed or restrained" is a purpose qualifier with no field, carried verbatim in againstQuotes; the reaction and 1-charge cost are on the assisted-escape operation.',
    notes: 'Old: roll "saving throw", condition restating the cost (Sol W55).',
  },
  {
    recordKey: 'magic-item:wand-of-binding',
    path: '/mechanics',
    ordinal: 1,
    sourceText:
      'Assisted Escape. While holding the wand, you can use your reaction to expend 1 charge and gain advantage on a saving throw you make to avoid being paralyzed or restrained, or you can expend 1 charge and gain advantage on any check you make to escape a grapple.',
    value: {
      id: 'c2-residual-assisted-escape-check',
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          againstQuotes: ['to escape a grapple'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While holding the wand',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      '"to escape a grapple" is a purpose qualifier with no field, carried verbatim in againstQuotes; the 1-charge cost is on the assisted-escape operation.',
    notes: 'Old: roll "ability check", condition restating the cost.',
  },
];

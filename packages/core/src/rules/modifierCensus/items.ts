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
          purposeQuote: 'made to interact with dwarves',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While wearing this belt',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): "made to interact with dwarves" moved from againstQuotes to purposeQuote; ambiguity high -> low. Old: kind advantage, roll "Charisma (Persuasion) checks", condition "interacting with dwarves"; wearing gate was absent (Sol W37).',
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
      gates: [
        {
          kind: 'quoted',
          quote: 'If you aren’t a dwarf',
        },
      ],
      window: {
        kind: 'while',
        quote: 'while wearing the belt',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the not-a-dwarf condition moved out of the window quote into a quoted gate; the window now carries only the worn state. Old: kind advantage, roll "saving throws", condition "against poison; wearer is not a dwarf".',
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
      suspensions: [
        {
          quote:
            'unless no foe is within 60 feet of you that you can see or hear',
        },
      ],
      exclusions: [
        {
          quote: 'other than this one',
        },
      ],
      binding: {
        stateId: 'm7-berserker-axe-curse',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the "unless no foe ..." clause is now a suspension and "other than this one" an exclusion; the curse state binding carries the lifecycle (the print scopes this to the cursed wearer in the preceding sentences). Old: kind advantage with mode disadvantage, appliesTo "attack rolls with weapons other than the axe", exception string.',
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
          purposeQuote: 'rely on moving silently',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear these boots',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): "rely on moving silently" is not a sense, so it moved from againstQuotes to purposeQuote; ambiguity high -> low. Old: condition "rely on moving silently"; wearing gate absent (Sol W38).',
  },
  {
    recordKey: 'magic-item:boots-of-speed',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'While you wear these boots, you can use a bonus action and click the boots’ heels together. If you do, the boots double your walking speed, and any creature that makes an opportunity attack against you has disadvantage on the attack roll.',
    value: {
      id: 'c2-residual-speed-opportunity-attacks',
      mode: 'disadvantage',
      holder: 'attackers-against-holder',
      holderQualifier: {
        attackClass: 'opportunity',
        quote: 'any creature that makes an opportunity attack against you',
      },
      activation: {
        kind: 'elective',
        quote: 'you can use a bonus action and click the boots’ heels together',
      },
      rolls: [
        {
          category: 'attack',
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
      'The effect ends when the heels are clicked again and the property stops after 10 minutes of total use until a long rest; neither the "until clicked again" end nor the 10-minute budget has a typed field here, so only the worn window and the elective activation are typed.',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): holder quoted -> attackers-against-holder with attackClass opportunity; activation typed elective; sourceText widened to the preceding sentence so the activation quote is verbatim. Old: kind rollPenaltyDice, roll "opportunity attacks against wearer", condition "boots active". Not a Sol item (further find).',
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
      holder: 'creatures-in-area',
      area: {
        shape: 'radius',
        feet: 30,
        quote: 'the candle sheds dim light in a 30-foot radius',
      },
      gates: [
        {
          kind: 'quoted',
          quote: 'whose alignment matches that of the candle',
        },
      ],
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
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): holder quoted -> creatures-in-area with the 30-foot dim-light radius, and the alignment match as a quoted gate (alignment has no typed form); ambiguity high -> low. Old: one advantage entry with roll "attack rolls, saving throws, and ability checks" and a long condition string; now one scope per printed category.',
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
      suspensions: [
        {
          quote:
            'If you take damage, the property ceases to function until the start of your next turn',
        },
        {
          quote:
            'This property is suppressed while you are incapacitated, restrained, or otherwise unable to move',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear this cloak',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the two printed suspensions are now typed suspensions; ambiguity high -> low. Old: kind rollPenaltyDice, roll "attack rolls against wearer", condition "displacement active" (Sol W39).',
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
      holder: 'checkers-against-holder',
      holderQualifier: {
        perceives: ['sight'],
        quote: 'made to see you',
      },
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
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): holder quoted -> checkers-against-holder with perceives sight; ambiguity high -> low. Old: kind rollPenaltyDice, roll "Wisdom (Perception) checks", condition "made to see wearer while hood is up". Further find (not a Sol item).',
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
          purposeQuote: 'made to hide',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you wear this cloak with its hood up',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): "made to hide" moved from againstQuotes to purposeQuote; ambiguity high -> low. Old: condition "made to hide while hood is up"; the cloak-worn gate was absent (Sol W40).',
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
      'The target "demons" has no typed form (target kinds carry no creature type), so it stays quoted; the "savingThrow against their spells and special abilities" scope likewise rests on that same quoted antecedent. Per Sol U1 the window is the worn state, not the curse state.',
    notes:
      'Re-decided (eshyra-o5pb.4.5): kept target quoted as the honest fallback and re-stated the basis. Old: kind advantage with mode disadvantage, appliesTo ["attack rolls against demons","saving throws against demon spells and special abilities"].',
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
      'The print is one list "the Frightful Presence and breath weapons of dragons" where "of dragons" plausibly qualifies both items; the pack keeps two entries (ids referenced), so this quote omits the shared "of dragons" and the print does not settle whether it attaches to the Frightful Presence item.',
    notes:
      'Re-assessed (eshyra-o5pb.4.5): remains high for the shared-qualifier doubt. Old: roll "saving throws", condition "against dragons’ Frightful Presence"; wearing gate absent (Sol W42).',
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
    ambiguity: 'low',
    notes:
      'Re-assessed (eshyra-o5pb.4.5): the quote is the verbatim printed item; the shared-list doubt is recorded on the Frightful Presence row. Old: roll "saving throws", condition "against dragon breath weapons"; wearing gate absent (Sol W43).',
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
          purposeQuote: 'while searching an area or studying an object',
        },
      ],
      gates: [
        {
          kind: 'within-distance',
          feet: 1,
          quote: 'within that range',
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
      '"within that range" (1 foot, from "out to a range of 1 foot") follows "studying an object"; the print does not settle whether it also bounds "searching an area", so the distance gate is typed on the whole purpose.',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): purpose moved to purposeQuote and the 1-foot range to a within-distance gate. Old: condition "rely on sight while searching an area or studying an object within 1 foot"; wearing gate absent (Sol W44).',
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
      area: {
        shape: 'radius',
        feet: 10,
        quote: 'in a 10-foot radius around you',
        upgrades: [
          {
            feet: 30,
            quote:
              'If you have 17 or more levels in the paladin class, the radius of the aura increases to 30 feet',
          },
        ],
      },
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you hold the drawn sword',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the aura radius and its 30-foot paladin upgrade are now a typed area; the window carries only the held-sword state; ambiguity high -> low. Old: one entry mixing self and friendly creatures in a free-text condition. Split into self (this row) and allies-of-self (new entry 3).',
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
      area: {
        shape: 'radius',
        feet: 10,
        quote: 'in a 10-foot radius around you',
        upgrades: [
          {
            feet: 30,
            quote:
              'If you have 17 or more levels in the paladin class, the radius of the aura increases to 30 feet',
          },
        ],
      },
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['spells and other magical effects'],
        },
      ],
      window: {
        kind: 'while',
        quote: 'While you hold the drawn sword',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): typed aura area as on the self row; "all creatures friendly to you in the aura" is the allies-of-self holder; ambiguity high -> low. Added entry: the old pack folded the allies into the self entry’s condition string.',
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
      gates: [
        {
          kind: 'quoted',
          quote: 'If the target has been trapped by the flask before',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the prior-trapping condition is a quoted gate rather than a "while" window (it is a condition, not a span). Old: roll "the DC 17 Wisdom saving throw to avoid being trapped in the flask", condition "target has been trapped by this flask before".',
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
      gates: [
        {
          kind: 'quoted',
          quote: 'if the creature knows the mirror’s nature',
        },
      ],
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the knows-the-mirror condition is a quoted gate rather than a "while" window. Old: roll "the DC 15 Charisma saving throw to avoid being trapped in the mirror", condition "creature knows mirror’s nature".',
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
          purposeQuote: 'with this weapon',
        },
      ],
      target: {
        kind: 'quoted',
        quote: 'your sworn enemy',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'high',
    basis:
      'The sworn enemy is a creature designated by earlier prose (the target of a ranged attack until it dies or dawn seven days later); no target kind names such a state, so the target stays quoted.',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): the window that restated the whole clause is dropped (the clause is the roll scope, not a span); "with this weapon" is the purposeQuote. Old: roll "attack rolls", condition "ranged attack roll made with this weapon against your sworn enemy".',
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
      exclusions: [
        {
          quote: 'all other weapons',
        },
      ],
      window: {
        kind: 'while',
        quote: 'While your sworn enemy lives',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): "all other weapons" (not the bow) is an exclusion and the window carries only "While your sworn enemy lives"; ambiguity high -> low. Old: kind advantage with mode disadvantage, appliesTo "attack rolls with all other weapons while sworn enemy lives".',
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
          purposeQuote: 'you make to climb',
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
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): "you make to climb" moved from againstQuotes to purposeQuote; ambiguity high -> low. The record carries two entries for this one printed advantage (see ordinal 1). Old: condition "checks to climb during one-hour duration".',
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
          purposeQuote: 'you make to climb',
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
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): purposeQuote as on ordinal 0. Duplicate of the ordinal-0 advantage; the pack emits both (Sol counts both) and the drink operation references this one by id, so both are typed identically. Old: kind checkBonus {ability strength, skill athletics, mode advantage, scope "checks to climb", duration 1 hour}.',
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
    ambiguity: 'high',
    basis:
      'The target "elementals from the linked plane" has no typed form (target kinds carry no creature type, and the linked plane is chosen by the GM elsewhere), so it stays quoted.',
    notes:
      'Re-decided (eshyra-o5pb.4.5): kept target quoted as the honest fallback; ambiguity low -> high per the quoted-fallback rule. Old: condition "target elemental is from linked plane"; wearing gate absent (Sol W48).',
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
      holder: 'attackers-against-holder',
      holderQualifier: {
        creatureTypes: ['elemental'],
        quote: 'elementals from the linked plane',
      },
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
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): holder quoted -> attackers-against-holder with creature type elemental; the "from the linked plane" limit is carried by the verbatim qualifier quote ("they" refers to these elementals); ambiguity high -> low. Old: kind rollPenaltyDice, roll "attack rolls against wearer", condition "attacker elemental is from linked plane". Further find (not a Sol item).',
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
      holder: 'attackers-against-holder',
      holderQualifier: {
        perceives: ['sight'],
        quote: 'Creatures that can see you',
      },
      activation: {
        kind: 'resource',
        quote: 'you can use an action and expend 1 charge',
      },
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
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): holder quoted -> attackers-against-holder perceiving by sight; activation typed as a charge resource; ambiguity high -> low. Added entry (Sol O46): the pack had only the activation, charge and stunned payload.',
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
      holder: 'quoted',
      holderQuote: 'checks made to climb it',
      rolls: [
        {
          category: 'abilityCheck',
          purposeQuote: 'made to climb it',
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
      'The rope grants advantage to whoever makes the climbing check, not to a wearer; the print names no holder and no holder value means "any creature climbing the rope", so the holder stays the honest quoted fallback.',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): "made to climb it" moved from againstQuotes to purposeQuote; holder target -> quoted because "target" was an interpretive stretch (the pack value holder changes accordingly). Added entry (Sol O48): knot operation only, no modifier.',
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
          purposeQuote: 'to avoid being paralyzed or restrained',
        },
      ],
      activation: {
        kind: 'reaction',
        quote: 'you can use your reaction to expend 1 charge',
      },
      window: {
        kind: 'while',
        quote: 'While holding the wand',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): purpose moved to purposeQuote and the reaction plus 1-charge cost typed as a reaction activation; ambiguity high -> low. Old: roll "saving throw", condition restating the cost (Sol W55).',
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
          purposeQuote: 'to escape a grapple',
        },
      ],
      activation: {
        kind: 'resource',
        quote: 'you can expend 1 charge',
      },
      window: {
        kind: 'while',
        quote: 'While holding the wand',
      },
    },
    decidedBy: 'claude-sonnet-5-5',
    ambiguity: 'low',
    notes:
      'Re-decided on the extended schema (eshyra-o5pb.4.5): purpose moved to purposeQuote and the 1-charge cost typed as a resource activation; ambiguity high -> low. Old: roll "ability check", condition restating the cost.',
  },
];

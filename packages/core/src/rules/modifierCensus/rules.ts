import type { RollModifierValue } from '../rollModifierShape.js';
import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for rule records (eshyra-o5pb.4.11, Sol final
 * review R1; enumerated omissions O49-O68 of eshyra-o5pb.1). A rule carries
 * its prose in `data.text` and no `mechanics` object, so the importer creates
 * `/mechanics/effects` on the rule and the row quotes `text`. Every row is an
 * explicit decision by claude-sonnet-5-5 from the printed sentence.
 *
 * Conventions:
 * - A rule that says "you" with no narrower holder uses the `any-roller`
 *   holder; a gate states the printed circumstance in the print's own words.
 * - Where a printed context sentence ("Underwater the following rules apply",
 *   "Sometimes two or more characters team up") governs the modifier, it lies
 *   inside the row's sourceText and is typed as a window or gate, so no row
 *   reads as an unconditional grant.
 * - A GM-discretion clause is typed as a quoted gate; the row stays `low`
 *   unless the print leaves a real reading open.
 * - Passive-check arithmetic ("If the creature has advantage, add 5") and the
 *   definitional prose of rule:advantage-and-disadvantage grant no modifier
 *   and have no row.
 * Kept sorted by (recordKey, path, ordinal).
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

const RANGED_CLOSE = 'within 5 feet of a hostile creature';

export const RULE_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  row(
    'rule:armor-guidance',
    0,
    'If you wear armor that you lack proficiency with, you have disadvantage on any ability check, saving throw, or attack roll that involves Strength or Dexterity, and you can’t cast spells.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [
        { category: 'abilityCheck', ability: ['strength', 'dexterity'] },
        { category: 'savingThrow', ability: ['strength', 'dexterity'] },
        { category: 'attack', ability: ['strength', 'dexterity'] },
      ],
      gates: [
        {
          kind: 'quoted',
          quote: 'If you wear armor that you lack proficiency with',
        },
      ],
    },
    'low',
    { notes: 'omitted (Sol O49, R1)' },
  ),
  row(
    'rule:armor-guidance',
    1,
    'If the Armor table shows “Disadvantage” in the Stealth column, the wearer has disadvantage on Dexterity (Stealth) checks.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'the wearer',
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
          quote:
            'If the Armor table shows “Disadvantage” in the Stealth column',
        },
      ],
    },
    'low',
    {
      notes:
        'sibling of O49 found by the recursive scan (R1): the armor Stealth column disadvantage in the same rule',
    },
  ),
  row(
    'rule:casting-a-spell-attack-rolls',
    0,
    'Remember that you have disadvantage on a ranged attack roll if you are within 5 feet of a hostile creature that can see you and that isn’t incapacitated.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack', attackForm: ['ranged'] }],
      gates: [
        { kind: 'within-distance', feet: 5, quote: RANGED_CLOSE },
        {
          kind: 'quoted',
          quote: 'that can see you and that isn’t incapacitated',
        },
      ],
    },
    'low',
    { notes: 'omitted (Sol O50, R1); printed again as the close-combat rule' },
  ),
  row(
    'rule:hiding',
    0,
    'However, under certain circumstances, the GM might allow you to stay hidden as you approach a creature that is distracted, allowing you to gain advantage on an attack roll before you are seen.',
    {
      mode: 'advantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack' }],
      target: { kind: 'self-is-hidden-from' },
      gates: [
        {
          kind: 'quoted',
          quote:
            'under certain circumstances, the GM might allow you to stay hidden as you approach a creature that is distracted',
        },
      ],
      window: { kind: 'until', quote: 'before you are seen' },
    },
    'low',
    {
      notes:
        'omitted (Sol O51, R1): at the GM’s discretion; the discretion and the distracted creature are the quoted gate',
    },
  ),
  row(
    'rule:mounts-and-vehicles',
    0,
    'A military saddle braces the rider, helping you keep your seat on an active mount in battle. It gives you advantage on any check you make to remain mounted.',
    {
      mode: 'advantage',
      holder: 'quoted',
      holderQuote: 'the rider',
      rolls: [
        {
          category: 'abilityCheck',
          purposeQuote: 'to remain mounted',
          instrumentQuote: 'A military saddle',
        },
      ],
    },
    'low',
    { notes: 'omitted (Sol O52, R1)' },
  ),
  {
    ...row(
      'rule:poisons',
      0,
      'Ingested. A creature must swallow an entire dose of ingested poison to suffer its effects. The dose can be delivered in food or a liquid. You may decide that a partial dose has a reduced effect, such as allowing advantage on the saving throw or dealing only half damage on a failed save.',
      {
        mode: 'advantage',
        holder: 'target',
        rolls: [
          {
            category: 'savingThrow',
            againstQuotes: ['ingested poison'],
            purposeQuote: 'the saving throw',
          },
        ],
        gates: [{ kind: 'quoted', quote: 'a partial dose' }],
        activation: {
          kind: 'elective',
          quote:
            'You may decide that a partial dose has a reduced effect, such as allowing advantage on the saving throw',
        },
      },
      'high',
      {
        basis:
          'Adjudicated by gpt-6.2-sol (eshyra-o5pb.4.12): replaced. The print offers advantage as one discretionary example of a reduced partial-dose effect, for ingested poison only; choosing half damage instead gives no advantage.',
        notes: 'omitted (Sol O53, R1)',
      },
    ),
    decidedBy: 'gpt-6.2-sol',
  },

  row(
    'rule:range',
    0,
    'Your attack roll has disadvantage when your target is beyond normal range, and you can’t attack a target beyond the long range.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack', attackForm: ['ranged'] }],
      gates: [
        { kind: 'quoted', quote: 'when your target is beyond normal range' },
      ],
    },
    'low',
    {
      notes:
        'omitted (Sol O54, R1); the prohibition on attacking beyond the long range is not a roll modifier and is carried by the range data',
    },
  ),
  row(
    'rule:ranged-attacks-in-close-combat',
    0,
    'When you make a ranged attack with a weapon, a spell, or some other means, you have disadvantage on the attack roll if you are within 5 feet of a hostile creature who can see you and who isn’t incapacitated.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack', attackForm: ['ranged'] }],
      gates: [
        { kind: 'within-distance', feet: 5, quote: RANGED_CLOSE },
        {
          kind: 'quoted',
          quote: 'who can see you and who isn’t incapacitated',
        },
      ],
    },
    'low',
    { notes: 'omitted (Sol O55, R1)' },
  ),
  row(
    'rule:recuperating',
    0,
    'After three days of downtime spent recuperating, you can make a DC 15 Constitution saving throw. On a successful save, you can choose one of the following results: • End one effect on you that prevents you from regaining hit points. • For the next 24 hours, gain advantage on saving throws against one disease or poison currently affecting you.',
    {
      mode: 'advantage',
      holder: 'any-roller',
      rolls: [
        {
          category: 'savingThrow',
          againstQuotes: ['one disease or poison currently affecting you'],
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote:
            'After three days of downtime spent recuperating, you can make a DC 15 Constitution saving throw',
        },
        { kind: 'quoted', quote: 'On a successful save' },
      ],
      activation: {
        kind: 'elective',
        quote: 'you can choose one of the following results',
      },
      window: {
        kind: 'duration',
        quote: 'For the next 24 hours',
        duration: { kind: 'timed', amount: 24, unit: 'hour' },
      },
    },
    'low',
    { notes: 'omitted (Sol O56, R1)' },
  ),
  row(
    'rule:special-weapons',
    0,
    'You have disadvantage when you use a lance to attack a target within 5 feet of you.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack', instrumentQuote: 'use a lance' }],
      gates: [
        {
          kind: 'within-distance',
          feet: 5,
          quote: 'a target within 5 feet of you',
        },
      ],
    },
    'low',
    {
      notes:
        'sibling of the equipment:lance row found by the recursive scan (R1): the same sentence is printed in the special-weapons rule',
    },
  ),
  row(
    'rule:squeezing-into-a-smaller-space',
    0,
    'While squeezing through a space, a creature must spend 1 extra foot for every foot it moves there, and it has disadvantage on attack rolls and Dexterity saving throws. Attack rolls against the creature have advantage while it’s in the smaller space.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'a creature',
      rolls: [
        { category: 'attack' },
        { category: 'savingThrow', ability: ['dexterity'] },
      ],
      window: { kind: 'while', quote: 'While squeezing through a space' },
    },
    'low',
    { notes: 'omitted (Sol O57, R1); the attackers’ advantage is ordinal 1' },
  ),
  row(
    'rule:squeezing-into-a-smaller-space',
    1,
    'While squeezing through a space, a creature must spend 1 extra foot for every foot it moves there, and it has disadvantage on attack rolls and Dexterity saving throws. Attack rolls against the creature have advantage while it’s in the smaller space.',
    {
      mode: 'advantage',
      holder: 'attackers-against-holder',
      rolls: [{ category: 'attack' }],
      window: { kind: 'while', quote: 'while it’s in the smaller space' },
    },
    'low',
    {
      notes:
        'omitted (Sol O58, R1); the holder is the squeezing creature of the preceding sentence, inside sourceText',
    },
  ),
  row(
    'rule:underwater-combat',
    0,
    'Underwater the following rules apply. When making a melee weapon attack, a creature that doesn’t have a swimming speed (either natural or granted by magic) has disadvantage on the attack roll unless the weapon is a dagger, javelin, shortsword, spear, or trident.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote:
        'a creature that doesn’t have a swimming speed (either natural or granted by magic)',
      rolls: [{ category: 'attack', attackForm: ['melee', 'weapon'] }],
      exclusions: [
        {
          quote:
            'unless the weapon is a dagger, javelin, shortsword, spear, or trident',
        },
      ],
      window: { kind: 'while', quote: 'Underwater the following rules apply' },
    },
    'low',
    { notes: 'omitted (Sol O59, R1)' },
  ),
  row(
    'rule:underwater-combat',
    1,
    'Underwater the following rules apply. When making a melee weapon attack, a creature that doesn’t have a swimming speed (either natural or granted by magic) has disadvantage on the attack roll unless the weapon is a dagger, javelin, shortsword, spear, or trident. A ranged weapon attack automatically misses a target beyond the weapon’s normal range. Even against a target within normal range, the attack roll has disadvantage unless the weapon is a crossbow, a net, or a weapon that is thrown like a javelin (including a spear, trident, or dart).',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack', attackForm: ['ranged', 'weapon'] }],
      gates: [
        { kind: 'quoted', quote: 'Even against a target within normal range' },
      ],
      exclusions: [
        {
          quote:
            'unless the weapon is a crossbow, a net, or a weapon that is thrown like a javelin (including a spear, trident, or dart)',
        },
      ],
      window: { kind: 'while', quote: 'Underwater the following rules apply' },
    },
    'low',
    {
      notes:
        'omitted (Sol O60, R1); the automatic miss beyond normal range is not a roll modifier',
    },
  ),
  row(
    'rule:unseen-attackers-and-targets',
    0,
    'When you attack a target that you can’t see, you have disadvantage on the attack roll.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'a target that you can’t see' },
    },
    'low',
    { notes: 'omitted (Sol O61, R1)' },
  ),
  row(
    'rule:unseen-attackers-and-targets',
    1,
    'When a creature can’t see you, you have advantage on attack rolls against it.',
    {
      mode: 'advantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'a creature can’t see you' },
    },
    'low',
    { notes: 'omitted (Sol O62, R1)' },
  ),
  {
    ...row(
      'rule:using-inspiration',
      0,
      'If you have inspiration, you can expend it when you make an attack roll, saving throw, or ability check. Spending your inspiration gives you advantage on that roll.',
      {
        mode: 'advantage',
        holder: 'any-roller',
        rolls: [
          { category: 'attack' },
          { category: 'savingThrow' },
          { category: 'abilityCheck' },
        ],
        gates: [{ kind: 'quoted', quote: 'If you have inspiration' }],
        activation: {
          kind: 'resource',
          quote:
            'you can expend it when you make an attack roll, saving throw, or ability check',
        },
        instanceQuote:
          'Spending your inspiration gives you advantage on that roll',
      },
      'low',
      {
        notes:
          'omitted (Sol O63, R1). eshyra-o5pb.4.12 item 3: the benefit is on the very roll the inspiration is spent on (instanceQuote), not a later "next" roll, and all three printed roll types can be the spend.',
      },
    ),
    decidedBy: 'claude-opus-5-6',
  },

  {
    ...row(
      'rule:variant-encumbrance',
      0,
      'When you use this variant, ignore the Strength column of the Armor table. If you carry weight in excess of 5 times your Strength score, you are encumbered, which means your speed drops by 10 feet. If you carry weight in excess of 10 times your Strength score, up to your maximum carrying capacity, you are instead heavily encumbered, which means your speed drops by 20 feet and you have disadvantage on ability checks, attack rolls, and saving throws that use Strength, Dexterity, or Constitution.',
      {
        mode: 'disadvantage',
        holder: 'any-roller',
        rolls: [
          {
            category: 'abilityCheck',
            ability: ['strength', 'dexterity', 'constitution'],
          },
          {
            category: 'attack',
            ability: ['strength', 'dexterity', 'constitution'],
          },
          {
            category: 'savingThrow',
            ability: ['strength', 'dexterity', 'constitution'],
          },
        ],
        gates: [
          { kind: 'quoted', quote: 'When you use this variant' },
          {
            kind: 'quoted',
            quote:
              'If you carry weight in excess of 10 times your Strength score, up to your maximum carrying capacity',
          },
        ],
      },
      'low',
      {
        notes:
          'omitted (Sol O64, R1). eshyra-o5pb.4.12 item 3: the penalty exists only when the table uses this variant',
      },
    ),
    decidedBy: 'claude-opus-5-6',
  },
  row(
    'rule:vision-and-light',
    0,
    'In a lightly obscured area, such as dim light, patchy fog, or moderate foliage, creatures have disadvantage on Wisdom (Perception) checks that rely on sight.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['wisdom'],
          skill: ['Perception'],
          reliesOn: ['sight'],
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote:
            'In a lightly obscured area, such as dim light, patchy fog, or moderate foliage',
        },
      ],
    },
    'low',
    { notes: 'omitted (Sol O65, R1)' },
  ),
  row(
    'rule:weapon-properties',
    0,
    'Small creatures have disadvantage on attack rolls with heavy weapons.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: 'Small creatures',
      rolls: [{ category: 'attack', instrumentQuote: 'with heavy weapons' }],
    },
    'low',
    { notes: 'omitted (Sol O66, R1)' },
  ),
  row(
    'rule:weapon-properties',
    1,
    'When attacking a target beyond normal range, you have disadvantage on the attack roll.',
    {
      mode: 'disadvantage',
      holder: 'any-roller',
      rolls: [{ category: 'attack', attackForm: ['ranged', 'weapon'] }],
      gates: [
        {
          kind: 'quoted',
          quote: 'When attacking a target beyond normal range',
        },
      ],
    },
    'low',
    {
      notes: 'omitted (Sol O67, R1); the combat range rule repeats the clause',
    },
  ),
  {
    ...row(
      'rule:working-together',
      0,
      'Sometimes two or more characters team up to attempt a task. The character who’s leading the effort—or the one with the highest ability modifier—can make an ability check with advantage, reflecting the help provided by the other characters. In combat, this requires the Help action. A character can only provide help if the task is one that he or she could attempt alone. For example, trying to open a lock requires proficiency with thieves’ tools, so a character who lacks that proficiency can’t help another character in that task. Moreover, a character can help only when two or more individuals working together would actually be productive. Some tasks, such as threading a needle, are no easier with help.',
      {
        mode: 'advantage',
        holder: 'quoted',
        holderQuote:
          'The character who’s leading the effort—or the one with the highest ability modifier',
        rolls: [{ category: 'abilityCheck' }],
        gates: [
          {
            kind: 'quoted',
            quote: 'In combat, this requires the Help action',
          },
          {
            kind: 'quoted',
            quote: 'two or more characters team up to attempt a task',
          },
          {
            kind: 'quoted',
            quote:
              'A character can only provide help if the task is one that he or she could attempt alone',
          },
          {
            kind: 'quoted',
            quote:
              'a character can help only when two or more individuals working together would actually be productive',
          },
        ],
        activation: {
          kind: 'elective',
          quote: 'can make an ability check with advantage',
        },
      },
      'low',
      {
        notes:
          'omitted (Sol O68, R1): productive assistance by eligible helpers; combat uses the Help action, which has its own typed action modifiers',
      },
    ),
    decidedBy: 'claude-opus-5-6',
  },
];

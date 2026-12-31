import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for equipment records (eshyra-o5pb.4.11, Sol
 * final review R1: the lance's close-range disadvantage, the antitoxin's
 * poison-save advantage, and the sibling prints the recursive scan reports).
 * Equipment carries its print in `data.description`; the importer creates
 * `/mechanics/effects` on the record. Their `useProfile` clauses remain the
 * separate F3/F9 consumer representation of the same sentence. Every row is an
 * explicit decision by claude-sonnet-5-5. Kept sorted by
 * (recordKey, path, ordinal).
 */

const DECIDER = 'claude-sonnet-5-5';

export const EQUIPMENT_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  {
    recordKey: 'equipment:antitoxin-vial',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A creature that drinks this vial of liquid gains advantage on saving throws against poison for 1 hour. It confers no benefit to undead or constructs.',
    value: {
      mode: 'advantage',
      holder: 'quoted',
      holderQuote: 'A creature that drinks this vial of liquid',
      rolls: [{ category: 'savingThrow', againstQuotes: ['poison'] }],
      exclusions: [{ quote: 'It confers no benefit to undead or constructs' }],
      window: {
        kind: 'duration',
        quote: 'for 1 hour',
        duration: { kind: 'timed', amount: 1, unit: 'hour' },
      },
    },
    decidedBy: 'claude-opus-5-6',
    ambiguity: 'low',
    notes:
      'eshyra-o5pb.4.13 sweep: the holder is the creature that drinks the vial, not its owner. omitted (Sol R1 discovered equipment case): the drinker has advantage on saves against poison for one hour; undead and constructs are excluded',
  },
  {
    recordKey: 'equipment:crowbar',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'Using a crowbar grants advantage to Strength checks where the crowbar’s leverage can be applied.',
    value: {
      mode: 'advantage',
      holder: 'any-roller',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          instrumentQuote: 'Using a crowbar',
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote: 'where the crowbar’s leverage can be applied',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol R1 sibling equipment case found by the recursive scan)',
  },
  {
    recordKey: 'equipment:lance',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You have disadvantage when you use a lance to attack a target within 5 feet of you.',
    value: {
      mode: 'disadvantage',
      holder: 'self',
      rolls: [{ category: 'attack', instrumentQuote: 'use a lance' }],
      gates: [
        {
          kind: 'within-distance',
          feet: 5,
          quote: 'a target within 5 feet of you',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes: 'omitted (Sol R1 discovered equipment case)',
  },
  {
    recordKey: 'equipment:magnifying-glass',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'A magnifying glass grants advantage on any ability check made to appraise or inspect an item that is small or highly detailed.',
    value: {
      mode: 'advantage',
      holder: 'any-roller',
      rolls: [
        {
          category: 'abilityCheck',
          purposeQuote:
            'to appraise or inspect an item that is small or highly detailed',
          instrumentQuote: 'A magnifying glass',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol R1 sibling equipment case found by the recursive scan)',
  },
  {
    recordKey: 'equipment:ram-portable',
    path: '/mechanics',
    ordinal: 0,
    sourceText:
      'You can use a portable ram to break down doors. When doing so, you gain a +4 bonus on the Strength check. One other character can help you use the ram, giving you advantage on this check.',
    value: {
      mode: 'advantage',
      holder: 'self',
      rolls: [
        {
          category: 'abilityCheck',
          ability: ['strength'],
          purposeQuote: 'to break down doors',
          instrumentQuote: 'a portable ram',
        },
      ],
      gates: [
        {
          kind: 'quoted',
          quote: 'One other character can help you use the ram',
        },
      ],
    },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes:
      'omitted (Sol R1 sibling equipment case found by the recursive scan); the +4 bonus is not an advantage modifier',
  },
];

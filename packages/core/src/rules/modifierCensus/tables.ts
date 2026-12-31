import type { RollModifierValue } from '../rollModifierShape.js';
import type { ModifierCensusRow } from './types.js';

/**
 * Reviewed modifier-census rows for table records (eshyra-o5pb.4.11, Sol final
 * review R1; enumerated omissions O86-O90 of eshyra-o5pb.1). A table result
 * lives in one cell of `data.rows`; each row's `proseAt` is that cell and the
 * importer creates `/mechanics/effects` on the table record. Every row is an
 * explicit decision by claude-sonnet-5-5 from the cell's printed sentence.
 *
 * The madness durations (1d10 minutes, 1d10 x 10 hours) are printed outside
 * these cells (the table's own projection types them), so no window is typed
 * here. Each value names its d100 result (`binding.tableRowLabel`), so one
 * result's modifier never reads as applying to another. Kept sorted by (recordKey, path, ordinal).
 */

const DECIDER = 'claude-sonnet-5-5';

function row(
  recordKey: string,
  ordinal: number,
  proseAt: string,
  sourceText: string,
  value: RollModifierValue,
  notes: string,
  tableRowLabel: string,
): ModifierCensusRow {
  return {
    recordKey,
    path: '/mechanics',
    proseAt,
    ordinal,
    sourceText,
    value: { ...value, binding: { tableRowLabel } },
    decidedBy: DECIDER,
    ambiguity: 'low',
    notes,
  };
}

const AFFLICTED = 'The character';

export const TABLE_MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  row(
    'table:long-term-madness',
    0,
    '/rows/1/1',
    'The character experiences vivid hallucinations and has disadvantage on ability checks.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: AFFLICTED,
      rolls: [{ category: 'abilityCheck' }],
    },
    'omitted (Sol O86, R1): long-term madness result 11-20',
    '11–20',
  ),
  row(
    'table:long-term-madness',
    1,
    '/rows/2/1',
    'The character has disadvantage on Wisdom and Charisma checks.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: AFFLICTED,
      rolls: [{ category: 'abilityCheck', ability: ['wisdom', 'charisma'] }],
    },
    'omitted (Sol O87, R1): long-term madness result 21-30',
    '21–30',
  ),
  row(
    'table:long-term-madness',
    2,
    '/rows/5/1',
    'The character becomes attached to a “lucky charm,” such as a person or an object, and has disadvantage on attack rolls, ability checks, and saving throws while more than 30 feet from it.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: AFFLICTED,
      rolls: [
        { category: 'attack' },
        { category: 'abilityCheck' },
        { category: 'savingThrow' },
      ],
      gates: [
        {
          kind: 'beyond-distance',
          feet: 30,
          quote: 'while more than 30 feet from it',
        },
      ],
    },
    'omitted (Sol O88, R1): long-term madness result 46-55; "it" is the lucky charm named in the same sentence, a person or an object',
    '46–55',
  ),
  row(
    'table:long-term-madness',
    3,
    '/rows/7/1',
    'The character experiences uncontrollable tremors or tics, which impose disadvantage on attack rolls, ability checks, and saving throws that involve Strength or Dexterity.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: AFFLICTED,
      rolls: [
        { category: 'attack', ability: ['strength', 'dexterity'] },
        { category: 'abilityCheck', ability: ['strength', 'dexterity'] },
        { category: 'savingThrow', ability: ['strength', 'dexterity'] },
      ],
    },
    'omitted (Sol O89, R1): long-term madness result 66-75',
    '66–75',
  ),
  row(
    'table:short-term-madness',
    0,
    '/rows/5/1',
    'The character experiences vivid hallucinations and has disadvantage on ability checks.',
    {
      mode: 'disadvantage',
      holder: 'quoted',
      holderQuote: AFFLICTED,
      rolls: [{ category: 'abilityCheck' }],
    },
    'omitted (Sol O90, R1): short-term madness result 61-70',
    '61–70',
  ),
];

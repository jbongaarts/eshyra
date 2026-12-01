import { assertUniqueSorted, compareStrings } from '../censusCore.js';
import { CREATURE_MODIFIER_CENSUS } from './creatures.js';
import { FEATURE_MODIFIER_CENSUS } from './features.js';
import { ITEM_MODIFIER_CENSUS } from './items.js';
import { SPELL_MODIFIER_CENSUS } from './spells.js';
import type { ModifierCensusRow } from './types.js';

export type { ModifierCensusRow } from './types.js';

export function modifierCensusRowId(
  row: Pick<ModifierCensusRow, 'recordKey' | 'path' | 'index'>,
): string {
  return `${row.recordKey} ${row.path}.effects[${row.index}]`;
}

export function compareModifierCensusRows(
  a: ModifierCensusRow,
  b: ModifierCensusRow,
): number {
  return (
    compareStrings(a.recordKey, b.recordKey) ||
    compareStrings(a.path, b.path) ||
    a.index - b.index
  );
}

/**
 * The whole modifier census: the emitter-group tables concatenated in
 * canonical (recordKey, path, index) order. The groups are split so row
 * passes run in parallel without conflict; the id uniqueness across groups
 * is asserted here, at module load.
 */
export const MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  ...CREATURE_MODIFIER_CENSUS,
  ...SPELL_MODIFIER_CENSUS,
  ...ITEM_MODIFIER_CENSUS,
  ...FEATURE_MODIFIER_CENSUS,
].sort(compareModifierCensusRows);

assertUniqueSorted(
  MODIFIER_CENSUS,
  'modifier census',
  modifierCensusRowId,
  compareModifierCensusRows,
);

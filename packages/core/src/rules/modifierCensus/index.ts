import {
  assertUniqueSorted,
  compareStrings,
  deepFreeze,
} from '../censusCore.js';
import { CREATURE_MODIFIER_CENSUS } from './creatures.js';
import { EQUIPMENT_MODIFIER_CENSUS } from './equipment.js';
import { FEATURE_MODIFIER_CENSUS } from './features.js';
import { ITEM_MODIFIER_CENSUS } from './items.js';
import { MODIFIER_CENSUS_MANIFEST } from './manifest.js';
import { RULE_MODIFIER_CENSUS } from './rules.js';
import { SPELL_MODIFIER_CENSUS } from './spells.js';
import { TABLE_MODIFIER_CENSUS } from './tables.js';
import type { ModifierCensusRow } from './types.js';

export type { ModifierCensusManifestEntry } from './manifest.js';
export { MODIFIER_CENSUS_MANIFEST } from './manifest.js';
export type { ModifierCensusRow } from './types.js';

export function modifierCensusRowId(
  row: Pick<ModifierCensusRow, 'recordKey' | 'path' | 'ordinal'>,
): string {
  return `${row.recordKey} ${row.path}.modifiers[${row.ordinal}]`;
}

export function compareModifierCensusRows(
  a: ModifierCensusRow,
  b: ModifierCensusRow,
): number {
  return (
    compareStrings(a.recordKey, b.recordKey) ||
    compareStrings(a.path, b.path) ||
    a.ordinal - b.ordinal
  );
}

/**
 * The whole modifier census: the emitter-group tables concatenated in
 * canonical (recordKey, path, ordinal) order. The groups are split so row
 * passes run in parallel without conflict; the id uniqueness across groups
 * is asserted here, at module load.
 */
export const MODIFIER_CENSUS: readonly ModifierCensusRow[] = [
  ...CREATURE_MODIFIER_CENSUS,
  ...SPELL_MODIFIER_CENSUS,
  ...ITEM_MODIFIER_CENSUS,
  ...FEATURE_MODIFIER_CENSUS,
  ...RULE_MODIFIER_CENSUS,
  ...TABLE_MODIFIER_CENSUS,
  ...EQUIPMENT_MODIFIER_CENSUS,
].sort(compareModifierCensusRows);

assertUniqueSorted(
  MODIFIER_CENSUS,
  'modifier census',
  modifierCensusRowId,
  compareModifierCensusRows,
);

// The tables, the combined census and the helpers are deep-frozen at module
// load, so nothing a genuine build or audit reaches can be rewritten through an
// export. The export-walk test in conditionCensusImmutability.test.ts covers
// every export of these modules.
deepFreeze(CREATURE_MODIFIER_CENSUS);
deepFreeze(SPELL_MODIFIER_CENSUS);
deepFreeze(ITEM_MODIFIER_CENSUS);
deepFreeze(FEATURE_MODIFIER_CENSUS);
deepFreeze(RULE_MODIFIER_CENSUS);
deepFreeze(TABLE_MODIFIER_CENSUS);
deepFreeze(EQUIPMENT_MODIFIER_CENSUS);
deepFreeze(MODIFIER_CENSUS);
deepFreeze(MODIFIER_CENSUS_MANIFEST);
deepFreeze(modifierCensusRowId);
deepFreeze(compareModifierCensusRows);

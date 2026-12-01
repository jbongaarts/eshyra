/**
 * Mechanics for the reviewed modifier census (`modifierCensus/`): schema
 * validation of the table (including the verbatim-quote check), the index the
 * importer and the audit share, and the fail-closed resolution that emits
 * roll-modifier effects from the table and proves pack == census
 * (eshyra-o87o; census contract of eshyra-o5pb.4, built on `censusCore.ts`).
 *
 * Nothing here decides what a sentence means. The census holds that decision;
 * this module only proves, mechanically, that the pack and the census agree
 * and that every row still quotes the printed source. While the tables are
 * empty every entry point is inert: no record is touched and no finding arises.
 */

import {
  assertUniqueSorted,
  censusKeysMissingFrom,
  mechanicsOwnerAt,
  mechanicsSites,
} from './censusCore.js';
import { validateRollModifierValue } from './kindSchemas.js';
import {
  compareModifierCensusRows,
  MODIFIER_CENSUS,
  type ModifierCensusRow,
  modifierCensusRowId,
} from './modifierCensus/index.js';
import {
  type RollModifierValue,
  rollModifierQuotes,
} from './rollModifierShape.js';
import type { RulesRecord } from './types.js';

const MECHANICS_POINTER_RE = /^(?:\/[^/~]+)*\/mechanics$/;

/**
 * Effect kinds that carry a roll modifier today (the four retired modifier
 * kinds plus `rollModifier`). `requireEveryModifierCovered` demands a census
 * row for each such entry.
 */
export const MODIFIER_EFFECT_KINDS: ReadonlySet<string> = new Set([
  'attackRollModifier',
  'abilityCheckModifier',
  'savingThrowModifier',
  'advantage',
  'rollModifier',
]);

/**
 * Every quote field of `value` must be a verbatim substring of the row's
 * `sourceText`, so free text can never masquerade as typed data. Throws on
 * the first quote that is not.
 */
export function assertModifierQuotesVerbatim(
  value: RollModifierValue,
  sourceText: string,
  label: string,
): void {
  for (const { field, quote } of rollModifierQuotes(value)) {
    if (!sourceText.includes(quote)) {
      throw new Error(
        `modifier census row ${field} is not a verbatim substring of its sourceText (${label}): ${JSON.stringify(quote)}`,
      );
    }
  }
}

/** The effect the importer emits for a row. */
export function modifierEffectOf(
  row: ModifierCensusRow,
): Record<string, unknown> {
  const { id, ...rest } = row.value;
  return { ...(id === undefined ? {} : { id }), kind: 'rollModifier', ...rest };
}

/**
 * Schema-validate a census: well-formed pointer and index, trimmed non-empty
 * sourceText, recorded decider, honest ambiguity (a `high` row states its
 * basis), a value valid under the roll-modifier schema whose quotes are all
 * verbatim in the row's sourceText, and canonical, duplicate-free order.
 * Throws on the first violation.
 */
export function validateModifierCensus(
  rows: readonly ModifierCensusRow[],
): void {
  for (const row of rows) {
    const id = modifierCensusRowId(row);
    if (row.recordKey.length === 0) {
      throw new Error(`modifier census row has an empty recordKey (${id})`);
    }
    if (!MECHANICS_POINTER_RE.test(row.path)) {
      throw new Error(
        `modifier census row path must be a pointer ending in /mechanics (${id})`,
      );
    }
    if (!Number.isInteger(row.index) || row.index < 0) {
      throw new Error(
        `modifier census row index must be a non-negative integer (${id})`,
      );
    }
    if (row.sourceText.trim() !== row.sourceText || row.sourceText === '') {
      throw new Error(
        `modifier census row sourceText must be non-empty and trimmed (${id})`,
      );
    }
    if (row.decidedBy.trim() === '') {
      throw new Error(`modifier census row needs a decidedBy model id (${id})`);
    }
    if (row.ambiguity !== 'low' && row.ambiguity !== 'high') {
      throw new Error(
        `modifier census row ambiguity must be "low" or "high" (${id})`,
      );
    }
    if (
      row.ambiguity === 'high' &&
      (row.basis === undefined || row.basis.trim() === '')
    ) {
      throw new Error(
        `modifier census row with ambiguity "high" needs a one-line basis (${id})`,
      );
    }
    validateRollModifierValue(
      modifierEffectOf(row) as Record<string, unknown>,
      `modifier census row ${id}`,
    );
    assertModifierQuotesVerbatim(row.value, row.sourceText, id);
  }
  assertUniqueSorted(
    rows,
    'modifier census',
    modifierCensusRowId,
    compareModifierCensusRows,
  );
}

/** Census rows grouped by record key, then looked up by (path, index). */
export class ModifierCensusIndex {
  private readonly byRecord = new Map<string, Map<string, ModifierCensusRow>>();

  constructor(rows: readonly ModifierCensusRow[]) {
    validateModifierCensus(rows);
    for (const row of rows) {
      let bucket = this.byRecord.get(row.recordKey);
      if (bucket === undefined) {
        bucket = new Map();
        this.byRecord.set(row.recordKey, bucket);
      }
      bucket.set(`${row.path}\u0000${row.index}`, row);
    }
  }

  row(
    recordKey: string,
    path: string,
    index: number,
  ): ModifierCensusRow | undefined {
    return this.byRecord.get(recordKey)?.get(`${path}\u0000${index}`);
  }

  rowsFor(recordKey: string): readonly ModifierCensusRow[] {
    return [...(this.byRecord.get(recordKey)?.values() ?? [])];
  }

  recordKeys(): readonly string[] {
    return [...this.byRecord.keys()];
  }

  get isEmpty(): boolean {
    return this.byRecord.size === 0;
  }
}

let defaultIndex: ModifierCensusIndex | undefined;

/** The index over the committed census (validated once, on first use). */
export function modifierCensusIndex(): ModifierCensusIndex {
  defaultIndex ??= new ModifierCensusIndex(MODIFIER_CENSUS);
  return defaultIndex;
}

export type ModifierCensusProblemCode =
  | 'owner-absent'
  | 'quote-not-verbatim'
  | 'effect-mismatch'
  | 'effect-without-row';

export interface ModifierCensusProblem {
  readonly code: ModifierCensusProblemCode;
  readonly path: string;
  readonly index: number;
  readonly detail: string;
}

export interface ModifierCensusCheckOptions {
  /**
   * True for the complete real import and the committed pack: a row whose
   * owning object is absent is a problem. Reduced fixture imports carry
   * partial records under real keys, so there such rows are skipped.
   */
  readonly requireCompleteCensus?: boolean;
  /**
   * Demand a census row for every emitted roll-modifier entry
   * (`MODIFIER_EFFECT_KINDS`). Off while heuristics still emit entries the
   * census has no row for; the row-pass bead (eshyra-vwcl) turns it on.
   */
  readonly requireEveryModifierCovered?: boolean;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Compare one record's `mechanics.effects` entries with its census rows. A
 * row whose owning object is absent, whose sourceText is not verbatim in the
 * owning prose, or whose entry is not exactly the row's typed effect is a
 * problem; with `requireEveryModifierCovered`, so is a modifier entry with no
 * row. The same function judges a committed pack (audit) and an importer
 * build (after the rows were applied).
 */
export function checkRecordAgainstModifierCensus(
  record: RulesRecord,
  index: ModifierCensusIndex,
  options: ModifierCensusCheckOptions = {},
): readonly ModifierCensusProblem[] {
  const problems: ModifierCensusProblem[] = [];
  for (const row of index.rowsFor(record.key)) {
    const where = `${row.path}.effects[${row.index}]`;
    const resolved = mechanicsOwnerAt(record.data, record.kind, row.path);
    if (resolved === undefined) {
      if (options.requireCompleteCensus === true) {
        problems.push({
          code: 'owner-absent',
          path: row.path,
          index: row.index,
          detail: `modifier census row ${where} names an owning object the record does not have`,
        });
      }
      continue;
    }
    if (!resolved.prose.includes(row.sourceText)) {
      problems.push({
        code: 'quote-not-verbatim',
        path: row.path,
        index: row.index,
        detail: `${where} census sourceText is not a verbatim substring of the owning prose: ${JSON.stringify(row.sourceText)}`,
      });
    }
    const effects = resolved.mechanics?.effects;
    const emitted = Array.isArray(effects) ? effects[row.index] : undefined;
    if (
      emitted === undefined ||
      canonicalJson(emitted) !== canonicalJson(modifierEffectOf(row))
    ) {
      problems.push({
        code: 'effect-mismatch',
        path: row.path,
        index: row.index,
        detail: `${where} is not the census row's typed rollModifier effect (pack has ${emitted === undefined ? 'no entry' : canonicalJson(emitted)})`,
      });
    }
  }
  if (options.requireEveryModifierCovered === true) {
    for (const site of mechanicsSites(record.data, record.kind, (m) =>
      Array.isArray(m.effects),
    )) {
      (site.mechanics.effects as unknown[]).forEach((effect, i) => {
        if (typeof effect !== 'object' || effect === null) return;
        const kind = (effect as Record<string, unknown>).kind;
        if (
          typeof kind === 'string' &&
          MODIFIER_EFFECT_KINDS.has(kind) &&
          index.row(record.key, site.path, i) === undefined
        ) {
          problems.push({
            code: 'effect-without-row',
            path: site.path,
            index: i,
            detail: `${site.path}.effects[${i}] is a ${kind} entry but the modifier census has no row for it`,
          });
        }
      });
    }
  }
  return problems;
}

/**
 * Record keys the census has rows for that are absent from `records`: the
 * reverse half of the bijection, which a per-record check cannot see.
 */
export function modifierCensusRecordsMissingFrom(
  records: readonly Pick<RulesRecord, 'key'>[],
  index: ModifierCensusIndex,
): readonly string[] {
  return censusKeysMissingFrom(records, index.recordKeys());
}

/**
 * Importer stage: write each census row's typed `rollModifier` effect into
 * its owning `mechanics.effects` array (replacing the entry at the row's
 * index, or appending when the index is the array's end), then prove
 * pack == census. Fails closed — throws — on a row whose owning object is
 * absent (complete import), an index that leaves a gap, a sourceText that is
 * not verbatim in the owning prose, or a row of a record the import never
 * emits. An empty census returns the input records untouched. Returns new
 * records for the rows' owners; inputs are not mutated.
 */
export function applyModifierCensus(
  records: readonly RulesRecord[],
  rows: readonly ModifierCensusRow[] = MODIFIER_CENSUS,
  options: ModifierCensusCheckOptions = {},
): readonly RulesRecord[] {
  const index =
    rows === MODIFIER_CENSUS
      ? modifierCensusIndex()
      : new ModifierCensusIndex(rows);
  const out: RulesRecord[] = [];
  const problems: string[] = [];
  const coverage = options.requireEveryModifierCovered === true;
  for (const record of records) {
    const recordRows = index.rowsFor(record.key);
    if (recordRows.length === 0 && !coverage) {
      out.push(record);
      continue;
    }
    const data = structuredClone(record.data);
    for (const row of recordRows) {
      const resolved = mechanicsOwnerAt(data, record.kind, row.path);
      if (resolved === undefined) continue; // reported by the check below
      const mechanics = resolved.mechanics ?? {};
      if (resolved.mechanics === undefined)
        resolved.owner.mechanics = mechanics;
      const effects = Array.isArray(mechanics.effects)
        ? (mechanics.effects as unknown[])
        : [];
      if (row.index > effects.length) {
        problems.push(
          `${record.key}: ${row.path}.effects[${row.index}] leaves a gap after ${effects.length} entries`,
        );
        continue;
      }
      effects[row.index] = modifierEffectOf(row);
      mechanics.effects = effects;
    }
    const next: RulesRecord =
      recordRows.length === 0 ? record : { ...record, data };
    for (const problem of checkRecordAgainstModifierCensus(
      next,
      index,
      options,
    )) {
      problems.push(`${record.key}: ${problem.detail}`);
    }
    out.push(next);
  }
  if (options.requireCompleteCensus === true) {
    for (const key of modifierCensusRecordsMissingFrom(records, index)) {
      problems.push(`${key}: census rows exist but the record was not emitted`);
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `modifier census disagrees with the importer output (${problems.length}):\n${problems.join('\n')}`,
    );
  }
  return out;
}

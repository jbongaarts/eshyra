/**
 * Mechanics for the reviewed modifier census (`modifierCensus/`): schema
 * validation of the table (including the verbatim-quote check), the index the
 * importer and the audit share, and the fail-closed resolution that emits
 * roll-modifier effects from the table and proves pack == census
 * (eshyra-o87o; census contract of eshyra-o5pb.4, built on `censusCore.ts`).
 *
 * Nothing here decides what a sentence means. The census holds that decision;
 * this module only proves, mechanically, that the pack and the census agree
 * and that every row still quotes the printed source. The census is the sole
 * source of `rollModifier` entries: no heuristic emits them, and the importer
 * applies it to the FINAL record prose, so quotes are matched against the text
 * the pack carries. Every export of this module is deep-frozen at load.
 */

import {
  assertUniqueSorted,
  carriedProse,
  censusKeysMissingFrom,
  deepFreeze,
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
    if (!Number.isInteger(row.ordinal) || row.ordinal < 0) {
      throw new Error(
        `modifier census row ordinal must be a non-negative integer (${id})`,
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
  // The census defines emission order, so each owner's ordinals must be a
  // gapless 0..n-1 run: a gap would mean a row was lost or never decided.
  let owner: string | undefined;
  let expected = 0;
  for (const row of rows) {
    const key = `${row.recordKey}\u0000${row.path}`;
    if (key !== owner) {
      owner = key;
      expected = 0;
    }
    if (row.ordinal !== expected) {
      throw new Error(
        `modifier census ordinals must run 0..n-1 per owning object (${modifierCensusRowId(row)} expected ordinal ${expected})`,
      );
    }
    expected += 1;
  }
}

/**
 * Census rows grouped by record key, then by owning `mechanics` pointer, in
 * ordinal order. The index keeps deep-frozen private copies of its rows and
 * returns only frozen data, so no caller can alias or mutate the authority a
 * build and the audit both consult.
 */
export class ModifierCensusIndex {
  readonly #byRecord = new Map<
    string,
    Map<string, readonly ModifierCensusRow[]>
  >();

  constructor(rows: readonly ModifierCensusRow[]) {
    validateModifierCensus(rows);
    const grouped = new Map<string, Map<string, ModifierCensusRow[]>>();
    for (const source of rows) {
      const row = deepFreeze(structuredClone(source));
      let paths = grouped.get(row.recordKey);
      if (paths === undefined) {
        paths = new Map();
        grouped.set(row.recordKey, paths);
      }
      const list = paths.get(row.path) ?? [];
      list.push(row);
      paths.set(row.path, list);
    }
    for (const [recordKey, paths] of grouped) {
      this.#byRecord.set(
        recordKey,
        new Map([...paths].map(([path, list]) => [path, Object.freeze(list)])),
      );
    }
    Object.freeze(this);
  }

  /** The rows of one owning object, in ordinal order. */
  rowsAt(recordKey: string, path: string): readonly ModifierCensusRow[] {
    return this.#byRecord.get(recordKey)?.get(path) ?? EMPTY_ROWS;
  }

  /** The owning `mechanics` pointers a record has rows for. */
  pathsFor(recordKey: string): readonly string[] {
    return Object.freeze([...(this.#byRecord.get(recordKey)?.keys() ?? [])]);
  }

  rowsFor(recordKey: string): readonly ModifierCensusRow[] {
    return Object.freeze(
      [...(this.#byRecord.get(recordKey)?.values() ?? [])].flat(),
    );
  }

  recordKeys(): readonly string[] {
    return Object.freeze([...this.#byRecord.keys()]);
  }

  get isEmpty(): boolean {
    return this.#byRecord.size === 0;
  }
}

const EMPTY_ROWS: readonly ModifierCensusRow[] = Object.freeze([]);

// Validated and frozen once at module load: the genuine import and audit
// resolve against this index, never a later read of an exported alias.
const DEFAULT_INDEX = new ModifierCensusIndex(MODIFIER_CENSUS);

/** The index over the committed census. */
export function modifierCensusIndex(): ModifierCensusIndex {
  return DEFAULT_INDEX;
}

export type ModifierCensusProblemCode =
  | 'owner-absent'
  | 'quote-not-verbatim'
  | 'effect-mismatch'
  | 'effect-without-row';

export interface ModifierCensusProblem {
  readonly code: ModifierCensusProblemCode;
  readonly path: string;
  readonly ordinal: number;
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
   * Demand a census row for every emitted advantage/disadvantage
   * modifier entry, including entries under owners the census has
   * no rows for. On for every full import and the committed pack.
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
 * Whether an `effects` entry is an advantage/disadvantage roll modifier, the
 * only thing the census decides: the retired `advantage` kind, or any entry
 * whose `mode` is advantage or disadvantage (`rollModifier`, and the retired
 * `attackRollModifier`, `abilityCheckModifier`, `savingThrowModifier`,
 * `rollPenaltyDice` and `checkBonus` that curated emitters still write).
 * Numeric bonuses (a `+1` to saving throws, an oil's attack bonus) are not
 * census material: they carry no such `mode`.
 */
function isModifierEffect(effect: unknown): boolean {
  if (typeof effect !== 'object' || effect === null) return false;
  const { kind, mode } = effect as Record<string, unknown>;
  return (
    kind === 'advantage' ||
    mode === 'advantage' ||
    mode === 'disadvantage' ||
    mode === 'chosen'
  );
}

/**
 * The modifier entries of one `effects` array, in array order. The census
 * defines their order, so the n-th modifier entry is the n-th row's effect:
 * identity is the ordinal, never a position the array happened to have.
 */
function modifierEntries(effects: unknown): readonly unknown[] {
  return Array.isArray(effects) ? effects.filter(isModifierEffect) : [];
}

/**
 * The rows that apply to one owning object. A complete import or audit applies
 * every row (a quote the prose lost is then a problem). A reduced fixture
 * carries partial prose under real record keys, so there a row whose quote the
 * fixture prose does not hold is skipped, as the condition census skips rows
 * for leaves a fixture never emits.
 */
function applicableRows(
  rows: readonly ModifierCensusRow[],
  prose: string,
  complete: boolean | undefined,
): readonly ModifierCensusRow[] {
  return complete === true
    ? rows
    : rows.filter((row) => prose.includes(row.sourceText));
}

/**
 * Compare one record's modifier entries with its census rows. For each owning
 * object the modifier entries of `mechanics.effects` must be exactly the rows'
 * typed effects in ordinal order; a row whose owning object is absent or whose
 * sourceText is not verbatim in the owning prose is a problem; with
 * `requireEveryModifierCovered`, so is any modifier entry no row accounts for.
 * The same function judges a committed pack (audit) and an importer build
 * (after the rows were applied).
 */
export function checkRecordAgainstModifierCensus(
  record: RulesRecord,
  index: ModifierCensusIndex,
  options: ModifierCensusCheckOptions = {},
): readonly ModifierCensusProblem[] {
  const problems: ModifierCensusProblem[] = [];
  const covered = new Set<string>();
  for (const path of index.pathsFor(record.key)) {
    const allRows = index.rowsAt(record.key, path);
    covered.add(path);
    const resolved = mechanicsOwnerAt(
      record.data,
      record.kind,
      path,
      record.key,
      carriedProse,
    );
    if (resolved === undefined) {
      if (options.requireCompleteCensus === true) {
        problems.push({
          code: 'owner-absent',
          path,
          ordinal: 0,
          detail: `modifier census rows at ${path} name an owning object the record does not have`,
        });
      }
      continue;
    }
    const entries = modifierEntries(resolved.mechanics?.effects);
    const rows = applicableRows(
      allRows,
      resolved.prose,
      options.requireCompleteCensus,
    );
    for (const [position, row] of rows.entries()) {
      const where = `${path} modifier ${row.ordinal}`;
      if (!resolved.prose.includes(row.sourceText)) {
        problems.push({
          code: 'quote-not-verbatim',
          path,
          ordinal: row.ordinal,
          detail: `${where} census sourceText is not a verbatim substring of the owning prose: ${JSON.stringify(row.sourceText)}`,
        });
      }
      const emitted = entries[position];
      if (
        emitted === undefined ||
        canonicalJson(emitted) !== canonicalJson(modifierEffectOf(row))
      ) {
        problems.push({
          code: 'effect-mismatch',
          path,
          ordinal: row.ordinal,
          detail: `${where} is not the census row's typed rollModifier effect (pack has ${emitted === undefined ? 'no entry' : canonicalJson(emitted)})`,
        });
      }
    }
    if (options.requireEveryModifierCovered === true) {
      for (let i = rows.length; i < entries.length; i++) {
        problems.push({
          code: 'effect-without-row',
          path,
          ordinal: i,
          detail: `${path} modifier ${i} is an emitted modifier entry but the modifier census has no row for it`,
        });
      }
    }
  }
  if (options.requireEveryModifierCovered === true) {
    for (const site of mechanicsSites(
      record.data,
      record.kind,
      (m) => Array.isArray(m.effects),
      record.key,
      carriedProse,
    )) {
      if (covered.has(site.path)) continue;
      modifierEntries(site.mechanics.effects).forEach((_, i) => {
        problems.push({
          code: 'effect-without-row',
          path: site.path,
          ordinal: i,
          detail: `${site.path} modifier ${i} is an emitted modifier entry but the modifier census has no row for it`,
        });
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
 * Importer stage: for each owning `mechanics` object the census has rows for,
 * replace every advantage/disadvantage entry in `effects` with the rows' typed
 * `rollModifier` effects, appended in ordinal order, then prove pack == census.
 * Run on the final record prose. Fails closed - throws - on a row
 * whose owning object is absent (complete import), a sourceText that is not
 * verbatim in the owning prose, a modifier entry no row accounts for (complete
 * import), or a row of a record the import never emits. Returns new records
 * for the rows' owners; inputs are not mutated.
 */
export function applyModifierCensus(
  records: readonly RulesRecord[],
  rows?: readonly ModifierCensusRow[],
  options: ModifierCensusCheckOptions = {},
): readonly RulesRecord[] {
  const index =
    rows === undefined || rows === MODIFIER_CENSUS
      ? modifierCensusIndex()
      : new ModifierCensusIndex(rows);
  const out: RulesRecord[] = [];
  const problems: string[] = [];
  for (const record of records) {
    const paths = index.pathsFor(record.key);
    let next = record;
    if (paths.length > 0) {
      const data = structuredClone(record.data);
      for (const path of paths) {
        const resolved = mechanicsOwnerAt(
          data,
          record.kind,
          path,
          record.key,
          carriedProse,
        );
        if (resolved === undefined) continue; // reported by the check below
        const rows = applicableRows(
          index.rowsAt(record.key, path),
          resolved.prose,
          options.requireCompleteCensus,
        );
        if (rows.length === 0) continue;
        const mechanics = resolved.mechanics ?? {};
        if (resolved.mechanics === undefined) {
          resolved.owner.mechanics = mechanics;
        }
        // The census is the sole authority for these entries: any the curated
        // emitters already wrote are dropped and the rows' effects, in ordinal
        // order, take their place after the owner's other effects.
        const effects = (
          Array.isArray(mechanics.effects)
            ? (mechanics.effects as unknown[])
            : []
        ).filter((effect) => !isModifierEffect(effect));
        for (const row of rows) effects.push(modifierEffectOf(row));
        mechanics.effects = effects;
      }
      next = { ...record, data };
    }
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

// Every function and class this module exports is deep-frozen, so no genuine
// build or audit can be redirected by replacing a method through an export or
// `Object.getPrototypeOf(instance)`. New exports must be added here; the
// export-walk test in conditionCensusImmutability.test.ts fails otherwise.
deepFreeze(assertModifierQuotesVerbatim);
deepFreeze(modifierEffectOf);
deepFreeze(validateModifierCensus);
deepFreeze(ModifierCensusIndex);
deepFreeze(modifierCensusIndex);
deepFreeze(checkRecordAgainstModifierCensus);
deepFreeze(modifierCensusRecordsMissingFrom);
deepFreeze(applyModifierCensus);

/**
 * Mechanics for the reviewed condition-relation census
 * (`conditionRelationCensus.ts`): schema validation of the table, the shared
 * walk that pairs each `mechanics.conditions` array with the prose it was
 * derived from, and the fail-closed resolution the SRD importer and the
 * `condition-relation-safety` audit both use (eshyra-rv4f).
 *
 * Nothing here decides what a sentence means. The census holds that decision;
 * this module only proves, mechanically, that the pack and the census agree
 * and that every row still quotes the printed source.
 */

import {
  CONDITION_RELATION_CENSUS,
  type ConditionRelationCensusRow,
} from './conditionRelationCensus.js';
import {
  CONDITION_RELATION_VALUES,
  MECHANICS_CONDITION_NAMES,
} from './conditionRelations.js';
import type { RulesRecord } from './types.js';

const CONDITION_NAMES: ReadonlySet<string> = new Set(MECHANICS_CONDITION_NAMES);
const RELATIONS: ReadonlySet<string> = new Set(CONDITION_RELATION_VALUES);
const MECHANICS_POINTER_RE = /^(?:\/[^/~]+)*\/mechanics$/;

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function censusRowId(
  recordKey: string,
  path: string,
  condition: string,
): string {
  return `${recordKey} ${path}.conditions ${condition}`;
}

/**
 * Schema-validate a census: closed vocabulary, well-formed pointers, a
 * non-empty quote that actually names its condition, no duplicate leaf, and
 * canonical (recordKey, path, condition) order so a reviewer's diff is stable.
 * Throws on the first violation.
 */
export function validateConditionRelationCensus(
  rows: readonly ConditionRelationCensusRow[],
): void {
  const seen = new Set<string>();
  let previous: ConditionRelationCensusRow | undefined;
  for (const row of rows) {
    const id = censusRowId(row.recordKey, row.path, row.condition);
    if (row.recordKey.length === 0) {
      throw new Error(`condition census row has an empty recordKey (${id})`);
    }
    if (!MECHANICS_POINTER_RE.test(row.path)) {
      throw new Error(
        `condition census row path must be a pointer ending in /mechanics (${id})`,
      );
    }
    if (!CONDITION_NAMES.has(row.condition)) {
      throw new Error(
        `condition census row names an unknown condition (${id})`,
      );
    }
    if (!RELATIONS.has(row.relation)) {
      throw new Error(
        `condition census row has relation ${JSON.stringify(row.relation)} outside the closed vocabulary (${id})`,
      );
    }
    if (row.sourceText.trim() !== row.sourceText || row.sourceText === '') {
      throw new Error(
        `condition census row sourceText must be non-empty and trimmed (${id})`,
      );
    }
    if (!new RegExp(`\\b${row.condition}\\b`, 'i').test(row.sourceText)) {
      throw new Error(
        `condition census row sourceText does not name its condition (${id})`,
      );
    }
    if (seen.has(id)) {
      throw new Error(`condition census has a duplicate row (${id})`);
    }
    seen.add(id);
    if (
      previous !== undefined &&
      (compareStrings(previous.recordKey, row.recordKey) ||
        compareStrings(previous.path, row.path) ||
        compareStrings(previous.condition, row.condition)) > 0
    ) {
      throw new Error(`condition census is not sorted at (${id})`);
    }
    previous = row;
  }
}

/** One `mechanics` object that carries a `conditions` array, with its prose. */
export interface ConditionSite {
  /** JSON pointer of the `mechanics` object, relative to `record.data`. */
  readonly path: string;
  readonly mechanics: Record<string, unknown>;
  /**
   * The prose the owning producer derived `mechanics.conditions` from (see
   * `ownerProse`), and nothing else.
   */
  readonly prose: string;
}

function pointerSegment(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

/**
 * The prose a producer in `mechanicsProjections.ts` reads to build the
 * `conditions` of the `mechanics` object it owns, bound by the owner's field
 * and never by whichever prose-looking sibling happens to exist:
 * - a spell's own `mechanics` (`deriveSpellMechanics`): `description` plus
 *   `higherLevels`;
 * - any other record's own `mechanics` (action / feature / feat / hazard):
 *   `description`;
 * - a nested entry's `mechanics` (`deriveCreatureEntryMechanics`, ancestry and
 *   background traits): that entry's `text`.
 */
function ownerProse(
  owner: Record<string, unknown>,
  nested: boolean,
  recordKind: string,
): string {
  const str = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;
  if (nested) return str(owner.text) ?? '';
  const description = str(owner.description) ?? '';
  if (recordKind !== 'spell') return description;
  const higherLevels = str(owner.higherLevels);
  return higherLevels === undefined
    ? description
    : `${description} ${higherLevels}`;
}

/**
 * Every `mechanics` object under `data` that has a `conditions` array, paired
 * with the producer-owned prose it was derived from (`ownerProse`). Shared by
 * the importer and the audit so both pair prose identically.
 */
export function conditionSites(
  data: unknown,
  recordKind: string,
): readonly ConditionSite[] {
  const sites: ConditionSite[] = [];
  const visit = (node: unknown, pointer: string): void => {
    if (typeof node !== 'object' || node === null) return;
    if (Array.isArray(node)) {
      for (const [index, item] of node.entries()) {
        visit(item, `${pointer}/${index}`);
      }
      return;
    }
    const obj = node as Record<string, unknown>;
    const mechanics = obj.mechanics;
    if (
      typeof mechanics === 'object' &&
      mechanics !== null &&
      !Array.isArray(mechanics) &&
      Array.isArray((mechanics as Record<string, unknown>).conditions)
    ) {
      sites.push({
        path: `${pointer}/mechanics`,
        mechanics: mechanics as Record<string, unknown>,
        prose: ownerProse(obj, pointer !== '', recordKind),
      });
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key !== 'mechanics')
        visit(value, `${pointer}/${pointerSegment(key)}`);
    }
  };
  visit(data, '');
  return sites;
}

/** Census rows grouped by record key, then looked up by (path, condition). */
export class ConditionCensusIndex {
  private readonly byRecord = new Map<
    string,
    Map<string, ConditionRelationCensusRow>
  >();

  constructor(rows: readonly ConditionRelationCensusRow[]) {
    validateConditionRelationCensus(rows);
    for (const row of rows) {
      let bucket = this.byRecord.get(row.recordKey);
      if (bucket === undefined) {
        bucket = new Map();
        this.byRecord.set(row.recordKey, bucket);
      }
      bucket.set(`${row.path}\u0000${row.condition}`, row);
    }
  }

  row(
    recordKey: string,
    path: string,
    condition: string,
  ): ConditionRelationCensusRow | undefined {
    return this.byRecord.get(recordKey)?.get(`${path}\u0000${condition}`);
  }

  rowsFor(recordKey: string): readonly ConditionRelationCensusRow[] {
    return [...(this.byRecord.get(recordKey)?.values() ?? [])];
  }

  recordKeys(): readonly string[] {
    return [...this.byRecord.keys()];
  }
}

let defaultIndex: ConditionCensusIndex | undefined;

/** The index over the committed census (validated once, on first use). */
export function conditionCensusIndex(): ConditionCensusIndex {
  defaultIndex ??= new ConditionCensusIndex(CONDITION_RELATION_CENSUS);
  return defaultIndex;
}

export type ConditionCensusProblemCode =
  | 'no-census-row'
  | 'relation-mismatch'
  | 'quote-not-verbatim'
  | 'row-without-leaf'
  | 'duplicate-leaf';

export interface ConditionCensusProblem {
  readonly code: ConditionCensusProblemCode;
  readonly path: string;
  readonly condition: string;
  readonly detail: string;
}

/**
 * Compare one record's `mechanics.conditions` leaves with its census rows.
 * `relation` is read from each leaf as stored, so the same function judges a
 * committed pack (audit) and an importer build (after the relation is set).
 * A leaf whose census row is missing, whose relation differs, whose row quote
 * is not verbatim in the paired prose, or a row of this record with no leaf,
 * is a problem. Never defaults a relation.
 */
export function checkRecordAgainstCensus(
  record: RulesRecord,
  index: ConditionCensusIndex,
  options: { readonly requireEveryRowEmitted?: boolean } = {},
): readonly ConditionCensusProblem[] {
  const problems: ConditionCensusProblem[] = [];
  const emitted = new Set<string>();
  for (const site of conditionSites(record.data, record.kind)) {
    for (const entry of site.mechanics.conditions as unknown[]) {
      if (typeof entry !== 'object' || entry === null) continue;
      const { condition, relation } = entry as Record<string, unknown>;
      if (typeof condition !== 'string') continue;
      const leafId = `${site.path}\u0000${condition}`;
      if (emitted.has(leafId)) {
        problems.push({
          code: 'duplicate-leaf',
          path: site.path,
          condition,
          detail: `${site.path}.conditions emits ${condition} more than once; the census holds exactly one row per leaf`,
        });
        continue;
      }
      emitted.add(leafId);
      const row = index.row(record.key, site.path, condition);
      if (row === undefined) {
        problems.push({
          code: 'no-census-row',
          path: site.path,
          condition,
          detail: `${site.path}.conditions names ${condition} but the condition-relation census has no row for it`,
        });
        continue;
      }
      if (relation !== row.relation) {
        problems.push({
          code: 'relation-mismatch',
          path: site.path,
          condition,
          detail: `${site.path}.conditions has ${condition} relation ${JSON.stringify(relation)} but the census row says "${row.relation}"`,
        });
      }
      if (!site.prose.includes(row.sourceText)) {
        problems.push({
          code: 'quote-not-verbatim',
          path: site.path,
          condition,
          detail: `${site.path}.conditions ${condition} census sourceText is not a verbatim substring of the owning prose: ${JSON.stringify(row.sourceText)}`,
        });
      }
    }
  }
  for (const row of options.requireEveryRowEmitted === false
    ? []
    : index.rowsFor(record.key)) {
    if (!emitted.has(`${row.path}\u0000${row.condition}`)) {
      problems.push({
        code: 'row-without-leaf',
        path: row.path,
        condition: row.condition,
        detail: `census row ${row.path}.conditions ${row.condition} has no emitted leaf`,
      });
    }
  }
  return problems;
}

/**
 * Record keys the census has rows for that are absent from `records`: the
 * reverse half of the bijection between census rows and emitted leaves, which
 * `checkRecordAgainstCensus` cannot see because it only visits present records.
 */
export function censusRecordsMissingFrom(
  records: readonly Pick<RulesRecord, 'key'>[],
  index: ConditionCensusIndex,
): readonly string[] {
  const present = new Set(records.map((record) => record.key));
  return index.recordKeys().filter((key) => !present.has(key));
}

export interface ApplyConditionCensusOptions {
  /**
   * True for the complete real import: every census row must belong to an
   * emitted record and have its leaf emitted. Reduced fixture imports carry
   * partial prose under real record keys, so there only leaves (each needs a
   * row and a verbatim quote) are enforced, not row coverage.
   */
  readonly requireCompleteCensus?: boolean;
}

/**
 * Importer stage: set `relation` on every `mechanics.conditions` leaf from the
 * census, then prove pack == census. The leaves arrive carrying only the
 * lexically named condition (`parseConditions`). Fails closed — throws — on a
 * named condition with no census row, a census row whose leaf is no longer
 * emitted, or a row whose `sourceText` is not verbatim in the owning prose.
 * There is no default relation. Returns new records; inputs are not mutated.
 */
export function applyConditionRelationCensus(
  records: readonly RulesRecord[],
  rows: readonly ConditionRelationCensusRow[] = CONDITION_RELATION_CENSUS,
  options: ApplyConditionCensusOptions = {},
): readonly RulesRecord[] {
  const index =
    rows === CONDITION_RELATION_CENSUS
      ? conditionCensusIndex()
      : new ConditionCensusIndex(rows);
  const out: RulesRecord[] = [];
  const problems: string[] = [];
  for (const record of records) {
    const sites = conditionSites(record.data, record.kind);
    if (sites.length === 0 && index.rowsFor(record.key).length === 0) {
      out.push(record);
      continue;
    }
    const data = structuredClone(record.data);
    for (const site of conditionSites(data, record.kind)) {
      for (const entry of site.mechanics.conditions as unknown[]) {
        if (typeof entry !== 'object' || entry === null) continue;
        const leaf = entry as Record<string, unknown>;
        if (typeof leaf.condition !== 'string') continue;
        const row = index.row(record.key, site.path, leaf.condition);
        if (row !== undefined) leaf.relation = row.relation;
      }
    }
    const next: RulesRecord = { ...record, data };
    for (const problem of checkRecordAgainstCensus(next, index, {
      requireEveryRowEmitted: options.requireCompleteCensus === true,
    })) {
      problems.push(`${record.key}: ${problem.detail}`);
    }
    out.push(next);
  }
  if (options.requireCompleteCensus === true) {
    for (const key of censusRecordsMissingFrom(records, index)) {
      problems.push(`${key}: census rows exist but the record was not emitted`);
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `condition-relation census disagrees with the importer output (${problems.length}):\n${problems.join('\n')}`,
    );
  }
  return out;
}

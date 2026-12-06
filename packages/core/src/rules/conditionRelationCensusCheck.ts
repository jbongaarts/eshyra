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

import { deepFreeze } from './censusCore.js';
import {
  CENSUS_ADJUDICATOR,
  CENSUS_MODEL_IDS,
  CONDITION_RELATION_CENSUS,
  type ConditionRelationCensusRow,
} from './conditionRelationCensus.js';
import {
  lexicalConditionNames,
  relationVocabulary,
} from './conditionRelations.js';
import type { RulesRecord } from './types.js';

// Built once at module load from module-private frozen lists, so no exported
// alias can change what the importer or audit accepts (eshyra-rv4f.9, S7).
const CONDITION_NAMES: ReadonlySet<string> = lexicalConditionNames();
const RELATIONS: ReadonlySet<string> = relationVocabulary();
const MODEL_IDS: ReadonlySet<string> = new Set(CENSUS_MODEL_IDS);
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
    if (!MODEL_IDS.has(row.decidedBy)) {
      throw new Error(
        `condition census row decidedBy ${JSON.stringify(row.decidedBy)} is not a known model id (${id})`,
      );
    }
    if (row.ambiguity !== 'low' && row.ambiguity !== 'high') {
      throw new Error(
        `condition census row ambiguity must be "low" or "high" (${id})`,
      );
    }
    if (row.ambiguity === 'high') {
      if (
        typeof row.ambiguityBasis !== 'string' ||
        row.ambiguityBasis.trim() !== row.ambiguityBasis ||
        row.ambiguityBasis === ''
      ) {
        throw new Error(
          `condition census row with ambiguity "high" needs a non-empty, trimmed ambiguityBasis (${id})`,
        );
      }
      if (row.decidedBy !== CENSUS_ADJUDICATOR) {
        throw new Error(
          `condition census row with ambiguity "high" must be adjudicated by ${CENSUS_ADJUDICATOR} (${id})`,
        );
      }
    } else if (row.ambiguityBasis !== undefined) {
      throw new Error(
        `condition census row with ambiguity "low" must not carry an ambiguityBasis (${id})`,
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
  /**
   * True when a producer witness was supplied but holds no prose for this
   * site: nothing vouches for what the producer read, so the leaf fails closed.
   */
  readonly unwitnessed?: true;
}

/**
 * The exact prose each producer read when it derived a `mechanics.conditions`
 * array, recorded at the moment of derivation and handed to the census
 * application. The importer validates quotes against this side map, never
 * against a reconstruction from final data, so later rewriting of the record
 * (option re-identification, table-span splices, dropped optional fields)
 * cannot widen or narrow the admitted span (eshyra-rv4f.7, S4). The committed
 * pack audit has no producer to ask: it validates against prose reconstructed
 * from the FINAL record (`ownerProse`), which is sound for the shipped pack
 * (verified over all 398 sites) but is NOT producer-time evidence.
 */
function witnessId(recordKey: string, path: string): string {
  return `${recordKey}\u0000${path}`;
}

export class ConditionProseWitness {
  readonly #prose = new Map<string, string>();

  constructor() {
    Object.freeze(this);
  }

  /** Record the prose a producer read; a later producer pass supersedes. */
  record(recordKey: string, path: string, prose: string): void {
    this.#prose.set(witnessId(recordKey, path), prose);
  }

  /** Record only when no producer already did (generic pre-transform snapshot). */
  recordIfAbsent(recordKey: string, path: string, prose: string): void {
    const id = witnessId(recordKey, path);
    if (!this.#prose.has(id)) this.#prose.set(id, prose);
  }

  get(recordKey: string, path: string): string | undefined {
    return this.#prose.get(witnessId(recordKey, path));
  }
}

/**
 * Snapshot, for every condition site of `records` a producer did not already
 * witness explicitly, the prose it carries right now. Called on the producers'
 * raw output, before any later transformation (embedded-table stripping,
 * linking, projections) rewrites record prose.
 */
export function witnessConditionProse(
  records: readonly RulesRecord[],
  witness: ConditionProseWitness,
): void {
  for (const record of records) {
    for (const site of conditionSites(record.data, record.kind, record.key)) {
      witness.recordIfAbsent(record.key, site.path, site.prose);
    }
  }
}

function pointerSegment(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

/**
 * The full printed body of a feature: `description` plus every subsection's
 * name and text, joined by single spaces (eshyra-o9bd.19.2.2.4 design decision
 * D4). The feature producer derives `mechanics` from this span, never from
 * `description` alone, so the census checker reads the identical text. Lives
 * here, beside the checker, so producer and checker share one definition and
 * cannot drift; `parseFeatures.ts` re-exports it.
 */
export function reconstructFeatureText(
  description: string,
  sections?: ReadonlyArray<{ readonly name: string; readonly text: string }>,
): string {
  if (sections === undefined || sections.length === 0) return description;
  return [description, ...sections.flatMap((s) => [s.name, s.text])]
    .join(' ')
    .trim();
}

/**
 * The option texts of a feature's `choices` that are printed inside
 * `description` (the same filter `scopeOptionFeatureMechanics` uses).
 */
export function featureOptionTexts(
  description: string,
  choices: unknown,
): readonly string[] {
  if (!Array.isArray(choices)) return [];
  const texts: string[] = [];
  for (const choice of choices) {
    if (typeof choice !== 'object' || choice === null) continue;
    const options = (choice as Record<string, unknown>).options;
    if (!Array.isArray(options)) continue;
    for (const option of options) {
      if (typeof option !== 'object' || option === null) continue;
      const text = (option as Record<string, unknown>).text;
      if (typeof text === 'string' && description.includes(text)) {
        texts.push(text);
      }
    }
  }
  return texts;
}

/**
 * A feature's own non-option prose: `description` with each option's verbatim
 * text removed. This is what `scopeOptionFeatureMechanics` re-derives the
 * parent's saves/conditions/effects/spellGrants from, shared with the checker.
 */
export function stripFeatureOptionText(
  description: string,
  optionTexts: readonly string[],
): string {
  let body = description;
  for (const text of optionTexts) body = body.replace(text, ' ');
  return body;
}

/** The Sphere of Annihilation trap and the marker that ends its record text. */
export const SPHERE_HAZARD_KEY = 'hazard:sphere-of-annihilation';
export const SPHERE_VERSION_MARKER = 'Some versions of the trap include';

/**
 * The Sphere trap's record-level text: the description before the optional
 * version span. The hazard producer derives the root `mechanics` from exactly
 * this slice. Undefined when the marker is absent.
 */
export function sphereRecordText(description: string): string | undefined {
  const at = description.indexOf(SPHERE_VERSION_MARKER);
  return at < 0 ? undefined : description.slice(0, at).trim();
}

/**
 * The prose the producer of a record's own root `mechanics` read to build its
 * `conditions`, derived from the same shared functions the producers call:
 * - spell (`deriveSpellMechanics`): `description` plus `higherLevels`;
 * - feature (`buildFeatureData`): `reconstructFeatureText(description,
 *   sections)`, or, once `scopeOptionFeatureMechanics` re-derived the parent,
 *   `description` with the option texts stripped;
 * - the Sphere trap (hazard producer): the pre-version description slice;
 * - any other record (action / feat / hazard / ...): `description`.
 */
function rootProse(
  owner: Record<string, unknown>,
  recordKind: string,
  recordKey: string,
): string {
  const str = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;
  const description = str(owner.description) ?? '';
  if (recordKind === 'spell') {
    const higherLevels = str(owner.higherLevels);
    return higherLevels === undefined
      ? description
      : `${description} ${higherLevels}`;
  }
  if (recordKind === 'feature') {
    const optionTexts = featureOptionTexts(description, owner.choices);
    if (optionTexts.length > 0 && owner.sections === undefined) {
      return stripFeatureOptionText(description, optionTexts);
    }
    const sections = Array.isArray(owner.sections)
      ? (owner.sections as ReadonlyArray<{ name: string; text: string }>)
      : undefined;
    return reconstructFeatureText(description, sections);
  }
  if (
    recordKind === 'hazard' &&
    recordKey === SPHERE_HAZARD_KEY &&
    Array.isArray(owner.versions)
  ) {
    return sphereRecordText(description) ?? description;
  }
  return description;
}

/**
 * A nested entry's `mechanics` (`deriveCreatureEntryMechanics`, ancestry and
 * background traits, hazard variants): that entry's `text`.
 */
function ownerProse(
  owner: Record<string, unknown>,
  nested: boolean,
  recordKind: string,
  recordKey: string,
): string {
  if (nested) return typeof owner.text === 'string' ? owner.text : '';
  return rootProse(owner, recordKind, recordKey);
}

/**
 * Every `mechanics` object under `data` that has a `conditions` array, paired
 * with the producer-owned prose it was derived from (`ownerProse`). Shared by
 * the importer and the audit. The importer passes a `witness` and pairs each
 * site with the prose its producer recorded; the audit passes none and pairs
 * with prose reconstructed from the final record (`ownerProse`).
 */
export function conditionSites(
  data: unknown,
  recordKind: string,
  recordKey = '',
  witness?: ConditionProseWitness,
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
      const path = `${pointer}/mechanics`;
      const mechanicsObject = mechanics as Record<string, unknown>;
      if (witness === undefined) {
        sites.push({
          path,
          mechanics: mechanicsObject,
          prose: ownerProse(obj, pointer !== '', recordKind, recordKey),
        });
      } else {
        const witnessed = witness.get(recordKey, path);
        sites.push(
          witnessed === undefined
            ? { path, mechanics: mechanicsObject, prose: '', unwitnessed: true }
            : { path, mechanics: mechanicsObject, prose: witnessed },
        );
      }
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key !== 'mechanics')
        visit(value, `${pointer}/${pointerSegment(key)}`);
    }
  };
  visit(data, '');
  return sites;
}

/**
 * Census rows grouped by record key, then looked up by (path, condition). The
 * index keeps deep-frozen private copies of its rows and returns only frozen
 * data, so no caller can alias or mutate the authority a build and the audit
 * both consult (eshyra-rv4f.7, S7).
 */
export class ConditionCensusIndex {
  readonly #byRecord = new Map<
    string,
    Map<string, ConditionRelationCensusRow>
  >();

  constructor(rows: readonly ConditionRelationCensusRow[]) {
    validateConditionRelationCensus(rows);
    for (const source of rows) {
      const row = deepFreeze(structuredClone(source));
      let bucket = this.#byRecord.get(row.recordKey);
      if (bucket === undefined) {
        bucket = new Map();
        this.#byRecord.set(row.recordKey, bucket);
      }
      bucket.set(`${row.path}\u0000${row.condition}`, row);
    }
    Object.freeze(this);
  }

  row(
    recordKey: string,
    path: string,
    condition: string,
  ): ConditionRelationCensusRow | undefined {
    return this.#byRecord.get(recordKey)?.get(`${path}\u0000${condition}`);
  }

  rowsFor(recordKey: string): readonly ConditionRelationCensusRow[] {
    return Object.freeze([...(this.#byRecord.get(recordKey)?.values() ?? [])]);
  }

  recordKeys(): readonly string[] {
    return Object.freeze([...this.#byRecord.keys()]);
  }
}

// Private deep-frozen rows, captured at module load: the genuine import and
// audit resolve against this index, never a later read of an exported alias.
const DEFAULT_INDEX = new ConditionCensusIndex(CONDITION_RELATION_CENSUS);

/** The index over the committed census (validated once, at module load). */
export function conditionCensusIndex(): ConditionCensusIndex {
  return DEFAULT_INDEX;
}

export type ConditionCensusProblemCode =
  | 'no-census-row'
  | 'relation-mismatch'
  | 'quote-not-verbatim'
  | 'row-without-leaf'
  | 'duplicate-leaf'
  | 'prose-not-witnessed';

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
  options: {
    readonly requireEveryRowEmitted?: boolean;
    readonly proseWitness?: ConditionProseWitness;
  } = {},
): readonly ConditionCensusProblem[] {
  const problems: ConditionCensusProblem[] = [];
  const emitted = new Set<string>();
  for (const site of conditionSites(
    record.data,
    record.kind,
    record.key,
    options.proseWitness,
  )) {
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
      if (site.unwitnessed === true) {
        problems.push({
          code: 'prose-not-witnessed',
          path: site.path,
          condition,
          detail: `${site.path}.conditions ${condition} has no producer-recorded prose to validate the census quote against`,
        });
      } else if (!site.prose.includes(row.sourceText)) {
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
  /**
   * The prose each producer actually read (see `ConditionProseWitness`). When
   * given, quotes are validated against it and a site with no witnessed prose
   * fails closed; when absent the prose is reconstructed from the record.
   */
  readonly proseWitness?: ConditionProseWitness;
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
    const sites = conditionSites(record.data, record.kind, record.key);
    if (sites.length === 0 && index.rowsFor(record.key).length === 0) {
      out.push(record);
      continue;
    }
    const data = structuredClone(record.data);
    for (const site of conditionSites(data, record.kind, record.key)) {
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
      ...(options.proseWitness === undefined
        ? {}
        : { proseWitness: options.proseWitness }),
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

// Every class, prototype, static and function this module exports is
// deep-frozen, so no genuine build or audit can be redirected by replacing a
// method through an exported alias or `Object.getPrototypeOf(instance)`: the
// witness's get/record/recordIfAbsent, the index methods, and every helper
// (eshyra-rv4f.9 S7, eshyra-rv4f.11 S7). New exports must be added here; the
// export-walk test in conditionCensusImmutability.test.ts fails otherwise.
deepFreeze(ConditionProseWitness);
deepFreeze(ConditionCensusIndex);
deepFreeze(validateConditionRelationCensus);
deepFreeze(witnessConditionProse);
deepFreeze(reconstructFeatureText);
deepFreeze(featureOptionTexts);
deepFreeze(stripFeatureOptionText);
deepFreeze(sphereRecordText);
deepFreeze(conditionSites);
deepFreeze(conditionCensusIndex);
deepFreeze(checkRecordAgainstCensus);
deepFreeze(censusRecordsMissingFrom);
deepFreeze(applyConditionRelationCensus);

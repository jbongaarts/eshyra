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
  mechanicsSites,
  valueAtPointer,
} from './censusCore.js';
import { validateRollModifierValue } from './kindSchemas.js';
import {
  compareModifierCensusRows,
  MODIFIER_CENSUS,
  MODIFIER_CENSUS_MANIFEST,
  type ModifierCensusManifestEntry,
  type ModifierCensusRow,
  modifierCensusRowId,
  PENDING_STAGE2_NESTED_MODIFIERS,
  PENDING_STAGE2_UNRESOLVED_BINDINGS,
  type PendingNestedModifier,
  type PendingUnresolvedBinding,
} from './modifierCensus/index.js';
import {
  type RollModifierValue,
  rollModifierQuotes,
} from './rollModifierShape.js';
import type { RulesRecord } from './types.js';

/**
 * A modifier site pointer: contains a `/mechanics` segment; the site is that
 * `mechanics` object or an object nested beneath it.
 */
const SITE_POINTER_RE =
  /^(?:\/(?:[^/~]|~[01])+)*\/mechanics(?:\/(?:[^/~]|~[01])+)*$/;
const PROSE_POINTER_RE = /^(?:\/(?:[^/~]|~[01])+)+$/;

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
    if (!SITE_POINTER_RE.test(row.path)) {
      throw new Error(
        `modifier census row path must be a pointer ending in /mechanics or naming a site beneath a /mechanics segment (${id})`,
      );
    }
    if (row.proseAt !== undefined && !PROSE_POINTER_RE.test(row.proseAt)) {
      throw new Error(
        `modifier census row proseAt must be a non-empty JSON pointer (${id})`,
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
// The committed rows are also proven against the committed key manifest at
// load, so a deleted row cannot ship unnoticed (R3).
assertModifierCensusMatchesManifest(MODIFIER_CENSUS, MODIFIER_CENSUS_MANIFEST);

/** The index over the committed census. */
export function modifierCensusIndex(): ModifierCensusIndex {
  return DEFAULT_INDEX;
}

export type ModifierCensusProblemCode =
  | 'owner-absent'
  | 'quote-not-verbatim'
  | 'effect-mismatch'
  | 'effect-without-row'
  | 'binding-unresolved'
  | 'pending-entry-stale'
  | 'manifest-mismatch';

export interface ModifierCensusProblem {
  readonly code: ModifierCensusProblemCode;
  readonly path: string;
  readonly ordinal: number;
  readonly detail: string;
}

export interface ModifierCensusCheckOptions {
  /**
   * True for the complete real import and the committed pack: a row whose
   * owning object is absent is a problem, and every row's bindings must
   * resolve against the owning record's typed choices and states. Reduced
   * fixture imports carry partial records under real keys, so there such rows
   * are skipped.
   */
  readonly requireCompleteCensus?: boolean;
  /**
   * Demand a census row for every emitted advantage/disadvantage
   * representation anywhere in a record's `mechanics` trees, including
   * entries under owners the census has no rows for. On for every full import
   * and the committed pack.
   */
  readonly requireEveryModifierCovered?: boolean;
  /**
   * Resolves another record by key, for `binding.choiceRef`. Absent, a
   * `choiceRef` cannot resolve (a problem under `requireCompleteCensus`).
   */
  readonly recordLookup?: (key: string) => RulesRecord | undefined;
  /** Legacy nested representations tolerated until stage 2. Default: the committed list. */
  readonly pendingNested?: readonly PendingNestedModifier[];
  /** Bindings tolerated unresolved until stage 2. Default: the committed list. */
  readonly pendingBindings?: readonly PendingUnresolvedBinding[];
  /**
   * Committed key manifest to prove the rows (and the emitters' input counts)
   * against. Defaults to the committed manifest when the committed census is
   * applied; absent for a custom census.
   */
  readonly manifest?: readonly ModifierCensusManifestEntry[];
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

type Obj = Record<string, unknown>;

function isPlainObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Whether an object is an advantage/disadvantage representation, the only
 * thing the census decides: the retired `advantage` kind, or any entry whose
 * `mode` is advantage, disadvantage, chosen or suppress (`rollModifier`, and
 * the retired `attackRollModifier`, `abilityCheckModifier`,
 * `savingThrowModifier`, `rollPenaltyDice` and `checkBonus` that curated
 * emitters still write, and nested legacy payloads). Numeric bonuses (a `+1`
 * to saving throws, an oil's attack bonus) carry no such `mode`.
 */
function isModifierEffect(effect: unknown): boolean {
  if (!isPlainObject(effect)) return false;
  const { kind, mode } = effect;
  return (
    kind === 'advantage' ||
    mode === 'advantage' ||
    mode === 'disadvantage' ||
    mode === 'chosen' ||
    mode === 'suppress'
  );
}

/**
 * Named legacy payload keys that carry a modifier as a string
 * (`glassOrCrystalSaveMode: "disadvantage"`, a `failedSaveEffect` sentence).
 * A key holding an object is found by its own `mode`.
 */
const LEGACY_MODIFIER_KEYS: readonly string[] = [
  'benefit',
  'tradeoff',
  'glassOrCrystalSaveMode',
  'failedSaveEffect',
];
const MODIFIER_WORD_RE = /\b(?:dis)?advantage\b/i;

/**
 * The modifier entries of one `effects` array, in array order. The census
 * defines their order, so the n-th modifier entry is the n-th row's effect:
 * identity is the ordinal, never a position the array happened to have.
 */
function modifierEntries(effects: unknown): readonly unknown[] {
  return Array.isArray(effects) ? effects.filter(isModifierEffect) : [];
}

/**
 * Pointers (relative to the record data) of every advantage/disadvantage
 * representation in one `mechanics` tree, found recursively. Modifier entries
 * directly inside an `effects` array that a census site owns (`ownedEffects`)
 * are the census's own and are skipped (the row comparison judges them);
 * everything else, however deeply nested, is reported.
 */
function modifierRepresentationPointers(
  mechanics: Obj,
  mechanicsPointer: string,
  ownedEffects: ReadonlySet<string>,
): readonly string[] {
  const found: string[] = [];
  const visit = (node: unknown, pointer: string): void => {
    if (Array.isArray(node)) {
      const owned = ownedEffects.has(pointer);
      node.forEach((item, i) => {
        if (owned && isModifierEffect(item)) return;
        visit(item, `${pointer}/${i}`);
      });
      return;
    }
    if (!isPlainObject(node)) return;
    if (isModifierEffect(node)) {
      found.push(pointer);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      const next = `${pointer}/${pointerKey(key)}`;
      if (
        LEGACY_MODIFIER_KEYS.includes(key) &&
        typeof value === 'string' &&
        MODIFIER_WORD_RE.test(value)
      ) {
        found.push(next);
      } else {
        visit(value, next);
      }
    }
  };
  visit(mechanics, mechanicsPointer);
  return found;
}

function pointerKey(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** A resolved modifier site: where a row's effects live and which prose it quotes. */
interface ModifierSite {
  /** The object that owns the `mechanics` segment of the row's path. */
  readonly proseOwner: Obj;
  readonly ownerPointer: string;
  readonly mechanicsPointer: string;
  /** The `mechanics` object, when the pack already has one. */
  readonly mechanics: Obj | undefined;
  /** The object whose `effects` array holds the modifier entries, when present. */
  readonly site: Obj | undefined;
  /** The owner's carried prose (a row without `proseAt` quotes this). */
  readonly defaultProse: string;
}

/**
 * Resolve a row's site pointer against `data`. The owner of the first
 * `mechanics` segment must exist. A site that is the `mechanics` object itself
 * may be absent (the importer creates it); a site beneath it must exist.
 */
function resolveSite(
  data: unknown,
  recordKind: string,
  path: string,
): ModifierSite | undefined {
  const segments = path.slice(1).split('/');
  const at = segments.indexOf('mechanics');
  if (at < 0) return undefined;
  const ownerPointer = at === 0 ? '' : `/${segments.slice(0, at).join('/')}`;
  const mechanicsPointer = `${ownerPointer}/mechanics`;
  const proseOwner = valueAtPointer(data, ownerPointer);
  if (!isPlainObject(proseOwner)) return undefined;
  const mechanics = isPlainObject(proseOwner.mechanics)
    ? proseOwner.mechanics
    : undefined;
  let site: Obj | undefined;
  if (path === mechanicsPointer) {
    site = mechanics;
  } else {
    const found = valueAtPointer(data, path);
    if (!isPlainObject(found)) return undefined;
    site = found;
  }
  return {
    proseOwner,
    ownerPointer,
    mechanicsPointer,
    mechanics,
    site,
    defaultProse: carriedProse(proseOwner, ownerPointer !== '', recordKind),
  };
}

/** The printed prose one row quotes: its `proseAt` field, else the owner's. */
function rowProse(row: ModifierCensusRow, data: unknown, site: ModifierSite) {
  if (row.proseAt === undefined) return site.defaultProse;
  const value = valueAtPointer(data, row.proseAt);
  return typeof value === 'string' ? value : '';
}

/**
 * The rows that apply to one owning site. A complete import or audit applies
 * every row (a quote the prose lost is then a problem). A reduced fixture
 * carries partial prose under real record keys, so there a row whose quote the
 * fixture prose does not hold is skipped, as the condition census skips rows
 * for leaves a fixture never emits.
 */
function applicableRows(
  rows: readonly ModifierCensusRow[],
  data: unknown,
  site: ModifierSite,
  complete: boolean | undefined,
): readonly ModifierCensusRow[] {
  return complete === true
    ? rows
    : rows.filter((row) => rowProse(row, data, site).includes(row.sourceText));
}

/** Option ids of every typed `choices[].options[]` in `holder.choices`. */
function typedOptionIds(holder: unknown): ReadonlySet<string> {
  const ids = new Set<string>();
  const choices = isPlainObject(holder) ? holder.choices : undefined;
  if (!Array.isArray(choices)) return ids;
  for (const choice of choices) {
    const options = isPlainObject(choice) ? choice.options : undefined;
    if (!Array.isArray(options)) continue;
    for (const option of options) {
      if (isPlainObject(option) && typeof option.id === 'string') {
        ids.add(option.id);
      }
    }
  }
  return ids;
}

function typedStateIds(mechanics: Obj | undefined): ReadonlySet<string> {
  const ids = new Set<string>();
  const add = (states: unknown): void => {
    if (!Array.isArray(states)) return;
    for (const state of states) {
      if (isPlainObject(state) && typeof state.id === 'string') {
        ids.add(state.id);
      }
    }
  };
  // The two typed state surfaces of an item's mechanics: a state machine and
  // a curse's attached state definitions.
  const machine = mechanics?.stateMachine;
  if (isPlainObject(machine)) add(machine.states);
  const curse = mechanics?.curse;
  if (isPlainObject(curse)) add(curse.stateDefinitions);
  return ids;
}

/**
 * Resolve a row's binding against the owning record's typed choices and
 * states (ADR 0017 section 3: curated references must resolve): the owner's
 * and the record root's `choices`, the owning `mechanics.stateMachine.states`,
 * and, for `choiceRef`, the named record's root `choices`. Returns one detail
 * per binding that does not resolve.
 */
function unresolvedBindings(
  row: ModifierCensusRow,
  data: unknown,
  site: ModifierSite,
  lookup: ((key: string) => RulesRecord | undefined) | undefined,
): readonly string[] {
  const binding = row.value.binding;
  if (binding === undefined) return [];
  const details: string[] = [];
  if (binding.choiceOptionId !== undefined) {
    const known = new Set([
      ...typedOptionIds(site.proseOwner),
      ...typedOptionIds(site.mechanics),
      ...typedOptionIds(data),
    ]);
    if (!known.has(binding.choiceOptionId)) {
      details.push(
        `binding.choiceOptionId ${JSON.stringify(binding.choiceOptionId)} names no typed choice option of the owning record`,
      );
    }
  }
  if (binding.stateId !== undefined) {
    if (!typedStateIds(site.mechanics).has(binding.stateId)) {
      details.push(
        `binding.stateId ${JSON.stringify(binding.stateId)} names no state of the owning mechanics (stateMachine.states or curse.stateDefinitions)`,
      );
    }
  }
  if (binding.choiceRef !== undefined) {
    const target = lookup?.(binding.choiceRef.recordKey);
    if (
      target === undefined ||
      !typedOptionIds(target.data).has(binding.choiceRef.optionId)
    ) {
      details.push(
        `binding.choiceRef ${JSON.stringify(binding.choiceRef)} names no typed choice option of an emitted record`,
      );
    }
  }
  return details;
}

/**
 * Compare one record's modifier entries with its census rows. For each owning
 * site the modifier entries of its `effects` must be exactly the rows' typed
 * effects in ordinal order; a row whose owning site is absent or whose
 * sourceText is not verbatim in the row's prose is a problem; a strict row's
 * bindings must resolve; with `requireEveryModifierCovered`, so must the
 * ENTIRE `mechanics` tree of the record be free of any advantage/disadvantage
 * representation no row accounts for (except the named stage-2 allowlist,
 * which itself must contain no stale entry). The same function judges a
 * committed pack (audit) and an importer build (after the rows were applied).
 */
export function checkRecordAgainstModifierCensus(
  record: RulesRecord,
  index: ModifierCensusIndex,
  options: ModifierCensusCheckOptions = {},
): readonly ModifierCensusProblem[] {
  const problems: ModifierCensusProblem[] = [];
  for (const path of index.pathsFor(record.key)) {
    const allRows = index.rowsAt(record.key, path);
    const resolved = resolveSite(record.data, record.kind, path);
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
    const entries = modifierEntries(resolved.site?.effects);
    const rows = applicableRows(
      allRows,
      record.data,
      resolved,
      options.requireCompleteCensus,
    );
    for (const [position, row] of rows.entries()) {
      const where = `${path} modifier ${row.ordinal}`;
      if (!rowProse(row, record.data, resolved).includes(row.sourceText)) {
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
      if (options.requireCompleteCensus === true) {
        const pendingBindings =
          options.pendingBindings ?? PENDING_STAGE2_UNRESOLVED_BINDINGS;
        const pending = pendingBindings.some(
          (p) =>
            p.recordKey === record.key &&
            p.path === path &&
            p.ordinal === row.ordinal,
        );
        const unresolved = unresolvedBindings(
          row,
          record.data,
          resolved,
          options.recordLookup,
        );
        if (!pending) {
          for (const detail of unresolved) {
            problems.push({
              code: 'binding-unresolved',
              path,
              ordinal: row.ordinal,
              detail: `${where} ${detail}`,
            });
          }
        } else if (unresolved.length === 0) {
          problems.push({
            code: 'pending-entry-stale',
            path,
            ordinal: row.ordinal,
            detail: `${where} is listed as an unresolved binding pending stage 2 but its binding resolves`,
          });
        }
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
    const ownedEffects = new Set(
      index.pathsFor(record.key).map((path) => `${path}/effects`),
    );
    const pending = (options.pendingNested ?? PENDING_STAGE2_NESTED_MODIFIERS)
      .filter((entry) => entry.recordKey === record.key)
      .map((entry) => entry.path);
    const seenPending = new Set<string>();
    for (const site of mechanicsSites(
      record.data,
      record.kind,
      () => true,
      record.key,
      carriedProse,
    )) {
      // A census-owned `effects` array directly under this `mechanics` root
      // is judged by the row comparison above.
      const owned = new Set(
        [...ownedEffects].filter((p) => p.startsWith(site.path)),
      );
      for (const pointer of modifierRepresentationPointers(
        site.mechanics,
        site.path,
        owned,
      )) {
        if (pending.includes(pointer)) {
          seenPending.add(pointer);
          continue;
        }
        problems.push({
          code: 'effect-without-row',
          path: pointer,
          ordinal: 0,
          detail: `${pointer} is an emitted modifier representation but the modifier census has no row for it`,
        });
      }
    }
    for (const pointer of pending) {
      if (!seenPending.has(pointer)) {
        problems.push({
          code: 'pending-entry-stale',
          path: pointer,
          ordinal: 0,
          detail: `${pointer} is listed as a nested modifier pending stage 2 but the record no longer carries it`,
        });
      }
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
 * Record keys the nested-modifier allowlist names that are absent from
 * `records`: a stale allowlist entry the per-record check cannot see.
 */
export function pendingNestedRecordsMissingFrom(
  records: readonly Pick<RulesRecord, 'key'>[],
  pending: readonly PendingNestedModifier[] = PENDING_STAGE2_NESTED_MODIFIERS,
): readonly string[] {
  return censusKeysMissingFrom(records, [
    ...new Set(pending.map((entry) => entry.recordKey)),
  ]);
}

/**
 * Prove the census rows against the committed key manifest (eshyra-o5pb.4.10,
 * R3): every owner the rows name has a manifest entry with the same row count,
 * and every manifest entry still has its rows. The manifest is a separate
 * committed artifact, so deleting a row (even a terminal one, which leaves the
 * ordinals gapless) or a whole owner fails here.
 */
export function assertModifierCensusMatchesManifest(
  rows: readonly ModifierCensusRow[],
  manifest: readonly ModifierCensusManifestEntry[],
): void {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = `${row.recordKey}\u0000${row.path}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const entry of manifest) {
    const key = `${entry.recordKey}\u0000${entry.path}`;
    if (seen.has(key)) {
      problems.push(`manifest repeats ${entry.recordKey} ${entry.path}`);
    }
    seen.add(key);
    const have = counts.get(key) ?? 0;
    if (have !== entry.rows) {
      problems.push(
        `${entry.recordKey} ${entry.path} has ${have} census row(s), the manifest records ${entry.rows}`,
      );
    }
  }
  for (const [key] of counts) {
    if (!seen.has(key)) {
      const [recordKey, path] = key.split('\u0000');
      problems.push(
        `${recordKey} ${path} has census rows but no manifest entry`,
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `modifier census disagrees with its committed manifest (${problems.length}):\n${problems.join('\n')}`,
    );
  }
}

/**
 * Importer stage: for each owning site the census has rows for, replace every
 * advantage/disadvantage entry in `effects` with the rows' typed
 * `rollModifier` effects, appended in ordinal order, then prove pack == census.
 * Run on the final record prose. Fails closed - throws - on a row whose owning
 * site is absent (complete import), a sourceText that is not verbatim in the
 * row's prose, a binding that does not resolve (complete import), a modifier
 * representation no row accounts for (complete import, anywhere in the
 * `mechanics` tree), an owner whose emitters' input count differs from the
 * manifest's before replacement (R3), or a row of a record the import never
 * emits. Where a row's owner has no `mechanics` object (a rule, table or
 * equipment record) the site is created. Returns new records for the rows'
 * owners; inputs are not mutated.
 */
export function applyModifierCensus(
  records: readonly RulesRecord[],
  rows?: readonly ModifierCensusRow[],
  options: ModifierCensusCheckOptions = {},
): readonly RulesRecord[] {
  const committed = rows === undefined || rows === MODIFIER_CENSUS;
  const index = committed
    ? modifierCensusIndex()
    : new ModifierCensusIndex(rows);
  const manifest =
    options.manifest ?? (committed ? MODIFIER_CENSUS_MANIFEST : undefined);
  const strict = options.requireCompleteCensus === true;
  if (strict && manifest !== undefined) {
    assertModifierCensusMatchesManifest(
      committed ? MODIFIER_CENSUS : (rows ?? []),
      manifest,
    );
  }
  const byKey = new Map(records.map((record) => [record.key, record]));
  const checkOptions: ModifierCensusCheckOptions = {
    ...options,
    recordLookup: options.recordLookup ?? ((key) => byKey.get(key)),
  };
  const out: RulesRecord[] = [];
  const problems: string[] = [];
  for (const record of records) {
    const paths = index.pathsFor(record.key);
    let next = record;
    if (paths.length > 0) {
      const data = structuredClone(record.data);
      for (const path of paths) {
        const resolved = resolveSite(data, record.kind, path);
        if (resolved === undefined) continue; // reported by the check below
        const rows = applicableRows(
          index.rowsAt(record.key, path),
          data,
          resolved,
          options.requireCompleteCensus,
        );
        if (rows.length === 0) continue;
        const inputs = modifierEntries(resolved.site?.effects).length;
        const entry = manifest?.find(
          (m) => m.recordKey === record.key && m.path === path,
        );
        if (strict && entry !== undefined && entry.inputs !== inputs) {
          problems.push(
            `${record.key}: ${path} carries ${inputs} emitted modifier entr${inputs === 1 ? 'y' : 'ies'} before the census runs, the manifest records ${entry.inputs}; decide the difference in the census and regenerate the manifest`,
          );
        }
        let site = resolved.site;
        if (site === undefined) {
          site = {};
          resolved.proseOwner.mechanics = site;
        }
        // The census is the sole authority for these entries: any the curated
        // emitters already wrote are dropped and the rows' effects, in ordinal
        // order, take their place after the owner's other effects.
        const effects = (
          Array.isArray(site.effects) ? (site.effects as unknown[]) : []
        ).filter((effect) => !isModifierEffect(effect));
        for (const row of rows) effects.push(modifierEffectOf(row));
        site.effects = effects;
      }
      next = { ...record, data };
    }
    for (const problem of checkRecordAgainstModifierCensus(
      next,
      index,
      checkOptions,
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
  if (
    options.requireEveryModifierCovered === true &&
    (committed || options.pendingNested !== undefined)
  ) {
    for (const key of pendingNestedRecordsMissingFrom(
      records,
      options.pendingNested,
    )) {
      problems.push(
        `${key}: listed as a nested modifier pending stage 2 but the record was not emitted`,
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `modifier census disagrees with the importer output (${problems.length}):\n${problems.join('\n')}`,
    );
  }
  return out;
}

/**
 * Observed emitter input counts per census owner: how many advantage/
 * disadvantage entries each owner carries BEFORE the census replaces them.
 * Feeds the manifest regeneration script; decides nothing.
 */
export function modifierInputCounts(
  records: readonly RulesRecord[],
  index: ModifierCensusIndex = modifierCensusIndex(),
): readonly { recordKey: string; path: string; inputs: number }[] {
  const out: { recordKey: string; path: string; inputs: number }[] = [];
  for (const record of records) {
    for (const path of index.pathsFor(record.key)) {
      const resolved = resolveSite(record.data, record.kind, path);
      out.push({
        recordKey: record.key,
        path,
        inputs: modifierEntries(resolved?.site?.effects).length,
      });
    }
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
deepFreeze(pendingNestedRecordsMissingFrom);
deepFreeze(assertModifierCensusMatchesManifest);
deepFreeze(applyModifierCensus);
deepFreeze(modifierInputCounts);

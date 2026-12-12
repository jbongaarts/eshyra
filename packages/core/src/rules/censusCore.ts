/**
 * Shared machinery for reviewed, source-quoting census tables (eshyra-rv4f,
 * eshyra-o5pb). A census holds an explicit per-row decision about what printed
 * prose means; this module holds only the mechanical parts that every census
 * family shares and that decide nothing about meaning:
 * - `deepFreeze`: every census module's exports are deep-frozen at module load
 *   so nothing an importing project can reach is writable (eshyra-rv4f.11, S7);
 * - the owning-prose binding (`ownerProse`): a quote is checked against the
 *   field the producer actually read, never a prose-looking sibling;
 * - the recursive walk that pairs each owning `mechanics` object with that
 *   prose (`mechanicsSites`, `mechanicsOwnerAt`);
 * - canonical-order and uniqueness validation helpers;
 * - the reverse-membership check (`censusKeysMissingFrom`).
 */

/**
 * Recursively freeze `value`: plain objects, arrays, functions (so a class and
 * its statics), and every own `prototype`. Reads own property descriptors only
 * (never invokes a getter), tracks visited objects so cycles such as
 * `Class.prototype.constructor` terminate, and does NOT short-circuit on an
 * already-frozen object, so a frozen parent can never hide an unfrozen child.
 * Built-in prototypes are not reachable through own keys and are left alone.
 */
export function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
  if (
    (typeof value !== 'object' && typeof value !== 'function') ||
    value === null ||
    seen.has(value)
  ) {
    return value;
  }
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined) continue;
    deepFreeze(descriptor.value, seen);
    deepFreeze(descriptor.get, seen);
    deepFreeze(descriptor.set, seen);
  }
  Object.freeze(value);
  return value;
}

/** JSON-pointer segment escaping (RFC 6901). */
export function pointerSegment(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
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
export function ownerProse(
  owner: Record<string, unknown>,
  nested: boolean,
  recordKind: string,
  recordKey: string,
): string {
  if (nested) return typeof owner.text === 'string' ? owner.text : '';
  return rootProse(owner, recordKind, recordKey);
}

/**
 * The prose a record CARRIES for the `mechanics` object it owns, with no
 * producer-specific narrowing: a nested entry's `text`; a spell's `description`
 * plus `higherLevels`; a feature's full body (`description` plus every
 * subsection); any other record's `description`. A census with no producer to
 * witness (the modifier census, applied to final records) quotes this, so its
 * rows are matched against the text the pack actually ships.
 */
export function carriedProse(
  owner: Record<string, unknown>,
  nested: boolean,
  recordKind: string,
): string {
  const str = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined;
  if (nested) return str(owner.text) ?? '';
  // A rule record carries its prose in `text`, not `description`.
  if (recordKind === 'rule') return str(owner.text) ?? '';
  const description = str(owner.description) ?? '';
  if (recordKind === 'spell') {
    const higherLevels = str(owner.higherLevels);
    return higherLevels === undefined
      ? description
      : `${description} ${higherLevels}`;
  }
  if (recordKind === 'feature') {
    const sections = Array.isArray(owner.sections)
      ? (owner.sections as ReadonlyArray<{ name: string; text: string }>)
      : undefined;
    return reconstructFeatureText(description, sections);
  }
  return description;
}

/**
 * The value at a JSON pointer relative to `data` (`''` is `data` itself), or
 * `undefined` when any segment is absent. Array segments must be canonical
 * indices. Never invokes a getter and never walks the prototype chain.
 */
export function valueAtPointer(data: unknown, pointer: string): unknown {
  let node: unknown = data;
  if (pointer === '') return node;
  if (!pointer.startsWith('/')) return undefined;
  for (const raw of pointer.slice(1).split('/')) {
    const segment = raw.replaceAll('~1', '/').replaceAll('~0', '~');
    if (Array.isArray(node)) {
      if (!/^(?:0|[1-9]\d*)$/.test(segment)) return undefined;
      node = node[Number(segment)];
    } else if (typeof node === 'object' && node !== null) {
      if (!Object.hasOwn(node, segment)) return undefined;
      node = (node as Record<string, unknown>)[segment];
    } else return undefined;
  }
  return node;
}

/** Binds an owning object to the prose a census quotes. */
export type ProseOf = (
  owner: Record<string, unknown>,
  nested: boolean,
  recordKind: string,
  recordKey: string,
) => string;

/** One `mechanics` object selected by a census family, with its owning prose. */
export interface MechanicsSite {
  /** JSON pointer of the `mechanics` object, relative to `record.data`. */
  readonly path: string;
  readonly mechanics: Record<string, unknown>;
  /** The prose the owning producer derived the mechanics from. */
  readonly prose: string;
}

/**
 * Every `mechanics` object under `data` accepted by `select`, paired with its
 * owning prose. Shared by importer and audit so both pair prose identically.
 */
export function mechanicsSites(
  data: unknown,
  recordKind: string,
  select: (mechanics: Record<string, unknown>) => boolean,
  recordKey = '',
  proseOf: ProseOf = ownerProse,
): readonly MechanicsSite[] {
  const sites: MechanicsSite[] = [];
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
      select(mechanics as Record<string, unknown>)
    ) {
      sites.push({
        path: `${pointer}/mechanics`,
        mechanics: mechanics as Record<string, unknown>,
        prose: proseOf(obj, pointer !== '', recordKind, recordKey),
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

/**
 * Reject duplicate row ids and out-of-order rows. `order` is the canonical
 * comparison (negative/zero/positive like a sort comparator).
 */
export function assertUniqueSorted<T>(
  rows: readonly T[],
  label: string,
  idOf: (row: T) => string,
  order: (a: T, b: T) => number,
): void {
  const seen = new Set<string>();
  let previous: T | undefined;
  for (const row of rows) {
    const id = idOf(row);
    if (seen.has(id)) throw new Error(`${label} has a duplicate row (${id})`);
    seen.add(id);
    if (previous !== undefined && order(previous, row) > 0) {
      throw new Error(`${label} is not sorted at (${id})`);
    }
    previous = row;
  }
}

/**
 * Keys the census has rows for that are absent from `records`: the reverse
 * half of the bijection between census rows and emitted entries, which a
 * per-record check cannot see because it only visits present records.
 */
export function censusKeysMissingFrom(
  records: readonly { readonly key: string }[],
  censusKeys: readonly string[],
): readonly string[] {
  const present = new Set(records.map((record) => record.key));
  return censusKeys.filter((key) => !present.has(key));
}

/** An owning object resolved from a census row's `mechanics` pointer. */
export interface MechanicsOwner {
  /** The object that owns (or would own) the `mechanics` key. */
  readonly owner: Record<string, unknown>;
  /** The `mechanics` object when the owner already has one. */
  readonly mechanics: Record<string, unknown> | undefined;
  /** The prose the owning producer derives its `mechanics` from. */
  readonly prose: string;
}

/**
 * Resolve a census row's pointer (`<owner pointer>/mechanics`, relative to
 * `data`) to its owning object and owning prose, or `undefined` when the owner
 * is absent. A row may name a `mechanics` object the pack does not have yet
 * (an omitted entry); the owner must still exist.
 */
export function mechanicsOwnerAt(
  data: unknown,
  recordKind: string,
  pointer: string,
  recordKey = '',
  proseOf: ProseOf = ownerProse,
): MechanicsOwner | undefined {
  if (!pointer.endsWith('/mechanics')) return undefined;
  const ownerPointer = pointer.slice(0, -'/mechanics'.length);
  let node: unknown = data;
  if (ownerPointer !== '') {
    for (const raw of ownerPointer.slice(1).split('/')) {
      const segment = raw.replaceAll('~1', '/').replaceAll('~0', '~');
      if (Array.isArray(node)) {
        if (!/^(?:0|[1-9]\d*)$/.test(segment)) return undefined;
        node = node[Number(segment)];
      } else if (typeof node === 'object' && node !== null) {
        node = (node as Record<string, unknown>)[segment];
      } else return undefined;
    }
  }
  if (typeof node !== 'object' || node === null || Array.isArray(node)) {
    return undefined;
  }
  const owner = node as Record<string, unknown>;
  const mechanics = owner.mechanics;
  return {
    owner,
    mechanics:
      typeof mechanics === 'object' &&
      mechanics !== null &&
      !Array.isArray(mechanics)
        ? (mechanics as Record<string, unknown>)
        : undefined,
    prose: proseOf(owner, ownerPointer !== '', recordKind, recordKey),
  };
}

// Every function this module exports is deep-frozen so no genuine build or
// audit can be redirected by replacing a helper through an exported alias.
// New exports must be added here; the export-walk test in
// conditionCensusImmutability.test.ts fails otherwise.
deepFreeze(deepFreeze);
deepFreeze(reconstructFeatureText);
deepFreeze(featureOptionTexts);
deepFreeze(stripFeatureOptionText);
deepFreeze(sphereRecordText);
deepFreeze(ownerProse);
deepFreeze(carriedProse);
deepFreeze(valueAtPointer);
deepFreeze(pointerSegment);
deepFreeze(compareStrings);
deepFreeze(mechanicsSites);
deepFreeze(assertUniqueSorted);
deepFreeze(censusKeysMissingFrom);
deepFreeze(mechanicsOwnerAt);

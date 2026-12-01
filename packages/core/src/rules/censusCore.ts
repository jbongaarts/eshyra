/**
 * Shared machinery for reviewed, source-quoting census tables (eshyra-rv4f,
 * eshyra-o5pb). A census holds an explicit per-row decision about what printed
 * prose means; this module holds only the mechanical parts that every census
 * family shares and that decide nothing about meaning:
 * - the owning-prose binding (`ownerProse`): a quote is checked against the
 *   field the producer actually read, never a prose-looking sibling;
 * - the recursive walk that pairs each owning `mechanics` object with that
 *   prose (`mechanicsSites`);
 * - canonical-order and uniqueness validation helpers;
 * - the reverse-membership check (`censusKeysMissingFrom`).
 */

/** JSON-pointer segment escaping (RFC 6901). */
export function pointerSegment(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The prose a producer in `mechanicsProjections.ts` reads to build the
 * `mechanics` object it owns, bound by the owner's field:
 * - a spell's own `mechanics` (`deriveSpellMechanics`): `description` plus
 *   `higherLevels`;
 * - any other record's own `mechanics` (action / feature / feat / hazard):
 *   `description`;
 * - a nested entry's `mechanics` (`deriveCreatureEntryMechanics`, ancestry and
 *   background traits): that entry's `text`.
 */
export function ownerProse(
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
    prose: ownerProse(owner, ownerPointer !== '', recordKind),
  };
}

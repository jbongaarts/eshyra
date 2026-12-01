/**
 * Shared immutability primitive for the condition-relation census modules
 * (`conditionRelations.ts`, `conditionRelationCensus.ts`,
 * `conditionRelationCensusCheck.ts`). A genuine import or audit reaches these
 * modules' classes, prototypes, functions and tables through their exports, so
 * every one of them is deep-frozen at module load: nothing an importing
 * project can reach is writable (eshyra-rv4f.11, S7).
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

deepFreeze(deepFreeze);

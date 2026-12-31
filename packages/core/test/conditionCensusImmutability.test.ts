/**
 * Immutability of everything a genuine condition-census build or audit reaches
 * through the census modules (eshyra-rv4f.11, S7). The class is closed, not one
 * instance at a time: every export of every census module is enumerated and
 * walked (functions, classes, prototypes, statics, objects, arrays), each
 * reachable value must be frozen, mutation of each must throw, and a genuine
 * `buildPack` must still reject a forged quote after the attack while the
 * intact control is admitted. A new export is covered automatically.
 */
import { describe, expect, it } from 'vitest';
import { buildPack } from '../scripts/importers/dnd5e-srd-5.1/emit.js';
import type {
  SpellExtraction,
  TableExtraction,
} from '../scripts/importers/dnd5e-srd-5.1/types.js';
import * as censusCore from '../src/rules/censusCore.js';
import * as census from '../src/rules/conditionRelationCensus.js';
import * as check from '../src/rules/conditionRelationCensusCheck.js';
import * as relations from '../src/rules/conditionRelations.js';
import * as creatureModifierCensus from '../src/rules/modifierCensus/creatures.js';
import * as equipmentModifierCensus from '../src/rules/modifierCensus/equipment.js';
import * as featureModifierCensus from '../src/rules/modifierCensus/features.js';
import * as modifierCensus from '../src/rules/modifierCensus/index.js';
import * as itemModifierCensus from '../src/rules/modifierCensus/items.js';
import * as modifierCensusManifest from '../src/rules/modifierCensus/manifest.js';
import * as ruleModifierCensus from '../src/rules/modifierCensus/rules.js';
import * as spellModifierCensus from '../src/rules/modifierCensus/spells.js';
import * as tableModifierCensus from '../src/rules/modifierCensus/tables.js';
import * as modifierCensusCheck from '../src/rules/modifierCensusCheck.js';
import * as rollModifierShape from '../src/rules/rollModifierShape.js';

const MODULES = {
  censusCore,
  conditionRelationCensus: census,
  conditionRelationCensusCheck: check,
  conditionRelations: relations,
  modifierCensus,
  creatureModifierCensus,
  spellModifierCensus,
  itemModifierCensus,
  featureModifierCensus,
  ruleModifierCensus,
  tableModifierCensus,
  equipmentModifierCensus,
  modifierCensusManifest,
  modifierCensusCheck,
  rollModifierShape,
};

const BUILTIN_PROTOTYPES = new Set<unknown>([
  Object.prototype,
  Function.prototype,
  Array.prototype,
]);

type Reached = { path: string; value: object };

/** Every object/function reachable from the exports, with where it was found. */
function reachable(): Reached[] {
  const out: Reached[] = [];
  const seen = new Set<object>();
  const visit = (value: unknown, path: string): void => {
    if (
      (typeof value !== 'object' && typeof value !== 'function') ||
      value === null ||
      seen.has(value)
    ) {
      return;
    }
    seen.add(value);
    out.push({ path, value });
    for (const key of Reflect.ownKeys(value)) {
      const d = Object.getOwnPropertyDescriptor(value, key);
      if (d === undefined) continue;
      const here = `${path}.${String(key)}`;
      visit(d.value, here);
      visit(d.get, `${here}<get>`);
      visit(d.set, `${here}<set>`);
    }
    const proto = Object.getPrototypeOf(value);
    if (!BUILTIN_PROTOTYPES.has(proto)) visit(proto, `${path}<proto>`);
  };
  for (const [moduleName, namespace] of Object.entries(MODULES)) {
    for (const name of Object.keys(namespace)) {
      visit(
        (namespace as Record<string, unknown>)[name],
        `${moduleName}.${name}`,
      );
    }
  }
  // Instances a genuine build holds: the default index and a witness.
  visit(check.conditionCensusIndex(), 'instance:index');
  visit(new check.ConditionProseWitness(), 'instance:witness');
  visit(modifierCensusCheck.modifierCensusIndex(), 'instance:modifierIndex');
  return out;
}

const HASH = 'b'.repeat(64);
const SCRYING_QUOTE =
  'On a failed save, the spell creates an invisible sensor within 10 feet of the target.';
const SCRYING_HEAD = 'On a failed save, the spell creates an invisible';
const SCRYING_TAIL = 'sensor within 10 feet of the target.';
const TABLE_SPAN = 'Knowledge Save Modifier Secondhand 5';

const scrying = (description: string): SpellExtraction => ({
  name: 'Scrying',
  level: 5,
  school: 'divination',
  ritual: false,
  castingTime: '10 minutes',
  range: 'Self',
  components: ['V', 'S'],
  duration: 'Concentration, up to 10 minutes',
  description,
  sourcePage: 273,
});

const table: TableExtraction = {
  name: 'Scrying Knowledge',
  columns: ['Knowledge', 'Save Modifier'],
  rows: [['Secondhand', '5']],
  sourcePage: 273,
  ownerRecordKey: 'spell:scrying',
  proseSourceText: TABLE_SPAN,
};

const build = (description: string) =>
  buildPack({
    spells: [scrying(description)],
    tables: [table],
    classIndex: new Map(),
    conditions: [],
    sourceHash: HASH,
    allowSyntheticSpellSourceBindings: true,
  });

// The real splice: the producer read the quote split by a table span; the
// embedded-table stripper then joins the halves.
const FORGED = `Intro. ${SCRYING_HEAD} ${TABLE_SPAN} ${SCRYING_TAIL}`;
const INTACT = `Intro. ${SCRYING_QUOTE} ${TABLE_SPAN} Another sentence.`;

describe('condition census: every reachable surface is immutable (S7)', () => {
  it('enumerates the exports and finds the witness, index and helpers', () => {
    const paths = reachable().map((r) => r.path);
    for (const name of [
      'conditionRelationCensusCheck.ConditionProseWitness',
      'conditionRelationCensusCheck.ConditionProseWitness.prototype.get',
      'conditionRelationCensusCheck.ConditionProseWitness.prototype.record',
      'conditionRelationCensusCheck.ConditionProseWitness.prototype.recordIfAbsent',
      'conditionRelationCensusCheck.ConditionCensusIndex.prototype.row',
      'conditionRelationCensusCheck.applyConditionRelationCensus',
      'conditionRelationCensus.CONDITION_RELATION_CENSUS',
      'conditionRelations.lexicalConditionNames',
      'censusCore.deepFreeze',
      'modifierCensus.MODIFIER_CENSUS',
      'modifierCensusCheck.ModifierCensusIndex.prototype.rowsAt',
      'modifierCensusCheck.applyModifierCensus',
      'instance:modifierIndex',
      'instance:witness',
    ]) {
      expect(paths).toContain(name);
    }
  });

  it('every reachable value is frozen, and no property or prototype can be rewritten', () => {
    const unfrozen = reachable()
      .filter((r) => !Object.isFrozen(r.value))
      .map((r) => r.path);
    expect(unfrozen).toEqual([]);
    for (const { value, path } of reachable()) {
      for (const key of Reflect.ownKeys(value)) {
        const target = value as Record<PropertyKey, unknown>;
        expect(
          () => {
            target[key] = () => 'forged';
          },
          `${path}.${String(key)} assignment`,
        ).toThrow(TypeError);
        expect(
          () => Object.defineProperty(value, key, { value: Symbol('forged') }),
          `${path}.${String(key)} defineProperty`,
        ).toThrow(TypeError);
        expect(
          () => delete target[key],
          `${path}.${String(key)} delete`,
        ).toThrow(TypeError);
      }
      expect(() => {
        (value as Record<string, unknown>).__forged = 1;
      }, `${path} extension`).toThrow(TypeError);
      expect(
        () => Object.setPrototypeOf(value, {}),
        `${path} setPrototypeOf`,
      ).toThrow(TypeError);
    }
  });

  it('a genuine build still rejects the forged quote and accepts the intact control after every mutation attempt', () => {
    // Attack every reachable surface (assignment, redefinition, deletion), plus
    // the witness read/record paths with a forger that would admit the quote.
    const witnessProto = check.ConditionProseWitness
      .prototype as unknown as Record<string, unknown>;
    const attacks: Array<() => void> = [
      () => {
        witnessProto.get = () => `${SCRYING_QUOTE} forged`;
      },
      () => {
        witnessProto.record = () => undefined;
      },
      () => {
        witnessProto.recordIfAbsent = () => undefined;
      },
      () =>
        Object.defineProperty(witnessProto, 'get', {
          value: () => `${SCRYING_QUOTE} forged`,
        }),
      () => {
        (check.ConditionProseWitness as unknown as Record<string, unknown>).id =
          () => 'forged';
      },
      () => {
        (
          check.ConditionCensusIndex.prototype as unknown as Record<
            string,
            unknown
          >
        ).row = () => undefined;
      },
    ];
    for (const { value } of reachable()) {
      for (const key of Reflect.ownKeys(value)) {
        attacks.push(() => {
          (value as Record<PropertyKey, unknown>)[key] = () =>
            `${SCRYING_QUOTE}`;
        });
      }
    }
    for (const attack of attacks) {
      try {
        attack();
      } catch {
        // frozen: expected
      }
    }
    expect(() => build(FORGED)).toThrow(/not a verbatim substring/);
    const pack = build(INTACT);
    const description = (
      pack.records.find((r) => r.key === 'spell:scrying')?.data as
        | { description?: string }
        | undefined
    )?.description;
    expect(description).toContain(SCRYING_QUOTE);
  });
});

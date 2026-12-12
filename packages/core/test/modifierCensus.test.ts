import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditSrdStructure,
  loadRulesPackFromDirectory,
} from '../src/internal.js';
import { validateRollModifierValue } from '../src/rules/kindSchemas.js';
import { CREATURE_MODIFIER_CENSUS } from '../src/rules/modifierCensus/creatures.js';
import { FEATURE_MODIFIER_CENSUS } from '../src/rules/modifierCensus/features.js';
import {
  MODIFIER_CENSUS,
  MODIFIER_CENSUS_MANIFEST,
  PENDING_STAGE2_NESTED_MODIFIERS,
  PENDING_STAGE2_UNRESOLVED_BINDINGS,
} from '../src/rules/modifierCensus/index.js';
import { ITEM_MODIFIER_CENSUS } from '../src/rules/modifierCensus/items.js';
import { SPELL_MODIFIER_CENSUS } from '../src/rules/modifierCensus/spells.js';
import type { ModifierCensusRow } from '../src/rules/modifierCensus/types.js';
import {
  applyModifierCensus,
  assertModifierCensusMatchesManifest,
  checkRecordAgainstModifierCensus,
  ModifierCensusIndex,
  modifierEffectOf,
  validateModifierCensus,
} from '../src/rules/modifierCensusCheck.js';
import { rollModifierQuotes } from '../src/rules/rollModifierShape.js';
import type { RulesPack, RulesRecord } from '../src/rules/types.js';

const PACK_DIR = join(
  process.cwd(),
  'packages/core/data/rules-packs/rules__dnd5e-srd-5.1',
);

const SOURCE =
  'The ankheg has advantage on attack rolls against a creature it is grappling, while it is not surprised.';

const value = (over: Record<string, unknown> = {}) =>
  ({
    mode: 'advantage',
    holder: 'self',
    rolls: [{ category: 'attack', attackForm: ['melee'] }],
    target: { kind: 'grappled-by-self', quote: 'a creature it is grappling' },
    window: { kind: 'while', quote: 'while it is not surprised' },
    ...over,
  }) as ModifierCensusRow['value'];

const row = (over: Partial<ModifierCensusRow> = {}): ModifierCensusRow => ({
  recordKey: 'creature:test',
  path: '/traits/0/mechanics',
  ordinal: 0,
  sourceText: SOURCE,
  value: value(),
  decidedBy: 'claude-sonnet-5-5',
  ambiguity: 'low',
  ...over,
});

function creature(effects?: unknown[]): RulesRecord {
  return {
    systemId: 'dnd5e-srd',
    kind: 'creature',
    key: 'creature:test',
    name: 'Test',
    data: {
      traits: [
        {
          name: 'Bite',
          text: `Prefix. ${SOURCE} Suffix.`,
          ...(effects === undefined ? {} : { mechanics: { effects } }),
        },
      ],
    },
  } as unknown as RulesRecord;
}

describe('rollModifier schema', () => {
  const effect = (over: Record<string, unknown> = {}) => ({
    kind: 'rollModifier',
    ...value(),
    ...over,
  });
  const reject = (over: Record<string, unknown>, message: RegExp) =>
    expect(() => validateRollModifierValue(effect(over), 'e')).toThrow(message);

  it('accepts a fully typed modifier, including every optional scope', () => {
    validateRollModifierValue(
      effect({
        id: 'item-1',
        holder: 'quoted',
        holderQuote: 'the wearer',
        rolls: [
          { category: 'attack', attackForm: ['melee', 'ranged'] },
          {
            category: 'abilityCheck',
            ability: ['wisdom'],
            skill: ['Perception'],
            reliesOn: ['sight', 'hearing'],
          },
          { category: 'savingThrow', againstQuotes: ['poison', 'spells'] },
          { category: 'initiative' },
          { category: 'deathSave' },
        ],
        window: {
          kind: 'duration',
          quote: 'for 1 minute',
          duration: { kind: 'timed', amount: 1, unit: 'minute' },
        },
        binding: { choiceOptionId: 'fire', stateId: 'raging' },
      }),
      'e',
    );
  });

  it('rejects values outside every closed vocabulary and shape rule', () => {
    reject({ mode: 'bonus' }, /mode must be one of/);
    reject({ holder: 'everyone' }, /holder must be one of/);
    reject({ holder: 'quoted' }, /holderQuote/);
    reject({ holderQuote: 'x' }, /only valid on holder "quoted"/);
    reject({ rolls: [] }, /non-empty array/);
    reject(
      { rolls: [{ category: 'attack' }, { category: 'attack' }] },
      /repeats category/,
    );
    reject({ rolls: [{ category: 'save' }] }, /category must be one of/);
    reject(
      { rolls: [{ category: 'attack', skill: ['Stealth'] }] },
      /skill is only valid on abilityCheck/,
    );
    reject(
      { rolls: [{ category: 'savingThrow', attackForm: ['melee'] }] },
      /attackForm is only valid on attack/,
    );
    reject({ rolls: [{ category: 'attack', reliesOn: [] }] }, /non-empty/);
    reject(
      { rolls: [{ category: 'attack', againstQuotes: ['a', 'a'] }] },
      /repeats/,
    );
    reject(
      { rolls: [{ category: 'savingThrow' }], target: { kind: 'any' } },
      /only valid when a rolls scope has category "attack"/,
    );
    reject({ target: { kind: 'quoted' } }, /quote/);
    reject(
      { window: { kind: 'duration', quote: 'q' } },
      /duration is required/,
    );
    reject(
      {
        window: {
          kind: 'while',
          quote: 'q',
          duration: { kind: 'instantaneous' },
        },
      },
      /only valid on window kind "duration"/,
    );
    reject({ window: { kind: 'while' } }, /quote/);
    reject({ binding: {} }, /choiceOptionId, a stateId or an optionQuote/);
    reject({ constraint: 'free text' }, /unsupported key "constraint"/);
    reject({ condition: 'free text' }, /unsupported key "condition"/);
  });

  it('schema round eshyra-o5pb.4.2: each addition has a positive and a negative case', () => {
    const ok = (over: Record<string, unknown>) =>
      validateRollModifierValue(effect(over), 'e');
    const scope = (extra: Record<string, unknown>) => ({
      rolls: [{ category: 'attack', ...extra }],
    });
    // 1 mode chosen
    ok({ mode: 'chosen', modeQuote: 'choose' });
    reject({ mode: 'chosen' }, /modeQuote/);
    reject({ modeQuote: 'x' }, /only valid on mode "chosen"/);
    // 2 holders + holderQualifier
    ok({ holder: 'checkers-against-holder' });
    ok({
      holder: 'creatures-in-area',
      area: { shape: 'radius', feet: 30, quote: '30 feet' },
    });
    reject({ holder: 'creatures-in-area' }, /area is required/);
    ok({
      holderQualifier: {
        creatureTypes: ['undead', 'fiend'],
        attackClass: 'opportunity',
        perceives: ['sight'],
        quote: 'q',
      },
    });
    reject({ holderQualifier: { quote: 'q' } }, /must narrow by/);
    reject(
      { holderQualifier: { creatureTypes: ['robot'], quote: 'q' } },
      /creatureTypes/,
    );
    reject({ holderQualifier: { attackClass: 'opportunity' } }, /quote/);
    // 3 area
    ok({
      area: {
        shape: 'radius',
        feet: 10,
        quote: '10 feet',
        upgrades: [{ feet: 30, quote: '30 feet' }],
      },
    });
    reject({ area: { shape: 'cone', feet: 10, quote: 'q' } }, /shape/);
    reject(
      { area: { shape: 'radius', feet: 0, quote: 'q' } },
      /positive number/,
    );
    reject(
      { area: { shape: 'radius', feet: 5, quote: 'q', upgrades: [] } },
      /non-empty/,
    );
    // 4 target kinds + abilityCheck target
    for (const kind of [
      'self',
      'record-target',
      'ally-within-5ft-of-target',
      'below-max-hit-points',
      'attached-to-self',
      'has-not-taken-a-turn',
    ]) {
      ok({ target: { kind } });
    }
    ok({
      rolls: [{ category: 'abilityCheck' }],
      target: { kind: 'record-target', quote: 'against the target' },
    });
    reject(
      { rolls: [{ category: 'abilityCheck' }], target: { kind: 'self' } },
      /quote is required/,
    );
    reject({ target: { kind: 'friend' } }, /kind must be one of/);
    // 5 purposeQuote
    ok(scope({ purposeQuote: 'made to hide' }));
    reject(scope({ purposeQuote: '' }), /purposeQuote/);
    // 6 occurrence
    for (const kind of ['next', 'first', 'repeat-save']) {
      ok(scope({ occurrence: { kind, quote: 'q' } }));
    }
    reject(scope({ occurrence: { kind: 'last', quote: 'q' } }), /kind/);
    reject(scope({ occurrence: { kind: 'next' } }), /quote/);
    // 7 gates
    ok({
      gates: [
        { kind: 'on-hit', quote: 'q' },
        { kind: 'within-distance', quote: 'q', feet: 5 },
        { kind: 'quoted', quote: 'q' },
      ],
    });
    reject({ gates: [{ kind: 'beyond-distance', quote: 'q' }] }, /feet/);
    reject({ gates: [{ kind: 'on-hit', quote: 'q', feet: 5 }] }, /distance/);
    reject({ gates: [{ kind: 'maybe', quote: 'q' }] }, /kind must be/);
    // 8 activation
    ok({ activation: { kind: 'reaction', quote: 'q' } });
    reject({ activation: { kind: 'always', quote: 'q' } }, /kind must be/);
    reject({ activation: { kind: 'elective' } }, /quote/);
    // 9 suspensions + startsAfterQuote
    ok({ suspensions: [{ quote: 'unless' }] });
    reject({ suspensions: [] }, /non-empty/);
    reject({ suspensions: [{ quote: 'q', extra: 1 }] }, /unsupported key/);
    ok({ window: { kind: 'while', quote: 'q', startsAfterQuote: 'after' } });
    reject(
      { window: { kind: 'while', quote: 'q', startsAfterQuote: '' } },
      /startsAfterQuote/,
    );
    // 10 exclusions
    ok({ exclusions: [{ quote: 'other' }] });
    reject({ exclusions: [{}] }, /quote/);
    // 11 optionQuote
    ok({ binding: { optionQuote: 'Blinding Sickness' } });
    reject({ binding: { optionQuote: '' } }, /optionQuote/);
    reject(
      { binding: { choiceOptionId: 'a', optionQuote: 'b' } },
      /no choiceOptionId/,
    );
  });

  it('schema round eshyra-o5pb.4.8: each addition has a positive and a negative case', () => {
    const ok = (over: Record<string, unknown>) =>
      validateRollModifierValue(effect(over), 'e');
    const scope = (extra: Record<string, unknown>) => ({
      rolls: [{ category: 'attack', ...extra }],
    });
    ok({ gates: [{ kind: 'within-line-of-sight', quote: 'q' }] });
    reject(
      { gates: [{ kind: 'within-line-of-sight', quote: 'q', feet: 5 }] },
      /distance/,
    );
    ok(scope({ instrumentQuote: 'with this weapon' }));
    reject(scope({ instrumentQuote: '' }), /instrumentQuote/);
    ok({ holder: 'any-roller' });
    reject({ holder: 'any-one' }, /holder must be one of/);
    ok({ rolls: [{ category: 'abilityCheck', chosenAbilityQuote: 'q' }] });
    reject(
      {
        rolls: [
          {
            category: 'abilityCheck',
            ability: ['wisdom'],
            chosenAbilityQuote: 'q',
          },
        ],
      },
      /exclusive with ability/,
    );
    ok({ target: { kind: 'quoted', quote: 'q', reverseQuote: 'r' } });
    reject(
      { target: { kind: 'quoted', quote: 'q', reverseQuote: '' } },
      /reverseQuote/,
    );
    ok(scope({ occurrence: { kind: 'reroll', quote: 'q' } }));
    reject(scope({ occurrence: { kind: 'rerolls', quote: 'q' } }), /kind/);
    const quotes = rollModifierQuotes(
      effect({
        rolls: [
          {
            category: 'attack',
            instrumentQuote: 'iq',
            chosenAbilityQuote: 'cq',
          },
        ],
        target: { kind: 'quoted', quote: 'tq', reverseQuote: 'rq' },
      }) as unknown as ModifierCensusRow['value'],
    ).map((q) => q.quote);
    expect(quotes).toEqual(expect.arrayContaining(['iq', 'cq', 'rq']));
  });

  it('walks every new quote field verbatim-checkable', () => {
    const v = effect({
      mode: 'chosen',
      modeQuote: 'm',
      holderQualifier: { attackClass: 'opportunity', quote: 'hq' },
      area: {
        shape: 'radius',
        feet: 10,
        quote: 'aq',
        upgrades: [{ feet: 30, quote: 'uq' }],
      },
      rolls: [
        {
          category: 'attack',
          purposeQuote: 'pq',
          occurrence: { kind: 'next', quote: 'oq' },
        },
      ],
      gates: [{ kind: 'on-hit', quote: 'gq' }],
      activation: { kind: 'elective', quote: 'acq' },
      suspensions: [{ quote: 'sq' }],
      exclusions: [{ quote: 'eq' }],
      window: { kind: 'while', quote: 'wq', startsAfterQuote: 'saq' },
      binding: { optionQuote: 'bq' },
    }) as unknown as ModifierCensusRow['value'];
    expect(rollModifierQuotes(v).map((q) => q.quote)).toEqual(
      expect.arrayContaining([
        'm',
        'hq',
        'aq',
        'uq',
        'pq',
        'oq',
        'gq',
        'acq',
        'sq',
        'eq',
        'wq',
        'saq',
        'bq',
      ]),
    );
  });
});

describe('modifier census table validation', () => {
  it('accepts a well-formed row and validates the shipped tables', () => {
    validateModifierCensus([row()]);
    validateModifierCensus(MODIFIER_CENSUS);
  });

  it('requires every quote to be a verbatim substring of the row sourceText', () => {
    expect(() =>
      validateModifierCensus([
        row({
          value: value({
            window: { kind: 'while', quote: 'while it is surprised' },
          }),
        }),
      ]),
    ).toThrow(/window\.quote is not a verbatim substring/);
    expect(() =>
      validateModifierCensus([
        row({
          value: value({
            holder: 'quoted',
            holderQuote: 'the ankheg or its allies',
          }),
        }),
      ]),
    ).toThrow(/holderQuote is not a verbatim substring/);
    expect(() =>
      validateModifierCensus([
        row({
          value: value({
            rolls: [{ category: 'attack', againstQuotes: ['a goblin'] }],
          }),
        }),
      ]),
    ).toThrow(/againstQuotes\[0\] is not a verbatim substring/);
    expect(() =>
      validateModifierCensus([
        row({ value: value({ target: { kind: 'quoted', quote: 'nope' } }) }),
      ]),
    ).toThrow(/target\.quote is not a verbatim substring/);
  });

  it('rejects malformed rows, unrecorded deciders, unexplained high ambiguity, duplicates and disorder', () => {
    expect(() => validateModifierCensus([row({ recordKey: '' })])).toThrow(
      /empty recordKey/,
    );
    expect(() => validateModifierCensus([row({ path: '/traits/0' })])).toThrow(
      /ending in \/mechanics/,
    );
    expect(() => validateModifierCensus([row({ ordinal: -1 })])).toThrow(
      /ordinal/,
    );
    expect(() => validateModifierCensus([row({ sourceText: ' x ' })])).toThrow(
      /trimmed/,
    );
    expect(() => validateModifierCensus([row({ decidedBy: '' })])).toThrow(
      /decidedBy/,
    );
    expect(() => validateModifierCensus([row({ ambiguity: 'high' })])).toThrow(
      /basis/,
    );
    validateModifierCensus([row({ ambiguity: 'high', basis: 'two readings' })]);
    expect(() => validateModifierCensus([row(), row()])).toThrow(/duplicate/);
    expect(() =>
      validateModifierCensus([row({ ordinal: 1 }), row({ ordinal: 0 })]),
    ).toThrow(/not sorted/);
    expect(() => validateModifierCensus([row({ ordinal: 1 })])).toThrow(
      /ordinals must run 0\.\.n-1/,
    );
  });
});

describe('applyModifierCensus: census-defined, fail-closed importer stage', () => {
  it('returns the very same records for an empty census when nothing is demanded', () => {
    const records = [
      creature([{ kind: 'attackRollModifier', mode: 'advantage' }]),
    ];
    const out = applyModifierCensus(records, [], {
      requireCompleteCensus: true,
    });
    expect(out[0]).toBe(records[0]);
  });

  it('drops emitter-written modifier entries and emits the rows in ordinal order, keeping other effects', () => {
    const legacy = { kind: 'attackRollModifier', mode: 'advantage' };
    const other = { kind: 'damageResistance', types: ['fire'] };
    const applied = applyModifierCensus(
      [creature([legacy, other])],
      [
        row(),
        row({
          ordinal: 1,
          value: value({ mode: 'disadvantage', target: undefined }),
          sourceText: SOURCE,
        }),
      ],
    );
    expect(
      ((applied[0] as RulesRecord).data as { traits: unknown[] }).traits,
    ).toEqual([
      expect.objectContaining({
        mechanics: {
          effects: [
            other,
            modifierEffectOf(row()),
            modifierEffectOf(
              row({
                ordinal: 1,
                value: value({ mode: 'disadvantage', target: undefined }),
              }),
            ),
          ],
        },
      }),
    ]);
    expect(JSON.stringify(applied[0]?.data)).not.toContain(
      'attackRollModifier',
    );
  });

  it('does not treat a numeric bonus as a modifier entry', () => {
    const bonus = {
      kind: 'rollModifier',
      amount: 1,
      appliesTo: 'saving throws',
    };
    const out = applyModifierCensus([creature([bonus])], [], {
      requireEveryModifierCovered: true,
    });
    expect(JSON.stringify(out[0]?.data)).toContain('"amount":1');
  });

  it('keeps the magic-item id on the emitted effect', () => {
    const effect = modifierEffectOf(row({ value: value({ id: 'keep-me' }) }));
    expect(effect.id).toBe('keep-me');
    expect(effect.kind).toBe('rollModifier');
  });

  it('fails closed on an absent owner, unquoted source, or missing record', () => {
    expect(() =>
      applyModifierCensus(
        [creature()],
        [row({ path: '/traits/5/mechanics' })],
        { requireCompleteCensus: true },
      ),
    ).toThrow(/owning object the record does not have/);
    // Reduced fixture imports skip rows whose owner is absent.
    applyModifierCensus([creature()], [row({ path: '/traits/5/mechanics' })]);
    expect(() =>
      applyModifierCensus(
        [creature()],
        [
          row({
            sourceText: 'Not printed anywhere.',
            value: value({ target: undefined, window: undefined }),
          }),
        ],
        { requireCompleteCensus: true },
      ),
    ).toThrow(/not a verbatim substring of the owning prose/);
    // A reduced fixture that lacks the printed sentence skips the row.
    expect(
      JSON.stringify(
        applyModifierCensus(
          [creature()],
          [
            row({
              sourceText: 'Not printed anywhere.',
              value: value({ target: undefined, window: undefined }),
            }),
          ],
        )[0]?.data,
      ),
    ).not.toContain('rollModifier');
    expect(() =>
      applyModifierCensus([], [row()], { requireCompleteCensus: true }),
    ).toThrow(/record was not emitted/);
  });

  it('can demand a row for every emitted modifier entry', () => {
    const records = [
      creature([{ kind: 'savingThrowModifier', mode: 'advantage' }]),
    ];
    applyModifierCensus(records, []);
    expect(() =>
      applyModifierCensus(records, [], { requireEveryModifierCovered: true }),
    ).toThrow(/modifier census has no row/);
  });
});

describe('modifier census audit parity', () => {
  const index = new ModifierCensusIndex([row()]);

  it('is clean when the pack carries exactly the row effect', () => {
    const applied = applyModifierCensus(
      [creature()],
      [row()],
    )[0] as RulesRecord;
    expect(checkRecordAgainstModifierCensus(applied, index)).toEqual([]);
  });

  it('flags a drifted effect and a quote the prose no longer contains', () => {
    const drifted = creature([
      { ...modifierEffectOf(row()), mode: 'disadvantage' },
    ]);
    expect(
      checkRecordAgainstModifierCensus(drifted, index).map((p) => p.code),
    ).toEqual(['effect-mismatch']);
    const reworded = applyModifierCensus(
      [creature()],
      [row()],
    )[0] as RulesRecord;
    const traits = (reworded.data as { traits: { text: string }[] }).traits;
    traits[0] = { text: 'Other.' };
    expect(
      checkRecordAgainstModifierCensus(reworded, index, {
        requireCompleteCensus: true,
      }).map((p) => p.code),
    ).toContain('quote-not-verbatim');
  });

  it('runs through auditSrdStructure on a fixture pack, with reverse membership', () => {
    const applied = applyModifierCensus(
      [creature()],
      [row()],
    )[0] as RulesRecord;
    const pack = { meta: {}, records: [applied] } as unknown as RulesPack;
    const modifierFindings = (p: RulesPack) =>
      auditSrdStructure(p, {
        modifierCensus: index,
        requireCompleteModifierCensus: true,
      }).filter((f) => f.category === 'modifier-census');
    expect(modifierFindings(pack)).toEqual([]);
    expect(
      modifierFindings({ meta: {}, records: [] } as unknown as RulesPack),
    ).toHaveLength(1);
  });

  it('finds nothing on the committed pack against the committed census, with full coverage', () => {
    const pack = loadRulesPackFromDirectory(PACK_DIR);
    expect(
      auditSrdStructure(pack).filter((f) => f.category === 'modifier-census'),
    ).toEqual([]);
  });
});

describe('committed modifier census invariants', () => {
  it('is non-empty and every row is decided, quoted verbatim and explained when high', () => {
    expect(MODIFIER_CENSUS.length).toBeGreaterThan(0);
    for (const census of [
      CREATURE_MODIFIER_CENSUS,
      SPELL_MODIFIER_CENSUS,
      ITEM_MODIFIER_CENSUS,
      FEATURE_MODIFIER_CENSUS,
    ]) {
      expect(census.length).toBeGreaterThan(0);
    }
    for (const r of MODIFIER_CENSUS) {
      const id = `${r.recordKey} ${r.path} ${r.ordinal}`;
      expect(r.decidedBy.trim(), id).not.toBe('');
      for (const { quote } of rollModifierQuotes(r.value)) {
        expect(r.sourceText, id).toContain(quote);
      }
      if (r.ambiguity === 'high') {
        expect((r.basis ?? '').trim(), id).not.toBe('');
      }
    }
  });

  it('every row quotes prose that the committed pack carries', () => {
    const pack = loadRulesPackFromDirectory(PACK_DIR);
    const index = new ModifierCensusIndex(MODIFIER_CENSUS);
    const problems = pack.records.flatMap((record) =>
      checkRecordAgainstModifierCensus(record, index, {
        requireCompleteCensus: true,
        requireEveryModifierCovered: true,
      }),
    );
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// eshyra-o5pb.4.10: machinery repairs R1-R5 from Sol's final review of PR #757
// ---------------------------------------------------------------------------

const eff = (over: Record<string, unknown> = {}) => ({
  kind: 'rollModifier',
  ...value(),
  ...over,
});
const okValue = (over: Record<string, unknown>) =>
  validateRollModifierValue(eff(over), 'e');
const rejectValue = (over: Record<string, unknown>, message: RegExp) =>
  expect(() => validateRollModifierValue(eff(over), 'e')).toThrow(message);

describe('R1(a): owners are any record kind whose prose the pack carries', () => {
  const lucky = 'You have disadvantage on attacks beyond 30 feet of the charm.';
  const luckyRow = (over: Partial<ModifierCensusRow> = {}) =>
    row({
      sourceText: lucky,
      value: value({
        mode: 'disadvantage',
        target: undefined,
        window: undefined,
        gates: [{ kind: 'beyond-distance', feet: 30, quote: 'beyond 30 feet' }],
      }),
      ...over,
    });
  const record = (kind: string, key: string, data: Record<string, unknown>) =>
    ({
      systemId: 'dnd5e-srd',
      kind,
      key,
      name: key,
      data,
    }) as unknown as RulesRecord;
  const effectsOf = (r: RulesRecord, pointer: string[]): unknown => {
    let node: unknown = r.data;
    for (const segment of pointer) {
      node = (node as Record<string, unknown>)[segment];
    }
    return node;
  };

  it('creates mechanics.effects on a rule record and quotes its `text`', () => {
    const rule = record('rule', 'rule:madness', {
      text: `Pre. ${lucky} Post.`,
    });
    const [applied] = applyModifierCensus(
      [rule],
      [luckyRow({ recordKey: 'rule:madness', path: '/mechanics' })],
      { requireCompleteCensus: true, requireEveryModifierCovered: true },
    );
    expect(effectsOf(applied as RulesRecord, ['mechanics', 'effects'])).toEqual(
      [modifierEffectOf(luckyRow())],
    );
    expect(rule.data).toEqual({ text: `Pre. ${lucky} Post.` });
  });

  it('binds a table result to its own cell with proseAt, creating the table site', () => {
    const table = record('table', 'table:long-term-madness', {
      columns: ['d100', 'Effect'],
      rows: [
        ['01-10', 'Something else.'],
        ['46-55', lucky],
      ],
    });
    const cell = luckyRow({
      recordKey: 'table:long-term-madness',
      path: '/mechanics',
      proseAt: '/rows/1/1',
    });
    const [applied] = applyModifierCensus([table], [cell], {
      requireCompleteCensus: true,
    });
    expect(effectsOf(applied as RulesRecord, ['mechanics', 'effects'])).toEqual(
      [modifierEffectOf(cell)],
    );
    // Binding to the wrong cell fails closed: the quote is not in it.
    expect(() =>
      applyModifierCensus([table], [{ ...cell, proseAt: '/rows/0/1' }], {
        requireCompleteCensus: true,
      }),
    ).toThrow(/not a verbatim substring of the owning prose/);
    expect(() =>
      applyModifierCensus([table], [{ ...cell, proseAt: '/rows/9/1' }], {
        requireCompleteCensus: true,
      }),
    ).toThrow(/not a verbatim substring/);
    // Without proseAt a table owner has no carried prose to quote.
    expect(() =>
      applyModifierCensus([table], [{ ...cell, proseAt: undefined }], {
        requireCompleteCensus: true,
      }),
    ).toThrow(/not a verbatim substring/);
  });

  it('applies an equipment description and a nested /mechanics/levels/N site', () => {
    const lance = record('equipment', 'equipment:lance', {
      description: `Lance. ${lucky}`,
    });
    const [a] = applyModifierCensus(
      [lance],
      [luckyRow({ recordKey: 'equipment:lance', path: '/mechanics' })],
      { requireCompleteCensus: true },
    );
    expect(effectsOf(a as RulesRecord, ['mechanics', 'effects'])).toHaveLength(
      1,
    );
    const condition = record('condition', 'condition:test', {
      description: `Levels. ${lucky}`,
      mechanics: { levels: [{ level: 1 }, { level: 2, effects: [] }] },
    });
    const nested = luckyRow({
      recordKey: 'condition:test',
      path: '/mechanics/levels/1',
    });
    const [b] = applyModifierCensus([condition], [nested], {
      requireCompleteCensus: true,
      requireEveryModifierCovered: true,
    });
    expect(
      effectsOf(b as RulesRecord, ['mechanics', 'levels', '1', 'effects']),
    ).toEqual([modifierEffectOf(nested)]);
    // A nested site must already exist; only the mechanics object is created.
    expect(() =>
      applyModifierCensus(
        [condition],
        [{ ...nested, path: '/mechanics/levels/7' }],
        { requireCompleteCensus: true },
      ),
    ).toThrow(/owning object the record does not have/);
  });

  it('rejects malformed site and proseAt pointers', () => {
    expect(() => validateModifierCensus([row({ path: '/rows/1/1' })])).toThrow(
      /ending in \/mechanics/,
    );
    expect(() => validateModifierCensus([row({ proseAt: 'rows/1' })])).toThrow(
      /proseAt/,
    );
    validateModifierCensus([row({ path: '/mechanics/levels/1' })]);
  });
});

describe('R1(b): mode suppress', () => {
  it('validates positive and negative cases and walks the quote', () => {
    okValue({
      mode: 'suppress',
      suppresses: ['advantage'],
      suppressQuote: 'No attack roll has advantage against you',
      holder: 'attackers-against-holder',
      target: undefined,
    });
    okValue({
      mode: 'suppress',
      suppresses: ['advantage', 'disadvantage'],
      suppressQuote: 'q',
    });
    rejectValue(
      { mode: 'suppress', suppressQuote: 'q' },
      /suppresses is required/,
    );
    rejectValue(
      { mode: 'suppress', suppresses: ['advantage'] },
      /suppressQuote/,
    );
    rejectValue(
      { mode: 'suppress', suppresses: ['luck'], suppressQuote: 'q' },
      /suppresses\[0\] must be one of/,
    );
    rejectValue(
      {
        mode: 'suppress',
        suppresses: ['advantage', 'advantage'],
        suppressQuote: 'q',
      },
      /repeats/,
    );
    rejectValue(
      { suppresses: ['advantage'], suppressQuote: 'q' },
      /only valid on mode "suppress"/,
    );
    expect(
      rollModifierQuotes(
        eff({
          mode: 'suppress',
          suppresses: ['advantage'],
          suppressQuote: 'sq',
        }) as unknown as ModifierCensusRow['value'],
      ).map((q) => q.quote),
    ).toContain('sq');
  });

  it('is a modifier representation, so a legacy suppress entry needs a row', () => {
    const legacy = creature([{ kind: 'x', mode: 'suppress' }]);
    expect(() =>
      applyModifierCensus([legacy], [], { requireEveryModifierCovered: true }),
    ).toThrow(/modifier census has no row/);
  });

  it('fails when the suppress quote is not in the sourceText', () => {
    expect(() =>
      validateModifierCensus([
        row({
          value: value({
            mode: 'suppress',
            suppresses: ['advantage'],
            suppressQuote: 'never printed',
          }),
        }),
      ]),
    ).toThrow(/suppressQuote is not a verbatim substring/);
  });
});

describe('R1(c) and R4: bindings resolve against the owning record', () => {
  const fighter = {
    systemId: 'dnd5e-srd',
    kind: 'feature',
    key: 'feature:fighter:fighting-style',
    name: 'Fighting Style',
    data: {
      description: 'Choose a style.',
      choices: [
        {
          id: 'fighting-style',
          options: [{ id: 'fighting-style:protection' }],
        },
      ],
    },
  } as unknown as RulesRecord;
  const SRC = 'You can choose a second style, such as Protection.';
  const champion = (choices: unknown, mechanics?: unknown) =>
    ({
      systemId: 'dnd5e-srd',
      kind: 'feature',
      key: 'feature:champion:extra',
      name: 'Extra',
      data: {
        description: SRC,
        ...(choices === undefined ? {} : { choices }),
        ...(mechanics === undefined ? {} : { mechanics }),
      },
    }) as unknown as RulesRecord;
  const bound = (binding: Record<string, unknown>) =>
    row({
      recordKey: 'feature:champion:extra',
      path: '/mechanics',
      sourceText: SRC,
      value: value({ target: undefined, window: undefined, binding }),
    });
  const strict = { requireCompleteCensus: true } as const;

  it('validates choiceRef shape: positive, closed keys, exclusivity', () => {
    const ref = { recordKey: 'feature:fighter:fighting-style', optionId: 'o' };
    okValue({ binding: { choiceRef: ref } });
    rejectValue({ binding: { choiceRef: { recordKey: 'a' } } }, /optionId/);
    rejectValue(
      { binding: { choiceRef: { ...ref, extra: 1 } } },
      /unsupported key/,
    );
    rejectValue(
      { binding: { choiceRef: ref, choiceOptionId: 'x' } },
      /exclusive/,
    );
    rejectValue({ binding: { choiceRef: ref, optionQuote: 'x' } }, /exclusive/);
  });

  it('resolves choiceRef into another record; a missing or moved option fails', () => {
    const r = bound({
      choiceRef: {
        recordKey: 'feature:fighter:fighting-style',
        optionId: 'fighting-style:protection',
      },
    });
    const ok = applyModifierCensus([fighter, champion(undefined)], [r], strict);
    expect(ok).toHaveLength(2);
    // The option moved out of the referenced record's choices.
    const moved = {
      ...fighter,
      data: {
        description: 'x',
        choices: [
          { id: 'fighting-style', options: [{ id: 'fighting-style:defense' }] },
        ],
      },
    } as unknown as RulesRecord;
    expect(() =>
      applyModifierCensus([moved, champion(undefined)], [r], strict),
    ).toThrow(/choiceRef .* names no typed choice option/);
    // The referenced record is absent from the import.
    expect(() =>
      applyModifierCensus(
        [champion(undefined)],
        [bound({ choiceRef: { recordKey: 'feature:gone:x', optionId: 'o' } })],
        strict,
      ),
    ).toThrow(/choiceRef/);
  });

  it('resolves choiceOptionId against the owner choices; missing and moved options fail', () => {
    const choices = [{ id: 'c', options: [{ id: 'opt-a' }] }];
    const r = bound({ choiceOptionId: 'opt-a' });
    applyModifierCensus([champion(choices)], [r], strict);
    expect(() =>
      applyModifierCensus([champion(undefined)], [r], strict),
    ).toThrow(/choiceOptionId "opt-a" names no typed choice option/);
    expect(() =>
      applyModifierCensus(
        [champion([{ id: 'c', options: [{ id: 'opt-b' }] }])],
        [r],
        strict,
      ),
    ).toThrow(/choiceOptionId "opt-a"/);
    // Reduced fixture imports are not strict.
    applyModifierCensus([champion(undefined)], [r]);
  });

  it('resolves stateId against the owning mechanics; a renamed state fails', () => {
    const r = bound({ stateId: 'active' });
    const machine = (id: string) => ({
      stateMachine: { states: [{ id: 'inactive' }, { id }] },
    });
    applyModifierCensus([champion(undefined, machine('active'))], [r], strict);
    expect(() =>
      applyModifierCensus(
        [champion(undefined, machine('absent'))],
        [r],
        strict,
      ),
    ).toThrow(/stateId "active" names no state/);
    expect(() =>
      applyModifierCensus([champion(undefined)], [r], strict),
    ).toThrow(/stateId "active"/);
    // The curse state surface also resolves.
    applyModifierCensus(
      [
        champion(undefined, {
          curse: { stateDefinitions: [{ id: 'active' }] },
        }),
      ],
      [r],
      strict,
    );
  });

  it('the audit judges the committed pack by the same resolution', () => {
    const pack = loadRulesPackFromDirectory(PACK_DIR);
    const byKey = new Map(pack.records.map((rec) => [rec.key, rec]));
    const boots = byKey.get('magic-item:boots-of-speed') as RulesRecord;
    const mutated = structuredClone(boots) as unknown as {
      data: { mechanics: { effects: { binding?: { stateId: string } }[] } };
    };
    const modifier = mutated.data.mechanics.effects.find(
      (e) => e.binding?.stateId === 'active',
    ) as { binding: { stateId: string } };
    modifier.binding.stateId = 'absent';
    const index = new ModifierCensusIndex(MODIFIER_CENSUS);
    const renamed = JSON.parse(JSON.stringify(boots)) as RulesRecord;
    // Renaming the TYPED state (not the effect) leaves the modifier pointing nowhere.
    (
      renamed.data as {
        mechanics: { stateMachine: { states: { id: string }[] } };
      }
    ).mechanics.stateMachine.states.forEach((s) => {
      if (s.id === 'active') s.id = 'running';
    });
    expect(
      checkRecordAgainstModifierCensus(renamed, index, {
        requireCompleteCensus: true,
        recordLookup: (k) => byKey.get(k),
      }).map((p) => p.code),
    ).toContain('binding-unresolved');
    expect(
      checkRecordAgainstModifierCensus(boots, index, {
        requireCompleteCensus: true,
        recordLookup: (k) => byKey.get(k),
      }),
    ).toEqual([]);
  });

  it('keeps the committed unresolved-binding list exact and fails on a stale entry', () => {
    expect(PENDING_STAGE2_UNRESOLVED_BINDINGS).toEqual([
      { recordKey: 'action:help', path: '/mechanics', ordinal: 0 },
      { recordKey: 'action:help', path: '/mechanics', ordinal: 1 },
    ]);
    const r = bound({ choiceOptionId: 'opt-a' });
    const choices = [{ id: 'c', options: [{ id: 'opt-a' }] }];
    const stale = [
      { recordKey: 'feature:champion:extra', path: '/mechanics', ordinal: 0 },
    ];
    expect(() =>
      applyModifierCensus([champion(choices)], [r], {
        ...strict,
        pendingBindings: stale,
      }),
    ).toThrow(
      /listed as an unresolved binding pending stage 2 but its binding resolves/,
    );
    // A listed entry that really is unresolved is tolerated.
    applyModifierCensus([champion(undefined)], [r], {
      ...strict,
      pendingBindings: stale,
    });
  });
});

describe('R2: the strict check scans every mechanics tree recursively', () => {
  const nested = (effects: unknown[], extra: Record<string, unknown> = {}) =>
    ({
      systemId: 'dnd5e-srd',
      kind: 'condition',
      key: 'condition:test',
      name: 'Test',
      data: { description: 'd', mechanics: { effects, ...extra } },
    }) as unknown as RulesRecord;
  const strictAll = {
    requireCompleteCensus: true,
    requireEveryModifierCovered: true,
    pendingNested: [],
  } as const;
  const problems = (
    record: RulesRecord,
    pendingNested = strictAll.pendingNested,
  ) =>
    checkRecordAgainstModifierCensus(record, new ModifierCensusIndex([]), {
      ...strictAll,
      pendingNested,
    });

  it.each([
    [
      'levels',
      {
        levels: [
          {
            level: 1,
            effects: [{ kind: 'attackRollModifier', mode: 'disadvantage' }],
          },
        ],
      },
      '/mechanics/levels/0/effects/0',
    ],
    [
      'kind advantage',
      { levels: [{ effects: [{ kind: 'advantage' }] }] },
      '/mechanics/levels/0/effects/0',
    ],
    ['chosen mode', { x: { y: { mode: 'chosen' } } }, '/mechanics/x/y'],
    [
      'legacy benefit',
      { effects: [{ kind: 'k', benefit: { mode: 'advantage' } }] },
      '/mechanics/effects/0/benefit',
    ],
    [
      'legacy string',
      { effects: [{ kind: 'k', glassOrCrystalSaveMode: 'disadvantage' }] },
      '/mechanics/effects/0/glassOrCrystalSaveMode',
    ],
    [
      'legacy sentence',
      {
        effects: [
          { kind: 'k', failedSaveEffect: 'You have disadvantage on checks.' },
        ],
      },
      '/mechanics/effects/0/failedSaveEffect',
    ],
  ])(
    'flags a %s representation outside the census',
    (_name, mechanics, pointer) => {
      const found = problems({
        ...nested([]),
        data: { description: 'd', mechanics },
      } as unknown as RulesRecord);
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({
        code: 'effect-without-row',
        path: pointer,
      });
    },
  );

  it('does not flag a non-modifier payload, a numeric bonus or a legacy key without the words', () => {
    expect(
      problems(
        nested([
          { kind: 'rollModifier', amount: 1 },
          { kind: 'k', failedSaveEffect: 'You are blinded.' },
        ]),
      ),
    ).toEqual([]);
  });

  it('allowlists exactly the named entries and fails on a stale entry', () => {
    const record = nested([], {
      levels: [{ effects: [{ kind: 'a', mode: 'disadvantage' }] }],
    });
    const entry = {
      recordKey: 'condition:test',
      path: '/mechanics/levels/0/effects/0',
    };
    expect(problems(record, [entry])).toEqual([]);
    expect(
      problems(record, [
        { ...entry, path: '/mechanics/levels/1/effects/0' },
      ]).map((p) => p.code),
    ).toEqual(['effect-without-row', 'pending-entry-stale']);
    // Once the representation is gone the entry fails as stale.
    expect(problems(nested([]), [entry]).map((p) => p.code)).toEqual([
      'pending-entry-stale',
    ]);
    // A record the import never emits fails the whole import.
    expect(() =>
      applyModifierCensus([nested([])], [], {
        ...strictAll,
        pendingNested: [{ recordKey: 'condition:gone', path: '/mechanics/x' }],
      }),
    ).toThrow(
      /listed as a nested modifier pending stage 2 but the record was not emitted/,
    );
  });

  it('does not double-count a census-owned entry, but flags a nested one beside it', () => {
    const owned = applyModifierCensus(
      [creature()],
      [row()],
      strictAll,
    )[0] as RulesRecord;
    expect(
      checkRecordAgainstModifierCensus(
        owned,
        new ModifierCensusIndex([row()]),
        strictAll,
      ),
    ).toEqual([]);
    const withNested = structuredClone(owned) as unknown as {
      data: { traits: { mechanics: { effects: unknown[] } }[] };
    };
    withNested.data.traits[0]?.mechanics.effects.push({
      kind: 'x',
      tradeoff: { mode: 'advantage' },
    });
    expect(
      checkRecordAgainstModifierCensus(
        withNested as unknown as RulesRecord,
        new ModifierCensusIndex([row()]),
        strictAll,
      ).map((p) => p.path),
    ).toEqual(['/traits/0/mechanics/effects/1/tradeoff']);
  });

  it('pins the exact legacy nested representations the committed pack still carries', () => {
    expect(PENDING_STAGE2_NESTED_MODIFIERS).toEqual([
      {
        recordKey: 'condition:exhaustion',
        path: '/mechanics/levels/0/effects/0',
      },
      {
        recordKey: 'condition:exhaustion',
        path: '/mechanics/levels/2/effects/0',
      },
      {
        recordKey: 'condition:exhaustion',
        path: '/mechanics/levels/2/effects/1',
      },
      {
        recordKey: 'creature:berserker',
        path: '/traits/0/mechanics/effects/0/benefit',
      },
      {
        recordKey: 'creature:berserker',
        path: '/traits/0/mechanics/effects/0/tradeoff',
      },
      {
        recordKey: 'creature:minotaur',
        path: '/traits/2/mechanics/effects/0/benefit',
      },
      {
        recordKey: 'creature:minotaur',
        path: '/traits/2/mechanics/effects/0/tradeoff',
      },
      {
        recordKey: 'magic-item:horn-of-blasting',
        path: '/mechanics/effects/0/glassOrCrystalSaveMode',
      },
      {
        recordKey: 'magic-item:staff-of-withering',
        path: '/mechanics/effects/0/failedSaveEffect',
      },
    ]);
  });

  it('with the allowlist removed, the committed pack fails on exactly those entries', () => {
    const pack = loadRulesPackFromDirectory(PACK_DIR);
    const found = auditSrdStructure(pack, {
      modifierCensus: new ModifierCensusIndex(MODIFIER_CENSUS),
      requireCompleteModifierCensus: true,
    }).filter((f) => f.category === 'modifier-census');
    // The default allowlist still applies in the audit; the finding set is empty.
    expect(found).toEqual([]);
    const index = new ModifierCensusIndex(MODIFIER_CENSUS);
    const flagged = pack.records.flatMap((record) =>
      checkRecordAgainstModifierCensus(record, index, {
        requireCompleteCensus: true,
        requireEveryModifierCovered: true,
        pendingNested: [],
        pendingBindings: PENDING_STAGE2_UNRESOLVED_BINDINGS,
        recordLookup: (k) => pack.records.find((r) => r.key === k),
      }).map((p) => ({ recordKey: record.key, path: p.path })),
    );
    expect(flagged).toEqual(PENDING_STAGE2_NESTED_MODIFIERS);
  });
});

describe('R3: membership and row-loss evidence', () => {
  const helpRows = MODIFIER_CENSUS.filter((r) => r.recordKey === 'action:help');
  const helpManifest = MODIFIER_CENSUS_MANIFEST.filter(
    (m) => m.recordKey === 'action:help',
  );
  const helpRecord = (): RulesRecord => {
    const pack = loadRulesPackFromDirectory(PACK_DIR);
    return pack.records.find((r) => r.key === 'action:help') as RulesRecord;
  };
  const strict = {
    requireCompleteCensus: true,
    requireEveryModifierCovered: true,
    pendingBindings: PENDING_STAGE2_UNRESOLVED_BINDINGS,
    pendingNested: [],
  } as const;

  it('the committed manifest records the two Help rows and their emitter input count', () => {
    expect(helpRows).toHaveLength(2);
    expect(helpManifest).toEqual([
      // The curated emitters no longer write Help entries: the census alone does.
      { recordKey: 'action:help', path: '/mechanics', rows: 2, inputs: 0 },
    ]);
  });

  it('an owner with two rows reduced to one fails (terminal row loss, gapless ordinals)', () => {
    const reduced = helpRows.slice(0, 1);
    // The reduced table is itself valid: ordinals are gapless.
    validateModifierCensus(reduced);
    expect(() =>
      assertModifierCensusMatchesManifest(reduced, helpManifest),
    ).toThrow(/has 1 census row\(s\), the manifest records 2/);
    // The strict apply path refuses it too, before replacing the input entries.
    expect(() =>
      applyModifierCensus([helpRecord()], reduced, {
        ...strict,
        manifest: helpManifest,
      }),
    ).toThrow(/disagrees with its committed manifest/);
    // Deleting a whole owner, or adding an unmanifested one, also fails.
    expect(() => assertModifierCensusMatchesManifest([], helpManifest)).toThrow(
      /0 census row/,
    );
    expect(() => assertModifierCensusMatchesManifest(helpRows, [])).toThrow(
      /no manifest entry/,
    );
  });

  it('the committed manifest carries real emitter evidence, not zeros throughout', () => {
    expect(MODIFIER_CENSUS_MANIFEST.some((m) => m.inputs > 0)).toBe(true);
  });

  it('the committed rows match the committed manifest exactly', () => {
    assertModifierCensusMatchesManifest(
      MODIFIER_CENSUS,
      MODIFIER_CENSUS_MANIFEST,
    );
    expect(MODIFIER_CENSUS_MANIFEST.reduce((n, m) => n + m.rows, 0)).toBe(
      MODIFIER_CENSUS.length,
    );
  });

  it('refuses to replace an owner whose emitter input count differs from the manifest', () => {
    const legacy = (n: number): RulesRecord => {
      const base = structuredClone(helpRecord()) as unknown as {
        data: { mechanics: { effects: unknown[] } };
      };
      base.data.mechanics.effects = Array.from({ length: n }, () => ({
        kind: 'abilityCheckModifier',
        mode: 'advantage',
      }));
      return base as unknown as RulesRecord;
    };
    // An owner whose emitters wrote two entries, recorded as such.
    const twoInputs = helpManifest.map((m) => ({ ...m, inputs: 2 }));
    applyModifierCensus([legacy(2)], helpRows, {
      ...strict,
      manifest: twoInputs,
    });
    // A third, undecided emitter entry (or a lost one) cannot be silently replaced.
    for (const n of [3, 1, 0]) {
      expect(() =>
        applyModifierCensus([legacy(n)], helpRows, {
          ...strict,
          manifest: twoInputs,
        }),
      ).toThrow(/before the census runs, the manifest records 2/);
    }
  });

  it('a row count that matches while an input is dropped still fails (membership)', () => {
    const records = [
      creature([{ kind: 'attackRollModifier', mode: 'advantage' }]),
    ];
    const manifest = [
      {
        recordKey: 'creature:test',
        path: '/traits/0/mechanics',
        rows: 1,
        inputs: 2,
      },
    ];
    expect(() =>
      applyModifierCensus(records, [row()], {
        requireCompleteCensus: true,
        manifest,
      }),
    ).toThrow(
      /carries 1 emitted modifier entry before the census runs, the manifest records 2/,
    );
  });
});

describe('R5: closed nested shapes', () => {
  const win = (duration: Record<string, unknown>) => ({
    window: { kind: 'duration', quote: 'q', duration },
  });

  it('rejects an extra key on every duration kind and accepts the legitimate keys', () => {
    okValue(win({ kind: 'instantaneous' }));
    okValue(win({ kind: 'special' }));
    okValue(win({ kind: 'until-dispelled', orTriggered: true }));
    okValue(
      win({
        kind: 'timed',
        amount: 1,
        unit: 'hour',
        upTo: true,
        concentration: true,
      }),
    );
    for (const duration of [
      {
        kind: 'timed',
        amount: 1,
        unit: 'hour',
        constraint: 'unprinted applicability',
      },
      { kind: 'instantaneous', constraint: 'x' },
      { kind: 'special', note: 'x' },
      { kind: 'until-dispelled', constraint: 'x' },
    ]) {
      rejectValue(win(duration), /has unsupported key/);
    }
    rejectValue(
      win({ kind: 'instantaneous', orTriggered: true }),
      /unsupported key|only valid/,
    );
  });

  it('keeps every other nested object closed', () => {
    rejectValue(
      { window: { kind: 'while', quote: 'q', extra: 1 } },
      /unsupported key/,
    );
    rejectValue({ target: { kind: 'any', extra: 1 } }, /unsupported key/);
    rejectValue({ binding: { stateId: 's', extra: 1 } }, /unsupported key/);
    rejectValue(
      { activation: { kind: 'elective', quote: 'q', extra: 1 } },
      /unsupported key/,
    );
    rejectValue(
      { gates: [{ kind: 'on-hit', quote: 'q', extra: 1 }] },
      /unsupported key/,
    );
    rejectValue(
      { holderQualifier: { attackClass: 'opportunity', quote: 'q', extra: 1 } },
      /unsupported key/,
    );
    rejectValue(
      { rolls: [{ category: 'attack', extra: 1 }] },
      /unsupported key/,
    );
    rejectValue(
      {
        rolls: [
          {
            category: 'attack',
            occurrence: { kind: 'next', quote: 'q', extra: 1 },
          },
        ],
      },
      /unsupported key/,
    );
  });
});

describe('new value fields: endsWhen, selectionQuote, instanceQuote', () => {
  it('validates positive and negative cases', () => {
    okValue({
      endsWhen: [
        { kind: 'on-successful-save', quote: 'succeeds on a saving throw' },
        { kind: 'quoted', quote: 'the performance stops' },
      ],
      selectionQuote: 'creatures of your choice within 30 feet',
      instanceQuote: 'the creature you aid',
    });
    rejectValue({ endsWhen: [] }, /non-empty array/);
    rejectValue(
      { endsWhen: [{ kind: 'on-death', quote: 'q' }] },
      /kind must be one of/,
    );
    rejectValue({ endsWhen: [{ kind: 'quoted' }] }, /quote/);
    rejectValue({ endsWhen: [{ kind: 'quoted', quote: '' }] }, /quote/);
    rejectValue(
      { endsWhen: [{ kind: 'quoted', quote: 'q', extra: 1 }] },
      /unsupported key/,
    );
    rejectValue({ endsWhen: 'x' }, /non-empty array/);
    rejectValue({ selectionQuote: '' }, /selectionQuote/);
    rejectValue({ selectionQuote: ' x ' }, /selectionQuote/);
    rejectValue({ instanceQuote: '' }, /instanceQuote/);
    rejectValue({ instanceQuote: 4 }, /instanceQuote/);
  });

  it('walks every new quote and requires each to be verbatim in the sourceText', () => {
    const v = eff({
      endsWhen: [
        { kind: 'quoted', quote: 'eq0' },
        { kind: 'on-successful-save', quote: 'eq1' },
      ],
      selectionQuote: 'sel',
      instanceQuote: 'inst',
    }) as unknown as ModifierCensusRow['value'];
    expect(rollModifierQuotes(v)).toEqual(
      expect.arrayContaining([
        { field: 'endsWhen[0].quote', quote: 'eq0' },
        { field: 'endsWhen[1].quote', quote: 'eq1' },
        { field: 'selectionQuote', quote: 'sel' },
        { field: 'instanceQuote', quote: 'inst' },
      ]),
    );
    const base = {
      endsWhen: [{ kind: 'quoted', quote: 'the creature succeeds' }],
      selectionQuote: 'of your choice',
      instanceQuote: 'a creature it is grappling',
    };
    const src = `${SOURCE} the creature succeeds, of your choice`;
    validateModifierCensus([row({ sourceText: src, value: value(base) })]);
    for (const [field, over] of [
      [
        'endsWhen\\[0\\]\\.quote',
        { endsWhen: [{ kind: 'quoted', quote: 'unprinted' }] },
      ],
      ['selectionQuote', { selectionQuote: 'unprinted' }],
      ['instanceQuote', { instanceQuote: 'unprinted' }],
    ] as const) {
      expect(() =>
        validateModifierCensus([
          row({ sourceText: src, value: value({ ...base, ...over }) }),
        ]),
      ).toThrow(new RegExp(`${field} is not a verbatim substring`));
    }
  });

  it('are deep-frozen once a row enters an index, and emitted into the effect', () => {
    const r = row({
      sourceText: `${SOURCE} the creature succeeds`,
      value: value({
        endsWhen: [{ kind: 'quoted', quote: 'the creature succeeds' }],
      }),
    });
    const index = new ModifierCensusIndex([r]);
    const stored = index.rowsAt('creature:test', '/traits/0/mechanics')[0];
    expect(Object.isFrozen(stored?.value.endsWhen)).toBe(true);
    expect(Object.isFrozen(stored?.value.endsWhen?.[0])).toBe(true);
    expect(modifierEffectOf(r).endsWhen).toEqual([
      { kind: 'quoted', quote: 'the creature succeeds' },
    ]);
  });
});

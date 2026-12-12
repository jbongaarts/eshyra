import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditSrdStructure,
  loadRulesPackFromDirectory,
} from '../src/internal.js';
import { validateRollModifierValue } from '../src/rules/kindSchemas.js';
import { CREATURE_MODIFIER_CENSUS } from '../src/rules/modifierCensus/creatures.js';
import { FEATURE_MODIFIER_CENSUS } from '../src/rules/modifierCensus/features.js';
import { MODIFIER_CENSUS } from '../src/rules/modifierCensus/index.js';
import { ITEM_MODIFIER_CENSUS } from '../src/rules/modifierCensus/items.js';
import { SPELL_MODIFIER_CENSUS } from '../src/rules/modifierCensus/spells.js';
import type { ModifierCensusRow } from '../src/rules/modifierCensus/types.js';
import {
  applyModifierCensus,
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

import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditSrdStructure,
  loadRulesPackFromDirectory,
} from '../src/internal.js';
import { validateRollModifierValue } from '../src/rules/kindSchemas.js';
import { MODIFIER_CENSUS } from '../src/rules/modifierCensus/index.js';
import type { ModifierCensusRow } from '../src/rules/modifierCensus/types.js';
import {
  applyModifierCensus,
  checkRecordAgainstModifierCensus,
  ModifierCensusIndex,
  modifierEffectOf,
  validateModifierCensus,
} from '../src/rules/modifierCensusCheck.js';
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
  index: 0,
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
    reject({ binding: {} }, /choiceOptionId or a stateId/);
    reject({ constraint: 'free text' }, /unsupported key "constraint"/);
    reject({ condition: 'free text' }, /unsupported key "condition"/);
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
    expect(() => validateModifierCensus([row({ index: -1 })])).toThrow(/index/);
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
      validateModifierCensus([row({ index: 1 }), row({ index: 0 })]),
    ).toThrow(/not sorted/);
  });
});

describe('applyModifierCensus: inert and fail-closed importer stage', () => {
  it('returns the very same records while the census is empty', () => {
    const records = [
      creature([{ kind: 'attackRollModifier', mode: 'advantage' }]),
    ];
    const out = applyModifierCensus(records, [], {
      requireCompleteCensus: true,
    });
    expect(out[0]).toBe(records[0]);
  });

  it('emits the typed effect from a row, replacing or appending', () => {
    const legacy = { kind: 'attackRollModifier', mode: 'advantage' };
    const replaced = applyModifierCensus([creature([legacy])], [row()]);
    expect(
      ((replaced[0] as RulesRecord).data as { traits: unknown[] }).traits,
    ).toEqual([
      expect.objectContaining({
        mechanics: { effects: [modifierEffectOf(row())] },
      }),
    ]);
    const appended = applyModifierCensus([creature()], [row()]);
    expect(JSON.stringify(appended[0]?.data)).toContain('"rollModifier"');
  });

  it('keeps the magic-item id on the emitted effect', () => {
    const effect = modifierEffectOf(row({ value: value({ id: 'keep-me' }) }));
    expect(effect.id).toBe('keep-me');
    expect(effect.kind).toBe('rollModifier');
  });

  it('fails closed on an absent owner, unquoted source, gap, or missing record', () => {
    expect(() =>
      applyModifierCensus(
        [creature()],
        [row({ path: '/traits/5/mechanics' })],
        {
          requireCompleteCensus: true,
        },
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
      ),
    ).toThrow(/not a verbatim substring of the owning prose/);
    expect(() =>
      applyModifierCensus([creature()], [row({ index: 2 })]),
    ).toThrow(/leaves a gap/);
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
      checkRecordAgainstModifierCensus(reworded, index).map((p) => p.code),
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

  it('finds nothing on the committed pack while the committed census is empty', () => {
    const pack = loadRulesPackFromDirectory(PACK_DIR);
    expect(
      auditSrdStructure(pack).filter((f) => f.category === 'modifier-census'),
    ).toEqual([]);
  });
});

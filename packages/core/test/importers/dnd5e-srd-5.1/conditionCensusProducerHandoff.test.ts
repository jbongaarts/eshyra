/**
 * Producer-to-resolution handoff of the condition-relation census (eshyra-rv4f,
 * S4). `buildPack` records the exact prose each producer read when it derived a
 * `mechanics.conditions` array (`ConditionProseWitness`) and hands that witness
 * to `applyConditionRelationCensus`. These tests run the REAL rewrite paths
 * (the embedded-table splice and option-scoped feature re-derivation) through
 * `buildPack` itself, so severing the `proseWitness` argument at the
 * resolution call falls back to reconstructing prose from the rewritten
 * records and the negative controls start to pass: they must fail then.
 *
 * Invariant protected: a census quote is admitted only if it is verbatim in
 * the prose its producer read, never in text that a later rewrite created.
 */
import { describe, expect, it, vi } from 'vitest';

const injection = vi.hoisted(() => ({
  duplicateOptions: undefined as
    | { featureKey: string; optionTexts: [string, string] }
    | undefined,
}));

vi.mock(
  '../../../scripts/importers/dnd5e-srd-5.1/deriveFeatureChoices.js',
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import('../../../scripts/importers/dnd5e-srd-5.1/deriveFeatureChoices.js')
      >();
    return {
      ...original,
      // Feed the real option-scoping pass a feature whose two options share
      // one id (the shape a duplicate-option-id source produces).
      deriveFeatureChoices: (
        input: Parameters<typeof original.deriveFeatureChoices>[0],
      ) => {
        const derived = original.deriveFeatureChoices(input);
        const spec = injection.duplicateOptions;
        if (spec === undefined) return derived;
        return derived.map((record) =>
          record.key !== spec.featureKey
            ? record
            : {
                ...record,
                data: {
                  ...(record.data as object),
                  choices: [
                    {
                      id: 'pick',
                      category: 'other',
                      prompt: 'Pick one.',
                      level: 15,
                      choose: 1,
                      from: ['same'],
                      options: spec.optionTexts.map((text) => ({
                        id: 'same',
                        name: 'Same',
                        text,
                        source: 'class:barbarian',
                      })),
                    },
                  ],
                },
              },
        );
      },
    };
  },
);

import { buildPack } from '../../../scripts/importers/dnd5e-srd-5.1/emit.js';
import type {
  FeatureExtraction,
  SpellExtraction,
  TableExtraction,
} from '../../../scripts/importers/dnd5e-srd-5.1/types.js';

const HASH = 'b'.repeat(64);
const build = (input: Partial<Parameters<typeof buildPack>[0]>) =>
  buildPack({
    spells: [],
    classIndex: new Map(),
    conditions: [],
    sourceHash: HASH,
    allowSyntheticSpellSourceBindings: true,
    ...input,
  });

const NOT_VERBATIM = /not a verbatim substring/;

// A real committed census row for spell:scrying /mechanics invisible.
const SCRYING_QUOTE =
  'On a failed save, the spell creates an invisible sensor within 10 feet of the target.';
const SCRYING_HEAD = 'On a failed save, the spell creates an invisible';
const SCRYING_TAIL = 'sensor within 10 feet of the target.';
const TABLE_SPAN = 'Knowledge Save Modifier Secondhand 5';

function scrying(description: string): SpellExtraction {
  return {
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
  };
}

const scryingTable = (proseSourceText: string): TableExtraction => ({
  name: 'Scrying Knowledge',
  columns: ['Knowledge', 'Save Modifier'],
  rows: [['Secondhand', '5']],
  sourcePage: 273,
  ownerRecordKey: 'spell:scrying',
  proseSourceText,
});

describe('buildPack: census quotes bind to producer-read prose (embedded-table splice)', () => {
  it('rejects a quote that only the real table splice makes contiguous', () => {
    // Producer read "... an invisible <table span> sensor ...": the quote is
    // not contiguous there. The splice removes the span and joins the halves.
    const spliced = scrying(
      `Intro. ${SCRYING_HEAD} ${TABLE_SPAN} ${SCRYING_TAIL}`,
    );
    expect(() =>
      build({ spells: [spliced], tables: [scryingTable(TABLE_SPAN)] }),
    ).toThrow(NOT_VERBATIM);
  });

  it('control: the same quote intact before the splice is admitted', () => {
    const intact = scrying(
      `Intro. ${SCRYING_QUOTE} ${TABLE_SPAN} Another sentence.`,
    );
    const pack = build({
      spells: [intact],
      tables: [scryingTable(TABLE_SPAN)],
    });
    const record = pack.records.find((r) => r.key === 'spell:scrying');
    expect(record).toBeDefined();
    const description = (record?.data as { description?: string } | undefined)
      ?.description;
    expect(description).toContain(SCRYING_QUOTE);
    expect(description).not.toContain(TABLE_SPAN);
  });

  it('control: a plain spell with no table is admitted', () => {
    const pack = build({ spells: [scrying(`Intro. ${SCRYING_QUOTE}`)] });
    expect(pack.records.map((r) => r.key)).toContain('spell:scrying');
  });
});

describe('buildPack: census quotes bind to producer-read prose (option scoping, duplicate option ids)', () => {
  const FEATURE_KEY = 'feature:barbarian:persistent-rage';
  // A real committed census row for this feature.
  const QUOTE =
    'Beginning at 15th level, your rage is so fierce that it ends early only if you fall unconscious or if you choose to end it.';
  const OPTION_ONE = 'Option one: stay calm.';

  const feature = (description: string): FeatureExtraction => ({
    name: 'Persistent Rage',
    grantorKind: 'class',
    grantorName: 'Barbarian',
    level: 15,
    description,
    sourcePage: 48,
  });

  const run = (optionTwo: string, description: string) => {
    injection.duplicateOptions = {
      featureKey: FEATURE_KEY,
      optionTexts: [OPTION_ONE, optionTwo],
    };
    try {
      return build({ features: [feature(description)] });
    } finally {
      injection.duplicateOptions = undefined;
    }
  };

  it('rejects a quote that lives only in an option the scoping pass stripped', () => {
    // Scoping rewrites the second option (same id) to the first one's text, so
    // reconstructing from the rewritten choices would leave the second option
    // text in the "body" and wrongly find the quote there.
    const optionTwo = `Option two: ${QUOTE}`;
    const description = `You can fall unconscious and rage on. ${OPTION_ONE} ${optionTwo}`;
    expect(() => run(optionTwo, description)).toThrow(NOT_VERBATIM);
  });

  it('control: the quote in the parent body is admitted with the same duplicate ids', () => {
    const optionTwo = 'Option two: you may fall unconscious.';
    const description = `${QUOTE} ${OPTION_ONE} ${optionTwo}`;
    const pack = run(optionTwo, description);
    expect(pack.records.map((r) => r.key)).toContain(FEATURE_KEY);
  });

  it('control: the quote in a plain feature with no choices is admitted', () => {
    const pack = build({ features: [feature(QUOTE)] });
    expect(pack.records.map((r) => r.key)).toContain(FEATURE_KEY);
  });
});

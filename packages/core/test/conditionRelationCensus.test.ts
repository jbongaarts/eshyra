import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scopeOptionFeatureMechanics } from '../scripts/importers/dnd5e-srd-5.1/deriveFeatureChoices.js';
import {
  featureExtractionsToRecords,
  spellExtractionsToRecords,
  trapExtractionsToRecords,
} from '../scripts/importers/dnd5e-srd-5.1/emit.js';
import {
  auditSrdStructure,
  loadRulesPackFromDirectory,
} from '../src/internal.js';
import { CONDITION_RELATION_CENSUS } from '../src/rules/conditionRelationCensus.js';
import {
  applyConditionRelationCensus,
  ConditionCensusIndex,
  ConditionProseWitness,
  censusRecordsMissingFrom,
  checkRecordAgainstCensus,
  conditionCensusIndex,
  conditionSites,
  validateConditionRelationCensus,
  witnessConditionProse,
} from '../src/rules/conditionRelationCensusCheck.js';
import {
  CONDITION_RELATION_VALUES,
  MECHANICS_CONDITION_NAMES,
  namedConditions,
} from '../src/rules/conditionRelations.js';
import type { RulesRecord } from '../src/rules/types.js';

const PACK_DIR = join(
  process.cwd(),
  'packages/core/data/rules-packs/rules__dnd5e-srd-5.1',
);

const row = (over: Record<string, string> = {}) => ({
  recordKey: 'spell:test',
  path: '/mechanics',
  condition: 'charmed',
  relation: 'applies' as const,
  sourceText: 'The target is charmed.',
  decidedBy: 'gpt-6.2-sol' as const,
  ambiguity: 'low' as const,
  ...over,
});

function fixture(description: string, conditions: unknown[]): RulesRecord {
  return {
    systemId: 'dnd5e-srd',
    kind: 'spell',
    key: 'spell:test',
    name: 'Test',
    data: { description, mechanics: { conditions } },
  } as unknown as RulesRecord;
}

function recordOf(
  kind: string,
  key: string,
  data: Record<string, unknown>,
): RulesRecord {
  return { systemId: 'dnd5e-srd', kind, key, name: 'Test', data } as never;
}

describe('condition-relation census: pack == census', () => {
  const pack = loadRulesPackFromDirectory(PACK_DIR);

  it('is schema-valid and is a bijection with the pack leaves, relation for relation', () => {
    validateConditionRelationCensus(CONDITION_RELATION_CENSUS);
    // Arrays, not a Map: a second emitted leaf with the same identity must
    // show up as a cardinality difference instead of overwriting the first.
    const leaves: string[] = [];
    for (const record of pack.records) {
      for (const site of conditionSites(record.data, record.kind)) {
        for (const leaf of site.mechanics.conditions as {
          condition: string;
          relation: string;
        }[]) {
          leaves.push(
            `${record.key} ${site.path} ${leaf.condition} = ${leaf.relation}`,
          );
        }
      }
    }
    const rows = CONDITION_RELATION_CENSUS.map(
      (r) => `${r.recordKey} ${r.path} ${r.condition} = ${r.relation}`,
    );
    expect(leaves).toHaveLength(rows.length);
    expect(new Set(leaves).size).toBe(leaves.length);
    expect([...leaves].sort()).toEqual([...rows].sort());
  });

  it('the full-pack audit finds no census disagreement, orphan row or non-verbatim quote', () => {
    expect(
      auditSrdStructure(pack).filter(
        (f) => f.category === 'condition-relation-safety',
      ),
    ).toEqual([]);
  });

  // Exact source regressions carried by the retired classifier grammar tests
  // (and eshyra-o9bd.18.3 safety cases): each is now a census row, proven
  // against the pack by the equality test above. The quote fragment is the
  // source-backed claim.
  const SOURCE_REGRESSIONS: readonly [
    string,
    string,
    string,
    string,
    string,
  ][] = [
    [
      'spell:shield',
      '/mechanics',
      'invisible',
      'mention',
      'An invisible barrier of magical force',
    ],
    // Existing immunity to charmed decides whether Sleep works; Sleep grants
    // no immunity (compare the Suggestion-family gates below).
    [
      'spell:sleep',
      '/mechanics',
      'charmed',
      'gates',
      'creatures immune to being charmed aren’t affected by this spell',
    ],
    [
      'spell:sleep',
      '/mechanics',
      'unconscious',
      'applies',
      'falls unconscious until the spell ends',
    ],
    [
      'spell:color-spray',
      '/mechanics',
      'unconscious',
      'exclusion',
      'ignoring unconscious creatures',
    ],
    [
      'spell:color-spray',
      '/mechanics',
      'blinded',
      'applies',
      'is blinded until the spell ends',
    ],
    [
      'creature:death-dog',
      '/traits/0/mechanics',
      'unconscious',
      'advantage',
      'saving throws against being blinded',
    ],
    [
      'action:dodge',
      '/mechanics',
      'incapacitated',
      'exclusion',
      'You lose this benefit if you are incapacitated',
    ],
    [
      'creature:giant-frog',
      '/actions/1/mechanics',
      'restrained',
      'applies',
      'The swallowed target is blinded and restrained',
    ],
    // Blinding Sickness inflicts blindness; the Wisdom-roll disadvantage in the
    // same sentence is a separate effect.
    [
      'spell:contagion',
      '/mechanics',
      'blinded',
      'applies',
      'disadvantage on Wisdom checks and Wisdom saving throws and is blinded',
    ],
    [
      'spell:hold-person',
      '/mechanics',
      'paralyzed',
      'applies',
      'or be paralyzed for the duration',
    ],
    [
      'spell:suggestion',
      '/mechanics',
      'charmed',
      'gates',
      'can’t be charmed are immune',
    ],
    [
      'spell:dispel-evil-and-good',
      '/mechanics',
      'charmed',
      'removes',
      'no longer charmed, frightened, or possessed',
    ],
    // Scoped prevention on reversion: the knockout is blocked only while the
    // normal form stays above 0 hit points.
    [
      'spell:polymorph',
      '/mechanics',
      'unconscious',
      'prevents',
      'As long as the excess damage doesn’t reduce the creature’s normal form to 0 hit points, it isn’t knocked unconscious',
    ],
    [
      'spell:shapechange',
      '/mechanics',
      'unconscious',
      'prevents',
      'you aren’t knocked unconscious',
    ],
    [
      'spell:silence',
      '/mechanics',
      'deafened',
      'applies',
      'creatures are deafened while entirely inside it',
    ],
    [
      'creature:cloaker',
      '/actions/1/mechanics',
      'blinded',
      'applies',
      'the target is blinded and unable to breathe while the cloaker is attached',
    ],
    [
      'spell:faithful-hound',
      '/mechanics',
      'invisible',
      'mention',
      'The hound is invisible to all creatures except you',
    ],
    [
      'spell:freedom-of-movement',
      '/mechanics',
      'grappled',
      'removes',
      'automatically escape from nonmagical restraints',
    ],
    [
      'spell:freedom-of-movement',
      '/mechanics',
      'paralyzed',
      'prevents',
      'can neither reduce the target’s speed nor cause the target to be paralyzed or restrained',
    ],
    [
      'spell:faerie-fire',
      '/mechanics',
      'invisible',
      'suppresses',
      'can’t benefit from being invisible',
    ],
    [
      'creature:mummy-lord',
      '/legendaryActions/entries/4/mechanics',
      'stunned',
      'prevents',
      'it can’t be grappled, petrified, knocked prone, restrained, or stunned',
    ],
    [
      'creature:wolf',
      '/traits/1/mechanics',
      'incapacitated',
      'gates',
      'the ally isn’t incapacitated',
    ],
    [
      'feature:rogue:elusive',
      '/mechanics',
      'incapacitated',
      'exclusion',
      'while you aren’t incapacitated',
    ],
    [
      'creature:vampire',
      '/actions/2/mechanics',
      'restrained',
      'gates',
      'a creature that is grappled by the vampire, incapacitated, or restrained',
    ],
    [
      'creature:bat',
      '/traits/0/mechanics',
      'deafened',
      'exclusion',
      'can’t use its blindsight while deafened',
    ],
    [
      'feature:ranger:feral-senses',
      '/mechanics',
      'invisible',
      'gates',
      'aware of the location of any invisible creature',
    ],
    [
      'creature:duergar',
      '/actions/3/mechanics',
      'invisible',
      'applies',
      'The duergar magically turns invisible',
    ],
    [
      'spell:lesser-restoration',
      '/mechanics',
      'poisoned',
      'removes',
      'You touch a creature and can end either one disease or one condition afflicting it.',
    ],
    [
      'creature:kraken',
      '/traits/1/mechanics',
      'restrained',
      'prevents',
      'can’t reduce its speed or cause it to be restrained',
    ],
    [
      'creature:kraken',
      '/actions/2/mechanics',
      'grappled',
      'applies',
      'the target is grappled (escape DC 18)',
    ],
    [
      'creature:vampire',
      '/traits/8/mechanics',
      'paralyzed',
      'applies',
      'the vampire is paralyzed until the stake is removed',
    ],
    [
      'spell:hallow',
      '/mechanics',
      'frightened',
      'applies',
      'Affected creatures are frightened while in the area',
    ],
    [
      'spell:hallow',
      '/mechanics',
      'charmed',
      'removes',
      'is no longer charmed, frightened, or possessed',
    ],
    [
      'spell:protection-from-evil-and-good',
      '/mechanics',
      'frightened',
      'prevents',
      'can’t be charmed, frightened, or possessed',
    ],
    [
      'feature:monk:stillness-of-mind',
      '/mechanics',
      'charmed',
      'removes',
      'end one effect on yourself that is causing you to be',
    ],
    [
      'feature:monk:stillness-of-mind',
      '/mechanics',
      'frightened',
      'removes',
      'end one effect on yourself that is causing you to be',
    ],
    [
      'creature:aboleth',
      '/actions/3/mechanics',
      'charmed',
      'applies',
      'or be magically charmed by the aboleth',
    ],
    [
      'spell:flesh-to-stone',
      '/mechanics',
      'petrified',
      'applies',
      'subjected to the petrified condition',
    ],
    [
      'hazard:falling-net',
      '/mechanics',
      'restrained',
      'applies',
      'trapped under the net and restrained',
    ],
    [
      'spell:divine-word',
      '/mechanics',
      'deafened',
      'applies',
      'deafened and blinded for 10 minutes',
    ],
    [
      'creature:giant-frog',
      '/actions/1/mechanics',
      'prone',
      'applies',
      'exiting prone',
    ],
    [
      'spell:mass-heal',
      '/mechanics',
      'blinded',
      'removes',
      'any effect making them blinded or deafened',
    ],
    [
      'spell:speak-with-plants',
      '/mechanics',
      'restrained',
      'removes',
      'release a restrained creature',
    ],
    [
      'spell:branding-smite',
      '/mechanics',
      'invisible',
      'prevents',
      "can't become invisible",
    ],
    [
      'spell:lesser-restoration',
      '/mechanics',
      'blinded',
      'removes',
      'condition can be blinded, deafened',
    ],
    [
      'spell:calm-emotions',
      '/mechanics',
      'charmed',
      'suppresses',
      'suppress any effect',
    ],
    [
      'creature:bearded-devil',
      '/traits/2/mechanics',
      'frightened',
      'prevents',
      'can’t be frightened while it can see an allied creature',
    ],
    [
      'creature:vampire',
      '/traits/8/mechanics',
      'incapacitated',
      'gates',
      'incapacitated in its resting place',
    ],
    [
      'feature:barbarian:rage',
      '/mechanics',
      'unconscious',
      'exclusion',
      'ends early if you are knocked unconscious',
    ],
    [
      'feature:barbarian:persistent-rage',
      '/mechanics',
      'unconscious',
      'exclusion',
      'ends early only if you fall unconscious',
    ],
    [
      'feature:barbarian:danger-sense',
      '/mechanics',
      'blinded',
      'exclusion',
      'To gain this benefit',
    ],
    [
      'feat:grappler',
      '/mechanics',
      'restrained',
      'applies',
      'you and the creature are both restrained',
    ],
  ];
  for (const [key, path, condition, relation, quote] of SOURCE_REGRESSIONS) {
    it(`census row ${key} ${condition} = ${relation}`, () => {
      const found = CONDITION_RELATION_CENSUS.find(
        (r) =>
          r.recordKey === key && r.path === path && r.condition === condition,
      );
      expect(found?.relation).toBe(relation);
      expect(found?.sourceText).toContain(quote);
    });
  }
});

describe('condition-relation census: fail-closed importer resolution', () => {
  const text = 'The target is charmed.';
  const leaf = [{ condition: 'charmed' }];

  it('sets the relation from the census row', () => {
    const [out] = applyConditionRelationCensus([fixture(text, leaf)], [row()]);
    const sites = conditionSites(out.data, out.kind);
    expect(sites[0].mechanics.conditions).toEqual([
      { condition: 'charmed', relation: 'applies' },
    ]);
  });

  it('throws on a named condition with no census row', () => {
    expect(() =>
      applyConditionRelationCensus([fixture(text, leaf)], []),
    ).toThrow(/no row/);
  });

  it('throws on a census row whose leaf is no longer emitted', () => {
    expect(() =>
      applyConditionRelationCensus([fixture(text, [])], [row()], {
        requireCompleteCensus: true,
      }),
    ).toThrow(/no emitted leaf/);
  });

  it('throws on a sourceText that is not verbatim in the owning prose', () => {
    expect(() =>
      applyConditionRelationCensus(
        [fixture(text, leaf)],
        [row({ sourceText: 'The target is also charmed.' })],
      ),
    ).toThrow(/not a verbatim substring/);
  });

  it('throws when a complete import has a row for an unemitted record', () => {
    expect(() =>
      applyConditionRelationCensus(
        [fixture(text, leaf)],
        [row({ recordKey: 'spell:other' }), row()],
        { requireCompleteCensus: true },
      ),
    ).toThrow(/was not emitted/);
  });

  it('rejects malformed census tables', () => {
    expect(() => new ConditionCensusIndex([row(), row()])).toThrow(/duplicate/);
    expect(
      () => new ConditionCensusIndex([row({ relation: 'bogus' })]),
    ).toThrow(/vocabulary/);
    expect(
      () => new ConditionCensusIndex([row({ sourceText: 'Nothing here.' })]),
    ).toThrow(/does not name/);
    expect(
      () => new ConditionCensusIndex([row({ path: '/mechanics/x' })]),
    ).toThrow(/pointer/);
    expect(
      () => new ConditionCensusIndex([row({ recordKey: 'spell:z' }), row()]),
    ).toThrow(/not sorted/);
  });

  it('requires a known decidedBy and a consistent ambiguity marking (S9)', () => {
    const bad = (over: Record<string, unknown>) => () =>
      new ConditionCensusIndex([{ ...row(), ...over } as never]);
    expect(bad({ decidedBy: undefined })).toThrow(/decidedBy/);
    expect(bad({ decidedBy: 'gpt-4' })).toThrow(/known model id/);
    expect(bad({ ambiguity: undefined })).toThrow(/ambiguity/);
    expect(bad({ ambiguity: 'medium' })).toThrow(/ambiguity/);
    expect(bad({ ambiguity: 'high' })).toThrow(/ambiguityBasis/);
    expect(bad({ ambiguity: 'high', ambiguityBasis: ' ' })).toThrow(
      /ambiguityBasis/,
    );
    expect(
      bad({
        ambiguity: 'high',
        ambiguityBasis: 'Two readings.',
        decidedBy: 'claude-sonnet-5-5',
      }),
    ).toThrow(/adjudicated by gpt-6.2-sol/);
    expect(bad({ ambiguityBasis: 'Unneeded.' })).toThrow(/must not carry/);
    expect(
      new ConditionCensusIndex([
        row({ ambiguity: 'high', ambiguityBasis: 'Two readings.' }),
      ]).row('spell:test', '/mechanics', 'charmed')?.ambiguity,
    ).toBe('high');
  });

  it('every committed row records its decider and an ambiguity marking (S9)', () => {
    expect(CONDITION_RELATION_CENSUS).toHaveLength(555);
    for (const r of CONDITION_RELATION_CENSUS) {
      expect(r.decidedBy).toBe('gpt-6.2-sol');
      expect(['low', 'high']).toContain(r.ambiguity);
      expect(r.ambiguityBasis !== undefined).toBe(r.ambiguity === 'high');
    }
    const high = CONDITION_RELATION_CENSUS.filter(
      (r) => r.ambiguity === 'high',
    );
    expect(high.length).toBeGreaterThan(0);
    expect(high.length).toBeLessThan(CONDITION_RELATION_CENSUS.length / 4);
  });
});

describe('condition-relation census: prose is bound by the owning producer field', () => {
  const quote = 'The target is charmed.';
  const entryRow = row({
    recordKey: 'creature:test',
    path: '/actions/1/mechanics',
    sourceText: quote,
  });
  const leaf = [{ condition: 'charmed', relation: 'applies' }];
  const creature = (actions: unknown[], extra: Record<string, unknown> = {}) =>
    recordOf('creature', 'creature:test', { actions, ...extra });
  const problemsOf = (record: RulesRecord, census = entryRow) =>
    checkRecordAgainstCensus(record, new ConditionCensusIndex([census])).map(
      (p) => p.code,
    );

  it('accepts the quote in the nested entry text and in nothing else', () => {
    expect(
      problemsOf(
        creature([
          { name: 'A', text: 'Unrelated.' },
          { name: 'B', text: quote, mechanics: { conditions: leaf } },
        ]),
      ),
    ).toEqual([]);
  });

  it('rejects the quote when it sits in a neighbouring entry or the parent prose', () => {
    expect(
      problemsOf(
        creature(
          [
            { name: 'A', text: quote },
            {
              name: 'B',
              text: 'Nothing relevant.',
              mechanics: { conditions: leaf },
            },
          ],
          { description: quote },
        ),
      ),
    ).toEqual(['quote-not-verbatim']);
  });

  it('rejects an inadmissible same-site field on a nested entry', () => {
    expect(
      problemsOf(
        creature([
          { name: 'A' },
          {
            name: 'B',
            text: 'Nothing relevant.',
            description: quote,
            higherLevels: quote,
            mechanics: { conditions: leaf },
          },
        ]),
      ),
    ).toEqual(['quote-not-verbatim']);
  });

  it('binds a non-spell record to description only, and a spell to description + higherLevels', () => {
    const spellRow = row({ sourceText: quote });
    const featRow = row({ recordKey: 'feat:test', sourceText: quote });
    const mechanics = { conditions: leaf };
    // Hold-Person shape: clause moved out of description into data.text.
    expect(
      problemsOf(
        recordOf('spell', 'spell:test', {
          description: 'Nothing relevant.',
          text: quote,
          mechanics,
        }),
        spellRow,
      ),
    ).toEqual(['quote-not-verbatim']);
    expect(
      problemsOf(
        recordOf('spell', 'spell:test', {
          description: 'Nothing relevant.',
          higherLevels: quote,
          mechanics,
        }),
        spellRow,
      ),
    ).toEqual([]);
    expect(
      problemsOf(
        recordOf('feat', 'feat:test', {
          description: 'Nothing relevant.',
          higherLevels: quote,
          mechanics,
        }),
        featRow,
      ),
    ).toEqual(['quote-not-verbatim']);
    expect(
      problemsOf(
        recordOf('feat', 'feat:test', { description: quote, mechanics }),
        featRow,
      ),
    ).toEqual([]);
  });
});

describe('condition-relation census: one emitted leaf per row, complete reverse membership', () => {
  const pack = loadRulesPackFromDirectory(PACK_DIR);
  const censusFindings = (records: readonly RulesRecord[]) =>
    auditSrdStructure({ ...pack, records }).filter(
      (f) => f.category === 'condition-relation-safety',
    );
  const holdPerson = pack.records.find((r) => r.key === 'spell:hold-person');

  it('control: the committed pack is clean under the full-pack audit', () => {
    expect(holdPerson).toBeDefined();
    expect(censusFindings(pack.records)).toEqual([]);
  });

  it('flags a second identical emitted leaf', () => {
    const data = structuredClone(holdPerson?.data) as {
      mechanics: { conditions: { condition: string }[] };
    };
    const paralyzed = data.mechanics.conditions.find(
      (c) => c.condition === 'paralyzed',
    );
    data.mechanics.conditions.push({ ...paralyzed } as never);
    const duplicated = { ...holdPerson, data } as RulesRecord;
    const findings = censusFindings(
      pack.records.map((r) => (r === holdPerson ? duplicated : r)),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].detail).toMatch(/more than once/);
    expect(() =>
      applyConditionRelationCensus([duplicated], undefined, {}),
    ).toThrow(/more than once/);
  });

  it('flags a census record that is missing from the pack', () => {
    const findings = censusFindings(
      pack.records.filter((r) => r !== holdPerson),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].key).toBe('spell:hold-person');
    expect(findings[0].detail).toMatch(/pack has no such record/);
    expect(
      censusRecordsMissingFrom(
        pack.records.filter((r) => r !== holdPerson),
        conditionCensusIndex(),
      ),
    ).toEqual(['spell:hold-person']);
  });

  it('keeps an explicit fixture census partial: rows for absent records are not enforced', () => {
    const fixtureCensus = new ConditionCensusIndex([row()]);
    expect(
      auditSrdStructure(
        { ...pack, records: [] },
        { conditionRelationCensus: fixtureCensus },
      ).filter((f) => f.category === 'condition-relation-safety'),
    ).toEqual([]);
    expect(
      auditSrdStructure(
        { ...pack, records: [] },
        {
          conditionRelationCensus: fixtureCensus,
          requireCompleteConditionCensus: true,
        },
      ).filter((f) => f.category === 'condition-relation-safety'),
    ).toHaveLength(1);
  });
});

describe('condition-relation census: quote scope is the prose each real producer admitted', () => {
  const clause = 'Your rage ends early only if you fall unconscious.';
  const feature = (over: Record<string, unknown>) =>
    featureExtractionsToRecords([
      {
        name: 'Test Rage',
        grantorKind: 'class',
        grantorName: 'Barbarian',
        level: 1,
        description: 'Nothing relevant.',
        ...over,
      } as never,
    ])[0];
  // Run the importer's own resolution stage over the producer's real output.
  const codes = (record: RulesRecord, sourceText: string): string[] => {
    try {
      applyConditionRelationCensus(
        [record],
        [
          row({
            recordKey: record.key,
            condition: 'unconscious',
            relation: 'exclusion',
            sourceText,
          }),
        ],
      );
      return [];
    } catch (error) {
      return [
        /not a verbatim substring/.test(String(error))
          ? 'quote-not-verbatim'
          : String(error),
      ];
    }
  };

  it('feature: a quote in a subsection text is admitted because the producer read it', () => {
    const record = feature({
      sections: [{ name: 'Fury', text: clause }],
    });
    // Control: the producer really emitted the leaf from the subsection.
    expect(
      conditionSites(record.data, record.kind, record.key)[0]?.mechanics
        .conditions,
    ).toMatchObject([{ condition: 'unconscious' }]);
    expect(codes(record, clause)).toEqual([]);
    // The same clause printed only in an unrelated field is not admitted.
    expect(
      codes(
        { ...record, data: { ...record.data, description: '', sections: [] } },
        clause,
      ),
    ).toEqual(['quote-not-verbatim']);
  });

  it('feature: a quote absent from description and sections is rejected', () => {
    const record = feature({ description: clause });
    expect(codes(record, 'Rage also ends if you fall unconscious.')).toEqual([
      'quote-not-verbatim',
    ]);
  });

  it('scoped feature: a quote only in a stripped option is rejected; one in the parent body is admitted', () => {
    const optionText = 'Option one: you may fall unconscious.';
    const parentSentence = 'Rage ends if you fall unconscious.';
    const scoped = scopeOptionFeatureMechanics(
      [
        {
          systemId: 'dnd5e-srd',
          kind: 'feature',
          key: 'feature:barbarian:test-rage',
          name: 'Test Rage',
          data: {
            description: `${parentSentence} ${optionText}`,
            choices: [{ id: 'c', options: [{ id: 'o', text: optionText }] }],
          },
        } as never,
      ],
      undefined,
    )[0];
    expect(
      conditionSites(scoped.data, scoped.kind, scoped.key)[0]?.mechanics
        .conditions,
    ).toMatchObject([{ condition: 'unconscious' }]);
    expect(codes(scoped, parentSentence)).toEqual([]);
    expect(codes(scoped, optionText)).toEqual(['quote-not-verbatim']);
  });

  it('root hazard (Sphere): only the pre-version slice is admitted', () => {
    const real = loadRulesPackFromDirectory(PACK_DIR).records.find(
      (r) => r.key === 'hazard:sphere-of-annihilation',
    );
    expect(real).toBeDefined();
    const description = ((real as RulesRecord).data as { description: string })
      .description;
    const recordSentence = 'The stone face is charmed.';
    const versionClause = 'crawl inside its mouth while charmed';
    const [record] = trapExtractionsToRecords(
      [
        {
          name: 'Sphere of Annihilation',
          trapType: 'magic',
          sourcePage: 1,
          description: `${recordSentence} ${description.replace('crawl inside its mouth', versionClause)}`,
        } as never,
      ],
      (name) => `spell:${name.replace(/[^a-z]+/g, '-')}`,
    );
    expect(record.key).toBe('hazard:sphere-of-annihilation');
    const site = conditionSites(record.data, record.kind, record.key).find(
      (c) => c.path === '/mechanics',
    );
    expect(site?.mechanics.conditions).toMatchObject([
      { condition: 'charmed' },
    ]);
    const charmed = (sourceText: string): string[] => {
      try {
        applyConditionRelationCensus(
          [record],
          [row({ recordKey: record.key, sourceText })],
        );
        return [];
      } catch (error) {
        return /not a verbatim substring/.test(String(error))
          ? ['quote-not-verbatim']
          : [String(error)];
      }
    };
    expect(charmed(recordSentence)).toEqual([]);
    expect(charmed(versionClause)).toEqual(['quote-not-verbatim']);
  });
});

describe('condition-relation census: quotes bind to the producer-recorded prose (S4)', () => {
  // Resolve with the witness the real producers filled; returns the failure
  // class so each case reads as admitted / rejected.
  const resolve = (
    records: RulesRecord[],
    witness: ConditionProseWitness | undefined,
    recordKey: string,
    sourceText: string,
    condition = 'unconscious',
  ): string => {
    try {
      applyConditionRelationCensus(
        records,
        [row({ recordKey, condition, relation: 'exclusion', sourceText })],
        witness === undefined ? {} : { proseWitness: witness },
      );
      return 'admitted';
    } catch (error) {
      const message = String(error);
      if (/not a verbatim substring/.test(message)) return 'quote-not-verbatim';
      if (/no producer-recorded prose/.test(message)) return 'not-witnessed';
      return message;
    }
  };

  it('duplicate option ids: the quote is validated against what scoping read, not the rewritten choices', () => {
    const parent = 'Rage ends if you fall unconscious.';
    const optionOne = 'Option one: stay calm.';
    const optionTwo = 'Option two: you may fall unconscious.';
    const feature = {
      systemId: 'dnd5e-srd',
      kind: 'feature',
      key: 'feature:barbarian:dup-rage',
      name: 'Dup Rage',
      data: {
        description: `${parent} ${optionOne} ${optionTwo}`,
        choices: [
          { id: 'a', options: [{ id: 'same', text: optionOne }] },
          { id: 'b', options: [{ id: 'same', text: optionTwo }] },
        ],
      },
    } as never;
    const witness = new ConditionProseWitness();
    const [scoped] = scopeOptionFeatureMechanics([feature], undefined, witness);
    // Control: scoping replaced the second option's text with the first.
    const texts = (
      scoped.data as { choices: { options: { text: string }[] }[] }
    ).choices.map((c) => c.options[0].text);
    expect(texts).toEqual([optionOne, optionOne]);
    // Reconstructing from the rewritten data wrongly admits the stripped text.
    expect(resolve([scoped], undefined, scoped.key, optionTwo)).toBe(
      'admitted',
    );
    // The producer-recorded prose does not.
    expect(resolve([scoped], witness, scoped.key, optionTwo)).toBe(
      'quote-not-verbatim',
    );
    expect(resolve([scoped], witness, scoped.key, parent)).toBe('admitted');
  });

  it('post-derivation prose rewrite (table splice): a quote formed only by the rewrite is rejected', () => {
    const witness = new ConditionProseWitness();
    const [spell] = spellExtractionsToRecords(
      [
        {
          name: 'Scry Test',
          level: 5,
          school: 'divination',
          castingTime: '10 minutes',
          range: 'Self',
          duration: '1 minute',
          components: ['V'],
          sourcePage: 1,
          description:
            'The target falls unconscious. Roll on the table. Another sentence.',
        } as never,
      ],
      new Map(),
      { proseWitness: witness },
    );
    const spliced = 'The target falls unconscious. Another sentence.';
    const rewritten = {
      ...spell,
      data: {
        ...(spell.data as object),
        description: 'Prefix. The target falls unconscious. Another sentence.',
      },
    } as RulesRecord;
    // Producer-read prose is admitted; the spliced join is not, though it is
    // the record's final text and reconstruction would accept it.
    expect(
      resolve([rewritten], witness, spell.key, 'The target falls unconscious.'),
    ).toBe('admitted');
    expect(resolve([rewritten], undefined, spell.key, spliced)).toBe(
      'admitted',
    );
    expect(resolve([rewritten], witness, spell.key, spliced)).toBe(
      'quote-not-verbatim',
    );
  });

  it('Sphere without its optional versions field: the version span stays excluded', () => {
    const real = loadRulesPackFromDirectory(PACK_DIR).records.find(
      (r) => r.key === 'hazard:sphere-of-annihilation',
    ) as RulesRecord;
    const description = (real.data as { description: string }).description;
    const recordSentence = 'The stone face is charmed.';
    const versionClause = 'crawl inside its mouth while charmed';
    const witness = new ConditionProseWitness();
    const [record] = trapExtractionsToRecords(
      [
        {
          name: 'Sphere of Annihilation',
          trapType: 'magic',
          sourcePage: 1,
          description: `${recordSentence} ${description.replace('crawl inside its mouth', versionClause)}`,
        } as never,
      ],
      (name) => `spell:${name.replace(/[^a-z]+/g, '-')}`,
      witness,
    );
    const { versions: _dropped, ...data } = record.data as Record<
      string,
      unknown
    >;
    const withoutVersions = { ...record, data } as RulesRecord;
    const charmed = (sourceText: string, w?: ConditionProseWitness): string =>
      resolve([withoutVersions], w, record.key, sourceText, 'charmed');
    // Reconstruction loses the slice once `versions` is gone.
    expect(charmed(versionClause)).toBe('admitted');
    expect(charmed(versionClause, witness)).toBe('quote-not-verbatim');
    expect(charmed(recordSentence, witness)).toBe('admitted');
  });

  it('a site with no producer-recorded prose fails closed once a witness is supplied', () => {
    const record = fixture('The target is charmed.', [
      { condition: 'charmed' },
    ]);
    const witness = new ConditionProseWitness();
    expect(
      resolve(
        [record],
        witness,
        'spell:test',
        'The target is charmed.',
        'charmed',
      ),
    ).toBe('not-witnessed');
    // A generic pre-transform snapshot fills the gap but never overrides a
    // producer's explicit record.
    witness.record('spell:test', '/mechanics', 'Producer prose is charmed.');
    witnessConditionProse([record], witness);
    expect(witness.get('spell:test', '/mechanics')).toBe(
      'Producer prose is charmed.',
    );
    const other = new ConditionProseWitness();
    witnessConditionProse([record], other);
    expect(
      resolve(
        [record],
        other,
        'spell:test',
        'The target is charmed.',
        'charmed',
      ),
    ).toBe('admitted');
  });
});

describe('condition-relation census: canonical authority exposes no writable aliases (S7)', () => {
  const isDeepFrozen = (value: unknown): boolean =>
    typeof value !== 'object' ||
    value === null ||
    (Object.isFrozen(value) &&
      Object.values(value).every((child) => isDeepFrozen(child)));

  it('the exported array, every row and the index are frozen, and mutation throws', () => {
    expect(isDeepFrozen(CONDITION_RELATION_CENSUS)).toBe(true);
    const dodge = CONDITION_RELATION_CENSUS.findIndex(
      (r) => r.recordKey === 'action:dodge',
    );
    const mutable = CONDITION_RELATION_CENSUS as unknown as Record<
      string,
      unknown
    >[];
    expect(() => {
      mutable[dodge] = { ...mutable[dodge], relation: 'applies' };
    }).toThrow(TypeError);
    expect(() => {
      mutable[dodge].relation = 'applies';
    }).toThrow(TypeError);
    expect(() => mutable.push({})).toThrow(TypeError);
    const index = conditionCensusIndex();
    const found = index.row('action:dodge', '/mechanics', 'incapacitated');
    expect(isDeepFrozen(found)).toBe(true);
    expect(() => {
      (found as unknown as Record<string, unknown>).relation = 'applies';
    }).toThrow(TypeError);
    expect(() => (index.rowsFor('action:dodge') as unknown[]).push({})).toThrow(
      TypeError,
    );
    expect(() => (index.recordKeys() as string[]).push('x')).toThrow(TypeError);
    expect(() => {
      (index as unknown as Record<string, unknown>).extra = 1;
    }).toThrow(TypeError);
  });

  it('mutation attempts cannot change a genuine resolution', () => {
    const index = conditionCensusIndex();
    const found = index.row('action:dodge', '/mechanics', 'incapacitated');
    for (const attempt of [
      () => {
        (found as unknown as Record<string, unknown>).relation = 'applies';
      },
      () => {
        (CONDITION_RELATION_CENSUS as unknown as unknown[])[0] = {};
      },
    ]) {
      try {
        attempt();
      } catch {
        // frozen: expected
      }
    }
    expect(
      conditionCensusIndex().row('action:dodge', '/mechanics', 'incapacitated')
        ?.relation,
    ).toBe('exclusion');
    expect(
      auditSrdStructure(loadRulesPackFromDirectory(PACK_DIR)).filter(
        (f) => f.category === 'condition-relation-safety',
      ),
    ).toEqual([]);
  });

  it('an index built from caller rows keeps private copies', () => {
    const rows = [row()];
    const index = new ConditionCensusIndex(rows);
    (rows[0] as { relation: string }).relation = 'exclusion';
    expect(index.row('spell:test', '/mechanics', 'charmed')?.relation).toBe(
      'applies',
    );
  });

  it('every exported surface the lookup or ordering reads rejects mutation, and genuine resolution and audit are unchanged', () => {
    const dodgeRecord = recordOf('action', 'action:dodge', {
      description:
        'You lose this benefit if you are incapacitated (as explained in appendix PH-A) or if your speed drops to 0.',
      mechanics: { conditions: [{ condition: 'incapacitated' }] },
    });
    const genuine = () =>
      JSON.stringify(applyConditionRelationCensus([dodgeRecord]));
    const lexical = () =>
      JSON.stringify(namedConditions('invisible, charmed and blinded'));
    const before = { resolved: genuine(), lexical: lexical() };
    const index = conditionCensusIndex();
    const proto = Object.getPrototypeOf(index) as Record<string, unknown>;
    expect(proto).toBe(ConditionCensusIndex.prototype);
    const attempts: Array<() => unknown> = [
      // the exported array, a row, and the lexical / vocabulary lists
      () => (CONDITION_RELATION_CENSUS as unknown as unknown[]).reverse(),
      () => (CONDITION_RELATION_CENSUS as unknown as unknown[]).pop(),
      () => (MECHANICS_CONDITION_NAMES as unknown as string[]).reverse(),
      () => (MECHANICS_CONDITION_NAMES as unknown as string[]).push('x'),
      () => ((MECHANICS_CONDITION_NAMES as unknown as string[])[0] = 'prone'),
      () => (CONDITION_RELATION_VALUES as unknown as string[]).push('x'),
      () => ((CONDITION_RELATION_VALUES as unknown as string[])[0] = 'mention'),
      // index results
      () =>
        ((
          index.row('action:dodge', '/mechanics', 'incapacitated') as never as {
            relation: string;
          }
        ).relation = 'applies'),
      () => (index.rowsFor('action:dodge') as unknown[]).pop(),
      () => (index.recordKeys() as string[]).reverse(),
      // methods, prototype and class
      () => {
        proto.row = () => ({ relation: 'applies' });
      },
      () => Object.defineProperty(proto, 'row', { value: () => undefined }),
      () =>
        Reflect.deleteProperty(proto, 'rowsFor') ||
        (() => {
          throw new TypeError('frozen');
        })(),
      () => Object.setPrototypeOf(ConditionCensusIndex.prototype, {}),
      () => {
        (ConditionCensusIndex as unknown as Record<string, unknown>).extra = 1;
      },
      () => Object.setPrototypeOf(index, {}),
    ];
    for (const attempt of attempts) expect(attempt).toThrow(TypeError);
    expect(Object.isFrozen(ConditionCensusIndex.prototype)).toBe(true);
    expect(Object.isFrozen(ConditionCensusIndex)).toBe(true);
    expect(genuine()).toBe(before.resolved);
    expect(lexical()).toBe(before.lexical);
    expect(JSON.parse(before.resolved)[0].data.mechanics.conditions).toEqual([
      { condition: 'incapacitated', relation: 'exclusion' },
    ]);
    expect(JSON.parse(before.lexical)).toEqual([
      'blinded',
      'charmed',
      'invisible',
    ]);
    expect(
      auditSrdStructure(loadRulesPackFromDirectory(PACK_DIR)).filter(
        (f) => f.category === 'condition-relation-safety',
      ),
    ).toEqual([]);
  });
});

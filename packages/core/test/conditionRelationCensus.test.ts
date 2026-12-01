import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scopeOptionFeatureMechanics } from '../scripts/importers/dnd5e-srd-5.1/deriveFeatureChoices.js';
import {
  featureExtractionsToRecords,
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
  censusRecordsMissingFrom,
  checkRecordAgainstCensus,
  conditionCensusIndex,
  conditionSites,
  validateConditionRelationCensus,
} from '../src/rules/conditionRelationCensusCheck.js';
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

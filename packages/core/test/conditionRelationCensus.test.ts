import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditSrdStructure,
  loadRulesPackFromDirectory,
} from '../src/internal.js';
import { CONDITION_RELATION_CENSUS } from '../src/rules/conditionRelationCensus.js';
import {
  applyConditionRelationCensus,
  ConditionCensusIndex,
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

describe('condition-relation census: pack == census', () => {
  const pack = loadRulesPackFromDirectory(PACK_DIR);

  it('is schema-valid and covers exactly the pack leaves, relation for relation', () => {
    validateConditionRelationCensus(CONDITION_RELATION_CENSUS);
    const leaves = new Map<string, string>();
    for (const record of pack.records) {
      for (const site of conditionSites(record.data)) {
        for (const leaf of site.mechanics.conditions as {
          condition: string;
          relation: string;
        }[]) {
          leaves.set(
            `${record.key} ${site.path} ${leaf.condition}`,
            leaf.relation,
          );
        }
      }
    }
    const rows = new Map(
      CONDITION_RELATION_CENSUS.map((r) => [
        `${r.recordKey} ${r.path} ${r.condition}`,
        r.relation,
      ]),
    );
    expect(rows.size).toBe(CONDITION_RELATION_CENSUS.length);
    expect(Object.fromEntries(rows)).toEqual(Object.fromEntries(leaves));
  });

  it('the audit finds no census disagreement or non-verbatim quote in the pack', () => {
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
    [
      'spell:sleep',
      '/mechanics',
      'charmed',
      'immune',
      'immune to being charmed',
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
    ['spell:contagion', '/mechanics', 'blinded', 'disadvantage', 'is blinded'],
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
    [
      'spell:polymorph',
      '/mechanics',
      'unconscious',
      'mention',
      'isn’t knocked unconscious',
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
    const sites = conditionSites(out.data);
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

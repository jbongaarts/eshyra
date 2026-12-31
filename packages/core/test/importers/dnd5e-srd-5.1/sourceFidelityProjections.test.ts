import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  deriveCreatureEntryMechanics,
  deriveFeatureMechanics,
  deriveSpellMechanics,
} from '../../../scripts/importers/dnd5e-srd-5.1/mechanicsProjections.js';
import type { SpellExtraction } from '../../../scripts/importers/dnd5e-srd-5.1/types.js';
import type { RulesRecord } from '../../../src/rules/types.js';

/**
 * eshyra-o9bd.16.7.1 (audit eshyra-o9bd.16.1, L1-F3/F4/F5): retained typed
 * projections must state the SRD truthfully in the existing vocabulary or be
 * omitted. Witnesses are quoted from SRD 5.1 (pages in each test); the
 * invariants run over the whole generated pack.
 */

type Json = Record<string, unknown>;

const records = JSON.parse(
  readFileSync(
    new URL(
      '../../../data/rules-packs/rules__dnd5e-srd-5.1/records.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as RulesRecord[];

const byKey = (key: string): RulesRecord => {
  const record = records.find((candidate) => candidate.key === key);
  if (record === undefined) throw new Error(`${key} missing from pack`);
  return record;
};

const entriesOf = (key: string): Json[] => {
  const data = byKey(key).data as Json;
  return ['traits', 'actions', 'reactions', 'legendaryActions'].flatMap(
    (section) => (data[section] as Json[] | undefined) ?? [],
  );
};

const entry = (key: string, name: string): Json => {
  const found = entriesOf(key).find((candidate) => candidate.name === name);
  if (found === undefined) throw new Error(`${key} has no entry ${name}`);
  return found;
};

const mechanicsOf = (value: Json): Json => value.mechanics as Json;
const hitDamageOf = (value: Json): Json[] =>
  ((mechanicsOf(value).attacks as Json[])[0].hitDamage as Json[]) ?? [];
const savesOf = (value: Json): Json[] =>
  (mechanicsOf(value).saves as Json[] | undefined) ?? [];

const damageKey = (term: Json): string => `${term.dice}|${term.type}`;

/** The damage terms printed after the save clause in the Hit sentence. */
function sentenceSaveOwnedTerms(text: string): string[] {
  const hit = /Hit:([^.]*)\./.exec(text)?.[1] ?? '';
  const save =
    /\bmust (?:succeed on|make)(?: on)? a DC \d+ [A-Z][a-z]+ saving throw\b/.exec(
      hit,
    );
  if (save === null) return [];
  return [
    ...hit
      .slice(save.index)
      .matchAll(/\(([^)]*\d+d\d+[^)]*)\)\s+([a-z]+)\s+damage/g),
  ].map((match) => `${match[1].replace(/\s+/g, ' ')}|${match[2]}`);
}

describe('L1-F5: save-governed damage in a Hit sentence belongs to the save', () => {
  const cohort: [string, string][] = [
    ['creature:assassin', 'Shortsword'],
    ['creature:assassin', 'Light Crossbow'],
    ['creature:giant-centipede', 'Bite'],
    ['creature:giant-poisonous-snake', 'Bite'],
    ['creature:giant-scorpion', 'Sting'],
    ['creature:giant-spider', 'Bite'],
    ['creature:giant-wasp', 'Sting'],
    ['creature:giant-wolf-spider', 'Bite'],
    ['creature:guardian-naga', 'Bite'],
    ['creature:imp', 'Sting (Bite in Beast Form)'],
    ['creature:phase-spider', 'Bite'],
    ['creature:purple-worm', 'Tail Stinger'],
    ['creature:quasit', 'Claws (Bite in Beast Form)'],
    ['creature:spirit-naga', 'Bite'],
  ];

  it('moves the printed save damage off hitDamage onto saves[0].damageOnFailure, for the full audited cohort', () => {
    for (const [key, name] of cohort) {
      const value = entry(key, name);
      const owned = sentenceSaveOwnedTerms(String(value.text));
      expect(owned.length, `${key} ${name}`).toBeGreaterThan(0);
      expect(hitDamageOf(value).map(damageKey), `${key} ${name}`).not.toEqual(
        expect.arrayContaining(owned),
      );
      for (const term of owned) {
        expect(hitDamageOf(value).map(damageKey)).not.toContain(term);
      }
      const [save] = savesOf(value);
      expect((save.damageOnFailure as Json[]).map(damageKey)).toEqual(owned);
      const halves = /half as much damage on a successful/.test(
        String(value.text),
      );
      expect(save.damageOnSuccess, `${key} ${name}`).toBe(
        halves ? 'half' : undefined,
      );
    }
  });

  it('holds over every creature entry in the pack, not just the audited cohort', () => {
    let checked = 0;
    for (const record of records) {
      if (record.kind !== 'creature') continue;
      for (const value of entriesOf(record.key)) {
        const attacks = (value.mechanics as Json | undefined)?.attacks;
        if (attacks === undefined) continue;
        const owned = sentenceSaveOwnedTerms(String(value.text));
        if (owned.length === 0) continue;
        checked += 1;
        expect(
          hitDamageOf(value)
            .map(damageKey)
            .filter((k) => owned.includes(k)),
          `${record.key} ${String(value.name)}`,
        ).toEqual([]);
        expect(
          (savesOf(value)[0].damageOnFailure as Json[]).map(damageKey),
          `${record.key} ${String(value.name)}`,
        ).toEqual(owned);
        expect(
          ((mechanicsOf(value).damage as Json[] | undefined) ?? [])
            .map(damageKey)
            .filter((k) => owned.includes(k)),
        ).toEqual([]);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(cohort.length);
  });

  it('Giant Centipede Bite (SRD p. 374): piercing is the hit, poison is owned by a save with no damage on success', () => {
    const bite = entry('creature:giant-centipede', 'Bite');
    expect(hitDamageOf(bite)).toEqual([
      { average: 4, dice: '1d4 + 2', type: 'piercing' },
    ]);
    expect(savesOf(bite)).toEqual([
      {
        ability: 'constitution',
        dc: 11,
        damageOnFailure: [{ average: 10, dice: '3d6', type: 'poison' }],
      },
    ]);
  });

  it('Giant Scorpion Sting (SRD p. 378): the half-on-success branch changes poison only, never the piercing hit', () => {
    const sting = entry('creature:giant-scorpion', 'Sting');
    expect(hitDamageOf(sting)).toEqual([
      { average: 7, dice: '1d10 + 2', type: 'piercing' },
    ]);
    expect(savesOf(sting)).toEqual([
      {
        ability: 'constitution',
        dc: 12,
        damageOnSuccess: 'half',
        damageOnFailure: [{ average: 22, dice: '4d10', type: 'poison' }],
      },
    ]);
  });

  it('keeps flat hit damage as the hit when the save owns the dice damage (Spider, Poisonous Snake)', () => {
    expect(hitDamageOf(entry('creature:spider', 'Bite'))).toEqual([
      { amount: 1, type: 'piercing' },
    ]);
    expect(hitDamageOf(entry('creature:poisonous-snake', 'Bite'))).toEqual([
      { amount: 1, type: 'piercing' },
    ]);
  });

  it('Guardian Naga Spit Poison (SRD p. 234): all damage is save-owned; the attack carries none', () => {
    const spit = entry('creature:guardian-naga', 'Spit Poison');
    expect(mechanicsOf(spit).attacks).toEqual([
      expect.not.objectContaining({ hitDamage: expect.anything() }),
    ]);
    expect(savesOf(spit)[0].damageOnFailure).toEqual([
      { average: 45, dice: '10d8', type: 'poison' },
    ]);
  });

  it('controls: extra on-hit poison plus a separate condition save stays hit damage (Bone Devil, Erinyes, Ettercap, Balor)', () => {
    for (const [key, name, extra] of [
      ['creature:bone-devil', 'Sting', 'poison'],
      ['creature:erinyes', 'Longbow', 'poison'],
      ['creature:ettercap', 'Bite', 'poison'],
      ['creature:balor', 'Whip', 'fire'],
    ] as const) {
      const value = entry(key, name);
      expect(
        hitDamageOf(value).map((term) => term.type),
        key,
      ).toContain(extra);
      expect(savesOf(value)[0].damageOnFailure, key).toBeUndefined();
    }
  });

  it('derives the same routing from the printed text without the pack (grammar unit)', () => {
    const mechanics = deriveCreatureEntryMechanics(
      'Bite',
      'Melee Weapon Attack: +4 to hit, reach 5 ft., one creature. Hit: 4 (1d4 + 2) piercing damage, and the target must succeed on a DC 11 Constitution saving throw or take 10 (3d6) poison damage.',
    );
    expect(mechanics.damage).toEqual([
      { average: 4, dice: '1d4 + 2', type: 'piercing' },
    ]);
    expect((mechanics.saves as Json[])[0].damageOnFailure).toEqual([
      { average: 10, dice: '3d6', type: 'poison' },
    ]);
  });
});

describe('L1-F4: an all-damage resistance never swallows a printed exception', () => {
  it('Empty Body (SRD p. 28) "resistance to all damage but force damage" projects no all-damage resistance', () => {
    const emptyBody = byKey('feature:monk:empty-body');
    expect(String((emptyBody.data as Json).description)).toContain(
      'resistance to all damage but force damage',
    );
    expect(JSON.stringify(emptyBody.data)).not.toContain('damageResistance');
  });

  it('rejects any following exception form on the all-damage grammar, and keeps the unqualified positive', () => {
    const effects = (text: string): Json[] =>
      (
        (deriveFeatureMechanics(text).effects as Json[] | undefined) ?? []
      ).filter((effect) => effect.kind === 'damageResistance');
    for (const exception of [
      'but force damage',
      'except force damage',
      'other than force damage',
    ]) {
      expect(
        effects(`You also have resistance to all damage ${exception}.`),
      ).toEqual([]);
    }
    expect(effects('You have resistance to all damage.')).toEqual([
      { kind: 'damageResistance', types: 'all' },
    ]);
  });

  it('controls: Armor of Invulnerability keeps its magical exclusion; Petrified keeps all-damage resistance', () => {
    const armor = JSON.stringify(
      byKey('magic-item:armor-of-invulnerability').data,
    );
    expect(armor).toContain(
      '{"id":"c2-static-armor-invulnerability-resistance","kind":"damageResistance","types":"all","excludes":["magical damage"]}',
    );
    expect(JSON.stringify(byKey('condition:petrified').data)).toContain(
      '{"kind":"damageResistance","subject":"conditioned","damage":"all"}',
    );
  });
});

describe('L1-F3: spell roll modifiers come only from the reviewed census, with the printed holder', () => {
  const modifiersOf = (key: string): Json[] =>
    (
      ((byKey(key).data as Json).mechanics as Json | undefined)?.effects as
        | Json[]
        | undefined
    )?.filter((effect) => effect.kind === 'rollModifier') ?? [];

  it('Guiding Bolt (SRD pp. 151-152): the next attack roll AGAINST the target has advantage; the holder is the attacker, not the caster', () => {
    expect(modifiersOf('spell:guiding-bolt')).toEqual([
      {
        kind: 'rollModifier',
        mode: 'advantage',
        holder: 'attackers-against-target',
        rolls: [
          {
            category: 'attack',
            occurrence: { kind: 'next', quote: 'the next attack roll' },
          },
        ],
        gates: [{ kind: 'on-hit', quote: 'On a hit' }],
        window: { kind: 'until', quote: 'before the end of your next turn' },
      },
    ]);
  });

  it('Irresistible Dance (SRD p. 158): OTHER creatures have advantage on attack rolls against the target', () => {
    const attackers = modifiersOf('spell:irresistible-dance').filter(
      (effect) => effect.holder === 'attackers-against-target',
    );
    expect(attackers).toHaveLength(1);
    expect(attackers[0]).toMatchObject({
      mode: 'advantage',
      rolls: [{ category: 'attack' }],
    });
  });

  it('Holy Aura (SRD p. 155): both grants belong to the creatures chosen within 30 feet at casting, never the caster by default', () => {
    const chosen = {
      kind: 'rollModifier',
      area: {
        shape: 'radius',
        feet: 30,
        quote: 'in a 30-foot radius around you',
      },
      selectionQuote:
        'Creatures of your choice in that radius when you cast this spell',
      window: { kind: 'until', quote: 'until the spell ends' },
    };
    expect(modifiersOf('spell:holy-aura')).toEqual([
      {
        ...chosen,
        mode: 'advantage',
        holder: 'creatures-in-area',
        rolls: [{ category: 'savingThrow' }],
      },
      {
        ...chosen,
        mode: 'disadvantage',
        holder: 'attackers-against-target',
        rolls: [{ category: 'attack' }],
        // An attack by one chosen creature on another is not penalized.
        gates: [
          {
            kind: 'quoted',
            quote:
              'other creatures have disadvantage on attack rolls against them',
          },
        ],
      },
    ]);
  });

  it.each([
    ['spell:dominate-beast', 'advantage', 'target'],
    ['spell:dominate-monster', 'advantage', 'target'],
    ['spell:dominate-person', 'advantage', 'target'],
    ['spell:blur', 'disadvantage', 'attackers-against-holder'],
    ['spell:hunters-mark', 'advantage', 'self'],
    ['spell:shocking-grasp', 'advantage', 'self'],
    ['spell:haste', 'advantage', 'target'],
    ['spell:resurrection', 'disadvantage', 'self'],
    ['spell:vicious-mockery', 'disadvantage', 'target'],
  ])('%s keeps its printed holder: %s for %s', (key, mode, holder) => {
    expect(
      modifiersOf(key).map((effect) => [effect.mode, effect.holder]),
    ).toEqual([[mode, holder]]);
  });

  it('each modifier keeps the role, roll or branch its spell prints (eshyra-o5pb.4.9 R8)', () => {
    const only = (key: string): Json => {
      const found = modifiersOf(key);
      expect(found, key).toHaveLength(1);
      return found[0] as Json;
    };
    const firstRoll = (effect: Json | undefined): Json =>
      ((effect?.rolls ?? []) as Json[])[0] ?? {};
    // The save to resist the charm, not the later damage-triggered save.
    for (const key of [
      'spell:dominate-beast',
      'spell:dominate-monster',
      'spell:dominate-person',
    ]) {
      expect(firstRoll(only(key)).purposeQuote, key).toBe(
        'succeed on a Wisdom saving throw or be charmed by you for the duration',
      );
    }
    // The spell targets an object; its holder or wearer is penalized.
    expect(only('spell:heat-metal')).toMatchObject({
      holder: 'quoted',
      holderQuote:
        'a creature is holding or wearing the object and takes the damage from it',
    });
    // A per-attacker gate, not a sight-dependent attack scope.
    expect(only('spell:faerie-fire')).toMatchObject({
      rolls: [{ category: 'attack' }],
      target: { kind: 'quoted', quote: 'an affected creature or object' },
      gates: [{ kind: 'can-perceive', quote: 'if the attacker can see it' }],
    });
    expect(
      modifiersOf('spell:arcane-hand').map(
        (effect) => firstRoll(effect).purposeQuote,
      ),
    ).toEqual([
      'push a creature within 5 feet of it in a direction you choose',
      'resolve the grapple',
    ]);
    expect(firstRoll(only('spell:meld-into-stone')).purposeQuote).toBe(
      'to hear sounds outside it',
    );
    expect(
      firstRoll(modifiersOf('spell:protection-from-evil-and-good')[0])
        .purposeQuote,
    ).toBe('new saving throw against the relevant effect');
  });

  it('prose derivation emits no rollModifier: the census is the sole source', () => {
    const spell: SpellExtraction = {
      name: 'Test Spell',
      level: 1,
      school: 'evocation',
      ritual: false,
      castingTime: '1 action',
      range: '60 feet',
      components: { verbal: true, somatic: true, material: false },
      duration: 'Instantaneous',
      description:
        'The target takes 1d4 psychic damage and has disadvantage on the next attack roll it makes. You have advantage on saving throws.',
      sourcePage: 1,
    };
    const effects =
      (deriveSpellMechanics(spell).effects as Json[] | undefined) ?? [];
    expect(effects.filter((effect) => effect.kind === 'rollModifier')).toEqual(
      [],
    );
  });
});

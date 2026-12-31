import { describe, expect, it } from 'vitest';
import { getBundledDnd5eSrdPack } from '../src/rules/bundledSrdPack.js';

/**
 * Committed-pack assertions for the eshyra-o9bd.18.7.9 membership
 * corrections: deterministic creature entries and spells that PRs #396/#397
 * accepted as prose/metadata-only now carry typed mechanics. These pin the
 * exact structures of representative and high-risk corrections so a grammar
 * regression cannot silently drop them back into the accepted buckets.
 */

type Entry = {
  name: string;
  text: string;
  mechanics?: { effects?: unknown[] };
};

function creatureEntry(key: string, section: string, name: string): Entry {
  const record = getBundledDnd5eSrdPack().records.find(
    (candidate) => candidate.key === key,
  );
  expect(record, `${key} must exist`).toBeDefined();
  const data = record?.data as Record<string, unknown>;
  const entries =
    section === 'legendaryActions'
      ? ((data.legendaryActions as Record<string, unknown>).entries as Entry[])
      : (data[section] as Entry[]);
  const entry = entries.find((candidate) => candidate.name === name);
  expect(entry, `${key}#${section}:${name} must exist`).toBeDefined();
  return entry as Entry;
}

function spellEffects(key: string): unknown[] {
  const record = getBundledDnd5eSrdPack().records.find(
    (candidate) => candidate.key === key,
  );
  expect(record, `${key} must exist`).toBeDefined();
  const mechanics = (record?.data as Record<string, unknown>)?.mechanics as {
    effects?: unknown[];
  };
  expect(mechanics.effects, `${key} must carry typed effects`).toBeDefined();
  return mechanics.effects as unknown[];
}

function spellAmbiguities(key: string): unknown[] | undefined {
  const record = getBundledDnd5eSrdPack().records.find(
    (candidate) => candidate.key === key,
  );
  expect(record, `${key} must exist`).toBeDefined();
  const mechanics = (record?.data as Record<string, unknown>)?.mechanics as {
    ambiguities?: unknown[];
  };
  return mechanics.ambiguities;
}

describe('corrected creature accepted-prose entries (eshyra-o9bd.18.7.9)', () => {
  it('C4 Reckless projects one linked optional bargain on exactly two reviewed refs', () => {
    const recklessAttack = {
      kind: 'recklessAttack',
      activation: { timing: 'start-of-turn', optional: true },
    };
    // Both sides of the bargain, beside the procedure and tied to the same
    // start-of-turn election: its own melee weapon attacks this turn, and
    // every attack against it until its next turn starts.
    const bargain = (name: string) => {
      const activation = {
        kind: 'elective',
        quote: `At the start of its turn, the ${name} can gain advantage`,
      };
      return [
        recklessAttack,
        {
          kind: 'rollModifier',
          mode: 'advantage',
          holder: 'self',
          rolls: [{ category: 'attack', attackForm: ['melee', 'weapon'] }],
          activation,
          window: {
            kind: 'duration',
            quote: 'during that turn',
            duration: { kind: 'special' },
          },
        },
        {
          kind: 'rollModifier',
          mode: 'advantage',
          holder: 'attackers-against-holder',
          rolls: [{ category: 'attack' }],
          activation,
          window: { kind: 'until', quote: 'until the start of its next turn' },
        },
      ];
    };
    expect(
      creatureEntry('creature:berserker', 'traits', 'Reckless').mechanics
        ?.effects,
    ).toEqual(bargain('berserker'));
    expect(
      creatureEntry('creature:minotaur', 'traits', 'Reckless').mechanics
        ?.effects,
    ).toEqual(bargain('minotaur'));

    const recklessRefs = getBundledDnd5eSrdPack().records.flatMap((record) => {
      if (record.kind !== 'creature') return [];
      const data = record.data as Record<string, unknown>;
      return (['traits', 'actions', 'reactions'] as const).flatMap((section) =>
        (Array.isArray(data[section])
          ? (data[section] as Entry[])
          : []
        ).flatMap((entry) =>
          entry.mechanics?.effects?.some(
            (effect) =>
              typeof effect === 'object' &&
              effect !== null &&
              (effect as { kind?: unknown }).kind === 'recklessAttack',
          )
            ? [`${record.key}#${section}:${entry.name}`]
            : [],
        ),
      );
    });
    expect(recklessRefs.sort()).toEqual([
      'creature:berserker#traits:Reckless',
      'creature:minotaur#traits:Reckless',
    ]);
  });

  it('C8 Rampage projects exactly the two reviewed trigger-linked bonus actions', () => {
    const rampage = {
      kind: 'triggeredBonusAction',
      trigger: {
        event: 'reduce-creature-to-0-hit-points',
        attackType: 'melee',
        timing: 'on-its-turn',
      },
      action: { movement: 'up-to-half-speed', attack: 'bite' },
    };
    expect(
      creatureEntry('creature:giant-hyena', 'traits', 'Rampage').mechanics
        ?.effects,
    ).toEqual([rampage]);
    expect(
      creatureEntry('creature:gnoll', 'traits', 'Rampage').mechanics?.effects,
    ).toEqual([rampage]);

    const rampageRefs = getBundledDnd5eSrdPack().records.flatMap((record) => {
      if (record.kind !== 'creature') return [];
      const traits = (record.data as Record<string, unknown>).traits;
      if (!Array.isArray(traits)) return [];
      return (traits as Entry[]).flatMap((entry) =>
        entry.mechanics?.effects?.some(
          (effect) =>
            typeof effect === 'object' &&
            effect !== null &&
            (effect as { kind?: unknown }).kind === 'triggeredBonusAction',
        )
          ? [`${record.key}#traits:${entry.name}`]
          : [],
      );
    });
    expect(rampageRefs.sort()).toEqual([
      'creature:giant-hyena#traits:Rampage',
      'creature:gnoll#traits:Rampage',
    ]);
  });

  it('C9 projects exactly the four reviewed residual creature entries', () => {
    const soundAlarm = {
      kind: 'soundAlarm',
      rangeFeet: 30,
      audibleFeet: 300,
      trigger: 'bright-light-or-creature-within-range',
      continuesAfterDisturbanceLeavesDice: '1d4',
      continuationUnit: 'shrieker-turns',
    };
    const bodyDisposal = {
      kind: 'onDeathBodyDisposal',
      manner: 'disintegrates',
      equipment: 'left-behind',
    };
    const reactionAcBonus = {
      kind: 'reactionAcBonus',
      cost: 'reaction',
      trigger: 'attack-against-amulet-wearer',
      amount: 2,
      rangeFeet: 5,
      subject: 'amulet-wearer',
      duration: 'against-triggering-attack',
    };
    expect(
      creatureEntry('creature:shrieker', 'reactions', 'Shriek').mechanics
        ?.effects,
    ).toEqual([soundAlarm]);
    expect(
      creatureEntry('creature:djinni', 'traits', 'Elemental Demise').mechanics
        ?.effects,
    ).toEqual([bodyDisposal]);
    expect(
      creatureEntry('creature:efreeti', 'traits', 'Elemental Demise').mechanics
        ?.effects,
    ).toEqual([bodyDisposal]);
    expect(
      creatureEntry('creature:shield-guardian', 'reactions', 'Shield').mechanics
        ?.effects,
    ).toEqual([reactionAcBonus]);

    const c9Refs = getBundledDnd5eSrdPack().records.flatMap((record) => {
      if (record.kind !== 'creature') return [];
      const data = record.data as Record<string, unknown>;
      return (['traits', 'actions', 'reactions'] as const).flatMap((section) =>
        (Array.isArray(data[section])
          ? (data[section] as Entry[])
          : []
        ).flatMap((entry) =>
          entry.mechanics?.effects?.some(
            (effect) =>
              typeof effect === 'object' &&
              effect !== null &&
              ['soundAlarm', 'onDeathBodyDisposal', 'reactionAcBonus'].includes(
                (effect as { kind?: unknown }).kind as string,
              ),
          )
            ? [`${record.key}#${section}:${entry.name}`]
            : [],
        ),
      );
    });
    expect(c9Refs.sort()).toEqual([
      'creature:djinni#traits:Elemental Demise',
      'creature:efreeti#traits:Elemental Demise',
      'creature:shield-guardian#reactions:Shield',
      'creature:shrieker#reactions:Shriek',
    ]);
  });

  it('C7 Berserk projects exactly the two reviewed state machines', () => {
    const transitions = (hitPointsAtMost: number) => [
      {
        id: 'low-hit-points-entry',
        from: 'calm',
        to: 'berserk',
        trigger: 'start-of-turn-at-or-below-hit-points',
        hitPointsAtMost,
        roll: { die: 'd6', entersOn: 6 },
      },
      {
        id: 'berserk-turn-behavior',
        from: 'berserk',
        to: 'berserk',
        trigger: 'each-turn',
        behavior: {
          action: 'attack',
          target: 'nearest-visible-creature',
          fallback: {
            when: 'no-creature-near-enough-to-move-to-and-attack',
            target: 'object',
            preference: 'smaller-than-self',
          },
        },
      },
      {
        id: 'destroyed-exit',
        from: 'berserk',
        to: 'destroyed',
        trigger: 'destroyed',
      },
      {
        id: 'fully-healed-exit',
        from: 'berserk',
        to: 'calm',
        trigger: 'all-hit-points-regained',
      },
    ];
    const clay = {
      kind: 'berserk',
      initialState: 'calm',
      transitions: transitions(60),
    };
    const flesh = {
      kind: 'berserk',
      initialState: 'calm',
      transitions: [
        ...transitions(40),
        {
          id: 'creator-calming-exit',
          from: 'berserk',
          to: 'calm',
          trigger: 'creator-calming-check',
          actor: 'creator',
          rangeFeet: 60,
          requiresHearing: true,
          cost: 'action',
          check: { dc: 15, ability: 'charisma', skill: 'persuasion' },
          outcome: 'on-success',
        },
      ],
      reentryEligibility: {
        after: 'creator-calming-exit',
        trigger: 'damage-while-at-or-below-hit-points',
        hitPointsAtMost: 40,
        disposition: 'model-adjudicated',
        sourceOutcome: 'might-go-berserk-again',
      },
    };
    expect(
      creatureEntry('creature:clay-golem', 'traits', 'Berserk').mechanics
        ?.effects,
    ).toEqual([clay]);
    expect(
      creatureEntry('creature:flesh-golem', 'traits', 'Berserk').mechanics
        ?.effects,
    ).toEqual([flesh]);

    const berserkRefs = getBundledDnd5eSrdPack().records.flatMap((record) => {
      if (record.kind !== 'creature') return [];
      const data = record.data as Record<string, unknown>;
      const traits = Array.isArray(data.traits) ? (data.traits as Entry[]) : [];
      return traits.flatMap((entry) =>
        entry.mechanics?.effects?.some(
          (effect) =>
            typeof effect === 'object' &&
            effect !== null &&
            (effect as { kind?: unknown }).kind === 'berserk',
        )
          ? [`${record.key}#traits:${entry.name}`]
          : [],
      );
    });
    expect(berserkRefs.sort()).toEqual([
      'creature:clay-golem#traits:Berserk',
      'creature:flesh-golem#traits:Berserk',
    ]);
  });

  it('C6 damage absorption projects all four reviewed traits exactly', () => {
    const expected = new Map([
      ['creature:clay-golem', ['Acid Absorption', 'acid']],
      ['creature:flesh-golem', ['Lightning Absorption', 'lightning']],
      ['creature:iron-golem', ['Fire Absorption', 'fire']],
      ['creature:shambling-mound', ['Lightning Absorption', 'lightning']],
    ]);
    for (const [key, [name, type]] of expected) {
      expect(creatureEntry(key, 'traits', name).mechanics?.effects).toEqual([
        {
          kind: 'damageAbsorption',
          type,
          damageTaken: 'none',
          healing: 'damage-dealt',
        },
      ]);
    }
  });

  it('C5 Split projects exactly the two reviewed reactions', () => {
    const split = {
      kind: 'splitOnDamage',
      damageTypes: ['lightning', 'slashing'],
      minimumSize: 'medium',
      minimumHitPoints: 10,
      resultingCreatureCount: 2,
      hitPointsFraction: 'half-rounded-down',
      sizeCategoriesDown: 1,
    };
    expect(
      creatureEntry('creature:black-pudding', 'reactions', 'Split').mechanics
        ?.effects,
    ).toEqual([split]);
    expect(
      creatureEntry('creature:ochre-jelly', 'reactions', 'Split').mechanics
        ?.effects,
    ).toEqual([split]);

    const splitRefs = getBundledDnd5eSrdPack().records.flatMap((record) => {
      if (record.kind !== 'creature') return [];
      const data = record.data as Record<string, unknown>;
      const sections: Array<
        ['traits' | 'actions' | 'reactions' | 'legendaryActions', unknown[]]
      > = (['traits', 'actions', 'reactions'] as const).map((section) => [
        section,
        Array.isArray(data[section]) ? data[section] : [],
      ]);
      const legendaryActions = data.legendaryActions as
        | Record<string, unknown>
        | undefined;
      if (legendaryActions !== undefined) {
        sections.push([
          'legendaryActions',
          Array.isArray(legendaryActions.entries)
            ? legendaryActions.entries
            : [],
        ]);
      }
      return sections.flatMap(([section, entries]) =>
        entries.flatMap((candidate) => {
          const entry = candidate as Entry;
          const effects = entry.mechanics?.effects ?? [];
          return effects.some(
            (effect) =>
              typeof effect === 'object' &&
              effect !== null &&
              (effect as { kind?: unknown }).kind === 'splitOnDamage',
          )
            ? [`${record.key}#${section}:${entry.name}`]
            : [];
        }),
      );
    });
    expect(splitRefs.sort()).toEqual([
      'creature:black-pudding#reactions:Split',
      'creature:ochre-jelly#reactions:Split',
    ]);
  });

  it('C1 changeShape projects every reviewed entry and pins the five contract grammars', () => {
    const c1Entries: ReadonlyArray<readonly [string, string, string]> = [
      ['creature:adult-bronze-dragon', 'actions', 'Change Shape'],
      ['creature:adult-gold-dragon', 'actions', 'Change Shape'],
      ['creature:adult-silver-dragon', 'actions', 'Change Shape'],
      ['creature:ancient-brass-dragon', 'actions', 'Change Shape'],
      ['creature:ancient-bronze-dragon', 'actions', 'Change Shape'],
      ['creature:ancient-copper-dragon', 'actions', 'Change Shape'],
      ['creature:ancient-gold-dragon', 'actions', 'Change Shape'],
      ['creature:ancient-silver-dragon', 'actions', 'Change Shape'],
      ['creature:couatl', 'actions', 'Change Shape'],
      ['creature:deva', 'actions', 'Change Shape'],
      ['creature:night-hag', 'actions', 'Change Shape'],
      ['creature:oni', 'actions', 'Change Shape'],
      ['creature:doppelganger', 'traits', 'Shapechanger'],
      ['creature:imp', 'traits', 'Shapechanger'],
      ['creature:quasit', 'traits', 'Shapechanger'],
      ['creature:mimic', 'traits', 'Shapechanger'],
      ['creature:succubus-incubus', 'traits', 'Shapechanger'],
      ['creature:werebear', 'traits', 'Shapechanger'],
      ['creature:wereboar', 'traits', 'Shapechanger'],
      ['creature:wererat', 'traits', 'Shapechanger'],
      ['creature:weretiger', 'traits', 'Shapechanger'],
      ['creature:werewolf', 'traits', 'Shapechanger'],
    ];
    for (const [key, section, name] of c1Entries) {
      expect(
        creatureEntry(key, section, name).mechanics?.effects,
        `${key}#${section}:${name}`,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'changeShape' }),
        ]),
      );
    }

    expect(
      creatureEntry('creature:adult-bronze-dragon', 'actions', 'Change Shape')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'changeShape',
        cost: 'action',
        forms: [
          {
            kind: 'category',
            types: ['humanoid', 'beast'],
            maxChallenge: 'own',
          },
        ],
        statistics: {
          model: 'retain-listed',
          retains: [
            'alignment',
            'hit points',
            'Hit Dice',
            'ability to speak',
            'proficiencies',
            'Legendary Resistance and lair actions',
            'Intelligence, Wisdom, and Charisma scores',
            'this action',
          ],
        },
        equipment: { disposition: 'absorbed-or-borne' },
        reversion: { on: ['death'] },
        excludedCapabilities: ['class-features', 'legendary-actions'],
      },
    ]);
    expect(
      creatureEntry('creature:couatl', 'actions', 'Change Shape').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'changeShape',
        cost: 'action',
        forms: [
          {
            kind: 'category',
            types: ['humanoid', 'beast'],
            maxChallenge: 'own',
          },
        ],
        statistics: {
          model: 'retain-listed',
          retains: ['game statistics', 'ability to speak'],
          replaces: [
            'AC',
            'movement modes',
            'Strength',
            'Dexterity',
            'other actions',
          ],
          gainsMissingCapabilities: true,
        },
        equipment: { disposition: 'absorbed-or-borne' },
        reversion: { on: ['death'] },
        excludedCapabilities: [
          'class-features',
          'legendary-actions',
          'lair-actions',
        ],
        retainedCapabilities: [
          { name: 'bite', whenFormHas: { attack: 'bite' } },
        ],
      },
    ]);
    expect(
      creatureEntry('creature:oni', 'actions', 'Change Shape').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'changeShape',
        cost: 'action',
        forms: [
          { kind: 'descriptor', sizes: ['small', 'medium'], type: 'humanoid' },
          { kind: 'descriptor', sizes: ['large'], type: 'giant' },
        ],
        statistics: { model: 'same-except', except: ['size'] },
        equipment: {
          disposition: 'specific',
          items: [
            {
              name: 'glaive',
              behavior: 'transforms-with-form',
              revertsOnDeath: true,
            },
          ],
        },
        reversion: { on: ['death'] },
      },
    ]);
    expect(
      creatureEntry('creature:imp', 'traits', 'Shapechanger').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'changeShape',
        cost: 'action',
        forms: [
          { kind: 'fixed', name: 'rat', speedOverrides: { walk: 20 } },
          {
            kind: 'fixed',
            name: 'raven',
            speedOverrides: { walk: 20, fly: 60 },
          },
          {
            kind: 'fixed',
            name: 'spider',
            speedOverrides: { walk: 20, climb: 20 },
          },
        ],
        statistics: { model: 'same-except', except: ['speed'] },
        equipment: { disposition: 'not-transformed' },
        reversion: { on: ['death'] },
      },
    ]);
    expect(
      creatureEntry('creature:werebear', 'traits', 'Shapechanger').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'changeShape',
        cost: 'action',
        forms: [
          {
            kind: 'statline-variant',
            variant: 'bear-humanoid hybrid',
            size: 'large',
            statlineRefs: [
              {
                kind: 'armor-class-variant',
                condition: 'in bear and hybrid form',
              },
              { kind: 'speed-variant', condition: 'in bear or hybrid form' },
            ],
          },
          {
            kind: 'statline-variant',
            variant: 'bear',
            size: 'large',
            statlineRefs: [
              {
                kind: 'armor-class-variant',
                condition: 'in bear and hybrid form',
              },
              { kind: 'speed-variant', condition: 'in bear or hybrid form' },
            ],
          },
        ],
        statistics: { model: 'same-except', except: ['size', 'ac'] },
        equipment: { disposition: 'not-transformed' },
        reversion: { on: ['death'] },
      },
    ]);
  });

  it('Hydra Multiattack is a per-head formula, Medusa an either/or option set, Violet Fungus a dice count', () => {
    expect(
      creatureEntry('creature:hydra', 'actions', 'Multiattack').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'multiattack',
        attacksFormula: 'one-per-head',
        attackName: 'bite',
      },
    ]);
    expect(
      creatureEntry('creature:medusa', 'actions', 'Multiattack').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'multiattack',
        options: [
          { attacks: 3, attackType: 'melee' },
          { attacks: 2, attackType: 'ranged' },
        ],
      },
    ]);
    expect(
      creatureEntry('creature:violet-fungus', 'actions', 'Multiattack')
        .mechanics?.effects,
    ).toEqual([{ kind: 'multiattack', attacksDice: '1d4' }]);
  });

  it('Marilith Multiattack carries the complete routine breakdown', () => {
    expect(
      creatureEntry('creature:marilith', 'actions', 'Multiattack').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'multiattack',
        attacks: 7,
        routine: [
          { attacks: 6, attack: 'longswords' },
          { attacks: 1, attack: 'tail' },
        ],
      },
    ]);
  });

  it('Nimble Escape and Cunning Action are typed bonus-action option sets', () => {
    expect(
      creatureEntry('creature:goblin', 'traits', 'Nimble Escape').mechanics
        ?.effects,
    ).toEqual([{ kind: 'bonusAction', options: ['disengage', 'hide'] }]);
    expect(
      creatureEntry('creature:spy', 'traits', 'Cunning Action').mechanics
        ?.effects,
    ).toEqual([
      { kind: 'bonusAction', options: ['dash', 'disengage', 'hide'] },
    ]);
  });

  it('legendary Attack/Move/Teleport references are typed', () => {
    expect(
      creatureEntry('creature:tarrasque', 'legendaryActions', 'Attack')
        .mechanics?.effects,
    ).toEqual([{ kind: 'makeAttack', options: ['claw', 'tail'] }]);
    expect(
      creatureEntry('creature:tarrasque', 'legendaryActions', 'Move').mechanics
        ?.effects,
    ).toEqual([{ kind: 'moveUpTo', amount: 'half-speed' }]);
    expect(
      creatureEntry('creature:vampire', 'legendaryActions', 'Move').mechanics
        ?.effects,
    ).toEqual([
      { kind: 'moveUpTo', amount: 'speed', withoutOpportunityAttacks: true },
    ]);
    expect(
      creatureEntry('creature:balor', 'actions', 'Teleport').mechanics?.effects,
    ).toEqual([{ kind: 'teleport', distanceFeet: 120 }]);
  });

  it('Ice Walk keeps BOTH the climb rule and the difficult-terrain rule (SRD "extra moment" typo)', () => {
    expect(
      creatureEntry('creature:adult-white-dragon', 'traits', 'Ice Walk')
        .mechanics?.effects,
    ).toEqual([
      { kind: 'climbWithoutCheck', surfaces: 'icy' },
      { kind: 'ignoreDifficultTerrain', terrain: ['ice', 'snow'] },
    ]);
  });

  it('Reflective Carapace, Corrode Metal, and Grasping Tendrils carry complete structures', () => {
    expect(
      creatureEntry('creature:tarrasque', 'traits', 'Reflective Carapace')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'spellReflection',
        roll: 'd6',
        unaffectedOnMaximum: 5,
        reflectedOn: 6,
      },
    ]);
    expect(
      creatureEntry('creature:gray-ooze', 'traits', 'Corrode Metal').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'weaponCorrosion',
        penaltyPerHit: -1,
        destroyedAtPenalty: -5,
        ammunitionDestroyedOnHit: true,
      },
    ]);
    expect(
      creatureEntry('creature:roper', 'traits', 'Grasping Tendrils').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'attackableAppendage',
        appendage: 'tendril',
        ac: 20,
        hitPoints: 10,
        immunities: 'poison and psychic damage',
        maximumCount: 6,
        breakDc: 15,
        breakAbility: 'strength',
        regrowsNextTurn: true,
      },
    ]);
  });

  it('movement traits are typed: Spider Climb, Web Walker, Amorphous, Earth Glide, Tunneler, Tree Stride', () => {
    expect(
      creatureEntry('creature:giant-spider', 'traits', 'Spider Climb').mechanics
        ?.effects,
    ).toEqual([{ kind: 'climbWithoutCheck' }]);
    expect(
      creatureEntry('creature:giant-spider', 'traits', 'Web Walker').mechanics
        ?.effects,
    ).toEqual([{ kind: 'ignoreMovementRestriction', source: 'webbing' }]);
    expect(
      creatureEntry('creature:black-pudding', 'traits', 'Amorphous').mechanics
        ?.effects,
    ).toEqual([{ kind: 'moveThroughNarrowSpaces', widthInches: 1 }]);
    expect(
      creatureEntry('creature:earth-elemental', 'traits', 'Earth Glide')
        .mechanics?.effects,
    ).toEqual([{ kind: 'earthGlide' }]);
    expect(
      creatureEntry('creature:purple-worm', 'traits', 'Tunneler').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'tunneler',
        solidRockBurrowSpeedMultiplier: 0.5,
        tunnelDiameterFeet: 10,
      },
    ]);
    expect(
      creatureEntry('creature:dryad', 'traits', 'Tree Stride').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'teleport',
        via: 'living-trees',
        distanceFeet: 60,
        movementCostFeet: 10,
      },
    ]);
    expect(
      creatureEntry('creature:air-elemental', 'traits', 'Air Form').mechanics
        ?.effects,
    ).toEqual([
      { kind: 'moveThroughNarrowSpaces', widthInches: 1 },
      { kind: 'enterHostileSpace' },
    ]);
  });

  it('light and sense traits are typed, including the hyphen-split Illumination texts', () => {
    expect(
      creatureEntry('creature:nightmare', 'traits', 'Illumination').mechanics
        ?.effects,
    ).toEqual([
      { kind: 'light', level: 'bright', radiusFeet: 10, dimAdditionalFeet: 10 },
    ]);
    expect(
      creatureEntry('creature:fire-elemental', 'traits', 'Illumination')
        .mechanics?.effects,
    ).toEqual([
      { kind: 'light', level: 'bright', radiusFeet: 30, dimAdditionalFeet: 30 },
    ]);
    expect(
      creatureEntry('creature:will-o-wisp', 'traits', 'Variable Illumination')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'light',
        level: 'bright',
        radiusFeetMinimum: 5,
        radiusFeetMaximum: 20,
        dimAdditionalFeetEqualsRadius: true,
        variable: true,
      },
      { kind: 'bonusAction', options: ['alter-light-radius'] },
    ]);
    expect(
      creatureEntry('creature:imp', 'traits', 'Devil’s Sight').mechanics
        ?.effects,
    ).toEqual([{ kind: 'seeInMagicalDarkness' }]);
    expect(
      creatureEntry('creature:ghost', 'traits', 'Ethereal Sight').mechanics
        ?.effects,
    ).toEqual([{ kind: 'sense', sense: 'ethereal-sight', rangeFeet: 60 }]);
    expect(
      creatureEntry('creature:giant-spider', 'traits', 'Web Sense').mechanics
        ?.effects,
    ).toEqual([{ kind: 'sense', sense: 'web-sense' }]);
  });

  it('deterministic defense traits are typed: Damage Transfer, Bound, Harmed by Running Water, Swarm', () => {
    expect(
      creatureEntry('creature:cloaker', 'traits', 'Damage Transfer').mechanics
        ?.effects,
    ).toEqual([{ kind: 'damageTransfer', portion: 'half', rounding: 'down' }]);
    expect(
      creatureEntry('creature:shield-guardian', 'traits', 'Bound').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'damageTransfer',
        portion: 'half',
        rounding: 'up',
        from: 'amulet-wearer',
        rangeFeet: 60,
      },
      { kind: 'sense', sense: 'bound-amulet-location' },
    ]);
    expect(
      creatureEntry('creature:vampire', 'traits', 'Harmed by Running Water')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'recurringDamage',
        amount: 20,
        type: 'acid',
        trigger: 'ends-turn-in-running-water',
      },
    ]);
    expect(
      creatureEntry('creature:swarm-of-rats', 'traits', 'Swarm').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'swarm',
        canOccupyOtherCreaturesSpace: true,
        cannotRegainHitPoints: true,
        cannotGainTemporaryHitPoints: true,
      },
    ]);
  });

  it('re-audited action entries are typed: Read Thoughts, Illusory Appearance, Flying Sword, Create Specter', () => {
    const readThoughts = creatureEntry(
      'creature:doppelganger',
      'actions',
      'Read Thoughts',
    ).mechanics?.effects as Array<Record<string, unknown>>;
    expect(readThoughts[0]).toEqual({
      kind: 'sense',
      sense: 'read-surface-thoughts',
      rangeFeet: 60,
    });
    // The Wisdom (Insight) and Charisma (Deception, Intimidation, Persuasion)
    // checks are census-typed rollModifier entries, one per printed ability so
    // each skill keeps the ability the print pairs it with.
    expect(
      readThoughts
        .filter((e) => e.kind === 'rollModifier')
        .map((e) => (e.rolls as Array<Record<string, unknown>>)[0]),
    ).toEqual([
      expect.objectContaining({ ability: ['wisdom'], skill: ['Insight'] }),
      expect.objectContaining({
        ability: ['charisma'],
        skill: ['Deception', 'Intimidation', 'Persuasion'],
      }),
    ]);
    expect(
      creatureEntry('creature:green-hag', 'actions', 'Illusory Appearance')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'illusoryDisguise',
        discernDc: 20,
        ability: 'intelligence',
        skill: 'investigation',
        inspectionCost: 'action',
        endCost: 'bonus-action',
      },
    ]);
    expect(
      creatureEntry('creature:solar', 'actions', 'Flying Sword').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'hoveringWeapon',
        weapon: 'greatsword',
        releaseRangeFeet: 5,
        commandCost: 'bonus-action',
        commandFlyFeet: 50,
        commandOptions: ['make-one-attack', 'return-to-hand'],
      },
    ]);
    expect(
      creatureEntry('creature:wraith', 'actions', 'Create Specter').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'summonCreature',
        creature: 'specter',
        rangeFeet: 10,
        target: 'humanoid dead no longer than 1 minute that died violently',
        maximumControlled: 7,
      },
    ]);
  });

  it('remaining deterministic traits: Inscrutable, Transparent, Brute, Mimicry, Rejuvenation, Spell Storing, Forbiddance, Ephemeral', () => {
    const inscrutable = creatureEntry(
      'creature:androsphinx',
      'traits',
      'Inscrutable',
    ).mechanics?.effects as Array<Record<string, unknown>>;
    expect(inscrutable.map((e) => e.kind)).toEqual([
      'immunity',
      'rollModifier',
    ]);
    const transparent = creatureEntry(
      'creature:gelatinous-cube',
      'traits',
      'Transparent',
    ).mechanics?.effects as Array<Record<string, unknown>>;
    expect(transparent[0]).toEqual({
      kind: 'hiddenFromView',
      spotDc: 15,
      ability: 'wisdom',
      skill: 'perception',
    });
    expect(
      creatureEntry('creature:bugbear', 'traits', 'Brute').mechanics?.effects,
    ).toEqual([{ kind: 'extraWeaponDamageDie', extraDice: 1 }]);
    expect(
      creatureEntry('creature:raven', 'traits', 'Mimicry').mechanics?.effects,
    ).toEqual([
      { kind: 'mimicry', discernDc: 10, ability: 'wisdom', skill: 'insight' },
    ]);
    expect(
      creatureEntry('creature:mummy-lord', 'traits', 'Rejuvenation').mechanics
        ?.effects,
    ).toEqual([
      { kind: 'rejuvenation', afterHours: 24, condition: 'heart-intact' },
    ]);
    expect(
      creatureEntry('creature:shield-guardian', 'traits', 'Spell Storing')
        .mechanics?.effects,
    ).toEqual([{ kind: 'spellStoring', maximumSpellLevel: 4, capacity: 1 }]);
    expect(
      creatureEntry('creature:vampire', 'traits', 'Forbiddance').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'movementRestriction',
        restriction: 'cannot-enter-residence-without-invitation',
      },
    ]);
    expect(
      creatureEntry('creature:will-o-wisp', 'traits', 'Ephemeral').mechanics
        ?.effects,
    ).toEqual([{ kind: 'cannotWearOrCarry' }]);
    expect(
      creatureEntry('creature:hydra', 'traits', 'Reactive Heads').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'extraReactions',
        formula: 'one-per-head-beyond-one',
        restrictedTo: 'opportunity-attacks',
      },
    ]);
    expect(
      creatureEntry('creature:marilith', 'traits', 'Reactive').mechanics
        ?.effects,
    ).toEqual([{ kind: 'extraReactions', perTurn: 1 }]);
    expect(
      creatureEntry('creature:mule', 'traits', 'Beast of Burden').mechanics
        ?.effects,
    ).toEqual([{ kind: 'carryingCapacitySize', size: 'large' }]);
    expect(
      creatureEntry('creature:manticore', 'traits', 'Tail Spike Regrowth')
        .mechanics?.effects,
    ).toEqual([
      { kind: 'limitedAmmunition', count: 24, replenish: 'long-rest' },
    ]);
    expect(
      creatureEntry('creature:purple-worm', 'traits', 'Tunneler').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'tunneler',
        solidRockBurrowSpeedMultiplier: 0.5,
        tunnelDiameterFeet: 10,
      },
    ]);
  });

  it('residual creature-entry reconciliation (eshyra-o9bd.18.7.9 §1.6, trigger/result linkage per §2): Rejuvenation, Surprise Attack, and Freeze reuse existing typed kinds', () => {
    // Each source text opens with "If …,". Surprise Attack and Freeze carry
    // that trigger directly on the substantive typed effect (`extraDamage` /
    // `movementRestriction`) rather than as a separate bare `triggeredEffect`
    // marker, so the conditional relationship is unambiguous instead of
    // depending on array adjacency (eshyra-o9bd.18.7.9 §2). Rejuvenation's
    // "if it dies" / "if it has a phylactery" clauses are already fully
    // captured by the `rejuvenation` effect's own condition/timing fields, so
    // no separate trigger marker is emitted at all — nothing would be added
    // beyond what the kind itself already means.
    expect(
      creatureEntry('creature:guardian-naga', 'traits', 'Rejuvenation')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'rejuvenation',
        afterDaysDice: '1d6',
        condition: 'no-wish-spell-cast-to-prevent-it',
      },
    ]);
    expect(
      creatureEntry('creature:spirit-naga', 'traits', 'Rejuvenation').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'rejuvenation',
        afterDaysDice: '1d6',
        condition: 'no-wish-spell-cast-to-prevent-it',
      },
    ]);
    expect(
      creatureEntry('creature:lich', 'traits', 'Rejuvenation').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'rejuvenation',
        afterDaysDice: '1d10',
        condition: 'has-a-phylactery',
      },
    ]);
    expect(
      creatureEntry('creature:bugbear', 'traits', 'Surprise Attack').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'extraDamage',
        dice: '2d6',
        average: 7,
        trigger:
          'If the bugbear surprises a creature and hits it with an attack during the first round of combat',
      },
    ]);
    expect(
      creatureEntry('creature:doppelganger', 'traits', 'Surprise Attack')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'extraDamage',
        dice: '3d6',
        average: 10,
        trigger:
          'If the doppelganger surprises a creature and hits it with an attack during the first round of combat',
      },
    ]);
    expect(
      creatureEntry('creature:water-elemental', 'traits', 'Freeze').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'movementRestriction',
        restriction: 'speed-reduced-by-20-feet',
        endsBy: 'end-of-next-turn',
        trigger: 'If the elemental takes cold damage',
      },
    ]);
  });

  it('C2 False Appearance records carry deterministic indistinguishability mechanics', () => {
    const expected = [
      [
        'creature:animated-armor',
        'False Appearance',
        'motionless',
        'a normal suit of armor',
      ],
      [
        'creature:awakened-shrub',
        'False Appearance',
        'motionless',
        'a normal shrub',
      ],
      [
        'creature:awakened-tree',
        'False Appearance',
        'motionless',
        'a normal tree',
      ],
      [
        'creature:cloaker',
        'False Appearance',
        'motionless without its underside exposed',
        'a dark leather cloak',
      ],
      [
        'creature:darkmantle',
        'False Appearance',
        'motionless',
        'a cave formation such as a stalactite or stalagmite',
      ],
      [
        'creature:flying-sword',
        'False Appearance',
        "motionless and isn't flying",
        'a normal sword',
      ],
      [
        'creature:gargoyle',
        'False Appearance',
        'motionless',
        'an inanimate statue',
      ],
      [
        'creature:gray-ooze',
        'False Appearance',
        'motionless',
        'an oily pool or wet rock',
      ],
      [
        'creature:ice-mephit',
        'False Appearance',
        'motionless',
        'an ordinary shard of ice',
      ],
      [
        'creature:magma-mephit',
        'False Appearance',
        'motionless',
        'an ordinary mound of magma',
      ],
      [
        'creature:mimic',
        'False Appearance (Object Form Only)',
        'in object form and motionless',
        'an ordinary object',
      ],
      [
        'creature:roper',
        'False Appearance',
        'motionless',
        'a normal cave formation, such as a stalagmite',
      ],
      [
        'creature:rug-of-smothering',
        'False Appearance',
        'motionless',
        'a normal rug',
      ],
      [
        'creature:shrieker',
        'False Appearance',
        'motionless',
        'an ordinary fungus',
      ],
      ['creature:treant', 'False Appearance', 'motionless', 'a normal tree'],
      [
        'creature:violet-fungus',
        'False Appearance',
        'motionless',
        'an ordinary fungus',
      ],
    ] as const;

    for (const [key, name, condition, indistinguishableFrom] of expected) {
      expect(creatureEntry(key, 'traits', name).mechanics?.effects).toEqual([
        {
          kind: 'falseAppearance',
          while: condition,
          indistinguishableFrom,
        },
      ]);
    }
  });

  it('C3 telepathy and communication creature entries carry typed boundaries', () => {
    expect(
      creatureEntry('creature:homunculus', 'traits', 'Telepathic Bond')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'telepathy',
        samePlaneOnly: true,
        audience: 'master',
      },
      {
        kind: 'senseSharing',
        source: 'homunculus',
        recipient: 'master',
        senses: 'what it senses',
        condition: 'same plane of existence',
      },
    ]);
    expect(
      creatureEntry('creature:otyugh', 'traits', 'Limited Telepathy').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'telepathy',
        rangeFeet: 120,
        requiresLanguage: true,
        oneWay: true,
        content: ['simple-messages', 'images'],
      },
    ]);
    expect(
      creatureEntry('creature:pseudodragon', 'traits', 'Limited Telepathy')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'telepathy',
        rangeFeet: 100,
        requiresLanguage: true,
        content: ['simple-ideas', 'emotions', 'images'],
      },
    ]);
    expect(
      creatureEntry('creature:sahuagin', 'traits', 'Shark Telepathy').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'telepathy',
        rangeFeet: 120,
        audience: 'sharks',
        commands: true,
      },
    ]);
    expect(
      creatureEntry('creature:dryad', 'traits', 'Speak with Beasts and Plants')
        .mechanics?.effects,
    ).toEqual([{ kind: 'communication', with: ['beasts', 'plants'] }]);
    expect(
      creatureEntry('creature:aboleth', 'traits', 'Probing Telepathy').mechanics
        ?.effects,
    ).toEqual([
      {
        kind: 'triggeredEffect',
        trigger: 'a creature communicates telepathically with the aboleth',
        result: "the aboleth learns the creature's greatest desires",
        condition: 'aboleth can see the creature',
      },
    ]);
  });

  it('C3 knowledge and wakeful creature entries carry typed state mechanics', () => {
    expect(
      creatureEntry('creature:invisible-stalker', 'traits', 'Faultless Tracker')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'locationKnowledge',
        knows: ['direction', 'distance'],
        of: 'designated quarry',
        condition: 'same plane of existence',
      },
      { kind: 'locationKnowledge', knows: ['location'], of: 'summoner' },
    ]);
    expect(
      creatureEntry('creature:minotaur', 'traits', 'Labyrinthine Recall')
        .mechanics?.effects,
    ).toEqual([
      {
        kind: 'pathMemory',
        scope: 'any-previously-traveled-path',
        recall: 'perfect',
      },
    ]);
    expect(
      creatureEntry('creature:hydra', 'traits', 'Wakeful').mechanics?.effects,
    ).toEqual([
      {
        kind: 'sleepException',
        detail: 'While the hydra sleeps, at least one of its heads is awake',
      },
    ]);
    expect(
      creatureEntry('creature:ettin', 'traits', 'Wakeful').mechanics?.effects,
    ).toEqual([
      {
        kind: 'sleepException',
        detail:
          "When one of the ettin's heads is asleep, its other head is awake",
      },
    ]);
  });
});

describe('corrected metadata-only spells (eshyra-o9bd.18.7.9)', () => {
  it('C3 spells carry communication and telepathy mechanics', () => {
    expect(spellEffects('spell:speak-with-animals')).toEqual([
      { kind: 'communication', with: ['beasts'] },
    ]);
    expect(spellEffects('spell:telepathic-bond')).toEqual([
      {
        kind: 'telepathy',
        maxCreatures: 8,
        willingOnly: true,
        minIntelligence: 3,
        samePlaneOnly: true,
      },
    ]);
  });

  it('S2 stochastic and repeated-casting spells carry typed bookkeeping', () => {
    expect(spellEffects('spell:augury')).toEqual([
      {
        kind: 'percentChance',
        percent: 25,
        per: 'extra-casting-before-long-rest',
        cumulative: true,
        trigger: 'repeat-cast-before-long-rest',
        resetOn: 'long-rest',
        effect: 'random-reading',
        secret: true,
      },
    ]);
    expect(spellEffects('spell:commune')).toEqual([
      { kind: 'questionLimit', maxQuestions: 3 },
      {
        kind: 'percentChance',
        percent: 25,
        per: 'extra-casting-before-long-rest',
        cumulative: true,
        trigger: 'repeat-cast-before-long-rest',
        resetOn: 'long-rest',
        effect: 'no-answer',
        secret: true,
      },
    ]);
    expect(spellEffects('spell:divination')).toEqual([
      {
        kind: 'percentChance',
        percent: 25,
        per: 'extra-casting-before-long-rest',
        cumulative: true,
        trigger: 'repeat-cast-before-long-rest',
        resetOn: 'long-rest',
        effect: 'random-reading',
        secret: true,
      },
    ]);
    expect(spellEffects('spell:secret-chest')).toEqual([
      {
        kind: 'percentChance',
        percent: 5,
        per: 'day',
        cumulative: true,
        trigger: 'after-60-days',
        effect: 'spell-ends',
      },
    ]);
    expect(spellEffects('spell:arcanists-magic-aura')).toEqual([
      {
        kind: 'permanenceAfterRepetition',
        period: 'day',
        count: 30,
        result: 'until-dispelled',
      },
    ]);
  });

  it('S2 provision, utility-object, and environmental spells carry typed limits', () => {
    expect(spellEffects('spell:create-food-and-water')).toEqual([
      {
        kind: 'createsProvisions',
        food: { pounds: 45, spoilsAfterHours: 24 },
        water: { gallons: 30 },
        sustains: { humanoids: 15, steeds: 5, hours: 24 },
      },
    ]);
    expect(spellEffects('spell:create-or-destroy-water')).toEqual([
      {
        kind: 'createsOrDestroysWater',
        gallons: 10,
        areaAlternative: 'rain in a 30-foot cube',
        extinguishesExposedFlames: true,
        destroyAlternative: 'fog in a 30-foot cube',
      },
    ]);
    expect(spellEffects('spell:floating-disk')).toEqual([
      {
        kind: 'conjuredUtilityObject',
        capacityPounds: 500,
        leashFeet: 20,
        endsBeyondFeet: 100,
        restrictions: [
          'immobile while you are within 20 feet',
          'follows to remain within 20 feet',
          'cannot cross an elevation change of 10 feet or more',
        ],
      },
    ]);
    expect(spellEffects('spell:mage-hand')).toEqual([
      {
        kind: 'conjuredUtilityObject',
        capacityPounds: 10,
        endsBeyondFeet: 30,
        moveFeetPerUse: 30,
        restrictions: [
          'requires action to control',
          'cannot attack',
          'cannot activate magic items',
          'cannot carry more than 10 pounds',
        ],
      },
    ]);
    expect(spellEffects('spell:mirage-arcane')).toEqual([
      {
        kind: 'terrainAlteration',
        canCreate: ['difficult-terrain'],
        canRemove: ['difficult-terrain'],
        removedPiecesDisappear: true,
      },
    ]);
    expect(spellEffects('spell:prestidigitation')).toEqual([
      {
        kind: 'concurrentEffectLimit',
        max: 3,
        scope: 'non-instantaneous-effects',
        dismissCost: 'action',
      },
    ]);
    expect(spellEffects('spell:thaumaturgy')).toEqual([
      {
        kind: 'concurrentEffectLimit',
        max: 3,
        scope: 'one-minute-effects',
        dismissCost: 'action',
      },
    ]);
  });

  it('pins the exact generated S1 summoning payload for every reviewed spell', () => {
    const reviewedS1Keys = [
      'spell:animate-dead',
      'spell:animate-objects',
      'spell:conjure-animals',
      'spell:conjure-celestial',
      'spell:conjure-elemental',
      'spell:conjure-fey',
      'spell:conjure-minor-elementals',
      'spell:conjure-woodland-beings',
      'spell:create-undead',
      'spell:find-familiar',
      'spell:find-steed',
      'spell:giant-insect',
      'spell:phantom-steed',
      'spell:simulacrum',
    ] as const;

    expect(reviewedS1Keys).toHaveLength(14);
    for (const key of reviewedS1Keys) {
      expect(spellEffects(key)).toMatchSnapshot(key);
    }
  });

  it('pins the exact generated ambiguity payload and exact three-record membership', () => {
    const recordsWithAmbiguities = getBundledDnd5eSrdPack()
      .records.filter((record) => {
        const mechanics = (record.data as { mechanics?: unknown }).mechanics as
          | { ambiguities?: unknown }
          | undefined;
        return Array.isArray(mechanics?.ambiguities);
      })
      .map((record) => record.key);
    expect(recordsWithAmbiguities).toEqual([
      'magic-item:cube-of-force',
      'spell:create-undead',
      'spell:find-familiar',
    ]);
    expect(spellAmbiguities('spell:create-undead')).toMatchSnapshot(
      'spell:create-undead ambiguities',
    );
    expect(spellAmbiguities('spell:find-familiar')).toMatchSnapshot(
      'spell:find-familiar ambiguities',
    );
  });

  it('pins all five lycanthrope forms and resolves every statline selector exactly once', () => {
    const expected: Record<string, unknown[]> = {
      werebear: [
        {
          kind: 'statline-variant',
          variant: 'bear-humanoid hybrid',
          size: 'large',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in bear and hybrid form',
            },
            { kind: 'speed-variant', condition: 'in bear or hybrid form' },
          ],
        },
        {
          kind: 'statline-variant',
          variant: 'bear',
          size: 'large',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in bear and hybrid form',
            },
            { kind: 'speed-variant', condition: 'in bear or hybrid form' },
          ],
        },
      ],
      wereboar: [
        {
          kind: 'statline-variant',
          variant: 'boar-humanoid hybrid',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in boar or hybrid form',
            },
          ],
        },
        {
          kind: 'statline-variant',
          variant: 'boar',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in boar or hybrid form',
            },
            { kind: 'speed-variant', condition: 'in boar form' },
          ],
        },
      ],
      wererat: [
        {
          kind: 'statline-variant',
          variant: 'rat-humanoid hybrid',
          size: 'medium',
        },
        { kind: 'statline-variant', variant: 'giant rat', size: 'small' },
      ],
      weretiger: [
        {
          kind: 'statline-variant',
          variant: 'tiger-humanoid hybrid',
          size: 'medium',
        },
        {
          kind: 'statline-variant',
          variant: 'tiger',
          size: 'large',
          statlineRefs: [{ kind: 'speed-variant', condition: 'in tiger form' }],
        },
      ],
      werewolf: [
        {
          kind: 'statline-variant',
          variant: 'wolf-humanoid hybrid',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in wolf or hybrid form',
            },
          ],
        },
        {
          kind: 'statline-variant',
          variant: 'wolf',
          statlineRefs: [
            {
              kind: 'armor-class-variant',
              condition: 'in wolf or hybrid form',
            },
            { kind: 'speed-variant', condition: 'in wolf form' },
          ],
        },
      ],
    };
    for (const [species, forms] of Object.entries(expected)) {
      const effect = creatureEntry(
        `creature:${species}`,
        'traits',
        'Shapechanger',
      ).mechanics?.effects?.find(
        (candidate) => (candidate as { kind?: string }).kind === 'changeShape',
      ) as { forms: Array<Record<string, unknown>> };
      expect(effect.forms).toEqual(forms);
      const data = getBundledDnd5eSrdPack().records.find(
        (record) => record.key === `creature:${species}`,
      )?.data as Record<string, unknown>;
      const armorVariants = ((data.armorClass as Record<string, unknown>)
        .variants ?? []) as Array<Record<string, unknown>>;
      const speedVariants = (data.speedVariants ?? []) as Array<
        Record<string, unknown>
      >;
      for (const form of effect.forms) {
        if (form.size !== undefined) {
          expect(['small', 'medium', 'large']).toContain(form.size);
        }
        for (const ref of (form.statlineRefs ?? []) as Array<
          Record<string, string>
        >) {
          const candidates =
            ref.kind === 'armor-class-variant' ? armorVariants : speedVariants;
          expect(
            candidates.filter(
              (candidate) => candidate.condition === ref.condition,
            ),
          ).toHaveLength(1);
        }
      }
    }
  });

  it('S2 communication, travel, and recast limits carry typed clauses', () => {
    expect(spellEffects('spell:animal-messenger')).toEqual([
      {
        kind: 'messengerTravel',
        ratesMilesPer24h: { flying: 50, other: 25 },
        maxWords: 25,
        lostIfUndelivered: true,
      },
    ]);
    expect(spellEffects('spell:message')).toEqual([
      {
        kind: 'communicationBarriers',
        magicalSilenceBlocks: true,
        noStraightLineRequired: true,
        materials: [
          {
            material: 'stone',
            thickness: { amount: 1, unit: 'foot' },
            threshold: 'blocks-at-or-above',
          },
          {
            material: 'common-metal',
            thickness: { amount: 1, unit: 'inch' },
            threshold: 'blocks-at-or-above',
          },
          { material: 'lead', threshold: 'any-thin-sheet' },
          {
            material: 'wood',
            thickness: { amount: 3, unit: 'foot' },
            threshold: 'blocks-at-or-above',
          },
        ],
      },
    ]);
    expect(spellEffects('spell:speak-with-dead')).toEqual([
      { kind: 'recastLockout', scope: 'per-target', days: 10 },
      { kind: 'questionLimit', maxQuestions: 5 },
      {
        kind: 'corpseEligibility',
        target: 'corpse',
        requiresMouth: true,
        excludesUndead: true,
      },
    ]);
    expect(spellEffects('spell:sending')).toEqual([
      {
        kind: 'percentChance',
        percent: 5,
        per: 'casting',
        trigger: 'crossrealm-recipient',
        effect: 'delivery-failure',
      },
    ]);
  });

  it('S3a trigger-based spells carry complete ordered effect contracts', () => {
    expect(spellEffects('spell:alarm')).toEqual([
      {
        kind: 'triggeredEffect',
        trigger:
          'tiny-or-larger-creature-touches-or-enters-warded-area-excluding-designated-creatures',
        result:
          'chosen-mental-alarm-within-1-mile-that-wakes-caster-or-audible-hand-bell-for-10-seconds-within-60-feet',
        condition: 'warded-door-window-or-area-no-larger-than-20-foot-cube',
      },
    ]);
    expect(spellEffects('spell:magic-mouth')).toEqual([
      {
        kind: 'triggeredEffect',
        trigger:
          'specified-visual-or-audible-circumstance-occurs-within-30-feet-of-object',
        result:
          'object-recites-stored-message-up-to-25-words-once-or-repeatedly-as-chosen',
      },
    ]);
    expect(spellEffects('spell:contingency')).toEqual([
      {
        kind: 'spellStoring',
        maximumSpellLevel: 5,
        capacity: 1,
        castingTime: '1-action',
        target: 'self',
      },
      {
        kind: 'triggeredEffect',
        trigger: 'specified-circumstance-first-occurs-before-contingency-ends',
        result:
          'stored-spell-immediately-takes-effect-on-self-and-contingency-ends',
      },
      { kind: 'exclusiveInstance', maxActive: 1, replacement: 'previous-ends' },
      {
        kind: 'componentPresenceTermination',
        component: 'ivory-statuette-of-self',
        location: 'on-your-person',
      },
    ]);

    const s3a = new Set([
      'spell:alarm',
      'spell:magic-mouth',
      'spell:contingency',
    ]);
    const graduated = getBundledDnd5eSrdPack().records.filter(
      (record) =>
        (record.data as Record<string, unknown>).mechanics &&
        (
          (record.data as Record<string, unknown>).mechanics as {
            effects?: unknown[];
          }
        ).effects?.some(
          (effect) =>
            typeof effect === 'object' &&
            effect !== null &&
            ((effect as { kind?: unknown }).kind === 'exclusiveInstance' ||
              (effect as { kind?: unknown }).kind ===
                'componentPresenceTermination'),
        ),
    );
    expect(graduated.map((record) => record.key)).toEqual([
      'spell:contingency',
    ]);
    for (const key of s3a) {
      const effects = spellEffects(key) as Array<Record<string, unknown>>;
      expect(
        effects.filter((effect) => effect.kind === 'triggeredEffect'),
      ).toHaveLength(1);
      expect(
        effects.find((effect) => effect.kind === 'triggeredEffect')?.result,
      ).toEqual(expect.any(String));
    }
    expect(
      getBundledDnd5eSrdPack()
        .records.filter((record) => record.kind === 'spell')
        .flatMap((record) => {
          const effects =
            (
              (record.data as Record<string, unknown>).mechanics as
                | { effects?: unknown[] }
                | undefined
            )?.effects ?? [];
          return effects.some(
            (effect) =>
              typeof effect === 'object' &&
              effect !== null &&
              (effect as { kind?: unknown }).kind === 'exclusiveInstance',
          )
            ? [record.key]
            : [];
        }),
    ).toEqual(['spell:contingency']);
  });

  it('S3b ward-boundary spells carry complete ordered effect contracts', () => {
    expect(spellEffects('spell:private-sanctum')).toEqual([
      {
        kind: 'wardedArea',
        dimensions: {
          shape: 'cube',
          minimumSideFeet: 5,
          maximumSideFeet: 100,
        },
        blocks: [
          'sound',
          'vision',
          'divination-sensors',
          'divination-targeting',
          'teleportation',
          'planar-travel',
        ],
        chooseProperties: true,
      },
      {
        kind: 'permanenceAfterRepetition',
        period: 'day',
        count: 365,
        result: 'permanent',
      },
    ]);
    expect(spellEffects('spell:tiny-hut')).toEqual([
      {
        kind: 'wardedArea',
        blocks: ['creatures', 'objects', 'spell-effects'],
        occupantLimit: { count: 9, maxSize: 'medium' },
        castingTimeOccupantsExempt: true,
      },
      {
        kind: 'triggeredEffect',
        trigger: 'caster-leaves-warded-area',
        result: 'spell-ends',
      },
    ]);

    const wardedAreaRefs = getBundledDnd5eSrdPack().records.flatMap(
      (record) => {
        const effects =
          (
            (record.data as Record<string, unknown>).mechanics as
              | { effects?: unknown[] }
              | undefined
          )?.effects ?? [];
        return effects.some(
          (effect) =>
            typeof effect === 'object' &&
            effect !== null &&
            (effect as { kind?: unknown }).kind === 'wardedArea',
        )
          ? [record.key]
          : [];
      },
    );
    expect(wardedAreaRefs).toEqual(['spell:private-sanctum', 'spell:tiny-hut']);
    const privateEffects = spellEffects('spell:private-sanctum') as Array<
      Record<string, unknown>
    >;
    const tinyEffects = spellEffects('spell:tiny-hut') as Array<
      Record<string, unknown>
    >;
    expect(
      privateEffects.filter((effect) => effect.kind === 'wardedArea'),
    ).toHaveLength(1);
    expect(
      tinyEffects.filter((effect) => effect.kind === 'wardedArea'),
    ).toHaveLength(1);
    expect(
      (
        privateEffects.find((effect) => effect.kind === 'wardedArea') as Record<
          string,
          unknown
        >
      ).chooseProperties,
    ).toBe(true);
    expect(
      privateEffects.some(
        (effect) => effect.kind === 'permanenceAfterRepetition',
      ),
    ).toBe(true);
    expect(
      tinyEffects.some(
        (effect) =>
          effect.kind === 'triggeredEffect' &&
          effect.trigger === 'caster-leaves-warded-area',
      ),
    ).toBe(true);

    const privateRecord = getBundledDnd5eSrdPack().records.find(
      (record) => record.key === 'spell:private-sanctum',
    );
    const tinyRecord = getBundledDnd5eSrdPack().records.find(
      (record) => record.key === 'spell:tiny-hut',
    );
    expect(
      (
        (privateRecord?.data as Record<string, unknown>)?.mechanics as {
          area?: unknown;
        }
      )?.area,
    ).toBeUndefined();
    expect(
      (
        (tinyRecord?.data as Record<string, unknown>)?.mechanics as {
          area?: unknown;
        }
      )?.area,
    ).toEqual({
      shape: 'hemisphere',
      size: 10,
      unit: 'foot',
      origin: 'self',
    });
    for (const key of ['spell:gate', 'spell:demiplane', 'spell:passwall']) {
      const record = getBundledDnd5eSrdPack().records.find(
        (candidate) => candidate.key === key,
      );
      const effects =
        (
          (record?.data as Record<string, unknown>)?.mechanics as
            | { effects?: unknown[] }
            | undefined
        )?.effects ?? [];
      expect(
        effects.some(
          (effect) =>
            typeof effect === 'object' &&
            effect !== null &&
            (effect as { kind?: unknown }).kind === 'wardedArea',
        ),
      ).toBe(false);
    }
  });

  it('S3c portal and spatial-boundary spells carry exact ordered effects', () => {
    expect(spellEffects('spell:gate')).toEqual([
      { kind: 'planeShift', planes: ['current-plane', 'different-plane'] },
      {
        kind: 'portal',
        diameterFeetMin: 5,
        diameterFeetMax: 20,
        frontOnly: true,
      },
    ]);
    expect(spellEffects('spell:demiplane')).toEqual([
      {
        kind: 'extradimensionalSpace',
        dimensionsFeet: 30,
        onEnd: 'occupants-trapped',
        reconnect: 'previous-or-known',
      },
    ]);
    expect(spellEffects('spell:passwall')).toEqual([
      {
        kind: 'passage',
        maxWidthFeet: 5,
        maxHeightFeet: 8,
        maxDepthFeet: 20,
        onEnd: 'safe-ejection',
      },
    ]);

    const refsByKind = (kind: string) =>
      getBundledDnd5eSrdPack().records.flatMap((record) => {
        const effects =
          (
            (record.data as Record<string, unknown>).mechanics as
              | { effects?: unknown[] }
              | undefined
          )?.effects ?? [];
        return effects.some(
          (effect) =>
            typeof effect === 'object' &&
            effect !== null &&
            (effect as { kind?: unknown }).kind === kind,
        )
          ? [record.key]
          : [];
      });
    expect(refsByKind('portal')).toEqual(['spell:gate']);
    expect(refsByKind('extradimensionalSpace')).toEqual(['spell:demiplane']);
    expect(refsByKind('passage')).toEqual(['spell:passwall']);
    for (const key of ['spell:gate', 'spell:demiplane', 'spell:passwall']) {
      expect(
        spellEffects(key).some(
          (effect) => (effect as { kind?: unknown }).kind === 'wardedArea',
        ),
      ).toBe(false);
    }
  });

  it('S2 control weather carries onset and table-shift procedure mechanics', () => {
    expect(spellEffects('spell:control-weather')).toEqual([
      { kind: 'onsetTime', roll: '1d4', multiplierMinutes: 10 },
      {
        kind: 'stagedTableShift',
        tableRefs: ['table:precipitation', 'table:temperature', 'table:wind'],
        stepsPerChange: 1,
      },
    ]);
  });

  it('Jump and Spare the Dying carry their deterministic semantics', () => {
    expect(spellEffects('spell:jump')).toEqual([
      { kind: 'jumpDistanceMultiplier', multiplier: 3 },
    ]);
    expect(spellEffects('spell:spare-the-dying')).toEqual([
      { kind: 'stabilize', target: 'living-creature-at-0-hit-points' },
    ]);
  });

  it('resistance spells: choose-one and nonmagical-only shapes', () => {
    expect(spellEffects('spell:protection-from-energy')).toEqual([
      {
        kind: 'damageResistance',
        chooseOne: ['acid', 'cold', 'fire', 'lightning', 'thunder'],
      },
    ]);
    expect(spellEffects('spell:stoneskin')).toEqual([
      {
        kind: 'damageResistance',
        types: ['bludgeoning', 'piercing', 'slashing'],
        nonmagicalOnly: true,
      },
    ]);
  });

  it('movement spells: teleports, slow fall, liquid walking, climbing, breathing', () => {
    expect(spellEffects('spell:misty-step')).toEqual([
      { kind: 'teleport', distanceFeet: 30 },
    ]);
    expect(spellEffects('spell:word-of-recall')).toEqual([
      { kind: 'teleport', destination: 'designated-sanctuary' },
    ]);
    expect(spellEffects('spell:tree-stride')).toEqual([
      {
        kind: 'teleport',
        via: 'trees',
        distanceFeet: 500,
        movementCostFeet: 5,
      },
    ]);
    expect(spellEffects('spell:feather-fall')).toEqual([
      {
        kind: 'slowFall',
        descentFeetPerRound: 60,
        noFallingDamageOnLanding: true,
      },
    ]);
    expect(spellEffects('spell:water-walk')).toEqual([
      { kind: 'walkOnLiquids', surfacingFeetPerRound: 60 },
    ]);
    expect(spellEffects('spell:spider-climb')).toEqual([
      { kind: 'climbAnywhere' },
      { kind: 'speedSet', mode: 'climb', value: 'walking-speed' },
    ]);
    expect(spellEffects('spell:water-breathing')).toEqual([
      { kind: 'breathes', environments: ['air', 'water'] },
    ]);
    expect(spellEffects('spell:expeditious-retreat')).toEqual([
      { kind: 'bonusAction', options: ['dash'], frequency: 'each-turn' },
    ]);
  });

  it('sense spells carry ranges: detect magic, locate creature, truesight', () => {
    expect(spellEffects('spell:detect-magic')).toEqual([
      { kind: 'sense', sense: 'detect-magic', rangeFeet: 30 },
    ]);
    expect(spellEffects('spell:locate-creature')).toEqual([
      { kind: 'sense', sense: 'locate-creature', rangeFeet: 1000 },
    ]);
    expect(spellEffects('spell:locate-animals-or-plants')).toEqual([
      { kind: 'sense', sense: 'locate-named-beast-or-plant', rangeMiles: 5 },
    ]);
    expect(spellEffects('spell:true-seeing')).toEqual([
      { kind: 'sense', sense: 'truesight', rangeFeet: 120 },
    ]);
    expect(spellEffects('spell:comprehend-languages')).toEqual([
      { kind: 'understandLanguages', spoken: true, written: true },
    ]);
    expect(spellEffects('spell:tongues')).toEqual([
      { kind: 'understandLanguages', spoken: true, speechUnderstood: true },
    ]);
  });

  it('weapon-modification and numeric spells: Shillelagh, Arcane Lock, Glibness, Mirror Image, Time Stop', () => {
    expect(spellEffects('spell:shillelagh')).toEqual([
      {
        kind: 'abilitySubstitution',
        use: 'spellcasting-ability',
        insteadOf: 'strength',
        for: ['attack-rolls', 'damage-rolls'],
        appliesTo: 'melee attacks using that weapon',
      },
      { kind: 'damageDieReplacement', die: 'd8', appliesTo: 'that weapon' },
      { kind: 'weaponAttacksMagical', scope: 'weapon-attacks' },
    ]);
    expect(spellEffects('spell:arcane-lock')).toEqual([
      { kind: 'dcIncrease', amount: 10, appliesTo: 'break-or-pick-locks' },
    ]);
    expect(spellEffects('spell:glibness')).toEqual([
      { kind: 'rollFloor', treatAs: 15, scope: 'charisma-checks' },
      {
        kind: 'immunity',
        to: 'magical lie detection (always indicates truthful)',
      },
    ]);
    expect(spellEffects('spell:mirror-image')).toEqual([
      {
        kind: 'mirrorImages',
        images: 3,
        redirectThresholds: [
          { duplicates: 3, minimumRoll: 6 },
          { duplicates: 2, minimumRoll: 8 },
          { duplicates: 1, minimumRoll: 11 },
        ],
        duplicateAcFormula: '10 + your Dexterity modifier',
      },
    ]);
    expect(spellEffects('spell:time-stop')).toEqual([
      { kind: 'extraTurns', turnsDice: '1d4 + 1' },
    ]);
    expect(spellEffects('spell:maze')).toEqual([
      {
        kind: 'banishment',
        destination: 'labyrinthine-demiplane',
        escapeDc: 20,
        escapeAbility: 'intelligence',
        escapeCost: 'action',
      },
    ]);
    expect(spellEffects('spell:blink')).toEqual([
      {
        kind: 'planeShift',
        planes: ['material', 'ethereal'],
        roll: 'd20',
        threshold: 11,
        trigger: 'end-of-each-of-your-turns',
        returnRangeFeet: 10,
      },
    ]);
    expect(spellEffects('spell:forbiddance')).toEqual([
      {
        kind: 'movementRestriction',
        restriction: 'no-teleportation-or-planar-travel-into-area',
        subject: 'all-creatures',
      },
      {
        kind: 'recurringDamage',
        dice: '5d10',
        typeChoice: ['radiant', 'necrotic'],
        trigger:
          'a chosen creature type enters the area for the first time on a turn or starts its turn there',
      },
    ]);
  });

  it('condition-relation corrections: Exhaustion is source-correct for hazards and Greater Restoration', () => {
    const pack = getBundledDnd5eSrdPack();
    const conditionsOf = (key: string) =>
      (
        (
          pack.records.find((r) => r.key === key)?.data as Record<
            string,
            unknown
          >
        )?.mechanics as Record<string, unknown>
      )?.conditions;
    // "The infected creature gains one level of exhaustion" — applies.
    expect(conditionsOf('hazard:cackle-fever')).toEqual([
      { condition: 'exhaustion', relation: 'applies' },
      { condition: 'incapacitated', relation: 'applies' },
    ]);
    expect(conditionsOf('hazard:sewer-plague')).toEqual([
      { condition: 'exhaustion', relation: 'applies' },
    ]);
    // "reduce the target's exhaustion level by one, or end one of the
    // following effects … charmed or petrified" — removes, not mentions.
    expect(conditionsOf('spell:greater-restoration')).toEqual([
      { condition: 'charmed', relation: 'removes' },
      { condition: 'exhaustion', relation: 'removes' },
      { condition: 'petrified', relation: 'removes' },
    ]);
  });
});

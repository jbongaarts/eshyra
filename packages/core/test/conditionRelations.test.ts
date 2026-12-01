import { describe, expect, it } from 'vitest';
import { deriveConditionMechanics } from '../src/rules/conditionRelations.js';

// Classifier regression tests (per the eshyra-o9bd.18.3 review note: the
// condition-relation-safety gate shares this classifier with the importer,
// so relation bugs need direct classifier tests, not the gate).
describe('benefit early-end triggers (eshyra-o9bd.18.7.5)', () => {
  it('classifies "ends early if you are knocked unconscious" as exclusion, not applies', () => {
    const relations = deriveConditionMechanics(
      'Your rage lasts for 1 minute. It ends early if you are knocked unconscious or if your turn ends and you haven’t attacked a hostile creature since your last turn.',
    );
    expect(relations).toEqual([
      { condition: 'unconscious', relation: 'exclusion' },
    ]);
  });

  it('still classifies a genuine knocked-prone application as applies', () => {
    const relations = deriveConditionMechanics(
      'On a failed save, the target takes 7 (2d6) damage and is knocked prone.',
    );
    expect(relations).toEqual([{ condition: 'prone', relation: 'applies' }]);
  });
});

describe('review failure classes beyond Rage (eshyra-o9bd.18.7.5)', () => {
  it('classifies Persistent Rage "ends early only if you fall unconscious" as exclusion', () => {
    expect(
      deriveConditionMechanics(
        'Beginning at 15th level, your rage is so fierce that it ends early only if you fall unconscious or if you choose to end it.',
      ),
    ).toEqual([{ condition: 'unconscious', relation: 'exclusion' }]);
  });

  it('classifies Danger Sense "To gain this benefit, you can’t be blinded, deafened, or incapacitated" as exclusions, not prevents', () => {
    expect(
      deriveConditionMechanics(
        'To gain this benefit, you can’t be blinded, deafened, or incapacitated.',
      ),
    ).toEqual([
      { condition: 'blinded', relation: 'exclusion' },
      { condition: 'deafened', relation: 'exclusion' },
      { condition: 'incapacitated', relation: 'exclusion' },
    ]);
  });

  it('classifies Grappler "you and the creature are both restrained" as applies', () => {
    expect(
      deriveConditionMechanics(
        'If you succeed, you and the creature are both restrained until the grapple ends.',
      ),
    ).toEqual([{ condition: 'restrained', relation: 'applies' }]);
  });

  it('still classifies an ordinary prevention as prevents', () => {
    expect(
      deriveConditionMechanics('The target can’t be charmed or frightened.'),
    ).toEqual([
      { condition: 'charmed', relation: 'prevents' },
      { condition: 'frightened', relation: 'prevents' },
    ]);
  });
});

describe('removal of condition-causing effects (eshyra-30xi)', () => {
  for (const conditions of ['charmed or frightened', 'frightened or charmed']) {
    it(`removes both alternatives in ${conditions}`, () => {
      expect(
        deriveConditionMechanics(
          `Starting at 7th level, you can use your action to end one effect on yourself that is causing you to be ${conditions}.`,
        ),
      ).toEqual([
        { condition: 'charmed', relation: 'removes' },
        { condition: 'frightened', relation: 'removes' },
      ]);
    });
  }
});

describe('adverbed and listed infliction (eshyra-mx0d)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;

  it('classifies aboleth Enslave "be magically charmed by the aboleth" as applies', () => {
    expect(
      deriveConditionMechanics(
        'The target must succeed on a DC 14 Wisdom saving throw or be magically charmed by the aboleth until the aboleth dies or until it is on a different plane of existence from the target.',
      ),
    ).toEqual([{ condition: 'charmed', relation: 'applies' }]);
  });

  for (const [text, condition] of [
    ['it must succeed on a save or be magically charmed.', 'charmed'],
    ['the creature is instantly petrified.', 'petrified'],
    ['the target is also paralyzed for the same duration.', 'paralyzed'],
    ['the target is either blinded or deafened (your choice).', 'deafened'],
    ['the creature is deafened and frightened for 1 minute.', 'frightened'],
    ['the target is blinded, restrained, and stunned.', 'stunned'],
    ['it fails and is turned away, becoming petrified.', 'petrified'],
  ] as const) {
    it(`applies ${condition}: ${text}`, () => {
      expect(relationOf(text, condition)).toBe('applies');
    });
  }

  for (const [text, condition, relation] of [
    ['The target can’t be magically charmed.', 'charmed', 'prevents'],
    ['It isn’t magically charmed.', 'charmed', 'mention'],
    ['It is immune to being charmed or frightened.', 'frightened', 'immune'],
    [
      'while the vampire is also incapacitated in its resting place.',
      'incapacitated',
      'gates',
    ],
    [
      'You can suppress any effect causing a target to be magically charmed.',
      'charmed',
      'suppresses',
    ],
  ] as const) {
    it(`keeps ${relation} for ${condition}: ${text}`, () => {
      expect(relationOf(text, condition)).toBe(relation);
    });
  }
});

describe('residual non-copular infliction phrasings (eshyra-xogv)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;

  // Exact printed SRD sentences.
  for (const [text, condition] of [
    [
      'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      'poisoned',
    ],
    [
      'If the saving throw fails by 5 or more, the target is instead poisoned for 5 (1d10) minutes and unconscious while poisoned in this way.',
      'unconscious',
    ],
    [
      'If the target is Medium or smaller, it is grappled (escape DC 13) and restrained until the grapple ends.',
      'restrained',
    ],
    [
      'If it fails its saves three times, it is turned to stone and subjected to the petrified condition for the duration.',
      'petrified',
    ],
    [
      'If it fails its save three times, it permanently turns to stone and is subjected to the petrified condition.',
      'petrified',
    ],
    [
      'Those in the area are trapped under the net and restrained, and those that fail a DC 10 Strength saving throw are also knocked prone.',
      'restrained',
    ],
    [
      'each hostile creature that starts its turn in this aura must succeed on a Wisdom saving throw or be charmed (if you chose awe) or frightened (if you chose fear) until the aura ends.',
      'frightened',
    ],
    [
      'On a failed save, a creature suffers an effect based on its current hit points: • 50 hit points or fewer: deafened for 1 minute • 40 hit points or fewer: deafened and blinded for 10 minutes • 30 hit points or fewer: blinded, deafened, and stunned for 1 hour • 20 hit points or fewer: killed instantly',
      'stunned',
    ],
  ] as const) {
    it(`applies ${condition}: ${text.slice(0, 70)}`, () => {
      expect(relationOf(text, condition)).toBe('applies');
    });
  }

  // Controls: the extensions must not turn gates/exclusions into applications.
  for (const [text, condition, relation] of [
    [
      'The glyph is nearly invisible and requires a check to be found.',
      'invisible',
      'mention',
    ],
    [
      'One creature grappled by the chuul must succeed on a save.',
      'grappled',
      'mention',
    ],
    [
      'The ankheg spits acid, provided that it has no creature grappled.',
      'grappled',
      'mention',
    ],
    [
      'The effect ends early if the target is stable but poisoned.',
      'poisoned',
      'exclusion',
    ],
    [
      'while the target is grappled (escape DC 13) and restrained.',
      'restrained',
      'gates',
    ],
    ['It isn’t subjected to the petrified condition.', 'petrified', 'mention'],
  ] as const) {
    it(`keeps ${relation} for ${condition}: ${text}`, () => {
      expect(relationOf(text, condition)).toBe(relation);
    });
  }
});

describe('printed removal phrasings read as removes (eshyra-53fm)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;

  // Exact printed SRD sentences.
  for (const [text, condition] of [
    [
      'Creatures healed by this spell are also cured of all diseases and any effect making them blinded or deafened.',
      'blinded',
    ],
    [
      'Creatures healed by this spell are also cured of all diseases and any effect making them blinded or deafened.',
      'deafened',
    ],
    [
      'This spell can cause the plants created by the entangle spell to release a restrained creature.',
      'restrained',
    ],
    [
      'If the target is a Large or smaller creature grappled by the kraken, that creature is swallowed, and the grapple ends.',
      'grappled',
    ],
  ] as const) {
    it(`removes ${condition}: ${text.slice(0, 70)}`, () => {
      expect(relationOf(text, condition)).toBe('removes');
    });
  }

  // Controls: neighbouring phrasings keep their non-removal readings.
  for (const [text, condition, relation] of [
    [
      'The creature is cured of all diseases and poison, becomes immune to poison and being frightened.',
      'frightened',
      'immune',
    ],
    ['The spell can target a restrained creature.', 'restrained', 'mention'],
    [
      'The roper pulls each creature grappled by it up to 25 feet, and the grapple ends.',
      'grappled',
      'mention',
    ],
    [
      'It can spend 5 feet of movement to escape from nonmagical restraints or being grappled.',
      'grappled',
      'mention',
    ],
  ] as const) {
    it(`keeps ${relation} for ${condition}: ${text.slice(0, 70)}`, () => {
      expect(relationOf(text, condition)).toBe(relation);
    });
  }
});

describe('exiting a swallow prone is printed infliction (eshyra-sexr)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;

  it('reads the giant frog corpse escape as applying prone', () => {
    // Exact printed SRD sentence (giant frog Swallow; the giant toad prints
    // the same). The behir, kraken, purple worm, remorhaz and tarrasque print
    // the same ending and already read prone as applies.
    expect(
      relationOf(
        'If the frog dies, a swallowed creature is no longer restrained by it and can escape from the corpse using 5 feet of movement, exiting prone.',
        'prone',
      ),
    ).toBe('applies');
  });

  it('does not read "exiting" without a following condition as infliction', () => {
    expect(
      relationOf(
        'The creature can use its action to try exiting the sphere; a prone creature cannot.',
        'prone',
      ),
    ).not.toBe('applies');
  });
});

// eshyra-mx0d.3: repairs for the Sol stack review (eshyra-mx0d.2 S1-S5). Each
// matrix pairs affirmative positives with the governing-context controls that
// must not become `applies`/`removes`.
describe('governing operation stays authoritative (eshyra-mx0d.3 S1)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;
  const qualifications = [
    'charmed',
    'magically charmed',
    'instantly charmed',
    'charmed (if you chose awe) or frightened',
    'frightened or charmed',
    'frightened (if you chose fear) or charmed',
  ];
  const stateOf = (q: string) =>
    q.includes('frightened')
      ? (['charmed', 'frightened'] as const)
      : (['charmed'] as const);
  const operations: readonly [string, (q: string) => string, string][] = [
    [
      'end',
      (q) =>
        `You can end one effect on yourself that is causing you to be ${q}.`,
      'removes',
    ],
    [
      'cannot-cause',
      (q) => `The spell cannot cause you to be ${q}.`,
      'prevents',
    ],
    ['cant-be', (q) => `The target can’t be ${q}.`, 'prevents'],
    [
      'immunity-gate',
      (q) =>
        `Creatures that cannot be ${q} automatically succeed on this saving throw.`,
      'gates',
    ],
  ];
  for (const [name, build, relation] of operations) {
    for (const q of qualifications) {
      for (const condition of stateOf(q)) {
        it(`${name} keeps ${relation} for ${condition}: ${q}`, () => {
          expect(relationOf(build(q), condition)).toBe(relation);
        });
      }
    }
  }
});

describe('condition lists versus coordinated clauses (eshyra-mx0d.3 S2)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;
  const firstMembers = [
    'blinded',
    'poisoned for 5 minutes',
    'grappled (escape DC 13)',
  ];
  for (const first of firstMembers) {
    it(`a new subject after "${first}" is not a list member`, () => {
      expect(
        relationOf(
          `The target is ${first}, and unconscious creatures cannot be targeted.`,
          'unconscious',
        ),
      ).toBe('mention');
    });
    it(`a genuine list after "${first}" applies every member`, () => {
      expect(
        relationOf(
          `The target is ${first} and unconscious until the spell ends.`,
          'unconscious',
        ),
      ).toBe('applies');
      expect(
        relationOf(
          `The target is ${first} and unconscious.`,
          first.split(' ')[0] as string,
        ),
      ).toBe('applies');
    });
  }
  it('does not apply frightened to a different subject', () => {
    expect(
      relationOf(
        'The target is blinded, and frightened creatures can approach it.',
        'frightened',
      ),
    ).toBe('mention');
    expect(
      relationOf(
        'The target is blinded, and frightened creatures can approach it.',
        'blinded',
      ),
    ).toBe('applies');
  });
});

describe('non-copular infliction needs an affirmative clause (eshyra-mx0d.3 S3)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;
  const forms: readonly [string, (ctx: string) => string, string][] = [
    [
      'subjected',
      (ctx) => `${ctx}subjected to the petrified condition`,
      'petrified',
    ],
    [
      'trapped',
      (ctx) => `${ctx}trapped under the net and restrained`,
      'restrained',
    ],
  ];
  for (const [name, build, condition] of forms) {
    it(`${name}: affirmative main clause applies`, () => {
      expect(relationOf(`The creature is ${build('')}.`, condition)).toBe(
        'applies',
      );
    });
    for (const gate of ['If', 'While', 'Until', 'Unless']) {
      it(`${name}: ${gate} gate does not apply`, () => {
        expect(
          relationOf(
            `${gate} the target is ${build('')}, it takes damage.`,
            condition,
          ),
        ).not.toBe('applies');
      });
    }
    it(`${name}: early-end trigger does not apply`, () => {
      expect(
        relationOf(`The effect ends early if you are ${build('')}.`, condition),
      ).not.toBe('applies');
    });
    it(`${name}: relative clause does not apply`, () => {
      expect(
        relationOf(
          `The spell cures a creature that is ${build('')}.`,
          condition,
        ),
      ).not.toBe('applies');
    });
  }
  it('a cure bullet list does not apply', () => {
    const text =
      'The spell cures the following conditions based on current hit points: • 40 hit points or fewer: deafened and blinded.';
    expect(relationOf(text, 'deafened')).not.toBe('applies');
    expect(relationOf(text, 'blinded')).not.toBe('applies');
  });
  it('a suffers-an-effect bullet list still applies', () => {
    expect(
      relationOf(
        'On a failed save, a creature suffers an effect based on its current hit points: • 40 hit points or fewer: deafened and blinded for 10 minutes',
        'blinded',
      ),
    ).toBe('applies');
  });
  it('a bare "exiting prone" precondition is not infliction', () => {
    expect(
      relationOf(
        'If exiting prone, a creature has disadvantage on its next check.',
        'prone',
      ),
    ).not.toBe('applies');
  });
  it('corpse escape keeps the printed exiting-prone infliction', () => {
    expect(
      relationOf(
        'A swallowed creature can escape from the corpse by using 5 feet of movement, exiting prone.',
        'prone',
      ),
    ).toBe('applies');
  });
});

describe('release / cure removal is affirmative and source-justified (eshyra-mx0d.3 S4-S5)', () => {
  const relationOf = (text: string, condition: string) =>
    deriveConditionMechanics(text).find((e) => e.condition === condition)
      ?.relation;
  const families = [
    'poisoned',
    'frightened',
    'unconscious',
    'charmed',
    'blinded',
    'grappled',
    'prone',
  ];
  for (const condition of families) {
    it(`release a ${condition} creature fails closed`, () => {
      expect(
        relationOf(
          `You can release a ${condition} creature from the cage.`,
          condition,
        ),
      ).not.toBe('removes');
    });
  }
  it('release a restrained creature still removes', () => {
    expect(
      relationOf('The plants release a restrained creature.', 'restrained'),
    ).toBe('removes');
  });
  for (const [text, condition] of [
    ['The target is not cured of any effect making it blinded.', 'blinded'],
    [
      'Creatures healed by this spell are not cured of all diseases and any effect making them blinded or deafened.',
      'deafened',
    ],
    [
      'Creatures healed by this spell are not cured of all diseases and any effect making them blinded or deafened.',
      'blinded',
    ],
    ['You cannot release a restrained creature.', 'restrained'],
    ['You can’t release a restrained creature.', 'restrained'],
  ] as const) {
    it(`negated form does not remove ${condition}: ${text.slice(0, 60)}`, () => {
      expect(relationOf(text, condition)).not.toBe('removes');
    });
  }
  it('affirmative cure list removes every alternative', () => {
    const text =
      'Creatures healed by this spell are also cured of all diseases and any effect making them blinded or deafened.';
    expect(relationOf(text, 'blinded')).toBe('removes');
    expect(relationOf(text, 'deafened')).toBe('removes');
  });
});

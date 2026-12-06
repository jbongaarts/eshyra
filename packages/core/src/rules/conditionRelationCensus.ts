/**
 * Reviewed condition-relation census for the SRD 5.1 rules pack.
 *
 * Deciding what a sentence DOES with a condition (inflicts it, ends it,
 * blocks it, gates on it, merely names it) is a judgment about prose intent.
 * It is made once, by a reviewer reading the printed source, and recorded
 * here — never re-derived by a pattern classifier (eshyra-rv4f; ADR 0017 and
 * docs/rules-pack-compiler.md section 3, curated semantic input).
 *
 * One row per `mechanics.conditions` leaf in `records.json`:
 * - `recordKey`  the owning record;
 * - `path`       the JSON pointer, relative to `record.data`, of the owning
 *                `mechanics` object (e.g. `/actions/3/mechanics`);
 * - `condition`  the SRD condition name the leaf carries;
 * - `relation`   the reviewed relation (`CONDITION_RELATION_VALUES`);
 * - `sourceText` the verbatim printed sentence that justifies the relation
 *                (for `mention`, the sentence that names the condition). It
 *                must occur verbatim in the prose paired with that mechanics
 *                object, exactly the span its producer read (see `rootProse`
 *                in conditionRelationCensusCheck.ts): `description` plus
 *                `higherLevels` for spells, the reconstructed description +
 *                sections (option text stripped once scoped) for features, the
 *                pre-version slice for the Sphere trap, `description` for other
 *                records, and `text` for nested entries.
 *
 * The importer emits the relation from this table and fails closed when a
 * named condition has no row, a row has no emitted leaf, or a row's
 * `sourceText` is not verbatim in the owning prose. `srdAudit.ts` checks the
 * committed pack against the same table. Rows are kept sorted by
 * (recordKey, path, condition).
 *
 * Provenance (ADR 0021 sections 1-2): the table was seeded from the earlier
 * classifier's output and then every row was individually reviewed against
 * print by GPT-6.2 Sol: eshyra-rv4f.2 reviewed all 555 rows and corrected 87
 * relations, and eshyra-rv4f.4, .6, .8 and .10 re-reviewed the table and
 * accepted every row each time. Each row's `decidedBy` records that decider.
 * `ambiguity` marks, per row, whether the print admits more than one
 * reasonable relation; the `high` rows (with `ambiguityBasis`) were flagged by
 * claude-sonnet-5-5 (eshyra-rv4f.11) and are referred to Sol for adjudication.
 * No relation or quote changed when this metadata was added.
 */
import { deepFreeze } from './censusCore.js';
import type { ConditionRelation } from './conditionRelations.js';

/**
 * The closed set of models that may decide a census row (ADR 0021 section 1).
 * Every row is validated against it; a new decider is added here deliberately.
 */
export const CENSUS_MODEL_IDS = [
  'gpt-6.2-sol',
  'gpt-6-luna',
  'claude-opus-4-8',
  'claude-sonnet-5-5',
] as const;

export type CensusModelId = (typeof CENSUS_MODEL_IDS)[number];

/**
 * The strongest review model in use. ADR 0021 section 2: a row whose print
 * admits more than one reasonable reading is adjudicated by this model.
 */
export const CENSUS_ADJUDICATOR: CensusModelId = 'gpt-6.2-sol';

export interface ConditionRelationCensusRow {
  readonly recordKey: string;
  readonly path: string;
  readonly condition: string;
  readonly relation: ConditionRelation;
  readonly sourceText: string;
  /** The model that decided (or reviewed against print) this row. */
  readonly decidedBy: CensusModelId;
  /**
   * `high` when the printed sentence admits more than one reasonable relation;
   * the row is then adjudicated by `CENSUS_ADJUDICATOR` and carries
   * `ambiguityBasis`.
   */
  readonly ambiguity: 'low' | 'high';
  /** One line naming the competing readings; present exactly when `high`. */
  readonly ambiguityBasis?: string;
}

export const CONDITION_RELATION_CENSUS: readonly ConditionRelationCensusRow[] =
  [
    {
      recordKey: 'action:dodge',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'You lose this benefit if you are incapacitated (as explained in appendix PH-A) or if your speed drops to 0.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'ancestry:elf',
      path: '/traits/7/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'You have advantage on saving throws against being charmed, and magic can’t put you to sleep.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'ancestry:half-elf',
      path: '/traits/6/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'You have advantage on saving throws against being charmed, and magic can’t put you to sleep.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'ancestry:halfling',
      path: '/traits/6/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'You have advantage on saving throws against being frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'ancestry:high-elf',
      path: '/traits/7/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'You have advantage on saving throws against being charmed, and magic can’t put you to sleep.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'ancestry:lightfoot-halfling',
      path: '/traits/6/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'You have advantage on saving throws against being frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:aboleth',
      path: '/actions/3/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'The target must succeed on a DC 14 Wisdom saving throw or be magically charmed by the aboleth until the aboleth dies or until it is on a different plane of existence from the target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:aboleth',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        'One creature charmed by the aboleth takes 10 (3d6) psychic damage, and the aboleth regains hit points equal to the damage the creature takes.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-black-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 16 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-black-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 19 Dexterity saving throw or take 13 (2d6 + 6) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-blue-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 17 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-blue-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 20 Dexterity saving throw or take 14 (2d6 + 7) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-brass-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 16 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-brass-dragon',
      path: '/actions/7/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 18 Constitution saving throw or fall unconscious for 10 minutes.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-brass-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 19 Dexterity saving throw or take 13 (2d6 + 6) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-bronze-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 17 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-bronze-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 20 Dexterity saving throw or take 14 (2d6 + 7) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-copper-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 16 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-copper-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 19 Dexterity saving throw or take 13 (2d6 + 6) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-gold-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 21 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-gold-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 22 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-green-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 16 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-green-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 19 Dexterity saving throw or take 13 (2d6 + 6) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-red-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 19 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-red-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 22 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-silver-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 18 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-silver-dragon',
      path: '/actions/7/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 20 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-silver-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 21 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-white-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 14 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:adult-white-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 10 feet of the dragon must succeed on a DC 19 Dexterity saving throw or take 13 (2d6 + 6) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:air-elemental',
      path: '/actions/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'On a failure, a target takes 15 (3d8 + 2) bludgeoning damage and is flung up 20 feet away from the elemental in a random direction and knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-black-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 19 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-black-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 23 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-blue-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 20 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-blue-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 24 Dexterity saving throw or take 16 (2d6 + 9) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-brass-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 18 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-brass-dragon',
      path: '/actions/7/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 21 Constitution saving throw or fall unconscious for 10 minutes.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-brass-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 22 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-bronze-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 20 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-bronze-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 24 Dexterity saving throw or take 16 (2d6 + 9) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-copper-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 19 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-copper-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 23 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-gold-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 24 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-gold-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 25 Dexterity saving throw or take 17 (2d6 + 10) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-green-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 19 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-green-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 23 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-red-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 21 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-red-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 25 Dexterity saving throw or take 17 (2d6 + 10) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-silver-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 21 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-silver-dragon',
      path: '/actions/7/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 24 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-silver-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 25 Dexterity saving throw or take 17 (2d6 + 10) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-white-dragon',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the dragon’s choice that is within 120 feet of the dragon and aware of it must succeed on a DC 16 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ancient-white-dragon',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the dragon must succeed on a DC 22 Dexterity saving throw or take 15 (2d6 + 8) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:androsphinx',
      path: '/actions/3/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature that fails a DC 18 Wisdom saving throw is frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:androsphinx',
      path: '/actions/4/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'Each creature that fails a DC 18 Wisdom saving throw is deafened and frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:androsphinx',
      path: '/actions/4/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature that fails a DC 18 Wisdom saving throw is deafened and frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:androsphinx',
      path: '/actions/4/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'A frightened creature is paralyzed and can repeat the saving throw at the end of each of its turns, ending the effect on itself on a success.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:androsphinx',
      path: '/actions/5/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature takes 44 (8d10) thunder damage and is knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:animated-armor',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'The armor is incapacitated while in the area of an antimagic field.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:animated-armor',
      path: '/traits/0/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If targeted by dispel magic, the armor must succeed on a Constitution saving throw against the caster’s spell save DC or fall unconscious for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ankheg',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If the target is a Large or smaller creature, it is grappled (escape DC 13).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ankheg',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'The ankheg spits acid in a line that is 30 feet long and 5 feet wide, provided that it has no creature grappled.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'A negative precondition on a use of the attack: gates (precondition) and exclusion (targeting/use exclusion) are both reasonable.',
    },
    {
      recordKey: 'creature:assassin',
      path: '/traits/2/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'Once per turn, the assassin deals an extra 14 (4d6) damage when it hits a target with a weapon attack and has advantage on the attack roll, or when the target is within 5 feet of an ally of the assassin that isn’t incapacitated and the assassin doesn’t have disadvantage on the attack roll.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:baboon',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The baboon has advantage on an attack roll against a creature if at least one of the baboon’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:basilisk',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'If a creature starts its turn within 30 feet of the basilisk and the two of them can see each other, the basilisk can force the creature to make a DC 12 Constitution saving throw if the basilisk isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:basilisk',
      path: '/traits/0/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText:
        'On a failure, the creature is petrified until freed by the greater restoration spell or other magic.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:basilisk',
      path: '/traits/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'On a failed save, the creature magically begins to turn to stone and is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:bat',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText: 'The bat can’t use its blindsight while deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:bearded-devil',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 6 (1d8 + 2) piercing damage, and the target must succeed on a DC 12 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:bearded-devil',
      path: '/traits/2/mechanics',
      condition: 'frightened',
      relation: 'prevents',
      sourceText:
        'The devil can’t be frightened while it can see an allied creature within 30 feet of it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:behir',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'The target is grappled (escape DC 16) if the behir isn’t already constricting a creature, and the target is restrained until this grapple ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:behir',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'The target is grappled (escape DC 16) if the behir isn’t already constricting a creature, and the target is restrained until this grapple ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:behir',
      path: '/actions/4/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'While swallowed, the target is blinded and restrained, it has total cover against attacks and other effects outside the behir, and it takes 21 (6d6) acid damage at the start of each of the behir’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:behir',
      path: '/actions/4/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the behir takes 30 damage or more on a single turn from the swallowed creature, the behir must succeed on a DC 14 Constitution saving throw at the end of that turn or regurgitate the creature, which falls prone in a space within 10 feet of the behir.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:behir',
      path: '/actions/4/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'While swallowed, the target is blinded and restrained, it has total cover against attacks and other effects outside the behir, and it takes 21 (6d6) acid damage at the start of each of the behir’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:blood-hawk',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The hawk has advantage on an attack roll against a creature if at least one of the hawk’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:boar',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:bone-devil',
      path: '/actions/2/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 13 (2d8 + 4) piercing damage plus 17 (5d6) poison damage, and the target must succeed on a DC 14 Constitution saving throw or become poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:brass-dragon-wyrmling',
      path: '/actions/3/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 11 Constitution saving throw or fall unconscious for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:bulette',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Each of those creatures must succeed on a DC 16 Strength or Dexterity saving throw (target’s choice) or be knocked prone and take 14 (3d6 + 4) bludgeoning damage plus 14 (3d6 + 4) slashing damage.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chain-devil',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'The target is grappled (escape DC 14) if the devil isn’t already grappling a creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chain-devil',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained and takes 7 (2d6) piercing damage at the start of each of its turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chain-devil',
      path: '/actions/2/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'An animated chain reverts to its inanimate state if reduced to 0 hit points or if the devil is incapacitated or dies.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'creature:chain-devil',
      path: '/reactions/0/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'If the creature can see the devil, it must succeed on a DC 14 Wisdom saving throw or be frightened until the end of its turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chuul',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'The target is grappled (escape DC 14) if it is a Large or smaller creature and the chuul doesn’t have two other creatures grappled.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chuul',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'One creature grappled by the chuul must succeed on a DC 13 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chuul',
      path: '/actions/2/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText: 'Until this poison ends, the target is paralyzed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:chuul',
      path: '/actions/2/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'One creature grappled by the chuul must succeed on a DC 13 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cloaker',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'If the cloaker has advantage against the target, the cloaker attaches to the target’s head, and the target is blinded and unable to breathe while the cloaker is attached.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cloaker',
      path: '/actions/3/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature within 60 feet of the cloaker that can hear its moan and that isn’t an aberration must succeed on a DC 13 Wisdom saving throw or become frightened until the end of the cloaker’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cockatrice',
      path: '/actions/0/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText: 'On a failure, the creature is petrified for 24 hours.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cockatrice',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'On a failed save, the creature begins to turn to stone and is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:constrictor-snake',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 6 (1d8 + 2) bludgeoning damage, and the target is grappled (escape DC 14).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:constrictor-snake',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the creature is restrained, and the snake can’t constrict another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:couatl',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 8 (1d6 + 5) piercing damage, and the target must succeed on a DC 13 Constitution saving throw or be poisoned for 24 hours.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:couatl',
      path: '/actions/0/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText: 'Until this poison ends, the target is unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:couatl',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 10 (2d6 + 3) bludgeoning damage, and the target is grappled (escape DC 15).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:couatl',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the couatl can’t constrict another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:crocodile',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 7 (1d10 + 2) piercing damage, and the target is grappled (escape DC 12).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:crocodile',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the crocodile can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cult-fanatic',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The fanatic has advantage on saving throws against being charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cult-fanatic',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'The fanatic has advantage on saving throws against being charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cultist',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The cultist has advantage on saving throws against being charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:cultist',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'The cultist has advantage on saving throws against being charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:darkmantle',
      path: '/actions/0/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'If the target is Medium or smaller and the darkmantle has advantage on the attack roll, it attaches by engulfing the target’s head, and the target is also blinded and unable to breathe while the darkmantle is attached in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:darkmantle',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText: 'The darkmantle can’t use its blindsight while deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 12 Constitution saving throw against disease or become poisoned until the disease is cured.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/traits/0/mechanics',
      condition: 'blinded',
      relation: 'advantage',
      sourceText:
        'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'advantage',
      sourceText:
        'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/traits/0/mechanics',
      condition: 'stunned',
      relation: 'advantage',
      sourceText:
        'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:death-dog',
      path: '/traits/0/mechanics',
      condition: 'unconscious',
      relation: 'advantage',
      sourceText:
        'The dog has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, or knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dire-wolf',
      path: '/actions/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dire-wolf',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The wolf has advantage on an attack roll against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:djinni',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Any creature but the djinni that enters the whirlwind must succeed on a DC 18 Strength saving throw or be restrained by it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dragon-turtle',
      path: '/actions/3/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 20 Strength saving throw or be pushed up to 10 feet away from the dragon turtle and knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dretch',
      path: '/actions/3/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Any creature that starts its turn in that area must succeed on a DC 11 Constitution saving throw or be poisoned until the start of its next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:drider',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The drider has advantage on saving throws against being charmed, and magic can’t put the drider to sleep.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dryad',
      path: '/actions/1/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'If the target can see the dryad, it must succeed on a DC 14 Wisdom saving throw or be magically charmed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:duergar',
      path: '/actions/3/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'The duergar magically turns invisible until it attacks, casts a spell, or uses its Enlarge, or until its concentration is broken, up to 1 hour (as if concentrating on a spell). Any equipment the duergar wears or carries is invisible with it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:duergar',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The duergar has advantage on saving throws against poison, spells, and illusions, as well as to resist being charmed or paralyzed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:duergar',
      path: '/traits/0/mechanics',
      condition: 'paralyzed',
      relation: 'advantage',
      sourceText:
        'The duergar has advantage on saving throws against poison, spells, and illusions, as well as to resist being charmed or paralyzed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dust-mephit',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 10 Dexterity saving throw or be blinded for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:dust-mephit',
      path: '/traits/0/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'Each creature within 5 feet of it must then succeed on a DC 10 Constitution saving throw or be blinded for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elephant',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +8 to hit, reach 5 ft., one prone creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elephant',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the elephant moves at least 20 feet straight toward a creature and then hits it with a gore attack on the same turn, that target must succeed on a DC 12 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elf-drow',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 5 (1d6 + 2) piercing damage, and the target must succeed on a DC 13 Constitution saving throw or be poisoned for 1 hour.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elf-drow',
      path: '/actions/1/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If the saving throw fails by 5 or more, the target is also unconscious while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elf-drow',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The drow has advantage on saving throws against being charmed, and magic can’t put the drow to sleep.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elk',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +5 to hit, reach 5 ft., one prone creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:elk',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:erinyes',
      path: '/actions/2/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 7 (1d8 + 3) piercing damage plus 13 (3d8) poison damage, and the target must succeed on a DC 14 Constitution saving throw or be poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettercap',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'The target must succeed on a DC 11 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettercap',
      path: '/actions/3/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText: 'Hit: The creature is restrained by webbing.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettin',
      path: '/traits/0/mechanics',
      condition: 'blinded',
      relation: 'advantage',
      sourceText:
        'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettin',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettin',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'advantage',
      sourceText:
        'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettin',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettin',
      path: '/traits/0/mechanics',
      condition: 'stunned',
      relation: 'advantage',
      sourceText:
        'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ettin',
      path: '/traits/0/mechanics',
      condition: 'unconscious',
      relation: 'advantage',
      sourceText:
        'The ettin has advantage on Wisdom (Perception) checks and on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:flying-sword',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'The sword is incapacitated while in the area of an antimagic field.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:flying-sword',
      path: '/traits/0/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If targeted by dispel magic, the sword must succeed on a Constitution saving throw against the caster’s spell save DC or fall unconscious for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gelatinous-cube',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'The engulfed creature can’t breathe, is restrained, and takes 21 (6d6) acid damage at the start of each of the cube’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghast',
      path: '/actions/1/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the target is a creature other than an undead, it must succeed on a DC 10 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghast',
      path: '/traits/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Any creature that starts its turn within 5 feet of the ghast must succeed on a DC 10 Constitution saving throw or be poisoned until the start of its next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghost',
      path: '/actions/2/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each non-undead creature within 60 feet of the ghost that can see it must succeed on a DC 13 Wisdom saving throw or be frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghost',
      path: '/actions/3/mechanics',
      condition: 'charmed',
      relation: 'immune',
      sourceText:
        'The ghost can’t be targeted by any attack, spell, or other effect, except ones that turn undead, and it retains its alignment, Intelligence, Wisdom, Charisma, and immunity to being charmed and frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghost',
      path: '/actions/3/mechanics',
      condition: 'frightened',
      relation: 'immune',
      sourceText:
        'The ghost can’t be targeted by any attack, spell, or other effect, except ones that turn undead, and it retains its alignment, Intelligence, Wisdom, Charisma, and immunity to being charmed and frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghost',
      path: '/actions/3/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'One humanoid that the ghost can see within 5 feet of it must succeed on a DC 13 Charisma saving throw or be possessed by the ghost; the ghost then disappears, and the target is incapacitated and loses control of its body.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ghoul',
      path: '/actions/1/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the target is a creature other than an elf or undead, it must succeed on a DC 10 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-bat',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText: 'The bat can’t use its blindsight while deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-boar',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-centipede',
      path: '/actions/0/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-centipede',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-constrictor-snake',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 13 (2d8 + 4) bludgeoning damage, and the target is grappled (escape DC 16).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-constrictor-snake',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the creature is restrained, and the snake can’t constrict another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-crab',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 4 (1d6 + 1) bludgeoning damage, and the target is grappled (escape DC 11).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-crocodile',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 21 (3d10 + 5) piercing damage, and the target is grappled (escape DC 16).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-crocodile',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the crocodile can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-crocodile',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'exclusion',
      sourceText:
        'Melee Weapon Attack: +8 to hit, reach 10 ft., one target not grappled by the crocodile.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-crocodile',
      path: '/actions/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 16 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-elk',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +6 to hit, reach 5 ft., one prone creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-elk',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 14 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-frog',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 4 (1d6 + 1) piercing damage, and the target is grappled (escape DC 11).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-frog',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the frog can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-frog',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'The swallowed target is blinded and restrained, it has total cover against attacks and other effects outside the frog, and it takes 5 (2d4) acid damage at the start of each of the frog’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-frog',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the frog dies, a swallowed creature is no longer restrained by it and can escape from the corpse using 5 feet of movement, exiting prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Prone is the result of escaping the corpse while the same sentence removes restraint: applies, removes or a plain mention are all defensible.',
    },
    {
      recordKey: 'creature:giant-frog',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'The swallowed target is blinded and restrained, it has total cover against attacks and other effects outside the frog, and it takes 5 (2d4) acid damage at the start of each of the frog’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-goat',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-goat',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'advantage',
      sourceText:
        'The goat has advantage on Strength and Dexterity saving throws made against effects that would knock it prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-octopus',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText: 'If the target is a creature, it is grappled (escape DC 16).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-octopus',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the octopus can’t use its tentacles on another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-rat',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The rat has advantage on an attack roll against a creature if at least one of the rat’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-scorpion',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 6 (1d8 + 2) bludgeoning damage, and the target is grappled (escape DC 12).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-sea-horse',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'It the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-spider',
      path: '/actions/0/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-spider',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-spider',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText: 'Hit: The target is restrained by webbing.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-toad',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 7 (1d10 + 2) piercing damage plus 5 (1d10) poison damage, and the target is grappled (escape DC 13).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-toad',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the toad can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-toad',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'The swallowed target is blinded and restrained, it has total cover against attacks and other effects outside the toad, and it takes 10 (3d6) acid damage at the start of each of the toad’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-toad',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the toad dies, a swallowed creature is no longer restrained by it and can escape from the corpse using 5 feet of movement, exiting prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Prone is the result of escaping the corpse while the same sentence removes restraint: applies, removes or a plain mention are all defensible.',
    },
    {
      recordKey: 'creature:giant-toad',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'The swallowed target is blinded and restrained, it has total cover against attacks and other effects outside the toad, and it takes 10 (3d6) acid damage at the start of each of the toad’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-vulture',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The vulture has advantage on an attack roll against a creature if at least one of the vulture’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-wasp',
      path: '/actions/0/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-wasp',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-wolf-spider',
      path: '/actions/0/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:giant-wolf-spider',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gibbering-mouther',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is Medium or smaller, it must succeed on a DC 10 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gibbering-mouther',
      path: '/actions/2/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'Each creature within 5 feet of the flash must succeed on a DC 13 Dexterity saving throw or be blinded until the end of the mouther’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gibbering-mouther',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The mouther babbles incoherently while it can see any creature and isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:glabrezu',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If the target is a Medium or smaller creature, it is grappled (escape DC 15).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gladiator',
      path: '/actions/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a Medium or smaller creature, it must succeed on a DC 15 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gladiator',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'The gladiator has advantage on saving throws against being frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gnome-deep-svirfneblin',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 4 (1d4 + 2) piercing damage, and the target must succeed on a DC 12 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:goat',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 10 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:goat',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'advantage',
      sourceText:
        'The goat has advantage on Strength and Dexterity saving throws made against effects that would knock it prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gorgon',
      path: '/actions/2/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText:
        'On a failure, the target is petrified until freed by the greater restoration spell or other magic.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gorgon',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'On a failed save, a target begins to turn to stone and is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:gorgon',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the gorgon moves at least 20 feet straight toward a creature and then hits it with a gore attack on the same turn, that target must succeed on a DC 16 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:green-hag',
      path: '/actions/2/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'The hag magically turns invisible until she attacks or casts a spell, or until her concentration ends (as if concentrating on a spell).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:grimlock',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText:
        'The grimlock can’t use its blindsight while deafened and unable to smell.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:harpy',
      path: '/actions/3/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'Every humanoid and giant within 300 feet of the harpy that can hear the song must succeed on a DC 11 Wisdom saving throw or be charmed until the song ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:harpy',
      path: '/actions/3/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'While charmed by the harpy, a target is incapacitated and ignores the songs of other harpies.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hell-hound',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The hound has advantage on an attack roll against a creature if at least one of the hound’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hezrou',
      path: '/traits/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Any creature that starts its turn within 10 feet of the hezrou must succeed on a DC 14 Constitution saving throw or be poisoned until the start of its next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hobgoblin',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'Once per turn, the hobgoblin can deal an extra 7 (2d6) damage to a creature it hits with a weapon attack if that creature is within 5 feet of an ally of the hobgoblin that isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:homunculus',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 1 piercing damage, and the target must succeed on a DC 10 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:homunculus',
      path: '/actions/0/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If the saving throw fails by 5 or more, the target is instead poisoned for 5 (1d10) minutes and unconscious while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hydra',
      path: '/traits/1/mechanics',
      condition: 'blinded',
      relation: 'advantage',
      sourceText:
        'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hydra',
      path: '/traits/1/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hydra',
      path: '/traits/1/mechanics',
      condition: 'deafened',
      relation: 'advantage',
      sourceText:
        'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hydra',
      path: '/traits/1/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hydra',
      path: '/traits/1/mechanics',
      condition: 'stunned',
      relation: 'advantage',
      sourceText:
        'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hydra',
      path: '/traits/1/mechanics',
      condition: 'unconscious',
      relation: 'advantage',
      sourceText:
        'While it has more than one head, the hydra has advantage on saving throws against being blinded, charmed, deafened, frightened, stunned, and knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:hyena',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The hyena has advantage on an attack roll against a creature if at least one of the hyena’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:ice-devil',
      path: '/actions/4/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'The creature chooses which side of the wall to end up on, unless the creature is incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        "Adjudicated by gpt-6.2-sol (eshyra-rv4f.12 S10): the wall ejects every creature in its space and the exception takes away an incapacitated creature's choice of side, a benefit exclusion on a creature already affected (was gates).",
    },
    {
      recordKey: 'creature:imp',
      path: '/actions/1/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'The imp magically turns invisible until it attacks or until its concentration ends (as if concentrating on a spell). Any equipment the imp wears or carries is invisible with it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:invisible-stalker',
      path: '/traits/0/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText: 'The stalker is invisible.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:jackal',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The jackal has advantage on an attack roll against a creature if at least one of the jackal’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:killer-whale',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText: 'The whale can’t use its blindsight while deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:knight',
      path: '/actions/3/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText: 'This effect ends if the knight is incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'creature:knight',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'The knight has advantage on saving throws against being frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kobold',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The kobold has advantage on an attack roll against a creature if at least one of the kobold’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'While swallowed, the creature is blinded and restrained, it has total cover against attacks and other effects outside the kraken, and it takes 42 (12d6) acid damage at the start of each of the kraken’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'removes',
      sourceText:
        'If the target is a Large or smaller creature grappled by the kraken, that creature is swallowed, and the grapple ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the kraken takes 50 damage or more on a single turn from a creature inside it, the kraken must succeed on a DC 25 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, which fall prone in a space within 10 feet of the kraken.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'While swallowed, the creature is blinded and restrained, it has total cover against attacks and other effects outside the kraken, and it takes 42 (12d6) acid damage at the start of each of the kraken’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 20 (3d6 + 10) bludgeoning damage, and the target is grappled (escape DC 18).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText: 'Until this grapple ends, the target is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/3/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'One Large or smaller object held or creature grappled by the kraken is thrown up to 60 feet in a random direction and knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/actions/3/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'One Large or smaller object held or creature grappled by the kraken is thrown up to 60 feet in a random direction and knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:kraken',
      path: '/traits/1/mechanics',
      condition: 'grappled',
      relation: 'removes',
      sourceText:
        'It can spend 5 feet of movement to escape from nonmagical restraints or being grappled.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Spending movement to escape being grappled: removes (the grapple ends) versus a non-mutating mention of an escape option.',
    },
    {
      recordKey: 'creature:kraken',
      path: '/traits/1/mechanics',
      condition: 'restrained',
      relation: 'prevents',
      sourceText:
        'The kraken ignores difficult terrain, and magical effects can’t reduce its speed or cause it to be restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:lich',
      path: '/actions/0/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'The target must succeed on a DC 18 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:lich',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'The target must succeed on a DC 18 Wisdom saving throw against this magic or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:lion',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The lion has advantage on an attack roll against a creature if at least one of the lion’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:lion',
      path: '/traits/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the lion moves at least 20 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mammoth',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +10 to hit, reach 5 ft., one prone creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mammoth',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the mammoth moves at least 20 feet straight toward a creature and then hits it with a gore attack on the same turn, that target must succeed on a DC 18 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:marilith',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If the target is Medium or smaller, it is grappled (escape DC 19).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:marilith',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, the marilith can automatically hit the target with its tail, and the marilith can’t make tail attacks against other targets.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mastiff',
      path: '/actions/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:medusa',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'When a creature that can see the medusa’s eyes starts its turn within 30 feet of the medusa, the medusa can force it to make a DC 14 Constitution saving throw if the medusa isn’t incapacitated and can see the creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:medusa',
      path: '/traits/0/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText:
        'If the saving throw fails by 5 or more, the creature is instantly petrified.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:medusa',
      path: '/traits/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Otherwise, a creature that fails the save begins to turn to stone and is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mimic',
      path: '/traits/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'A Huge or smaller creature adhered to the mimic is also grappled by it (escape DC 13).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mimic',
      path: '/traits/3/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'The mimic has advantage on attack rolls against any creature grappled by it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:minotaur',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 14 Strength saving throw or be pushed up to 10 feet away and knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:minotaur-skeleton',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 14 Strength saving throw or be pushed up to 10 feet away and knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mule',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'advantage',
      sourceText:
        'The mule has advantage on Strength and Dexterity saving throws made against effects that would knock it prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy',
      path: '/actions/2/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'If the target can see the mummy, it must succeed on a DC 11 Wisdom saving throw against this magic or become frightened until the end of the mummy’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy',
      path: '/actions/2/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the target fails the saving throw by 5 or more, it is also paralyzed for the same duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/actions/2/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'If the target can see the mummy lord, it must succeed on a DC 16 Wisdom saving throw against this magic or become frightened until the end of the mummy’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/actions/2/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the target fails the saving throw by 5 or more, it is also paralyzed for the same duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'Each creature within 5 feet of the mummy lord must succeed on a DC 16 Constitution saving throw or be blinded until the end of the creature’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'Each non-undead creature within 10 feet of the mummy lord that can hear the magical utterance must succeed on a DC 16 Constitution saving throw or be stunned until the end of the mummy lord’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/4/mechanics',
      condition: 'grappled',
      relation: 'prevents',
      sourceText:
        'While in whirlwind form, the mummy lord is immune to all damage, and it can’t be grappled, petrified, knocked prone, restrained, or stunned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/4/mechanics',
      condition: 'petrified',
      relation: 'prevents',
      sourceText:
        'While in whirlwind form, the mummy lord is immune to all damage, and it can’t be grappled, petrified, knocked prone, restrained, or stunned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/4/mechanics',
      condition: 'prone',
      relation: 'prevents',
      sourceText:
        'While in whirlwind form, the mummy lord is immune to all damage, and it can’t be grappled, petrified, knocked prone, restrained, or stunned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/4/mechanics',
      condition: 'restrained',
      relation: 'prevents',
      sourceText:
        'While in whirlwind form, the mummy lord is immune to all damage, and it can’t be grappled, petrified, knocked prone, restrained, or stunned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:mummy-lord',
      path: '/legendaryActions/entries/4/mechanics',
      condition: 'stunned',
      relation: 'prevents',
      sourceText:
        'While in whirlwind form, the mummy lord is immune to all damage, and it can’t be grappled, petrified, knocked prone, restrained, or stunned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:nalfeshnee',
      path: '/actions/3/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature within 15 feet of the nalfeshnee that can see the light must succeed on a DC 15 Wisdom saving throw or be frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:octopus',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 1 bludgeoning damage, and the target is grappled (escape DC 10).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:otyugh',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 15 Constitution saving throw against disease or become poisoned until the disease is cured.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:otyugh',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If the target is Medium or smaller, it is grappled (escape DC 13) and restrained until the grapple ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:otyugh',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'If the target is Medium or smaller, it is grappled (escape DC 13) and restrained until the grapple ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:otyugh',
      path: '/actions/3/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'The otyugh slams creatures grappled by it into each other or a solid surface.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:otyugh',
      path: '/actions/3/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'Each creature must succeed on a DC 14 Constitution saving throw or take 10 (2d6 + 3) bludgeoning damage and be stunned until the end of the otyugh’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:panther',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the panther moves at least 20 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a DC 12 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:phase-spider',
      path: '/actions/0/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:phase-spider',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'If the poison damage reduces the target to 0 hit points, the target is stable but poisoned for 1 hour, even after regaining hit points, and is paralyzed while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:pit-fiend',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'The target must succeed on a DC 21 Constitution saving throw or become poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:pit-fiend',
      path: '/traits/0/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'On a failed save, the creature is frightened until the start of its next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:pit-fiend',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'Any creature hostile to the pit fiend that starts its turn within 20 feet of the pit fiend must make a DC 21 Wisdom saving throw, unless the pit fiend is incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:pseudodragon',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 4 (1d4 + 2) piercing damage, and the target must succeed on a DC 11 Constitution saving throw or become poisoned for 1 hour.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:pseudodragon',
      path: '/actions/1/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If the saving throw fails by 5 or more, the target falls unconscious for the same duration, or until it takes damage or another creature uses an action to shake it awake.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:purple-worm',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'A swallowed creature is blinded and restrained, it has total cover against attacks and other effects outside the worm, and it takes 21 (6d6) acid damage at the start of each of the worm’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:purple-worm',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the worm takes 30 damage or more on a single turn from a creature inside it, the worm must succeed on a DC 21 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, which fall prone in a space within 10 feet of the worm.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:purple-worm',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'A swallowed creature is blinded and restrained, it has total cover against attacks and other effects outside the worm, and it takes 21 (6d6) acid damage at the start of each of the worm’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:quasit',
      path: '/actions/0/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 5 (1d4 + 3) piercing damage, and the target must succeed on a DC 10 Constitution saving throw or take 5 (2d4) poison damage and become poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:quasit',
      path: '/actions/1/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'One creature of the quasit’s choice within 20 feet of it must succeed on a DC 10 Wisdom saving throw or be frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:quasit',
      path: '/actions/2/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'The quasit magically turns invisible until it attacks or uses Scare, or until its concentration ends (as if concentrating on a spell). Any equipment the quasit wears or carries is invisible with it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:reef-shark',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The shark has advantage on an attack roll against a creature if at least one of the shark’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:remorhaz',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText: 'If the target is a creature, it is grappled (escape DC 17).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:remorhaz',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the remorhaz can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:remorhaz',
      path: '/actions/1/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'While swallowed, the creature is blinded and restrained, it has total cover against attacks and other effects outside the remorhaz, and it takes 21 (6d6) acid damage at the start of each of the remorhaz’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:remorhaz',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the remorhaz takes 30 damage or more on a single turn from a creature inside it, the remorhaz must succeed on a DC 15 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, which fall prone in a space within 10 feet of the remorhaz.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:remorhaz',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'While swallowed, the creature is blinded and restrained, it has total cover against attacks and other effects outside the remorhaz, and it takes 21 (6d6) acid damage at the start of each of the remorhaz’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rhinoceros',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 15 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:roc',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 23 (4d6 + 9) slashing damage, and the target is grappled (escape DC 19).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:roc',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the roc can’t use its talons on another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:roper',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText: 'Hit: The target is grappled (escape DC 15).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:roper',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until the grapple ends, the target is restrained and has disadvantage on Strength checks and Strength saving throws, and the roper can’t use the same tendril on another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:roper',
      path: '/actions/3/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'The roper pulls each creature grappled by it up to 25 feet straight toward it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rug-of-smothering',
      path: '/actions/0/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, blinded, and at risk of suffocating, and the rug can’t smother another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rug-of-smothering',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText: 'Hit: The creature is grappled (escape DC 13).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rug-of-smothering',
      path: '/actions/0/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, blinded, and at risk of suffocating, and the rug can’t smother another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rug-of-smothering',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'The rug is incapacitated while in the area of an antimagic field.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rug-of-smothering',
      path: '/traits/0/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If targeted by dispel magic, the rug must succeed on a Constitution saving throw against the caster’s spell save DC or fall unconscious for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:rug-of-smothering',
      path: '/traits/1/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'While it is grappling a creature, the rug takes only half the damage dealt to it, and the creature grappled by the rug takes the other half.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:saber-toothed-tiger',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the tiger moves at least 20 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a DC 14 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:salamander',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'Hit: 11 (2d6 + 4) bludgeoning damage plus 7 (2d6) fire damage, and the target is grappled (escape DC 14).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:salamander',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, the salamander can automatically hit the target with its tail, and the salamander can’t make tail attacks against other targets.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:sea-hag',
      path: '/actions/1/mechanics',
      condition: 'frightened',
      relation: 'gates',
      sourceText:
        'The hag targets one frightened creature she can see within 30 feet of her.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:sea-hag',
      path: '/traits/1/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText: 'On a failed save, the creature is frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:shambling-mound',
      path: '/actions/0/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If both attacks hit a Medium or smaller target, the target is grappled (escape DC 14), and the shambling mound uses its Engulf on it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:shambling-mound',
      path: '/actions/2/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'The engulfed target is blinded, restrained, and unable to breathe, and it must succeed on a DC 14 Constitution saving throw at the start of each of the mound’s turns or take 13 (2d8 + 4) bludgeoning damage.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:shambling-mound',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'The shambling mound engulfs a Medium or smaller creature grappled by it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:shambling-mound',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'The engulfed target is blinded, restrained, and unable to breathe, and it must succeed on a DC 14 Constitution saving throw at the start of each of the mound’s turns or take 13 (2d8 + 4) bludgeoning damage.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:silver-dragon-wyrmling',
      path: '/actions/3/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 13 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:solar',
      path: '/legendaryActions/entries/2/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'If the target can see it, the target must succeed on a DC 15 Constitution saving throw or be blinded until magic such as the lesser restoration spell removes the blindness.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:sprite',
      path: '/actions/1/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Hit: 1 piercing damage, and the target must succeed on a DC 10 Constitution saving throw or become poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:sprite',
      path: '/actions/1/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If its saving throw result is 5 or lower, the poisoned target falls unconscious for the same duration, or until it takes damage or another creature takes an action to shake it awake.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:sprite',
      path: '/actions/3/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'The sprite magically turns invisible until it attacks or casts a spell, or until its concentration ends (as if concentrating on a spell). Any equipment the sprite wears or carries is invisible with it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:spy',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The spy deals an extra 7 (2d6) damage when it hits a target with a weapon attack and has advantage on the attack roll, or when the target is within 5 feet of an ally of the spy that isn’t incapacitated and the spy doesn’t have disadvantage on the attack roll.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:stone-giant',
      path: '/actions/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 17 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:succubus-incubus',
      path: '/actions/1/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'One humanoid the fiend can see within 30 feet of it must succeed on a DC 15 Wisdom saving throw or be magically charmed for 1 day.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:succubus-incubus',
      path: '/actions/2/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        'The fiend kisses a creature charmed by it or a willing creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:succubus-incubus',
      path: '/traits/0/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        'The fiend ignores the range restriction on its telepathy when communicating with a creature it has charmed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:swarm-of-bats',
      path: '/traits/0/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText: 'The swarm can’t use its blindsight while deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText: 'If the target is a creature, it is grappled (escape DC 20).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the tarrasque can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/4/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 20 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/5/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature of the tarrasque’s choice within 120 feet of it and aware of it must succeed on a DC 17 Wisdom saving throw or become frightened for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/6/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'While swallowed, the creature is blinded and restrained, it has total cover against attacks and other effects outside the tarrasque, and it takes 56 (16d6) acid damage at the start of each of the tarrasque’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/6/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the tarrasque takes 60 damage or more on a single turn from a creature inside it, the tarrasque must succeed on a DC 20 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, which fall prone in a space within 10 feet of the tarrasque.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tarrasque',
      path: '/actions/6/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'While swallowed, the creature is blinded and restrained, it has total cover against attacks and other effects outside the tarrasque, and it takes 56 (16d6) acid damage at the start of each of the tarrasque’s turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:thug',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The thug has advantage on an attack roll against a creature if at least one of the thug’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tiger',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the tiger moves at least 20 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tribal-warrior',
      path: '/traits/0/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The warrior has advantage on an attack roll against a creature if at least one of the warrior’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:triceratops',
      path: '/actions/1/mechanics',
      condition: 'prone',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +9 to hit, reach 5 ft., one prone creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:triceratops',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the triceratops moves at least 20 feet straight toward a creature and then hits it with a gore attack on the same turn, that target must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tyrannosaurus-rex',
      path: '/actions/1/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If the target is a Medium or smaller creature, it is grappled (escape DC 17).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:tyrannosaurus-rex',
      path: '/actions/1/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained, and the tyrannosaurus can’t bite another target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:unicorn',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 15 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +9 to hit, reach 5 ft., one willing creature, or a creature that is grappled by the vampire, incapacitated, or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/actions/2/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +9 to hit, reach 5 ft., one willing creature, or a creature that is grappled by the vampire, incapacitated, or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +9 to hit, reach 5 ft., one willing creature, or a creature that is grappled by the vampire, incapacitated, or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/actions/3/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'If the target can see the vampire, the target must succeed on a DC 17 Wisdom saving throw against this magic or be charmed by the vampire.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/traits/2/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText: 'It is then paralyzed until it regains at least 1 hit point.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/traits/2/mechanics',
      condition: 'unconscious',
      relation: 'prevents',
      sourceText:
        'When it drops to 0 hit points outside its resting place, the vampire transforms into a cloud of mist (as in the Shapechanger trait) instead of falling unconscious, provided that it isn’t in sunlight or running water.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The vampire becomes mist "instead of falling unconscious": prevents the condition, or a mention of a replaced outcome.',
    },
    {
      recordKey: 'creature:vampire',
      path: '/traits/8/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'If a piercing weapon made of wood is driven into the vampire’s heart while the vampire is incapacitated in its resting place, the vampire is paralyzed until the stake is removed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire',
      path: '/traits/8/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'If a piercing weapon made of wood is driven into the vampire’s heart while the vampire is incapacitated in its resting place, the vampire is paralyzed until the stake is removed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire-spawn',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +6 to hit, reach 5 ft., one willing creature, or a creature that is grappled by the vampire, incapacitated, or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire-spawn',
      path: '/actions/2/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +6 to hit, reach 5 ft., one willing creature, or a creature that is grappled by the vampire, incapacitated, or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire-spawn',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'gates',
      sourceText:
        'Melee Weapon Attack: +6 to hit, reach 5 ft., one willing creature, or a creature that is grappled by the vampire, incapacitated, or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vampire-spawn',
      path: '/traits/5/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The vampire is destroyed if a piercing weapon made of wood is driven into its heart while it is incapacitated in its resting place.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vrock',
      path: '/actions/3/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 14 Constitution saving throw or become poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vrock',
      path: '/actions/4/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'Each creature within 20 feet of it that can hear it and that isn’t a demon must succeed on a DC 14 Constitution saving throw or be stunned until the end of the vrock’s next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:vulture',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The vulture has advantage on an attack roll against a creature if at least one of the vulture’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:warhorse',
      path: '/traits/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the horse moves at least 20 feet straight toward a creature and then hits it with a hooves attack on the same turn, that target must succeed on a DC 14 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:water-elemental',
      path: '/actions/2/mechanics',
      condition: 'grappled',
      relation: 'applies',
      sourceText:
        'If it is Large or smaller, it is also grappled (escape DC 14).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:water-elemental',
      path: '/actions/2/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until this grapple ends, the target is restrained and unable to breathe unless it can breathe water.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:wereboar',
      path: '/traits/1/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:weretiger',
      path: '/traits/2/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the weretiger moves at least 15 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a DC 14 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:will-o-wisp',
      path: '/actions/1/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'The will-o’-wisp and its light magically become invisible until it attacks or uses its Consume Life, or until its concentration ends (as if concentrating on a spell).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:winter-wolf',
      path: '/actions/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 14 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:winter-wolf',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The wolf has advantage on an attack roll against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:wolf',
      path: '/actions/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:wolf',
      path: '/traits/1/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'The wolf has advantage on attack rolls against a creature if at least one of the wolf’s allies is within 5 feet of the creature and the ally isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:worg',
      path: '/actions/0/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If the target is a creature, it must succeed on a DC 13 Strength saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:young-brass-dragon',
      path: '/actions/5/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 14 Constitution saving throw or fall unconscious for 5 minutes.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'creature:young-silver-dragon',
      path: '/actions/5/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'Each creature in that area must succeed on a DC 17 Constitution saving throw or be paralyzed for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feat:grappler',
      path: '/mechanics',
      condition: 'grappled',
      relation: 'gates',
      sourceText:
        'You can use your action to try to pin a creature grappled by you.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feat:grappler',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'If you succeed, you and the creature are both restrained until the grapple ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:barbarian:danger-sense',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'exclusion',
      sourceText:
        'To gain this benefit, you can’t be blinded, deafened, or incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:barbarian:danger-sense',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText:
        'To gain this benefit, you can’t be blinded, deafened, or incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:barbarian:danger-sense',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'To gain this benefit, you can’t be blinded, deafened, or incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:barbarian:feral-instinct',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'Additionally, if you are surprised at the beginning of combat and aren’t incapacitated, you can act normally on your first turn, but only if you enter your rage before doing anything else on that turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:barbarian:persistent-rage',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'exclusion',
      sourceText:
        'Beginning at 15th level, your rage is so fierce that it ends early only if you fall unconscious or if you choose to end it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'feature:barbarian:rage',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'exclusion',
      sourceText:
        'It ends early if you are knocked unconscious or if your turn ends and you haven’t attacked a hostile creature since your last turn or taken damage since then.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'feature:bard:countercharm',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'advantage',
      sourceText:
        'During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:bard:countercharm',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'advantage',
      sourceText:
        'During that time, you and any friendly creatures within 30 feet of you have advantage on saving throws against being frightened or charmed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:bard:countercharm',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'The performance ends early if you are incapacitated or silenced or if you voluntarily end it (no action required).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'feature:circle-of-the-land:natures-ward',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'prevents',
      sourceText:
        'When you reach 10th level, you can’t be charmed or frightened by elementals or fey, and you are immune to poison and disease.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:circle-of-the-land:natures-ward',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'prevents',
      sourceText:
        'When you reach 10th level, you can’t be charmed or frightened by elementals or fey, and you are immune to poison and disease.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:college-of-lore:cutting-words',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        'The creature is immune if it can’t hear you or if it’s immune to being charmed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:draconic-bloodline:draconic-presence',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'For 1 minute or until you lose your concentration (as if you were casting a concentration spell), each hostile creature that starts its turn in this aura must succeed on a Wisdom saving throw or be charmed (if you chose awe) or frightened (if you chose fear) until the aura ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:draconic-bloodline:draconic-presence',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'For 1 minute or until you lose your concentration (as if you were casting a concentration spell), each hostile creature that starts its turn in this aura must succeed on a Wisdom saving throw or be charmed (if you chose awe) or frightened (if you chose fear) until the aura ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:druid:wild-shape',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'exclusion',
      sourceText:
        'You automatically revert if you fall unconscious, drop to 0 hit points, or die.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'feature:monk:empty-body',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'Beginning at 18th level, you can use your action to spend 4 ki points to become invisible for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:monk:stillness-of-mind',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'removes',
      sourceText:
        'Starting at 7th level, you can use your action to end one effect on yourself that is causing you to be charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:monk:stillness-of-mind',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'removes',
      sourceText:
        'Starting at 7th level, you can use your action to end one effect on yourself that is causing you to be charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:monk:stunning-strike',
      path: '/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'The target must succeed on a Constitution saving throw or be stunned until the end of your next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:oath-of-devotion:aura-of-devotion',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'prevents',
      sourceText:
        'Starting at 7th level, you and friendly creatures within 10 feet of you can’t be charmed while you are conscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:oath-of-devotion:channel-divinity',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'exclusion',
      sourceText:
        'If you are no longer holding or carrying this weapon, or if you fall unconscious, this effect ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'feature:paladin:aura-of-courage',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'prevents',
      sourceText:
        'Starting at 10th level, you and friendly creatures within 10 feet of you can’t be frightened while you are conscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:path-of-the-berserker:frenzy',
      path: '/mechanics',
      condition: 'exhaustion',
      relation: 'applies',
      sourceText:
        'When your rage ends, you suffer one level of exhaustion (as described in appendix PH-A).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:path-of-the-berserker:intimidating-presence',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'If the creature can see or hear you, it must succeed on a Wisdom saving throw (DC equal to 8 + your proficiency bonus + your Charisma modifier) or be frightened of you until the end of your next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:path-of-the-berserker:mindless-rage',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'prevents',
      sourceText:
        'Beginning at 6th level, you can’t be charmed or frightened while raging.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:path-of-the-berserker:mindless-rage',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'prevents',
      sourceText:
        'Beginning at 6th level, you can’t be charmed or frightened while raging.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:ranger:feral-senses',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'exclusion',
      sourceText:
        'You are also aware of the location of any invisible creature within 30 feet of you, provided that the creature isn’t hidden from you and you aren’t blinded or deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:ranger:feral-senses',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'exclusion',
      sourceText:
        'You are also aware of the location of any invisible creature within 30 feet of you, provided that the creature isn’t hidden from you and you aren’t blinded or deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:ranger:feral-senses',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'gates',
      sourceText:
        'You are also aware of the location of any invisible creature within 30 feet of you, provided that the creature isn’t hidden from you and you aren’t blinded or deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Awareness of invisible creatures: a gate on what the sense detects, or a mention only.',
    },
    {
      recordKey: 'feature:rogue:blindsense',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'gates',
      sourceText:
        'Starting at 14th level, if you are able to hear, you are aware of the location of any hidden or invisible creature within 10 feet of you.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Awareness of invisible creatures: a gate on what the sense detects, or a mention only.',
    },
    {
      recordKey: 'feature:rogue:elusive',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'No attack roll has advantage against you while you aren’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:rogue:sneak-attack',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'You don’t need advantage on the attack roll if another enemy of the target is within 5 feet of it, that enemy isn’t incapacitated, and you don’t have disadvantage on the attack roll.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'feature:way-of-the-open-hand:open-hand-technique',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Whenever you hit a creature with one of the attacks granted by your Flurry of Blows, you can impose one of the following effects on that target: • It must succeed on a Dexterity saving throw or be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:assassins-blood',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'On a failed save, it takes 6 (1d12) poison damage and is poisoned for 24 hours.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:cackle-fever',
      path: '/mechanics',
      condition: 'exhaustion',
      relation: 'applies',
      sourceText:
        'The infected creature gains one level of exhaustion that can’t be removed until the disease is cured.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:cackle-fever',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'On a failed save, the creature takes 5 (1d10) psychic damage and becomes incapacitated with mad laughter for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:crawler-mucus',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'This poison must be harvested from a dead or incapacitated crawler.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:crawler-mucus',
      path: '/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText: 'The poisoned creature is paralyzed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:crawler-mucus',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 13 Constitution saving throw or be poisoned for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:drow-poison',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 13 Constitution saving throw or be poisoned for 1 hour.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:drow-poison',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'If the saving throw fails by 5 or more, the creature is also unconscious while poisoned in this way.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:essence-of-ether',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 15 Constitution saving throw or become poisoned for 8 hours.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:essence-of-ether',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText: 'The poisoned creature is unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:falling-net',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Those in the area are trapped under the net and restrained, and those that fail a DC 10 Strength saving throw are also knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:falling-net',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Those in the area are trapped under the net and restrained, and those that fail a DC 10 Strength saving throw are also knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:malice',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText: 'The poisoned creature is blinded.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:malice',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 15 Constitution saving throw or become poisoned for 1 hour.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:oil-of-taggit',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 13 Constitution saving throw or become poisoned for 24 hours.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:oil-of-taggit',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText: 'The poisoned creature is unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:pale-tincture',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 16 Constitution saving throw or take 3 (1d6) poison damage and become poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:poison-needle',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature within range takes 1 piercing damage and 11 (2d10) poison damage, and must succeed on a DC 15 Constitution saving throw or be poisoned for 1 hour.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:purple-worm-poison',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'This poison must be harvested from a dead or incapacitated purple worm.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:rolling-sphere',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'Whenever the sphere enters a creature’s space or a creature enters its space while it’s rolling, that creature must succeed on a DC 15 Dexterity saving throw or take 55 (10d10) bludgeoning damage and be knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:serpent-venom',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'This poison must be harvested from a dead or incapacitated giant poisonous snake.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:sewer-plague',
      path: '/mechanics',
      condition: 'exhaustion',
      relation: 'applies',
      sourceText:
        'The infected creature suffers one level of exhaustion, and it regains only half the normal number of hit points from spending Hit Dice and no hit points from finishing a long rest.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:sight-rot',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'When it reaches −5, the victim is blinded until its sight is restored by magic such as lesser restoration or heal.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:torpor',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText: 'The poisoned creature is incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:torpor',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 15 Constitution saving throw or become poisoned for 4d6 hours.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:truth-serum',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'applies',
      sourceText:
        'A creature subjected to this poison must succeed on a DC 11 Constitution saving throw or become poisoned for 1 hour.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'hazard:wyvern-poison',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'This poison must be harvested from a dead or incapacitated wyvern.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:animal-friendship',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        "Otherwise, the beast must succeed on a Wisdom saving throw or be charmed by you for the spell's duration.",
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:animal-shapes',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'prevents',
      sourceText:
        'As long as the excess damage doesn’t reduce the creature’s normal form to 0 hit points, it isn’t knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Excess damage does not knock the creature unconscious while its normal form stays above 0 hit points: prevents, a damage-carryover exclusion, or a mention.',
    },
    {
      recordKey: 'spell:antimagic-field',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'A 10-foot-radius invisible sphere of antimagic surrounds you.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:antipathy-sympathy',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'When such a creature can see the target or comes within 60 feet of it, the creature must succeed on a Wisdom saving throw or become frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:arcane-eye',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'You create an invisible, magical eye within range that hovers in the air for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:astral-projection',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'The material body you leave behind is unconscious and in a state of suspended animation; it doesn’t need food or air and doesn’t age.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:awaken',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'The awakened beast or plant is charmed by you for 30 days or until you or your companions do anything harmful to it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:banishment',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText: 'While there, the target is incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:black-tentacles',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'When a creature enters the affected area for the first time on a turn or starts its turn there, the creature must succeed on a Dexterity saving throw or take 3d6 bludgeoning damage and be restrained by the tentacles until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:blindness-deafness',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'If it fails, the target is either blinded or deafened (your choice) for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:blindness-deafness',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'If it fails, the target is either blinded or deafened (your choice) for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:branding-smite',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'prevents',
      sourceText:
        "The attack deals an extra 2d6 radiant damage to the target, which becomes visible if it's invisible, and the target sheds dim light in a 5-foot radius and can't become invisible until the spell ends.",
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'One sentence both ends invisibility ("becomes visible") and bars it ("can\'t become invisible"): removes or prevents.',
    },
    {
      recordKey: 'spell:calm-emotions',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'suppresses',
      sourceText:
        'You can suppress any effect causing a target to be charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:calm-emotions',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'suppresses',
      sourceText:
        'You can suppress any effect causing a target to be charmed or frightened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:charm-person',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'If it fails the saving throw, it is charmed by you until the spell ends or until you or your companions do anything harmful to it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:clairvoyance',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'You create an invisible sensor within range in a location familiar to you (a place you have visited or seen before) or in an obvious location that is unfamiliar to you (such as behind a door, around a corner, or in a grove of trees).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:color-spray',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'Starting with the creature that has the lowest current hit points, each creature affected by this spell is blinded until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:color-spray',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'exclusion',
      sourceText:
        'Creatures in a 15-foot cone originating from you are affected in ascending order of their current hit points (ignoring unconscious creatures and creatures that can’t see).',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:command',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText: 'The target falls prone and then ends its turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:compulsion',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        "A target automatically succeeds on this saving throw if it can't be charmed.",
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:contagion',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'The creature has disadvantage on Wisdom checks and Wisdom saving throws and is blinded.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:contagion',
      path: '/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'In addition, whenever the creature takes damage, it is stunned until the end of its next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:dispel-evil-and-good',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'removes',
      sourceText:
        'The creature you touch is no longer charmed, frightened, or possessed by such creatures.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:dispel-evil-and-good',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'removes',
      sourceText:
        'The creature you touch is no longer charmed, frightened, or possessed by such creatures.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:divine-word',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature suffers an effect based on its current hit points: • 50 hit points or fewer: deafened for 1 minute • 40 hit points or fewer: deafened and blinded for 10 minutes • 30 hit points or fewer: blinded, deafened, and stunned for 1 hour • 20 hit points or fewer: killed instantly Regardless of its current hit points, a celestial, an elemental, a fey, or a fiend that fails its save is forced back to its plane of origin (if it isn’t there already) and can’t return to your current plane for 24 hours by any means short of a wish spell.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:divine-word',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature suffers an effect based on its current hit points: • 50 hit points or fewer: deafened for 1 minute • 40 hit points or fewer: deafened and blinded for 10 minutes • 30 hit points or fewer: blinded, deafened, and stunned for 1 hour • 20 hit points or fewer: killed instantly Regardless of its current hit points, a celestial, an elemental, a fey, or a fiend that fails its save is forced back to its plane of origin (if it isn’t there already) and can’t return to your current plane for 24 hours by any means short of a wish spell.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:divine-word',
      path: '/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature suffers an effect based on its current hit points: • 50 hit points or fewer: deafened for 1 minute • 40 hit points or fewer: deafened and blinded for 10 minutes • 30 hit points or fewer: blinded, deafened, and stunned for 1 hour • 20 hit points or fewer: killed instantly Regardless of its current hit points, a celestial, an elemental, a fey, or a fiend that fails its save is forced back to its plane of origin (if it isn’t there already) and can’t return to your current plane for 24 hours by any means short of a wish spell.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:dominate-beast',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'It must succeed on a Wisdom saving throw or be charmed by you for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:dominate-monster',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'It must succeed on a Wisdom saving throw or be charmed by you for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:dominate-person',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'It must succeed on a Wisdom saving throw or be charmed by you for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:earthquake',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText: 'On a failed save, the creature is knocked prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:enhance-ability',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'gates',
      sourceText:
        'It also doesn’t take damage from falling 20 feet or less if it isn’t incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:entangle',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'A creature in the area when you cast the spell must succeed on a Strength saving throw or be restrained by the entangling plants until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:enthrall',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        'Any creature that can’t be charmed succeeds on this saving throw automatically, and if you or your companions are fighting a creature, it has advantage on the save.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        '"Can\'t be charmed" auto-succeeds on the save: gates (targeting gate) versus immune.',
    },
    {
      recordKey: 'spell:enthrall',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'exclusion',
      sourceText:
        'The spell ends if you are incapacitated or can no longer speak.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The print states when the effect ends; ends-on-condition reads as an exclusion, but a gate or a plain mention is also defensible.',
    },
    {
      recordKey: 'spell:eyebite',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText: 'The target is frightened of you.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:eyebite',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText: 'The target falls unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:faerie-fire',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'suppresses',
      sourceText:
        'Any attack roll against an affected creature or object has advantage if the attacker can see it, and the affected creature or object can’t benefit from being invisible.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Invisibility is neither ended nor barred but negated for attackers: suppresses, prevents or disadvantage-style exclusion are all defensible.',
    },
    {
      recordKey: 'spell:faithful-hound',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'The hound is invisible to all creatures except you and can’t be harmed.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:fear',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each creature in a 30-foot cone must succeed on a Wisdom saving throw or drop whatever it is holding and become frightened for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:flesh-to-stone',
      path: '/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText:
        'If it fails its saves three times, it is turned to stone and subjected to the petrified condition for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:flesh-to-stone',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'On a failed save, it is restrained as its flesh begins to harden.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:forcecage',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'An immobile, invisible, cube-shaped prison composed of magical force springs into existence around an area you choose within range.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:freedom-of-movement',
      path: '/mechanics',
      condition: 'grappled',
      relation: 'removes',
      sourceText:
        'The target can also spend 5 feet of movement to automatically escape from nonmagical restraints, such as manacles or a creature that has it grappled.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Spending movement to escape being grappled: removes (the grapple ends) versus a non-mutating escape option.',
    },
    {
      recordKey: 'spell:freedom-of-movement',
      path: '/mechanics',
      condition: 'paralyzed',
      relation: 'prevents',
      sourceText:
        'For the duration, the target’s movement is unaffected by difficult terrain, and spells and other magical effects can neither reduce the target’s speed nor cause the target to be paralyzed or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:freedom-of-movement',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'prevents',
      sourceText:
        'For the duration, the target’s movement is unaffected by difficult terrain, and spells and other magical effects can neither reduce the target’s speed nor cause the target to be paralyzed or restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:gaseous-form',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'mention',
      sourceText:
        'The target can’t fall and remains hovering in the air even when stunned or otherwise incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The target keeps hovering even when stunned or incapacitated: mention, or prevents (the condition does not make it fall).',
    },
    {
      recordKey: 'spell:gaseous-form',
      path: '/mechanics',
      condition: 'stunned',
      relation: 'mention',
      sourceText:
        'The target can’t fall and remains hovering in the air even when stunned or otherwise incapacitated.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'The target keeps hovering even when stunned or incapacitated: mention, or prevents (the condition does not make it fall).',
    },
    {
      recordKey: 'spell:geas',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'If the creature can understand you, it must succeed on a Wisdom saving throw or become charmed by you for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:glyph-of-warding',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'The glyph is nearly invisible and requires a successful Intelligence (Investigation) check against your spell save DC to be found.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:grease',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'When the grease appears, each creature standing in its area must succeed on a Dexterity saving throw or fall prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:greater-invisibility',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'You or a creature you touch becomes invisible until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:greater-restoration',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'removes',
      sourceText:
        'You can reduce the target’s exhaustion level by one, or end one of the following effects on the target: • One effect that charmed or petrified the target • One curse, including the target’s attunement to a cursed magic item • Any reduction to one of the target’s ability scores • One effect reducing the target’s hit point maximum',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:greater-restoration',
      path: '/mechanics',
      condition: 'exhaustion',
      relation: 'removes',
      sourceText:
        'You can reduce the target’s exhaustion level by one, or end one of the following effects on the target: • One effect that charmed or petrified the target • One curse, including the target’s attunement to a cursed magic item • Any reduction to one of the target’s ability scores • One effect reducing the target’s hit point maximum',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:greater-restoration',
      path: '/mechanics',
      condition: 'petrified',
      relation: 'removes',
      sourceText:
        'You can reduce the target’s exhaustion level by one, or end one of the following effects on the target: • One effect that charmed or petrified the target • One curse, including the target’s attunement to a cursed magic item • Any reduction to one of the target’s ability scores • One effect reducing the target’s hit point maximum',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hallow',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'removes',
      sourceText:
        'Any creature charmed, frightened, or possessed by such a creature is no longer charmed, frightened, or possessed upon entering the area.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Entering the area ends charm, fear and possession from the named creature types: removes versus prevents.',
    },
    {
      recordKey: 'spell:hallow',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText: 'Affected creatures are frightened while in the area.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:heroes-feast',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'immune',
      sourceText:
        'The creature is cured of all diseases and poison, becomes immune to poison and being frightened, and makes all Wisdom saving throws with advantage.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:heroism',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'immune',
      sourceText:
        'Until the spell ends, the creature is immune to being frightened and gains temporary hit points equal to your spellcasting ability modifier at the start of each of its turns.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hideous-laughter',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'The target must succeed on a Wisdom saving throw or fall prone, becoming incapacitated and unable to stand up for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hideous-laughter',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'The target must succeed on a Wisdom saving throw or fall prone, becoming incapacitated and unable to stand up for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hold-monster',
      path: '/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'The target must succeed on a Wisdom saving throw or be paralyzed for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hold-person',
      path: '/mechanics',
      condition: 'paralyzed',
      relation: 'applies',
      sourceText:
        'The target must succeed on a Wisdom saving throw or be paralyzed for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:holy-aura',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'The attacker must succeed on a Constitution saving throw or be blinded until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hypnotic-pattern',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'On a failed save, the creature becomes charmed for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:hypnotic-pattern',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'While charmed by this spell, the creature is incapacitated and has a speed of 0.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:imprisonment',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'The target is restrained until the spell ends, and it can’t move or be moved by any means until then.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:instant-summons',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'The spell leaves an invisible mark on its surface and invisibly inscribes the name of the item on the sapphire you use as the material component.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:invisibility',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'A creature you touch becomes invisible until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:irresistible-dance',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText: 'Creatures that can’t be charmed are immune to this spell.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:lesser-restoration',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'removes',
      sourceText:
        'You touch a creature and can end either one disease or one condition afflicting it. The condition can be blinded, deafened, paralyzed, or poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:lesser-restoration',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'removes',
      sourceText:
        'You touch a creature and can end either one disease or one condition afflicting it. The condition can be blinded, deafened, paralyzed, or poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:lesser-restoration',
      path: '/mechanics',
      condition: 'paralyzed',
      relation: 'removes',
      sourceText:
        'You touch a creature and can end either one disease or one condition afflicting it. The condition can be blinded, deafened, paralyzed, or poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:lesser-restoration',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'removes',
      sourceText:
        'You touch a creature and can end either one disease or one condition afflicting it. The condition can be blinded, deafened, paralyzed, or poisoned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:magic-circle',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'prevents',
      sourceText:
        '• Targets within the cylinder can’t be charmed, frightened, or possessed by the creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:magic-circle',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'prevents',
      sourceText:
        '• Targets within the cylinder can’t be charmed, frightened, or possessed by the creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:magnificent-mansion',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText: 'While closed, the portal is invisible.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:mass-heal',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'removes',
      sourceText:
        'Creatures healed by this spell are also cured of all diseases and any effect making them blinded or deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:mass-heal',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'removes',
      sourceText:
        'Creatures healed by this spell are also cured of all diseases and any effect making them blinded or deafened.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:mass-suggestion',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText: 'Creatures that can’t be charmed are immune to this effect.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:meld-into-stone',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText:
        'If expelled, you fall prone in an unoccupied space closest to where you first entered.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:mind-blank',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'immune',
      sourceText:
        'Until the spell ends, one willing creature you touch is immune to psychic damage, any effect that would sense its emotions or read its thoughts, divination spells, and the charmed condition.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:mislead',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'While you are using its senses, you are blinded and deafened in regard to your own surroundings.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Blinded and deafened "in regard to your own surroundings" while using another body\'s senses: applies the condition, or a figurative mention.',
    },
    {
      recordKey: 'spell:mislead',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'While you are using its senses, you are blinded and deafened in regard to your own surroundings.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Blinded and deafened "in regard to your own surroundings" while using another body\'s senses: applies the condition, or a figurative mention.',
    },
    {
      recordKey: 'spell:mislead',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'You become invisible at the same time that an illusory double of you appears where you are standing.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:modify-memory',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'applies',
      sourceText:
        'On a failed save, the target becomes charmed by you for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:modify-memory',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'The charmed target is incapacitated and unaware of its surroundings, though it can still hear you.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:phantasmal-killer',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'On a failed save, the target becomes frightened for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:polymorph',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'prevents',
      sourceText:
        'As long as the excess damage doesn’t reduce the creature’s normal form to 0 hit points, it isn’t knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Excess damage does not knock the creature unconscious while its normal form stays above 0 hit points: prevents, a damage-carryover exclusion, or a mention.',
    },
    {
      recordKey: 'spell:power-word-stun',
      path: '/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText: 'If the target has 150 hit points or fewer, it is stunned.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:prismatic-spray',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText: 'On a failed save, the target is blinded.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:prismatic-spray',
      path: '/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText:
        'If it fails its save three times, it permanently turns to stone and is subjected to the petrified condition.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:prismatic-spray',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText: 'On a failed save, the target is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:prismatic-wall',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'If another creature that can see the wall moves to within 20 feet of it or starts its turn there, the creature must succeed on a Constitution saving throw or become blinded for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:prismatic-wall',
      path: '/mechanics',
      condition: 'petrified',
      relation: 'applies',
      sourceText:
        'If it fails its save three times, it permanently turns to stone and is subjected to the petrified condition.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:prismatic-wall',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText: 'On a failed save, the creature is restrained.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:project-image',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'While you are using its senses, you are blinded and deafened in regard to your own surroundings.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Blinded and deafened "in regard to your own surroundings" while using another body\'s senses: applies the condition, or a figurative mention.',
    },
    {
      recordKey: 'spell:project-image',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'While you are using its senses, you are blinded and deafened in regard to your own surroundings.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Blinded and deafened "in regard to your own surroundings" while using another body\'s senses: applies the condition, or a figurative mention.',
    },
    {
      recordKey: 'spell:protection-from-evil-and-good',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'prevents',
      sourceText:
        'The target also can’t be charmed, frightened, or possessed by them.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:protection-from-evil-and-good',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'prevents',
      sourceText:
        'The target also can’t be charmed, frightened, or possessed by them.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:protection-from-poison',
      path: '/mechanics',
      condition: 'poisoned',
      relation: 'advantage',
      sourceText:
        'For the duration, the target has advantage on saving throws against being poisoned, and it has resistance to poison damage.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:rope-trick',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'At the upper end of the rope, an invisible entrance opens to an extradimensional space that lasts until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:scrying',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'On a failed save, the spell creates an invisible sensor within 10 feet of the target.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:see-invisibility',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'gates',
      sourceText:
        'For the duration, you see invisible creatures and objects as if they were visible, and you can see into the Ethereal Plane.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Seeing invisible creatures: a gate on what the spell reveals, or a mention only.',
    },
    {
      recordKey: 'spell:sequester',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'applies',
      sourceText:
        'When you cast the spell and touch the target, it becomes invisible and can’t be targeted by divination spells or perceived through scrying sensors created by divination spells.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:shapechange',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'prevents',
      sourceText:
        'As long as the excess damage doesn’t reduce your normal form to 0 hit points, you aren’t knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Excess damage does not knock the creature unconscious while its normal form stays above 0 hit points: prevents, a damage-carryover exclusion, or a mention.',
    },
    {
      recordKey: 'spell:shield',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'An invisible barrier of magical force appears and protects you.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:silence',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'Any creature or object entirely inside the sphere is immune to thunder damage, and creatures are deafened while entirely inside it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:sleep',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText:
        'Undead and creatures immune to being charmed aren’t affected by this spell.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        '"Creatures immune to being charmed aren\'t affected": gates (targeting gate) versus immune.',
    },
    {
      recordKey: 'spell:sleep',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'Starting with the creature that has the lowest current hit points, each creature affected by this spell falls unconscious until the spell ends, the sleeper takes damage, or someone uses an action to shake or slap the sleeper awake.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:sleet-storm',
      path: '/mechanics',
      condition: 'prone',
      relation: 'applies',
      sourceText: 'On a failed save, it falls prone.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:speak-with-plants',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'removes',
      sourceText:
        'This spell can cause the plants created by the entangle spell to release a restrained creature.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:storm-of-vengeance',
      path: '/mechanics',
      condition: 'deafened',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature takes 2d6 thunder damage and becomes deafened for 5 minutes.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:suggestion',
      path: '/mechanics',
      condition: 'charmed',
      relation: 'gates',
      sourceText: 'Creatures that can’t be charmed are immune to this effect.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:sunbeam',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature takes 6d8 radiant damage and is blinded until your next turn.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:sunburst',
      path: '/mechanics',
      condition: 'blinded',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature takes 12d6 radiant damage and is blinded for 1 minute.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:symbol',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'Each target must make a Wisdom saving throw and becomes frightened for 1 minute on a failed save.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:symbol',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'Each target must make a Constitution saving throw and becomes incapacitated with excruciating pain for 1 minute on a failed save.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:symbol',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'The glyph is nearly invisible, requiring an Intelligence (Investigation) check against your spell save DC to find it.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:symbol',
      path: '/mechanics',
      condition: 'stunned',
      relation: 'applies',
      sourceText:
        'Each target must make a Wisdom saving throw and becomes stunned for 1 minute on a failed save.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:symbol',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'applies',
      sourceText:
        'Each target must make a Wisdom saving throw and falls unconscious for 10 minutes on a failed save.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:telekinesis',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'Until the end of your next turn, the creature is restrained in your telekinetic grip.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:true-polymorph',
      path: '/mechanics',
      condition: 'unconscious',
      relation: 'prevents',
      sourceText:
        'As long as the excess damage doesn’t reduce the creature’s normal form to 0 hit points, it isn’t knocked unconscious.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'high',
      ambiguityBasis:
        'Excess damage does not knock the creature unconscious while its normal form stays above 0 hit points: prevents, a damage-carryover exclusion, or a mention.',
    },
    {
      recordKey: 'spell:unseen-servant',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'This spell creates an invisible, mindless, shapeless force that performs simple tasks at your command until the spell ends.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:wall-of-force',
      path: '/mechanics',
      condition: 'invisible',
      relation: 'mention',
      sourceText:
        'An invisible wall of force springs into existence at a point you choose within range.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:web',
      path: '/mechanics',
      condition: 'restrained',
      relation: 'applies',
      sourceText:
        'On a failed save, the creature is restrained as long as it remains in the webs or until it breaks free.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:weird',
      path: '/mechanics',
      condition: 'frightened',
      relation: 'applies',
      sourceText:
        'On a failed save, a creature becomes frightened for the duration.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
    {
      recordKey: 'spell:wind-walk',
      path: '/mechanics',
      condition: 'incapacitated',
      relation: 'applies',
      sourceText:
        'Reverting takes 1 minute, during which time a creature is incapacitated and can’t move.',
      decidedBy: 'gpt-6.2-sol',
      ambiguity: 'low',
    },
  ];

export { deepFreeze };

// The canonical authority is deep-frozen at module load: the array, every row
// and every nested value reject mutation at runtime (strict-mode ESM throws),
// so no importer or audit consumer can alter what a genuine build resolves
// against (eshyra-rv4f.7, S7). The closed model-id set and every exported
// function are frozen the same way (eshyra-rv4f.11, S7).
deepFreeze(CONDITION_RELATION_CENSUS);
deepFreeze(CENSUS_MODEL_IDS);

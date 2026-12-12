/**
 * Deterministic emitter for the D&D 5e SRD 5.1 importer.
 *
 * Takes parsed spell extractions + the class-list index, builds canonical
 * `RulesRecord`s and a `RulesPackMeta`, runs `validateRulesPack` to catch any
 * schema drift before writing, and writes `manifest.json` + `records.json`
 * with stable formatting (sorted-by-key records, fixed field order, 2-space
 * indent, trailing newline).
 *
 * Determinism note: object key order in the emitted JSON is the literal
 * order of the object expressions below. `JSON.stringify` preserves
 * insertion order, so two runs over the same parsed input produce
 * byte-identical files.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyConditionRelationCensus,
  ConditionProseWitness,
  witnessConditionProse,
} from '../../../src/rules/conditionRelationCensusCheck.js';
import {
  assertFieldProvenanceCoverage,
  buildFieldProvenanceManifest,
  type FieldProvenanceDeclaration,
  type FieldProvenanceManifest,
} from '../../../src/rules/fieldProvenance.js';
import {
  applyModifierCensus,
  modifierInputCounts,
} from '../../../src/rules/modifierCensusCheck.js';
import {
  PACK_FIELD_PROVENANCE_FILE,
  PACK_RECORD_RELATIONSHIPS_FILE,
} from '../../../src/rules/packLoader.js';
import {
  assertRecordRelationshipDeclarationsAreLive,
  assertRecordRelationshipDeclarationsCoverBoundedShapes,
  buildRecordRelationshipManifest,
  type RecordRelationshipManifest,
} from '../../../src/rules/recordRelationships.js';
import type {
  RecordProvenance,
  RulesPack,
  RulesPackLicense,
  RulesPackMeta,
  RulesPackSource,
  RulesRecord,
} from '../../../src/rules/types.js';
import { validateRulesPack } from '../../../src/rules/validate.js';
import { linkAncestryOptionTables } from './ancestryOptions.js';
import { enrichClassChapterRecords } from './classProgression.js';
import { deriveConditionRecordMechanics } from './conditionMechanics.js';
import {
  enrichAncestryCreationFacts,
  enrichBackgroundCreationFacts,
  enrichBardingRule,
  enrichClassToolChoiceDomains,
  enrichSkillsRule,
} from './creationFacts.js';
import {
  deriveFeatureChoices,
  scopeOptionFeatureMechanics,
} from './deriveFeatureChoices.js';
import { equipmentMechanicsFor } from './equipmentMechanics.js';
import { getEquipmentPackContents } from './equipmentPackContents.js';
import {
  DND5E_FIELD_PROVENANCE_DECLARATIONS,
  deriveEmbeddedTableSpliceDeclarations,
} from './fieldProvenanceDeclarations.js';
import {
  applyFoundation1ProcedureProjections,
  canApplyFoundation1ProcedureProjections,
} from './foundation1ProcedureProjections.js';
import { FOUNDATION1_SOURCE_HASH } from './foundation1SourceObligations.js';
import { linkOwnedTables } from './linkOwnedTables.js';
import {
  attachMagicItemExecutionReadiness,
  LANDED_MAGIC_ITEM_ENGINE_HOOKS,
  validateMagicItemClausesAndClassify,
} from './magicItemCompiler.js';
import {
  buildMagicItemClausesByItemKey,
  compileMagicItemFamilies,
} from './magicItemFamilyRegistry.js';
import {
  compact,
  deriveActionMechanics,
  deriveCreatureEntryMechanics,
  deriveFeatMechanics,
  deriveFeatureMechanics,
  deriveHazardMechanics,
  deriveSpellMechanics,
  type SpellGrantResolver,
} from './mechanicsProjections.js';
import { reconstructFeatureText } from './parseFeatures.js';
import {
  assertBagOfTricksTablesMatch,
  assertElementalGemTypesMatchTable,
  assertHornOfValhallaTypesMatchTable,
} from './parseMagicItems.js';
import { DND5E_RECORD_RELATIONSHIP_DECLARATIONS } from './recordRelationshipDeclarations.js';
import type { SourceInventoryItem } from './sourceInventory.js';
import type { SourceCoverageReport } from './sourceInventoryCoverage.js';
import type { SourceRegionLedger } from './sourceRegionLedger.js';
import { linkSpellEmbeddedTables } from './spellTables.js';
import {
  assertNoEmbeddedTableLinearization,
  type EmbeddedTableSplice,
  spansByOwner,
  stripEmbeddedTableProseReporting,
  stripTableSpansFromProse,
} from './stripEmbeddedTableProse.js';
import { deriveSphereProjection, deriveTrapChecks } from './trapChecks.js';
import type {
  ActionExtraction,
  AncestryExtraction,
  BackgroundExtraction,
  ClassExtraction,
  ClassPrimaryAbilityIndex,
  ConditionExtraction,
  CreatureExtraction,
  DiseaseExtraction,
  EquipmentExtraction,
  FeatExtraction,
  FeatureExtraction,
  HazardExtraction,
  MagicItemExtraction,
  PoisonExtraction,
  ProseCompositionCause,
  RuleExtraction,
  SpellCasterClass,
  SpellClassIndex,
  SpellExtraction,
  StatBlockExtraction,
  SubclassExtraction,
  TableExtraction,
  TrapExtraction,
} from './types.js';
import { compileSpellUpcast } from './upcast.js';

const SYSTEM_ID = 'dnd5e-srd';
const PACK_ID = 'rules:dnd5e-srd-5.1';
const SOURCE_URL =
  'https://dnd.wizards.com/resources/systems-reference-document';
// Source title and release date are kept byte-for-byte aligned with the pinned
// vendored source manifest at packages/core/sources/dnd5e-srd-5.1/manifest.json
// (sourceTitle + the CC-BY-4.0 release date documented there). The
// srdGeneratedPack committed-pack test asserts this alignment.
const SOURCE_TITLE = 'System Reference Document 5.1';
const SOURCE_VERSION = '5.1';
const SOURCE_DATE = '2023-01-27';

const PROVENANCE_POLICY =
  'Each record names the SRD page it was extracted from when the upstream record carries a page; pageless records cite the SRD section as the locator.';

/**
 * The field-provenance declaration table (eshyra-o9bd.19.1.3.1), built once
 * and reused both by the fail-closed coverage gate in `buildPack` and by the
 * `field-provenance.json` artifact `writePackToDirectory` emits alongside
 * `manifest.json` / `records.json`. Building it here (rather than inline at
 * each use site) also means a malformed declaration (bad prefix, unknown
 * class, duplicate `(kind, pointerPrefix)`) throws at module load time, not
 * buried inside a build/write call.
 */
const STATIC_FIELD_PROVENANCE_MANIFEST: FieldProvenanceManifest =
  buildFieldProvenanceManifest(DND5E_FIELD_PROVENANCE_DECLARATIONS);
/**
 * The static declarations plus the scoped `source-derived` declarations one
 * build derived from its internal embedded-table splices (eshyra-o9bd.16.7.5,
 * S2). Returned with that build's pack and handed explicitly to
 * `writePackToDirectory`, so the written manifest is always the one the
 * build's coverage gate checked.
 */
function fieldProvenanceManifestWith(
  derived: readonly FieldProvenanceDeclaration[],
): FieldProvenanceManifest {
  return derived.length === 0
    ? STATIC_FIELD_PROVENANCE_MANIFEST
    : buildFieldProvenanceManifest([
        ...DND5E_FIELD_PROVENANCE_DECLARATIONS,
        ...derived,
      ]);
}
const RECORD_RELATIONSHIP_MANIFEST: RecordRelationshipManifest =
  buildRecordRelationshipManifest(DND5E_RECORD_RELATIONSHIP_DECLARATIONS);

export const SRD_5_1_LICENSE: RulesPackLicense = {
  licenseClass: 'open',
  licenseName: 'Creative Commons Attribution 4.0 International',
  attributionText:
    'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  requiresAttribution: true,
  commercialUseAllowed: true,
  hostedUseAllowed: true,
  redistributionAllowed: true,
  publicSharingAllowed: true,
  derivativeAllowed: true,
  containsUserSuppliedText: false,
  containsTrademarkedSettingMaterial: false,
  sourceMaterialDescription: `${SOURCE_TITLE} at ${SOURCE_URL}`,
  provenancePolicy: 'Every record names the SRD page it was extracted from.',
  outputRestrictions:
    'Preserve the SRD 5.1 attribution text on redistributed records and derivatives.',
};

function buildSource(sourceHash: string): RulesPackSource {
  return {
    sourceTitle: SOURCE_TITLE,
    sourceVersion: SOURCE_VERSION,
    sourceUrl: SOURCE_URL,
    sourceHash,
    sourceDate: SOURCE_DATE,
    recordProvenancePolicy: PROVENANCE_POLICY,
  };
}

function buildMeta(
  sourceHash: string,
  includedKinds: readonly string[],
): RulesPackMeta {
  // The description is intentionally explicit about which kinds the current
  // importer covers; this prevents callers from assuming a half-built pack is
  // reference-complete. See ADR 0005 and the eshyra-0m9.5 issue.
  return {
    packId: PACK_ID,
    title: 'D&D 5e SRD 5.1',
    description: `D&D 5th Edition System Reference Document 5.1, extracted by the deterministic importer at packages/core/scripts/importers/dnd5e-srd-5.1. Included record kinds: ${includedKinds.join(', ')}.`,
    role: 'base',
    systemId: SYSTEM_ID,
    version: SOURCE_VERSION,
    license: SRD_5_1_LICENSE,
    source: buildSource(sourceHash),
  };
}

function spellKey(name: string): string {
  return `spell:${slug(name)}`;
}

/**
 * Build a fail-closed spell-grant resolver (eshyra-vk23.1) from the emitted
 * spell set. Captured prose fragments are matched by slug against real SRD
 * spell names; anything that is not a known spell resolves to `undefined` so
 * the `spellGrants` mechanics projection omits it instead of surfacing regex
 * residue as authoritative gameplay data. Returns a no-resolve function when no
 * spells are supplied (focused fixtures), which keeps spell grants absent.
 */
function buildSpellGrantResolver(
  spells: readonly SpellExtraction[],
): SpellGrantResolver {
  const bySlug = new Map<string, string>();
  for (const spell of spells) {
    bySlug.set(slug(spell.name), spellKey(spell.name));
  }
  return (candidate) => bySlug.get(slug(candidate));
}

function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Format a page-number list in the pack's one multi-page locator grammar:
 * `p. N` for a single page, `pp. N, M, ...` (ascending, deduped) otherwise.
 * Shared by every field-level `fieldLocators` value (eshyra-o9bd.19.2.2.3.1
 * F4) as well as record-level provenance, so both stay byte-identical in
 * shape. `pages` must already be ascending and deduplicated.
 */
function formatPagesLocator(pages: readonly number[]): string {
  return pages.length === 1 ? `p. ${pages[0]}` : `pp. ${pages.join(', ')}`;
}

function provenanceFor(
  page: number,
  fieldLocators?: Readonly<Record<string, string>>,
): RecordProvenance {
  return {
    sourceRef: SOURCE_URL,
    locator: `p. ${page}`,
    ...(fieldLocators !== undefined ? { fieldLocators } : {}),
  };
}

function sourceLabelFor(page: number): string {
  return `SRD 5.1 p. ${page}`;
}

function equipmentSourcePages(item: EquipmentExtraction): readonly number[] {
  return [
    ...new Set([...(item.descriptionSourcePages ?? []), item.sourcePage]),
  ].sort((a, b) => a - b);
}

function equipmentSourceLabel(item: EquipmentExtraction): string {
  return `SRD 5.1 ${formatPagesLocator(equipmentSourcePages(item))}`;
}

/**
 * Field-level provenance for `equipment.data.capacity` (eshyra-o9bd.19.2.2.3.1
 * F4): the Container Capacity table row is a DIFFERENT printed source than
 * the item's own table row (`sourcePage`, folded into the record-level
 * locator above), so it gets its own `fieldLocators['/capacity']` entry.
 */
function equipmentFieldLocators(
  item: EquipmentExtraction,
): Readonly<Record<string, string>> | undefined {
  if (item.capacity === undefined || item.capacitySourcePage === undefined) {
    return undefined;
  }
  return { '/capacity': `p. ${item.capacitySourcePage}` };
}

function equipmentProvenance(item: EquipmentExtraction): RecordProvenance {
  const pages = equipmentSourcePages(item);
  const fieldLocators = equipmentFieldLocators(item);
  return {
    sourceRef: SOURCE_URL,
    locator: formatPagesLocator(pages),
    ...(fieldLocators !== undefined ? { fieldLocators } : {}),
  };
}

export interface SpellExtractionsToRecordsOptions {
  readonly allowSyntheticSourceBindings?: true;
  /**
   * Spell name -> pages its own spell-list lines print on
   * (`spellClassListPagesBySpellName`). Source of
   * `provenance.fieldLocators['/classes']` (eshyra-o9bd.19.2.2.3).
   */
  readonly classListPages?: ReadonlyMap<string, readonly number[]>;
  /** Receives the exact prose each spell's mechanics were derived from. */
  readonly proseWitness?: ConditionProseWitness;
}

export function spellExtractionsToRecords(
  spells: readonly SpellExtraction[],
  classes: ReadonlyMap<string, readonly SpellCasterClass[]>,
  options: SpellExtractionsToRecordsOptions = {},
): RulesRecord[] {
  const out: RulesRecord[] = spells.map((spell) => {
    const classList = classes.get(spell.name) ?? [];
    const data = buildSpellData(spell, classList, options);
    // The spell mechanics read description + higherLevels (deriveSpellMechanics).
    options.proseWitness?.record(
      spellKey(spell.name),
      '/mechanics',
      `${spell.description} ${spell.higherLevels ?? ''}`,
    );
    const classListPages = options.classListPages?.get(spell.name);
    const fieldLocators =
      classList.length > 0 &&
      classListPages !== undefined &&
      classListPages.length > 0
        ? { '/classes': formatPagesLocator(classListPages) }
        : undefined;
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'spell',
      key: spellKey(spell.name),
      name: spell.name,
      data,
      source: sourceLabelFor(spell.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(spell.sourcePage, fieldLocators),
    };
    return record;
  });
  // Stable record order by key (loadRulesPackFromDirectory also sorts on read,
  // but emitting sorted means the on-disk file is human-readable in order).
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

function buildSpellData(
  spell: SpellExtraction,
  classes: readonly SpellCasterClass[],
  options: { readonly allowSyntheticSourceBindings?: true },
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    level: spell.level,
    school: spell.school,
    castingTime: spell.castingTime,
    range: spell.range,
    duration: spell.duration,
    components: [...spell.components],
    classes: [...classes],
    description: spell.description,
    mechanics: deriveSpellMechanics(spell),
  };
  // Legacy/unit fixtures supplied a retained higherLevels string before the
  // explicit source marker existed. Preserve those fixtures as the only
  // conservative inference possible here; real PDF extraction always stamps
  // the marker in parseSpells.ts.
  const scalingSourceKind =
    spell.scalingSourceKind ??
    (spell.higherLevels === undefined
      ? undefined
      : spell.level === 0
        ? 'character-level'
        : 'higher-slot');
  const upcast = compileSpellUpcast(
    { ...spell, scalingSourceKind },
    options.allowSyntheticSourceBindings === true
      ? { allowSyntheticSourceBinding: true }
      : {},
  );
  if (upcast !== undefined) base.upcast = upcast;
  if (spell.componentMaterials !== undefined) {
    base.componentMaterials = spell.componentMaterials;
  }
  if (spell.ritual) {
    base.ritual = true;
  }
  if (spell.higherLevels !== undefined) {
    base.higherLevels = spell.higherLevels;
  }
  if (scalingSourceKind !== undefined) {
    base.scalingSourceKind = scalingSourceKind;
  }
  const scalingSourceText = spell.scalingSourceText ?? spell.higherLevels;
  if (scalingSourceText !== undefined && scalingSourceKind !== undefined) {
    base.scalingSourceText = scalingSourceText;
  }
  return base;
}

/**
 * Typed legendary-economy fields read from the printed intro paragraph
 * (opus:F-26). Each is emitted only when its own sentence is printed; a
 * paragraph without the budget sentence yields no budget (fail closed).
 */
const LEGENDARY_COUNT_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
};

function deriveLegendaryBudget(description: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const count =
    /\bcan take (\d+|one|two|three|four|five) legendary actions\b/i.exec(
      description,
    );
  if (count !== null) {
    const word = count[1].toLowerCase();
    out.budget = LEGENDARY_COUNT_WORDS[word] ?? Number(word);
  }
  if (/\bonly at the end of another creature[’']s turn\b/.test(description)) {
    out.timing = 'end-of-another-creatures-turn';
  }
  if (
    /\bregains spent legendary actions at the start of its turn\b/.test(
      description,
    )
  ) {
    out.regain = 'start-of-own-turn';
  }
  if (
    /\bOnly one legendary action option can be used at a time\b/.test(
      description,
    )
  ) {
    out.oneAtATime = true;
  }
  return out;
}

function creatureKey(name: string): string {
  return `creature:${slug(name)}`;
}

function classKey(name: string): string {
  return `class:${slug(name)}`;
}

function subclassKey(name: string): string {
  return `subclass:${slug(name)}`;
}

function conditionKey(name: string): string {
  return `condition:${slug(name)}`;
}

function featKey(name: string): string {
  return `feat:${slug(name)}`;
}

function hazardKey(name: string): string {
  return `hazard:${slug(name)}`;
}

function ruleKey(name: string): string {
  return `rule:${slug(name)}`;
}

function actionKey(name: string): string {
  return `action:${slug(name)}`;
}

/**
 * Prose fields whose PRODUCER reported composition: printed rows removed from
 * the interior of a rule/condition body, or printed bullets joined with their
 * glyphs removed (eshyra-o9bd.19.6.7.10, A3-F2). The compiler derives scoped
 * `source-derived` declarations from these reports; nothing is hand-listed.
 * Record keys come from the same key functions the record converters use.
 */
function producerComposedProseSplices(input: {
  readonly rules?: readonly RuleExtraction[];
  readonly conditions: readonly ConditionExtraction[];
  readonly feats?: readonly FeatExtraction[];
  readonly actions?: readonly ActionExtraction[];
}): EmbeddedTableSplice[] {
  const out: EmbeddedTableSplice[] = [];
  const add = (
    kind: RulesRecord['kind'],
    recordKey: string,
    pointer: string,
    composedBy: readonly ProseCompositionCause[] | undefined,
  ): void => {
    for (const cause of composedBy ?? [])
      out.push({ kind, recordKey, pointer, cause });
  };
  for (const rule of input.rules ?? [])
    add(
      'rule',
      rule.keySlug === undefined ? ruleKey(rule.name) : `rule:${rule.keySlug}`,
      '/text',
      rule.composedBy,
    );
  for (const condition of input.conditions)
    add(
      'condition',
      conditionKey(condition.name),
      '/description',
      condition.composedBy,
    );
  for (const feat of input.feats ?? [])
    add('feat', featKey(feat.name), '/description', feat.composedBy);
  for (const action of input.actions ?? [])
    add('action', actionKey(action.name), '/description', action.composedBy);
  return out;
}

function tableKey(name: string): string {
  return `table:${slug(name)}`;
}

function equipmentKey(name: string): string {
  return `equipment:${slug(name)}`;
}

function magicItemKey(name: string): string {
  return `magic-item:${slug(name)}`;
}

export function statBlockKey(name: string): string {
  return `stat-block:${slug(name)}`;
}

function ancestryKey(name: string): string {
  return `ancestry:${slug(name)}`;
}

/**
 * Build the `data` payload for one creature record. Field insertion order is
 * fixed (so emitted JSON is byte-stable) and matches the `dnd5e-srd` creature
 * kindSchema's required keys; see `validateDnd5eCreature` in `kindSchemas.ts`.
 *
 * NPC stat blocks from Appendix MM-B carry a leading `category: 'npc'`
 * discriminator (loreweaver-bn0). Monster records (Monsters chapter / Appendix
 * MM-A) intentionally carry NO category field — its absence means "monster" —
 * so category provenance does not add an empty/default field to monster
 * records and the 296-creature monster baseline stays independent.
 */
function buildCreatureData(
  creature: CreatureExtraction,
  resolveSpellRef?: SpellGrantResolver,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (creature.category === 'npc') {
    data.category = 'npc';
  }
  if (creature.familyPath !== undefined) {
    data.familyPath = [...creature.familyPath];
  }
  data.size = creature.size;
  data.type = creature.type;
  data.alignment = creature.alignment;
  // Structured statline objects (eshyra-o9bd.18.6): armorClass preserves the
  // printed armor source, base condition, and conditional/alternate values
  // plus the verbatim value text; hitPoints preserves the printed average AND
  // dice formula (matching the inline `stat-block` kind's shape); speed keeps
  // only unconditional modes, with hover / form-conditional variants and the
  // verbatim Speed text alongside. Field insertion order is fixed for
  // byte-stable JSON.
  data.armorClass = {
    value: creature.armorClass.value,
    ...(creature.armorClass.source !== undefined
      ? { source: creature.armorClass.source }
      : {}),
    ...(creature.armorClass.condition !== undefined
      ? { condition: creature.armorClass.condition }
      : {}),
    ...(creature.armorClass.variants !== undefined
      ? {
          variants: creature.armorClass.variants.map((v) => ({
            value: v.value,
            ...(v.source !== undefined ? { source: v.source } : {}),
            condition: v.condition,
          })),
        }
      : {}),
    sourceText: creature.armorClass.sourceText,
  };
  data.hitPoints = {
    value: creature.hitPoints.value,
    formula: creature.hitPoints.formula,
  };
  data.speed = { ...creature.speed };
  if (creature.hover === true) data.hover = true;
  if (creature.speedVariants !== undefined) {
    data.speedVariants = creature.speedVariants.map((v) => ({
      condition: v.condition,
      speed: { ...v.speed },
    }));
  }
  data.speedSourceText = creature.speedSourceText;
  data.challengeRating = creature.challengeRating;
  data.experiencePoints = creature.experiencePoints;
  data.abilityScores = {
    strength: creature.abilityScores.strength,
    dexterity: creature.abilityScores.dexterity,
    constitution: creature.abilityScores.constitution,
    intelligence: creature.abilityScores.intelligence,
    wisdom: creature.abilityScores.wisdom,
    charisma: creature.abilityScores.charisma,
  };
  // Optional keyed defensive / sense fields, appended after abilityScores in
  // stat-block print order (eshyra-ez6v / eshyra-4a7.5). Each is set only when
  // the SRD prints that label for the creature, so records that lack a field
  // (a beast with no saving throws) stay free of empty keys and the pre-existing
  // header-only records gain only the labels their source actually carries.
  if (creature.savingThrows !== undefined)
    data.savingThrows = creature.savingThrows;
  if (creature.skills !== undefined) data.skills = creature.skills;
  if (creature.damageVulnerabilities !== undefined)
    data.damageVulnerabilities = creature.damageVulnerabilities;
  if (creature.damageResistances !== undefined)
    data.damageResistances = creature.damageResistances;
  if (creature.damageImmunities !== undefined)
    data.damageImmunities = creature.damageImmunities;
  if (creature.conditionImmunities !== undefined)
    data.conditionImmunities = creature.conditionImmunities;
  if (creature.senses !== undefined) data.senses = creature.senses;
  if (creature.languages !== undefined) data.languages = creature.languages;
  // Narrative body sections (eshyra-yevt / eshyra-4a7.5), appended after the
  // keyed fields in stat-block print order. Each entry is a fresh {name, text}
  // object so the emitted JSON is byte-stable; sections absent from the source
  // produce no key.
  if (creature.traits !== undefined) {
    data.traits = creature.traits.map((e) => {
      const mechanics = deriveCreatureEntryMechanics(
        e.name,
        e.text,
        resolveSpellRef,
      );
      return {
        name: e.name,
        text: e.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
  }
  if (creature.actions !== undefined) {
    data.actions = creature.actions.map((e) => {
      const mechanics = deriveCreatureEntryMechanics(
        e.name,
        e.text,
        resolveSpellRef,
      );
      return {
        name: e.name,
        text: e.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
  }
  if (creature.reactions !== undefined) {
    data.reactions = creature.reactions.map((e) => {
      const mechanics = deriveCreatureEntryMechanics(
        e.name,
        e.text,
        resolveSpellRef,
      );
      return {
        name: e.name,
        text: e.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
  }
  if (creature.legendaryActions !== undefined) {
    const legendary: Record<string, unknown> = {};
    if (creature.legendaryActions.description !== undefined) {
      legendary.description = creature.legendaryActions.description;
      Object.assign(
        legendary,
        deriveLegendaryBudget(creature.legendaryActions.description),
      );
    }
    legendary.entries = creature.legendaryActions.entries.map((e) => {
      const mechanics = deriveCreatureEntryMechanics(
        e.name,
        e.text,
        resolveSpellRef,
      );
      return {
        name: e.name,
        text: e.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
    data.legendaryActions = legendary;
  }
  // Source-derived flavor/description prose printed after the stat block
  // (eshyra-76b7). Appendix MM-A creatures and Appendix MM-B NPCs carry it; it
  // is kept out of the mechanical action/reaction text and emitted as its own
  // optional field. Absent for creatures the SRD does not describe after the
  // stat block, so they gain no key.
  if (creature.description !== undefined) {
    data.description = creature.description;
  }
  // Boxed "Variant: …" sidebars that modify this creature (eshyra-70xr).
  if (creature.variants !== undefined) {
    // A variant that prints an attack lead-in gets the same mechanics
    // projection an action entry gets (eshyra-3qrt); other variants keep the
    // bare {name, text} shape so no mechanics are invented for them.
    data.variants = creature.variants.map((v) => {
      const mechanics = deriveCreatureEntryMechanics(
        v.name,
        v.text,
        resolveSpellRef,
      );
      return {
        name: v.name,
        text: v.text,
        ...(mechanics.attacks !== undefined ? { mechanics } : {}),
      };
    });
  }
  return data;
}

export function creatureExtractionsToRecords(
  creatures: readonly CreatureExtraction[],
  resolveSpellRef?: SpellGrantResolver,
): RulesRecord[] {
  const out: RulesRecord[] = creatures.map((creature) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'creature',
      key: creatureKey(creature.name),
      name: creature.name,
      data: buildCreatureData(creature, resolveSpellRef),
      source: sourceLabelFor(creature.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(creature.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Build the `data` payload for one inline stat-block record. Field insertion
 * order is fixed for byte-stable JSON and matches `validateDnd5eStatBlock`. Hit
 * points ride the permissive `{ value?, formula?, special? }` shape and the
 * challenge rating is omitted entirely when the source block has none, so the
 * strict creature schema (integer HP, required CR) is never relaxed (eshyra-4a7.4).
 */
function buildStatBlockData(
  statBlock: StatBlockExtraction,
  resolveSpellRef?: SpellGrantResolver,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  data.size = statBlock.size;
  data.type = statBlock.type;
  data.alignment = statBlock.alignment;
  data.armorClass = statBlock.armorClass;
  const hp: Record<string, unknown> = {};
  if (statBlock.hitPoints.value !== undefined)
    hp.value = statBlock.hitPoints.value;
  if (statBlock.hitPoints.formula !== undefined)
    hp.formula = statBlock.hitPoints.formula;
  if (statBlock.hitPoints.special !== undefined)
    hp.special = statBlock.hitPoints.special;
  data.hitPoints = hp;
  data.speed = { ...statBlock.speed };
  data.abilityScores = {
    strength: statBlock.abilityScores.strength,
    dexterity: statBlock.abilityScores.dexterity,
    constitution: statBlock.abilityScores.constitution,
    intelligence: statBlock.abilityScores.intelligence,
    wisdom: statBlock.abilityScores.wisdom,
    charisma: statBlock.abilityScores.charisma,
  };
  // Keyed trailing fields in stat-block print order; each emitted only when the
  // source block carries it (eshyra-4a7.4).
  if (statBlock.savingThrows !== undefined)
    data.savingThrows = statBlock.savingThrows;
  if (statBlock.skills !== undefined) data.skills = statBlock.skills;
  if (statBlock.damageVulnerabilities !== undefined)
    data.damageVulnerabilities = statBlock.damageVulnerabilities;
  if (statBlock.damageResistances !== undefined)
    data.damageResistances = statBlock.damageResistances;
  if (statBlock.damageImmunities !== undefined)
    data.damageImmunities = statBlock.damageImmunities;
  if (statBlock.conditionImmunities !== undefined)
    data.conditionImmunities = statBlock.conditionImmunities;
  if (statBlock.senses !== undefined) data.senses = statBlock.senses;
  if (statBlock.languages !== undefined) data.languages = statBlock.languages;
  if (statBlock.challengeRating !== undefined)
    data.challengeRating = statBlock.challengeRating;
  if (statBlock.experiencePoints !== undefined)
    data.experiencePoints = statBlock.experiencePoints;
  if (statBlock.traits !== undefined) {
    data.traits = statBlock.traits.map((entry) => {
      const mechanics = deriveCreatureEntryMechanics(
        entry.name,
        entry.text,
        resolveSpellRef,
      );
      return {
        name: entry.name,
        text: entry.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
  }
  if (statBlock.actions !== undefined) {
    data.actions = statBlock.actions.map((entry) => {
      const mechanics = deriveCreatureEntryMechanics(
        entry.name,
        entry.text,
        resolveSpellRef,
      );
      return {
        name: entry.name,
        text: entry.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
  }
  data.inlineSource = {
    containingItem: statBlock.containingItem,
    page: statBlock.sourcePage,
  };
  return data;
}

export function statBlockExtractionsToRecords(
  statBlocks: readonly StatBlockExtraction[],
  resolveSpellRef?: SpellGrantResolver,
): RulesRecord[] {
  const out: RulesRecord[] = statBlocks.map((statBlock) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'stat-block',
      key: statBlockKey(statBlock.name),
      name: statBlock.name,
      data: buildStatBlockData(statBlock, resolveSpellRef),
      source: sourceLabelFor(statBlock.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(statBlock.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Build the `data` payload for one base-class record. Field insertion order is
 * fixed (so emitted JSON is byte-stable) and matches the `dnd5e-srd` class
 * kindSchema's required keys; see `validateDnd5eClass` in `kindSchemas.ts`.
 */
function buildClassData(
  cls: ClassExtraction,
  primaryAbilities: readonly string[],
): Record<string, unknown> {
  return {
    hitDie: cls.hitDie,
    primaryAbilities: [...primaryAbilities],
    savingThrowProficiencies: [...cls.savingThrowProficiencies],
    armorProficiencies: [...cls.armorProficiencies],
    weaponProficiencies: [...cls.weaponProficiencies],
    // Options modeling (eshyra-4a7.6); each omitted when the source line was
    // absent. Structured `progression`/`progressionTableRef`/`features` are
    // added later by enrichClassChapterRecords (they need the table + feature
    // records).
    ...(cls.toolProficiencies !== undefined
      ? { toolProficiencies: [...cls.toolProficiencies] }
      : {}),
    ...(cls.toolProficiencyChoices !== undefined
      ? {
          toolProficiencyChoices: cls.toolProficiencyChoices.map((c) => ({
            ...c,
          })),
        }
      : {}),
    ...(cls.skillChoices !== undefined
      ? { skillChoices: cls.skillChoices.map((c) => ({ ...c })) }
      : {}),
    ...(cls.startingEquipment !== undefined
      ? { startingEquipment: { ...cls.startingEquipment } }
      : {}),
    ...(cls.proficiencyNotes !== undefined
      ? { proficiencyNotes: cls.proficiencyNotes.map((n) => ({ ...n })) }
      : {}),
  };
}

export function classExtractionsToRecords(
  classes: readonly ClassExtraction[],
  primaryAbilityIndex?: ClassPrimaryAbilityIndex,
): RulesRecord[] {
  const out: RulesRecord[] = classes.map((cls) => {
    // The SRD Class Features block carries no primary-ability line, so the
    // extraction's `primaryAbilities` is normally empty and the canonical
    // source is the Multiclassing prerequisites map (loreweaver-0m9.5.19). A
    // value the block DID carry (a variant/homebrew layout) is more specific
    // and wins; otherwise the prerequisites map fills it; otherwise it stays
    // empty (ADR 0007 — never authored from model knowledge).
    const indexEntry = primaryAbilityIndex?.get(cls.name);
    const primaryAbilities =
      cls.primaryAbilities.length > 0
        ? cls.primaryAbilities
        : (indexEntry?.abilities ?? []);
    // Field-level provenance (eshyra-o9bd.19.2.2.3.1 F4): only when the value
    // actually came from the prerequisites index, never when the class's own
    // Class Features block already carried it.
    const fieldLocators =
      cls.primaryAbilities.length === 0 && indexEntry !== undefined
        ? { '/primaryAbilities': `p. ${indexEntry.page}` }
        : undefined;
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'class',
      key: classKey(cls.name),
      name: cls.name,
      data: buildClassData(cls, primaryAbilities),
      source: sourceLabelFor(cls.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(cls.sourcePage, fieldLocators),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Build the `data` payload for one subclass record. `parentClass` is keyed to
 * the parent `class:<slug>` record (ADR 0009 data-side linkage, never
 * `overrides`). Field insertion order is fixed for byte-stable output. The
 * optional granted-`features` reference array is populated by the feature
 * parser (loreweaver-0m9.5.18), not here.
 */
function buildSubclassData(sub: SubclassExtraction): Record<string, unknown> {
  return {
    parentClass: classKey(sub.parentClass),
    description: sub.description,
    ...(sub.sections && sub.sections.length > 0
      ? { sections: sub.sections.map((s) => ({ name: s.name, text: s.text })) }
      : {}),
  };
}

export function subclassExtractionsToRecords(
  subclasses: readonly SubclassExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = subclasses.map((sub) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'subclass',
      key: subclassKey(sub.name),
      name: sub.name,
      data: buildSubclassData(sub),
      source: sourceLabelFor(sub.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(sub.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Build the `data` payload for one feature record. `source` is keyed to the
 * granting class (`class:<slug>`) or subclass (`subclass:<slug>`) record (ADR
 * 0009 data-side linkage, never `overrides`). Field insertion order is fixed
 * for byte-stable output and matches the `dnd5e-srd` feature kindSchema
 * (`validateDnd5eFeature`: source, level, description, optional sections,
 * optional optionCatalog, optional mechanics, optional choices). `sections` —
 * present only on a class-grantor Spellcasting/Pact Magic feature whose body
 * prints its own subheadings (eshyra-o9bd.19.2.2.4) — sits right after
 * `description` since together they hold the full source-prose body.
 * `optionCatalog` — present only when the feature's heading repeats at a
 * separately printed end-of-chapter option-list section
 * (eshyra-o9bd.19.2.1.3.1) — follows for the same reason. `mechanics` is
 * derived from the FULL reconstructed body (`description` + `sections`), not
 * from `description` alone, so splitting a subsection out of `description`
 * never drops or changes a mechanics fact that lived in its text (design
 * decision D4).
 */
function buildFeatureData(
  feature: FeatureExtraction,
  resolveSpellGrant?: SpellGrantResolver,
  proseWitness?: ConditionProseWitness,
): Record<string, unknown> {
  const source =
    feature.grantorKind === 'class'
      ? classKey(feature.grantorName)
      : subclassKey(feature.grantorName);
  const body = reconstructFeatureText(feature.description, feature.sections);
  proseWitness?.record(
    `feature:${slug(feature.grantorName)}:${slug(feature.name)}`,
    '/mechanics',
    body,
  );
  const mechanics = deriveFeatureMechanics(body, resolveSpellGrant, {
    level: feature.level,
    resolveFeatureKey: (name) =>
      `feature:${slug(feature.grantorName)}:${slug(name)}`,
  });
  return {
    source,
    level: feature.level,
    description: feature.description,
    ...(feature.sections !== undefined
      ? { sections: feature.sections.map((s) => ({ ...s })) }
      : {}),
    ...(feature.optionCatalog !== undefined
      ? { optionCatalog: feature.optionCatalog }
      : {}),
    ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
    // Structured player choices (eshyra-o9bd.9). Absent until a derivation pass
    // populates `feature.choices`; only emitted when present so the committed
    // pack stays byte-stable for features without modeled choices.
    ...(feature.choices !== undefined
      ? { choices: feature.choices.map((c) => ({ ...c })) }
      : {}),
  };
}

function optionSourceLabelsByFeatureKey(
  features: readonly FeatureExtraction[],
): ReadonlyMap<string, ReadonlyMap<string, string>> {
  const out = new Map<string, ReadonlyMap<string, string>>();
  for (const feature of features) {
    if (feature.optionSourcePages === undefined) continue;
    out.set(
      `feature:${slug(feature.grantorName)}:${slug(feature.name)}`,
      new Map(
        Object.entries(feature.optionSourcePages).map(([heading, page]) => [
          heading,
          sourceLabelFor(page),
        ]),
      ),
    );
  }
  return out;
}

export function featureExtractionsToRecords(
  features: readonly FeatureExtraction[],
  resolveSpellGrant?: SpellGrantResolver,
  proseWitness?: ConditionProseWitness,
): RulesRecord[] {
  const out: RulesRecord[] = features.map((feature) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'feature',
      key: `feature:${slug(feature.grantorName)}:${slug(feature.name)}`,
      name: feature.name,
      data: buildFeatureData(feature, resolveSpellGrant, proseWitness),
      source: sourceLabelFor(feature.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(feature.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export function conditionExtractionsToRecords(
  conditions: readonly ConditionExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = conditions.map((condition) => {
    const data: Record<string, unknown> = {
      description: condition.description,
    };
    if (condition.effects.length > 0) {
      data.effects = [...condition.effects];
    }
    if (condition.levels !== undefined && condition.levels.length > 0) {
      data.levels = condition.levels.map((l) => ({
        level: l.level,
        effect: l.effect,
      }));
    }
    const mechanics = deriveConditionRecordMechanics(condition);
    if (mechanics !== undefined) {
      data.mechanics = mechanics;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'condition',
      key: conditionKey(condition.name),
      name: condition.name,
      data,
      source: sourceLabelFor(condition.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(condition.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export function featExtractionsToRecords(
  feats: readonly FeatExtraction[],
  resolveSpellGrant?: SpellGrantResolver,
): RulesRecord[] {
  const out: RulesRecord[] = feats.map((feat) => {
    const mechanics = deriveFeatMechanics(feat, resolveSpellGrant);
    const data: Record<string, unknown> = {
      description: feat.description,
    };
    if (feat.prerequisites !== undefined) {
      data.prerequisites = feat.prerequisites;
    }
    if (Object.keys(mechanics).length > 0) {
      data.mechanics = mechanics;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'feat',
      key: featKey(feat.name),
      name: feat.name,
      data,
      source: sourceLabelFor(feat.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(feat.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export function hazardExtractionsToRecords(
  hazards: readonly HazardExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = hazards.map((hazard) => {
    const mechanics = deriveHazardMechanics(hazard);
    const data: Record<string, unknown> = {
      description: hazard.description,
    };
    if (Object.keys(mechanics).length > 0) {
      data.mechanics = mechanics;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'hazard',
      key: hazardKey(hazard.name),
      name: hazard.name,
      data,
      source: sourceLabelFor(hazard.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(hazard.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Printed sub-traps of one trap record, in printed order, keyed by record key
 * (eshyra-o9bd.19.3.1.1). SRD 5.1 "Pits" prints four traps under one heading,
 * each opening with its own "Name. " sentence. Each name must occur exactly
 * once in the description, in printed order, or the split fails closed.
 */
const PRINTED_TRAP_VARIANT_NAMES: Readonly<Record<string, readonly string[]>> =
  {
    'hazard:pits': ['Simple Pit', 'Hidden Pit', 'Locking Pit', 'Spiked Pit'],
  };

function printedTrapVariants(
  key: string,
  description: string,
): { name: string; text: string }[] | undefined {
  const names = PRINTED_TRAP_VARIANT_NAMES[key];
  if (names === undefined) return undefined;
  let cursor = 0;
  const starts = names.map((name) => {
    const marker = `${name}. `;
    const at = description.indexOf(marker);
    if (at < cursor || description.indexOf(marker, at + 1) !== -1) {
      throw new Error(
        `${key}: printed trap "${name}" must appear once, in printed order`,
      );
    }
    cursor = at;
    return at;
  });
  return names.map((name, i) => ({
    name,
    text: description
      .slice(starts[i], starts[i + 1] ?? description.length)
      .trim(),
  }));
}

/**
 * Sample traps emit under the `hazard` record kind (loreweaver-hvp). Schema
 * fit: the SRD's "Traps" section sits in the gamemastering chapter alongside
 * Diseases/Madness/Poisons, and a trap is — like an environmental hazard — a
 * description-only danger, so it satisfies the same `hazard` kindSchema.
 * `category: "trap"` gives deterministic filtering the same discriminator
 * shape diseases and poisons use, while `trapType` ("mechanical" | "magic")
 * preserves the SRD subtitle. A dedicated `trap` record kind was considered and
 * rejected: it would force changes across the exhaustive
 * `Record<RulesRecordKind, …>` validators and stack indexes for no schema
 * benefit. Keyed `hazard:<slug>`; the SRD 5.1 environmental-hazard set is empty
 * (see `parseHazards`), so there is no key collision.
 */
export function trapExtractionsToRecords(
  traps: readonly TrapExtraction[],
  resolveSpell?: SpellGrantResolver,
  proseWitness?: ConditionProseWitness,
): RulesRecord[] {
  // Trap mechanics = the shared hazard projection plus every printed non-save
  // DC (ability checks and dispel-magic DCs; eshyra-o9bd.19.4.4.1).
  const trapMechanics = (
    trap: TrapExtraction,
    key: string,
    text: string,
  ): Record<string, unknown> => {
    const { checks, dispels } = deriveTrapChecks(text, key, resolveSpell);
    return compact({
      ...deriveHazardMechanics({ ...trap, description: text }),
      checks,
      dispels,
    });
  };
  const out: RulesRecord[] = traps.map((trap) => {
    const key = hazardKey(trap.name);
    const printed = printedTrapVariants(key, trap.description);
    const sphere = deriveSphereProjection(
      key,
      trap.description,
      resolveSpell,
      magicItemKey,
    );
    const data: Record<string, unknown> = {
      category: 'trap',
      trapType: trap.trapType,
      description: trap.description,
    };
    if (printed !== undefined) {
      // A record printing several named traps keeps each trap's own text and
      // projections; the record-level mechanics would otherwise read every
      // trap's save and damage as if it applied to all of them
      // (eshyra-o9bd.19.3.1.1, opus:F-02).
      data.variants = printed.map((variant) => {
        const mechanics = trapMechanics(trap, key, variant.text);
        return {
          name: variant.name,
          text: variant.text,
          ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
        };
      });
    } else {
      // The sphere's optional enchantment is an unnamed printed addition with
      // its own dispel DC: it lives on `data.versions`, not at record level.
      const rootText = sphere?.recordText ?? trap.description;
      proseWitness?.record(key, '/mechanics', rootText);
      const mechanics = trapMechanics(trap, key, rootText);
      if (Object.keys(mechanics).length > 0) {
        data.mechanics = mechanics;
      }
      if (sphere !== undefined) {
        data.identicalToRef = sphere.identicalToRef;
        data.identicalToText = sphere.identicalToText;
        data.versions = [sphere.version];
      }
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'hazard',
      key,
      name: trap.name,
      data,
      source: sourceLabelFor(trap.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(trap.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Sample diseases emit under the `hazard` record kind with a
 * `data.category: 'disease'` discriminator (loreweaver-6ra). Schema fit: like a
 * trap, a disease is a description-only danger with a save DC and effects, so it
 * satisfies the same `hazard` kindSchema (`validateDnd5eHazard` requires only
 * `description`). A dedicated `disease` kind was rejected for the same reason
 * traps reuse `hazard` — it would force changes across every exhaustive
 * `Record<RulesRecordKind, …>` validator and stack index for no schema benefit
 * (see Note B in the SRD section-coverage audit). `category` lets callers tell
 * the three gamemastering hazard sub-families apart. Keyed `hazard:<slug>`; no SRD 5.1
 * disease name collides with a trap or environmental-hazard name.
 */
export function diseaseExtractionsToRecords(
  diseases: readonly DiseaseExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = diseases.map((disease) => {
    const mechanics = deriveHazardMechanics(disease);
    const data: Record<string, unknown> = {
      category: 'disease',
      description: disease.description,
    };
    if (Object.keys(mechanics).length > 0) {
      data.mechanics = mechanics;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'hazard',
      key: hazardKey(disease.name),
      name: disease.name,
      data,
      source: sourceLabelFor(disease.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(disease.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Sample poisons emit under the `hazard` record kind with a
 * `data.category: 'poison'` discriminator (loreweaver-6ra), alongside the
 * structured `poisonType` (delivery method) and `price` (per dose) fields. Same
 * schema-fit rationale as diseases/traps: a poison is a description-only danger
 * with a save DC and effects. Field insertion order is fixed for byte-stable
 * output; `price` is omitted when the entry has no matching reference-table row.
 * Keyed `hazard:<slug>`; no SRD 5.1 poison name collides with a trap, disease,
 * or environmental-hazard name.
 */
export function poisonExtractionsToRecords(
  poisons: readonly PoisonExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = poisons.map((poison) => {
    const mechanics = deriveHazardMechanics(poison);
    const data: Record<string, unknown> = {
      category: 'poison',
      poisonType: poison.poisonType,
    };
    if (poison.price !== undefined) {
      data.price = poison.price;
    }
    data.description = poison.description;
    if (Object.keys(mechanics).length > 0) {
      data.mechanics = mechanics;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'hazard',
      key: hazardKey(poison.name),
      name: poison.name,
      data,
      source: sourceLabelFor(poison.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(poison.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export function ruleExtractionsToRecords(
  rules: readonly RuleExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = rules.map((rule) => {
    const data: Record<string, unknown> = {
      text: rule.text,
    };
    if (rule.tableRefs !== undefined) {
      data.tableRefs = [...rule.tableRefs];
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'rule',
      key:
        rule.keySlug === undefined
          ? ruleKey(rule.name)
          : `rule:${rule.keySlug}`,
      name: rule.name,
      data,
      source: sourceLabelFor(rule.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(rule.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export function actionExtractionsToRecords(
  actions: readonly ActionExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = actions.map((action) => {
    const mechanics = deriveActionMechanics(action);
    const data: Record<string, unknown> = {
      description: action.description,
    };
    if (Object.keys(mechanics).length > 0) {
      data.mechanics = mechanics;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'action',
      key: actionKey(action.name),
      name: action.name,
      data,
      source: sourceLabelFor(action.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(action.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export function tableExtractionsToRecords(
  tables: readonly TableExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = tables.map((table) => {
    const data: Record<string, unknown> = {
      columns: [...table.columns],
      rows: table.rows.map((row) => [...row]),
    };
    if (table.legend !== undefined && table.legend.length > 0) {
      data.legend = [...table.legend];
    }
    if (table.projection !== undefined) {
      data.projection = table.projection;
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'table',
      key: tableKey(table.name),
      name: table.name,
      data,
      source: sourceLabelFor(table.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(table.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Thrown when an armor/shield's verbatim `ac` cell does not match one of the
 * four known SRD 5.1 AC-cell shapes (eshyra-rtgi). The four armor/shield
 * records are a small, fully reviewed set; a source revision that adds a
 * fifth shape must be reviewed and added to `parseArmorClass` rather than
 * silently emitting a record with no structured `armorClass`.
 */
export class ArmorClassShapeError extends Error {
  constructor(public readonly ac: string) {
    super(
      `Armor Class cell ${JSON.stringify(ac)} does not match any known SRD 5.1 AC shape ` +
        '(a flat number, "<N> + Dex modifier", "<N> + Dex modifier (max <N>)", or "+<N>").',
    );
    this.name = 'ArmorClassShapeError';
  }
}

const ARMOR_AC_CAPPED = /^(\d+) \+ Dex modifier \(max (\d+)\)$/;
const ARMOR_AC_UNCAPPED = /^(\d+) \+ Dex modifier$/;
const ARMOR_AC_FLAT = /^(\d+)$/;
const SHIELD_AC_BONUS = /^\+(\d+)$/;

/**
 * Deterministic armor-calculation data (eshyra-rtgi): the verbatim `ac` cell
 * ("11 + Dex modifier", "14 + Dex modifier (max 2)", "18", "+2") is accurate
 * for display but not directly machine-executable. Derives the same four
 * shapes into a structured `{ base, dexModifier, dexModifierCap? }` (armor)
 * or `{ bonus }` (a shield, which adds to whatever AC the wearer already
 * has rather than defining a base) alongside the retained verbatim `ac`
 * string. Fails closed on a shape outside the four reviewed cases.
 */
function parseArmorClass(
  ac: string,
  armorType: string | undefined,
): Record<string, unknown> {
  if (armorType === 'shield') {
    const shield = SHIELD_AC_BONUS.exec(ac);
    if (shield !== null) return { bonus: Number(shield[1]) };
    throw new ArmorClassShapeError(ac);
  }
  const capped = ARMOR_AC_CAPPED.exec(ac);
  if (capped !== null) {
    return {
      base: Number(capped[1]),
      dexModifier: 'capped',
      dexModifierCap: Number(capped[2]),
    };
  }
  const uncapped = ARMOR_AC_UNCAPPED.exec(ac);
  if (uncapped !== null) {
    return { base: Number(uncapped[1]), dexModifier: 'unlimited' };
  }
  const flat = ARMOR_AC_FLAT.exec(ac);
  if (flat !== null) {
    return { base: Number(flat[1]), dexModifier: 'none' };
  }
  throw new ArmorClassShapeError(ac);
}

/**
 * Build the `data` payload for one equipment record. Field insertion order is
 * fixed (so emitted JSON is byte-stable) and category-specific fields are
 * present only for the matching `category`. The record validates against the
 * `equipment` baseline kindSchema (a non-null `data` object); see
 * `kindSchemas.ts`.
 */
function buildEquipmentData(
  item: EquipmentExtraction,
): Record<string, unknown> {
  const data: Record<string, unknown> = { category: item.category };
  if (item.cost !== undefined) {
    data.cost = item.cost;
  }
  if (item.category === 'weapon') {
    if (item.damageDie !== undefined) {
      data.damageDie = item.damageDie;
    }
    if (item.damageType !== undefined) {
      data.damageType = item.damageType;
    }
    data.properties = [...(item.properties ?? [])];
    data.weaponProperties = [...(item.weaponProperties ?? [])];
    // Simple/martial proficiency category and melee/ranged engagement range,
    // from the Weapons table's sub-header grouping (eshyra-erf5.3.1) — needed
    // for deterministic class-proficiency and starting-equipment filters.
    if (item.weaponCategory !== undefined) {
      data.weaponCategory = item.weaponCategory;
    }
    if (item.weaponRange !== undefined) {
      data.weaponRange = item.weaponRange;
    }
  }
  if (item.category === 'armor') {
    if (item.ac !== undefined) {
      data.ac = item.ac;
      data.armorClass = parseArmorClass(item.ac, item.armorType);
    }
    if (item.armorType !== undefined) {
      data.armorType = item.armorType;
    }
    data.stealthDisadvantage = item.stealthDisadvantage ?? false;
    if (item.strengthRequirement !== undefined) {
      data.strengthRequirement = item.strengthRequirement;
    }
  }
  // Mounts (cost/speed/carrying-capacity) and waterborne vehicles (cost/speed)
  // carry a verbatim `speed` cell; mounts additionally carry `carryingCapacity`.
  if (item.category === 'mount' || item.category === 'vehicle') {
    if (item.speed !== undefined) {
      data.speed = item.speed;
    }
    if (item.carryingCapacity !== undefined) {
      data.carryingCapacity = item.carryingCapacity;
    }
  }
  if (item.weight !== undefined) {
    data.weight = item.weight;
  }
  // Container Capacity, attached verbatim to the matching gear record.
  if (item.capacity !== undefined) {
    data.capacity = item.capacity;
  }
  // Named gameplay-relevant item group (arcane focus, druidic focus, holy
  // symbol, artisan's tools, gaming set, musical instrument), so
  // starting-equipment filters can resolve without name/prose heuristics
  // (eshyra-erf5.3.2).
  if (item.equipmentGroup !== undefined) {
    data.equipmentGroup = item.equipmentGroup;
  }
  if (item.description !== undefined) {
    data.description = item.description;
  }
  const mechanics = equipmentMechanicsFor(item, equipmentKey(item.name));
  if (mechanics !== undefined) data.useProfile = mechanics;
  // Typed pack contents (eshyra-ngcj.4): equipment packs gain a deterministic
  // `contents` list beside the verbatim `description`, so inventory tooling can
  // expand a granted pack into item grants.
  if (item.category === 'pack') {
    const contents = getEquipmentPackContents(equipmentKey(item.name));
    if (contents !== undefined) {
      data.contents = contents;
    }
  }
  return data;
}

export function equipmentExtractionsToRecords(
  equipment: readonly EquipmentExtraction[],
): RulesRecord[] {
  const out: RulesRecord[] = equipment.map((item) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'equipment',
      key: equipmentKey(item.name),
      name: item.name,
      data: buildEquipmentData(item),
      source: equipmentSourceLabel(item),
      license: SRD_5_1_LICENSE,
      provenance: equipmentProvenance(item),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

function buildMagicItemData(
  item: MagicItemExtraction,
  statBlockRefs: readonly string[] | undefined,
  compileExecutableSemantics: boolean,
  tableSpans: readonly string[],
): Record<string, unknown> {
  // The executable-curation registry is an exact-corpus specification for the
  // reviewed 240 SRD items. Small parser fixtures deliberately carry clipped
  // descriptions and must exercise structural extraction without pretending
  // to be authoritative semantic inputs.
  const compiled = compileExecutableSemantics
    ? compileMagicItemFamilies(item, {
        description: stripTableSpansFromProse(item.description, tableSpans),
        variants: new Map(
          (item.variants ?? []).map((variant) => [
            variant.name,
            stripTableSpansFromProse(variant.text, tableSpans),
          ]),
        ),
      })
    : { mechanics: undefined, clauses: [], variants: new Map() };
  const data: Record<string, unknown> = {
    itemType: item.itemType,
    rarity: item.rarity,
    requiresAttunement: item.requiresAttunement,
  };
  if (item.attunementRequirement !== undefined) {
    data.attunementRequirement = item.attunementRequirement;
  }
  data.description = item.description;
  if (item.variants !== undefined && item.variants.length > 0) {
    data.variants = item.variants.map((variant) => {
      const mechanics = compiled.variants.get(variant.name)?.mechanics;
      return {
        id: slug(variant.name),
        name: variant.name,
        rarity: variant.rarity,
        text: variant.text,
        ...(mechanics === undefined ? {} : { mechanics }),
      };
    });
  }
  // An item that defines an inline stat block (Deck of Many Things -> Avatar of
  // Death) points at the emitted `stat-block` record(s) via `statBlockRefs`
  // (eshyra-4a7.4). Sorted for byte-stable JSON.
  if (statBlockRefs !== undefined && statBlockRefs.length > 0) {
    data.statBlockRefs = [...statBlockRefs].sort();
  }
  if (compiled.mechanics !== undefined) {
    data.mechanics = compiled.mechanics;
  }
  return data;
}

/**
 * @param statBlockRefsByItemName Map from a magic-item NAME to the stat-block
 * record keys it references. Items absent from the map emit no `statBlockRefs`.
 */
export function magicItemExtractionsToRecords(
  magicItems: readonly MagicItemExtraction[],
  statBlockRefsByItemName: ReadonlyMap<string, readonly string[]> = new Map(),
  tables: readonly TableExtraction[] = [],
): RulesRecord[] {
  const compileExecutableSemantics = magicItems.length === 240;
  const tableSpansByOwner = spansByOwner(tables);
  if (compileExecutableSemantics) {
    const hornTable = tables.find((table) => table.name === 'Horn of Valhalla');
    if (hornTable === undefined)
      throw new Error(
        'magic-item variant extraction: table "Horn of Valhalla" is missing; the Horn variants cannot be checked against it',
      );
    assertHornOfValhallaTypesMatchTable(hornTable.rows, hornTable.columns);
    assertBagOfTricksTablesMatch(tables);
    const elementalGemTable = tables.find(
      (table) => table.name === 'Elemental Gem',
    );
    if (elementalGemTable === undefined)
      throw new Error(
        'magic-item variant extraction: table "Elemental Gem" is missing; the gem variants cannot be checked against it',
      );
    assertElementalGemTypesMatchTable(
      elementalGemTable.rows,
      elementalGemTable.columns,
    );
  }
  const out: RulesRecord[] = magicItems.map((item) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'magic-item',
      key: magicItemKey(item.name),
      name: item.name,
      data: buildMagicItemData(
        item,
        statBlockRefsByItemName.get(item.name),
        compileExecutableSemantics,
        tableSpansByOwner.get(magicItemKey(item.name)) ?? [],
      ),
      source: sourceLabelFor(item.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(item.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

/**
 * Item effects that cast a spell retain the spell ref as their source tie.
 * Copy a parsed finite spell duration onto the item effect so start_effect can
 * bind an item-sourced instance without relying on the DM to repeat spell
 * record semantics. An item-specific duration already projected by the item
 * prose always wins. Indefinite / unparsed spell durations stay unbound.
 */
function bindMagicItemSpellEffectDurations(
  magicItems: readonly RulesRecord[],
  spells: readonly RulesRecord[],
): RulesRecord[] {
  const spellByKey = new Map(spells.map((record) => [record.key, record]));
  return magicItems.map((record) => {
    const data = record.data as Record<string, unknown>;
    const mechanics = data.mechanics as Record<string, unknown> | undefined;
    const effects = Array.isArray(mechanics?.effects)
      ? mechanics.effects
      : undefined;
    if (mechanics === undefined || effects === undefined) return record;
    let changed = false;
    const boundEffects = effects.map((raw) => {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
        return raw;
      const effect = raw as Record<string, unknown>;
      if (
        effect.kind !== 'castSpell' ||
        typeof effect.spellRef !== 'string' ||
        effect.duration !== undefined
      )
        return raw;
      const spell = spellByKey.get(effect.spellRef);
      const spellData = spell?.data as Record<string, unknown> | undefined;
      const spellMechanics = spellData?.mechanics as
        | Record<string, unknown>
        | undefined;
      const duration = spellMechanics?.duration as
        | Record<string, unknown>
        | undefined;
      if (
        duration?.kind !== 'timed' ||
        typeof duration.amount !== 'number' ||
        !['round', 'minute', 'hour', 'day'].includes(String(duration.unit))
      )
        return raw;
      changed = true;
      return {
        ...effect,
        duration: { amount: duration.amount, unit: duration.unit },
        ...(effect.concentrationRequired === undefined &&
        duration.concentration === true
          ? { concentrationRequired: true }
          : {}),
      };
    });
    if (!changed) return record;
    return {
      ...record,
      data: {
        ...data,
        mechanics: { ...mechanics, effects: boundEffects },
      },
    };
  });
}

export function ancestryExtractionsToRecords(
  ancestries: readonly AncestryExtraction[],
  resolveSpellGrant?: SpellGrantResolver,
): RulesRecord[] {
  const out: RulesRecord[] = ancestries.map((ancestry) => {
    // `source: 'race'` preserves the SRD 5.1 source term while the record kind
    // is the canonical 'ancestry' (ADR 0005). Field order is literal for
    // byte-stable output.
    const data: Record<string, unknown> = {
      source: 'race',
      description: ancestry.description,
    };
    if (ancestry.size !== undefined) {
      data.size = ancestry.size;
    }
    if (ancestry.speed !== undefined) {
      data.speed = ancestry.speed;
    }
    data.traits = ancestry.traits.map((t) => {
      const mechanics = deriveFeatureMechanics(t.text, resolveSpellGrant);
      return {
        name: t.name,
        text: t.text,
        ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
      };
    });
    if (ancestry.subraceOf !== undefined) {
      data.subraceOf = ancestryKey(ancestry.subraceOf);
    }
    if (ancestry.subraces !== undefined && ancestry.subraces.length > 0) {
      data.subraces = ancestry.subraces.map((name) => ancestryKey(name));
    }
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'ancestry',
      key: ancestryKey(ancestry.name),
      name: ancestry.name,
      data,
      source: sourceLabelFor(ancestry.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(ancestry.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

function backgroundKey(name: string): string {
  return `background:${slug(name)}`;
}

/**
 * Build the `data` payload for one background record (eshyra-0m9.17). Field
 * insertion order is fixed (so emitted JSON is byte-stable) and matches the
 * `dnd5e-srd` background kindSchema (`validateDnd5eBackground`): description,
 * skillProficiencies, and the nested feature are required; toolProficiencies,
 * languages, equipment, and suggestedCharacteristics are present only when the
 * background grants them. The feature is a NESTED `{ name, text }` field, not
 * a top-level `feature` record — `validateDnd5eFeature` requires a
 * class/subclass grantor and grant level a background feature does not have.
 */
function buildBackgroundData(
  background: BackgroundExtraction,
  resolveSpellGrant?: SpellGrantResolver,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    description: background.description,
    skillProficiencies: [...background.skillProficiencies],
  };
  if (background.toolProficiencies !== undefined) {
    data.toolProficiencies = [...background.toolProficiencies];
  }
  if (background.languages !== undefined) {
    data.languages = background.languages;
  }
  if (background.equipment !== undefined) {
    data.equipment = background.equipment;
  }
  const mechanics = deriveFeatureMechanics(
    background.feature.text,
    resolveSpellGrant,
  );
  data.feature = {
    name: background.feature.name,
    text: background.feature.text,
    ...(Object.keys(mechanics).length > 0 ? { mechanics } : {}),
  };
  if (background.suggestedCharacteristics !== undefined) {
    data.suggestedCharacteristics = background.suggestedCharacteristics;
  }
  return data;
}

export function backgroundExtractionsToRecords(
  backgrounds: readonly BackgroundExtraction[],
  resolveSpellGrant?: SpellGrantResolver,
): RulesRecord[] {
  const out: RulesRecord[] = backgrounds.map((background) => {
    const record: RulesRecord = {
      systemId: SYSTEM_ID,
      kind: 'background',
      key: backgroundKey(background.name),
      name: background.name,
      data: buildBackgroundData(background, resolveSpellGrant),
      source: sourceLabelFor(background.sourcePage),
      license: SRD_5_1_LICENSE,
      provenance: provenanceFor(background.sourcePage),
    };
    return record;
  });
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return out;
}

export interface BuildPackInput {
  readonly spells: readonly SpellExtraction[];
  readonly classIndex: SpellClassIndex;
  /**
   * Validated spell-name -> class memberships produced by applyClassLists.
   * The importer supplies this normalized map; classIndex remains for focused
   * buildPack fixtures and callers that already provide exact-name keys.
   */
  readonly spellClasses?: ReadonlyMap<string, readonly SpellCasterClass[]>;
  /** See `SpellExtractionsToRecordsOptions.classListPages`. */
  readonly spellClassListPages?: ReadonlyMap<string, readonly number[]>;
  /**
   * Per-class primary abilities read from the Multiclassing prerequisites
   * listing (loreweaver-0m9.5.19). Optional: absent/empty when the Multiclassing
   * section was not found, in which case class `primaryAbilities` stay empty.
   */
  readonly primaryAbilityIndex?: ClassPrimaryAbilityIndex;
  readonly creatures?: readonly CreatureExtraction[];
  /**
   * Abbreviated inline stat blocks (Avatar of Death, Giant Fly; eshyra-4a7.4).
   * Emitted under the `stat-block` kind; their containing magic items gain a
   * `data.statBlockRefs` pointer when that item is itself emitted.
   */
  readonly statBlocks?: readonly StatBlockExtraction[];
  readonly classes?: readonly ClassExtraction[];
  readonly subclasses?: readonly SubclassExtraction[];
  readonly features?: readonly FeatureExtraction[];
  readonly conditions: readonly ConditionExtraction[];
  readonly feats?: readonly FeatExtraction[];
  readonly hazards?: readonly HazardExtraction[];
  readonly traps?: readonly TrapExtraction[];
  readonly diseases?: readonly DiseaseExtraction[];
  readonly poisons?: readonly PoisonExtraction[];
  readonly actions?: readonly ActionExtraction[];
  readonly rules?: readonly RuleExtraction[];
  readonly tables?: readonly TableExtraction[];
  readonly equipment?: readonly EquipmentExtraction[];
  readonly magicItems?: readonly MagicItemExtraction[];
  readonly ancestries?: readonly AncestryExtraction[];
  readonly backgrounds?: readonly BackgroundExtraction[];
  readonly sourceHash: string;
  /** Explicit test-fixture escape hatch; canonical compiler calls stay strict. */
  readonly allowSyntheticSpellSourceBindings?: true;
  /**
   * The complete real import: every condition-relation census row must belong
   * to an emitted record. Reduced fixture imports omit records and leave this
   * unset (rows for absent records are not enforced).
   */
  readonly requireCompleteConditionCensus?: true;
  /**
   * Same contract as `requireCompleteConditionCensus`, for the modifier
   * census: every census row must belong to an emitted record and every
   * modifier-kind effect must have a row. A build against the vendored source
   * digest enforces it regardless of this flag.
   */
  readonly requireCompleteModifierCensus?: true;
}

export function buildPack(input: BuildPackInput): RulesPack {
  return buildPackWithFieldProvenance(input).pack;
}

/** A built pack and the field-provenance manifest its coverage gate checked. */
export interface BuiltPack {
  readonly pack: RulesPack;
  readonly fieldProvenanceManifest: FieldProvenanceManifest;
}

export function buildPackWithFieldProvenance(input: BuildPackInput): BuiltPack {
  const classByName =
    input.spellClasses ??
    new Map(
      input.spells.map((spell) => {
        const bucket = input.classIndex.get(spell.name);
        return [
          spell.name,
          bucket
            ? [...bucket].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
            : [],
        ];
      }),
    );
  // Fail-closed spell-grant resolver (eshyra-vk23.1): feature/feat/ancestry/
  // background mechanics projections only keep a captured spell name when it
  // resolves to a real emitted spell, never raw regex residue.
  const resolveSpellGrant = buildSpellGrantResolver(input.spells);
  // Side map of the exact prose each producer read when it derived a
  // `mechanics.conditions` array; the census quote check validates against it
  // rather than a reconstruction from the final record (eshyra-rv4f.7, S4).
  const proseWitness = new ConditionProseWitness();
  const baseSpellRecords = spellExtractionsToRecords(
    input.spells,
    classByName,
    {
      proseWitness,
      ...(input.allowSyntheticSpellSourceBindings === true
        ? { allowSyntheticSourceBindings: true as const }
        : {}),
      ...(input.spellClassListPages === undefined
        ? {}
        : { classListPages: input.spellClassListPages }),
    },
  );
  const creatureRecords = creatureExtractionsToRecords(
    input.creatures ?? [],
    resolveSpellGrant,
  );
  const classRecords = enrichClassToolChoiceDomains(
    classExtractionsToRecords(input.classes ?? [], input.primaryAbilityIndex),
  );
  const subclassRecords = subclassExtractionsToRecords(input.subclasses ?? []);
  const featureRecords = featureExtractionsToRecords(
    input.features ?? [],
    resolveSpellGrant,
    proseWitness,
  );
  const conditionRecords = conditionExtractionsToRecords(input.conditions);
  const featRecords = featExtractionsToRecords(
    input.feats ?? [],
    resolveSpellGrant,
  );
  // Environmental hazards (empty for SRD 5.1), sample traps (loreweaver-hvp),
  // and the gamemastering diseases + poisons (loreweaver-6ra) all emit under the
  // `hazard` kind; concatenate before the shared sort. All gamemastering
  // sub-families carry `data.category`; traps additionally carry `trapType`,
  // and poisons additionally carry `poisonType` / `price`.
  const hazardRecords = [
    ...hazardExtractionsToRecords(input.hazards ?? []),
    ...trapExtractionsToRecords(
      input.traps ?? [],
      resolveSpellGrant,
      proseWitness,
    ),
    ...diseaseExtractionsToRecords(input.diseases ?? []),
    ...poisonExtractionsToRecords(input.poisons ?? []),
  ];
  const actionRecords = actionExtractionsToRecords(input.actions ?? []);
  // Attach the p78 skill-to-ability mapping to `rule:skills` (eshyra-erf5.1):
  // the SRD's per-ability bullet captions are excluded from becoming their
  // own prose rules, so the mapping is carried here as structured data.
  const ruleRecords = enrichBardingRule(
    enrichSkillsRule(ruleExtractionsToRecords(input.rules ?? [])),
  );
  // Every emitted table comes from the extractor. The compiler must not author
  // table content here: an emitter-authored row set still inherits this pack's
  // SRD source line and CC-BY-4.0 attribution block, which would claim SRD
  // authority for text that is not in SRD 5.1. That is exactly how the
  // "Starting Wealth by Class" table entered the pack (ADR 0020 blocker B4,
  // eshyra-o9bd.19.2.1.1) — SRD 5.1 has no starting-wealth text anywhere.
  const sourceTables = input.tables ?? [];
  const tableRecords = tableExtractionsToRecords(sourceTables);
  const spellRecords = linkSpellEmbeddedTables({
    spellRecords: baseSpellRecords,
    tableRecords,
    tables: sourceTables,
  });
  const equipmentRecords = equipmentExtractionsToRecords(input.equipment ?? []);
  // Inline stat blocks (eshyra-4a7.4) and the containing magic-item reference
  // map. Both reviewed containers are emitted and link to their embedded block.
  const statBlockRecords = statBlockExtractionsToRecords(
    input.statBlocks ?? [],
    resolveSpellGrant,
  );
  const statBlockRefsByItemName = new Map<string, string[]>();
  for (const statBlock of input.statBlocks ?? []) {
    const list = statBlockRefsByItemName.get(statBlock.containingItem) ?? [];
    list.push(statBlockKey(statBlock.name));
    statBlockRefsByItemName.set(statBlock.containingItem, list);
  }
  const magicItemRecords = bindMagicItemSpellEffectDurations(
    magicItemExtractionsToRecords(
      input.magicItems ?? [],
      statBlockRefsByItemName,
      input.tables ?? [],
    ),
    spellRecords,
  );
  // Link ancestry option tables (eshyra-4a7.7): add `tableRefs` on any ancestry
  // trait whose prose names "the <Name> table" (the Dragonborn Draconic
  // Ancestry table) to the emitted `table` record on the same SRD page, so the
  // option rows are reachable as structured data rather than prose-only.
  const ancestryRecords = enrichAncestryCreationFacts(
    linkAncestryOptionTables(
      ancestryExtractionsToRecords(input.ancestries ?? [], resolveSpellGrant),
      tableRecords,
    ),
    spellRecords,
  );
  const backgroundRecords = enrichBackgroundCreationFacts(
    backgroundExtractionsToRecords(input.backgrounds ?? [], resolveSpellGrant),
  );
  // Enrich the class-chapter records with structured progression and the
  // class/subclass/feature cross-references (eshyra-4a7.6). Derived from the
  // parsed table extractions and feature records, after all four are built.
  const enriched = enrichClassChapterRecords({
    classRecords,
    subclassRecords,
    featureRecords,
    tables: sourceTables,
  });
  // Attach structured player choices (subclass selection, Fighting Style,
  // Metamagic, ASI-vs-feat, …) to the feature records they hang off
  // (eshyra-o9bd.9). Runs after enrichment so the class progression graph and
  // subclass links the derivers read are already present.
  const featureRecordsWithChoicesUnscoped = deriveFeatureChoices({
    classRecords: enriched.classRecords,
    subclassRecords: enriched.subclassRecords,
    featureRecords: enriched.featureRecords,
    tableRecords,
    creatureKeys: new Set(creatureRecords.map((record) => record.key)),
    creatureRecords,
    ancestryRecords,
    optionSourceLabelsByFeatureKey: optionSourceLabelsByFeatureKey(
      input.features ?? [],
    ),
  });
  // Option prose stays with its option: parent mechanics are re-derived from
  // the body without option text (eshyra-o9bd.19.3.1.1, O5).
  const featureRecordsWithChoices = scopeOptionFeatureMechanics(
    featureRecordsWithChoicesUnscoped,
    resolveSpellGrant,
    proseWitness,
  );
  // Remove embedded-table linearizations the prose joiners absorbed into owner
  // descriptions/text, leaving the structured `table:*` records as the sole
  // representation (eshyra-3anh). The assertion fails the build closed if any
  // captured table span still appears in prose.
  const producerRecords = [
    ...spellRecords,
    ...creatureRecords,
    ...enriched.classRecords,
    ...enriched.subclassRecords,
    ...featureRecordsWithChoices,
    ...conditionRecords,
    ...featRecords,
    ...hazardRecords,
    ...actionRecords,
    ...ruleRecords,
    ...tableRecords,
    ...equipmentRecords,
    ...magicItemRecords,
    ...statBlockRecords,
    ...ancestryRecords,
    ...backgroundRecords,
  ];
  // Snapshot the prose of every condition site no producer witnessed
  // explicitly, before the splice below rewrites record prose.
  witnessConditionProse(producerRecords, proseWitness);
  const { records: stripped, splices: proseSplices } =
    stripEmbeddedTableProseReporting({
      records: producerRecords,
      tables: input.tables ?? [],
    });
  const fieldProvenanceManifest = fieldProvenanceManifestWith(
    deriveEmbeddedTableSpliceDeclarations([
      ...proseSplices,
      ...producerComposedProseSplices(input),
    ]),
  );
  assertNoEmbeddedTableLinearization({
    records: stripped,
    tables: input.tables ?? [],
  });
  // Link owner records (magic items, economy/reference rules) to the `table`
  // records that belong to their entry (eshyra-o9bd.8). Adds `data.tableRefs`
  // only; the de-flattened prose above is untouched.
  const linked = linkOwnedTables(stripped);
  let records = linked.sort((a, b) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
  // Foundation 1 is deliberately bounded to five real procedures. Reduced
  // parser fixtures do not carry the complete proof corpus, while the real
  // SRD import does; only the latter receives these source-gated projections.
  if (canApplyFoundation1ProcedureProjections(records)) {
    records = [...applyFoundation1ProcedureProjections(records)];
  }
  // Clause integrity runs only after owner table links and every record exist.
  // Every completed family feeds the same source-keyed registry. Structured
  // table/stat-block bindings are projected here, after owner links exist.
  if ((input.magicItems?.length ?? 0) === 240) {
    const magicItemClauses = buildMagicItemClausesByItemKey(
      input.magicItems ?? [],
      records,
    );
    const readiness = validateMagicItemClausesAndClassify({
      records,
      clausesByItemKey: magicItemClauses,
      landedEngineHooks: LANDED_MAGIC_ITEM_ENGINE_HOOKS,
    });
    records = [...attachMagicItemExecutionReadiness(records, readiness)];
  }
  // Resolve every mechanics.conditions leaf's relation from the reviewed census
  // and prove pack == census (fail closed; eshyra-rv4f). The importer validates
  // each row's sourceText against the prose each producer RECORDED when it
  // derived the conditions (`proseWitness`), not against the final record
  // prose, which later rewrites (table splices, option re-identification) may
  // have changed. The standalone audit has no producers and validates against
  // final-record prose instead (eshyra-rv4f.9, S4).
  records = [
    // Always the committed census: a build has no way to substitute another
    // table, so a complete build against the vendored source digest is bound
    // to the reviewed authority (eshyra-rv4f.5, S7). Strictness follows the
    // source digest as well as the caller's flag.
    ...applyConditionRelationCensus(records, undefined, {
      proseWitness,
      requireCompleteCensus:
        input.requireCompleteConditionCensus === true ||
        input.sourceHash === FOUNDATION1_SOURCE_HASH,
    }),
  ];
  // Emit every roll-modifier effect from the reviewed modifier census and prove
  // pack == census (fail closed; eshyra-o5pb.4). The census is the sole source
  // of rollModifier entries and runs on the FINAL record prose (after table
  // splices, linking and projections), so each row's sourceText and quotes are
  // matched against the text the pack carries; there is no producer to witness
  // because no producer derives these entries. Always the committed census, and
  // a build against the vendored source digest is strict whatever the caller's
  // flag, like the condition census above.
  const completeModifierCensus =
    input.requireCompleteModifierCensus === true ||
    input.sourceHash === FOUNDATION1_SOURCE_HASH;
  // Tooling hook for regenerating the committed census key manifest: record
  // how many entries the independent emitters wrote at each census owner
  // before the census replaces them (eshyra-o5pb.4.10, R3). Reads nothing back
  // and changes no build output.
  const inputCountsOut = process.env.ESHYRA_MODIFIER_INPUT_COUNTS_OUT;
  if (inputCountsOut !== undefined && inputCountsOut !== '') {
    writeFileSync(
      inputCountsOut,
      `${JSON.stringify(modifierInputCounts(records), null, 2)}\n`,
    );
  }
  records = [
    ...applyModifierCensus(records, undefined, {
      requireCompleteCensus: completeModifierCensus,
      requireEveryModifierCovered: completeModifierCensus,
    }),
  ];
  const includedKinds = uniqueKindsOf(records);
  const pack: RulesPack = {
    meta: buildMeta(input.sourceHash, includedKinds),
    records,
  };
  // Throws on schema / provenance / structural error.
  const validated = validateRulesPack(pack);
  // Fail-closed field-provenance gate (eshyra-o9bd.19.1.3.1): every leaf value
  // this build just emitted must resolve to exactly one declared class for
  // its record kind, or the build stops here — before any output is written,
  // matching every other fail-closed gate in this function. An unmatched
  // pointer is never defaulted to a class (see fieldProvenance.ts); a future
  // field the importer starts emitting without an accompanying declaration
  // must fail here, not ship silently unclassified.
  assertFieldProvenanceCoverage(validated.records, fieldProvenanceManifest);
  return { pack: validated, fieldProvenanceManifest };
}

function uniqueKindsOf(records: readonly RulesRecord[]): readonly string[] {
  const set = new Set<string>();
  for (const r of records) set.add(r.kind);
  return [...set].sort();
}

const PDF_HYPHENATED_LINE_BREAK_ARTIFACT = /\b([A-Za-z0-9]+)- (?=([a-z]+)\b)/g;

function normalizeGeneratedString(value: string): string {
  return value.replace(
    PDF_HYPHENATED_LINE_BREAK_ARTIFACT,
    (_match, previousToken: string, nextToken: string) => {
      if (/^\d+$/.test(previousToken) && nextToken === 'to') {
        return `${previousToken}- `;
      }
      return `${previousToken}-`;
    },
  );
}

/** Stable JSON serialization: 2-space indent, trailing newline. */
function stringify(value: unknown): string {
  return `${JSON.stringify(
    value,
    (_key, child: unknown) =>
      typeof child === 'string' ? normalizeGeneratedString(child) : child,
    2,
  )}\n`;
}

export interface WritePackOptions {
  /**
   * The manifest `buildPackWithFieldProvenance` returned for this pack. Omitted
   * only by callers writing a pack whose build derived no splice declarations;
   * they get the static declarations.
   */
  readonly fieldProvenanceManifest?: FieldProvenanceManifest;
  readonly outDir: string;
  /**
   * Run the DEAD-DECLARATION gate, which is a claim about the COMPLETE SRD
   * corpus: every declaration matches at least one emitted leaf. Only the full
   * importer build can support it — a fixture PDF covering a few kinds leaves
   * declarations for absent kinds unmatched, and that is a smaller corpus, not
   * a defect. Off by default for that reason; the real CLI turns it on.
   *
   * This does NOT gate `assertRecordRelationshipDeclarationsCoverBoundedShapes`,
   * which runs unconditionally below. The two directions have different scopes
   * and must not share a switch: "every declaration is live" is only true over
   * the whole corpus, while "every emitted bounded-shape occurrence is
   * declared" holds over ANY corpus and is the fail-open direction that
   * matters. Giving each gate exactly the scope its claim supports is the same
   * bounded-population discipline this bead is about.
   */
  readonly assertDeclarationsAreLive?: boolean;
}

export function writePackToDirectory(
  pack: RulesPack,
  options: WritePackOptions,
): void {
  // Both directions of the coverage gate run here (eshyra-jgxl F3), at the
  // scope each one's claim actually supports.
  //
  // The dead-declaration direction is a COMPLETE-CORPUS claim and is opt-in
  // (see WritePackOptions): over a fixture corpus a declaration for an absent
  // kind is unmatched for an innocent reason.
  if (options.assertDeclarationsAreLive === true) {
    assertRecordRelationshipDeclarationsAreLive(
      pack.records,
      RECORD_RELATIONSHIP_MANIFEST,
    );
  }
  // The coverage direction is UNCONDITIONAL. It catches an emitted occurrence
  // of one of the bounded legacy relationship-bearing shapes for a
  // `(kind, pointer)` pair nobody declared — the fail-open case, where
  // `resolveRecordRelationships` would silently classify the occurrence as
  // nothing. That claim is true over any corpus, including a two-record
  // fixture, so no caller may lose it by omitting an argument: a gate that can
  // silently not fire is indistinguishable from a gate that passed, which is
  // the exact shape of failure this bead exists to remove.
  assertRecordRelationshipDeclarationsCoverBoundedShapes(
    pack.records,
    RECORD_RELATIONSHIP_MANIFEST,
  );
  mkdirSync(options.outDir, { recursive: true });
  writeFileSync(
    join(options.outDir, 'manifest.json'),
    stringify(pack.meta),
    'utf8',
  );
  writeFileSync(
    join(options.outDir, 'records.json'),
    stringify(pack.records),
    'utf8',
  );
  // Field-provenance manifest (eshyra-o9bd.19.1.3.1): a pack artifact, not a
  // per-record duplication (see the module doc comment on
  // FIELD_PROVENANCE_MANIFEST and fieldProvenance.ts). Written unconditionally
  // alongside manifest.json/records.json — this file is specific to the
  // dnd5e-srd-5.1 importer, so every caller of this function is building this
  // pack's output, real or fixture. Same stable serialization as the rest of
  // the emitter, so regeneration is byte-stable.
  writeFileSync(
    join(options.outDir, PACK_FIELD_PROVENANCE_FILE),
    stringify(
      options.fieldProvenanceManifest ?? STATIC_FIELD_PROVENANCE_MANIFEST,
    ),
    'utf8',
  );
  writeFileSync(
    join(options.outDir, PACK_RECORD_RELATIONSHIPS_FILE),
    stringify(RECORD_RELATIONSHIP_MANIFEST),
    'utf8',
  );
}

/** File names of the source-coverage artifacts written next to the pack. */
export const SOURCE_INVENTORY_FILE = 'source-inventory.json';
export const SOURCE_COVERAGE_FILE = 'source-coverage.json';
export const SOURCE_REGION_LEDGER_FILE = 'source-region-ledger.json';

/**
 * Write the source-structure inventory and its coverage report next to the
 * pack files (eshyra-4a7.1). These are review artifacts, not pack data:
 * `loadRulesPackFromDirectory` reads only `manifest.json` + `records.json`
 * by name and tolerates extra files in the directory. Same stable JSON
 * serialization as the pack files so regeneration is byte-stable.
 */
export function writeSourceCoverageArtifacts(
  inventory: readonly SourceInventoryItem[],
  report: SourceCoverageReport,
  regionLedger: SourceRegionLedger | undefined,
  options: WritePackOptions,
): void {
  mkdirSync(options.outDir, { recursive: true });
  writeFileSync(
    join(options.outDir, SOURCE_INVENTORY_FILE),
    stringify(inventory),
    'utf8',
  );
  writeFileSync(
    join(options.outDir, SOURCE_COVERAGE_FILE),
    stringify(report),
    'utf8',
  );
  if (regionLedger !== undefined) {
    writeFileSync(
      join(options.outDir, SOURCE_REGION_LEDGER_FILE),
      stringify(regionLedger),
      'utf8',
    );
  }
}

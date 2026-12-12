/**
 * Field-level provenance declarations for the D&D 5e SRD 5.1 rules pack
 * (eshyra-o9bd.19.1.3.1).
 *
 * This is a curated compiler INPUT (ADR 0017 §3), not generated output: a
 * human-reviewed classification of the importer's own emitted field shapes,
 * derived by reading the parsers that build them (`parseCreatures.ts`,
 * `parseSpells.ts`, `kindSchemas.ts`'s per-kind validators, ...) against the
 * three classes defined in `../../../src/rules/fieldProvenance.ts`. It feeds
 * `buildPack` (see `emit.ts`), which runs `assertFieldProvenanceCoverage`
 * over the FINAL emitted records before writing anything — the fail-closed
 * gate that closes the semantic class this bead exists for. This file is
 * checked deterministically (schema, no dup `(kind, pointerPrefix)` pairs)
 * by `buildFieldProvenanceManifest`; it is never hand-applied to
 * `records.json`.
 *
 * ## How to read a declaration
 *
 * Each entry classifies every leaf under `pointerPrefix` (an array index
 * collapses to the literal segment `*`) within one record `kind`'s `data`,
 * unless a MORE SPECIFIC (deeper) declaration for the same kind overrides a
 * sub-path — see `classifyFieldPointer`'s longest-prefix-wins rule. That is
 * what lets one entry classify a whole structured statline
 * `source-derived` while a second, deeper entry carves out its one verbatim
 * companion field as `source-prose` (the recurring `armorClass.value`
 * vs. `armorClass.sourceText` shape named in this bead's evidence set).
 *
 * ## Recurring shapes, factored into helpers
 *
 * A handful of shapes repeat across many kinds and are factored into small
 * builder functions below rather than repeated by hand:
 *
 * - `mechanicsSubtree` / `PROJECTION_FIELD_NAMES` — `mechanics`, `upcast`,
 *   `executionReadiness`, `useProfile`, and a table's `projection` are
 *   ALWAYS `compiler-projection`, whole subtree, wherever they occur
 *   (top-level on a record, or nested under an entry array such as
 *   `actions/*\/mechanics`). This includes any literal-looking audit string
 *   nested inside one (`upcast.sourceDefect.defectivePhrase`): it
 *   is lineage evidence on a compiler artifact, not a standalone quotable
 *   field — see the "three classes" doc comment in `fieldProvenance.ts` for
 *   why splitting it out per-leaf would just reintroduce the container-shape
 *   heuristic this bead replaces.
 * - `namedEntry` — the recurring `{ name, text, mechanics? }` narrative
 *   entry (a creature's trait/action/reaction, an ancestry trait, a
 *   subclass section, a `Variant:` sidebar, ...): `name` and `text` are the
 *   bold lead-in label and body PRINTED verbatim by the source, so both are
 *   `source-prose`; `mechanics`, where the entry has one, is
 *   `compiler-projection` via `mechanicsSubtree`.
 * - `sourceTextCompanion` — a structured object that carries one sibling
 *   field literally named `sourceText` holding the verbatim printed clause
 *   alongside OTHER fields that are the parser's structured extraction from
 *   it (e.g. `armorClass.value`/`armorClass.source` vs.
 *   `armorClass.sourceText`; `speed.walk` vs. `speedSourceText`). The
 *   `sourceText` sibling is `source-prose`; the rest of the object defaults
 *   `source-derived` unless a narrower override says otherwise.
 *
 * ## One documented exception: NOT every `sourceText` field is verbatim
 *
 * `kindSchemas.ts`'s `optCreationChoices` doc comment is explicit:
 * `choices[].sourceText` on an `ancestry`/`background` creation choice "is a
 * source-cited display label, NOT GUARANTEED VERBATIM SRD PROSE" — for the
 * four rolled-table categories (`personalityTrait`/`ideal`/`bond`/`flaw`) it
 * is a compiler-CONSTRUCTED "<table name> (<die>)." pointer, because the SRD
 * prose there is the separate linked `table` record, not this field. A
 * field-NAME heuristic ("anything called `sourceText` is verbatim") would be
 * a THIRD shape-based heuristic of exactly the kind that failed twice
 * already (eshyra-o9bd.19.1.3.1's own motivation) — it would mislabel this
 * one field `source-prose` and let a compiler-constructed label be presented
 * as verbatim source authority. Per the record's own documentation this
 * field is truthful and attributable but not verbatim, which is the
 * definition of `source-derived` — so `ancestry`/`background`
 * `choices/*\/sourceText` is declared `source-derived` below, NOT via the
 * `sourceTextCompanion` helper's usual `source-prose` default. See E-notes
 * in the owning bead's completion report for why this one resisted a
 * uniform rule.
 */

import type {
  FieldProvenanceClass,
  FieldProvenanceDeclaration,
} from '../../../src/rules/fieldProvenance.js';
import type { RulesRecordKind } from '../../../src/rules/types.js';

const decls: FieldProvenanceDeclaration[] = [];

function add(
  kind: RulesRecordKind,
  pointerPrefix: string,
  cls: FieldProvenanceClass,
  reason: string,
): void {
  decls.push({ kind, pointerPrefix, class: cls, reason });
}

function prose(
  kind: RulesRecordKind,
  pointerPrefix: string,
  reason: string,
): void {
  add(kind, pointerPrefix, 'source-prose', reason);
}

function derived(
  kind: RulesRecordKind,
  pointerPrefix: string,
  reason: string,
): void {
  add(kind, pointerPrefix, 'source-derived', reason);
}

function projection(
  kind: RulesRecordKind,
  pointerPrefix: string,
  reason: string,
): void {
  add(kind, pointerPrefix, 'compiler-projection', reason);
}

/**
 * A `source-derived` declaration scoped to named records (`field-provenance-v2`).
 * Used where a pointer is verbatim source text in most records of its kind but
 * compiler-COMPOSED in the listed ones: the scoped entry beats the unscoped
 * `source-prose` declaration for those records only, so the verbatim majority
 * keeps `source-prose`. The dead-scope gate (`assertFieldProvenanceScopesLive`)
 * fails the build if a listed record stops existing or stops carrying the
 * prefix.
 */
function composedDerived(
  kind: RulesRecordKind,
  pointerPrefix: string,
  recordKeys: readonly string[],
  reason: string,
): void {
  decls.push({
    kind,
    pointerPrefix,
    class: 'source-derived',
    reason,
    recordKeys: [...recordKeys],
  });
}

/**
 * `mechanics` / `upcast` / `executionReadiness` / `useProfile` / a table's
 * `projection` — wherever one of these appears, the whole subtree beneath it
 * is the compiler's typed, interpretive projection of nearby source prose,
 * never itself presented as a verbatim quote. See the module doc comment.
 */
function mechanicsSubtree(
  kind: RulesRecordKind,
  pointerPrefix: string,
  fieldName: string,
): void {
  projection(
    kind,
    pointerPrefix,
    `${fieldName} is the compiler's typed projection of nearby source prose ` +
      '(DECIDED representation: mechanics/upcast/executionReadiness/' +
      'useProfile/projection are always compiler-projection, whole subtree, ' +
      'including any embedded audit-lineage string).',
  );
}

/**
 * A recurring `{ name, text, mechanics? }` narrative entry array (a
 * creature's traits/actions/reactions, an ancestry trait, a subclass
 * section, a magic item's `Variant:` sidebar, ...). `name`/`text` are the
 * source's own bold lead-in label and body; `mechanics`, when the shape
 * carries one, is the compiler's projection of that same text.
 */
function namedEntry(
  kind: RulesRecordKind,
  arrayPrefix: string,
  opts: { readonly mechanics?: boolean } = {},
): void {
  prose(
    kind,
    `${arrayPrefix}/*/name`,
    'literal bold lead-in label printed by the source for this entry',
  );
  prose(
    kind,
    `${arrayPrefix}/*/text`,
    'literal entry body text printed by the source, re-flowed across wrapped lines but not otherwise altered',
  );
  if (opts.mechanics !== false) {
    mechanicsSubtree(
      kind,
      `${arrayPrefix}/*/mechanics`,
      `${arrayPrefix}[].mechanics`,
    );
  }
}

/**
 * A structured object with a sibling `sourceText` leaf holding the verbatim
 * printed clause, next to other fields that are the parser's extraction
 * from it. `sourceText` is `source-prose`; everything else under
 * `objectPrefix` defaults `source-derived` (callers add narrower overrides
 * for any field of their own that is not a plain parsed fact).
 */
function sourceTextCompanion(
  kind: RulesRecordKind,
  objectPrefix: string,
  reason: string,
): void {
  derived(
    kind,
    objectPrefix,
    `${reason} — structured extraction from the source clause.`,
  );
  prose(
    kind,
    `${objectPrefix}/sourceText`,
    `${reason} — sourceText is the source clause reproduced verbatim, kept alongside the structured extraction.`,
  );
}

// ---------------------------------------------------------------------------
// action — the ten standard combat actions (parseActions.ts)
// ---------------------------------------------------------------------------
prose(
  'action',
  '/description',
  "the action's SRD description paragraph, quoted verbatim.",
);
mechanicsSubtree('action', '/mechanics', 'action.mechanics');

// ---------------------------------------------------------------------------
// ancestry — race/subrace (parseAncestries.ts)
// ---------------------------------------------------------------------------
prose(
  'ancestry',
  '/description',
  'the ancestry intro paragraph, quoted verbatim.',
);
derived(
  'ancestry',
  '/abilityScoreIncreases',
  'the fixed/choice ability-score bonus structure, parsed from the printed "Ability Score Increase" line.',
);
prose(
  'ancestry',
  '/abilityScoreIncreases/*/sourceText',
  'the verbatim printed Ability Score Increase clause, kept alongside the parsed fixed/choice structure.',
);
derived(
  'ancestry',
  '/choices',
  'structured creation-choice facts (category/choose/from/tableRef/roll/id).',
);
derived(
  'ancestry',
  '/choices/*/sourceText',
  'a source-cited display LABEL, not guaranteed verbatim SRD prose. `kindSchemas.ts` `optCreationChoices` — the one validator governing BOTH ancestry and background creation choices — documents that for the rolled-table categories this is a compiler-constructed "<table name> (<die>)." pointer rather than a quote. The class is a property of what the SCHEMA permits at this pointer, not of what today\'s few ancestry records happen to hold: a future ancestry choice may use a constructed label at this same already-covered pointer. `source-derived` is the conservative class that stays truthful for both a constructed label and a value that happens to be verbatim, and it never claims verbatim authority for a value the importer composed. The `background` sibling has always been declared this way.',
);
projection(
  'ancestry',
  '/choices/*/prompt',
  'a compiler-authored, human-readable prompt string (see deriveFeatureChoices.ts), never a source quote.',
);
derived(
  'ancestry',
  '/languages',
  'structured language-grant facts (fixed/choose/from), parsed from the printed languages line.',
);
prose(
  'ancestry',
  '/languages/*/sourceText',
  'the verbatim printed languages clause, kept alongside the parsed grant structure.',
);
derived(
  'ancestry',
  '/size',
  'the size category word, extracted from the ancestry header line.',
);
derived(
  'ancestry',
  '/source',
  'a structural field describing where this ancestry sits in the source (page/section), not narrative prose.',
);
derived(
  'ancestry',
  '/speed',
  'the base walking speed, extracted from the ancestry header line.',
);
derived(
  'ancestry',
  '/subraceOf',
  'a record-key reference to the parent ancestry, not source text.',
);
derived(
  'ancestry',
  '/subraces',
  'a list of subrace record-key references, not source text.',
);
namedEntry('ancestry', '/traits');
derived(
  'ancestry',
  '/traits/*/tableRefs',
  "a list of this trait's linked `table:` record-key references, not source text.",
);

// ---------------------------------------------------------------------------
// background — the one committed background (Acolyte) (parseBackgrounds.ts)
// ---------------------------------------------------------------------------
prose(
  'background',
  '/description',
  'the background intro paragraph, quoted verbatim.',
);
derived(
  'background',
  '/skillProficiencies',
  'a list of skill names granted by the background, parsed from the printed proficiencies line.',
);
derived(
  'background',
  '/toolProficiencies',
  'a list of tool names granted by the background, parsed from the printed proficiencies line.',
);
derived(
  'background',
  '/languages',
  'structured language-grant facts, parsed from the printed languages line.',
);
prose(
  'background',
  '/languages/*/sourceText',
  'the verbatim printed languages clause, kept alongside the parsed grant structure.',
);
prose(
  'background',
  '/equipment',
  'the printed starting-equipment paragraph, quoted verbatim (the structured breakdown lives separately in equipmentGrants).',
);
prose(
  'background',
  '/feature/name',
  "the background feature's bold lead-in label, quoted verbatim.",
);
prose(
  'background',
  '/feature/text',
  "the background feature's body text, quoted verbatim.",
);
mechanicsSubtree(
  'background',
  '/feature/mechanics',
  'background.feature.mechanics',
);
prose(
  'background',
  '/suggestedCharacteristics',
  'the intro paragraph pointing at the suggested-characteristics roll tables, quoted verbatim.',
);
derived(
  'background',
  '/tableRefs',
  'a list of linked `table:` record-key references, not source text.',
);
derived(
  'background',
  '/choices',
  'structured creation-choice facts (category/choose/from/tableRef/roll/id).',
);
derived(
  'background',
  '/choices/*/sourceText',
  'source-derived, not source-prose — see the ancestry choices/*/sourceText note above and the module doc comment; the same optCreationChoices shape is shared by ancestry and background.',
);
projection(
  'background',
  '/choices/*/prompt',
  'a compiler-authored, human-readable prompt string, never a source quote.',
);
derived(
  'background',
  '/equipmentGrants',
  'the structured line-item breakdown (name/quantity/ref/detail/select) of the equipment paragraph above.',
);

// ---------------------------------------------------------------------------
// class — base classes (parseClasses.ts / classProgression.ts)
// ---------------------------------------------------------------------------
derived(
  'class',
  '/armorProficiencies',
  'a list of armor-category proficiencies, parsed from the printed proficiencies block.',
);
derived(
  'class',
  '/features',
  "a list of this class's granted `feature:` record-key references, not source text.",
);
derived(
  'class',
  '/hitDie',
  "the class's hit die size, parsed from the printed Hit Points block.",
);
derived(
  'class',
  '/primaryAbilities',
  'a list of primary-ability names, parsed from the Multiclassing prerequisites listing (best-effort enrichment).',
);
derived(
  'class',
  '/proficiencyNotes',
  'structured (field, text) proficiency-restriction notes.',
);
prose(
  'class',
  '/proficiencyNotes/*/text',
  'a proficiency-restriction clause (e.g. the Druid metal-armor restriction) lifted out of the normalized token, quoted verbatim.',
);
derived(
  'class',
  '/progression',
  "the class's level-by-level advancement table, transcribed from the printed class progression table.",
);
derived(
  'class',
  '/progressionTableRef',
  "a `table:` record-key reference to the class's printed progression table, not source text.",
);
derived(
  'class',
  '/savingThrowProficiencies',
  'a list of saving-throw ability names, parsed from the printed proficiencies block.',
);
derived(
  'class',
  '/skillChoices',
  'the structured skill-choice grant (choose/from/any), parsed from the printed proficiencies block.',
);
prose(
  'class',
  '/skillChoices/*/text',
  'the verbatim printed skill-choice clause.',
);
derived(
  'class',
  '/spellPreparation',
  "the class's machine-readable spell-preparation formula, deterministically derived from the class's own spellcasting rules text.",
);
derived(
  'class',
  '/spellPreparation/sourceText',
  "a curated composition of the class's printed spell-preparation and spellcasting-ability text (creationFacts.ts): SRD sentences, or the leading clause of an SRD sentence ended at a period, joined across separate subsections, so the whole is not one verbatim quotation.",
);
derived(
  'class',
  '/spellcastingAbility',
  "the class's spellcasting ability name, parsed from its spellcasting rules text.",
);
derived(
  'class',
  '/startingEquipment',
  "the class's structured starting-equipment grants, transcribed from the printed Equipment clause.",
);
prose(
  'class',
  '/startingEquipment/text',
  'the printed starting-equipment paragraph, quoted verbatim.',
);
prose(
  'class',
  '/startingEquipment/entries/*/text',
  'a printed starting-equipment line/option, quoted verbatim.',
);
prose(
  'class',
  '/startingEquipment/entries/*/sourceText',
  'the verbatim printed starting-equipment clause for this entry, kept alongside its structured grants.',
);
prose(
  'class',
  '/startingEquipment/entries/*/options/*/text',
  'a printed starting-equipment option line, quoted verbatim.',
);
derived(
  'class',
  '/toolProficiencies',
  'a list of tool names, parsed from the printed proficiencies block.',
);
derived(
  'class',
  '/toolProficiencyChoices',
  'the structured tool-choice grant (choose/from), parsed from the printed proficiencies block.',
);
prose(
  'class',
  '/toolProficiencyChoices/*/text',
  'the verbatim printed tool-choice clause.',
);
derived(
  'class',
  '/weaponProficiencies',
  'a list of weapon-category proficiencies, parsed from the printed proficiencies block.',
);

// ---------------------------------------------------------------------------
// condition — the 15 SRD conditions (parseConditions.ts / conditionMechanics.ts)
// ---------------------------------------------------------------------------
prose(
  'condition',
  '/description',
  "the condition's printed body quoted verbatim: its intro prose, or its single printed bullet (a lone leading bullet glyph is a layout marker, not text). Conditions whose description joins several printed bullets, or is spliced around a printed table, are declared source-derived by generated record-scoped declarations.",
);
prose(
  'condition',
  '/effects',
  'the printed bullet-point effect list, quoted verbatim per bullet.',
);
derived(
  'condition',
  '/levels',
  "the condition's exhaustion-style level table structure (level numbers).",
);
prose(
  'condition',
  '/levels/*/effect',
  'a printed per-level effect line, quoted verbatim.',
);
mechanicsSubtree('condition', '/mechanics', 'condition.mechanics');

// ---------------------------------------------------------------------------
// creature — monsters + Appendix MM-A/MM-B (parseCreatures.ts)
// ---------------------------------------------------------------------------
derived(
  'creature',
  '/abilityScores',
  'the six ability-score numbers, parsed from the printed ability table.',
);
namedEntry('creature', '/actions');
namedEntry('creature', '/reactions');
namedEntry('creature', '/traits');
prose(
  'creature',
  '/legendaryActions/description',
  "the legendary actions section's intro paragraph, quoted verbatim.",
);
namedEntry('creature', '/legendaryActions/entries');
derived(
  'creature',
  '/legendaryActions/budget',
  "the legendary-action count, read from the printed 'can take N legendary actions' sentence of the intro paragraph.",
);
derived(
  'creature',
  '/legendaryActions/timing',
  "the printed 'only at the end of another creature's turn' timing sentence, when present.",
);
derived(
  'creature',
  '/legendaryActions/regain',
  "the printed 'regains spent legendary actions at the start of its turn' sentence, when present.",
);
derived(
  'creature',
  '/legendaryActions/oneAtATime',
  "the printed 'Only one legendary action option can be used at a time' sentence, when present.",
);
derived(
  'creature',
  '/alignment',
  "the creature's alignment, parsed from the stat-block header line.",
);
sourceTextCompanion('creature', '/armorClass', "the creature's armor class");
derived(
  'creature',
  '/armorClass/variants',
  'conditional/alternate AC entries, parsed from the printed AC line parentheticals.',
);
derived(
  'creature',
  '/category',
  "the 'npc' discriminator (Appendix MM-B) — a classification the importer assigns from which appendix a stat block was parsed under, not printed text; absence means 'monster'.",
);
derived(
  'creature',
  '/challengeRating',
  'the challenge rating, parsed from the printed Challenge line.',
);
derived(
  'creature',
  '/conditionImmunities',
  'the condition-immunity list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/damageImmunities',
  'the damage-immunity list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/damageResistances',
  'the damage-resistance list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/damageVulnerabilities',
  'the damage-vulnerability list, parsed from the printed statline label.',
);
prose(
  'creature',
  '/description',
  'the trailing flavor paragraph printed after the stat block, quoted verbatim (eshyra-76b7).',
);
derived(
  'creature',
  '/experiencePoints',
  "the creature's XP award, computed from its challenge rating via the standard CR-to-XP table.",
);
derived(
  'creature',
  '/familyPath',
  'the heading-only taxonomy path (e.g. ["Dragons","Chromatic Dragons","Black Dragons"]) this creature was grouped under, per the README\'s own "source-derived" terminology (eshyra-4a7.10.2).',
);
derived(
  'creature',
  '/hitPoints',
  "the creature's average hit points and printed dice formula, parsed from the printed Hit Points line.",
);
derived(
  'creature',
  '/hover',
  'the boolean \'hovers\' flag, parsed from the printed "(hover)" annotation on the Speed line.',
);
derived(
  'creature',
  '/languages',
  'the languages list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/savingThrows',
  'the saving-throw proficiency list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/senses',
  'the senses list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/size',
  "the creature's size category, parsed from the stat-block header line.",
);
derived(
  'creature',
  '/skills',
  'the skill proficiency list, parsed from the printed statline label.',
);
derived(
  'creature',
  '/speed',
  'the mode->feet speed map, parsed from the printed Speed line.',
);
prose(
  'creature',
  '/speedSourceText',
  'the printed Speed line, quoted verbatim, kept alongside the parsed speed map.',
);
derived(
  'creature',
  '/speedVariants',
  'conditional/alternate speed entries (e.g. a lycanthrope form), parsed from the printed Speed line parentheticals.',
);
derived(
  'creature',
  '/type',
  "the creature's type (and subtype parenthetical), parsed from the stat-block header line.",
);
namedEntry('creature', '/variants');

// ---------------------------------------------------------------------------
// equipment — armor/weapons/gear/tools (parseEquipment.ts / equipmentMechanics.ts)
// ---------------------------------------------------------------------------
derived(
  'equipment',
  '/ac',
  'a shorthand numeric AC value, parsed from the printed armor table row.',
);
derived(
  'equipment',
  '/armorClass',
  "the item's structured AC formula (base/bonus/dexModifier/dexModifierCap), parsed from the printed armor table row.",
);
derived(
  'equipment',
  '/armorType',
  'the armor category (light/medium/heavy/shield), parsed from the printed armor table.',
);
derived(
  'equipment',
  '/capacity',
  'a container capacity value, parsed from the printed Container Capacity table row (not the item description).',
);
derived(
  'equipment',
  '/carryingCapacity',
  'a mount/vehicle carrying-capacity value, parsed from the printed item description.',
);
derived(
  'equipment',
  '/category',
  "the item's equipment category, parsed from its printed table section.",
);
derived(
  'equipment',
  '/contents',
  'the structured line-item contents of an equipment pack, parsed from the printed pack description.',
);
derived(
  'equipment',
  '/cost',
  'the item price, parsed from the printed cost column.',
);
derived(
  'equipment',
  '/damageDie',
  'the weapon damage die, parsed from the printed weapon table row.',
);
derived(
  'equipment',
  '/damageType',
  'the weapon damage type, parsed from the printed weapon table row.',
);
prose(
  'equipment',
  '/description',
  "the item's SRD description prose, quoted verbatim.",
);
derived(
  'equipment',
  '/equipmentGroup',
  'the item\'s structural table grouping (e.g. "Armor", "Weapons"), not narrative prose.',
);
derived(
  'equipment',
  '/properties',
  "the list of weapon/armor property words, parsed from the printed table's Properties column.",
);
derived(
  'equipment',
  '/speed',
  'a mount/vehicle speed value, parsed from the printed item description.',
);
derived(
  'equipment',
  '/stealthDisadvantage',
  'the boolean stealth-disadvantage flag, parsed from the printed armor table.',
);
derived(
  'equipment',
  '/strengthRequirement',
  'the minimum-Strength requirement, parsed from the printed armor table.',
);
// `equipment` had no `/mechanics` key at all until PR #545's Foundation-1
// stage (`applyFoundation1ProcedureProjections`) began emitting bounded
// procedure projections onto `equipment:longsword`. The fail-closed gate
// caught that on integration, which is exactly what it exists to do: a new
// producer output must be classified or the build stops. These are
// compiler-authored executable structure derived from source prose, so they
// take the DECIDED whole-subtree `mechanics` rule the eight other kinds
// already use. A deeper declaration still wins if a future field under
// `/mechanics` needs a different class.
mechanicsSubtree('equipment', '/mechanics', 'equipment.mechanics');
mechanicsSubtree('equipment', '/useProfile', 'equipment.useProfile');
derived(
  'equipment',
  '/weaponCategory',
  'the weapon category (simple/martial), parsed from the printed weapon table.',
);
derived(
  'equipment',
  '/weaponProperties',
  'structured weapon-property facts (e.g. versatile die, thrown/ammunition range), parsed from the printed Properties column.',
);
derived(
  'equipment',
  '/weaponRange',
  'the weapon range category, parsed from the printed weapon table.',
);
derived(
  'equipment',
  '/weight',
  "the item weight, parsed from the printed table's Weight column.",
);

// ---------------------------------------------------------------------------
// feat — Grappler (the one committed SRD feat) (parseFeats.ts)
// ---------------------------------------------------------------------------
prose(
  'feat',
  '/description',
  'the feat description paragraph, quoted verbatim.',
);
prose(
  'feat',
  '/prerequisites',
  'the printed prerequisite line (e.g. "Strength 13 or higher."), quoted verbatim.',
);
mechanicsSubtree('feat', '/mechanics', 'feat.mechanics');

// ---------------------------------------------------------------------------
// feature — class/subclass-granted features (parseFeatures.ts / deriveFeatureChoices.ts)
// ---------------------------------------------------------------------------
prose(
  'feature',
  '/description',
  'the feature description prose, quoted verbatim.',
);
// Sweep (eshyra-o9bd.16.7.2): these two descriptions have an embedded printed
// table span DELETED by classProgression.ts trimEmbeddedTable, with the seam
// whitespace collapsed. The remaining text is source prose with a splice, not
// one contiguous quotation, so it is derived rather than verbatim.
composedDerived(
  'feature',
  '/description',
  ['feature:cleric:destroy-undead', 'feature:druid:wild-shape'],
  'the feature description with its embedded printed table span removed and the seam whitespace collapsed by classProgression.ts trimEmbeddedTable (the table is a separate table record). Source-derived: the text is printed prose spliced around a deleted span, NOT one contiguous verbatim quotation.',
);
namedEntry('feature', '/sections', { mechanics: false });
prose(
  'feature',
  '/optionCatalog',
  'the printed end-of-chapter option-list section the feature body points to — a separately printed source span, kept as one verbatim span apart from /description rather than joined into it (eshyra-o9bd.19.2.1.3.1).',
);
derived(
  'feature',
  '/source',
  'the granting class/subclass record-key, not source text.',
);
derived(
  'feature',
  '/level',
  'the integer grant level, parsed from the class progression table.',
);
derived(
  'feature',
  '/tableRefs',
  'a list of linked `table:` record-key references, not source text.',
);
mechanicsSubtree('feature', '/mechanics', 'feature.mechanics');
// Option-scoped mechanics (Beguiling Influence's typed proficiency grant,
// eshyra-olc5.7.1; Pact of the Chain's spell grant moved off the parent,
// eshyra-o9bd.19.3.1) are compiler projections like every other mechanics
// subtree; without this more specific prefix they would inherit the
// source-derived class of /choices.
mechanicsSubtree(
  'feature',
  '/choices/*/options/*/mechanics',
  'feature.choices[].options[].mechanics',
);
derived(
  'feature',
  '/choices',
  'structured player-choice facts this feature requires (Fighting Style, subclass selection, Metamagic, spell selection, ...), deterministically derived from the class/feature rules text.',
);
projection(
  'feature',
  '/choices/*/prompt',
  'a compiler-authored, human-readable prompt string (deriveFeatureChoices.ts), never a source quote.',
);
prose(
  'feature',
  '/choices/*/options/*/text',
  "a named option's printed descriptive clause (e.g. a Fighting Style option body), quoted verbatim.",
);
// Compiler-COMPOSED option displays (deriveFeatureChoices.ts). These sentences
// are built from printed column headers and cells, not quoted from the source.
composedDerived(
  'feature',
  '/choices/*/options/*/text',
  ['feature:draconic-bloodline:dragon-ancestor'],
  "a composed option display built by deriveFeatureChoices.ts from the printed column headers and cells of the Draconic Ancestry table (SRD p. 44, e.g. 'Dragon: Black; Damage Type: Acid' from the headers 'Dragon'/'Damage Type' and the row 'Black Acid'). Truthful and attributable to that table, NOT verbatim source prose.",
);
composedDerived(
  'feature',
  '/choices/*/options/*/text',
  ['feature:circle-of-the-land:circle-spells'],
  "a composed option display built by deriveFeatureChoices.ts from the printed level/spell rows under one header of the Circle Spells table (SRD p. 22, e.g. 'Druid Level 3rd: hold person, spike growth; ...'). Truthful and attributable to that table, NOT verbatim source prose.",
);
derived(
  'feature',
  '/choices/*/options/*/summonFormExtensions',
  "curated structured summon-form grant (spell + creature refs) for the option; every form name is guarded against the option's own verbatim text and every creature ref against the pack (deriveFeatureChoices.ts), eshyra-olv1.",
);
projection(
  'feature',
  '/choices/*/unsupported',
  "the importer's own diagnostic note about a modeling gap for this choice — commentary about the compiler, not source-derived fact.",
);

// ---------------------------------------------------------------------------
// hazard — traps/diseases/poisons (parseHazards.ts / parseTraps.ts / parseDiseases.ts / parsePoisons.ts)
// ---------------------------------------------------------------------------
derived(
  'hazard',
  '/category',
  "the hazard's category (trap/disease/poison), a classification the importer assigns based on which SRD subsection it was parsed from.",
);
prose(
  'hazard',
  '/description',
  "the hazard's SRD description prose, quoted verbatim.",
);
derived(
  'hazard',
  '/poisonType',
  'the poison-delivery category, parsed from the printed poison description.',
);
derived(
  'hazard',
  '/price',
  'the poison price, parsed from the printed poison table/description.',
);
derived(
  'hazard',
  '/trapType',
  'the trap category (mechanical/magic), parsed from the printed trap description.',
);
mechanicsSubtree('hazard', '/mechanics', 'hazard.mechanics');
// Printed sub-traps of one record (eshyra-o9bd.19.3.1.1, O2): each variant's
// name and text are literal source spans; its mechanics are the compiler's
// projection of that span alone.
namedEntry('hazard', '/variants');
// Sphere of Annihilation trap (eshyra-o9bd.19.4.4.1, opus:F-23): a typed
// reference to the magic item it is "otherwise identical" to, with the two
// verbatim sentences that print it, plus the unnamed optional enchantment.
derived(
  'hazard',
  '/identicalToRef',
  'the magic-item record key named by the printed "otherwise identical to a normal ..." sentence (a reference, not a copy of the item).',
);
prose(
  'hazard',
  '/identicalToText',
  'the two contiguous printed sentences that state the revealing check and the item the trap is otherwise identical to, quoted verbatim.',
);
prose(
  'hazard',
  '/versions/*/text',
  'the printed sentences describing an optional version of the trap, quoted verbatim.',
);
derived(
  'hazard',
  '/versions/*/likeSpellRef',
  'the spell record key named by the version\'s printed "otherwise like the ... aspect of the ... spell" sentence, resolved fail-closed against the emitted spells.',
);
derived(
  'hazard',
  '/versions/*/likeSpellAspect',
  'the spell aspect word printed in the version\'s "like the ... aspect" sentence.',
);
mechanicsSubtree(
  'hazard',
  '/versions/*/mechanics',
  'hazard.versions[].mechanics',
);

// ---------------------------------------------------------------------------
// magic-item — the 240 SRD magic items (parseMagicItems.ts / magicItem*.ts)
// ---------------------------------------------------------------------------
derived(
  'magic-item',
  '/attunementRequirement',
  'the structured attunement qualifier (e.g. "by a spellcaster"), parsed from the printed attunement line.',
);
prose(
  'magic-item',
  '/description',
  "the item's SRD description prose, quoted verbatim.",
);
mechanicsSubtree(
  'magic-item',
  '/executionReadiness',
  'magic-item.executionReadiness',
);
derived(
  'magic-item',
  '/itemType',
  "the item's equipment-category classification, parsed from its printed type line.",
);
mechanicsSubtree('magic-item', '/mechanics', 'magic-item.mechanics');
derived(
  'magic-item',
  '/rarity',
  'the item rarity, parsed from the printed type line.',
);
derived(
  'magic-item',
  '/requiresAttunement',
  'the boolean attunement flag, parsed from the printed type line.',
);
derived(
  'magic-item',
  '/statBlockRefs',
  'a list of linked `stat-block:` record-key references, not source text.',
);
derived(
  'magic-item',
  '/tableRefs',
  'a list of linked `table:` record-key references, not source text.',
);
namedEntry('magic-item', '/variants');
// Compiler-COMPOSED variant sentences (parseMagicItems.ts). Built from printed
// table headings and cells, not quoted from the source.
composedDerived(
  'magic-item',
  '/variants/*/text',
  ['magic-item:elemental-gem'],
  "a composed variant sentence built by parseMagicItems.ts from the printed 'Gem / Summoned Elemental' headings and 'Blue sapphire / Air elemental' rows (SRD p. 220). Truthful and attributable, NOT verbatim source prose.",
);
composedDerived(
  'magic-item',
  '/variants/*/text',
  ['magic-item:horn-of-valhalla'],
  "a composed variant sentence built by parseMagicItems.ts from the printed table cells under separate headings (SRD p. 226), e.g. 'Berserkers Summoned: 2d4 + 2. Requirement: None.'. Truthful and attributable, NOT verbatim source prose.",
);
composedDerived(
  'magic-item',
  '/variants/*/text',
  ['magic-item:bag-of-tricks'],
  "a composed variant display built by parseMagicItems.ts from the separate numbered Creature tables (SRD pp. 210-211), e.g. 'd8 creatures: 1 Weasel; 2 Giant rat; ...'. Truthful and attributable, NOT verbatim source prose.",
);
derived(
  'magic-item',
  '/variants/*/rarity',
  "a variant's own rarity, parsed from its printed type line.",
);
derived(
  'magic-item',
  '/variants/*/id',
  'a stable variant identifier, not source text.',
);

// ---------------------------------------------------------------------------
// rule — general rules text (parseRules.ts)
// ---------------------------------------------------------------------------
prose('rule', '/text', 'the rule body, quoted verbatim.');
// The modifier census (eshyra-o5pb.4.10, R1) may address a rule's `text` and
// create `/mechanics/effects` on the rule record; that subtree is the same
// whole-subtree compiler projection every other kind declares.
mechanicsSubtree('rule', '/mechanics', 'rule.mechanics');
derived(
  'rule',
  '/tableRefs',
  'a list of linked `table:` record-key references, not source text.',
);
derived(
  'rule',
  '/bardingTransformation',
  'the Barding cost/weight multipliers, parsed from the printed Barding sentence of this rule.',
);
derived(
  'rule',
  '/skillsByAbility',
  'the ability->skills grouping, parsed from the printed skills-by-ability table.',
);

// ---------------------------------------------------------------------------
// spell — the 319 SRD spells (parseSpells.ts / mechanicsProjections.ts / upcast.ts)
// ---------------------------------------------------------------------------
derived(
  'spell',
  '/castingTime',
  'the printed casting time, parsed from the spell header block.',
);
derived(
  'spell',
  '/classes',
  'the list of class names that can cast this spell, computed from the spell-list appendix.',
);
prose(
  'spell',
  '/componentMaterials',
  'the printed material-component parenthetical clause, quoted verbatim.',
);
derived(
  'spell',
  '/components',
  'the V/S/M component-letter list, parsed from the spell header block.',
);
prose(
  'spell',
  '/description',
  'the spell description prose, quoted verbatim (E5).',
);
derived(
  'spell',
  '/duration',
  'the printed spell duration, parsed from the spell header block.',
);
prose(
  'spell',
  '/higherLevels',
  'the "At Higher Levels" paragraph, quoted verbatim (E5).',
);
derived(
  'spell',
  '/level',
  'the spell level, parsed from the spell header block.',
);
mechanicsSubtree('spell', '/mechanics', 'spell.mechanics');
derived(
  'spell',
  '/range',
  'the printed spell range, parsed from the spell header block.',
);
derived(
  'spell',
  '/ritual',
  'the boolean ritual flag, parsed from the spell header block.',
);
derived(
  'spell',
  '/scalingSourceKind',
  "a classification of where this spell's cantrip/slot scaling text lives, not source text itself.",
);
prose(
  'spell',
  '/scalingSourceText',
  "the printed scaling clause this spell's scaling was derived from, quoted verbatim.",
);
derived(
  'spell',
  '/school',
  'the spell school, parsed from the spell header block.',
);
derived(
  'spell',
  '/tableRefs',
  'a list of linked `table:` record-key references, not source text.',
);
mechanicsSubtree('spell', '/upcast', 'spell.upcast');

// ---------------------------------------------------------------------------
// stat-block — abbreviated inline combat stat blocks (parseStatBlocks.ts / eshyra-4a7.4)
// ---------------------------------------------------------------------------
derived(
  'stat-block',
  '/abilityScores',
  'the six ability-score numbers, parsed from the printed inline block.',
);
namedEntry('stat-block', '/actions');
namedEntry('stat-block', '/traits');
derived(
  'stat-block',
  '/alignment',
  'the alignment, parsed from the printed inline block header.',
);
derived(
  'stat-block',
  '/armorClass',
  'the AC value, parsed from the printed inline block (permissive shape; may be textual — eshyra-4a7.4).',
);
derived(
  'stat-block',
  '/challengeRating',
  'the challenge rating, parsed from the printed inline block, when present.',
);
derived(
  'stat-block',
  '/conditionImmunities',
  'the condition-immunity list, parsed from the printed inline block.',
);
derived(
  'stat-block',
  '/damageImmunities',
  'the damage-immunity list, parsed from the printed inline block.',
);
derived(
  'stat-block',
  '/experiencePoints',
  'the XP award, computed from the challenge rating when present.',
);
derived(
  'stat-block',
  '/hitPoints',
  'the hit-point value/formula, parsed from the printed inline block.',
);
prose(
  'stat-block',
  '/hitPoints/special',
  'a derived/textual HP amount the source prints in place of a number+formula (e.g. "half the hit point maximum of its summoner"), quoted verbatim because it could not be reduced to a structured value.',
);
derived(
  'stat-block',
  '/inlineSource',
  'the containing-item + page pointer recording where this inline block is printed — a structural locator, not narrative prose.',
);
derived(
  'stat-block',
  '/languages',
  'the languages list, parsed from the printed inline block.',
);
derived(
  'stat-block',
  '/senses',
  'the senses list, parsed from the printed inline block.',
);
derived(
  'stat-block',
  '/size',
  'the size category, parsed from the printed inline block header.',
);
derived(
  'stat-block',
  '/speed',
  'the mode->feet speed map, parsed from the printed inline block.',
);
derived(
  'stat-block',
  '/type',
  'the creature type, parsed from the printed inline block header.',
);

// ---------------------------------------------------------------------------
// subclass — Champion, Life domain, School of Evocation, ... (parseSubclasses.ts)
// ---------------------------------------------------------------------------
prose(
  'subclass',
  '/description',
  'the subclass intro paragraph, quoted verbatim.',
);
derived(
  'subclass',
  '/features',
  "a list of this subclass's granted `feature:` record-key references, not source text.",
);
derived(
  'subclass',
  '/featuresByLevel',
  "the level-grouped feature-grant projection (one row per grant level), computed from the granted features' own levels — a derived index, not new source text.",
);
derived(
  'subclass',
  '/parentClass',
  'the parent base `class` record-key, not source text.',
);
namedEntry('subclass', '/sections', { mechanics: false });
derived(
  'subclass',
  '/spellTableRefs',
  'a list of linked `table:` record-key references, not source text.',
);

// ---------------------------------------------------------------------------
// table — extracted SRD tables (parseDocumentTables.ts / tableProjections.ts)
// ---------------------------------------------------------------------------
prose(
  'table',
  '/columns',
  'the printed column header labels, quoted verbatim.',
);
// Expanded labels constructed by parseTables.ts (travel pace). The spanning
// header 'Distance Traveled per . . .' and its subheaders 'Minute'/'Hour'/'Day'
// are printed separately (SRD p. 84); the full labels are composed. The whole
// `/columns` array is derived for this one record because pointers carry no
// per-index scope; 'Pace' and 'Effect' are printed verbatim but are not split out.
composedDerived(
  'table',
  '/columns',
  ['table:travel-pace'],
  "column labels 'Distance per Minute'/'Distance per Hour'/'Distance per Day' composed by parseTables.ts from the spanning header 'Distance Traveled per . . .' and the subheaders 'Minute'/'Hour'/'Day' (SRD p. 84). The array is derived as a whole, so the printed 'Pace' and 'Effect' labels in it are not claimed as verbatim here. Truthful and attributable, NOT verbatim source prose.",
);
// The modifier census (eshyra-o5pb.4.10, R1) may bind a row to one table cell
// (`proseAt: /rows/N/C`) and create `/mechanics/effects` on the table record.
mechanicsSubtree('table', '/mechanics', 'table.mechanics');
prose(
  'table',
  '/legend',
  'printed footnote/legend text accompanying the table, quoted verbatim.',
);
prose(
  'table',
  '/rows',
  "the table's raw cells, reproduced verbatim from the source table (as opposed to `projection`, the compiler's structured reading of them).",
);
// Grouped cost tables (parseTables.ts foldGroupedItemName): every sub-item row
// is a group header folded with its member name, e.g. 'Inn stay, squalid (per
// day)' from the printed header 'Inn stay (per day)' and row 'Squalid'
// (SRD p. 74). The `/rows` array is derived as a whole for these two records;
// the few ungrouped rows in them are printed cells but cannot be split out from
// the array because pointers carry no per-row scope.
composedDerived(
  'table',
  '/rows',
  ['table:food-drink-and-lodging', 'table:services'],
  "row labels folded by parseTables.ts from printed group headers ('Inn stay (per day)', 'Coach cab') and sub-item rows ('Squalid', 'Within a city') (SRD pp. 73-74). Truthful and attributable, NOT verbatim source prose.",
);
mechanicsSubtree('table', '/projection', 'table.projection');

export const DND5E_FIELD_PROVENANCE_DECLARATIONS: readonly FieldProvenanceDeclaration[] =
  decls;

/**
 * Record-scoped `source-derived` declarations for prose fields whose embedded
 * table removal spliced the remaining text (eshyra-o9bd.16.7.5, S2). The
 * producer (`stripEmbeddedTableProseReporting`) reports exactly which
 * (record, field) pairs it spliced; nothing here is hand-listed. Grouped per
 * (kind, pointer) so each scoped declaration names the records it covers.
 */
export function deriveEmbeddedTableSpliceDeclarations(
  splices: readonly {
    readonly kind: RulesRecordKind;
    readonly pointer: string;
    readonly recordKey: string;
    readonly cause?: SpliceCause;
  }[],
  existing: readonly FieldProvenanceDeclaration[] = DND5E_FIELD_PROVENANCE_DECLARATIONS,
): readonly FieldProvenanceDeclaration[] {
  // (kind, pointer, record) -> the distinct causes the producers reported.
  const causesByRecord = new Map<
    string,
    {
      kind: RulesRecordKind;
      pointer: string;
      recordKey: string;
      causes: Set<SpliceCause>;
    }
  >();
  for (const splice of splices) {
    // A record a hand declaration already scopes (classProgression's
    // trimEmbeddedTable path) keeps that declaration.
    const alreadyScoped = existing.some(
      (decl) =>
        decl.kind === splice.kind &&
        decl.pointerPrefix === splice.pointer &&
        decl.class === 'source-derived' &&
        decl.recordKeys?.includes(splice.recordKey) === true,
    );
    if (alreadyScoped) continue;
    const id = `${splice.kind}\u0000${splice.pointer}\u0000${splice.recordKey}`;
    const entry = causesByRecord.get(id) ?? {
      kind: splice.kind,
      pointer: splice.pointer,
      recordKey: splice.recordKey,
      causes: new Set<SpliceCause>(),
    };
    entry.causes.add(splice.cause ?? 'table-strip');
    causesByRecord.set(id, entry);
  }
  // Group records that share (kind, pointer, cause set): one scoped
  // declaration each, with a reason that names exactly those causes. Two
  // scoped declarations on one (kind, pointer) cover disjoint record sets.
  const groups = new Map<
    string,
    {
      kind: RulesRecordKind;
      pointer: string;
      causes: SpliceCause[];
      keys: Set<string>;
    }
  >();
  for (const entry of causesByRecord.values()) {
    const causes = SPLICE_CAUSE_ORDER.filter((cause) =>
      entry.causes.has(cause),
    );
    const id = `${entry.kind}\u0000${entry.pointer}\u0000${causes.join('+')}`;
    const group = groups.get(id) ?? {
      kind: entry.kind,
      pointer: entry.pointer,
      causes,
      keys: new Set<string>(),
    };
    group.keys.add(entry.recordKey);
    groups.set(id, group);
  }
  return [...groups.values()].map((group) => ({
    kind: group.kind,
    pointerPrefix: group.pointer,
    class: 'source-derived' as const,
    reason: group.causes.map((cause) => SPLICE_CAUSE_REASONS[cause]).join(' '),
    recordKeys: [...group.keys].sort(),
  }));
}

type SpliceCause = 'table-strip' | 'interior-removal' | 'bullet-join';

const SPLICE_CAUSE_ORDER: readonly SpliceCause[] = [
  'table-strip',
  'interior-removal',
  'bullet-join',
];

/** Reasons for the generated declarations. Reported by producers, not hand-listed. */
const SPLICE_CAUSE_REASONS: Readonly<Record<SpliceCause, string>> = {
  'table-strip':
    'the prose with an embedded printed table span removed from the middle of the text and the seam whitespace collapsed by stripEmbeddedTableProse.ts (the table is a separate table record). Reported by the producer, not hand-listed. Source-derived: printed prose spliced around a deleted span, NOT one contiguous verbatim quotation.',
  'interior-removal':
    'the prose with printed table rows or list items removed from the middle of the text by the record producer (the removed content is carried by a separate table record or structured fields). Reported by the producer, not hand-listed. Source-derived: printed prose spliced around the removed region, NOT one contiguous verbatim quotation.',
  'bullet-join':
    'the printed bullet items joined into running text with their bullet glyphs removed by the record producer. Reported by the producer, not hand-listed. Source-derived: printed items re-flowed without their list markers, NOT one contiguous verbatim quotation.',
};

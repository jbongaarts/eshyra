/**
 * Default-on coverage and audit tests for the committed D&D 5e SRD 5.1
 * rules-pack at `packages/core/data/rules-packs/rules__dnd5e-srd-5.1/`.
 *
 * These tests operate on the COMMITTED pack on disk — not on importer output.
 * Per the 0m9.6 design, the importer is treated as a one-shot construction
 * tool. Continuously re-running it on every PR is the path-gated
 * `verify:dnd5e-srd-pack` job's responsibility, not vitest's.
 *
 * What this file guards:
 *   - The committed pack still loads and validates.
 *   - Per-kind counts match the canonical full-pack baseline literal
 *     (loreweaver-1pw replaced the two-record seed pack with the importer's
 *     full deterministic output from the vendored SRD 5.1 PDF).
 *   - Key shape is consistent and unique.
 *   - A representative stable key from every kind is present.
 *   - The generic `auditPack` heuristic surfaces no suspicious records, and the
 *     set of partially-populated optional data fields matches an explicitly
 *     reviewed baseline (these are genuinely-optional SRD fields — e.g. a spell
 *     `ritual` flag or an ancestry `subraces` list — present on some records of
 *     a kind and absent on others, not parser drift).
 *   - The pack's license/source manifest aligns with the vendored source
 *     manifest at `packages/core/sources/dnd5e-srd-5.1/manifest.json`.
 *
 * Out of scope (see bead notes):
 *   - Exact creature name-set validation → `loreweaver-0m9.5.14`.
 *   - Pathfinder coverage → `loreweaver-0m9.9`.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EXPECTED_SRD_5_1_CREATURE_NAMES,
  EXPECTED_SRD_5_1_DISEASE_NAMES,
  EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES,
  EXPECTED_SRD_5_1_NPC_NAMES,
  EXPECTED_SRD_5_1_POISON_NAMES,
  EXPECTED_SRD_5_1_RULE_KEYS,
  EXPECTED_SRD_5_1_TABLE_NAMES,
  MIN_EXPECTED_SRD_5_1_CREATURES,
  MIN_EXPECTED_SRD_5_1_MAGIC_ITEMS,
} from '../scripts/importers/dnd5e-srd-5.1/index.js';
import {
  auditPack,
  auditSrdStructure,
  loadRulesPackFromDirectory,
  SRD_5_1_RULE_DUPLICATE_CANONICAL_OWNERS,
  SRD_5_1_STANDALONE_TABLES,
  SRD_5_1_TABLE_ADDITIONAL_REFERRERS,
  validateRulesPack,
} from '../src/internal.js';

const PACK_DIR = join(
  process.cwd(),
  'packages/core/data/rules-packs/rules__dnd5e-srd-5.1',
);

const SOURCE_MANIFEST_PATH = join(
  process.cwd(),
  'packages/core/sources/dnd5e-srd-5.1/manifest.json',
);

interface SrdSourceManifest {
  readonly sourceTitle: string;
  readonly sourceVersion: string;
  readonly license: {
    readonly name: string;
    readonly url: string;
  };
  readonly artifact: {
    readonly sourceUrl: string;
    readonly sha256: string;
  };
  readonly attribution: {
    readonly text: string;
  };
}

function readSourceManifest(): SrdSourceManifest {
  return JSON.parse(
    readFileSync(SOURCE_MANIFEST_PATH, 'utf8'),
  ) as SrdSourceManifest;
}

/**
 * Per-kind record-count baseline for the committed canonical pack at
 * `packages/core/data/rules-packs/rules__dnd5e-srd-5.1/`. These are the exact
 * per-kind counts the deterministic importer produces from the vendored
 * SRD 5.1 PDF (loreweaver-1pw); `npm run verify:dnd5e-srd-pack` proves the
 * committed pack equals importer output byte-for-byte.
 *
 * The match is exact: the test fails if a kind appears or disappears, or any
 * count drifts. That's the regression-guard intent — accidental edits to the
 * committed pack, or an importer/parser change that silently alters coverage,
 * do not slip through unnoticed. An intentional coverage change updates this
 * literal (and re-runs the verify command) as part of that change.
 */
const EXPECTED_COUNTS_BY_KIND: Readonly<Record<string, number>> = {
  action: 10,
  ancestry: 13,
  // The lone SRD 5.1 Backgrounds-chapter entry, Acolyte (eshyra-0m9.17), with
  // structured grant fields and the nested Shelter of the Faithful feature.
  // Its four suggested-characteristics roll tables are `table` records and the
  // chapter-intro sections are `rule` records (counted below).
  background: 1,
  class: 12,
  condition: 15,
  // 296 Monsters/Appendix MM-A creatures + 21 Appendix MM-B NPC stat blocks,
  // all under the `creature` kind; NPCs carry data.category='npc'
  // (loreweaver-bn0). The two coverage sets are validated independently below.
  creature: 317,
  equipment: 219,
  feat: 1,
  // 148 -> 165 (eshyra-0m9.13): the feature-heading boundary fix recovered 17
  // class/subclass features previously swallowed into the preceding feature's
  // body because their heading or grant lead-in went undetected. Each is a real
  // SRD 5.1 feature heading:
  //   curly apostrophe (U+2019) headings — feature:circle-of-the-land:lands-stride
  //   (6th), :natures-ward (10th), :natures-sanctuary (14th);
  //   feature:hunter:hunters-prey (3rd), :superior-hunters-defense (15th);
  //   feature:the-fiend:dark-ones-blessing (1st), :dark-ones-own-luck (6th);
  //   feature:thief:thiefs-reflexes (17th); feature:ranger:lands-stride (8th).
  //   colon heading — feature:life-domain:channel-divinity-preserve-life (2nd).
  //   "Also starting at …" lead-in — feature:life-domain:disciple-of-life (1st);
  //   feature:college-of-lore:cutting-words (3rd, "Also at 3rd level").
  //   "By Nth level …" lead-in — feature:thief:use-magic-device (13th);
  //   feature:rogue:reliable-talent (11th), :slippery-mind (15th).
  //   second-sentence / enumerated grant clause — feature:circle-of-the-land:
  //   circle-spells (3rd, "At 3rd, 5th, 7th, and 9th level"); feature:
  //   draconic-bloodline:draconic-resilience (1st, "At 1st level" after an
  //   intro sentence).
  // 165 -> 167 (eshyra-0m9.14): the progression-table row-stitching fix merges
  // feature cells that wrap across two extracted lines back onto their row
  // before feature detection. Two SRD 5.1 base-class features whose ONLY grant
  // cell wrapped were previously truncated in the table and so swallowed into
  // the preceding feature's body; they are now emitted as their own records:
  //   feature:sorcerer:sorcerous-origin (1st; "Spellcasting, Sorcerous" + wrap
  //   "Origin") and feature:warlock:pact-magic (1st; "Otherworldly Patron, Pact"
  //   + wrap "Magic"). The same fix also corrects two existing records in place
  //   (no count change): feature:fighter:indomitable is renamed from the bogus
  //   feature:fighter:indomitable-three-uses (the wrapped 17th-level repeated-use
  //   cell was mistaken for the canonical heading), and the earliest-grant levels
  //   of feature:druid:ability-score-improvement (12 -> 4) and
  //   feature:bard:magical-secrets (14 -> 10) now come from their wrapped first
  //   grant rows rather than a later un-wrapped row.
  // 167 -> 169 (eshyra-tzl): two subclass features whose grant level is stated
  // by a subclass-entry lead-in the parser did not recognize are now emitted at
  // their 3rd-level grant. Each lead-in occurs exactly once in the SRD 5.1
  // Classes chapter:
  //   feature:college-of-lore:bonus-proficiencies (3rd, "When you join the
  //   College of Lore at 3rd level …") and feature:oath-of-devotion:channel-
  //   divinity (3rd, "When you take this oath at 3rd level …", carrying the
  //   Sacred Weapon and Turn the Unholy options). Emitting the latter is
  //   consistent with the existing Channel Divinity feature precedent
  //   (feature:cleric:channel-divinity, feature:life-domain:channel-divinity-
  //   preserve-life). The subclass blurbs are produced by parseSubclasses and
  //   are unchanged.
  // 169 -> 183 (eshyra-7tc + eshyra-ai9): the Classes slice begins AFTER the
  // "Barbarian" chapter heading (it is the `classes` section-anchor start
  // boundary, excluded from the slice), so parseFeatures opened no class context
  // for the Barbarian body and dropped every Barbarian base-class feature.
  // parseFeatures now opens implicit Barbarian class context at the start of the
  // slice (mirroring parseSubclasses' `currentParent = 'Barbarian'` default),
  // recovering all 14 SRD 5.1 Barbarian base features: feature:barbarian:rage
  // (1), :unarmored-defense (1), :reckless-attack (2), :danger-sense (2),
  // :primal-path (3), :ability-score-improvement (4), :extra-attack (5),
  // :fast-movement (5), :feral-instinct (7), :brutal-critical (9),
  // :relentless-rage (11), :persistent-rage (15), :indomitable-might (18),
  // :primal-champion (20). Unarmored Defense (1st) required a second fix
  // (eshyra-ai9): the Barbarian table is the only SRD 5.1 class table whose
  // Features column is followed by numeric columns (Rages, Rage Damage), so its
  // 1st-level row extracts with those numerics interleaved before the wrapped
  // cell remainder ("1st +2 Rage, 2 +2" | "Unarmored" | "Defense"). Row-stitching
  // now strips the trailing numeric columns before joining the continuation,
  // reuniting the cell as "Rage, Unarmored Defense"; both Rage and Unarmored
  // Defense emit at level 1 with source-bounded descriptions (Rage's body no
  // longer absorbs the Unarmored Defense heading/body).
  // 183 -> 184 (eshyra-o9bd.2/.3): Rogue's Thieves' Cant, previously swallowed
  // into feature:rogue:sneak-attack's description, is split into its own
  // feature:rogue:thieves-cant record so the level-1 progression grants both.
  // 184 -> 179 (eshyra-o9bd.19.2.2.4): the feature parser's class-grantor
  // prose-lead-in fallback no longer promotes a class feature's own printed
  // subheading to its own record. The 5 parser-artifact records
  // feature:{cleric,druid,sorcerer,wizard}:cantrips and
  // feature:wizard:spellbook are retired; their printed text now lives as
  // `data.sections` on the owning feature:<class>:spellcasting / :pact-magic
  // record (all 8 caster classes gain `data.sections` uniformly, whether or
  // not they previously had an artifact record).
  feature: 179,
  // 8 sample traps (loreweaver-hvp) + 3 sample diseases + 14 sample poisons
  // (loreweaver-6ra) all emit under the `hazard` kind; SRD 5.1 has no
  // environmental hazards. All three gamemastering sub-families carry
  // `data.category`; traps additionally carry a `trapType` discriminator.
  hazard: 25,
  // 239 Magic Items A-Z entries plus Orb of Dragonkind from the Artifacts
  // subsection. Figurine of Wondrous Power is no longer swallowed by Feather
  // Token (eshyra-4a7.8).
  'magic-item': 240,
  // Nesting-aware core-rules parse: one rule per heading across the Using
  // Ability Scores, Adventuring, and Combat chapters (loreweaver-yli, 127),
  // plus 34 general Spellcasting rules, five Madness/Objects rules, five
  // Classes-chapter callout rules, the Spellcasting Services prose rule
  // (eshyra-0m9.19), the 18 "Beyond 1st Level" chapter rules — the
  // chapter-intro advancement prose plus the Multiclassing / Alignment /
  // Languages / Inspiration sections (eshyra-0m9.18) — the 10 "Magic
  // Items" chapter-intro usage rules (the intro paragraph, Attunement,
  // Wearing and Wielding Items, Activating an Item, and their leaves;
  // eshyra-0m9.21), and the 6 general gamemastering "Traps" rules (the
  // chapter-intro prose, Traps in Play, Triggering a Trap, Detecting and
  // Disabling a Trap, Trap Effects, Complex Traps; eshyra-0m9.20), and the
  // 44 Monsters-chapter stat-block interpretation rules (the chapter-intro
  // paragraph, the pp254-260 sections and their leaves, the Legendary
  // Creatures tree, and the three gray callout boxes; eshyra-0m9.22), and the
  // 6 Backgrounds-chapter intro rules (the chapter-intro paragraph plus the
  // five h≈12 intro leaves, three of them parent-qualified to
  // `rule:backgrounds-*` because other slices own their bare titles;
  // eshyra-0m9.17), plus the 16 Races/Equipment prose rules from
  // eshyra-4a7.10.1: eight racial-trait category rules, Getting Into and Out
  // of Armor, six weapon-guidance rules, and Self-Sufficiency, plus the
  // Half-Dragon Template guidance (eshyra-4a7.10.3), plus the eight Magic Items
  // "Sentient Magic Items" construction-guidance rules (eshyra-4a7.10.4): the
  // Sentient Magic Items intro, Creating Sentient Magic Items, Abilities,
  // Communication, Senses, Alignment, Special Purpose, and Conflict (Senses and
  // Alignment parent-qualified because other slices own the bare titles), plus
  // the Appendix MM-B "Customizing NPCs" guidance record (eshyra-4a7.10.6).
  // 282 -> 296 (eshyra-4a7.10.5): the Appendix PH-B pantheon prose (the
  // appendix intro and four pantheon sections, 5) and the Appendix PH-C planes
  // prose (the appendix intro, two sections, and seven planar subsections
  // including the two parent-qualified "Outer Planes" tiers, 9).
  // 296 -> 297 (eshyra-76b7): the Appendix MM-A intro prose
  // (rule:appendix-mm-a-miscellaneous-creatures), captured as its own rule
  // instead of bleeding into the preceding creature's last action.
  // 297 -> 299 (eshyra-bw95): the two substantive core-rules Variant sections.
  // 299 -> 314 (eshyra-7qit): Equipment/Expenses guidance plus Diseases and
  // Poisons intro/sample guidance.
  // 314 -> 326 (eshyra-g9im / eshyra-i2v4): chapter/appendix intro prose
  // recovered from header-less slice leads — rule:using-ability-scores (p76),
  // rule:feats (p75), rule:conditions (p358), and
  // rule:appendix-mm-b-nonplayer-characters (p395) — plus the eight
  // subclass-category overview paragraphs (Martial Archetypes, Monastic
  // Traditions, Sacred Oaths, Ranger Archetypes, Roguish Archetypes, Sorcerous
  // Origins, Otherworldly Patrons, Arcane Traditions; p25-p54), each previously
  // dropped as `ignored:document-structure`.
  // 326 -> 328 (eshyra-45fw): the short prose-bearing "Magic Items A-Z" and
  // "Sample Traps" group intros now emit as standalone source-bounded rules.
  // 328 -> 329 (eshyra-lo1o): the source-region ledger exposed the
  // Spellcasting chapter intro as previously unrepresented prose.
  // 329 -> 335: the ledger follow-up represents prose under armor category
  // headings, subclass spell-table intro headings, and Adventuring Gear.
  // 335 -> 325 (eshyra-t8gw.1): retired the ten "Actions in Combat"
  // standard-action `rule:*` records (Attack, Cast a Spell, Dash, Disengage,
  // Dodge, Help, Hide, Ready, Search, Use an Object) as pure duplicates of
  // the `action:*` records of the same printed heading; `action` count above
  // is unchanged (those ten records already existed).
  // Validated exactly against EXPECTED_SRD_5_1_RULE_KEYS.
  rule: 325,
  spell: 319,
  // Avatar of Death (Deck of Many Things, p218) and Giant Fly (Figurine of
  // Wondrous Power, p222): abbreviated combat stat blocks defined inline under a
  // magic item, emitted under the dedicated `stat-block` kind so the strict
  // `creature` schema stays untouched (eshyra-4a7.4). Validated exactly against
  // EXPECTED_SRD_5_1_STAT_BLOCK_NAMES.
  'stat-block': 2,
  subclass: 12,
  // Difficulty Classes, two trap tables, three Madness tables, two Objects
  // statistics tables (loreweaver-hvp, loreweaver-uuk), the six "Beyond 1st
  // Level" reference tables (Character Advancement, Multiclassing
  // Prerequisites, Multiclassing Proficiencies, Standard Languages, Exotic
  // Languages — eshyra-0m9.23 — and Multiclass Spellcaster: Spell Slots per
  // Spell Level — eshyra-0m9.18), the five money/downtime tables —
  // Standard Exchange Rates, Trade Goods, Lifestyle Expenses,
  // Food/Drink/Lodging, Services (eshyra-0m9.19) — and the four
  // Monsters-chapter reference tables — Size Categories, Hit Dice by Size,
  // Proficiency Bonus by Challenge Rating, Experience Points by Challenge
  // Rating (eshyra-0m9.22) — the four Acolyte suggested-characteristics
  // roll tables (Personality Traits / Ideals / Bonds / Flaws), which
  // parseBackgrounds emits with synthesized "<Background> <Label>s" names
  // because the SRD prints them caption-less (eshyra-0m9.17) — and the two
  // core-rules tables behind excluded captions, Ability Scores and Modifiers
  // and Travel Pace, anchored on their unique column-header rows because
  // both captions repeat in the core-rules slice (eshyra-10t).
  // 29 -> 53 (eshyra-4a7.3): parseDocumentTables adds the 24 document-wide
  // tables located by typography anchors — Draconic Ancestry (p5) and the
  // Sorcerer-chapter copy (p44), The Barbarian progression, Creating Spell
  // Slots, the ten subclass spell tables (Life Domain, seven Circle of the
  // Land terrains, Oath of Devotion, Fiend Expanded), Donning and Doffing
  // Armor, and nine representative magic-item tables (Gray/Rust/Tan Bag of
  // Tricks, Belt/Potion of Giant Strength, Potions of Healing, Bag of Beans,
  // Robe of Useful Items, Wand of Wonder).
  // 53 -> 80 (eshyra-4a7.8): every remaining Magic Items chapter option,
  // variety, card, dice-result, and sentient-item construction table.
  // 80 -> 93 (eshyra-4a7.6): the 11 remaining class progression tables (The
  // Bard … The Wizard) plus the two feature-owned class tables Beast Shapes
  // (Druid Wild Shape) and Destroy Undead (Cleric).
  // 93 -> 102 (eshyra-o4j7): the nine spell-embedded tables from Animate
  // Objects, Confusion, Control Weather (three), Creation, Reincarnate,
  // Scrying, and Teleport.
  // 102 -> 104 (eshyra-4a7.10.3): the Half-Dragon Template color/resistance
  // and size/breath-weapon tables.
  // 104 -> 108 (eshyra-4a7.10.5): the four Appendix PH-B deity tables
  // (Celtic/Greek/Egyptian/Norse Deities), reconstructed by parseDeityTables
  // from the page-interleaved column blocks.
  table: 109,
};

/**
 * One representative stable key per kind that must be present in the committed
 * pack — a coarse spot-check that the parse for each kind produced its expected
 * landmark records. Exact full-set coverage per kind lives in the importer's
 * own coverage gates and per-parser tests, not here.
 */
const EXPECTED_STABLE_KEYS: readonly string[] = [
  'action:dodge',
  'ancestry:elf',
  'ancestry:hill-dwarf',
  // The SRD 5.1 Backgrounds chapter's lone entry (eshyra-0m9.17).
  'background:acolyte',
  'class:wizard',
  'condition:blinded',
  'condition:exhaustion',
  'creature:goblin',
  'creature:aboleth',
  // Appendix MM-B NPC stat blocks (loreweaver-bn0).
  'creature:bandit-captain',
  'creature:berserker',
  'equipment:padded',
  'equipment:longsword',
  'equipment:smiths-tools',
  'feat:grappler',
  'feature:champion:improved-critical',
  'feature:oath-of-devotion:aura-of-devotion',
  'feature:path-of-the-berserker:frenzy',
  'hazard:fire-breathing-statue',
  'hazard:sphere-of-annihilation',
  // Sample diseases + poisons under the `hazard` kind (loreweaver-6ra).
  'hazard:cackle-fever',
  'hazard:assassins-blood',
  'hazard:wyvern-poison',
  'magic-item:adamantine-armor',
  'magic-item:ammunition-1-2-or-3',
  'magic-item:amulet-of-health',
  'magic-item:figurine-of-wondrous-power',
  // Lone "Artifacts"-subsection magic item, parsed from its own slice
  // (eshyra-0m9.16).
  'magic-item:orb-of-dragonkind',
  'rule:cover',
  'rule:death-saving-throws',
  // Spellcasting-rules chapter (loreweaver-3hp): a bare landmark plus one of the
  // cross-slice parent-qualified keys.
  'rule:components',
  'rule:casting-a-spell-range',
  'rule:curing-madness',
  'rule:objects',
  // Equipment-chapter Expenses region: Spellcasting Services prose rule
  // (eshyra-0m9.19).
  'rule:spellcasting-services',
  // Races and Equipment prose recovered by eshyra-4a7.10.1.
  'rule:racial-traits',
  'rule:racial-traits-alignment',
  'rule:getting-into-and-out-of-armor',
  'rule:weapon-properties',
  'rule:self-sufficiency',
  'rule:half-dragon-template',
  // Sentient Magic Items construction guidance (eshyra-4a7.10.4): the intro
  // root rule and a parent-qualified collision title.
  'rule:sentient-magic-items',
  'rule:creating-sentient-magic-items-senses',
  // Gamemastering Traps section general rules (eshyra-0m9.20).
  'rule:traps',
  'rule:complex-traps',
  // Monsters-chapter stat-block interpretation rules (eshyra-0m9.22): the
  // chapter intro, a bare landmark, a chapter-qualified key, and a
  // section-qualified leaf.
  'rule:monsters',
  'rule:legendary-creatures',
  'rule:monsters-alignment',
  'rule:senses-blindsight',
  // Backgrounds-chapter intro rules (eshyra-0m9.17): the chapter intro, a
  // unique-titled leaf, and one of the parent-qualified cross-slice keys.
  'rule:backgrounds',
  'rule:customizing-a-background',
  'rule:backgrounds-proficiencies',
  // Appendix MM-B NPC customization guidance (eshyra-4a7.10.6).
  'rule:customizing-npcs',
  'spell:fire-bolt',
  'spell:wish',
  'subclass:champion',
  'table:difficulty-classes',
  'table:object-hit-points',
  'table:short-term-madness',
  'table:trap-save-dcs-and-attack-bonuses',
  // Monsters-chapter reference tables (eshyra-0m9.22).
  'table:experience-points-by-challenge-rating',
  'table:size-categories',
  'table:half-dragon-breath-weapon',
  'table:half-dragon-damage-resistance',
  // Acolyte suggested-characteristics roll tables (eshyra-0m9.17).
  'table:acolyte-personality-traits',
  'table:acolyte-flaws',
];

/**
 * Reviewed baseline of partially-populated optional `data` fields — fields
 * present on some records of a kind and absent on others. Each entry here was
 * reviewed (loreweaver-1pw) and is a genuinely-optional SRD field, NOT a
 * parser-drift signal:
 *   - ancestry.subraceOf / subraces: only subraces carry `subraceOf`; only
 *     races-with-subraces carry `subraces`.
 *   - creature.category: only the 21 Appendix MM-B NPC stat blocks carry
 *     `category: 'npc'`; the 296 Monsters/Appendix MM-A creatures omit it (its
 *     absence means "monster"; loreweaver-bn0).
 *   - creature.familyPath: the 116 main-chapter creatures under the 33
 *     heading-only taxonomy labels carry source-derived family paths;
 *     standalone monsters, Appendix MM-A creatures, and MM-B NPCs omit it
 *     (eshyra-4a7.10.2).
 *   - creature.{conditionImmunities,damageImmunities,damageResistances,
 *     damageVulnerabilities,savingThrows,skills}: optional keyed stat-block
 *     fields emitted only when the SRD prints that label for the creature
 *     (eshyra-ez6v / eshyra-4a7.5). `senses` and `languages` are fully populated
 *     (all 317 stat blocks carry them), so they are not partial and not listed.
 *   - creature.{traits,actions,reactions,legendaryActions}: optional narrative
 *     body sections emitted only when the creature prints that section
 *     (eshyra-yevt / eshyra-4a7.5).
 *   - creature.variants: only the Giant Rat and Swarm of Insects carry a
 *     "Variant: …" sidebar (eshyra-70xr / eshyra-4a7.5).
 *   - condition.effects: present on all conditions except Exhaustion, whose
 *     mechanics live in its per-level `levels` table.
 *   - condition.levels: only Exhaustion has graded levels.
 *   - equipment.{ac,armorType,stealthDisadvantage,strengthRequirement}: armor-
 *     only fields (13 armor records); strengthRequirement only the 3 heavy
 *     armors that list a Str minimum.
 *   - equipment.{damageDie,damageType,properties}: weapon-only fields (37
 *     weapons); damageDie/damageType absent on the Net, whose damage cell is a
 *     dash, while every weapon carries a (possibly empty) properties list.
 *   - equipment.capacity: Container Capacity, attached to the 13 gear
 *     containers (loreweaver-4zu).
 *   - equipment.{speed,carryingCapacity}: Mounts and Vehicles fields —
 *     `speed` on the 8 mounts + 6 waterborne vehicles (14), `carryingCapacity`
 *     on the 8 mounts only (loreweaver-4zu).
 *   - equipment.description: 108 described equipment records: 101 armor,
 *     weapon, gear, and tool descriptions plus 7 Equipment Pack bundles
 *     (loreweaver-4zu).
 *   - equipment.weight: absent on the 44 records the SRD lists with no weight
 *     cell — the items with a "—" weight (Sling, gaming sets, and many
 *     adventuring-gear/tack rows) plus the 7 packs, 8 mounts, and 6 waterborne
 *     vehicles (priced by speed/capacity, not weight).
 *   - hazard.{poisonType,price,trapType}: the `hazard` kind holds three
 *     gamemastering sub-families (loreweaver-6ra). Every hazard carries
 *     `category` ('trap'/'disease'/'poison'); the 8 traps carry `trapType`; the
 *     14 poisons additionally carry `poisonType` and `price`. Every hazard
 *     record still carries the required `description`.
 *   - magic-item.attunementRequirement: only the 26 items whose category line
 *     restricts attunement by class, ancestry, alignment, or spellcasting carry
 *     this text; all 240 records still carry the boolean `requiresAttunement`.
 *   - magic-item.variants: only Figurine of Wondrous Power carries the nine
 *     named figurine variants.
 *   - stat-block.{traits,actions}: Avatar of Death carries both; Giant Fly is
 *     the abbreviated no-action block.
 *   - spell.componentMaterials: only spells with a material (M) component.
 *   - spell.higherLevels: only spells with an "At Higher Levels" entry.
 *   - spell.ritual: only spells tagged as rituals.
 * The audit reports `0 < missingCount < totalInKind` per field; we pin the
 * compact {kind, field, missingCount, totalInKind} projection so a new
 * partially-populated field (a real drift signal) fails the test, while the
 * long `affectedKeys` lists stay out of the baseline to keep it maintainable.
 */
const EXPECTED_PARTIAL_FIELDS: ReadonlyArray<{
  readonly kind: string;
  readonly field: string;
  readonly missingCount: number;
  readonly totalInKind: number;
}> = [
  // Ancestry creation choices (eshyra-ngcj.5): genuinely optional — only the 5
  // ancestries with a prose-bound build choice (Dragonborn draconic ancestry,
  // Dwarf/Hill Dwarf tool, Half-Elf skills, High Elf cantrip + language) carry
  // it; the other 8 of 13 do not.
  { kind: 'ancestry', field: 'choices', missingCount: 8, totalInKind: 13 },
  { kind: 'ancestry', field: 'subraceOf', missingCount: 9, totalInKind: 13 },
  { kind: 'ancestry', field: 'subraces', missingCount: 9, totalInKind: 13 },
  // Class options modeling (eshyra-4a7.6). progression / progressionTableRef /
  // features / skillChoices / startingEquipment are on all 12 classes
  // (missingCount 0, not listed). Only these vary:
  //   - proficiencyNotes: only the Druid lifts a restriction (metal armor).
  //   - toolProficiencies: present except the Bard/Monk, whose Tools line is a
  //     pure CHOICE, so they carry toolProficiencyChoices instead.
  {
    kind: 'class',
    field: 'proficiencyNotes',
    missingCount: 11,
    totalInKind: 12,
  },
  {
    kind: 'class',
    field: 'spellPreparation',
    missingCount: 4,
    totalInKind: 12,
  },
  {
    kind: 'class',
    field: 'spellcastingAbility',
    missingCount: 4,
    totalInKind: 12,
  },
  {
    kind: 'class',
    field: 'toolProficiencies',
    missingCount: 2,
    totalInKind: 12,
  },
  {
    kind: 'class',
    field: 'toolProficiencyChoices',
    missingCount: 10,
    totalInKind: 12,
  },
  { kind: 'condition', field: 'effects', missingCount: 1, totalInKind: 15 },
  { kind: 'condition', field: 'levels', missingCount: 14, totalInKind: 15 },
  // Creature fields, alphabetical within the kind (matching
  // `summarizeMissingFields`' `[...fieldUnion].sort()`), ordered after
  // `condition` because auditPack sorts the summary by kind:
  //   - category: only the 21 Appendix MM-B NPCs carry data.category='npc';
  //     monsters omit it (loreweaver-bn0).
  //   - familyPath: 116 main Monsters-chapter records are members of the 33
  //     source heading-only family/group labels (eshyra-4a7.10.2).
  //   - keyed defensive/sense fields (eshyra-ez6v): emitted only when the SRD
  //     prints that label. `senses`/`languages` are NOT listed — every one of the
  //     317 stat blocks prints them (missingCount 0).
  //   - narrative sections traits/actions/reactions/legendaryActions
  //     (eshyra-yevt): emitted only when the creature prints that section
  //     (3 have no Actions; 55 no traits; 305 no reactions; 287 no legendary).
  { kind: 'creature', field: 'actions', missingCount: 3, totalInKind: 317 },
  { kind: 'creature', field: 'category', missingCount: 296, totalInKind: 317 },
  {
    kind: 'creature',
    field: 'conditionImmunities',
    missingCount: 229,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'damageImmunities',
    missingCount: 191,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'damageResistances',
    missingCount: 253,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'damageVulnerabilities',
    missingCount: 302,
    totalInKind: 317,
  },
  {
    // Source-derived flavor prose the SRD prints after a stat block (eshyra-76b7).
    // Present on the 47 Appendix MM-A creatures and MM-B NPCs that carry a
    // trailing description; absent (missingCount 270) on the rest, including the
    // Monsters-chapter entries the SRD describes before the stat block.
    kind: 'creature',
    field: 'description',
    missingCount: 270,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'familyPath',
    missingCount: 201,
    totalInKind: 317,
  },
  {
    // Statline semantics (eshyra-o9bd.18.6.3): `hover` is emitted only for the
    // 7 creatures whose Speed line prints "(hover)"; absence means the fly
    // speed (if any) is not a hover.
    kind: 'creature',
    field: 'hover',
    missingCount: 310,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'legendaryActions',
    missingCount: 287,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'reactions',
    missingCount: 305,
    totalInKind: 317,
  },
  {
    kind: 'creature',
    field: 'savingThrows',
    missingCount: 225,
    totalInKind: 317,
  },
  { kind: 'creature', field: 'skills', missingCount: 129, totalInKind: 317 },
  {
    // Statline semantics (eshyra-o9bd.18.6.3): form-conditional speed sets are
    // printed only for the four lycanthropes with a beast/hybrid-form speed
    // parenthetical (Werebear, Wereboar, Weretiger, Werewolf).
    kind: 'creature',
    field: 'speedVariants',
    missingCount: 313,
    totalInKind: 317,
  },
  { kind: 'creature', field: 'traits', missingCount: 55, totalInKind: 317 },
  { kind: 'creature', field: 'variants', missingCount: 315, totalInKind: 317 },
  { kind: 'equipment', field: 'ac', missingCount: 206, totalInKind: 219 },
  // eshyra-rtgi: structured armorClass alongside the verbatim ac string, only
  // on the 13 armor/shield records.
  {
    kind: 'equipment',
    field: 'armorClass',
    missingCount: 206,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'armorType',
    missingCount: 206,
    totalInKind: 219,
  },
  { kind: 'equipment', field: 'capacity', missingCount: 206, totalInKind: 219 },
  {
    kind: 'equipment',
    field: 'carryingCapacity',
    missingCount: 211,
    totalInKind: 219,
  },
  // Typed pack contents (eshyra-ngcj.4): genuinely optional — only the 7
  // equipment packs carry contents; the other 212 equipment records do not.
  {
    kind: 'equipment',
    field: 'contents',
    missingCount: 212,
    totalInKind: 219,
  },
  // eshyra-o9bd.19.2.2.2: the Tools table's Vehicles row prints "*" in its
  // cost cell (a footnote pointer), so it is the one record without a cost.
  { kind: 'equipment', field: 'cost', missingCount: 1, totalInKind: 219 },
  {
    kind: 'equipment',
    field: 'damageDie',
    missingCount: 183,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'damageType',
    missingCount: 183,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'description',
    missingCount: 109,
    totalInKind: 219,
  },
  // eshyra-erf5.3.2: the 41 items in a named SRD equipment group (5 arcane
  // focus + 4 druidic focus + 3 holy symbol + 17 artisan's tools + 2 gaming
  // set + 10 musical instruments) carry equipmentGroup; the other 178 do not.
  {
    kind: 'equipment',
    field: 'equipmentGroup',
    missingCount: 165,
    totalInKind: 219,
  },
  // Foundation 1 models Longsword's mutually exclusive one- and two-handed
  // damage modes as the first bounded equipment procedure. Other equipment
  // records make no procedure-completeness claim.
  {
    kind: 'equipment',
    field: 'mechanics',
    missingCount: 213,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'properties',
    missingCount: 182,
    totalInKind: 219,
  },
  { kind: 'equipment', field: 'speed', missingCount: 205, totalInKind: 219 },
  {
    kind: 'equipment',
    field: 'stealthDisadvantage',
    missingCount: 206,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'strengthRequirement',
    missingCount: 216,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'useProfile',
    missingCount: 184,
    totalInKind: 219,
  },
  // eshyra-erf5.3.1: only the 37 weapon records carry weaponCategory/Range.
  {
    kind: 'equipment',
    field: 'weaponCategory',
    missingCount: 182,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'weaponProperties',
    missingCount: 182,
    totalInKind: 219,
  },
  {
    kind: 'equipment',
    field: 'weaponRange',
    missingCount: 182,
    totalInKind: 219,
  },
  { kind: 'equipment', field: 'weight', missingCount: 45, totalInKind: 219 },
  // Playable choice modeling (eshyra-o9bd.9): granted class features that confer
  // a creation/level-up build choice carry structured `data.choices` (subclass
  // selection, spell/cantrip picks, ASI-vs-feat, Fighting Style, Metamagic,
  // Eldritch Invocations, favored enemy/terrain, Expertise, plus named
  // out-of-scope Channel Divinity markers); the rest confer no player choice and
  // omit it. eshyra-vk23.2 structured the base spell workflows, adding `choices`
  // to feature:paladin:spellcasting (formula-driven daily preparation) and
  // feature:wizard:spellbook (starting contents + growth), so the missing count
  // fell 130 -> 128.
  // 128 -> 124, 184 -> 179 (eshyra-o9bd.19.2.2.4): the 5 retired parser-artifact
  // records drop the population by 5; 4 of them (the class-grantor Cantrips
  // records) had no `choices` and were part of the missing count, so it falls
  // by only 4. The 5th, feature:wizard:spellbook, DID carry `choices`
  // (spellbook-initial/spellbook-growth); those choices move onto
  // feature:wizard:spellcasting (already counted as non-missing), so this
  // field's own missing/total delta is unaffected by that move.
  // 124 -> 120 (eshyra-91o0): four subclass-granted build choices gained
  // structured choices[] (Land Bonus Cantrip, Circle Spells land, Lore Bonus
  // Proficiencies, Dragon Ancestor).
  { kind: 'feature', field: 'choices', missingCount: 120, totalInKind: 179 },
  // First-pass mechanics projections (eshyra-ngcj.6): 74 features with explicit
  // rest-reset resources, critical range, extra attack, advantage/resistance,
  // proficiency, or spell-grant patterns carry `mechanics`; the rest remain
  // prose-backed. eshyra-vk23.1 made `spellGrants` fail-closed: two features
  // (feature:wizard:cantrips, feature:wizard:spell-mastery) whose ONLY projected
  // mechanics was clipped spell-grant prose now carry no `mechanics` block at
  // all, so the missing count rose 108 -> 110. The eshyra-o9bd.18.7.5
  // runtime-effect projection pass (AC formulas, typed proficiency grants,
  // modifiers, resistances/immunities, healing/damage formulas, usage
  // resources) dropped it 110 -> 67, and the review's action-economy /
  // numeric re-audit (bonus actions, reactions, substitutions, resource
  // regains, save-outcome semantics) dropped it 67 -> 49. Foundation 1 adds
  // the previously prose-only Fighting Style option procedure, reducing the
  // missing count to 48. eshyra-o9bd.19.2.1.3.1 splits
  // feature:warlock:eldritch-invocations' end-of-chapter option-list section
  // out of `description` into the new `optionCatalog` field (below); mechanics
  // projection only ever scans `description`, and the resource/condition/
  // proficiency phrases that previously matched (a rest-reset resource,
  // blinded/deafened/invisible condition mentions, a Deception/Persuasion
  // proficiency grant) all lived inside individual invocation option bodies —
  // now in `optionCatalog`, never scoped to any one option — so the missing
  // count rises 48 -> 49. Nothing consumes that top-level block for this
  // feature (its per-option prerequisites/text are already structured via
  // `choices`, unaffected — see srdGeneratedPack.test.ts's "eldritch
  // invocations option list stays a separate optionCatalog" describe).
  // 49 -> 48, 184 -> 179 (eshyra-o9bd.19.2.2.4): the 5 retired
  // parser-artifact records go; only feature:wizard:cantrips of them lacked
  // `mechanics`. The 8 Spellcasting/Pact Magic records keep exactly the
  // mechanics they had (see the mechanics-stability test in the "class
  // Spellcasting/Pact Magic sections" describe).
  // 48 -> 50 (eshyra-o9bd.19.3.2): six feature records whose only mechanics
  // was a keyword rest resource (Song of Rest, Divine Intervention,
  // Overchannel, Sorcerous Restoration, Fiendish Resilience, Tranquility) lose
  // it and carry no mechanics; the four casters without a prior projection
  // (cleric, druid, sorcerer, wizard spellcasting) gain the spell-slot
  // resource and the printed Spell save DC formula.
  // eshyra-o9bd.19.3.1.1 (O5): four option-bearing features no longer carry
  // parent mechanics derived from one option's prose (defensive-tactics,
  // hunters-prey, superior-hunters-defense, warlock pact-boon).
  { kind: 'feature', field: 'mechanics', missingCount: 50, totalInKind: 179 },
  // eshyra-o9bd.19.2.1.3.1: the end-of-chapter option-list section a feature
  // body points to, kept apart from `description` as one verbatim span. Only
  // feature:warlock:eldritch-invocations has one in SRD 5.1 (Cleric's Destroy
  // Undead in-body table caption is a CONTIGUOUS repeat and still merges into
  // `description` as before).
  // 183 -> 178, 184 -> 179 (eshyra-o9bd.19.2.2.4): none of the 5 retired
  // parser-artifact records had `optionCatalog`, so the missing count falls
  // by exactly the same 5 the population does.
  {
    kind: 'feature',
    field: 'optionCatalog',
    missingCount: 178,
    totalInKind: 179,
  },
  // eshyra-o9bd.19.2.2.4: a class-grantor Spellcasting/Pact Magic feature's
  // own printed 12pt subheadings ("Cantrips", "Spell Slots", "Spellcasting
  // Ability", …) split into `data.sections` — one entry per subheading,
  // verbatim, in print order — with `description` holding only the intro
  // prose before the first one. All 8 SRD 5.1 caster classes carry
  // `sections` uniformly; the other 171 features have none.
  { kind: 'feature', field: 'sections', missingCount: 171, totalInKind: 179 },
  // Feature-owned tables (eshyra-4a7.6): feature:cleric:destroy-undead ->
  // table:destroy-undead and feature:druid:wild-shape -> table:beast-shapes.
  // eshyra-o9bd.8.2 adds two more feature owners (feature:sorcerer:font-of-magic
  // -> table:creating-spell-slots and feature:draconic-bloodline:dragon-ancestor
  // -> table:draconic-bloodline-draconic-ancestry): 182 -> 180 of 184 features
  // own no table.
  // 180 -> 175, 184 -> 179 (eshyra-o9bd.19.2.2.4): none of the 5 retired
  // parser-artifact records owned a table.
  { kind: 'feature', field: 'tableRefs', missingCount: 175, totalInKind: 179 },
  // hazard sub-families (loreweaver-6ra / eshyra-ngcj.7): all 25 hazard records
  // carry `category`; the 8 traps carry `trapType`; the 14 poisons additionally
  // carry `poisonType` and `price`.
  // First-pass mechanics projections (eshyra-ngcj.6): all but one trap/disease/
  // poison record expose an explicit save, damage, or condition projection.
  // eshyra-o9bd.19.3.1.1 (O2): hazard:pits moves its per-trap projections into
  // data.variants, so its record-level mechanics are absent.
  // eshyra-o9bd.19.4.4.1: hazard:sphere-of-annihilation now projects its
  // printed Arcana check, its otherwise-identical-to item reference and its
  // optional sympathy-enchantment version, so only hazard:pits lacks
  // record-level mechanics.
  {
    kind: 'hazard',
    field: 'identicalToRef',
    missingCount: 24,
    totalInKind: 25,
  },
  {
    kind: 'hazard',
    field: 'identicalToText',
    missingCount: 24,
    totalInKind: 25,
  },
  { kind: 'hazard', field: 'mechanics', missingCount: 1, totalInKind: 25 },
  { kind: 'hazard', field: 'poisonType', missingCount: 11, totalInKind: 25 },
  { kind: 'hazard', field: 'price', missingCount: 11, totalInKind: 25 },
  { kind: 'hazard', field: 'trapType', missingCount: 17, totalInKind: 25 },
  // eshyra-o9bd.19.3.1.1 (O2): only hazard:pits prints several named traps.
  { kind: 'hazard', field: 'variants', missingCount: 24, totalInKind: 25 },
  { kind: 'hazard', field: 'versions', missingCount: 24, totalInKind: 25 },
  {
    kind: 'magic-item',
    field: 'attunementRequirement',
    missingCount: 214,
    totalInKind: 240,
  },
  // eshyra-o9bd.18.7.7: every magic item now carries its reviewed executable
  // mechanics projection, so `mechanics` is no longer a partially populated
  // field and intentionally does not appear in this missing-field baseline.
  // Deck of Many Things and Figurine of Wondrous Power reference their inline
  // stat blocks; the other 238 magic items have none.
  // eshyra-o9bd.19.4.6.6: Bag of Devouring and Efficient Quiver carry only
  // containment, which the triage made DM-adjudicated, so they have no typed
  // mechanics left (their printed text is carried by adjudicated clauses).
  {
    kind: 'magic-item',
    field: 'mechanics',
    missingCount: 2,
    totalInKind: 240,
  },
  {
    kind: 'magic-item',
    field: 'statBlockRefs',
    missingCount: 238,
    totalInKind: 240,
  },
  // eshyra-o9bd.8.1: 29 magic items own a variant/effect table and now link it
  // via tableRefs (Cube of Force owns 2 and Bag of Tricks owns 3, so 29 owners
  // cover 32 table records). The other 211 items own no table.
  {
    kind: 'magic-item',
    field: 'tableRefs',
    missingCount: 211,
    totalInKind: 240,
  },
  {
    kind: 'magic-item',
    // Horn of Valhalla types (eshyra-olc5.14), Bag of Tricks colors
    // (eshyra-olc5.16.1), and Elemental Gem types (eshyra-xt6m.1.1) join the
    // Figurine and the reviewed inline variants.
    field: 'variants',
    missingCount: 233,
    totalInKind: 240,
  },
  // Half-Dragon Template owns its two reconstructed reference tables; other
  // rule records have no embedded table. eshyra-4a7.10.5 adds 14 PH-B/PH-C
  // prose rules, none of which carry tableRefs (281 -> 295, 282 -> 296).
  // eshyra-76b7 adds the Appendix MM-A intro rule (no tableRefs): 296 -> 297.
  // eshyra-bw95 adds two variant rules without tableRefs: 297 -> 299.
  // eshyra-7qit adds 15 prose rules without tableRefs: 299 -> 314.
  // eshyra-g9im / eshyra-i2v4 add 12 chapter/appendix/subclass intro rules
  // without tableRefs: 314 -> 326.
  // eshyra-45fw adds two prose-bearing group intro rules without tableRefs:
  // 326 -> 328.
  // eshyra-lo1o adds the Spellcasting chapter intro without tableRefs:
  // 328 -> 329. The source-region-ledger follow-up adds six more prose rules:
  // 329 -> 335.
  // eshyra-o9bd.8.1: five economy/reference rules now own their 1:1 table
  // (ability-scores-and-modifiers, food-drink-and-lodging, lifestyle-expenses,
  // services, trade-goods), joining rule:half-dragon-template: 334 -> 329.
  // eshyra-o9bd.8.2 adds ten more rule owners (multiclassing prerequisites/
  // proficiencies/spellcasting, experience-points, objects, madness-effects,
  // and four sentient-magic-item rules): 329 -> 319.
  // eshyra-o9bd.8.3 adds thirteen more section-owning rules (four pantheons,
  // languages, coinage, getting-into-and-out-of-armor, ability-checks, speed,
  // trap-effects, hit-points, size, challenge-experience-points): 319 -> 306.
  // eshyra-o9bd.18.7.8.2 adds three reviewed secondary rule table refs:
  // beyond-1st-level, creature-size, and expenses-lifestyle-expenses.
  // eshyra-erf5.1: rule:skills alone carries the p78 skill-to-ability map.
  // 335 -> 325 (eshyra-t8gw.1): the ten retired "Actions in Combat"
  // standard-action `rule:*` records carried neither `skillsByAbility` nor
  // `tableRefs`, so both missingCount and totalInKind drop by exactly 10.
  // eshyra-o9bd.19.2.3.1: only rule:mounts-and-vehicles carries the typed
  // Barding transformation.
  {
    kind: 'rule',
    field: 'bardingTransformation',
    missingCount: 324,
    totalInKind: 325,
  },
  // Rules and tables whose printed advantage or disadvantage the modifier
  // census types (eshyra-o5pb.4.11).
  { kind: 'rule', field: 'mechanics', missingCount: 308, totalInKind: 325 },
  {
    kind: 'rule',
    field: 'skillsByAbility',
    missingCount: 324,
    totalInKind: 325,
  },
  {
    kind: 'rule',
    field: 'tableRefs',
    missingCount: 293,
    totalInKind: 325,
  },
  {
    kind: 'spell',
    field: 'componentMaterials',
    missingCount: 135,
    totalInKind: 319,
  },
  { kind: 'spell', field: 'higherLevels', missingCount: 227, totalInKind: 319 },
  { kind: 'spell', field: 'ritual', missingCount: 290, totalInKind: 319 },
  {
    kind: 'spell',
    field: 'scalingSourceKind',
    missingCount: 217,
    totalInKind: 319,
  },
  {
    kind: 'spell',
    field: 'scalingSourceText',
    missingCount: 217,
    totalInKind: 319,
  },
  // Seven spells own the nine embedded spell-description tables (eshyra-o4j7);
  // Control Weather owns three, while the other six own one each.
  {
    kind: 'spell',
    field: 'tableRefs',
    missingCount: 312,
    totalInKind: 319,
  },
  { kind: 'spell', field: 'upcast', missingCount: 227, totalInKind: 319 },
  // The 2 inline stat blocks (eshyra-4a7.4) carry different optional keyed
  // fields: Avatar of Death has damage/condition immunities and a "—"
  // challengeRating with 0 XP; Giant Fly (abbreviated) has neither. senses and
  // languages are present on both, so they are not partial.
  {
    kind: 'stat-block',
    field: 'actions',
    missingCount: 1,
    totalInKind: 2,
  },
  {
    kind: 'stat-block',
    field: 'challengeRating',
    missingCount: 1,
    totalInKind: 2,
  },
  {
    kind: 'stat-block',
    field: 'conditionImmunities',
    missingCount: 1,
    totalInKind: 2,
  },
  {
    kind: 'stat-block',
    field: 'damageImmunities',
    missingCount: 1,
    totalInKind: 2,
  },
  {
    kind: 'stat-block',
    field: 'experiencePoints',
    missingCount: 1,
    totalInKind: 2,
  },
  {
    kind: 'stat-block',
    field: 'traits',
    missingCount: 1,
    totalInKind: 2,
  },
  // Only Oath of Devotion carries the named `sections` array (eshyra-citg):
  // its "Tenets of Devotion" sub-subsection prose. All other 11 subclasses
  // have no named prose sections beyond the intro description.
  {
    kind: 'subclass',
    field: 'sections',
    missingCount: 11,
    totalInKind: 12,
  },
  // Only the four subclasses with spell tables carry spellTableRefs
  // (eshyra-4a7.6): Life Domain, Circle of the Land, Oath of Devotion, and the
  // Fiend. The `features` reference list is on all 12 subclasses (missingCount
  // 0, not listed).
  {
    kind: 'subclass',
    field: 'spellTableRefs',
    missingCount: 8,
    totalInKind: 12,
  },
  // eshyra-o9bd.18.8.2: Deck of Many Things keeps a source legend explaining
  // the asterisks retained in its table cells; other tables have no legend.
  {
    kind: 'table',
    field: 'legend',
    missingCount: 108,
    totalInKind: 109,
  },
  { kind: 'table', field: 'mechanics', missingCount: 107, totalInKind: 109 },
  // Semantic table projections. The first slice (eshyra-o9bd.7) projected the
  // feature-owned Destroy Undead / Beast Shapes tables and the Races Draconic
  // Ancestry table; the eshyra-o9bd.7.1–.7.4 children add price/service,
  // language, subclass-spell, and object AC/HP projections — 22 of 108 tables
  // now carry typed projections. The remaining generic tables (magic-item
  // sub-tables, deity tables, weather, etc.) are out of scope for these beads.
  {
    kind: 'table',
    field: 'projection',
    missingCount: 84,
    totalInKind: 109,
  },
];

// `<kind>:<kebab-slug>` with one or more colon-separated slug segments. Kinds
// may be hyphenated (`magic-item:adamantine-armor`); class/subclass-scoped
// features namespace the slug (`feature:bard:ability-score-improvement`).
const KEY_PATTERN = /^[a-z][a-z0-9-]*(?::[a-z0-9][a-z0-9-]*)+$/;

/**
 * PDF hyphen-cluster artifacts that must NOT survive into the durable pack.
 * The SRD 5.1 PDF font renders every word-internal hyphen as an ASCII hyphen
 * wrapped in invisible presentation hyphens (U+00AD SOFT HYPHEN, U+2010 HYPHEN,
 * U+2011 NON-BREAKING HYPHEN). The extractor collapses those clusters to a lone
 * ASCII hyphen (`normalizePdfHyphenCluster` in the importer's `extract.ts`), so
 * a regenerated canonical pack must contain none of these code points
 * (loreweaver-6uy). The class is written with explicit `\uXXXX` escapes so this
 * test source embeds no invisible characters; en-dash (U+2013) and em-dash
 * (U+2014) are legitimate SRD punctuation and intentionally excluded.
 */
const FORBIDDEN_HYPHEN_CODE_POINTS: ReadonlyArray<{
  readonly name: string;
  readonly codePoint: number;
}> = [
  { name: 'U+00AD SOFT HYPHEN', codePoint: 0x00ad },
  { name: 'U+2010 HYPHEN', codePoint: 0x2010 },
  { name: 'U+2011 NON-BREAKING HYPHEN', codePoint: 0x2011 },
];

const DICE_TOKEN = /\b\d+d\d+(?:\s*[+\-−–—]\s*\d+)?\b/gi;
const DC_TOKEN = /\bDC(?:\s+of)?\s+(\d+)\b/gi;

function normalizeDiceToken(token: string): string {
  const normalized = token
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[−–—]/g, '-');
  return normalized.startsWith('d') ? `1${normalized}` : normalized;
}

function collectMechanicsValues(
  value: unknown,
  result: {
    strings: string[];
    diceStrings: string[];
    literalDcs: number[];
    numericDcs: number[];
  },
  includeDice = true,
): void {
  if (typeof value === 'string') {
    result.strings.push(value);
    if (includeDice) result.diceStrings.push(value);
    for (const match of value.matchAll(DC_TOKEN))
      result.literalDcs.push(Number(match[1]));
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value)
      collectMechanicsValues(entry, result, includeDice);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  for (const [key, entry] of Object.entries(value)) {
    if ((key === 'dc' || key === 'saveDc') && typeof entry === 'number')
      result.numericDcs.push(entry);
    const isProseMetadata = new Set([
      'condition',
      'control',
      'eligibility',
      'note',
      'onFailure',
      'outcome',
      'result',
      'roll',
      'termination',
      'trigger',
    ]).has(key);
    collectMechanicsValues(entry, result, includeDice && !isProseMetadata);
  }
}

function mechanicsTokens(mechanics: unknown): {
  readonly dice: Set<string>;
  readonly typedDice: Set<string>;
  readonly dcs: Set<number>;
  readonly numericDcs: Set<number>;
} {
  const values = {
    strings: [],
    diceStrings: [],
    literalDcs: [],
    numericDcs: [],
  } as {
    strings: string[];
    diceStrings: string[];
    literalDcs: number[];
    numericDcs: number[];
  };
  collectMechanicsValues(mechanics, values);
  return {
    dice: new Set(
      values.strings.flatMap((value) =>
        [...value.matchAll(DICE_TOKEN)].map(([token]) =>
          normalizeDiceToken(token),
        ),
      ),
    ),
    typedDice: new Set(
      values.diceStrings.flatMap((value) =>
        [...value.matchAll(DICE_TOKEN)].map(([token]) =>
          normalizeDiceToken(token),
        ),
      ),
    ),
    dcs: new Set([...values.numericDcs, ...values.literalDcs]),
    numericDcs: new Set(values.numericDcs),
  };
}

function descriptionTokens(description: string): {
  readonly dice: Set<string>;
  readonly dcs: Set<number>;
} {
  return {
    dice: new Set(
      [...description.matchAll(DICE_TOKEN)].map(([token]) =>
        normalizeDiceToken(token),
      ),
    ),
    dcs: new Set(
      [...description.matchAll(DC_TOKEN)].map(([, dc]) => Number(dc)),
    ),
  };
}

type DiceConservationDirection = 'forward' | 'reverse';

const DICE_NUMERIC_CONSERVATION_EXCEPTIONS: Readonly<Record<string, string>> = {
  'magic-item:bead-of-force|parent|forward|1d4+4':
    '1d4 found-count belongs to loot metadata rather than item mechanics',
  'magic-item:deck-of-many-things|parent|forward|1d3':
    'card outcome dice are GM-mediated and represented by the linked card table/stat block',
  'magic-item:deck-of-many-things|parent|forward|1d4+1':
    'card outcome dice are GM-mediated and represented by the linked card table/stat block',
  'magic-item:deck-of-many-things|parent|forward|1d8':
    'card outcome dice are GM-mediated and represented by the linked card table/stat block',
  'magic-item:deck-of-many-things|parent|forward|1d8+3':
    'card outcome dice are GM-mediated and represented by the linked card table/stat block',
  'magic-item:deck-of-many-things|parent|forward|1d10':
    'card outcome dice are GM-mediated and represented by the linked card table/stat block',
  'magic-item:figurine-of-wondrous-power|parent|forward|3d10+3':
    'Giant Fly 3d10 is owned by the linked stat-block record',
  'magic-item:horn-of-valhalla|variant:silver|forward|2d4+2':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|variant:brass|forward|3d4+3':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|variant:bronze|forward|4d4+4':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|variant:iron|forward|5d4+5':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|parent|reverse|2d4+2':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|parent|reverse|3d4+3':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|parent|reverse|4d4+4':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:horn-of-valhalla|parent|reverse|5d4+5':
    'Each Horn type row printed count dice are the variant text; the engine-rolled count is the variant-restricted parent entityGrant countRoll (the Figurine precedent: parent grants carry `variants`), traced row by row in hornOfValhallaVariants.test.ts (eshyra-olc5.14)',
  'magic-item:bag-of-tricks|parent|reverse|1d8':
    'The printed "rolling a d8" (the die written without a count) is the parent entityGrant creatureRoll 1d8, which the engine rolls per use on the bag color variant\'s own table; each color table is pinned row by row in bagOfTricksVariants.test.ts (eshyra-olc5.16.1)',
  'magic-item:ioun-stone|parent|forward|1d3':
    '1d3 orbit distance is flavor text, not an item mechanic',
  'magic-item:robe-of-useful-items|parent|reverse|4d4+12':
    'The SRD gives the robe twelve fixed patches plus 4d4 additional patches; reviewed mechanics synthesize that total as 4d4+12.',
};

const DC_NUMERIC_CONSERVATION_EXCEPTIONS: Readonly<Record<string, string>> = {
  'magic-item:bag-of-devouring|parent|forward|dc:15':
    'The escape check is carried by the DM-adjudicated containment sentence as a verbatim printed span (eshyra-o9bd.19.4.6.6 triage: containment is not typed)',
  'magic-item:bag-of-devouring|parent|forward|dc:20':
    'The rescue check is carried by the DM-adjudicated containment sentence as a verbatim printed span (eshyra-o9bd.19.4.6.6 triage: containment is not typed)',
  'magic-item:deck-of-illusions|parent|forward|dc:15':
    'The inspection check is carried by the DM-adjudicated illusion-control sentence as a verbatim printed span (eshyra-o9bd.19.4.6.6 triage: grant control text is not typed)',
  'magic-item:dimensional-shackles|parent|forward|dc:30':
    'The break-free check is carried by the DM-adjudicated shackles sentences as a verbatim printed span (eshyra-o9bd.19.4.6.6 triage: the shackles state machine is not typed)',
  'magic-item:iron-bands-of-binding|parent|forward|dc:20':
    'The break-the-bands check is carried by the DM-adjudicated bands sentences as a verbatim printed span (eshyra-o9bd.19.4.6.6 triage: the bands state machine is not typed)',
  'magic-item:portable-hole|parent|forward|dc:10':
    'The forced-exit check is carried by the DM-adjudicated containment sentence as a verbatim printed span (eshyra-o9bd.19.4.6.6 triage: containment is not typed)',
  'magic-item:apparatus-of-the-crab|parent|forward|dc:20':
    'DC 20 hidden-catch check is adjudicated per the as87 disposition',
  'magic-item:figurine-of-wondrous-power|parent|forward|dc:15':
    'The goat of terror aura (DC 15 Wisdom save) is withheld as a typed effect and carried as an adjudicated clause with the verbatim printed span (eshyra-o9bd.19.4.5.8, faithful-or-absent)',
  'magic-item:ring-of-x-ray-vision|parent|forward|dc:15':
    'The repeated-use Constitution save and exhaustion risk are carried by the exact DM-adjudicated span under the soft-limit cost contract (eshyra-olc5.8)',
};

function diceExceptionKey(
  recordKey: string,
  scope: string,
  direction: DiceConservationDirection,
  token: string,
): string {
  return `${recordKey}|${scope}|${direction}|${token}`;
}

function numericConservationScopes(
  data: Record<string, unknown>,
): ReadonlyArray<{
  readonly id: string;
  readonly description: string;
  readonly mechanics: unknown;
}> {
  const variants = Array.isArray(data.variants)
    ? data.variants.filter(
        (variant): variant is Record<string, unknown> =>
          variant !== null && typeof variant === 'object',
      )
    : [];
  let parentDescription = data.description as string;
  for (const variant of variants) {
    if (typeof variant.text === 'string')
      parentDescription = parentDescription.replace(variant.text, '');
  }
  return [
    {
      id: 'parent',
      description: parentDescription,
      mechanics: data.mechanics,
    },
    ...variants
      .filter(
        (variant) =>
          typeof variant.id === 'string' && typeof variant.text === 'string',
      )
      .map((variant) => ({
        id: `variant:${variant.id as string}`,
        description: variant.text as string,
        mechanics: variant.mechanics,
      })),
  ];
}

function numericConservationFindings(
  records: ReadonlyArray<{
    readonly kind: string;
    readonly key: string;
    readonly data: unknown;
  }>,
): { readonly findings: string[]; readonly usedExceptions: Set<string> } {
  const findings: string[] = [];
  const usedExceptions = new Set<string>();
  for (const record of records) {
    if (record.kind !== 'magic-item') continue;
    const data = record.data as Record<string, unknown>;
    if (typeof data.description !== 'string') continue;
    for (const scope of numericConservationScopes(data)) {
      const prose = descriptionTokens(scope.description);
      const mechanics = mechanicsTokens(scope.mechanics);
      for (const token of prose.dice) {
        const exceptionKey = diceExceptionKey(
          record.key,
          scope.id,
          'forward',
          token,
        );
        const hasException =
          exceptionKey in DICE_NUMERIC_CONSERVATION_EXCEPTIONS;
        if (!mechanics.dice.has(token) && !hasException)
          findings.push(`${record.key} ${scope.id} forward dice ${token}`);
        if (!mechanics.dice.has(token) && hasException)
          usedExceptions.add(exceptionKey);
      }
      for (const token of mechanics.typedDice) {
        const exceptionKey = diceExceptionKey(
          record.key,
          scope.id,
          'reverse',
          token,
        );
        const hasException =
          exceptionKey in DICE_NUMERIC_CONSERVATION_EXCEPTIONS;
        if (!prose.dice.has(token) && !hasException)
          findings.push(`${record.key} ${scope.id} reverse dice ${token}`);
        if (!prose.dice.has(token) && hasException)
          usedExceptions.add(exceptionKey);
      }
    }
    const variants = Array.isArray(data.variants)
      ? data.variants.filter(
          (variant): variant is Record<string, unknown> =>
            variant !== null && typeof variant === 'object',
        )
      : [];
    const prose = descriptionTokens(data.description);
    const mechanics = mechanicsTokens([
      data.mechanics,
      ...variants.map((variant) => variant.mechanics),
    ]);
    for (const dc of prose.dcs) {
      const exceptionKey = `${record.key}|parent|forward|dc:${dc}`;
      const hasException = exceptionKey in DC_NUMERIC_CONSERVATION_EXCEPTIONS;
      if (!mechanics.dcs.has(dc) && !hasException)
        findings.push(`${record.key} parent forward DC ${dc}`);
      if (!mechanics.dcs.has(dc) && hasException)
        usedExceptions.add(exceptionKey);
    }
    for (const dc of mechanics.numericDcs) {
      const exceptionKey = `${record.key}|parent|reverse|dc:${dc}`;
      const hasException = exceptionKey in DC_NUMERIC_CONSERVATION_EXCEPTIONS;
      if (!prose.dcs.has(dc) && !hasException)
        findings.push(`${record.key} parent reverse DC ${dc}`);
      if (!prose.dcs.has(dc) && hasException) usedExceptions.add(exceptionKey);
    }
  }
  return { findings, usedExceptions };
}

describe('D&D 5e SRD 5.1 committed pack', () => {
  const pack = loadRulesPackFromDirectory(PACK_DIR);

  /**
   * ADR 0020 probe P12 (eshyra-o9bd.19.2.1.1). Deliberately NARROW: it asserts
   * the absence of ONE record and ONE claim, not a corpus-wide negative about
   * compiler-authored content. The transition design's section 5.9 truthfulness
   * bar explicitly does not require such a global negative, and the corpus
   * cannot support one.
   *
   * Background: `table:starting-wealth-by-class` was produced from a hard-coded
   * literal in the importer, yet shipped with source "SRD 5.1 p. 38", a
   * provenance locator of "p. 38", and the pack's CC-BY-4.0 SRD attribution
   * block. The string "Starting Wealth" does not occur anywhere in the
   * extracted 403-page SRD 5.1 text; p. 38 is Ranger (Hunter) subclass
   * features. This guard exists so that record and that claim cannot silently
   * return.
   */
  describe('probe P12 — no SRD authority for starting wealth', () => {
    it('emits no starting-wealth table record', () => {
      expect(
        pack.records.find(
          (record) => record.key === 'table:starting-wealth-by-class',
        ),
      ).toBeUndefined();
    });

    it('carries no record claiming SRD provenance for starting wealth', () => {
      const claimants = pack.records.filter((record) => {
        const haystack = [
          record.key,
          record.name,
          record.source,
          record.provenance.sourceRef,
          record.provenance.locator ?? '',
          JSON.stringify(record.data),
        ]
          .join('\n')
          .toLowerCase();
        return (
          haystack.includes('starting wealth') ||
          haystack.includes('starting-wealth')
        );
      });
      expect(claimants.map((record) => record.key)).toEqual([]);
    });
  });

  // Registry row source-authority-opus-f20 (opus:F-20): the committed
  // manifest described pack scope by pointing at issue-tracker work ("tracked
  // under loreweaver-0m9.5 child issues"). eshyra-o9bd.19.2.1.1 only renamed the
  // prefix to eshyra-0m9.5, a closed bead, so the stale claim survived until
  // eshyra-o9bd.19.1.8 removed it at the importer source. Pack metadata states
  // what the pack contains; it never cites tracker IDs, under any prefix.
  it('carries no issue-tracker claim in the committed manifest (opus:F-20)', () => {
    const manifestText = readFileSync(join(PACK_DIR, 'manifest.json'), 'utf8');
    expect(manifestText).not.toMatch(/\b(?:loreweaver|eshyra)-[a-z0-9]/iu);
  });

  describe('magic-item numeric conservation gate', () => {
    it('conserves description dice/DCs and mechanics dice/DCs in both directions', () => {
      const { findings, usedExceptions } = numericConservationFindings(
        pack.records,
      );
      expect(findings).toEqual([]);
      expect([...usedExceptions].sort()).toEqual(
        [
          ...Object.keys(DICE_NUMERIC_CONSERVATION_EXCEPTIONS),
          ...Object.keys(DC_NUMERIC_CONSERVATION_EXCEPTIONS),
        ].sort(),
      );
      expect(
        Object.values(DICE_NUMERIC_CONSERVATION_EXCEPTIONS).every(
          (rationale) => rationale.trim().length > 0,
        ),
      ).toBe(true);
      expect(
        Object.values(DC_NUMERIC_CONSERVATION_EXCEPTIONS).every(
          (rationale) => rationale.trim().length > 0,
        ),
      ).toBe(true);
    });

    it('does not mark a pointless exact-match exception as used', () => {
      const { findings, usedExceptions } = numericConservationFindings([
        {
          kind: 'magic-item',
          key: 'magic-item:robe-of-useful-items',
          data: {
            description: 'The robe has 4d4 patches.',
            mechanics: { patches: '4d4' },
          },
        },
      ]);
      expect(findings).toEqual([]);
      expect(usedExceptions).toEqual(new Set());
    });

    it('reports a dropped dice modifier in a synthetic magic item', () => {
      const { findings } = numericConservationFindings([
        {
          kind: 'magic-item',
          key: 'magic-item:synthetic-dropped-modifier',
          data: {
            description: 'The effect deals 1d6+5 damage.',
            mechanics: { damage: '1d6' },
          },
        },
      ]);
      expect(findings).toContain(
        'magic-item:synthetic-dropped-modifier parent forward dice 1d6+5',
      );
    });

    it("does not let sibling variants satisfy each other's dice tokens", () => {
      const { findings } = numericConservationFindings([
        {
          kind: 'magic-item',
          key: 'magic-item:synthetic-cross-variant',
          data: {
            description:
              'First. The effect deals 1d6 damage. Second. The effect deals 1d8 damage.',
            variants: [
              {
                id: 'first',
                text: 'The effect deals 1d6 damage.',
                mechanics: { damage: '1d8' },
              },
              {
                id: 'second',
                text: 'The effect deals 1d8 damage.',
                mechanics: { damage: '1d6' },
              },
            ],
          },
        },
      ]);
      expect(findings).toEqual([
        'magic-item:synthetic-cross-variant variant:first forward dice 1d6',
        'magic-item:synthetic-cross-variant variant:first reverse dice 1d8',
        'magic-item:synthetic-cross-variant variant:second forward dice 1d8',
        'magic-item:synthetic-cross-variant variant:second reverse dice 1d6',
      ]);
    });
  });

  describe('schema validity', () => {
    it('loads and re-validates without error', () => {
      // `loadRulesPackFromDirectory` already ran validateRulesPack; re-running
      // on the loaded object asserts the in-memory pack is still well-formed
      // (no shared mutation introduced by an upstream helper).
      expect(() => validateRulesPack(pack)).not.toThrow();
    });

    it('declares the canonical packId for D&D 5e SRD 5.1', () => {
      expect(pack.meta.packId).toBe('rules:dnd5e-srd-5.1');
      expect(pack.meta.systemId).toBe('dnd5e-srd');
      expect(pack.meta.version).toBe('5.1');
      expect(pack.meta.role).toBe('base');
    });

    it('every cross-record reference resolves to the right-kind record (eshyra-o9bd.10)', () => {
      // Runtime-relationship reachability: no dangling or mis-kinded link across
      // the whole pack (class/subclass/feature/spell/magic-item/ancestry refs,
      // subclass-selection choices, and progression feature grants).
      const findings = auditSrdStructure(pack).filter(
        (f) => f.category === 'reference-integrity',
      );
      expect(findings).toEqual([]);
    });

    it('every mechanics.conditions leaf equals its reviewed census row and quotes the source (eshyra-o9bd.18.3, eshyra-rv4f)', () => {
      // Pack-wide condition-relation safety: the audit checks every leaf
      // against the reviewed census (not a classifier) and that each row's
      // sourceText is verbatim in the owning prose, so prevention/removal/
      // suppression/gating phrasing can never sit in the pack as relation
      // "applies" without a reviewed quote saying so.
      const findings = auditSrdStructure(pack).filter(
        (f) => f.category === 'condition-relation-safety',
      );
      expect(findings).toEqual([]);
    });

    it('exposes typed mechanics for all condition records (eshyra-o9bd.18.7.1)', () => {
      const conditions = pack.records.filter((r) => r.kind === 'condition');
      expect(conditions).toHaveLength(15);
      for (const condition of conditions) {
        const mechanics = (condition.data as { mechanics?: unknown }).mechanics;
        expect(mechanics, condition.key).toBeDefined();
      }
    });

    it("never emits a rule:* record whose text duplicates an action:* record's description (eshyra-t8gw.1)", () => {
      // Generalized committed-pack invariant, not a list of the ten retired
      // "Actions in Combat" keys: one printed heading must never produce both
      // a `rule:*` and an `action:*` record with byte-identical bodies.
      // action:* is canonical (eshyra-t8gw); a future re-introduction of a
      // rule:*/action:* duplicate for ANY heading must fail this test.
      const rules = pack.records.filter((r) => r.kind === 'rule');
      const actions = pack.records.filter((r) => r.kind === 'action');
      const duplicates: string[] = [];
      for (const rule of rules) {
        const ruleText = (rule.data as { text?: unknown }).text;
        if (typeof ruleText !== 'string') continue;
        for (const action of actions) {
          const description = (action.data as { description?: unknown })
            .description;
          if (typeof description === 'string' && description === ruleText) {
            duplicates.push(`${rule.key} duplicates ${action.key}`);
          }
        }
      }
      expect(duplicates).toEqual([]);
    });

    it('exposes typed action economy and effects for all action records (eshyra-o9bd.18.7.2)', () => {
      const actions = pack.records.filter((r) => r.kind === 'action');
      expect(actions.map((action) => action.key).sort()).toEqual([
        'action:attack',
        'action:cast-a-spell',
        'action:dash',
        'action:disengage',
        'action:dodge',
        'action:help',
        'action:hide',
        'action:ready',
        'action:search',
        'action:use-an-object',
      ]);
      for (const action of actions) {
        const mechanics = (
          action.data as {
            mechanics?: {
              actionEconomy?: Record<string, unknown>;
              effects?: readonly Record<string, unknown>[];
            };
          }
        ).mechanics;
        expect(mechanics?.actionEconomy, action.key).toEqual({
          cost: 'action',
        });
        expect(mechanics?.effects?.length, action.key).toBeGreaterThan(0);
      }
    });

    it('queries representative action mechanics without parsing prose (eshyra-o9bd.18.7.2)', () => {
      function actionEffects(key: string): readonly Record<string, unknown>[] {
        const record = pack.records.find((r) => r.key === key);
        if (record === undefined) {
          throw new Error(`missing ${key}`);
        }
        return (
          record.data as {
            mechanics: { effects: readonly Record<string, unknown>[] };
          }
        ).mechanics.effects;
      }

      expect(actionEffects('action:dash')).toEqual([
        {
          kind: 'extraMovement',
          amount: 'speed-after-modifiers',
          duration: 'current-turn',
        },
      ]);
      expect(actionEffects('action:disengage')).toContainEqual({
        kind: 'preventOpportunityAttacks',
        scope: 'your-movement',
        duration: 'rest-of-turn',
        ruleRef: 'rule:opportunity-attacks',
      });
      // Help's two advantage grants are census rows, bound to the use of Help that made them,
      // each limited to the one roll the print names (next check / first attack).
      expect(actionEffects('action:help')).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'rollModifier',
            mode: 'advantage',
            rolls: [
              expect.objectContaining({
                category: 'abilityCheck',
                occurrence: { kind: 'next', quote: 'the next ability check' },
              }),
            ],
            holder: 'target',
            binding: {
              optionQuote:
                'When you take the Help action, the creature you aid gains advantage on the next ability check',
            },
            instanceQuote: 'the creature you aid gains advantage',
          }),
          expect.objectContaining({
            kind: 'rollModifier',
            mode: 'advantage',
            rolls: [
              expect.objectContaining({
                category: 'attack',
                occurrence: { kind: 'first', quote: 'the first attack roll' },
              }),
            ],
            holder: 'target',
            // The one enemy nominated by this use of Help, not any enemy
            // within 5 feet of the helper.
            target: { kind: 'record-target', quote: 'the target' },
            binding: {
              optionQuote:
                'Alternatively, you can aid a friendly creature in attacking a creature within 5 feet of you',
            },
            instanceQuote:
              'If your ally attacks the target before your next turn',
          }),
        ]),
      );
      expect(actionEffects('action:ready')).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'readyAction',
            releaseCost: 'reaction',
            trigger: 'perceivable-circumstance',
          }),
          expect.objectContaining({
            kind: 'readySpell',
            heldByConcentration: true,
            failure: 'spell-dissipates-if-concentration-breaks',
          }),
        ]),
      );
      expect(actionEffects('action:hide')).toContainEqual({
        kind: 'makeAbilityCheck',
        ability: 'dexterity',
        skill: 'stealth',
        purpose: 'hide',
        ruleRef: 'rule:hiding',
      });
      expect(actionEffects('action:search')).toContainEqual({
        kind: 'makeAbilityCheck',
        checkOptions: [
          { ability: 'wisdom', skill: 'perception' },
          { ability: 'intelligence', skill: 'investigation' },
        ],
        purpose: 'find-something',
        chosenBy: 'gm',
        ruleRef: 'rule:ability-checks',
      });
      expect(actionEffects('action:use-an-object')).toContainEqual({
        kind: 'objectInteraction',
        useWhen: 'object-requires-your-action',
        alsoUseWhen: 'interact-with-more-than-one-object-on-your-turn',
        ordinaryInteractionRuleRef: 'rule:other-activity-on-your-turn',
      });
      const ordinaryInteractionRule = pack.records.find(
        (record) => record.key === 'rule:other-activity-on-your-turn',
      );
      expect(
        (ordinaryInteractionRule?.data as { text?: unknown } | undefined)?.text,
      ).toContain(
        'interact with one object or feature of the environment for free',
      );
    });

    it('queries representative condition mechanics without parsing prose (eshyra-o9bd.18.7.1)', () => {
      function conditionMechanics(key: string): {
        effects?: readonly Record<string, unknown>[];
        levelApplication?: string;
        levels?: readonly {
          level: number;
          effects: readonly Record<string, unknown>[];
        }[];
      } {
        const record = pack.records.find((r) => r.key === key);
        if (record === undefined) {
          throw new Error(`missing ${key}`);
        }
        return (record.data as { mechanics: Record<string, unknown> })
          .mechanics as {
          effects?: readonly Record<string, unknown>[];
          levelApplication?: string;
          levels?: readonly {
            level: number;
            effects: readonly Record<string, unknown>[];
          }[];
        };
      }

      expect(conditionMechanics('condition:blinded').effects).toEqual(
        expect.arrayContaining([
          {
            kind: 'autoFailCheck',
            subject: 'conditioned',
            roll: 'ability-check',
            requiredSense: 'sight',
          },
          {
            kind: 'rollModifier',
            mode: 'disadvantage',
            holder: 'self',
            rolls: [{ category: 'attack' }],
          },
          {
            kind: 'rollModifier',
            mode: 'advantage',
            holder: 'attackers-against-holder',
            rolls: [{ category: 'attack' }],
          },
        ]),
      );
      expect(conditionMechanics('condition:restrained').effects).toContainEqual(
        {
          kind: 'rollModifier',
          mode: 'disadvantage',
          holder: 'self',
          rolls: [{ category: 'savingThrow', ability: ['dexterity'] }],
        },
      );
      expect(
        conditionMechanics('condition:exhaustion').levels?.find(
          (level) => level.level === 5,
        )?.effects,
      ).toEqual([{ kind: 'speedSet', subject: 'conditioned', speed: 0 }]);
    });

    it('represents exhaustion as current level plus lower levels without parsing prose (eshyra-o9bd.18.7.1)', () => {
      const exhaustion = pack.records.find(
        (r) => r.key === 'condition:exhaustion',
      );
      if (exhaustion === undefined) {
        throw new Error('missing condition:exhaustion');
      }
      const mechanics = (
        exhaustion.data as {
          mechanics: {
            levelApplication?: string;
            levels: readonly {
              level: number;
              effects: readonly Record<string, unknown>[];
            }[];
          };
        }
      ).mechanics;

      expect(mechanics.levelApplication).toBe('current-and-lower');

      const activeLevel5Effects =
        mechanics.levelApplication === 'current-and-lower'
          ? mechanics.levels
              .filter((level) => level.level <= 5)
              .flatMap((level) => level.effects)
          : [];

      expect(activeLevel5Effects).toEqual(
        expect.arrayContaining([
          {
            kind: 'rollModifier',
            mode: 'disadvantage',
            holder: 'self',
            rolls: [{ category: 'abilityCheck' }],
          },
          {
            kind: 'speedMultiplier',
            subject: 'conditioned',
            multiplier: 0.5,
          },
          {
            kind: 'rollModifier',
            mode: 'disadvantage',
            holder: 'self',
            rolls: [{ category: 'attack' }],
          },
          {
            kind: 'rollModifier',
            mode: 'disadvantage',
            holder: 'self',
            rolls: [{ category: 'savingThrow' }],
          },
          {
            kind: 'hitPointMaximumMultiplier',
            subject: 'conditioned',
            multiplier: 0.5,
          },
          { kind: 'speedSet', subject: 'conditioned', speed: 0 },
        ]),
      );
    });
  });

  describe('category counts', () => {
    it('per-kind counts exactly match the documented baseline', () => {
      const audit = auditPack(pack);
      expect(audit.countsByKind).toEqual(EXPECTED_COUNTS_BY_KIND);
    });

    it('total record count matches the sum of per-kind counts', () => {
      const expectedTotal = Object.values(EXPECTED_COUNTS_BY_KIND).reduce(
        (sum, n) => sum + n,
        0,
      );
      expect(pack.records).toHaveLength(expectedTotal);
    });

    it('can filter every hazard sub-family by canonical category', () => {
      const hazardsByCategory = new Map<string, string[]>();
      for (const record of pack.records.filter((r) => r.kind === 'hazard')) {
        const data = record.data as { category?: string; trapType?: string };
        if (data.category === undefined) {
          throw new Error(`${record.key} is missing data.category`);
        }
        hazardsByCategory.set(data.category, [
          ...(hazardsByCategory.get(data.category) ?? []),
          record.key,
        ]);
        if (data.category === 'trap') {
          expect(data.trapType).toMatch(/^(mechanical|magic)$/);
        }
      }
      expect(hazardsByCategory.get('trap')).toHaveLength(8);
      expect(hazardsByCategory.get('disease')).toHaveLength(3);
      expect(hazardsByCategory.get('poison')).toHaveLength(14);
      expect(hazardsByCategory.get('trap')).toContain(
        'hazard:fire-breathing-statue',
      );
    });
  });

  describe('record keys', () => {
    it('every key matches the `<kind>:<kebab-slug>` shape', () => {
      for (const record of pack.records) {
        expect(record.key).toMatch(KEY_PATTERN);
      }
    });

    it('every key begins with its own record kind as the prefix', () => {
      for (const record of pack.records) {
        const [prefix] = record.key.split(':');
        expect(prefix).toBe(record.kind);
      }
    });

    it('all keys are unique within the pack', () => {
      const keys = pack.records.map((record) => record.key);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it('contains the documented set of stable spot-check keys', () => {
      const keys = new Set(pack.records.map((record) => record.key));
      for (const expected of EXPECTED_STABLE_KEYS) {
        expect(keys.has(expected)).toBe(true);
      }
    });
  });

  describe('core variant rules', () => {
    it('preserves the two substantive Variant sections as standalone rules', () => {
      const variants = [
        {
          key: 'rule:variant-skills-with-different-abilities',
          page: 'p. 78',
          text: 'Normally, your proficiency in a skill applies only to a specific kind of ability check.',
        },
        {
          key: 'rule:variant-encumbrance',
          page: 'p. 80',
          text: 'The rules for lifting and carrying are intentionally simple.',
        },
      ];
      for (const expected of variants) {
        const record = pack.records.find((r) => r.key === expected.key);
        expect(record).toBeDefined();
        expect(record?.kind).toBe('rule');
        expect(record?.source).toBe(`SRD 5.1 ${expected.page}`);
        expect(record?.provenance?.locator).toBe(expected.page);
        expect((record?.data as { text?: string })?.text).toContain(
          expected.text,
        );
      }
    });
  });

  describe('chapter/appendix/subclass intro prose (eshyra-g9im / eshyra-i2v4)', () => {
    // Each chapter/appendix/subclass-category heading whose intro prose was
    // previously dropped as `ignored:document-structure` now owns a `rule`
    // record named after the heading. The sentinel phrase sits in the intro
    // region BEFORE the first child heading, proving the prose was captured and
    // not absorbed into a child record.
    const INTRO_RULES: ReadonlyArray<{
      readonly key: string;
      readonly name: string;
      readonly sentinel: string;
    }> = [
      {
        key: 'rule:feats',
        name: 'Feats',
        sentinel: 'Using the optional feats rule',
      },
      {
        key: 'rule:conditions',
        name: 'Appendix PH-A: Conditions',
        sentinel: 'A condition lasts either until it is countered',
      },
      {
        key: 'rule:using-ability-scores',
        name: 'Using Ability Scores',
        sentinel: 'Six abilities provide a quick description',
      },
      {
        key: 'rule:appendix-mm-b-nonplayer-characters',
        name: 'Appendix MM-B: Nonplayer Characters',
        sentinel:
          'This appendix contains statistics for various humanoid nonplayer characters',
      },
      {
        key: 'rule:magic-items-a-z',
        name: 'Magic Items A-Z',
        sentinel: 'Magic items are presented in alphabetical order',
      },
      {
        key: 'rule:sample-traps',
        name: 'Sample Traps',
        sentinel: 'The magical and mechanical traps presented here',
      },
      {
        key: 'rule:spellcasting-chapter',
        name: 'Spellcasting',
        sentinel: 'Magic permeates fantasy gaming worlds',
      },
      {
        key: 'rule:martial-archetypes',
        name: 'Martial Archetypes',
        sentinel: 'Different fighters choose different approaches',
      },
      {
        key: 'rule:monastic-traditions',
        name: 'Monastic Traditions',
        sentinel: 'Three traditions of monastic pursuit',
      },
      {
        key: 'rule:sacred-oaths',
        name: 'Sacred Oaths',
        sentinel: 'Becoming a paladin involves taking vows',
      },
      {
        key: 'rule:ranger-archetypes',
        name: 'Ranger Archetypes',
        sentinel: 'A classic expression of the ranger ideal is the Hunter',
      },
      {
        key: 'rule:roguish-archetypes',
        name: 'Roguish Archetypes',
        sentinel: 'Rogues have many features in common',
      },
      {
        key: 'rule:sorcerous-origins',
        name: 'Sorcerous Origins',
        sentinel: 'Different sorcerers claim different origins',
      },
      {
        key: 'rule:otherworldly-patrons',
        name: 'Otherworldly Patrons',
        sentinel: 'The beings that serve as patrons for warlocks',
      },
      {
        key: 'rule:arcane-traditions',
        name: 'Arcane Traditions',
        sentinel: 'The study of wizardry is ancient',
      },
    ];

    it('emits every intro/overview rule with its heading name and sentinel prose', () => {
      for (const { key, name, sentinel } of INTRO_RULES) {
        const record = pack.records.find((r) => r.key === key);
        expect(record, `expected ${key} in the committed pack`).toBeDefined();
        expect(record?.kind).toBe('rule');
        expect(record?.name).toBe(name);
        const text = String((record?.data as { text?: unknown })?.text ?? '');
        expect(text, `${key} sentinel`).toContain(sentinel);
      }
    });

    it('does not let the Feats/Conditions intros absorb their first child entry', () => {
      const feats = pack.records.find((r) => r.key === 'rule:feats');
      const featsText = String((feats?.data as { text?: unknown })?.text ?? '');
      // The Grappler feat is its own `feat:grappler` record, not part of the
      // general feats rule.
      expect(featsText).not.toContain('You’ve developed the skills necessary');

      const conditions = pack.records.find((r) => r.key === 'rule:conditions');
      const conditionsText = String(
        (conditions?.data as { text?: unknown })?.text ?? '',
      );
      // The 15 individual conditions are their own records; the general rule
      // stops at the first condition heading.
      expect(conditionsText).not.toContain('A blinded creature');
      expect(conditions?.kind).toBe('rule');

      const magicItemsAz = pack.records.find(
        (r) => r.key === 'rule:magic-items-a-z',
      );
      const magicItemsAzText = String(
        (magicItemsAz?.data as { text?: unknown })?.text ?? '',
      );
      // The 240 individual magic items remain their own records; the A-Z intro
      // stops at the first item heading.
      expect(magicItemsAzText).not.toContain('Adamantine Armor');

      const sampleTraps = pack.records.find(
        (r) => r.key === 'rule:sample-traps',
      );
      const sampleTrapsText = String(
        (sampleTraps?.data as { text?: unknown })?.text ?? '',
      );
      // The 8 sample traps remain hazard records; the group intro stops at the
      // first trap heading.
      expect(sampleTrapsText).not.toContain('Collapsing Roof');
    });
  });

  describe('creature experience points (eshyra-o9bd.18.5)', () => {
    const creatures = pack.records.filter((r) => r.kind === 'creature');
    const xpOf = (key: string): unknown =>
      (
        creatures.find((r) => r.key === key)?.data as {
          experiencePoints?: unknown;
        }
      )?.experiencePoints;

    it('every creature carries its printed XP award', () => {
      expect(creatures).toHaveLength(317);
      expect(
        creatures.filter(
          (r) =>
            typeof (r.data as { experiencePoints?: unknown })
              .experiencePoints !== 'number',
        ),
      ).toEqual([]);
    });

    it('distinguishes the two printed CR 0 awards', () => {
      // Source-verified: the SRD prints "Challenge 0 (10 XP)" for 27 creatures
      // and "Challenge 0 (0 XP)" for exactly two (Frog, Sea Horse).
      expect(xpOf('creature:baboon')).toBe(10);
      expect(xpOf('creature:shrieker')).toBe(10);
      expect(xpOf('creature:frog')).toBe(0);
      expect(xpOf('creature:sea-horse')).toBe(0);
      const cr0 = creatures.filter(
        (r) =>
          (r.data as { challengeRating?: unknown }).challengeRating === '0',
      );
      expect(cr0).toHaveLength(29);
      expect(
        cr0.filter(
          (r) =>
            (r.data as { experiencePoints?: unknown }).experiencePoints === 0,
        ),
      ).toHaveLength(2);
    });

    it('round-trips a comma-separated printed XP value', () => {
      expect(xpOf('creature:aboleth')).toBe(5900);
      expect(xpOf('creature:tarrasque')).toBe(155000);
    });
  });

  describe('creature statline semantics (eshyra-o9bd.18.6)', () => {
    const creatures = pack.records.filter((r) => r.kind === 'creature');
    const dataOf = (key: string): Record<string, unknown> => {
      const found = creatures.find((r) => r.key === key);
      expect(found, key).toBeDefined();
      return found?.data as Record<string, unknown>;
    };

    it('every creature carries a structured AC with verbatim sourceText and a structured HP with the printed dice formula', () => {
      expect(creatures).toHaveLength(317);
      for (const record of creatures) {
        const data = record.data as {
          armorClass?: { value?: unknown; sourceText?: unknown };
          hitPoints?: { value?: unknown; formula?: unknown };
          speedSourceText?: unknown;
        };
        expect(typeof data.armorClass?.value, record.key).toBe('number');
        expect(typeof data.armorClass?.sourceText, record.key).toBe('string');
        expect(typeof data.hitPoints?.value, record.key).toBe('number');
        expect(typeof data.hitPoints?.formula, record.key).toBe('string');
        expect(typeof data.speedSourceText, record.key).toBe('string');
      }
    });

    it('preserves armor-source parentheticals and conditional AC variants', () => {
      expect(dataOf('creature:goblin').armorClass).toEqual({
        value: 15,
        source: 'leather armor, shield',
        sourceText: '15 (leather armor, shield)',
      });
      // Spell-adjusted alternates (eshyra-o9bd.18.6.1).
      expect(dataOf('creature:mage').armorClass).toEqual({
        value: 12,
        variants: [{ value: 15, condition: 'with mage armor' }],
        sourceText: '12 (15 with mage armor)',
      });
      expect(dataOf('creature:druid').armorClass).toEqual({
        value: 11,
        variants: [{ value: 16, condition: 'with barkskin' }],
        sourceText: '11 (16 with barkskin)',
      });
      // Comma-separated conditional (Ankheg prone).
      expect(dataOf('creature:ankheg').armorClass).toEqual({
        value: 14,
        source: 'natural armor',
        variants: [{ value: 11, condition: 'while prone' }],
        sourceText: '14 (natural armor), 11 while prone',
      });
      // Dual-form lycanthrope AC with a wrapped source line (Werewolf).
      expect(dataOf('creature:werewolf').armorClass).toEqual({
        value: 11,
        condition: 'in humanoid form',
        variants: [
          {
            value: 12,
            source: 'natural armor',
            condition: 'in wolf or hybrid form',
          },
        ],
        sourceText:
          '11 in humanoid form, 12 (natural armor) in wolf or hybrid form',
      });
    });

    it('preserves HP formulas alongside the printed average (eshyra-o9bd.18.6.2)', () => {
      expect(dataOf('creature:goblin').hitPoints).toEqual({
        value: 7,
        formula: '2d6',
      });
      expect(dataOf('creature:werebear').hitPoints).toEqual({
        value: 135,
        formula: '18d8 + 54',
      });
      expect(dataOf('creature:tarrasque').hitPoints).toEqual({
        value: 676,
        formula: '33d20 + 330',
      });
    });

    it('keeps the Werebear form speeds OUT of the unconditional base modes (eshyra-o9bd.18.6.3)', () => {
      const werebear = dataOf('creature:werebear');
      expect(werebear.speed).toEqual({ walk: 30 });
      expect(werebear.speedVariants).toEqual([
        {
          condition: 'in bear or hybrid form',
          speed: { walk: 40, climb: 30 },
        },
      ]);
      const werewolf = dataOf('creature:werewolf');
      expect(werewolf.speed).toEqual({ walk: 30 });
      expect(werewolf.speedVariants).toEqual([
        { condition: 'in wolf form', speed: { walk: 40 } },
      ]);
    });

    it('models hover as a deterministic field on exactly the printed hover creatures', () => {
      const ghost = dataOf('creature:ghost');
      expect(ghost.speed).toEqual({ walk: 0, fly: 40 });
      expect(ghost.hover).toBe(true);
      expect(ghost.speedSourceText).toBe('0 ft., fly 40 ft. (hover)');
      expect(
        creatures.filter((r) => (r.data as { hover?: unknown }).hover === true),
      ).toHaveLength(7);
    });
  });

  describe('creature/NPC lore boundary regression (eshyra-76b7)', () => {
    const creatures = pack.records.filter((r) => r.kind === 'creature');
    function creatureData(key: string): Record<string, unknown> {
      const found = creatures.find((r) => r.key === key);
      if (found === undefined) throw new Error(`missing creature ${key}`);
      return found.data as Record<string, unknown>;
    }
    function mechanicalTexts(data: Record<string, unknown>): string[] {
      const entries = (value: unknown): string[] =>
        Array.isArray(value)
          ? value.map((e) => String((e as { text?: unknown }).text ?? ''))
          : [];
      const legendary = data.legendaryActions as
        | { entries?: unknown }
        | undefined;
      return [
        ...entries(data.actions),
        ...entries(data.reactions),
        ...entries(legendary?.entries),
      ];
    }

    it('acolyte Club action is mechanical-only; lore is in description', () => {
      const data = creatureData('creature:acolyte');
      const club = (data.actions as { name: string; text: string }[])[0];
      expect(club.name).toBe('Club');
      expect(club.text).not.toContain('Acolytes are');
      expect(club.text.endsWith('bludgeoning damage.')).toBe(true);
      expect(String(data.description)).toContain(
        'Acolytes are junior members of a clergy',
      );
    });

    it('knight Parry reaction is mechanical-only; lore is in description', () => {
      const data = creatureData('creature:knight');
      const parry = (data.reactions as { name: string; text: string }[])[0];
      expect(parry.name).toBe('Parry');
      expect(parry.text).not.toContain('Knights are');
      expect(String(data.description)).toContain(
        'Knights are warriors who pledge service',
      );
    });

    it('ogre-zombie Morningstar does not contain the appendix intro prose', () => {
      const data = creatureData('creature:ogre-zombie');
      for (const text of mechanicalTexts(data)) {
        expect(text).not.toContain('This appendix contains statistics');
      }
      // The appendix intro is the appendix's, not this creature's: it is not
      // attached to ogre-zombie in any form (it lives in the MM-A rule below).
      expect(data.description).toBeUndefined();
    });

    it('a beast lore case (mastiff) preserves source prose in description', () => {
      const data = creatureData('creature:mastiff');
      const bite = (data.actions as { name: string; text: string }[])[0];
      expect(bite.text).not.toContain('Mastiffs are');
      expect(String(data.description)).toContain(
        'Mastiffs are impressive hounds prized by humanoids',
      );
    });

    it('captures the Appendix MM-A intro prose as its own rule (p366)', () => {
      const rule = pack.records.find(
        (r) => r.key === 'rule:appendix-mm-a-miscellaneous-creatures',
      );
      expect(rule).toBeDefined();
      expect(rule?.kind).toBe('rule');
      expect(rule?.name).toBe('Appendix MM-A: Miscellaneous Creatures');
      expect(rule?.source).toBe('SRD 5.1 p. 366');
      const text = String((rule?.data as { text?: unknown })?.text ?? '');
      expect(text).toContain(
        'This appendix contains statistics for various animals, vermin, and other critters.',
      );
      expect(text).toContain(
        'The stat blocks are organized alphabetically by creature name.',
      );
    });

    it('no creature action/reaction/legendary text carries lore/document prose bleed', () => {
      // Broad invariant over the whole pack: the structure audit reports no
      // creature stat-block prose-bleed findings, and the Appendix MM-A intro
      // prose appears in NO creature stat-block text (it lives only in the rule).
      const findings = auditSrdStructure(pack).filter(
        (f) => f.category === 'creature-stat-block-prose-bleed',
      );
      expect(findings).toEqual([]);
      for (const creature of creatures) {
        for (const text of mechanicalTexts(
          creature.data as Record<string, unknown>,
        )) {
          expect(text).not.toContain('This appendix contains statistics');
          expect(text).not.toContain(
            'stat blocks are organized alphabetically',
          );
        }
      }
    });
  });

  describe('subclass-granted feature regression (loreweaver-fak)', () => {
    const features = pack.records.filter((record) => record.kind === 'feature');

    function featureProjection(source: string) {
      return features
        .filter(
          (record) => (record.data as { source?: unknown }).source === source,
        )
        .map((record) => ({
          name: record.name,
          level: (record.data as { level?: unknown }).level,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    it('keeps the exact reviewed feature count for every SRD subclass', () => {
      const counts = new Map<string, number>();
      for (const record of features) {
        const source = (record.data as { source?: unknown }).source;
        if (typeof source === 'string' && source.startsWith('subclass:')) {
          counts.set(source, (counts.get(source) ?? 0) + 1);
        }
      }

      // eshyra-0m9.13 recovered subclass features whose headings/lead-ins the
      // boundary detector previously missed (see the feature-count note above):
      //   circle-of-the-land 2 -> 6 (+Circle Spells, Land's Stride, Nature's
      //     Ward, Nature's Sanctuary) = the full SRD set (Bonus Cantrip, Natural
      //     Recovery, Circle Spells, Land's Stride, Nature's Ward, Nature's
      //     Sanctuary);
      //   college-of-lore 2 -> 4 (+Cutting Words in 0m9.13; +Bonus Proficiencies
      //     in eshyra-tzl via the now-recognized "When you join … at 3rd level"
      //     lead-in) = the full SRD set;
      //   draconic-bloodline 4 -> 5 (+Draconic Resilience);
      //   hunter 2 -> 4 (+Hunter's Prey, Superior Hunter's Defense);
      //   life-domain 4 -> 6 (+Disciple of Life, Channel Divinity: Preserve
      //     Life) = the full SRD set;
      //   the-fiend 2 -> 4 (+Dark One's Blessing, Dark One's Own Luck) = full set;
      //   thief 3 -> 5 (+Use Magic Device, Thief's Reflexes) = full set.
      // oath-of-devotion 3 -> 4 (eshyra-tzl): its 3rd-level "Channel Divinity"
      // feature (Sacred Weapon + Turn the Unholy options) now emits via the
      // now-recognized "When you take this oath at 3rd level" lead-in, consistent
      // with the Cleric/Life Domain Channel Divinity feature precedent. The
      // subclass:oath-of-devotion blurb (parseSubclasses) is unchanged.
      expect(Object.fromEntries([...counts.entries()].sort())).toEqual({
        'subclass:champion': 5,
        'subclass:circle-of-the-land': 6,
        'subclass:college-of-lore': 4,
        'subclass:draconic-bloodline': 5,
        'subclass:hunter': 4,
        'subclass:life-domain': 6,
        'subclass:oath-of-devotion': 4,
        'subclass:path-of-the-berserker': 4,
        'subclass:school-of-evocation': 5,
        'subclass:the-fiend': 4,
        'subclass:thief': 5,
        'subclass:way-of-the-open-hand': 4,
      });
    });

    it('attributes Oath of Devotion features to the subclass at correct levels', () => {
      // Channel Divinity (3rd) recovered in eshyra-tzl; projection is sorted by
      // name, so it sits first.
      expect(featureProjection('subclass:oath-of-devotion')).toEqual([
        { name: 'Aura of Devotion', level: 7 },
        { name: 'Channel Divinity', level: 3 },
        { name: 'Holy Nimbus', level: 20 },
        { name: 'Purity of Spirit', level: 15 },
      ]);

      const oathFeatureNames = new Set([
        'Aura of Devotion',
        'Channel Divinity',
        'Holy Nimbus',
        'Purity of Spirit',
      ]);
      expect(
        features.filter(
          (record) =>
            (record.data as { source?: unknown }).source === 'class:paladin' &&
            oathFeatureNames.has(record.name),
        ),
      ).toEqual([]);
    });

    it('emits every Path of the Berserker feature at its grant level', () => {
      expect(featureProjection('subclass:path-of-the-berserker')).toEqual([
        { name: 'Frenzy', level: 3 },
        { name: 'Intimidating Presence', level: 10 },
        { name: 'Mindless Rage', level: 6 },
        { name: 'Retaliation', level: 14 },
      ]);
    });

    it('emits the complete SRD Barbarian base-class feature set at their grant levels (eshyra-7tc, eshyra-ai9)', () => {
      // The Classes slice begins after the sliced-away "Barbarian" chapter
      // heading; parseFeatures' implicit Barbarian class context recovers the
      // base features (previously dropped entirely). Unarmored Defense (1st) is
      // recovered by the eshyra-ai9 row-stitching fix that strips the Barbarian
      // table's trailing Rages/Rage Damage numeric columns before reuniting the
      // wrapped feature cell, so it is its own record rather than swallowed into
      // Rage. This is the full 14-feature SRD 5.1 Barbarian base set.
      expect(featureProjection('class:barbarian')).toEqual([
        { name: 'Ability Score Improvement', level: 4 },
        { name: 'Brutal Critical', level: 9 },
        { name: 'Danger Sense', level: 2 },
        { name: 'Extra Attack', level: 5 },
        { name: 'Fast Movement', level: 5 },
        { name: 'Feral Instinct', level: 7 },
        { name: 'Indomitable Might', level: 18 },
        { name: 'Persistent Rage', level: 15 },
        { name: 'Primal Champion', level: 20 },
        { name: 'Primal Path', level: 3 },
        { name: 'Rage', level: 1 },
        { name: 'Reckless Attack', level: 2 },
        { name: 'Relentless Rage', level: 11 },
        { name: 'Unarmored Defense', level: 1 },
      ]);
    });

    it('bounds the Oath of Devotion description to its overview (eshyra-4a7.2)', () => {
      // Before eshyra-4a7.2 the subclass description ran past the Oath Spells
      // table to swallow the Aura of Devotion / Purity of Spirit / Holy Nimbus
      // feature bodies. The bounded-span parser now stops at the first non-section
      // feature heading, so the blurb is just the archetype overview and the
      // features live only in their own `feature:oath-of-devotion:*` records. The
      // body-font "Paladin" spell-table cell (h≈8.9) is still not mistaken for
      // the parent-class heading (the original loreweaver-fak concern).
      const oath = pack.records.find(
        (record) => record.key === 'subclass:oath-of-devotion',
      );
      const data = oath?.data as {
        description?: unknown;
        sections?: unknown;
        spellTableRefs?: unknown;
      };
      expect(typeof data.description).toBe('string');
      expect(data.description).toContain(
        'binds a paladin to the loftiest ideals',
      );
      expect(data.description).not.toContain('Oath of Devotion Spells');
      expect(data.description).not.toContain('Aura of Devotion');
      expect(data.description).not.toContain('Holy Nimbus');
    });

    it('represents Tenets of Devotion as a named section on subclass:oath-of-devotion (eshyra-citg)', () => {
      const oath = pack.records.find(
        (record) => record.key === 'subclass:oath-of-devotion',
      );
      const data = oath?.data as {
        sections?: Array<{ name: string; text: string }>;
        spellTableRefs?: string[];
      };
      expect(Array.isArray(data.sections)).toBe(true);
      expect(data.sections).toHaveLength(1);
      expect(data.sections?.[0].name).toBe('Tenets of Devotion');
      const tenetsText = data.sections?.[0].text ?? '';
      expect(tenetsText).toContain('Honesty');
      expect(tenetsText).toContain('Courage');
      expect(tenetsText).toContain('Compassion');
      expect(tenetsText).toContain('Honor');
      expect(tenetsText).toContain('Duty');
      // Spell table rows are not duplicated into sections
      expect(tenetsText).not.toContain('protection from evil and good');
    });

    it('subclass:oath-of-devotion spellTableRefs still includes the spell table (eshyra-4a7.6)', () => {
      const oath = pack.records.find(
        (record) => record.key === 'subclass:oath-of-devotion',
      );
      const spellTableRefs = (oath?.data as { spellTableRefs?: unknown })
        ?.spellTableRefs;
      expect(Array.isArray(spellTableRefs)).toBe(true);
      expect(spellTableRefs).toContain('table:oath-of-devotion-spells');
    });

    it('represents subclass spell-table intro prose without duplicating table rows', () => {
      const text = (key: string): string => {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key}`).toBeDefined();
        return (record?.data as { text: string })?.text;
      };
      const oath = text('rule:oath-of-devotion-oath-spells');
      expect(oath).toContain(
        'You gain oath spells at the paladin levels listed',
      );
      expect(oath).not.toContain('protection from evil and good');

      const fiend = text('rule:the-fiend-expanded-spell-list');
      expect(fiend).toContain(
        'The Fiend lets you choose from an expanded list of spells',
      );
      expect(fiend).toContain('added to the warlock spell list for you');
      expect(fiend).not.toContain('burning hands');
    });
  });

  // eshyra-vk23.5: every subclass exposes its granted features in level order,
  // directly on `data.features` and as an explicit `data.featuresByLevel`
  // projection, so simple consumers and the DM model read the progression in
  // play order without joining feature refs by hand. Before this the flat list
  // was sorted by key, so Champion listed its level-10 Additional Fighting Style
  // ahead of its level-3 Improved Critical.
  describe('ordered subclass progression (eshyra-vk23.5)', () => {
    const features = pack.records.filter((record) => record.kind === 'feature');
    const featureLevel = new Map(
      features.map((record) => [
        record.key,
        (record.data as { level?: unknown }).level,
      ]),
    );
    const subclasses = pack.records.filter(
      (record) => record.kind === 'subclass',
    );

    it('covers all 12 subclasses with a featuresByLevel projection', () => {
      expect(subclasses).toHaveLength(12);
      for (const subclass of subclasses) {
        const data = subclass.data as {
          features?: unknown;
          featuresByLevel?: unknown;
        };
        expect(Array.isArray(data.features), `${subclass.key} features`).toBe(
          true,
        );
        expect(
          Array.isArray(data.featuresByLevel),
          `${subclass.key} featuresByLevel`,
        ).toBe(true);
      }
    });

    it('orders every subclass feature list and grouping by grant level', () => {
      for (const subclass of subclasses) {
        const data = subclass.data as {
          features: string[];
          featuresByLevel: Array<{ level: number; features: string[] }>;
        };

        // The flat list is non-decreasing in grant level.
        const flatLevels = data.features.map((key) => featureLevel.get(key));
        for (const level of flatLevels) {
          expect(typeof level, `${subclass.key} feature level`).toBe('number');
        }
        const sortedFlatLevels = [...(flatLevels as number[])].sort(
          (a, b) => a - b,
        );
        expect(flatLevels, `${subclass.key} flat order`).toEqual(
          sortedFlatLevels,
        );

        // The grouped projection is strictly ascending in level, each row's
        // refs all sit at that level, and flattening it reproduces the flat list
        // exactly (same refs, same order) — no ref is dropped, added, or moved.
        let previousLevel = 0;
        for (const row of data.featuresByLevel) {
          expect(row.level, `${subclass.key} ascending levels`).toBeGreaterThan(
            previousLevel,
          );
          previousLevel = row.level;
          expect(
            row.features.length,
            `${subclass.key} non-empty row`,
          ).toBeGreaterThan(0);
          for (const key of row.features) {
            expect(featureLevel.get(key), `${subclass.key} ${key} level`).toBe(
              row.level,
            );
          }
        }
        expect(
          data.featuresByLevel.flatMap((row) => row.features),
          `${subclass.key} grouped vs flat`,
        ).toEqual(data.features);
      }
    });

    it('presents Champion progression at levels 3, 7, 10, 15, and 18 in order', () => {
      const champion = pack.records.find(
        (record) => record.key === 'subclass:champion',
      );
      const data = champion?.data as {
        features: string[];
        featuresByLevel: Array<{ level: number; features: string[] }>;
      };
      expect(data.features).toEqual([
        'feature:champion:improved-critical',
        'feature:champion:remarkable-athlete',
        'feature:champion:additional-fighting-style',
        'feature:champion:superior-critical',
        'feature:champion:survivor',
      ]);
      expect(data.featuresByLevel).toEqual([
        { level: 3, features: ['feature:champion:improved-critical'] },
        { level: 7, features: ['feature:champion:remarkable-athlete'] },
        { level: 10, features: ['feature:champion:additional-fighting-style'] },
        { level: 15, features: ['feature:champion:superior-critical'] },
        { level: 18, features: ['feature:champion:survivor'] },
      ]);
    });

    it('groups multiple same-level features into one Life Domain row', () => {
      const lifeDomain = pack.records.find(
        (record) => record.key === 'subclass:life-domain',
      );
      const data = lifeDomain?.data as {
        featuresByLevel: Array<{ level: number; features: string[] }>;
      };
      const levelOneRow = data.featuresByLevel.find((row) => row.level === 1);
      expect(levelOneRow?.features).toEqual([
        'feature:life-domain:bonus-proficiency',
        'feature:life-domain:disciple-of-life',
      ]);
    });
  });

  // eshyra-0m9.13 feature-boundary regression on the committed pack. The
  // extraction-layer band fix removed the class proficiency setup block from
  // every class first feature, and the parser-layer heading/lead-in fix split
  // out subclass/class features that the previous detector swallowed into the
  // preceding feature's body. These assertions pin both ends against the
  // committed pack so the corruption cannot return.
  describe('feature boundary regression (eshyra-0m9.13)', () => {
    const features = pack.records.filter((record) => record.kind === 'feature');
    const byKey = new Map(features.map((record) => [record.key, record]));
    // Reconstructs the full printed feature body: `description` plus, for a
    // class Spellcasting/Pact Magic feature (eshyra-o9bd.19.2.2.4), each
    // `data.sections[].name`/`text` in print order. These body-boundary
    // regressions predate `sections` and must keep holding over the WHOLE
    // body, not just the now-shorter intro `description`.
    const descOf = (key: string): string => {
      const record = byKey.get(key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      const data = record?.data as {
        description?: unknown;
        sections?: unknown;
      };
      expect(typeof data.description).toBe('string');
      const description = data.description as string;
      const sections = Array.isArray(data.sections)
        ? (data.sections as ReadonlyArray<{ name: string; text: string }>)
        : undefined;
      if (sections === undefined || sections.length === 0) return description;
      return [description, ...sections.flatMap((s) => [s.name, s.text])]
        .join(' ')
        .trim();
    };
    const levelOf = (key: string): unknown =>
      (byKey.get(key)?.data as { level?: unknown })?.level;

    const SETUP_LABEL = /\b(?:Armor|Weapons|Tools|Saving Throws|Skills):/;

    // The 8 class first features that previously absorbed the proficiency setup
    // block via the two-column-table reading-order bug.
    // feature:wizard:cantrips -> feature:wizard:spellcasting
    // (eshyra-o9bd.19.2.2.4): the parser-artifact Cantrips record is retired;
    // Wizard's actual first-printed feature is (and was) Spellcasting itself.
    const FIRST_FEATURE_KEYS: readonly string[] = [
      'feature:bard:spellcasting',
      'feature:cleric:spellcasting',
      'feature:druid:druidic',
      'feature:monk:martial-arts',
      'feature:paladin:divine-sense',
      'feature:ranger:favored-enemy',
      'feature:warlock:otherworldly-patron',
      'feature:wizard:spellcasting',
    ];

    it('no class first feature carries the proficiency setup block', () => {
      for (const key of FIRST_FEATURE_KEYS) {
        expect(
          SETUP_LABEL.test(descOf(key)),
          `${key} carries a setup label`,
        ).toBe(false);
      }
    });

    it('the structure audit reports zero feature setup-label bleed', () => {
      const bleed = auditSrdStructure(pack).filter(
        (finding) => finding.category === 'feature-setup-label-bleed',
      );
      expect(bleed).toEqual([]);
    });

    it('completes the Bard Spellcasting body past its displaced continuation', () => {
      const body = descOf('feature:bard:spellcasting');
      // The intro continuation ("Your spells are part …") and the subsequent
      // spellcasting subsections were displaced past the table pre-fix.
      expect(body).toContain('Your spells are part of your vast repertoire');
      expect(body).toContain('Spell Slots');
    });

    it('keeps spellcasting mechanics on the canonical spellcasting feature', () => {
      // eshyra-o9bd.19.2.2.4: the parser-artifact Cantrips/Spellbook records
      // this test used to check are retired ("trimmed" keys that no longer
      // exist at all — see the "5 retired keys" test below). The invariant
      // those records' absence protected — the class-grantor Spellcasting
      // feature is the SOLE owner of this text, nothing else on the pack
      // duplicates or bleeds it — now reduces to: the canonical owner's full
      // reconstructed body (description + sections) contains every expected
      // phrase.
      const expected: ReadonlyArray<
        readonly [ownerKey: string, phrases: readonly string[]]
      > = [
        [
          'feature:cleric:spellcasting',
          [
            'Preparing and Casting Spells',
            'Wisdom is your spellcasting ability for your cleric spells',
          ],
        ],
        [
          'feature:druid:spellcasting',
          [
            'Preparing and Casting Spells',
            'Wisdom is your spellcasting ability for your druid spells',
          ],
        ],
        [
          'feature:sorcerer:spellcasting',
          [
            'Spell Slots',
            'Charisma is your spellcasting ability for your sorcerer spells',
          ],
        ],
        [
          'feature:wizard:spellcasting',
          [
            'At 1st level, you know three cantrips',
            'At 1st level, you have a spellbook containing six',
            'Preparing and Casting Spells',
            'Intelligence is your spellcasting ability for your wizard spells',
          ],
        ],
      ];

      for (const [ownerKey, phrases] of expected) {
        const owner = descOf(ownerKey);
        for (const phrase of phrases) {
          expect(owner, `${ownerKey} missing ${phrase}`).toContain(phrase);
        }
      }
    });

    // Previously-swallowed headings now stand as their own records at their SRD
    // grant levels (curly apostrophe, colon, and "Also"/"By"/enumerated lead-ins).
    const RECOVERED: ReadonlyArray<readonly [key: string, level: number]> = [
      ['feature:life-domain:disciple-of-life', 1],
      ['feature:life-domain:channel-divinity-preserve-life', 2],
      ['feature:hunter:hunters-prey', 3],
      ['feature:hunter:superior-hunters-defense', 15],
      ['feature:circle-of-the-land:circle-spells', 3],
      ['feature:circle-of-the-land:lands-stride', 6],
      ['feature:circle-of-the-land:natures-ward', 10],
      ['feature:circle-of-the-land:natures-sanctuary', 14],
      ['feature:thief:use-magic-device', 13],
      ['feature:thief:thiefs-reflexes', 17],
      ['feature:rogue:reliable-talent', 11],
      ['feature:rogue:slippery-mind', 15],
      ['feature:ranger:lands-stride', 8],
      ['feature:college-of-lore:cutting-words', 3],
      ['feature:draconic-bloodline:draconic-resilience', 1],
      ['feature:the-fiend:dark-ones-blessing', 1],
      ['feature:the-fiend:dark-ones-own-luck', 6],
    ];

    it('emits each recovered swallowed feature at its SRD grant level', () => {
      for (const [key, level] of RECOVERED) {
        expect(byKey.has(key), `expected ${key} in the committed pack`).toBe(
          true,
        );
        expect(levelOf(key), `${key} grant level`).toBe(level);
      }
    });

    it('the previously-swallowing feature no longer absorbs the recovered headings', () => {
      expect(descOf('feature:life-domain:bonus-proficiency')).not.toMatch(
        /Disciple of Life|Preserve Life/,
      );
      expect(descOf('feature:hunter:multiattack')).not.toMatch(
        /Superior Hunter’s Defense/,
      );
      expect(descOf('feature:circle-of-the-land:natural-recovery')).not.toMatch(
        /Land’s Stride|Nature’s Ward|Nature’s Sanctuary/,
      );
      expect(descOf('feature:thief:supreme-sneak')).not.toMatch(
        /Use Magic Device|Thief’s Reflexes/,
      );
    });
  });

  // eshyra-0m9.14 progression-table row-stitching regression on the committed
  // pack. SRD class tables wrap a feature cell across two extracted lines when
  // the text exceeds its column width; stitching the continuation back onto its
  // row before feature detection fixes two failure modes: a repeated feature
  // losing its earliest grant level / canonical name to a later un-wrapped row,
  // and a wrapped first/only-grant cell being truncated so the feature gets
  // swallowed into the preceding feature's body. These assertions pin the
  // committed pack so the corruption cannot return.
  describe('progression-table row-stitching regression (eshyra-0m9.14)', () => {
    const features = pack.records.filter((record) => record.kind === 'feature');
    const byKey = new Map(features.map((record) => [record.key, record]));
    const levelOf = (key: string): unknown =>
      (byKey.get(key)?.data as { level?: unknown })?.level;
    // Reconstructs the full printed feature body (description + sections, in
    // print order — eshyra-o9bd.19.2.2.4) so this predates-`sections` body-
    // boundary regression keeps holding over the whole body.
    const descOf = (key: string): string => {
      const data = byKey.get(key)?.data as
        | { description?: unknown; sections?: unknown }
        | undefined;
      const description =
        typeof data?.description === 'string' ? data.description : '';
      const sections = Array.isArray(data?.sections)
        ? (data?.sections as ReadonlyArray<{ name: string; text: string }>)
        : undefined;
      if (sections === undefined || sections.length === 0) return description;
      return [description, ...sections.flatMap((s) => [s.name, s.text])]
        .join(' ')
        .trim();
    };

    it('emits Fighter Indomitable under its canonical heading at its earliest grant', () => {
      expect(byKey.has('feature:fighter:indomitable')).toBe(true);
      expect(byKey.get('feature:fighter:indomitable')?.name).toBe(
        'Indomitable',
      );
      expect(levelOf('feature:fighter:indomitable')).toBe(9);
      // The bogus key built from the wrapped 17th-level "(three uses)" cell is gone.
      expect(byKey.has('feature:fighter:indomitable-three-uses')).toBe(false);
      // No feature name carries a repeated-use progression parenthetical.
      expect(
        features.some((record) =>
          /\((?:one|two|three) uses?\)/.test(record.name),
        ),
      ).toBe(false);
      // The usage progression stays in the body.
      expect(descOf('feature:fighter:indomitable')).toMatch(
        /twice between long rests/,
      );
    });

    it('takes the earliest (wrapped) grant level for repeated class features', () => {
      // Druid/Bard ASI/Magical Secrets first grants wrap across two lines; the
      // un-wrapped later rows must no longer win the level.
      expect(levelOf('feature:druid:ability-score-improvement')).toBe(4);
      expect(levelOf('feature:bard:magical-secrets')).toBe(10);
    });

    it('emits the base-class features whose only grant cell wrapped', () => {
      // Previously truncated to "Sorcerous"/"Pact" and swallowed into the
      // preceding feature; stitching completes the cell so they stand alone.
      expect(byKey.has('feature:sorcerer:sorcerous-origin')).toBe(true);
      expect(levelOf('feature:sorcerer:sorcerous-origin')).toBe(1);
      expect(byKey.has('feature:warlock:pact-magic')).toBe(true);
      expect(levelOf('feature:warlock:pact-magic')).toBe(1);
    });

    it('the preceding feature no longer absorbs the recovered base-class headings', () => {
      // feature:sorcerer:cantrips -> feature:sorcerer:spellcasting
      // (eshyra-o9bd.19.2.2.4): the parser-artifact Cantrips record is
      // retired; its text is now the "Cantrips" entry of
      // feature:sorcerer:spellcasting's own `data.sections`, checked here via
      // the full reconstructed body.
      expect(descOf('feature:sorcerer:spellcasting')).not.toMatch(
        /Sorcerous Origin/,
      );
      expect(descOf('feature:warlock:otherworldly-patron')).not.toMatch(
        /Pact Magic/,
      );
    });
  });

  // eshyra-o9bd.19.2.2.4: class Spellcasting/Pact Magic subfeature granularity
  // uniform from printed structure. The feature parser's class-grantor
  // prose-lead-in fallback no longer promotes a class feature's own printed
  // 12pt subheading to its own record; the 5 resulting parser-artifact
  // records are retired, and every class Spellcasting/Pact Magic feature
  // carries its printed subheadings as `data.sections` instead.
  describe('class Spellcasting/Pact Magic sections (eshyra-o9bd.19.2.2.4)', () => {
    const features = pack.records.filter((record) => record.kind === 'feature');
    const byKey = new Map(features.map((record) => [record.key, record]));

    const RETIRED_KEYS: readonly string[] = [
      'feature:cleric:cantrips',
      'feature:druid:cantrips',
      'feature:sorcerer:cantrips',
      'feature:wizard:cantrips',
      'feature:wizard:spellbook',
    ];

    // Splitting the body into sections must not create or drop a typed
    // mechanics claim. The spell-slot rest clause ("You regain all expended
    // spell slots when you finish a long rest") is the governing source
    // relation for every caster's resource reset, projected uniformly
    // (opus:F-05, eshyra-o9bd.19.3.2).
    it('projects the spell-slot reset on every Spellcasting/Pact Magic record', () => {
      const SPELL_SLOTS_LONG_REST = [
        { resource: 'spell-slots', reset: 'long-rest' },
      ];
      const expected: Readonly<Record<string, unknown>> = {
        'feature:bard:spellcasting': SPELL_SLOTS_LONG_REST,
        'feature:cleric:spellcasting': SPELL_SLOTS_LONG_REST,
        'feature:druid:spellcasting': SPELL_SLOTS_LONG_REST,
        'feature:paladin:spellcasting': SPELL_SLOTS_LONG_REST,
        'feature:ranger:spellcasting': SPELL_SLOTS_LONG_REST,
        'feature:sorcerer:spellcasting': SPELL_SLOTS_LONG_REST,
        'feature:warlock:pact-magic': [
          { resource: 'spell-slots', reset: 'short-or-long-rest' },
        ],
        'feature:wizard:spellcasting': SPELL_SLOTS_LONG_REST,
      };
      for (const [key, resources] of Object.entries(expected)) {
        expect(byKey.has(key), key).toBe(true);
        expect(
          (
            byKey.get(key)?.data as
              | { mechanics?: { resources?: unknown } }
              | undefined
          )?.mechanics?.resources,
          key,
        ).toEqual(resources);
      }
    });

    it('the 5 retired parser-artifact keys are absent from the committed pack', () => {
      for (const key of RETIRED_KEYS) {
        expect(byKey.has(key), `${key} should be retired`).toBe(false);
      }
    });

    const SECTION_NAMES_BY_KEY: Readonly<Record<string, readonly string[]>> = {
      'feature:bard:spellcasting': [
        'Cantrips',
        'Spell Slots',
        'Spells Known of 1st Level and Higher',
        'Spellcasting Ability',
        'Ritual Casting',
        'Spellcasting Focus',
      ],
      'feature:cleric:spellcasting': [
        'Cantrips',
        'Preparing and Casting Spells',
        'Spellcasting Ability',
        'Ritual Casting',
        'Spellcasting Focus',
      ],
      'feature:druid:spellcasting': [
        'Cantrips',
        'Preparing and Casting Spells',
        'Spellcasting Ability',
        'Ritual Casting',
        'Spellcasting Focus',
      ],
      'feature:paladin:spellcasting': [
        'Preparing and Casting Spells',
        'Spellcasting Ability',
        'Spellcasting Focus',
      ],
      'feature:ranger:spellcasting': [
        'Spell Slots',
        'Spells Known of 1st Level and Higher',
        'Spellcasting Ability',
      ],
      'feature:sorcerer:spellcasting': [
        'Cantrips',
        'Spell Slots',
        'Spells Known of 1st Level and Higher',
        'Spellcasting Ability',
        'Spellcasting Focus',
      ],
      'feature:warlock:pact-magic': [
        'Cantrips',
        'Spell Slots',
        'Spells Known of 1st Level and Higher',
        'Spellcasting Ability',
        'Spellcasting Focus',
      ],
      'feature:wizard:spellcasting': [
        'Cantrips',
        'Spellbook',
        'Preparing and Casting Spells',
        'Spellcasting Ability',
        'Ritual Casting',
        'Spellcasting Focus',
        'Learning Spells of 1st Level and Higher',
      ],
    };

    it('every caster carries its printed subheadings as data.sections, in print order', () => {
      for (const [key, names] of Object.entries(SECTION_NAMES_BY_KEY)) {
        const data = byKey.get(key)?.data as
          | { sections?: ReadonlyArray<{ name: string }> }
          | undefined;
        expect(
          data?.sections,
          `expected ${key} in the committed pack`,
        ).toBeDefined();
        expect(
          (data?.sections ?? []).map((s) => s.name),
          key,
        ).toEqual(names);
      }
    });

    it('feature:warlock:pact-magic has 5 sections', () => {
      const data = byKey.get('feature:warlock:pact-magic')?.data as
        | { sections?: readonly unknown[] }
        | undefined;
      expect(data?.sections).toHaveLength(5);
    });

    it("feature:wizard:spellcasting's description is only the intro prose", () => {
      const description = (
        byKey.get('feature:wizard:spellcasting')?.data as {
          description?: unknown;
        }
      )?.description;
      expect(description).toBe(
        'As a student of arcane magic, you have a spellbook containing spells that show the first glimmerings of your true power.',
      );
    });

    it('no feature description contains any of its own section text', () => {
      for (const key of Object.keys(SECTION_NAMES_BY_KEY)) {
        const data = byKey.get(key)?.data as
          | {
              description?: unknown;
              sections?: ReadonlyArray<{ name: string; text: string }>;
            }
          | undefined;
        const description = data?.description;
        expect(typeof description).toBe('string');
        for (const section of data?.sections ?? []) {
          expect(description, `${key} description`).not.toContain(section.name);
          expect(description, `${key} description`).not.toContain(section.text);
        }
      }
    });
  });

  // eshyra-tzl: subclass features whose grant level is stated by a subclass-
  // entry lead-in the parser previously did not recognize ("When you join …",
  // "When you take this oath …") are now emitted at their 3rd-level grant, and
  // the structure audit no longer false-positives on the "Spells Known of 1st
  // Level and Higher" spellcasting sub-heading.
  describe('subclass-entry lead-in recovery + audit refinement (eshyra-tzl)', () => {
    const features = pack.records.filter((record) => record.kind === 'feature');
    const byKey = new Map(features.map((record) => [record.key, record]));
    const levelOf = (key: string): unknown =>
      (byKey.get(key)?.data as { level?: unknown })?.level;
    const descOf = (key: string): string =>
      (byKey.get(key)?.data as { description?: unknown })
        ?.description as string;

    it('emits College of Lore Bonus Proficiencies at its 3rd-level entry grant', () => {
      expect(byKey.has('feature:college-of-lore:bonus-proficiencies')).toBe(
        true,
      );
      expect(levelOf('feature:college-of-lore:bonus-proficiencies')).toBe(3);
    });

    it('emits Oath of Devotion Channel Divinity at level 3 with both options in the body', () => {
      expect(byKey.has('feature:oath-of-devotion:channel-divinity')).toBe(true);
      expect(levelOf('feature:oath-of-devotion:channel-divinity')).toBe(3);
      const body = descOf('feature:oath-of-devotion:channel-divinity');
      expect(body).toMatch(/Sacred Weapon/);
      expect(body).toMatch(/Turn the Unholy/);
    });

    it('the structure audit no longer flags the Pact Magic spellcasting sub-heading', () => {
      const finding = auditSrdStructure(pack).find(
        (f) =>
          f.category === 'swallowed-feature-heading' &&
          f.key === 'feature:warlock:pact-magic',
      );
      expect(finding).toBeUndefined();
    });
  });

  // eshyra-0m9.15: ancestry trait line-wrapping and table bleed. The SRD PDF
  // wraps the Languages line so "Common and <Language>. <prose>" lands on its
  // own line, and interleaves the Dragonborn Draconic Ancestry breath-weapon
  // table between the Speed and Draconic Ancestry traits. Pre-fix this promoted
  // wrapped continuations to bogus traits ("Common and Dwarvish", "Ancestry
  // table") and bled the table into the Speed trait body. These assertions pin
  // the committed pack so the corruption cannot return.
  describe('ancestry trait wrapping + table bleed regression (eshyra-0m9.15)', () => {
    const ancestries = pack.records.filter(
      (record) => record.kind === 'ancestry',
    );
    const traitsOf = (
      record: (typeof ancestries)[number],
    ): ReadonlyArray<{ name: string; text: string }> =>
      ((record.data as { traits?: unknown }).traits ?? []) as ReadonlyArray<{
        name: string;
        text: string;
      }>;

    it('the structure audit reports zero ancestry-bogus-trait findings', () => {
      const bogus = auditSrdStructure(pack).filter(
        (finding) => finding.category === 'ancestry-bogus-trait',
      );
      expect(bogus).toEqual([]);
    });

    it('no ancestry trait name is a wrapped Languages/table line fragment', () => {
      for (const record of ancestries) {
        for (const trait of traitsOf(record)) {
          expect(
            /\b(?:and|or|the|of|table)\b/.test(trait.name),
            `${record.key} trait "${trait.name}" is a wrapped fragment`,
          ).toBe(false);
        }
      }
    });

    it('every Languages trait body is complete (carries its languages + prose)', () => {
      for (const record of ancestries) {
        const languages = traitsOf(record).filter(
          (t) => t.name === 'Languages',
        );
        // Each ancestry has exactly one Languages trait, not a truncated stub
        // plus a bogus "Common and …" continuation.
        expect(languages).toHaveLength(1);
        expect(languages[0].text).toMatch(/You can speak, read, and write \w/);
        // A truncated body ended exactly at "…and write"; a complete one names
        // Common and ends with sentence punctuation.
        expect(languages[0].text).toMatch(/Common/);
        expect(languages[0].text.trim()).toMatch(/[.!?]$/);
      }
    });

    it('the Dragonborn Speed trait is free of the breath-weapon table', () => {
      const dragonborn = ancestries.find((r) => r.name === 'Dragonborn');
      const speed = traitsOf(dragonborn as (typeof ancestries)[number]).find(
        (t) => t.name === 'Speed',
      );
      expect(speed?.text).toBe('Your base walking speed is 30 feet.');
      expect(speed?.text).not.toMatch(/save\)/);
      expect(speed?.text).not.toMatch(/Damage Type/);
    });
  });

  // eshyra-4a7.7: ancestry option-table linkage. The Dragonborn "Draconic
  // Ancestry" trait chooses from a printed option table; that table is emitted
  // as `table:draconic-ancestry` (eshyra-4a7.3) and the trait must carry a
  // structured `tableRefs` link to it so the dragon-type -> damage/breath
  // options are reachable from the ancestry, not only from prose.
  describe('ancestry option-table linkage (eshyra-4a7.7)', () => {
    const ancestries = pack.records.filter((r) => r.kind === 'ancestry');
    const traitsOf = (
      record: (typeof ancestries)[number],
    ): ReadonlyArray<{
      name: string;
      text: string;
      tableRefs?: readonly string[];
    }> =>
      ((record.data as { traits?: unknown }).traits ?? []) as ReadonlyArray<{
        name: string;
        text: string;
        tableRefs?: readonly string[];
      }>;
    const TABLE_REFERENCE =
      /\bthe\s+[A-Z][\w'’/()&-]*(?:\s+[A-Z][\w'’/()&-]*)*\s+table\b/;

    it('links the Dragonborn Draconic Ancestry trait to its option table', () => {
      const dragonborn = ancestries.find((r) => r.name === 'Dragonborn');
      const trait = traitsOf(dragonborn as (typeof ancestries)[number]).find(
        (t) => t.name === 'Draconic Ancestry',
      );
      expect(trait?.tableRefs).toEqual(['table:draconic-ancestry']);
      // The linked table actually exists in the pack and carries the option
      // rows (dragon type -> damage type + breath weapon), so the reference is
      // resolvable to usable structured data.
      const linked = pack.records.find(
        (r) => r.key === 'table:draconic-ancestry',
      );
      expect(linked?.kind).toBe('table');
      expect((linked?.data as { rows: unknown[] })?.rows).toHaveLength(10);
    });

    it('every ancestry trait that names an option table carries a tableRefs link', () => {
      // The structural invariant for this bead: no ancestry source table is
      // referenced only by prose without a structured mapping.
      for (const record of ancestries) {
        for (const trait of traitsOf(record)) {
          if (!TABLE_REFERENCE.test(trait.text)) continue;
          expect(
            (trait.tableRefs ?? []).length,
            `${record.key} trait "${trait.name}" references an option table in prose but has no tableRefs link`,
          ).toBeGreaterThan(0);
        }
      }
    });

    it('the structure audit reports zero ancestry-unlinked-table findings', () => {
      const unlinked = auditSrdStructure(pack).filter(
        (finding) => finding.category === 'ancestry-unlinked-table',
      );
      expect(unlinked).toEqual([]);
    });
  });

  // `EXPECTED_SRD_5_1_CREATURE_NAMES` (loreweaver-0m9.5.14) is a reviewed,
  // checked-in baseline — a candidate generated from the vendored PDF, reviewed
  // against the SRD source, then committed (see its doc comment and
  // `npm run generate:dnd5e-srd-creature-names`). This test does NOT derive the
  // expected names at runtime: it compares the committed pack's creature record
  // names against that fixed baseline. Its purpose is regression protection —
  // not a standalone proof of SRD completeness. Once the reviewed baseline is
  // committed, a parser change that drops, adds, or renames a creature record
  // breaks this test until the baseline is regenerated, re-reviewed, and updated
  // in the same change.
  describe('creature name-set regression baseline (loreweaver-0m9.5.14)', () => {
    const creatureRecords = pack.records.filter(
      (record) => record.kind === 'creature',
    );
    // Monster vs NPC are distinguished by the data.category discriminator:
    // only Appendix MM-B NPC records carry category='npc' (loreweaver-bn0).
    const isNpc = (record: (typeof creatureRecords)[number]): boolean =>
      (record.data as { category?: unknown }).category === 'npc';
    const monsterNames = creatureRecords
      .filter((record) => !isNpc(record))
      .map((record) => record.name);
    const npcNames = creatureRecords
      .filter((record) => isNpc(record))
      .map((record) => record.name);

    it('committed pack monster-creature names match the checked-in baseline exactly', () => {
      expect([...monsterNames].sort()).toEqual(
        [...EXPECTED_SRD_5_1_CREATURE_NAMES].sort(),
      );
    });

    it('committed pack NPC-creature names match the checked-in baseline exactly', () => {
      expect([...npcNames].sort()).toEqual(
        [...EXPECTED_SRD_5_1_NPC_NAMES].sort(),
      );
    });

    it('EXPECTED_SRD_5_1_CREATURE_NAMES has no duplicates', () => {
      expect(new Set(EXPECTED_SRD_5_1_CREATURE_NAMES).size).toBe(
        EXPECTED_SRD_5_1_CREATURE_NAMES.length,
      );
    });

    it('EXPECTED_SRD_5_1_NPC_NAMES has no duplicates', () => {
      expect(new Set(EXPECTED_SRD_5_1_NPC_NAMES).size).toBe(
        EXPECTED_SRD_5_1_NPC_NAMES.length,
      );
    });

    it('no NPC name collides with a monster name (unique creature keyspace)', () => {
      const monsterSet = new Set(EXPECTED_SRD_5_1_CREATURE_NAMES);
      const collisions = EXPECTED_SRD_5_1_NPC_NAMES.filter((name) =>
        monsterSet.has(name),
      );
      expect(collisions).toEqual([]);
    });

    it('the monster + NPC baselines sum to the documented creature count', () => {
      // The monster name-set is the 296-creature baseline; the NPC name-set is
      // the 21 Appendix MM-B stat blocks. Together they are the `creature`
      // per-kind count (loreweaver-bn0).
      expect(EXPECTED_SRD_5_1_CREATURE_NAMES).toHaveLength(
        MIN_EXPECTED_SRD_5_1_CREATURES,
      );
      expect(
        EXPECTED_SRD_5_1_CREATURE_NAMES.length +
          EXPECTED_SRD_5_1_NPC_NAMES.length,
      ).toBe(EXPECTED_COUNTS_BY_KIND.creature);
    });
  });

  // loreweaver-ecr: Magic Items A-Z is a two-column section whose body text can
  // interleave item tables, bullets, and neighboring prose with item headings.
  // The importer pins the exact reviewed name set so table/prose text cannot be
  // silently promoted to a `magic-item` record, and recovered two-column ring /
  // staff entries cannot silently disappear.
  describe('magic-item name-set regression baseline (loreweaver-ecr)', () => {
    const magicItems = pack.records.filter(
      (record) => record.kind === 'magic-item',
    );

    function magicItemData(key: string): Record<string, unknown> {
      const record = magicItems.find((r) => r.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return record?.data as Record<string, unknown>;
    }

    function magicItemDescription(key: string): string {
      const data = magicItemData(key);
      expect(typeof data.description).toBe('string');
      return data.description as string;
    }

    it('committed pack magic-item names match the checked-in baseline exactly', () => {
      expect(magicItems.map((record) => record.name).sort()).toEqual(
        [...EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES].sort(),
      );
    });

    it('EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES has no duplicates', () => {
      expect(new Set(EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES).size).toBe(
        EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES.length,
      );
    });

    it('the magic-item baseline length matches the documented count', () => {
      expect(EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES).toHaveLength(
        MIN_EXPECTED_SRD_5_1_MAGIC_ITEMS,
      );
      expect(EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES.length).toBe(
        EXPECTED_COUNTS_BY_KIND['magic-item'],
      );
    });

    it('persists clause-level execution readiness and cannot report zero runtime gaps', () => {
      const clauses = magicItems.flatMap((record) => {
        const readiness = (
          record.data as {
            executionReadiness?: {
              source?: unknown;
              clauses?: readonly {
                readonly clauseId?: string;
                readonly readiness?: string;
                readonly scope?: { readonly kind?: string };
                readonly representation?: unknown;
                readonly engineHooks?: readonly unknown[];
                readonly missingHooks?: readonly unknown[];
              }[];
            };
          }
        ).executionReadiness;
        expect(readiness?.source, record.key).toBe(
          'derived-magic-item-clauses-v1',
        );
        expect(readiness?.clauses?.length, record.key).toBeGreaterThan(0);
        return readiness?.clauses ?? [];
      });
      const counts = Object.fromEntries(
        [...new Set(clauses.map(({ readiness }) => readiness))].map(
          (status) => [
            status,
            clauses.filter(({ readiness }) => readiness === status).length,
          ],
        ),
      );
      // eshyra-o5pb.4.8 (Sol A12): the Dragon Scale Mail Frightful Presence and
      // breath-weapon advantage is one coordinated clause, so the separate
      // dragon-breath-save clause is removed (1370 -> 1369).
      expect(clauses).toHaveLength(1369);
      // eshyra-o9bd.19.4.5.8 (faithful-or-absent): six manual/tome study
      // rewards, the goat-of-terror aura and Nine Lives Stealer's slain-only
      // charge loss became adjudicated clauses (3 -> 11); the goat aura left
      // the engine-pending set and the six study rewards left green; review
      // 19.4.5.9 S3 withheld the Dimensional Shackles restriction (11 -> 12).
      // eshyra-o9bd.19.4.6.1 (faithful-or-absent operations/activation): 43
      // activation sentences (unprinted costs, delivery, creation and trigger
      // predicates that no activation field states exactly) became
      // adjudicated clauses (12 -> 55 with the shackles clause above); no pending
      // or green clause moved.
      // eshyra-o9bd.19.4.6.2 (faithful-or-absent lifecycles, economies,
      // containment and the whole-corpus operations screen): 52 more printed
      // sentences became adjudicated clauses (55 -> 107): unprinted costs
      // across the rest of the corpus, the Manual of Golems gate and ashes,
      // the Orb call cooldown, the Instant Fortress components, the Portable
      // Hole closed-state suffocation, the Rope of Climbing movement command
      // and the Cloak of Displacement suppression (whose state machine is
      // withheld, moving its clause engine-pending -> adjudicated, 792 -> 791).
      // No green clause moved.
      // eshyra-o9bd.19.4.6.4 (review 19.4.6.3): the Necklace of Prayer Beads
      // per-bead dawn gate is withheld (its pool clause engine-pending ->
      // adjudicated, 791 -> 790), the Eversmoking Bottle growth sentence and
      // the second Apparatus lever-10 direction operation each added one
      // adjudicated clause (107 -> 110). No green clause moved.
      // eshyra-o9bd.19.4.6.6 (non-effect triage, bd memory
      // magic-item-faithful-or-absent): the free-text activation predicates,
      // 26 complex state machines, grant control text, containment,
      // spellStore and rollManipulation became adjudicated clauses
      // (110 -> 333). The 66 block-level engine-pending clauses of the
      // withheld blocks left the pending set; each withheld block's bound
      // operations keep one operation-bound engine-pending clause carrying
      // the block's hooks so no operation became executable (+78), and the
      // Efreeti Bottle stopper cooldown added one economy clause (790 ->
      // 803). No green clause moved: the 212 green clauses and the 19 ready
      // operations are unchanged.
      // eshyra-7f0h.3 (review repair of S1): the Candle of Invocation's
      // cast-gate operation binds spell:gate through a castSpell effect and
      // one engine-pending clause (F4 canonical spell execution), so it stays
      // refused (total 1368 -> 1369). No green clause moved.
      // eshyra-o9bd.19.4.6.10: 18 actor/delivery sentences erased by early
      // nulling now survive as adjudicated clauses; Wand of Binding's branch-
      // dependent reaction is carried without a composite typed cost; Winged
      // Boots' worn gate is typed and carried; Sovereign Glue's absent action
      // cost is adjudicated. Net clause population: +19; readiness unchanged.
      // eshyra-o9bd.19.4.6.8 (review 19.4.6.7): the Staff of Swarming Insects,
      // Helm of Brilliance and Ring of Shooting Stars state machines (their
      // activations create repeatable or independently-timed instances) are
      // withheld: three machine clauses engine-pending -> adjudicated, three
      // operation-bound pending clauses keep their operations blocked, and the
      // insect-cloud and ball-lightning effects typed with their printed
      // durations add two pending effect clauses (803 -> 805); the Sun Blade
      // grasp and Ring of Spell Turning wearing sentences add two adjudicated
      // clauses (333 -> 338). Together with the 19.4.6.10 additions above,
      // adjudicated clauses total 357. eshyra-olc5.8 lands seven cooldown and
      // soft-limit economy hooks (engine-pending -> green), while the Ring of
      // X-ray Vision risk effect becomes an exact source-backed adjudication
      // (engine-pending -> adjudicated): final counts are 358 adjudicated,
      // 797 pending, and 219 green.
      // eshyra-olc5.9.2: the three normal-casting-time spell clauses are
      // adjudicated (+3). The Orb scrying clause carries only its own
      // 'scrying (3 charges)' span, so the shared Orb activation sentence keeps
      // its triage clause governing all five casts: final counts are 361
      // adjudicated, 797 pending, and 219 green. No readiness status moves.
      // eshyra-olc5.11.2 adds Cloak of the Bat's spell-linked polymorph effect
      // (one pending clause), adjudicates Rope of Entanglement's creature
      // condition payload (one pending -> adjudicated), and proves F2/F5 item
      // state execution for Animated Shield, Dagger of Venom, Rope of
      // Entanglement, and Wings of Flying (four pending -> green): 361
      // adjudicated, 793 pending, 223 green.
      // eshyra-olc5.11.4 removes Cube of Force spell-contact-loss as an owner
      // operation. Its exact predicate remains on external machine transitions;
      // the enclosing M5 clause remains engine-pending because
      // item_state_event cannot deduct table-defined charges. The former
      // operation-bound candidate and duplicate adjudicated clause leave the
      // census, yielding 360 adjudicated, 792 pending, and 223 green.
      // eshyra-olc5.12.2 lands the grant-anchored cooldown reset hook: the
      // Ring of Djinni cooldown and the Efreeti Bottle stopper clause go
      // engine-pending -> green (792 -> 790 pending, 223 -> 225 green), and the
      // Efreeti remove-stopper operation adds one green operation-bound clause
      // that carries the landed paid-operation hook (225 -> 226 green, 1376 ->
      // 1377 total).
      // The operation stays not ready because its entity-grant and
      // random-procedure clauses remain engine-pending.
      // eshyra-xwau.1 removes the F2 activation-economy hooks per clause only
      // where the clause's operation(s) carry a typed spent activation cost
      // (no global hook landing): the Staff of Swarming Insects insect-cloud
      // payload clause had that hook as its only blocker (engine-pending ->
      // green: 790 -> 789 pending, 226 -> 227 green). Total unchanged.
      // eshyra-c58j removes the F3 lifecycle and F5 identity-link hooks per
      // clause only from creature grants the runtime binds and ends with a
      // fixed printed count and no death-triggered item consequence: after the
      // PR #673 review that is the Elemental Gem alone (the vessels and Horn
      // print no fixed count; the Ring prints a death consequence). Its F2
      // control moves to one hook-free adjudicated clause: one pending -> green
      // (789 -> 788 pending, 227 -> 228 green) and one added adjudicated clause
      // (360 -> 361; total 1377 -> 1378). No grant operation becomes ready.
      // eshyra-olc5.14 binds a printed creature count at the use_item ->
      // start_effect boundary: the Horn of Valhalla count is rolled by the
      // engine per use from the variant (horn type) row and enforced by the
      // binder (countRoll), and the four elemental vessels print one elemental
      // (count 1). creatureGrantLifecycleOwned therefore admits the Horn and
      // the four vessels: their five entityGrant clauses go engine-pending ->
      // green (788 -> 783 pending, 228 -> 233 green) and each gains one
      // hook-free adjudicated control clause (361 -> 366; total 1378 -> 1383).
      // Horn of Valhalla blow-horn becomes ready (all four type variants); the
      // vessel operations stay not ready on the c1-uses F5 per-period reset
      // (eshyra-7gkh).
      // eshyra-olc5.15 types the Ring of Djinni Summoning's printed death
      // consequence ('the ring becomes nonmagical if the djinni dies') as an
      // external-event stateMachine transition (becomes: nonmagical) that
      // item_state_event executes, so the Ring is no longer held by the
      // death-consequence guard: its entityGrant clause goes engine-pending ->
      // green (783 -> 782 pending, 233 -> 234 green), it gains one hook-free
      // adjudicated control clause (366 -> 367) and one green lifecycle clause
      // for the new machine (234 -> 235); total 1383 -> 1385. summon-djinni
      // becomes ready (it was ready at c58j.1 before the guard). The Staff of
      // the Python (typed destroysItemOn) and the Efreeti Bottle (the source
      // prints no death-triggered item transition) move no clause: both stay
      // pending on their DM-ended lifecycles.
      // eshyra-7gkh.1 lands 'F5: per-period usage reset' (the hard-limit
      // per-day dawn economy, identical on all 20 carriers: useItem spends and
      // refuses at 0, the reset executor restores at the dawn boundary), so the
      // 20 c1-uses clauses go engine-pending -> green; and makes the Bag of
      // Tricks next-dawn ending engine-computed, so its entityGrant clause goes
      // engine-pending -> green and gains one hook-free adjudicated control
      // clause (782 -> 761 pending, 235 -> 256 green, 367 -> 368; total 1385 ->
      // 1386). PR #690 review: ownership now requires that a grant name
      // exactly ONE creature (the only creature the binder can verify), so the
      // Bag of Tricks (a d8 on the bag's color table) and the Elemental Gem (its
      // type picks one of four elementals) go back to pending and lose their
      // control clauses (761 -> 763 pending, 256 -> 254 green, 368 -> 366;
      // total 1386 -> 1384). Eleven operations become ready: the four vessels,
      // the Cape of the Mountebank, Circlet of Blasting, Crystal Ball
      // (Telepathy), Dragon Scale Mail, Iron Bands, Plate Armor of Etherealness
      // and Rod of Rulership.
      // eshyra-olc5.16.1 binds the Bag of Tricks' selection: its cloth color
      // is the instance's variant and the d8 on that color's table is rolled
      // by the engine per use and enforced by the binder (creatureRoll), so
      // the Bag is owned again: its entityGrant clause goes engine-pending ->
      // green and gains one hook-free adjudicated control clause (763 -> 762
      // pending, 254 -> 255 green, 366 -> 367; total 1384 -> 1385).
      // pull-fuzzy-object becomes ready again. eshyra-xt6m.1.1 binds the gem
      // type as its variant, owns each exact grant, and adds the exact
      // castSpell effect owner: the two prior gem pending clauses go green,
      // one new effect clause is green, and the control span is restored as an
      // adjudicated clause (762 -> 760 pending, 255 -> 258 green, 367 -> 368
      // adjudicated; total 1385 -> 1387). break-gem is newly ready.
      // eshyra-7f0h replaces the Apparatus of the Crab's 11 per-lever
      // operations (each pending on F2/F5/F9 and each with its own adjudicated
      // activation clause) with ONE move-levers operation: its action is
      // typed once, its operation-bound clause carries only the landed paid-
      // operation hook (green, +1) and one adjudicated activation clause
      // replaces eleven (-10); the 11 pending clauses leave. The Candle of
      // Invocation gains a lit/unlit state-machine clause (green, +1) that
      // makes light, snuff and the first-light cast-gate executable, and burn
      // is gated on the candle being lit. Net: total 1387 -> 1368, pending
      // 760 -> 749, green 258 -> 260, adjudicated 368 -> 358. move-levers,
      // light, snuff and cast-gate are newly ready. eshyra-7f0h.3 (review
      // repair of S1): cast-gate is typed to spell:gate (castSpell) and carries
      // one engine-pending clause (F4 canonical spell execution), so it is NOT
      // ready; engine-pending 749 -> 750, total 1368 -> 1369. light and snuff
      // remain newly ready.
      // eshyra-9ooo.1 removes the F5 dawn/dusk charge-recharge hook only from
      // a charge economy with a positive maximum, exactly one simple reset,
      // and no depletion consequence, plus its operations whose every cost is
      // supported by useItem. 73 clauses move pending -> green (750 -> 677;
      // 260 -> 333); total and adjudicated counts stay fixed. Pipes of the
      // Sewers' economy and operation clauses turn green, while m4 remains
      // pending, so call-rat-swarms remains refused. gain-truesight,
      // turn-failed-dex-save-into-success, break-object and detect-secret become
      // newly ready (the exact census is pinned in
      // magicItemOperationSourceAgreement.test.ts).
      // eshyra-o9bd.16.8.1 (L3-F1): a hook-free passive `effects` clause is
      // green only when a reviewed runtime consumer reads its kind, and the
      // reviewed consumer registry is empty. 92 formerly green hook-free
      // effect clauses move green -> engine-pending (333 -> 241; 677 -> 769);
      // total, adjudicated and design-blocked counts stay fixed. The exact
      // witnesses are pinned in magicItemPassiveEffectReadiness.test.ts.
      // eshyra-ffoo (user decision 2026-11-07, option C): the Pipes of the
      // Sewers grant types only the printed ceiling (maxCountPerCost, one
      // swarm per charge expended) and the explicit noPrintedEnding marker, so
      // creatureGrantLifecycleOwned owns it: m4 engine-pending -> green
      // (769 -> 768 pending, 241 -> 242 green). Arrival/availability and the
      // control contest become hook-free adjudicated clauses (+2), the
      // control span contains and so replaces triage-entityGrant-1 (-1), and
      // the rat-indifference attitude effect is withheld (engine-pending ->
      // adjudicated, +1): 358 -> 360 adjudicated, 769 -> 767 pending (the m4
      // and rat clauses), total 1369 -> 1370. call-rat-swarms becomes ready.
      // eshyra-o5pb.4.8: the removed dragon-breath-save clause was engine-pending
      // (767 -> 766).

      expect(counts).toEqual({
        'adjudicated-by-design': 360,
        'design-blocked': 1,
        'engine-pending': 766,
        green: 242,
      });
      const pipesReadiness = clauses.filter(({ clauseId }) =>
        clauseId.startsWith('magic-item:pipes-of-the-sewers/'),
      );
      expect(pipesReadiness).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            clauseId: 'magic-item:pipes-of-the-sewers/c1-economy-charges',
            readiness: 'green',
          }),
          expect.objectContaining({
            clauseId:
              'magic-item:pipes-of-the-sewers/c1-operation-call-rat-swarms',
            readiness: 'green',
          }),
          expect.objectContaining({
            clauseId: 'magic-item:pipes-of-the-sewers/m4-pipes-of-the-sewers',
            readiness: 'green',
          }),
        ]),
      );
      // The shared Orb spell sentence stays governed by one triage clause for
      // every cast it prints (cloud review r2 of PR #661, S1).
      const orbShared = clauses.find(
        ({ clauseId }) =>
          clauseId ===
          'magic-item:orb-of-dragonkind/triage-activation-cast-cure-wounds-0',
      );
      for (const operation of [
        'cast-cure-wounds',
        'cast-daylight',
        'cast-death-ward',
        'cast-scrying',
        'cast-detect-magic',
      ])
        expect(JSON.stringify(orbShared?.representation)).toContain(operation);
      const pending = clauses.filter(
        ({ readiness }) => readiness === 'engine-pending',
      );
      expect(pending.length).toBeGreaterThan(0);
      for (const clause of pending) {
        expect(clause.clauseId).toBeTypeOf('string');
        expect(clause.representation).toBeDefined();
        expect(clause.engineHooks?.length).toBeGreaterThan(0);
        expect(clause.missingHooks?.length).toBeGreaterThan(0);
        expect(clause.engineHooks).toEqual(
          expect.arrayContaining(clause.missingHooks ?? []),
        );
      }
      expect(clauses.some(({ scope }) => scope?.kind === 'variant')).toBe(true);
    });

    it('carries representative item type, rarity, and attunement and strips embedded tables to table records', () => {
      expect(magicItemData('magic-item:adamantine-armor')).toMatchObject({
        itemType: 'Armor (medium or heavy, but not hide)',
        rarity: 'uncommon',
        requiresAttunement: false,
      });
      expect(magicItemData('magic-item:staff-of-power')).toMatchObject({
        itemType: 'Staff',
        rarity: 'very rare',
        requiresAttunement: true,
        attunementRequirement: 'by a sorcerer, warlock, or wizard',
      });
      const armorOfResistance = magicItemData('magic-item:armor-of-resistance');
      expect(armorOfResistance).toMatchObject({
        itemType: 'Armor (light, medium, or heavy)',
        rarity: 'rare',
        requiresAttunement: true,
      });
      // The embedded resistance table is stripped from prose (eshyra-3anh): the
      // surrounding sentence is kept and the tabular data lives only in the
      // structured table:* record.
      expect(armorOfResistance.description).toContain(
        'You have resistance to one type of damage while you wear this armor.',
      );
      expect(armorOfResistance.description).not.toContain('d10 Damage Type');
      expect(armorOfResistance.description).not.toContain('1 Acid 6 Necrotic');
      const resistanceTable = pack.records.find(
        (record) => record.key === 'table:armor-of-resistance',
      );
      expect(resistanceTable?.kind).toBe('table');
      expect(resistanceTable?.data).toMatchObject({
        columns: ['d10', 'Damage Type'],
      });
    });

    it('emits Figurine of Wondrous Power with variants and Giant Fly linkage', () => {
      const figurine = magicItemData('magic-item:figurine-of-wondrous-power');
      expect(figurine).toMatchObject({
        itemType: 'Wondrous item',
        rarity: 'rarity by figurine',
        requiresAttunement: false,
        statBlockRefs: ['stat-block:giant-fly'],
      });
      const variants = figurine.variants as Array<Record<string, unknown>>;
      expect(variants).toHaveLength(9);
      expect(variants.map((variant) => variant.name)).toEqual([
        'Bronze Griffon',
        'Ebony Fly',
        'Golden Lions',
        'Ivory Goats',
        'Marble Elephant',
        'Obsidian Steed',
        'Onyx Dog',
        'Serpentine Owl',
        'Silver Raven',
      ]);
      expect(variants[1].text).not.toContain('Giant Fly');
      expect(magicItemDescription('magic-item:feather-token')).not.toContain(
        'Figurine of Wondrous Power',
      );
    });

    it('imports Orb of Dragonkind from the Artifacts subsection (eshyra-0m9.16)', () => {
      // The lone artifact magic item (SRD 5.1 p252-253) sits after the "Sentient
      // Magic Items" guidance that ends the A-Z slice, so it is parsed from its
      // own "Artifacts" slice and concatenated. Its category line is "Wondrous
      // item, artifact (requires attunement)".
      const orb = magicItemData('magic-item:orb-of-dragonkind');
      expect(orb).toMatchObject({
        itemType: 'Wondrous item',
        rarity: 'artifact',
        requiresAttunement: true,
      });
      const description = magicItemDescription('magic-item:orb-of-dragonkind');
      expect(description).toMatch(/^Ages past, elves and humans waged/);
      // Whole body captured, including the trailing sub-sections.
      expect(description).toContain('Call Dragons.');
      expect(description).toContain('sufficient to destroy an orb, however.');
      // The Monsters chapter that bounds the slice must not bleed in.
      expect(description).not.toContain('stat block');
      const orbRecord = magicItems.find(
        (record) => record.key === 'magic-item:orb-of-dragonkind',
      );
      expect(orbRecord?.source).toBe('SRD 5.1 pp. 252, 253');
    });

    it('keeps page 226 magic-item bodies in source column order', () => {
      expect(magicItemDescription('magic-item:holy-avenger')).toContain(
        'the radius of the aura increases to 30 feet',
      );

      const blasting = magicItemDescription('magic-item:horn-of-blasting');
      expect(blasting).toMatch(/^You can use an action to speak/);
      expect(blasting).toContain('causing the horn to explode');
      expect(blasting).not.toContain('horseshoes');

      expect(magicItemData('magic-item:horn-of-valhalla')).toMatchObject({
        rarity:
          'rare (silver or brass), very rare (bronze), or legendary (iron)',
      });
      const valhalla = magicItemDescription('magic-item:horn-of-valhalla');
      // De-interleaving keeps this body's prose and excludes the adjacent
      // column's item; the embedded Horn type table is stripped to its table:*
      // record (eshyra-3anh).
      expect(valhalla).toContain('warrior spirits');
      expect(valhalla).toContain(
        'Four types of horn of Valhalla are known to exist',
      );
      expect(valhalla).not.toContain('d100 Horn Berserkers Requirement');
      expect(valhalla).not.toContain('Immovable Rod');

      const zephyr = magicItemDescription('magic-item:horseshoes-of-a-zephyr');
      expect(zephyr).toMatch(/^These iron horseshoes come in a set of four/);
      expect(zephyr).toContain('floating 4 inches above the ground');
      expect(zephyr).not.toContain('radius of the aura');

      const speed = magicItemDescription('magic-item:horseshoes-of-speed');
      expect(speed).toContain(
        'increase the creature’s walking speed by 30 feet',
      );
      expect(speed).not.toContain('thunder damage');

      const rod = magicItemDescription('magic-item:immovable-rod');
      expect(rod).toContain('magically fixed in place');
      expect(rod).toContain('moving the fixed rod up to 10 feet on a success');
      expect(rod).not.toContain('are known to exist');

      const fortress = magicItemDescription('magic-item:instant-fortress');
      expect(fortress).toMatch(
        /^You can use an action to place this 1-inch metal cube/,
      );
      expect(fortress).not.toContain('d100 Horn Berserkers');
      expect(fortress).not.toContain('Proficiency with all');
    });

    it('keeps interleaved Ring page bodies assigned to the matching Ring records', () => {
      const featherFalling = magicItemDescription(
        'magic-item:ring-of-feather-falling',
      );
      expect(featherFalling).toContain('When you fall while wearing this ring');
      expect(featherFalling).not.toContain('resistance to acid damage');
      expect(featherFalling).not.toContain('move through solid earth or rock');

      const evasion = magicItemDescription('magic-item:ring-of-evasion');
      expect(evasion).toContain('When you fail a Dexterity saving throw');
      expect(evasion).toContain('succeed on that saving throw instead');
      expect(evasion).not.toContain('telepathic communication');
      expect(evasion).not.toContain('jump spell');

      const freeAction = magicItemDescription('magic-item:ring-of-free-action');
      expect(freeAction).toContain('difficult terrain does');
      expect(freeAction).toContain('extra movement');
      expect(freeAction).not.toContain('stone shape');
      expect(freeAction).not.toContain('Ring of Fire Elemental Command');

      const invisibility = magicItemDescription(
        'magic-item:ring-of-invisibility',
      );
      expect(invisibility).toContain('you can turn invisible as an action');
      expect(invisibility).not.toContain('resistance to fire damage');
      expect(invisibility).not.toContain('understand Ignan');
      expect(invisibility).not.toContain('immune to fire damage');

      const jumping = magicItemDescription('magic-item:ring-of-jumping');
      expect(jumping).toContain('cast the jump spell');
      expect(jumping).not.toContain('burning hands');
      expect(jumping).not.toContain('Ring of Water Elemental Command');

      const mindShielding = magicItemDescription(
        'magic-item:ring-of-mind-shielding',
      );
      expect(mindShielding).toContain(
        'immune to magic that allows other creatures',
      );
      expect(mindShielding).not.toContain('water elemental');
      expect(mindShielding).not.toContain('breathe underwater');
      expect(mindShielding).not.toContain('create or destroy water');
    });

    it('keeps the Vicious Weapon and Vorpal Sword boundary separate', () => {
      const vicious = magicItemDescription('magic-item:vicious-weapon');
      expect(vicious).toContain('critical hit deals an extra 2d6 damage');
      expect(vicious).not.toContain('Vorpal Sword');
      expect(vicious).not.toContain('You gain a +3 bonus');

      const vorpal = magicItemDescription('magic-item:vorpal-sword');
      expect(vorpal).toContain('You gain a +3 bonus');
      expect(vorpal).toContain('cut off one of the creature');
      expect(vorpal).not.toContain('Wand of Binding');
    });

    // loreweaver-ecr: SRD 5.1 p217-p218 justify the right column and push up to
    // three line-final words ("wish", "spell", "remove curse") flush to the page
    // edge, opening an x-gap wider than the real page gutter. The column splitter
    // once isolated those stragglers as a phantom column and collapsed the two
    // real columns into one y-interleaved flow, splicing the embedded "Avatar of
    // Death" stat block (left column, part of the Deck of Many Things entry)
    // line-by-line into the Defender and Demon Armor item bodies. These
    // assertions guard the de-interleaved column extraction so neighboring
    // stat-block / card text cannot bleed back into the swords-and-armor items.
    it('does not bleed the Avatar of Death stat block into Defender or Demon Armor', () => {
      const defender = magicItemDescription('magic-item:defender');
      expect(defender).toContain(
        'You gain a +3 bonus to attack and damage rolls',
      );
      expect(defender).toContain('transfer some or all of the sword');
      expect(defender).not.toContain('Avatar of Death');
      expect(defender).not.toContain('Senses darkvision 60 ft., truesight');
      expect(defender).not.toContain(
        'Languages all languages known to its summoner',
      );
      expect(defender).not.toContain('Incorporeal Movement');
      expect(defender).not.toContain('Turning Immunity');
      expect(defender).not.toContain('Reaping Scythe');

      const demonArmor = magicItemDescription('magic-item:demon-armor');
      expect(demonArmor).toContain('While wearing this armor, you gain a +1');
      expect(demonArmor).toContain('understand and speak Abyssal');
      // The straggler "remove curse" must read in its own item's prose.
      expect(demonArmor).toContain(
        'targeted by the remove curse spell or similar magic',
      );
      expect(demonArmor).not.toContain('Avatar of Death');
      expect(demonArmor).not.toContain('Reaping Scythe');
      expect(demonArmor).not.toContain(
        'Star. Increase one of your ability scores',
      );
      expect(demonArmor).not.toContain('Throne. You gain proficiency');
      expect(demonArmor).not.toContain('Sun. You gain 50,000 XP');
    });

    // loreweaver-ecr: "Sword of Sharpness" wraps its category line mid-rarity
    // ("Weapon (any sword that deals slashing damage), very" / "rare (requires
    // attunement)"), so the line ends with the bare word "very" and the old
    // boundary detector missed the item entirely — its heading and body were
    // swallowed into the preceding "Sword of Life Stealing" record.
    it('splits Sword of Sharpness out of Sword of Life Stealing', () => {
      const lifeStealing = magicItemDescription(
        'magic-item:sword-of-life-stealing',
      );
      expect(lifeStealing).toContain('extra 3d6 necrotic damage');
      expect(lifeStealing).toContain(
        'temporary hit points equal to the extra damage',
      );
      expect(lifeStealing).not.toContain('Sword of Sharpness');
      expect(lifeStealing).not.toContain('slashing damage');
      expect(lifeStealing).not.toContain('lop off');

      expect(magicItemData('magic-item:sword-of-sharpness')).toMatchObject({
        itemType: 'Weapon (any sword that deals slashing damage)',
        rarity: 'very rare',
        requiresAttunement: true,
      });
      const sharpness = magicItemDescription('magic-item:sword-of-sharpness');
      expect(sharpness).toContain('maximize your weapon damage dice against');
      expect(sharpness).toContain('extra 4d6 slashing damage');
      expect(sharpness).toContain('lop off one of the target');
      expect(sharpness).not.toContain('Sword of Wounding');
      expect(sharpness).not.toContain('necrotic damage');
      expect(sharpness).not.toMatch(/^Weapon \(/);
    });

    // The interleaving fix must not strip the Avatar of Death stat block and
    // card descriptions from the Deck of Many Things entry, where they
    // legitimately belong in the source.
    it('keeps the Avatar of Death stat block and card text in the Deck of Many Things entry', () => {
      const deck = magicItemDescription('magic-item:deck-of-many-things');
      expect(deck).toContain('this deck contains a');
      expect(deck).toContain('Avatar of Death');
      expect(deck).toContain('Reaping Scythe');
      expect(deck).toContain('The Void');

      const table = pack.records.find(
        (record) => record.key === 'table:deck-of-many-things',
      );
      expect(table?.data).toMatchObject({
        rows: expect.arrayContaining([
          ['Ace of diamonds', 'Vizier*'],
          ['Two of diamonds', 'Comet*'],
          ['Ace of hearts', 'The Fates*'],
        ]),
        legend: ['*Found only in a deck with twenty-two cards'],
      });

      const avatar = pack.records.find(
        (record) => record.key === 'stat-block:avatar-of-death',
      );
      expect(avatar?.data).toMatchObject({
        traits: [
          { name: 'Incorporeal Movement' },
          { name: 'Turning Immunity' },
        ],
        actions: [{ name: 'Reaping Scythe' }],
      });
    });

    it('parses wrapped category attunement parentheticals into item metadata', () => {
      const cases = [
        {
          key: 'magic-item:ring-of-shooting-stars',
          itemType: 'Ring',
          rarity: 'very rare',
          attunementRequirement: 'outdoors at night',
          bodyStart: 'While wearing this ring in dim light or darkness',
        },
        {
          key: 'magic-item:holy-avenger',
          itemType: 'Weapon (any sword)',
          rarity: 'legendary',
          attunementRequirement: 'by a paladin',
          bodyStart: 'You gain a +3 bonus',
        },
        {
          key: 'magic-item:pearl-of-power',
          itemType: 'Wondrous item',
          rarity: 'uncommon',
          attunementRequirement: 'by a spellcaster',
          bodyStart: 'While this pearl is on your person',
        },
        {
          key: 'magic-item:talisman-of-pure-good',
          itemType: 'Wondrous item',
          rarity: 'legendary',
          attunementRequirement: 'by a creature of good alignment',
          bodyStart: 'This talisman is a mighty symbol of goodness',
        },
        {
          key: 'magic-item:talisman-of-ultimate-evil',
          itemType: 'Wondrous item',
          rarity: 'legendary',
          attunementRequirement: 'by a creature of evil alignment',
          bodyStart: 'This item symbolizes unrepentant evil',
        },
        {
          key: 'magic-item:wand-of-polymorph',
          itemType: 'Wand',
          rarity: 'very rare',
          attunementRequirement: 'by a spellcaster',
          bodyStart: 'This wand has 7 charges',
        },
        {
          key: 'magic-item:wand-of-web',
          itemType: 'Wand',
          rarity: 'uncommon',
          attunementRequirement: 'by a spellcaster',
          bodyStart: 'This wand has 7 charges',
        },
      ];

      for (const expected of cases) {
        const data = magicItemData(expected.key);
        expect(data).toMatchObject({
          itemType: expected.itemType,
          rarity: expected.rarity,
          requiresAttunement: true,
          attunementRequirement: expected.attunementRequirement,
        });
        const description = magicItemDescription(expected.key);
        expect(description).toContain(expected.bodyStart);
        expect(description).not.toContain('requires attunement');
        expect(description).not.toMatch(/^\w+\)/);
      }
    });

    it('keeps Ring of Three Wishes spell wording intact', () => {
      const description = magicItemDescription(
        'magic-item:ring-of-three-wishes',
      );
      expect(description).toContain('cast the wish spell from it');
      expect(description).not.toContain('cast the wish it');
    });
  });

  // loreweaver-yli: the nesting-aware rule parser keys body boundaries off
  // per-line font tiers. The SRD's gray callout boxes render their heading at a
  // sub-leaf size (h≈10.8), so the parser must recognize that tier — otherwise
  // a box heading reads as body and its whole rule is swallowed into the
  // preceding record. These assertions pin the box rules and the boundaries
  // around them so the corruption cannot return (the Hiding rule, with its
  // inline Passive Perception / What Can You See? lead-ins, was once buried in
  // the Dexterity "Initiative" sidebar).
  describe('rule body-boundary regression (loreweaver-yli)', () => {
    const rules = pack.records.filter((record) => record.kind === 'rule');

    function ruleText(key: string): string {
      const record = rules.find((r) => r.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      const data = record?.data as { text?: unknown };
      expect(typeof data.text).toBe('string');
      return data.text as string;
    }

    it('committed pack rule keys match the checked-in baseline exactly', () => {
      expect(rules.map((record) => record.key).sort()).toEqual(
        [...EXPECTED_SRD_5_1_RULE_KEYS].sort(),
      );
    });

    it('EXPECTED_SRD_5_1_RULE_KEYS has no duplicates', () => {
      expect(new Set(EXPECTED_SRD_5_1_RULE_KEYS).size).toBe(
        EXPECTED_SRD_5_1_RULE_KEYS.length,
      );
    });

    it('keeps the Madness rules distinct and excludes their effect tables', () => {
      const madness = ruleText('rule:madness');
      expect(madness).toContain('campaign has a strong horror theme');
      expect(madness).not.toContain('Going Mad');

      const goingMad = ruleText('rule:going-mad');
      expect(goingMad).toContain('Wisdom or Charisma saving throw');
      expect(goingMad).not.toContain('Madness Effects');

      const effects = ruleText('rule:madness-effects');
      expect(effects).toContain('Short-Term Madness');
      expect(effects).toContain('Long-Term Madness');
      expect(effects).toContain('Indefinite Madness');
      expect(effects).not.toContain('d100');

      const curing = ruleText('rule:curing-madness');
      expect(curing).toContain('greater restoration');
      expect(curing).not.toContain('Statistics for Objects');
    });

    it('keeps Objects prose complete and excludes table rows and Poisons', () => {
      const objects = ruleText('rule:objects');
      for (const landmark of [
        'Statistics for Objects',
        'Armor Class.',
        'Hit Points.',
        'Huge and Gargantuan Objects.',
        'Objects and Damage Types.',
        'Damage Threshold.',
      ]) {
        expect(objects).toContain(landmark);
      }
      for (const excluded of [
        'Cloth, paper, rope 11',
        'Tiny (bottle, lock)',
        'Fragile Resilient',
        'Poisons',
      ]) {
        expect(objects).not.toContain(excluded);
      }
    });

    it('captures the Hiding callout box as its own rule', () => {
      const hiding = ruleText('rule:hiding');
      expect(hiding).toContain(
        'When you try to hide, make a Dexterity (Stealth)',
      );
      // The box's inline bold lead-ins belong to the Hiding rule, not a neighbor.
      expect(hiding).toContain('Passive Perception');
      expect(hiding).toContain('What Can You See?');
    });

    it('does not bury the Hiding / Perception block under Dexterity Initiative', () => {
      const initiative = ruleText('rule:dexterity-initiative');
      // The Dexterity-section Initiative sidebar is only its own two sentences.
      expect(initiative).toContain('you roll initiative');
      expect(initiative).toContain('creatures’ turns in combat');
      expect(initiative).not.toContain('Dexterity (Stealth)');
      expect(initiative).not.toContain('Passive Perception');
      expect(initiative).not.toContain('What Can You See?');
    });

    it('captures the other sub-leaf callout boxes as their own rules', () => {
      expect(ruleText('rule:combat-step-by-step')).toContain(
        'Determine surprise',
      );
      expect(ruleText('rule:interacting-with-objects-around-you')).toContain(
        'draw or sheathe a sword',
      );
      expect(ruleText('rule:contests-in-combat')).toContain(
        'grappling and shoving a creature',
      );
    });

    it('keeps cross-chapter same-named rules on distinct parent-qualified keys', () => {
      // "Hit Points" appears under both Constitution and Damage and Healing.
      expect(ruleText('rule:constitution-hit-points')).toContain(
        'Constitution modifier contributes',
      );
      expect(ruleText('rule:damage-and-healing-hit-points')).toContain(
        'represent a combination of physical and mental durability',
      );
    });
  });

  // loreweaver-3hp: an inline italic run (a spell name mid-paragraph) starts at
  // a high x because the words before it on the same line consumed the column
  // width. On a sparse, effectively single-column page that opened a spurious
  // START-x gap, so `partitionItemsByColumn` cut the run into a phantom right
  // column emitted AFTER the rest of the paragraph — scrambling the source word
  // order. The extractor now rejects a tiny-island cut that slices a contiguous
  // line of text. These assertions pin the corrected reading order.
  describe('inline-flow column-split regression (loreweaver-3hp)', () => {
    function bodyOf(key: string): string {
      const record = pack.records.find((r) => r.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      const data = record?.data as { text?: unknown; description?: unknown };
      const body = data.text ?? data.description;
      expect(typeof body).toBe('string');
      return body as string;
    }

    it('reconstructs the Combining Magical Effects bless example in source order', () => {
      const text = bodyOf('rule:combining-magical-effects');
      expect(text).toContain('if two clerics cast bless on the same target');
      // The pre-fix corruption split "bless on the same" to the end of the body
      // ("…cast target, … two bonus dice. bless on the same").
      expect(text).not.toMatch(/clerics cast target,/);
      expect(text).not.toMatch(/bless on the same\s*$/);
    });

    // The Wizard "Your Spellbook" prose ("You can copy a spell from your own…",
    // "Your spellbook is a unique…") lived on the same sparse page family and was
    // a second real-pack witness for this extractor fix when it bled into the
    // School of Evocation subclass/Overchannel records. loreweaver-6fw bounds the
    // callout out of those records, and loreweaver-0m9.5.23 now retains it in the
    // standalone `rule:wizard-your-spellbook` record. The extractor's source-order
    // behavior on that page shape remains covered directly by the synthetic-probe
    // test in extract.test.ts ("does not split a contiguous inline run into a
    // phantom column on a sparse page"); the bless example above remains the
    // real-pack guard. See the callout-box bleed regression block below.
  });

  // loreweaver-6fw: the Classes chapter prints five gray callout boxes (generic
  // class/DM procedure sidebars) at a distinct font-height tier (h≈10.8 heading,
  // h≈8.9 body), each AFTER a subclass's last feature and BEFORE the next base
  // class. Because their titles start with prose words ("Your Spellbook", "Your
  // Pact Boon", "Breaking Your Oath") or otherwise carry no feature/table anchor,
  // the parser used to run the preceding subclass description and last feature
  // body straight through them, absorbing the whole sidebar. The feature/subclass
  // parsers now bound a body at the callout-box height tier, dropping the sidebar
  // prose (DM/class procedure, not subclass or feature content). These assertions
  // pin every affected record so the bleed cannot return.
  describe('class callout-box bleed regression (loreweaver-6fw)', () => {
    function bodyOf(key: string): string {
      const record = pack.records.find((r) => r.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      const data = record?.data as { text?: unknown; description?: unknown };
      const body = data.text ?? data.description;
      expect(typeof body).toBe('string');
      return body as string;
    }

    const expectedCalloutRules: ReadonlyArray<{
      readonly key: string;
      readonly locator: string;
      readonly bodyPhrase: string;
      readonly excludedPhrase?: string;
    }> = [
      {
        key: 'rule:druid-druids-and-the-gods',
        locator: 'p. 23',
        bodyPhrase: 'nature deities',
        excludedPhrase: 'As a fighter, you gain the following class features',
      },
      {
        key: 'rule:druid-sacred-plants-and-wood',
        locator: 'p. 22',
        bodyPhrase: 'A druid holds certain plants to be sacred',
        excludedPhrase: 'nature deities',
      },
      {
        // eshyra-lpk9: this sidebar's body continues onto p34, so provenance
        // now covers both pages instead of only its starting page.
        key: 'rule:paladin-breaking-your-oath',
        locator: 'pp. 33, 34',
        bodyPhrase: 'impenitent paladin',
        excludedPhrase: 'As a ranger, you gain the following class features',
      },
      {
        key: 'rule:warlock-your-pact-boon',
        locator: 'p. 51',
        bodyPhrase: 'Pact of the Chain',
        excludedPhrase: 'As a wizard, you gain the following class features',
      },
      {
        // eshyra-lpk9: this sidebar's body continues onto p55.
        key: 'rule:wizard-your-spellbook',
        locator: 'pp. 54, 55',
        bodyPhrase: 'the process takes 2 hours and costs 50 gp',
      },
    ];

    for (const expected of expectedCalloutRules) {
      it(`emits ${expected.key} as an independent rule`, () => {
        const record = pack.records.find(
          (candidate) => candidate.key === expected.key,
        );
        expect(
          record,
          `expected ${expected.key} in the committed pack`,
        ).toBeDefined();
        expect(record?.kind).toBe('rule');
        const data = record?.data as { text?: unknown };
        expect(typeof data.text).toBe('string');
        expect(data.text).toContain(expected.bodyPhrase);
        if (expected.excludedPhrase !== undefined) {
          expect(data.text).not.toContain(expected.excludedPhrase);
        }
        expect(record?.provenance.locator).toBe(expected.locator);
      });
    }

    // Each entry: the record whose body used to absorb the box, and a phrase
    // unique to the dropped callout-box prose that must no longer appear.
    const cases: ReadonlyArray<readonly [key: string, boxPhrase: string]> = [
      [
        'subclass:school-of-evocation',
        'Your spellbook is a unique compilation',
      ],
      [
        'feature:school-of-evocation:overchannel',
        'Copying a Spell into the Book',
      ],
      ['subclass:the-fiend', 'Pact of the Chain'],
      ['feature:the-fiend:hurl-through-hell', 'Your Pact Boon'],
      ['subclass:circle-of-the-land', 'Sacred Plants and Wood'],
      ['feature:circle-of-the-land:natural-recovery', 'Druids and the Gods'],
      ['feature:oath-of-devotion:holy-nimbus', 'Breaking Your Oath'],
    ];

    for (const [key, boxPhrase] of cases) {
      it(`bounds ${key} before the callout-box prose`, () => {
        expect(bodyOf(key)).not.toContain(boxPhrase);
      });
    }

    it('bounds the School of Evocation blurb to its overview, with feature text in its own records', () => {
      // eshyra-4a7.2: the subclass blurb is now just the arcane-tradition
      // overview; the evocation feature bodies (Empowered Evocation's "This
      // damage ignores resistance and immunity", etc.) live only in their own
      // `feature:school-of-evocation:*` records, not the subclass description.
      // The Overchannel feature still carries its full 14th-level text and is
      // still bounded before the trailing "Your Spellbook" sidebar (the
      // original loreweaver-6fw concern), proven by the cases above and here.
      const subclass = bodyOf('subclass:school-of-evocation');
      expect(subclass).toContain('You focus your study on magic');
      expect(subclass).not.toContain(
        'This damage ignores resistance and immunity',
      );
      expect(bodyOf('feature:school-of-evocation:overchannel')).toContain(
        'you can deal maximum damage with that spell',
      );
    });
  });

  // loreweaver-6ra: the gamemastering Diseases and Poisons sections emit under
  // the `hazard` kind (alongside the 8 traps), discriminated by `data.category`.
  // These assertions guard exact name-set coverage, the category discriminators,
  // and the structured poison fields — plus the p205 reading-order fix that the
  // extractor change (the inline lead-in single-column merge) made possible.
  describe('gamemastering hazards: diseases + poisons (loreweaver-6ra)', () => {
    const hazards = pack.records.filter((r) => r.kind === 'hazard');
    const dataOf = (key: string) =>
      pack.records.find((r) => r.key === key)?.data as
        | Record<string, unknown>
        | undefined;

    it('emits every sample disease, keyed under the hazard kind', () => {
      const diseases = hazards.filter(
        (r) => (r.data as { category?: unknown }).category === 'disease',
      );
      expect(diseases.map((r) => r.name).sort()).toEqual(
        [...EXPECTED_SRD_5_1_DISEASE_NAMES].sort(),
      );
    });

    it('emits every sample poison, keyed under the hazard kind', () => {
      const poisons = hazards.filter(
        (r) => (r.data as { category?: unknown }).category === 'poison',
      );
      expect(poisons.map((r) => r.name).sort()).toEqual(
        [...EXPECTED_SRD_5_1_POISON_NAMES].sort(),
      );
    });

    it('disease and poison name baselines have no duplicates and no key collisions', () => {
      expect(new Set(EXPECTED_SRD_5_1_DISEASE_NAMES).size).toBe(
        EXPECTED_SRD_5_1_DISEASE_NAMES.length,
      );
      expect(new Set(EXPECTED_SRD_5_1_POISON_NAMES).size).toBe(
        EXPECTED_SRD_5_1_POISON_NAMES.length,
      );
      // hazard keys (8 traps + 3 diseases + 14 poisons) are all distinct.
      const keys = hazards.map((r) => r.key);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it('carries structured poisonType and price on every poison', () => {
      for (const name of EXPECTED_SRD_5_1_POISON_NAMES) {
        const data = dataOf(
          `hazard:${name
            .toLowerCase()
            .replace(/[’']/g, '')
            .replace(/[^a-z0-9]+/g, '-')}`,
        );
        expect(data, `expected a record for ${name}`).toBeDefined();
        expect(typeof data?.poisonType).toBe('string');
        expect(['contact', 'ingested', 'inhaled', 'injury']).toContain(
          data?.poisonType,
        );
        expect(typeof data?.price).toBe('string');
        expect(data?.price as string).toMatch(/gp$/);
      }
    });

    it('categorizes every hazard sub-family and keeps trapType trap-only', () => {
      for (const r of hazards) {
        const data = r.data as { category?: unknown; trapType?: unknown };
        if (data.trapType !== undefined) {
          expect(data.category).toBe('trap');
        } else {
          expect(['disease', 'poison']).toContain(data.category);
        }
      }
    });

    it('reconstructs the p205 Sample Poisons in source order (inline lead-in fix)', () => {
      // Before the extractor fix, page 205 was split into a phantom right column
      // and each poison's bold lead-in remainder was emitted AFTER its body,
      // scrambling the first sentence (e.g. "Pale Tincture" lost "A creature
      // subjected to", and Truth Serum's trailing "spell." was displaced).
      const pale = dataOf('hazard:pale-tincture')?.description as string;
      expect(pale).toMatch(
        /^A creature subjected to this poison must succeed on a DC 16/,
      );
      const truth = dataOf('hazard:truth-serum')?.description as string;
      expect(truth).toMatch(
        /as if under the effect of a zone of truth spell\.$/,
      );
      const wyvern = dataOf('hazard:wyvern-poison')?.description as string;
      expect(wyvern).toMatch(
        /^This poison must be harvested from a dead or incapacitated wyvern\./,
      );
    });
  });

  // loreweaver-3n6: the committed pack once collapsed to a single equipment
  // record (an inaccurate `equipment:padded`) because the equipment parser
  // assumed a row-major table layout the real SRD 5.1 PDF does not use — it
  // splits the Armor and Weapons tables into separate column-blocks. These
  // assertions guard the reconstructed per-category coverage so a parser
  // regression that drops a table (or collapses back to one record) fails here.
  describe('equipment coverage regression (loreweaver-3n6)', () => {
    const equipment = pack.records.filter((r) => r.kind === 'equipment');

    function category(key: string): string | undefined {
      const data = pack.records.find((r) => r.key === key)?.data as
        | { category?: unknown }
        | undefined;
      return typeof data?.category === 'string' ? data.category : undefined;
    }

    it('emits every reconstructed equipment category, not a single record', () => {
      const counts = new Map<string, number>();
      for (const record of equipment) {
        const cat = (record.data as { category?: unknown }).category;
        if (typeof cat === 'string') {
          counts.set(cat, (counts.get(cat) ?? 0) + 1);
        }
      }
      // The reviewed SRD 5.1 baseline (loreweaver-3n6 + loreweaver-4zu):
      // 13 armor, 37 weapons, 112 gear (99 Adventuring Gear + 13
      // Tack/Harness/Drawn Vehicles), 7 Equipment Packs, 8 mounts, 6
      // waterborne vehicles. Tool membership is not pinned by count: the
      // importer's source-derived Tools row parity gate (toolsTableRows.ts,
      // eshyra-o9bd.19.2.2.2) proves it against the printed table.
      counts.delete('tool');
      expect(Object.fromEntries(counts)).toEqual({
        armor: 13,
        weapon: 37,
        gear: 112,
        pack: 7,
        mount: 8,
        vehicle: 6,
      });
    });

    // eshyra-o9bd.19.2.2.2: the Tools table (p. 70) prints "Vehicles (land or
    // water) * *" as its last row, with "* See the “Mounts and Vehicles”
    // section." beneath the table. The row is emitted without an invented
    // cost or weight. Full row membership is the importer's source-derived
    // Tools row parity gate; this pins the exact once-missing row.
    it('emits the Tools table Vehicles row with its footnote, not a cost', () => {
      const vehicles = pack.records.find(
        (r) => r.key === 'equipment:vehicles-land-or-water',
      );
      expect(vehicles?.name).toBe('Vehicles (land or water)');
      expect(vehicles?.data).toEqual({
        category: 'tool',
        description: 'See the “Mounts and Vehicles” section.',
      });
      expect(vehicles?.provenance.locator).toBe('p. 70');
    });

    it('Padded armor matches the SRD armor table (stealth disadvantage + weight)', () => {
      const padded = pack.records.find((r) => r.key === 'equipment:padded');
      expect(padded?.data).toMatchObject({
        category: 'armor',
        cost: '5 gp',
        ac: '11 + Dex modifier',
        armorType: 'light',
        stealthDisadvantage: true,
        weight: '8 lb.',
        armorClass: { base: 11, dexModifier: 'unlimited' },
      });
    });

    // eshyra-rtgi: structured armorClass alongside the verbatim ac string,
    // one representative per armor weight class plus the shield.
    it('derives structured armorClass for light/medium/heavy armor and the shield', () => {
      expect(
        pack.records.find((r) => r.key === 'equipment:leather')?.data,
      ).toMatchObject({
        ac: '11 + Dex modifier',
        armorClass: { base: 11, dexModifier: 'unlimited' },
      });
      expect(
        pack.records.find((r) => r.key === 'equipment:chain-shirt')?.data,
      ).toMatchObject({
        ac: '13 + Dex modifier (max 2)',
        armorClass: { base: 13, dexModifier: 'capped', dexModifierCap: 2 },
      });
      expect(
        pack.records.find((r) => r.key === 'equipment:chain-mail')?.data,
      ).toMatchObject({
        ac: '16',
        armorClass: { base: 16, dexModifier: 'none' },
      });
      expect(
        pack.records.find((r) => r.key === 'equipment:shield')?.data,
      ).toMatchObject({
        ac: '+2',
        armorType: 'shield',
        armorClass: { bonus: 2 },
      });
    });

    it('carries landmark records from each reconstructed table', () => {
      // One armor (heavy, with a strength requirement), one weapon (zipped
      // damage + weight + properties), and one tool.
      expect(category('equipment:plate')).toBe('armor');
      expect(category('equipment:longsword')).toBe('weapon');
      expect(category('equipment:smiths-tools')).toBe('tool');

      const longsword = pack.records.find(
        (r) => r.key === 'equipment:longsword',
      );
      expect(longsword?.data).toMatchObject({
        category: 'weapon',
        damageDie: '1d8',
        damageType: 'slashing',
        weight: '3 lb.',
        properties: ['Versatile (1d10)'],
        weaponCategory: 'martial',
        weaponRange: 'melee',
      });
    });

    // eshyra-erf5.3.1: every weapon carries its SRD simple/martial proficiency
    // category and melee/ranged engagement range, derived from the Weapons
    // table's four sub-headers rather than patched in by hand.
    it('tags every weapon with its SRD simple/martial melee/ranged group', () => {
      const weapons = equipment.filter(
        (r) => (r.data as { category?: unknown }).category === 'weapon',
      );
      const counts = new Map<string, number>();
      for (const weapon of weapons) {
        const data = weapon.data as {
          weaponCategory?: unknown;
          weaponRange?: unknown;
        };
        expect(['simple', 'martial'], weapon.key).toContain(
          data.weaponCategory,
        );
        expect(['melee', 'ranged'], weapon.key).toContain(data.weaponRange);
        const bucket = `${data.weaponCategory}-${data.weaponRange}`;
        counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
      }
      // The reviewed SRD 5.1 weapon table: 10 simple melee, 4 simple ranged,
      // 18 martial melee, 5 martial ranged (37 total).
      expect(Object.fromEntries(counts)).toEqual({
        'simple-melee': 10,
        'simple-ranged': 4,
        'martial-melee': 18,
        'martial-ranged': 5,
      });
      // One representative per group.
      expect(category('equipment:club')).toBe('weapon');
      expect(
        pack.records.find((r) => r.key === 'equipment:club')?.data,
      ).toMatchObject({ weaponCategory: 'simple', weaponRange: 'melee' });
      expect(
        pack.records.find((r) => r.key === 'equipment:sling')?.data,
      ).toMatchObject({ weaponCategory: 'simple', weaponRange: 'ranged' });
      expect(
        pack.records.find((r) => r.key === 'equipment:battleaxe')?.data,
      ).toMatchObject({ weaponCategory: 'martial', weaponRange: 'melee' });
      // The Net is Martial Ranged despite having no damage die/type.
      expect(
        pack.records.find((r) => r.key === 'equipment:net')?.data,
      ).toMatchObject({ weaponCategory: 'martial', weaponRange: 'ranged' });
    });

    // eshyra-erf5.3.2: named SRD equipment groups (arcane focus, druidic
    // focus, holy symbol, artisan's tools, gaming set, musical instrument) are
    // tagged with a structured equipmentGroup so starting-equipment filters
    // and proficiency choices can enumerate candidates without prose/name
    // heuristics.
    it('tags every focus/symbol/instrument/tool group member with equipmentGroup', () => {
      const byGroup = new Map<string, string[]>();
      for (const item of equipment) {
        const group = (item.data as { equipmentGroup?: unknown })
          .equipmentGroup;
        if (typeof group !== 'string') continue;
        const bucket = byGroup.get(group) ?? [];
        bucket.push(item.key);
        byGroup.set(group, bucket);
      }
      expect(
        Object.fromEntries(
          [...byGroup].map(([group, keys]) => [group, keys.sort()]),
        ),
      ).toEqual({
        'arcane-focus': [
          'equipment:crystal',
          'equipment:orb',
          'equipment:rod',
          'equipment:staff',
          'equipment:wand',
        ],
        'druidic-focus': [
          'equipment:sprig-of-mistletoe',
          'equipment:totem',
          'equipment:wooden-staff',
          'equipment:yew-wand',
        ],
        'holy-symbol': [
          'equipment:amulet',
          'equipment:emblem',
          'equipment:reliquary',
        ],
        'artisans-tools': [
          'equipment:alchemists-supplies',
          'equipment:brewers-supplies',
          'equipment:calligraphers-supplies',
          'equipment:carpenters-tools',
          'equipment:cartographers-tools',
          'equipment:cobblers-tools',
          'equipment:cooks-utensils',
          'equipment:glassblowers-tools',
          'equipment:jewelers-tools',
          'equipment:leatherworkers-tools',
          'equipment:masons-tools',
          'equipment:painters-supplies',
          'equipment:potters-tools',
          'equipment:smiths-tools',
          'equipment:tinkers-tools',
          'equipment:weavers-tools',
          'equipment:woodcarvers-tools',
        ],
        'gaming-set': ['equipment:dice-set', 'equipment:playing-card-set'],
        'musical-instrument': [
          'equipment:bagpipes',
          'equipment:drum',
          'equipment:dulcimer',
          'equipment:flute',
          'equipment:horn',
          'equipment:lute',
          'equipment:lyre',
          'equipment:pan-flute',
          'equipment:shawm',
          'equipment:viol',
        ],
        // The printed rows of the Tack, Harness, and Drawn Vehicles table
        // (eshyra-o9bd.19.2.3.1; membership asserted in
        // srdTaxonomyDurations.test.ts).
        'tack-harness-drawn-vehicles': [
          'equipment:bit-and-bridle',
          'equipment:carriage',
          'equipment:cart',
          'equipment:chariot',
          'equipment:feed-per-day',
          'equipment:saddle-exotic',
          'equipment:saddle-military',
          'equipment:saddle-pack',
          'equipment:saddle-riding',
          'equipment:saddlebags',
          'equipment:sled',
          'equipment:stabling-per-day',
          'equipment:wagon',
        ],
      });
      // Unrelated shared-description labels ("rope", "tent") must not leak
      // into equipmentGroup — they describe why two items share prose, not a
      // proficiency/filter category.
      expect(
        pack.records.find((r) => r.key === 'equipment:rope-hempen-50-feet')
          ?.data,
      ).not.toHaveProperty('equipmentGroup');
    });

    // loreweaver-4zu: the Adventuring Gear table is reconstructed from two
    // interleaved physical columns whose item names are fully separated from
    // their cost/weight cells; these spot-checks guard the deterministic
    // name↔value zip (a left-column item, a right-column item, a sub-item under
    // a category header, and a Container Capacity attachment).
    it('reconstructs Adventuring Gear cost/weight and container capacity', () => {
      // Left-column item (its value arrives interleaved with right-column rows).
      expect(category('equipment:backpack')).toBe('gear');
      expect(
        pack.records.find((r) => r.key === 'equipment:backpack')?.data,
      ).toMatchObject({
        category: 'gear',
        cost: '2 gp',
        weight: '5 lb.',
        capacity: '1 cubic foot/30 pounds of gear',
        description:
          'You can also strap items, such as a bedroll or a coil of rope, to the outside of a backpack.',
      });
      // Right-column complete row.
      expect(
        pack.records.find((r) => r.key === 'equipment:potion-of-healing')?.data,
      ).toMatchObject({ category: 'gear', cost: '50 gp', weight: '1/2 lb.' });
      // Sub-item under the "Arcane focus" category header (header itself has no
      // cost cell and must not become a record).
      expect(
        pack.records.find((r) => r.key === 'equipment:crystal')?.data,
      ).toMatchObject({ category: 'gear', cost: '10 gp', weight: '1 lb.' });
      expect(pack.records.some((r) => r.key === 'equipment:arcane-focus')).toBe(
        false,
      );
    });

    // eshyra-erf5.4: the only name shared across the equipment/magic-item
    // kinds. Each spelling is independently source-accurate for its own
    // physical location — the Adventuring Gear table row prints item names
    // in sentence case ("Potion of healing", p69), while the Magic Items A-Z
    // section prints named entries as Title Case headings ("Potion of
    // Healing", p234) — so this is NOT normalized to one spelling: doing so
    // would misquote whichever source location it no longer matches.
    it('keeps Potion of Healing at each kind’s own source capitalization (eshyra-erf5.4)', () => {
      expect(
        pack.records.find((r) => r.key === 'equipment:potion-of-healing')?.name,
      ).toBe('Potion of healing');
      expect(
        pack.records.find((r) => r.key === 'magic-item:potion-of-healing')
          ?.name,
      ).toBe('Potion of Healing');
    });

    it('imports Mounts and Vehicles with per-table categories (loreweaver-4zu)', () => {
      expect(
        pack.records.find((r) => r.key === 'equipment:warhorse')?.data,
      ).toMatchObject({
        category: 'mount',
        cost: '400 gp',
        speed: '60 ft.',
        carryingCapacity: '540 lb.',
      });
      expect(
        pack.records.find((r) => r.key === 'equipment:galley')?.data,
      ).toMatchObject({
        category: 'vehicle',
        cost: '30,000 gp',
        speed: '4 mph',
      });
      // The Tack/Harness/Drawn Vehicles table is cost/weight gear; the "Saddle"
      // sub-header's bare variants are qualified to "Saddle, <variant>".
      expect(
        pack.records.find((r) => r.key === 'equipment:saddle-military')?.data,
      ).toMatchObject({ category: 'gear', cost: '20 gp', weight: '30 lb.' });
      expect(
        pack.records.find((r) => r.key === 'equipment:carriage')?.data,
      ).toMatchObject({ category: 'gear', cost: '100 gp', weight: '600 lb.' });
    });

    it('imports Equipment Packs as priced bundles with verbatim contents', () => {
      const burglars = pack.records.find(
        (r) => r.key === 'equipment:burglars-pack',
      );
      expect(burglars?.data).toMatchObject({ category: 'pack', cost: '16 gp' });
      const description = (burglars?.data as { description?: unknown })
        ?.description;
      expect(typeof description).toBe('string');
      expect(description).toContain('Includes a backpack');
      expect(description).toContain('strapped to the side of it');
    });

    it('attaches gameplay mechanics to the owning equipment records', () => {
      const description = (key: string): string => {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key}`).toBeDefined();
        return (record?.data as { description: string })?.description;
      };
      expect(description('equipment:acid-vial')).toContain('2d6 acid damage');
      expect(description('equipment:alchemists-fire-flask')).toContain(
        'DC 10 Dexterity check to extinguish the flames',
      );
      expect(description('equipment:antitoxin-vial')).toContain(
        'no benefit to undead or constructs',
      );
      expect(description('equipment:holy-water-flask')).toContain(
        '2d6 radiant damage',
      );
      expect(description('equipment:healers-kit')).toContain(
        'without needing to make a Wisdom (Medicine) check',
      );
      expect(description('equipment:hunting-trap')).toContain(
        'DC 13 Strength check',
      );
      expect(description('equipment:poison-basic-vial')).toContain(
        'retains potency for 1 minute',
      );
      expect(description('equipment:disguise-kit')).toContain(
        'create a visual disguise',
      );
      expect(description('equipment:thieves-tools')).toContain(
        'disarm traps or open locks',
      );
      expect(description('equipment:lamp')).toContain('burns for 6 hours');
      expect(description('equipment:lantern-bullseye')).toContain(
        '60-foot cone',
      );
      expect(description('equipment:tinderbox')).toContain(
        'Lighting any other fire takes 1 minute',
      );
      expect(description('equipment:chain-shirt')).toContain(
        'worn between layers of clothing or leather',
      );
      expect(description('equipment:chain-shirt')).not.toMatch(/\bor$/);
      expect(description('equipment:leather')).toContain(
        'The breastplate and shoulder protectors',
      );
      expect(description('equipment:leather')).not.toContain(
        'worn between layers of clothing or leather',
      );
    });

    it('has no equipment descriptions ending in suspicious dangling connectors', () => {
      const dangling = /\b(?:and|or|the|with|of the)$/i;
      const offenders = equipment
        .filter((record) => {
          const description = (record.data as { description?: unknown })
            .description;
          return typeof description === 'string' && dangling.test(description);
        })
        .map((record) => record.key);
      expect(offenders).toEqual([]);
    });

    it('keeps description provenance alongside the table-row page', () => {
      expect(
        pack.records.find((record) => record.key === 'equipment:acid-vial')
          ?.provenance.locator,
      ).toBe('pp. 66, 69');
      expect(
        pack.records.find((record) => record.key === 'equipment:thieves-tools')
          ?.provenance.locator,
      ).toBe('pp. 70, 71');
    });
  });

  describe('spell-list membership normalization (eshyra-vzrx)', () => {
    it('links Hunter’s Mark to the Ranger list despite source apostrophe variants', () => {
      const huntersMark = pack.records.find(
        (record) => record.key === 'spell:hunters-mark',
      );
      expect(huntersMark?.name).toBe('Hunter’s Mark');
      expect((huntersMark?.data as { classes?: unknown })?.classes).toEqual([
        'Ranger',
      ]);
    });
  });

  // loreweaver-7ok: the alphabetic Spell Descriptions section ends with "Zone
  // of Truth", immediately followed by the gamemastering "Traps" subsection;
  // and the SRD justifies paragraphs, so the "Wish" spell's right-aligned last
  // word "wish" sat just left of the page gutter on p193. Two distinct bugs
  // corrupted the final spell bodies: the spell-descriptions end anchor missed
  // "Traps" (so "Zone of Truth" absorbed the entire Traps→Poisons run), and the
  // column splitter swept "wish" into the right column (so "Word of Recall"
  // gained a stray "wish" mid-sentence). Both are fixed at the importer; these
  // assertions guard the committed pack against either regressing.
  describe('spell-section boundary regression (loreweaver-7ok)', () => {
    function spellDescription(key: string): string {
      const record = pack.records.find((r) => r.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      const data = record?.data as { description?: unknown };
      expect(typeof data.description).toBe('string');
      return data.description as string;
    }

    it('Word of Recall body matches the SRD and carries no neighboring-spell contamination', () => {
      const description = spellDescription('spell:word-of-recall');
      // The true SRD sentence runs straight from "isn't" to "dedicated".
      expect(description).toContain(
        'in an area that isn’t dedicated to your deity, the spell has no effect.',
      );
      expect(description.endsWith('the spell has no effect.')).toBe(true);
      // The pre-fix artifact: the Wish spell's stray "wish" wedged between
      // "isn't" and "dedicated". No standalone "wish" token may remain.
      expect(description).not.toMatch(/\bwish\b/i);
    });

    it('Zone of Truth body ends at the spell boundary and excludes the Traps section', () => {
      const description = spellDescription('spell:zone-of-truth');
      expect(
        description.endsWith('it remains within the boundaries of the truth.'),
      ).toBe(true);
      // The pre-fix artifact: the end anchor missed "Traps", so the body ran on
      // through Traps, Diseases, Madness, Objects, and the Poisons table. None
      // of those landmarks may appear in the spell body.
      for (const leaked of [
        'Traps can be found',
        'Purple Worm Poison',
        'Serpent Venom',
        'Truth Serum',
      ]) {
        expect(description).not.toContain(leaked);
      }
      // A faithful Zone of Truth body is short; the contaminated one was
      // ~38k characters of trailing gamemastering text.
      expect(description.length).toBeLessThan(2000);
    });
  });

  describe('spell-embedded table linkage (eshyra-o4j7)', () => {
    const expected: Readonly<Record<string, readonly string[]>> = {
      'spell:animate-objects': ['table:animated-object-statistics'],
      'spell:confusion': ['table:confusion-behavior'],
      'spell:control-weather': [
        'table:precipitation',
        'table:temperature',
        'table:wind',
      ],
      'spell:creation': ['table:creation-material-duration'],
      'spell:reincarnate': ['table:reincarnate-race'],
      'spell:scrying': ['table:scrying-connection', 'table:scrying-knowledge'],
      'spell:teleport': ['table:teleport-familiarity'],
    };

    function refsFor(spellKey: string): readonly string[] {
      const spell = pack.records.find((record) => record.key === spellKey);
      expect(spell, `expected ${spellKey} in the committed pack`).toBeDefined();
      return (
        (spell?.data as { tableRefs?: readonly string[] })?.tableRefs ?? []
      );
    }

    it('links every affected spell to its exact embedded table set', () => {
      for (const [spellKey, tableRefs] of Object.entries(expected)) {
        expect(refsFor(spellKey)).toEqual(tableRefs);
      }
    });

    it('links Control Weather to exactly the three weather tables', () => {
      expect(refsFor('spell:control-weather')).toEqual([
        'table:precipitation',
        'table:temperature',
        'table:wind',
      ]);
    });

    it('links Teleport to the familiarity matrix', () => {
      expect(refsFor('spell:teleport')).toEqual(['table:teleport-familiarity']);
    });

    it('resolves every spell tableRef to an existing table record', () => {
      const tables = new Set(
        pack.records
          .filter((record) => record.kind === 'table')
          .map((record) => record.key),
      );
      for (const spellKey of Object.keys(expected)) {
        for (const tableRef of refsFor(spellKey)) {
          expect(tables.has(tableRef), `${spellKey} -> ${tableRef}`).toBe(true);
        }
      }
    });

    it('makes every embedded spell table reachable from exactly one spell', () => {
      const owners = new Map<string, string[]>();
      for (const record of pack.records) {
        if (record.kind !== 'spell') continue;
        const refs = (record.data as { tableRefs?: readonly string[] })
          .tableRefs;
        for (const ref of refs ?? []) {
          const list = owners.get(ref) ?? [];
          list.push(record.key);
          owners.set(ref, list);
        }
      }
      for (const [spellKey, tableRefs] of Object.entries(expected)) {
        for (const tableRef of tableRefs) {
          expect(owners.get(tableRef)).toEqual([spellKey]);
        }
      }
    });

    it('keeps the original spell prose, strips the embedded table, and adds navigation refs', () => {
      const animateObjects = pack.records.find(
        (record) => record.key === 'spell:animate-objects',
      );
      const description = (animateObjects?.data as { description?: string })
        ?.description;
      // Authored prose is preserved on both sides of where the table sat.
      expect(description).toContain('Objects come to life at your command.');
      expect(description).toContain(
        'An animated object is a construct with AC, hit points, attacks, Strength, and Dexterity determined by its size.',
      );
      // The embedded statistics table is stripped from prose (eshyra-3anh); it
      // remains reachable as structured data via tableRefs.
      expect(description).not.toContain('Animated Object Statistics');
      expect(description).not.toContain('Tiny 20 18');
      expect(
        (animateObjects?.data as { tableRefs?: readonly string[] })?.tableRefs,
      ).toContain('table:animated-object-statistics');
    });
  });

  describe('embedded-table prose strip (eshyra-3anh)', () => {
    function prose(key: string): string {
      const record = pack.records.find((entry) => entry.key === key);
      expect(record, key).toBeDefined();
      const data = record?.data as { description?: string; text?: string };
      return data.description ?? data.text ?? '';
    }

    function tableRecord(key: string) {
      const record = pack.records.find((entry) => entry.key === key);
      expect(record?.kind, key).toBe('table');
      return record;
    }

    it('removes the garbled linearization from known embedded-table owners', () => {
      expect(prose('magic-item:necklace-of-prayer-beads')).not.toContain(
        '20 Wind Wind walk walking',
      );
      expect(prose('magic-item:deck-of-many-things')).not.toContain(
        'Playing Card Card Ace of diamonds Vizier',
      );
      expect(prose('spell:teleport')).not.toContain(
        'Off On Familiarity Mishap Area Target Target',
      );
      const armor = prose('magic-item:armor-of-resistance');
      expect(armor).not.toContain('Lightning 10 Thunder');
      expect(armor.trimEnd().endsWith('Lightning 10 Thunder')).toBe(false);
    });

    it('keeps the surrounding authored prose intact after the strip', () => {
      // End-of-body table: the sentence before the table is the new tail.
      expect(prose('magic-item:necklace-of-prayer-beads')).toMatch(
        /can’t be used again until the next dawn\.$/,
      );
      // Mid-body tables: prose rejoins cleanly across the removed span.
      expect(prose('magic-item:deck-of-many-things')).toContain(
        'making it possible to draw the same card twice. Balance.',
      );
      expect(prose('spell:teleport')).toContain(
        'The GM rolls d100 and consults the table. Familiarity.',
      );
    });

    it('leaves the authoritative table:* records intact and complete', () => {
      expect(tableRecord('table:necklace-of-prayer-beads')?.data).toMatchObject(
        {
          columns: ['d20', 'Bead of …', 'Spell'],
        },
      );
      expect(
        (
          tableRecord('table:necklace-of-prayer-beads')?.data as {
            rows: unknown[][];
          }
        )?.rows,
      ).toContainEqual(['20', 'Wind walking', 'Wind walk']);
      expect(tableRecord('table:deck-of-many-things')?.data).toMatchObject({
        columns: ['Playing Card', 'Card'],
      });
      expect(tableRecord('table:teleport-familiarity')?.data).toMatchObject({
        columns: [
          'Familiarity',
          'Mishap',
          'Similar Area',
          'Off Target',
          'On Target',
        ],
      });
      expect(tableRecord('table:armor-of-resistance')?.data).toMatchObject({
        columns: ['d10', 'Damage Type'],
      });
    });

    it('leaves no detectable table linearization in any prose field', () => {
      // Narrow signatures of a flattened table run that survived into prose:
      // an immediately repeated capitalized word ("Card Card", "Wind Wind",
      // "Target Target") or three dice ranges packed into a short window. Both
      // only occur when table cells are reflowed as prose; authored SRD prose
      // does not. (A bare "dNN Word" header token is intentionally NOT a
      // signature: legitimate prose says "you have a d10 Hit Die".)
      const repeatedWord = /\b([A-Z][a-z]{2,})\s+\1\b/;
      const dieRange = /\b\d{1,3}\s*[–—]\s*\d{1,3}\b/g;
      const offenders: string[] = [];
      for (const record of pack.records) {
        const data = record.data as { description?: string; text?: string };
        const text = data.description ?? data.text;
        if (typeof text !== 'string') continue;
        if (repeatedWord.test(text)) {
          offenders.push(`${record.key} (repeated word)`);
          continue;
        }
        const ranges = [...text.matchAll(dieRange)].map((m) => m.index ?? 0);
        for (let i = 0; i + 2 < ranges.length; i++) {
          if (ranges[i + 2] - ranges[i] < 120) {
            offenders.push(`${record.key} (dice-range run)`);
            break;
          }
        }
      }
      expect(offenders).toEqual([]);
    });
  });

  describe('Half-Dragon Template region (eshyra-4a7.10.3)', () => {
    it('emits complete guidance linked to both structured tables', () => {
      const rule = pack.records.find(
        (record) => record.key === 'rule:half-dragon-template',
      );
      expect(rule?.data).toEqual({
        text:
          'A beast, humanoid, giant, or monstrosity can become a half-dragon. ' +
          'It keeps its statistics, except as follows. Challenge. To avoid ' +
          'recalculating the creature’s challenge rating, apply the template ' +
          'only to a creature that meets the optional prerequisite in the ' +
          'Breath Weapon table below. Otherwise, recalculate the rating after ' +
          'you apply the template. Senses. The half-dragon gains blindsight ' +
          'with a radius of 10 feet and darkvision with a radius of 60 feet. ' +
          'Resistances. The half-dragon gains resistance to a type of damage ' +
          'based on its color. Languages. The half-dragon speaks Draconic in ' +
          'addition to any other languages it knows. New Action: Breath Weapon. ' +
          'The half-dragon has the breath weapon of its dragon half. The ' +
          'half-dragon’s size determines how this action functions.',
        tableRefs: [
          'table:half-dragon-damage-resistance',
          'table:half-dragon-breath-weapon',
        ],
      });
    });

    it('pins both reconstructed table payloads', () => {
      const damageResistance = pack.records.find(
        (record) => record.key === 'table:half-dragon-damage-resistance',
      );
      expect(damageResistance?.data).toEqual({
        columns: ['Color', 'Damage Resistance'],
        rows: [
          ['Black or copper', 'Acid'],
          ['Blue or bronze', 'Lightning'],
          ['Brass, gold, or red', 'Fire'],
          ['Green', 'Poison'],
          ['Silver or white', 'Cold'],
        ],
      });

      const breathWeapon = pack.records.find(
        (record) => record.key === 'table:half-dragon-breath-weapon',
      );
      expect(breathWeapon?.data).toEqual({
        columns: ['Size', 'Breath Weapon', 'Optional Prerequisite'],
        rows: [
          ['Large or smaller', 'As a wyrmling', 'Challenge 2 or higher'],
          ['Huge', 'As a young dragon', 'Challenge 7 or higher'],
          ['Gargantuan', 'As an adult dragon', 'Challenge 8 or higher'],
        ],
      });
    });
  });

  describe('Monsters family taxonomy (eshyra-4a7.10.2)', () => {
    function familyPath(key: string): readonly string[] | undefined {
      const record = pack.records.find((candidate) => candidate.key === key);
      return (record?.data as { familyPath?: readonly string[] })?.familyPath;
    }

    it('emits ordinary, multi-member, nested-dragon, and late family paths', () => {
      expect(familyPath('creature:deva')).toEqual(['Angels']);
      expect(familyPath('creature:rug-of-smothering')).toEqual([
        'Animated Objects',
      ]);
      expect(familyPath('creature:ancient-black-dragon')).toEqual([
        'Dragons',
        'Chromatic Dragons',
        'Black Dragons',
      ]);
      expect(familyPath('creature:ancient-silver-dragon')).toEqual([
        'Dragons',
        'Metallic Dragons',
        'Silver Dragons',
      ]);
      expect(familyPath('creature:vampire-spawn')).toEqual(['Vampires']);
      expect(familyPath('creature:ogre-zombie')).toEqual(['Zombies']);
      expect(
        pack.records.filter(
          (record) =>
            record.kind === 'creature' &&
            (record.data as { familyPath?: unknown }).familyPath !== undefined,
        ),
      ).toHaveLength(116);
    });

    it('does not leak family paths onto adjacent standalone or appendix creatures', () => {
      expect(familyPath('creature:ankheg')).toBeUndefined();
      expect(familyPath('creature:dragon-turtle')).toBeUndefined();
      expect(familyPath('creature:wight')).toBeUndefined();
      expect(familyPath('creature:ape')).toBeUndefined();
    });

    it('does not emit empty rules for taxonomy headings', () => {
      const ruleNames = new Set(
        pack.records
          .filter((record) => record.kind === 'rule')
          .map((record) => record.name),
      );
      for (const heading of [
        'Angels',
        'Animated Objects',
        'Dragons, Chromatic',
        'Black Dragon',
        'Vampires',
        'Zombies',
      ]) {
        expect(ruleNames.has(heading), heading).toBe(false);
      }
    });
  });

  describe('Customizing NPCs guidance region (eshyra-4a7.10.6)', () => {
    it('emits the complete guidance prose with no adjacent NPC stat-block bleed', () => {
      const rule = pack.records.find(
        (record) => record.key === 'rule:customizing-npcs',
      );
      expect(rule?.name).toBe('Customizing NPCs');
      expect(rule?.data).toEqual({
        text:
          'There are many easy ways to customize the NPCs in this appendix ' +
          'for your home campaign. Racial Traits. You can add racial traits ' +
          'to an NPC. For example, a halfling druid might have a speed of 25 ' +
          'feet and the Lucky trait. Adding racial traits to an NPC doesn’t ' +
          'alter its challenge rating. For more on racial traits, see the ' +
          'Player’s Handbook. Spell Swaps. One way to customize an NPC ' +
          'spellcaster is to replace one or more of its spells. You can ' +
          'substitute any spell on the NPC’s spell list with a different ' +
          'spell of the same level from the same spell list. Swapping spells ' +
          'in this manner doesn’t alter an NPC’s challenge rating. Armor and ' +
          'Weapon Swaps. You can upgrade or downgrade an NPC’s armor, or add ' +
          'or switch weapons. Adjustments to Armor Class and damage can ' +
          'change an NPC’s challenge rating. Magic Items. The more powerful ' +
          'an NPC, the more likely it has one or more magic items in its ' +
          'possession. An archmage, for example, might have a magic staff or ' +
          'wand, as well as one or more potions and scrolls. Giving an NPC a ' +
          'potent damage-dealing magic item could alter its challenge rating.',
      });
      // Boundary guard: the slice is truncated before the first NPC stat block
      // ("Acolyte"), so none of its stat-block lines may appear in the body.
      const text = (rule?.data as { text?: string })?.text ?? '';
      expect(text).not.toContain('Acolyte');
      expect(text).not.toContain('Armor Class 10');
      expect(text).not.toContain('Challenge 1/4');
    });
  });

  // The canonical table set is Difficulty Classes, two trap tables, three
  // Madness tables, and two Objects tables. XP/treasure reconstruction remains
  // fixture-only because those families are absent from this SRD source.
  describe('table coverage regression baseline (loreweaver-46m, loreweaver-hvp, loreweaver-uuk)', () => {
    const tables = pack.records.filter((record) => record.kind === 'table');

    function table(key: string) {
      const record = tables.find((candidate) => candidate.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return record;
    }

    it('links owned tables to their owner via tableRefs (eshyra-o9bd.8.1)', () => {
      const owner = (key: string) => {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key} in the committed pack`).toBeDefined();
        return (record?.data as { tableRefs?: string[] })?.tableRefs;
      };
      // Single-table magic item and a 1:1 economy rule.
      expect(owner('magic-item:wand-of-wonder')).toEqual([
        'table:wand-of-wonder',
      ]);
      expect(owner('rule:trade-goods')).toEqual(['table:trade-goods']);
      // Multi-table owners carry a sorted, complete ref list.
      expect(owner('magic-item:cube-of-force')).toEqual([
        'table:cube-of-force-charges-lost',
        'table:cube-of-force-faces',
      ]);
      expect(owner('magic-item:bag-of-tricks')).toEqual([
        'table:gray-bag-of-tricks',
        'table:rust-bag-of-tricks',
        'table:tan-bag-of-tricks',
      ]);
      // The structure audit's table-owner-link gate is clean for this pack.
      expect(
        auditSrdStructure(pack).filter(
          (finding) => finding.category === 'table-owner-link',
        ),
      ).toEqual([]);
    });

    it('links rule/background/feature-owned tables (eshyra-o9bd.8.2)', () => {
      const owner = (key: string) => {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key} in the committed pack`).toBeDefined();
        return (record?.data as { tableRefs?: string[] })?.tableRefs;
      };
      // Multiclassing rules name their table verbatim in prose.
      expect(owner('rule:prerequisites')).toEqual([
        'table:multiclassing-prerequisites',
      ]);
      expect(owner('rule:proficiencies')).toEqual([
        'table:multiclassing-proficiencies',
      ]);
      expect(owner('rule:spellcasting')).toEqual([
        'table:multiclass-spellcaster-spell-slots-per-spell-level',
      ]);
      // Character Advancement is owned by the Experience Points rule that names
      // it, even though other rules also mention it in prose.
      expect(owner('rule:experience-points')).toEqual([
        'table:character-advancement',
      ]);
      // The Objects rule owns both object tables (sorted).
      expect(owner('rule:objects')).toEqual([
        'table:object-armor-class',
        'table:object-hit-points',
      ]);
      // Madness Effects owns all three madness tables.
      expect(owner('rule:madness-effects')).toEqual([
        'table:indefinite-madness',
        'table:long-term-madness',
        'table:short-term-madness',
      ]);
      // Sentient-magic-item rules each own their roll table.
      expect(owner('rule:special-purpose')).toEqual([
        'table:sentient-magic-item-special-purpose',
      ]);
      // Feature owners.
      expect(owner('feature:sorcerer:font-of-magic')).toEqual([
        'table:creating-spell-slots',
      ]);
      expect(owner('feature:draconic-bloodline:dragon-ancestor')).toEqual([
        'table:draconic-bloodline-draconic-ancestry',
      ]);
      // Background owner: all four Acolyte roll tables.
      expect(owner('background:acolyte')).toEqual([
        'table:acolyte-bonds',
        'table:acolyte-flaws',
        'table:acolyte-ideals',
        'table:acolyte-personality-traits',
      ]);
    });

    it('links the remaining section-owned reference tables (eshyra-o9bd.8.3)', () => {
      const owner = (key: string) => {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key} in the committed pack`).toBeDefined();
        return (record?.data as { tableRefs?: string[] })?.tableRefs;
      };
      // Each pantheon rule owns its deity table.
      expect(owner('rule:the-celtic-pantheon')).toEqual([
        'table:celtic-deities',
      ]);
      expect(owner('rule:the-norse-pantheon')).toEqual(['table:norse-deities']);
      // The Languages section owns both language tables (sorted).
      expect(owner('rule:languages')).toEqual([
        'table:exotic-languages',
        'table:standard-languages',
      ]);
      expect(owner('rule:coinage')).toEqual(['table:standard-exchange-rates']);
      expect(owner('rule:speed')).toEqual(['table:travel-pace']);
      expect(owner('rule:size')).toEqual(['table:size-categories']);
      // Trap effects owns both trap reference tables.
      expect(owner('rule:trap-effects')).toEqual([
        'table:damage-severity-by-level',
        'table:trap-save-dcs-and-attack-bonuses',
      ]);
    });

    it('links reviewed secondary rule references to existing tables (eshyra-o9bd.18.7.8.2)', () => {
      const refsFor = (key: string) => {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key} in the committed pack`).toBeDefined();
        return (record?.data as { tableRefs?: string[] })?.tableRefs;
      };

      expect(SRD_5_1_TABLE_ADDITIONAL_REFERRERS).toEqual({
        'table:character-advancement': ['rule:beyond-1st-level'],
        'table:lifestyle-expenses': ['rule:expenses-lifestyle-expenses'],
        'table:size-categories': ['rule:creature-size'],
      });
      expect(refsFor('rule:beyond-1st-level')).toEqual([
        'table:character-advancement',
      ]);
      expect(refsFor('rule:creature-size')).toEqual(['table:size-categories']);
      expect(refsFor('rule:expenses-lifestyle-expenses')).toEqual([
        'table:lifestyle-expenses',
      ]);
    });

    it('records canonical owners for reviewed duplicate rule rows (eshyra-o9bd.18.7.8.2)', () => {
      expect(
        Object.keys(SRD_5_1_RULE_DUPLICATE_CANONICAL_OWNERS).sort(),
      ).toEqual([
        'rule:armor-class',
        'rule:charisma-spellcasting-ability',
        'rule:heavy-armor-category',
        'rule:intelligence-spellcasting-ability',
        'rule:light-armor',
        'rule:medium-armor',
        'rule:oath-of-devotion-oath-spells',
        'rule:senses-blindsight',
        'rule:senses-darkvision',
        'rule:senses-truesight',
        'rule:the-fiend-expanded-spell-list',
        'rule:wisdom-spellcasting-ability',
      ]);
      expect(
        SRD_5_1_RULE_DUPLICATE_CANONICAL_OWNERS['rule:heavy-armor-category'],
      ).toEqual([
        'equipment:chain-mail',
        'equipment:plate',
        'equipment:ring-mail',
        'equipment:splint',
      ]);
      expect(
        SRD_5_1_RULE_DUPLICATE_CANONICAL_OWNERS['rule:light-armor'],
      ).toEqual([
        'equipment:leather',
        'equipment:padded',
        'equipment:studded-leather',
      ]);
      expect(
        SRD_5_1_RULE_DUPLICATE_CANONICAL_OWNERS['rule:medium-armor'],
      ).toEqual([
        'equipment:breastplate',
        'equipment:chain-shirt',
        'equipment:half-plate',
        'equipment:hide',
        'equipment:scale-mail',
      ]);

      const keys = new Set(pack.records.map((record) => record.key));
      for (const [duplicateKey, ownerKeys] of Object.entries(
        SRD_5_1_RULE_DUPLICATE_CANONICAL_OWNERS,
      )) {
        expect(keys.has(duplicateKey), `expected ${duplicateKey}`).toBe(true);
        expect(
          ownerKeys.length,
          `${duplicateKey} has no canonical owner`,
        ).toBeGreaterThan(0);
        for (const ownerKey of ownerKeys) {
          expect(
            keys.has(ownerKey),
            `${duplicateKey} canonical owner ${ownerKey} must exist`,
          ).toBe(true);
        }
      }
    });

    it('classifies every table as owned or deliberately standalone (eshyra-o9bd.8.3)', () => {
      // Completeness gate: no emitted table is unreachable and unclassified.
      expect(
        auditSrdStructure(pack).filter(
          (finding) => finding.category === 'table-reachability',
        ),
      ).toEqual([]);
      // The single deliberately-ownerless reference table is the CR ->
      // proficiency-bonus monster-stat table, which has no link.
      const pb = pack.records.find(
        (record) =>
          record.key === 'table:proficiency-bonus-by-challenge-rating',
      );
      expect(pb).toBeDefined();
      const referrers = pack.records.filter((record) => {
        const refs = (record.data as { tableRefs?: string[] }).tableRefs;
        return (
          Array.isArray(refs) &&
          refs.includes('table:proficiency-bonus-by-challenge-rating')
        );
      });
      expect(referrers).toEqual([]);
      // The standalone allow-list cannot rot: every entry is an emitted table.
      const tableKeys = new Set(
        pack.records
          .filter((record) => record.kind === 'table')
          .map((record) => record.key),
      );
      for (const standalone of SRD_5_1_STANDALONE_TABLES) {
        expect(tableKeys.has(standalone), `${standalone} must be emitted`).toBe(
          true,
        );
      }
    });

    it('contains exactly the reviewed table key set', () => {
      expect(tables.map((record) => record.key).sort()).toEqual([
        // Core-rules table behind an excluded caption (eshyra-10t).
        'table:ability-scores-and-modifiers',
        // The four Acolyte suggested-characteristics roll tables
        // (eshyra-0m9.17), named "<Background> <Label>s" by parseBackgrounds
        // because the SRD prints them caption-less.
        'table:acolyte-bonds',
        'table:acolyte-flaws',
        'table:acolyte-ideals',
        'table:acolyte-personality-traits',
        'table:animated-object-statistics',
        'table:apparatus-of-the-crab-levers',
        'table:armor-of-resistance',
        // Document-wide tables (eshyra-4a7.3), reconstructed by
        // parseDocumentTables from typography anchors. Caption-less tables
        // carry synthesized names: the magic-item variety/dice tables take
        // their owning item's name, the Circle of the Land terrain tables are
        // qualified "Circle of the Land (<Terrain>)", and the Sorcerer-chapter
        // Draconic Ancestry copy is "Draconic Bloodline Draconic Ancestry".
        'table:bag-of-beans',
        // Druid Wild Shape's Beast Shapes table (eshyra-4a7.6).
        'table:beast-shapes',
        'table:belt-of-giant-strength',
        'table:candle-of-invocation',
        'table:carpet-of-flying',
        // Appendix PH-B deity tables (eshyra-4a7.10.5), reconstructed by
        // parseDeityTables from the page-interleaved column blocks.
        'table:celtic-deities',
        'table:character-advancement',
        'table:circle-of-the-land-arctic',
        'table:circle-of-the-land-coast',
        'table:circle-of-the-land-desert',
        'table:circle-of-the-land-forest',
        'table:circle-of-the-land-grassland',
        'table:circle-of-the-land-mountain',
        'table:circle-of-the-land-swamp',
        'table:confusion-behavior',
        'table:creating-spell-slots',
        'table:creation-material-duration',
        'table:cube-of-force-charges-lost',
        'table:cube-of-force-faces',
        'table:damage-severity-by-level',
        'table:deck-of-illusions',
        'table:deck-of-many-things',
        // Cleric Destroy Undead table (eshyra-4a7.6); its caption collides by
        // name with feature:cleric:destroy-undead, mapped explicitly in source
        // coverage.
        'table:destroy-undead',
        'table:difficulty-classes',
        'table:donning-and-doffing-armor',
        'table:draconic-ancestry',
        'table:draconic-bloodline-draconic-ancestry',
        'table:dragon-scale-mail',
        'table:efreeti-bottle',
        'table:egyptian-deities',
        'table:elemental-gem',
        'table:exotic-languages',
        'table:experience-points-by-challenge-rating',
        'table:feather-token',
        'table:fiend-expanded-spells',
        'table:food-drink-and-lodging',
        'table:gray-bag-of-tricks',
        'table:greek-deities',
        // Half-Dragon Template reference tables (eshyra-4a7.10.3).
        'table:half-dragon-breath-weapon',
        'table:half-dragon-damage-resistance',
        'table:hit-dice-by-size',
        'table:horn-of-valhalla',
        'table:indefinite-madness',
        'table:iron-flask',
        'table:life-domain-spells',
        'table:lifestyle-expenses',
        'table:long-term-madness',
        'table:manual-of-golems',
        'table:multiclass-spellcaster-spell-slots-per-spell-level',
        'table:multiclassing-prerequisites',
        'table:multiclassing-proficiencies',
        'table:necklace-of-prayer-beads',
        'table:norse-deities',
        'table:oath-of-devotion-spells',
        'table:object-armor-class',
        'table:object-hit-points',
        'table:potion-of-giant-strength',
        'table:potion-of-resistance',
        'table:potions-of-healing',
        'table:precipitation',
        'table:proficiency-bonus-by-challenge-rating',
        'table:reincarnate-race',
        'table:ring-of-resistance',
        'table:ring-of-shooting-stars',
        'table:robe-of-useful-items',
        'table:rust-bag-of-tricks',
        'table:scrying-connection',
        'table:scrying-knowledge',
        'table:sentient-magic-item-alignment',
        'table:sentient-magic-item-communication',
        'table:sentient-magic-item-senses',
        'table:sentient-magic-item-special-purpose',
        'table:services',
        'table:short-term-madness',
        'table:size-categories',
        'table:spell-scroll',
        'table:sphere-of-annihilation',
        'table:staff-of-power',
        'table:staff-of-the-magi',
        'table:standard-exchange-rates',
        'table:standard-languages',
        'table:tan-bag-of-tricks',
        'table:teleport-familiarity',
        'table:temperature',
        'table:the-barbarian',
        // The remaining 11 class progression tables (eshyra-4a7.6): Fighter and
        // Rogue extract one line per row like the Barbarian; the nine
        // spellcaster/monk tables are sheared by the two-column layout and use
        // pinned-source reconstruction (classProgressionTables.ts).
        'table:the-bard',
        'table:the-cleric',
        'table:the-druid',
        'table:the-fighter',
        'table:the-monk',
        'table:the-paladin',
        'table:the-ranger',
        'table:the-rogue',
        'table:the-sorcerer',
        'table:the-warlock',
        'table:the-wizard',
        'table:trade-goods',
        'table:trap-save-dcs-and-attack-bonuses',
        // Core-rules table behind an excluded caption (eshyra-10t).
        'table:travel-pace',
        'table:wand-of-wonder',
        'table:wind',
      ]);
    });

    it('contains exactly the reviewed table name set', () => {
      expect(tables.map((record) => record.name).sort()).toEqual(
        [...EXPECTED_SRD_5_1_TABLE_NAMES].sort(),
      );
      expect(new Set(EXPECTED_SRD_5_1_TABLE_NAMES).size).toBe(
        EXPECTED_SRD_5_1_TABLE_NAMES.length,
      );
    });

    it('the table count matches the per-kind baseline', () => {
      expect(tables).toHaveLength(EXPECTED_COUNTS_BY_KIND.table);
    });

    it('structures representative magic-item option and dice-result tables', () => {
      expect(table('table:deck-of-illusions')?.data).toMatchObject({
        columns: ['Playing Card', 'Illusion'],
        rows: expect.arrayContaining([
          ['Ace of hearts', 'Red dragon'],
          ['Jokers (2)', 'You (the deck’s owner)'],
        ]),
      });
      expect(table('table:feather-token')?.data).toMatchObject({
        columns: ['d100', 'Feather Token'],
        rows: [
          ['01–20', 'Anchor'],
          ['21–35', 'Bird'],
          ['36–50', 'Fan'],
          ['51–65', 'Swan boat'],
          ['66–90', 'Tree'],
          ['91–00', 'Whip'],
        ],
      });
    });

    it('pins every spell-embedded table row and source page (eshyra-o4j7)', () => {
      expect(table('table:animated-object-statistics')).toMatchObject({
        source: 'SRD 5.1 p. 116',
        data: {
          columns: ['Size', 'HP', 'AC', 'Attack', 'Str', 'Dex'],
          rows: [
            ['Tiny', 20, 18, '+8 to hit, 1d4 + 4 damage', 4, 18],
            ['Small', 25, 16, '+6 to hit, 1d8 + 2 damage', 6, 14],
            ['Medium', 40, 13, '+5 to hit, 2d6 + 1 damage', 10, 12],
            ['Large', 50, 10, '+6 to hit, 2d10 + 2 damage', 14, 10],
            ['Huge', 80, 10, '+8 to hit, 2d12 + 4 damage', 18, 6],
          ],
        },
      });
      expect(table('table:confusion-behavior')).toMatchObject({
        source: 'SRD 5.1 p. 127',
        data: {
          columns: ['d10', 'Behavior'],
          rows: [
            [
              '1',
              'The creature uses all its movement to move in a random direction. To determine the direction, roll a d8 and assign a direction to each die face. The creature doesn’t take an action this turn.',
            ],
            ['2–6', 'The creature doesn’t move or take actions this turn.'],
            [
              '7–8',
              'The creature uses its action to make a melee attack against a randomly determined creature within its reach. If there is no creature within its reach, the creature does nothing this turn.',
            ],
            ['9–10', 'The creature can act and move normally.'],
          ],
        },
      });
      expect(table('table:precipitation')?.data.rows).toEqual([
        [1, 'Clear'],
        [2, 'Light clouds'],
        [3, 'Overcast or ground fog'],
        [4, 'Rain, hail, or snow'],
        [5, 'Torrential rain, driving hail, or blizzard'],
      ]);
      expect(table('table:temperature')?.data.rows).toEqual([
        [1, 'Unbearable heat'],
        [2, 'Hot'],
        [3, 'Warm'],
        [4, 'Cool'],
        [5, 'Cold'],
        [6, 'Arctic cold'],
      ]);
      expect(table('table:wind')?.data.rows).toEqual([
        [1, 'Calm'],
        [2, 'Moderate wind'],
        [3, 'Strong wind'],
        [4, 'Gale'],
        [5, 'Storm'],
      ]);
      expect(table('table:creation-material-duration')?.data.rows).toEqual([
        ['Vegetable matter', '1 day'],
        ['Stone or crystal', '12 hours'],
        ['Precious metals', '1 hour'],
        ['Gems', '10 minutes'],
        ['Adamantine or mithral', '1 minute'],
      ]);
      expect(table('table:reincarnate-race')?.data.rows).toEqual([
        ['01–04', 'Dragonborn'],
        ['05–13', 'Dwarf, hill'],
        ['14–21', 'Dwarf, mountain'],
        ['22–25', 'Elf, dark'],
        ['26–34', 'Elf, high'],
        ['35–42', 'Elf, wood'],
        ['43–46', 'Gnome, forest'],
        ['47–52', 'Gnome, rock'],
        ['53–56', 'Half-elf'],
        ['57–60', 'Half-orc'],
        ['61–68', 'Halfling, lightfoot'],
        ['69–76', 'Halfling, stout'],
        ['77–96', 'Human'],
        ['97–00', 'Tiefling'],
      ]);
      // Two printed tables, each under its own printed header (p176).
      expect(table('table:scrying-knowledge')).toMatchObject({
        source: 'SRD 5.1 p. 176',
        data: {
          columns: ['Knowledge', 'Save Modifier'],
          rows: [
            ['Secondhand (you have heard of the target)', '+5'],
            ['Firsthand (you have met the target)', '+0'],
            ['Familiar (you know the target well)', '−5'],
          ],
        },
      });
      expect(table('table:scrying-connection')).toMatchObject({
        source: 'SRD 5.1 p. 176',
        data: {
          columns: ['Connection', 'Save Modifier'],
          rows: [
            ['Likeness or picture', '−2'],
            ['Possession or garment', '−4'],
            ['Body part, lock of hair, bit of nail, or the like', '−10'],
          ],
        },
      });
      expect(table('table:teleport-familiarity')).toMatchObject({
        source: 'SRD 5.1 p. 186',
        data: {
          columns: [
            'Familiarity',
            'Mishap',
            'Similar Area',
            'Off Target',
            'On Target',
          ],
          rows: [
            ['Permanent circle', '—', '—', '—', '01–100'],
            ['Associated object', '—', '—', '—', '01–100'],
            ['Very familiar', '01–05', '06–13', '14–24', '25–100'],
            ['Seen casually', '01–33', '34–43', '44–53', '54–100'],
            ['Viewed once', '01–43', '44–53', '54–73', '74–100'],
            ['Description', '01–43', '44–53', '54–73', '74–100'],
            ['False destination', '01–50', '51–100', '—', '—'],
          ],
        },
      });
    });

    it('pins Madness table row counts, representative data, and source pages', () => {
      const shortTerm = table('table:short-term-madness');
      const longTerm = table('table:long-term-madness');
      const indefinite = table('table:indefinite-madness');

      expect(shortTerm?.data).toMatchObject({
        columns: ['d100', 'Effect'],
        rows: expect.arrayContaining([
          ['81–90', 'The character is stunned.'],
          ['91–100', 'The character falls unconscious.'],
        ]),
      });
      expect((shortTerm?.data as { rows: unknown[] })?.rows).toHaveLength(10);
      expect(shortTerm?.provenance.locator).toBe('p. 201');

      expect(longTerm?.data).toMatchObject({
        columns: ['d100', 'Effect'],
        rows: expect.arrayContaining([
          ['91–95', 'The character loses the ability to speak.'],
        ]),
      });
      expect((longTerm?.data as { rows: unknown[] })?.rows).toHaveLength(12);
      expect(longTerm?.provenance.locator).toBe('p. 201');

      expect(indefinite?.data).toMatchObject({
        columns: ['d100', 'Flaw'],
        rows: expect.arrayContaining([['16–25', '“I keep whatever I find.”']]),
      });
      expect((indefinite?.data as { rows: unknown[] })?.rows).toHaveLength(12);
      expect(indefinite?.provenance.locator).toBe('p. 202');
    });

    it('pins Objects table data and source pages', () => {
      const armorClass = table('table:object-armor-class');
      expect(armorClass?.data).toMatchObject({
        columns: ['Substance', 'AC'],
        rows: expect.arrayContaining([['Adamantine', 23]]),
        // eshyra-o9bd.7.4: typed object AC with split materials.
        projection: {
          kind: 'objectArmorClass',
          rows: expect.arrayContaining([
            {
              substance: 'Cloth, paper, rope',
              materials: ['Cloth', 'paper', 'rope'],
              armorClass: 11,
            },
            {
              substance: 'Adamantine',
              materials: ['Adamantine'],
              armorClass: 23,
            },
          ]),
        },
      });
      expect((armorClass?.data as { rows: unknown[] })?.rows).toHaveLength(7);
      expect(armorClass?.provenance.locator).toBe('p. 203');

      const hitPoints = table('table:object-hit-points');
      expect(hitPoints?.data).toMatchObject({
        columns: ['Size', 'Fragile', 'Resilient'],
        rows: expect.arrayContaining([
          ['Large (cart, 10-ft.-by-10-ft. window)', '5 (1d10)', '27 (5d10)'],
        ]),
        // eshyra-o9bd.7.4: fragile/resilient average + dice per size.
        projection: {
          kind: 'objectHitPoints',
          rows: expect.arrayContaining([
            {
              size: 'Large (cart, 10-ft.-by-10-ft. window)',
              sizeCategory: 'Large',
              fragile: { average: 5, dice: '1d10' },
              resilient: { average: 27, dice: '5d10' },
            },
          ]),
        },
      });
      expect((hitPoints?.data as { rows: unknown[] })?.rows).toHaveLength(4);
      expect(hitPoints?.provenance.locator).toBe('p. 203');
    });

    it('pins Beyond-1st-Level table data and source pages (eshyra-0m9.23)', () => {
      const advancement = table('table:character-advancement');
      expect(advancement?.data).toMatchObject({
        columns: ['Experience Points', 'Level', 'Proficiency Bonus'],
        rows: expect.arrayContaining([
          [0, 1, '+2'],
          [2700, 4, '+2'],
          [355000, 20, '+6'],
        ]),
      });
      expect((advancement?.data as { rows: unknown[] })?.rows).toHaveLength(20);
      expect(advancement?.provenance.locator).toBe('p. 56');

      const prerequisites = table('table:multiclassing-prerequisites');
      expect(prerequisites?.data).toMatchObject({
        columns: ['Class', 'Ability Score Minimum'],
        rows: expect.arrayContaining([
          ['Fighter', 'Strength 13 or Dexterity 13'],
          ['Monk', 'Dexterity 13 and Wisdom 13'],
        ]),
      });
      expect((prerequisites?.data as { rows: unknown[] })?.rows).toHaveLength(
        12,
      );
      expect(prerequisites?.provenance.locator).toBe('p. 56');

      const proficiencies = table('table:multiclassing-proficiencies');
      expect(proficiencies?.data).toMatchObject({
        columns: ['Class', 'Proficiencies Gained'],
        // The Bard cell wraps across two extracted lines and must rejoin; the
        // Sorcerer cell is the verbatim "—" (no proficiencies).
        rows: expect.arrayContaining([
          [
            'Bard',
            'Light armor, one skill of your choice, one musical instrument of your choice',
          ],
          ['Sorcerer', '—'],
        ]),
      });
      expect((proficiencies?.data as { rows: unknown[] })?.rows).toHaveLength(
        12,
      );
      expect(proficiencies?.provenance.locator).toBe('p. 57');

      const standard = table('table:standard-languages');
      expect(standard?.data).toMatchObject({
        columns: ['Language', 'Typical Speakers', 'Script'],
        rows: expect.arrayContaining([['Giant', 'Ogres, giants', 'Dwarvish']]),
        // eshyra-o9bd.7.2: selectable language pool, tagged by category.
        projection: {
          kind: 'languageOptions',
          rows: expect.arrayContaining([
            {
              language: 'Giant',
              typicalSpeakers: 'Ogres, giants',
              script: 'Dwarvish',
              category: 'standard',
            },
          ]),
        },
      });
      expect((standard?.data as { rows: unknown[] })?.rows).toHaveLength(8);
      expect(standard?.provenance.locator).toBe('p. 59');

      const exotic = table('table:exotic-languages');
      expect(exotic?.data).toMatchObject({
        columns: ['Language', 'Typical Speakers', 'Script'],
        // "Deep Speech" is a two-word language name and its script cell is "—".
        rows: expect.arrayContaining([
          ['Deep Speech', 'Aboleths, cloakers', '—'],
        ]),
        // eshyra-o9bd.7.2: the "—" script cell becomes a null script.
        projection: {
          kind: 'languageOptions',
          rows: expect.arrayContaining([
            {
              language: 'Deep Speech',
              typicalSpeakers: 'Aboleths, cloakers',
              script: null,
              category: 'exotic',
            },
          ]),
        },
      });
      expect((exotic?.data as { rows: unknown[] })?.rows).toHaveLength(8);
      expect(exotic?.provenance.locator).toBe('p. 59');
    });

    it('pins the Multiclass Spellcaster spell-slot progression (eshyra-0m9.18)', () => {
      const slots = table(
        'table:multiclass-spellcaster-spell-slots-per-spell-level',
      );
      expect(slots?.name).toBe(
        'Multiclass Spellcaster: Spell Slots per Spell Level',
      );
      expect(slots?.data).toMatchObject({
        columns: [
          'Lvl.',
          '1st',
          '2nd',
          '3rd',
          '4th',
          '5th',
          '6th',
          '7th',
          '8th',
          '9th',
        ],
        // Slot counts are integers; "no slots at this level" em-dash cells
        // are preserved verbatim.
        rows: expect.arrayContaining([
          ['1st', 2, '—', '—', '—', '—', '—', '—', '—', '—'],
          ['9th', 4, 3, 3, 3, 1, '—', '—', '—', '—'],
          ['20th', 4, 3, 3, 3, 3, 2, 2, 1, 1],
        ]),
      });
      expect((slots?.data as { rows: unknown[] })?.rows).toHaveLength(20);
      expect(slots?.provenance.locator).toBe('p. 58');
    });

    it('pins money/downtime table data and source pages (eshyra-0m9.19)', () => {
      const exchange = table('table:standard-exchange-rates');
      expect(exchange?.data).toMatchObject({
        columns: ['Coin', 'CP', 'SP', 'EP', 'GP', 'PP'],
        // Fractional cross-rate cells are preserved verbatim as strings.
        rows: expect.arrayContaining([
          ['Copper (cp)', '1', '1/10', '1/50', '1/100', '1/1,000'],
        ]),
      });
      expect((exchange?.data as { rows: unknown[] })?.rows).toHaveLength(5);
      expect(exchange?.provenance.locator).toBe('p. 62');

      const trade = table('table:trade-goods');
      expect(trade?.data).toMatchObject({
        columns: ['Cost', 'Goods'],
        rows: expect.arrayContaining([
          ['1 cp', '1 lb. of wheat'],
          ['500 gp', '1 lb. of platinum'],
        ]),
      });
      expect((trade?.data as { rows: unknown[] })?.rows).toHaveLength(13);
      expect(trade?.provenance.locator).toBe('p. 72');

      const lifestyle = table('table:lifestyle-expenses');
      expect(lifestyle?.data).toMatchObject({
        columns: ['Lifestyle', 'Price/Day'],
        // The "—" (Wretched) and "10 gp minimum" (Aristocratic) cells are
        // preserved verbatim.
        rows: expect.arrayContaining([
          ['Wretched', '—'],
          ['Aristocratic', '10 gp minimum'],
        ]),
      });
      expect((lifestyle?.data as { rows: unknown[] })?.rows).toHaveLength(7);
      expect(lifestyle?.provenance.locator).toBe('pp. 72, 73');

      const food = table('table:food-drink-and-lodging');
      expect(food?.data).toMatchObject({
        columns: ['Item', 'Cost'],
        // Grouped sub-items fold into qualified, query-friendly names; ungrouped
        // top-level items keep their bare name.
        rows: expect.arrayContaining([
          ['Ale, gallon', '2 sp'],
          ['Inn stay, squalid (per day)', '7 cp'],
          ['Meat, chunk', '3 sp'],
          ['Wine, fine (bottle)', '10 gp'],
        ]),
      });
      expect((food?.data as { rows: unknown[] })?.rows).toHaveLength(20);
      expect(food?.provenance.locator).toBe('pp. 73, 74');

      const services = table('table:services');
      expect(services?.data).toMatchObject({
        columns: ['Service', 'Pay'],
        rows: expect.arrayContaining([
          ['Coach cab, between towns', '3 cp per mile'],
          ['Hireling, skilled', '2 gp per day'],
          ['Messenger', '2 cp per mile'],
        ]),
      });
      expect((services?.data as { rows: unknown[] })?.rows).toHaveLength(7);
      expect(services?.provenance.locator).toBe('p. 74');
    });

    it('pins the four Monsters-chapter reference tables (eshyra-0m9.22)', () => {
      // The Monsters-chapter Size Categories table (p254) carries the
      // Examples column; the same-captioned core-rules Combat table (p92,
      // Size/Space only) is NOT emitted — the parser anchors on the
      // three-column header so the core occurrence cannot shadow it.
      const sizes = table('table:size-categories');
      expect(sizes?.data).toMatchObject({
        columns: ['Size', 'Space', 'Examples'],
        rows: expect.arrayContaining([
          ['Tiny', '2½ by 2½ ft.', 'Imp, sprite'],
          ['Gargantuan', '20 by 20 ft. or larger', 'Kraken, purple worm'],
        ]),
      });
      expect((sizes?.data as { rows: unknown[] })?.rows).toHaveLength(6);
      // The reviewed combat-chapter reprint is also cited by the same record.
      expect(sizes?.provenance.locator).toBe('pp. 92, 254');

      const hitDice = table('table:hit-dice-by-size');
      expect(hitDice?.data).toMatchObject({
        columns: ['Monster Size', 'Hit Die', 'Average HP per Die'],
        // Half-point averages are preserved verbatim.
        rows: expect.arrayContaining([
          ['Tiny', 'd4', '2½'],
          ['Gargantuan', 'd20', '10½'],
        ]),
      });
      expect((hitDice?.data as { rows: unknown[] })?.rows).toHaveLength(6);
      expect(hitDice?.provenance.locator).toBe('p. 256');

      // The two paired-column tables print two logical rows per physical
      // line; reconstruction must order them CR 0 → 30 top to bottom.
      const proficiency = table('table:proficiency-bonus-by-challenge-rating');
      expect(proficiency?.data).toMatchObject({
        columns: ['Challenge', 'Proficiency Bonus'],
        rows: expect.arrayContaining([
          ['0', '+2'],
          ['1/8', '+2'],
          ['13', '+5'],
          ['14', '+5'],
          ['30', '+9'],
        ]),
      });
      const proficiencyRows = (proficiency?.data as { rows: unknown[][] })
        ?.rows;
      expect(proficiencyRows).toHaveLength(34);
      // Left pair (CR 0-13) precedes right pair (CR 14-30) in order.
      expect(proficiencyRows[0]).toEqual(['0', '+2']);
      expect(proficiencyRows[17]).toEqual(['14', '+5']);
      expect(proficiencyRows[33]).toEqual(['30', '+9']);
      expect(proficiency?.provenance.locator).toBe('p. 256');

      const xp = table('table:experience-points-by-challenge-rating');
      expect(xp?.data).toMatchObject({
        columns: ['Challenge', 'XP'],
        rows: expect.arrayContaining([
          // The CR 0 special case is preserved verbatim.
          ['0', '0 or 10'],
          ['1/8', '25'],
          ['13', '10,000'],
          ['14', '11,500'],
          ['21', '33,000'],
          ['30', '155,000'],
        ]),
      });
      const xpRows = (xp?.data as { rows: unknown[][] })?.rows;
      expect(xpRows).toHaveLength(34);
      expect(xpRows[0]).toEqual(['0', '0 or 10']);
      expect(xpRows[17]).toEqual(['14', '11,500']);
      expect(xpRows[33]).toEqual(['30', '155,000']);
      expect(xp?.provenance.locator).toBe('p. 258');
    });

    it('pins the two core-rules tables behind excluded captions (eshyra-10t)', () => {
      // Both captions repeat in the core-rules slice ("Ability Scores and
      // Modifiers" is also the chapter's subsection title; "Travel Pace" is
      // also the Speed section's prose heading), so each table anchors on its
      // unique column-header row.
      const modifiers = table('table:ability-scores-and-modifiers');
      expect(modifiers?.data).toMatchObject({
        columns: ['Score', 'Modifier'],
        // Score ranges keep the SRD en-dash and modifiers the typographic
        // minus sign (U+2212) verbatim.
        rows: expect.arrayContaining([
          ['1', '−5'],
          ['10–11', '+0'],
          ['30', '+10'],
        ]),
      });
      expect((modifiers?.data as { rows: unknown[] })?.rows).toHaveLength(16);
      expect(modifiers?.provenance.locator).toBe('p. 76');

      // Travel Pace rows span three extracted lines each (numeric row, the
      // "feet miles miles" units row, effect wrap lines); the units fold into
      // standalone distance cells and the Normal "—" effect stays verbatim.
      const pace = table('table:travel-pace');
      expect(pace?.data).toMatchObject({
        columns: [
          'Pace',
          'Distance per Minute',
          'Distance per Hour',
          'Distance per Day',
          'Effect',
        ],
        rows: [
          [
            'Fast',
            '400 feet',
            '4 miles',
            '30 miles',
            '−5 penalty to passive Wisdom (Perception) scores',
          ],
          ['Normal', '300 feet', '3 miles', '24 miles', '—'],
          ['Slow', '200 feet', '2 miles', '18 miles', 'Able to use stealth'],
        ],
      });
      expect(pace?.provenance.locator).toBe('p. 84');
    });

    it('pins the Dragonborn Draconic Ancestry tables (eshyra-4a7.3)', () => {
      // The Races-chapter table (p5) carries the Breath Weapon column; the
      // Sorcerer-chapter Draconic Bloodline copy (p44) drops it and is a
      // distinct record under a synthesized qualified name.
      const ancestry = table('table:draconic-ancestry');
      expect(ancestry?.name).toBe('Draconic Ancestry');
      expect(ancestry?.data).toMatchObject({
        columns: ['Dragon', 'Damage Type', 'Breath Weapon'],
        rows: [
          ['Black', 'Acid', '5 by 30 ft. line (Dex. save)'],
          ['Blue', 'Lightning', '5 by 30 ft. line (Dex. save)'],
          ['Brass', 'Fire', '5 by 30 ft. line (Dex. save)'],
          ['Bronze', 'Lightning', '5 by 30 ft. line (Dex. save)'],
          ['Copper', 'Acid', '5 by 30 ft. line (Dex. save)'],
          ['Gold', 'Fire', '15 ft. cone (Dex. save)'],
          ['Green', 'Poison', '15 ft. cone (Con. save)'],
          ['Red', 'Fire', '15 ft. cone (Dex. save)'],
          ['Silver', 'Cold', '15 ft. cone (Con. save)'],
          ['White', 'Cold', '15 ft. cone (Con. save)'],
        ],
        projection: {
          kind: 'draconicAncestryOptions',
          rows: expect.arrayContaining([
            {
              dragon: 'Black',
              damageType: 'acid',
              breathWeapon: '5 by 30 ft. line (Dex. save)',
              breathWeaponShape: 'line',
              breathWeaponSaveAbility: 'dexterity',
            },
            {
              dragon: 'Green',
              damageType: 'poison',
              breathWeapon: '15 ft. cone (Con. save)',
              breathWeaponShape: 'cone',
              breathWeaponSaveAbility: 'constitution',
            },
          ]),
        },
      });
      expect(
        (ancestry?.data as { projection?: { rows?: unknown[] } })?.projection
          ?.rows,
      ).toHaveLength(10);
      // eshyra-lpk9: the table's page-5 caption is followed by Dragonborn
      // ancestry-trait prose that continues onto p6, so provenance now
      // reflects both pages instead of only the table's own starting page.
      expect(ancestry?.provenance.locator).toBe('pp. 5, 6');

      const bloodline = table('table:draconic-bloodline-draconic-ancestry');
      expect(bloodline?.data).toMatchObject({
        columns: ['Dragon', 'Damage Type'],
        rows: expect.arrayContaining([
          ['Black', 'Acid'],
          ['White', 'Cold'],
        ]),
      });
      expect((bloodline?.data as { projection?: unknown })?.projection).toBe(
        undefined,
      );
      expect((bloodline?.data as { rows: unknown[] })?.rows).toHaveLength(10);
      expect(bloodline?.provenance.locator).toBe('pp. 44, 45');
    });

    it('pins the Barbarian progression table (eshyra-4a7.3)', () => {
      // The one SRD class progression table whose columns all live on one
      // physical line per row; the Features cell wraps onto continuation
      // lines that must re-join ("Rage, / Unarmored / Defense").
      const barbarian = table('table:the-barbarian');
      expect(barbarian?.name).toBe('The Barbarian');
      expect(barbarian?.data).toMatchObject({
        columns: [
          'Level',
          'Proficiency Bonus',
          'Features',
          'Rages',
          'Rage Damage',
        ],
        rows: expect.arrayContaining([
          ['1st', '+2', 'Rage, Unarmored Defense', '2', '+2'],
          ['9th', '+4', 'Brutal Critical (1 die)', '4', '+3'],
          // The 20th-level Rages cell is the verbatim "Unlimited".
          ['20th', '+6', 'Primal Champion', 'Unlimited', '+4'],
        ]),
      });
      expect((barbarian?.data as { rows: unknown[] })?.rows).toHaveLength(20);
      expect(barbarian?.provenance.locator).toBe('p. 8');
    });

    it('pins a full spellcaster progression table — The Wizard (eshyra-4a7.6)', () => {
      // The Wizard table is sheared by the two-column layout into a
      // Level/Features run and a separate spell-slot run; reconstruction zips
      // them per level. Cantrips Known and the 1st–9th slot progression must
      // align to the correct levels.
      const wizard = table('table:the-wizard');
      expect(wizard?.name).toBe('The Wizard');
      const data = wizard?.data as {
        columns: string[];
        rows: string[][];
      };
      expect(data.columns).toEqual([
        'Level',
        'Proficiency Bonus',
        'Features',
        'Cantrips Known',
        '1st',
        '2nd',
        '3rd',
        '4th',
        '5th',
        '6th',
        '7th',
        '8th',
        '9th',
      ]);
      expect(data.rows).toHaveLength(20);
      // L1: 3 cantrips known, two 1st-level slots, nothing higher.
      expect(data.rows[0]).toEqual([
        '1st',
        '+2',
        'Spellcasting, Arcane Recovery',
        '3',
        '2',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
      ]);
      // L20: 5 cantrips known, the full 4/3/3/3/3/2/2/1/1 slot row.
      expect(data.rows[19]).toEqual([
        '20th',
        '+6',
        'Signature Spell',
        '5',
        '4',
        '3',
        '3',
        '3',
        '3',
        '2',
        '2',
        '1',
        '1',
      ]);
      expect(wizard?.provenance.locator).toBe('p. 52');
    });

    it('pins the Warlock Pact Magic progression (eshyra-4a7.6)', () => {
      const warlock = table('table:the-warlock');
      const data = warlock?.data as { columns: string[]; rows: string[][] };
      // The Pact Magic resource columns must all survive reconstruction.
      expect(data.columns).toEqual([
        'Level',
        'Proficiency Bonus',
        'Features',
        'Cantrips Known',
        'Spells Known',
        'Spell Slots',
        'Slot Level',
        'Invocations Known',
      ]);
      expect(data.rows).toHaveLength(20);
      // L1: Pact Magic feature, 2 cantrips/2 spells, 1 slot at slot level 1st,
      // no invocations yet (printed dash).
      expect(data.rows[0]).toEqual([
        '1st',
        '+2',
        'Otherworldly Patron, Pact Magic',
        '2',
        '2',
        '1',
        '1st',
        '—',
      ]);
      // L20: 4 slots at slot level 5th, 8 invocations known.
      expect(data.rows[19]).toEqual([
        '20th',
        '+6',
        'Eldritch Master',
        '4',
        '15',
        '4',
        '5th',
        '8',
      ]);
    });

    it('preserves Fighter repeated-use feature details (eshyra-4a7.6)', () => {
      // Fighter extracts one line per row (Features is the wrapping last
      // column). Repeated-use parentheticals are kept verbatim in the cell;
      // no second feature body is created.
      const fighter = table('table:the-fighter');
      const data = fighter?.data as { columns: string[]; rows: string[][] };
      expect(data.columns).toEqual(['Level', 'Proficiency Bonus', 'Features']);
      expect(data.rows).toHaveLength(20);
      expect(data.rows[1]).toEqual(['2nd', '+2', 'Action Surge (one use)']);
      // The 17th-level row's wrapped Features cell re-joins and keeps both
      // repeated-use updates verbatim.
      expect(data.rows[16]).toEqual([
        '17th',
        '+6',
        'Action Surge (two uses), Indomitable (three uses)',
      ]);
    });

    it('pins the Sorcerer Sorcery Points and Monk Ki resource columns (eshyra-4a7.6)', () => {
      const sorcerer = table('table:the-sorcerer');
      const sData = sorcerer?.data as { columns: string[]; rows: string[][] };
      expect(sData.columns).toEqual([
        'Level',
        'Proficiency Bonus',
        'Sorcery Points',
        'Features',
        'Cantrips Known',
        'Spells Known',
        '1st',
        '2nd',
        '3rd',
        '4th',
        '5th',
        '6th',
        '7th',
        '8th',
        '9th',
      ]);
      // L1 has no Sorcery Points (printed dash); L2 grants 2.
      expect(sData.rows[0][2]).toBe('—');
      expect(sData.rows[1][2]).toBe('2');
      expect(sData.rows[19][2]).toBe('20');

      const monk = table('table:the-monk');
      const mData = monk?.data as { columns: string[]; rows: string[][] };
      expect(mData.columns).toEqual([
        'Level',
        'Proficiency Bonus',
        'Martial Arts',
        'Ki Points',
        'Unarmored Movement',
        'Features',
      ]);
      // L1: 1d4 martial arts, no Ki/Unarmored Movement yet (verbatim "—").
      expect(mData.rows[0]).toEqual([
        '1st',
        '+2',
        '1d4',
        '—',
        '—',
        'Unarmored Defense, Martial Arts',
      ]);
      expect(mData.rows[19]).toEqual([
        '20th',
        '+6',
        '1d10',
        '20',
        '+30 ft.',
        'Perfect Self',
      ]);
    });

    it('pins the Beast Shapes and Destroy Undead feature tables (eshyra-4a7.6)', () => {
      const beast = table('table:beast-shapes');
      expect(beast?.data).toMatchObject({
        columns: ['Level', 'Max. CR', 'Limitations', 'Example'],
        rows: [
          ['2nd', '1/4', 'No flying or swimming speed', 'Wolf'],
          ['4th', '1/2', 'No flying speed', 'Crocodile'],
          ['8th', '1', '—', 'Giant eagle'],
        ],
        projection: {
          kind: 'beastShapeOptions',
          rows: [
            {
              druidLevel: 2,
              maxChallengeRating: '1/4',
              maxChallengeRatingValue: 0.25,
              limitations: 'No flying or swimming speed',
              example: 'Wolf',
            },
            {
              druidLevel: 4,
              maxChallengeRating: '1/2',
              maxChallengeRatingValue: 0.5,
              limitations: 'No flying speed',
              example: 'Crocodile',
            },
            {
              druidLevel: 8,
              maxChallengeRating: '1',
              maxChallengeRatingValue: 1,
              limitations: '—',
              example: 'Giant eagle',
            },
          ],
        },
      });
      expect(beast?.provenance.locator).toBe('p. 20');

      const destroy = table('table:destroy-undead');
      expect(destroy?.data).toMatchObject({
        columns: ['Cleric Level', 'Destroys Undead of CR . . .'],
        rows: [
          ['5th', '1/2 or lower'],
          ['8th', '1 or lower'],
          ['11th', '2 or lower'],
          ['14th', '3 or lower'],
          ['17th', '4 or lower'],
        ],
        projection: {
          kind: 'destroyUndeadThresholds',
          rows: [
            {
              clericLevel: 5,
              maxChallengeRating: '1/2 or lower',
              maxChallengeRatingValue: 0.5,
            },
            {
              clericLevel: 8,
              maxChallengeRating: '1 or lower',
              maxChallengeRatingValue: 1,
            },
            {
              clericLevel: 11,
              maxChallengeRating: '2 or lower',
              maxChallengeRatingValue: 2,
            },
            {
              clericLevel: 14,
              maxChallengeRating: '3 or lower',
              maxChallengeRatingValue: 3,
            },
            {
              clericLevel: 17,
              maxChallengeRating: '4 or lower',
              maxChallengeRatingValue: 4,
            },
          ],
        },
      });
      expect(destroy?.provenance.locator).toBe('p. 17');
    });

    it('projects price and service tables to copper-normalized rows (eshyra-o9bd.7.1)', () => {
      const exchange = table('table:standard-exchange-rates');
      expect((exchange?.data as { projection?: unknown })?.projection).toEqual({
        kind: 'coinExchangeRates',
        rows: [
          { coin: 'cp', valueInCopper: 1 },
          { coin: 'sp', valueInCopper: 10 },
          { coin: 'ep', valueInCopper: 50 },
          { coin: 'gp', valueInCopper: 100 },
          { coin: 'pp', valueInCopper: 1000 },
        ],
      });

      const trade = table('table:trade-goods');
      expect(
        (trade?.data as { projection: { rows: unknown[] } })?.projection.rows,
      ).toEqual(
        expect.arrayContaining([
          {
            cost: '5 gp',
            costCopper: 500,
            goods: '1 lb. of silver or 1 sq. yd. of linen',
          },
          { cost: '500 gp', costCopper: 50000, goods: '1 lb. of platinum' },
        ]),
      );

      const food = table('table:food-drink-and-lodging');
      expect(
        (food?.data as { projection: { rows: unknown[] } })?.projection.rows,
      ).toEqual(
        expect.arrayContaining([
          { item: 'Ale, mug', cost: '4 cp', costCopper: 4 },
          { item: 'Banquet (per person)', cost: '10 gp', costCopper: 1000 },
        ]),
      );

      // Services carry a parsed pay unit (flat / per mile / per day).
      const services = table('table:services');
      expect(
        (services?.data as { projection: { rows: unknown[] } })?.projection
          .rows,
      ).toEqual(
        expect.arrayContaining([
          {
            service: 'Coach cab, between towns',
            pay: '3 cp per mile',
            payCopper: 3,
            payUnit: 'per mile',
          },
          {
            service: 'Road or gate toll',
            pay: '1 cp',
            payCopper: 1,
            payUnit: 'flat',
          },
        ]),
      );

      // Lifestyle Wretched is free ("—"); Aristocratic is a minimum.
      const lifestyle = table('table:lifestyle-expenses');
      expect(
        (lifestyle?.data as { projection: { rows: unknown[] } })?.projection
          .rows,
      ).toEqual(
        expect.arrayContaining([
          {
            lifestyle: 'Wretched',
            pricePerDay: '—',
            pricePerDayCopper: null,
            isMinimum: false,
          },
          {
            lifestyle: 'Aristocratic',
            pricePerDay: '10 gp minimum',
            pricePerDayCopper: 1000,
            isMinimum: true,
          },
        ]),
      );
    });

    it('projects subclass spell tables to level/spell-list rows (eshyra-o9bd.7.3)', () => {
      const fiend = table('table:fiend-expanded-spells');
      expect((fiend?.data as { projection?: unknown })?.projection).toEqual({
        kind: 'subclassSpellGrants',
        rows: [
          { level: 1, spells: ['burning hands', 'command'] },
          { level: 2, spells: ['blindness/deafness', 'scorching ray'] },
          { level: 3, spells: ['fireball', 'stinking cloud'] },
          { level: 4, spells: ['fire shield', 'wall of fire'] },
          { level: 5, spells: ['flame strike', 'hallow'] },
        ],
      });

      // All seven Circle of the Land terrains and the three class spell tables
      // share the same projection kind.
      const swamp = table('table:circle-of-the-land-swamp');
      expect(
        (swamp?.data as { projection: { kind: string; rows: unknown[] } })
          ?.projection,
      ).toMatchObject({
        kind: 'subclassSpellGrants',
        rows: expect.arrayContaining([
          { level: 3, spells: ['acid arrow', 'darkness'] },
          { level: 9, spells: ['insect plague', 'scrying'] },
        ]),
      });

      const lifeDomain = table('table:life-domain-spells');
      expect(
        (lifeDomain?.data as { projection: { rows: { level: number }[] } })
          ?.projection.rows[0],
      ).toEqual({ level: 1, spells: ['bless', 'cure wounds'] });
    });

    it('emits every unavailable class-table cell as the printed dash (eshyra-4a7.6, eshyra-o9bd.19.2.3.1)', () => {
      // SRD 5.1 prints a dash in every unavailable class-table cell (spell
      // slots, empty Features rows, Warlock level-1 Invocations Known). The
      // PDF text layer encodes it as a lone U+0336 combining stroke that
      // extraction dropped, which earlier made these cells look blank and
      // emit "" (a wrong expectation pinned here by PR #205). Verified against
      // the vendored PDF: per-page U+0336 counts over the class-table rows
      // equal the formerly empty cells exactly (484), and the rendered Bard
      // page shows the dashes. Pinned so a dropped dash fails loudly.
      const rowsOf = (key: string) =>
        (table(key)?.data as { rows: string[][] })?.rows;

      // --- genuine source em dashes are preserved verbatim ---
      // Monk L1: no Ki Points, no Unarmored Movement bonus yet.
      expect(rowsOf('table:the-monk')[0]).toEqual([
        '1st',
        '+2',
        '1d4',
        '—',
        '—',
        'Unarmored Defense, Martial Arts',
      ]);
      // Beast Shapes L8: no movement limitation.
      expect(rowsOf('table:beast-shapes')[2]).toEqual([
        '8th',
        '1',
        '—',
        'Giant eagle',
      ]);

      // --- formerly blank cells are the printed dash ---
      // Bard empty Features rows (L7 index 6, L11 index 10) and the unavailable
      // high-level spell-slot columns at L1.
      const bard = rowsOf('table:the-bard');
      expect(bard[6][2]).toBe('—'); // L7 Features: printed dash
      expect(bard[10][2]).toBe('—'); // L11 Features: printed dash
      expect(bard[0].slice(6)).toEqual([
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
      ]); // L1 2nd–9th slots printed dashes
      // Cleric L3 (index 2) Features blank; trailing slot columns blank.
      const cleric = rowsOf('table:the-cleric');
      expect(cleric[2][2]).toBe('—');
      expect(cleric[0].slice(5)).toEqual([
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
      ]); // L1 2nd–9th slots printed dashes
      // Half-casters: Paladin L1 (no spells at all) and Ranger L1 (no Spells
      // Known and no slots) print dashes in those cells.
      const paladin = rowsOf('table:the-paladin');
      expect(paladin[0]).toEqual([
        '1st',
        '+2',
        'Divine Sense, Lay on Hands',
        '—',
        '—',
        '—',
        '—',
        '—',
      ]);
      const ranger = rowsOf('table:the-ranger');
      expect(ranger[0]).toEqual([
        '1st',
        '+2',
        'Favored Enemy, Natural Explorer',
        '—',
        '—',
        '—',
        '—',
        '—',
        '—',
      ]);
    });

    it('pins the subclass spell tables (eshyra-4a7.3)', () => {
      const oath = table('table:oath-of-devotion-spells');
      expect(oath?.data).toMatchObject({
        columns: ['Paladin Level', 'Spells'],
        rows: [
          ['3rd', 'protection from evil and good, sanctuary'],
          ['5th', 'lesser restoration, zone of truth'],
          ['9th', 'beacon of hope, dispel magic'],
          ['13th', 'freedom of movement, guardian of faith'],
          ['17th', 'commune, flame strike'],
        ],
      });
      expect(oath?.provenance.locator).toBe('p. 33');

      const life = table('table:life-domain-spells');
      expect(life?.data).toMatchObject({
        columns: ['Cleric Level', 'Spells'],
        rows: expect.arrayContaining([
          ['1st', 'bless, cure wounds'],
          ['9th', 'mass cure wounds, raise dead'],
        ]),
      });
      expect((life?.data as { rows: unknown[] })?.rows).toHaveLength(5);

      // The Desert circle's 5th-level spells cell wraps across two extracted
      // lines ("protection from / energy") and must re-join.
      const desert = table('table:circle-of-the-land-desert');
      expect(desert?.name).toBe('Circle of the Land (Desert)');
      expect(desert?.data).toMatchObject({
        columns: ['Druid Level', 'Circle Spells'],
        rows: expect.arrayContaining([
          ['5th', 'create food and water, protection from energy'],
        ]),
      });
      expect((desert?.data as { rows: unknown[] })?.rows).toHaveLength(4);

      const fiend = table('table:fiend-expanded-spells');
      expect(fiend?.data).toMatchObject({
        columns: ['Spell Level', 'Spells'],
        rows: expect.arrayContaining([['1st', 'burning hands, command']]),
      });
      expect((fiend?.data as { rows: unknown[] })?.rows).toHaveLength(5);
    });

    it('pins the Sorcerer Creating Spell Slots table (eshyra-4a7.3)', () => {
      const slots = table('table:creating-spell-slots');
      expect(slots?.data).toMatchObject({
        columns: ['Spell Slot Level', 'Sorcery Point Cost'],
        rows: [
          ['1st', 2],
          ['2nd', 3],
          ['3rd', 5],
          ['4th', 6],
          ['5th', 7],
        ],
      });
      expect(slots?.provenance.locator).toBe('p. 43');
    });

    it('pins the magic-item option/property tables (eshyra-4a7.3)', () => {
      const gray = table('table:gray-bag-of-tricks');
      expect(gray?.data).toMatchObject({
        columns: ['d8', 'Creature'],
        rows: [
          [1, 'Weasel'],
          [2, 'Giant rat'],
          [3, 'Badger'],
          [4, 'Boar'],
          [5, 'Panther'],
          [6, 'Giant badger'],
          // The d8 7-8 rows cross the p210/p211 page break.
          [7, 'Dire wolf'],
          [8, 'Giant elk'],
        ],
      });
      expect(gray?.provenance.locator).toBe('pp. 210, 211');
      expect(
        (table('table:rust-bag-of-tricks')?.data as { rows: unknown[] })?.rows,
      ).toHaveLength(8);
      expect(
        (table('table:tan-bag-of-tricks')?.data as { rows: unknown[] })?.rows,
      ).toHaveLength(8);

      // Caption-less variety tables named after their owning items; the two
      // near-identical tables differ by header and rarity column values.
      const belt = table('table:belt-of-giant-strength');
      expect(belt?.data).toMatchObject({
        columns: ['Type', 'Strength', 'Rarity'],
        rows: expect.arrayContaining([
          ['Hill giant', 21, 'Rare'],
          ['Storm giant', 29, 'Legendary'],
        ]),
      });
      expect((belt?.data as { rows: unknown[] })?.rows).toHaveLength(5);

      const potion = table('table:potion-of-giant-strength');
      expect(potion?.data).toMatchObject({
        columns: ['Type of Giant', 'Strength', 'Rarity'],
        rows: expect.arrayContaining([
          ['Hill giant', 21, 'Uncommon'],
          ['Storm giant', 29, 'Legendary'],
        ]),
      });
      expect((potion?.data as { rows: unknown[] })?.rows).toHaveLength(5);

      const healing = table('table:potions-of-healing');
      expect(healing?.data).toMatchObject({
        columns: ['Potion of …', 'Rarity', 'HP Regained'],
        rows: [
          ['Healing', 'Common', '2d4 + 2'],
          ['Greater healing', 'Uncommon', '4d4 + 4'],
          ['Superior healing', 'Rare', '8d4 + 8'],
          ['Supreme healing', 'Very rare', '10d4 + 20'],
        ],
      });
      expect(healing?.provenance.locator).toBe('p. 234');
    });

    it('pins the magic-item dice-result tables (eshyra-4a7.3)', () => {
      // Wrapped-d100 rows: a range or zero-padded single value opens a row
      // and following cell lines re-join into the effect cell.
      const beans = table('table:bag-of-beans');
      expect(beans?.data).toMatchObject({ columns: ['d100', 'Effect'] });
      const beanRows = (beans?.data as { rows: [string, string][] })?.rows;
      expect(beanRows).toHaveLength(12);
      expect(beanRows.map((row) => row[0])).toEqual([
        '01',
        '02–10',
        '11–20',
        '21–30',
        '31–40',
        '41–50',
        '51–60',
        '61–70',
        '71–80',
        '81–90',
        '91–99',
        '00',
      ]);
      // The 81-90 effect cell crosses the p209/p210 page break intact.
      expect(beanRows[9][1]).toBe(
        'A nest of 1d4 + 3 eggs springs up. Any creature that eats an egg must make a DC 20 Constitution saving throw. On a successful save, a creature permanently increases its lowest ability score by 1, randomly choosing among equally low scores. On a failed save, the creature takes 10d6 force damage from an internal magical explosion.',
      );
      expect(beans?.provenance.locator).toBe('pp. 209, 210');

      const robe = table('table:robe-of-useful-items');
      expect(robe?.data).toMatchObject({ columns: ['d100', 'Patch'] });
      const robeRows = (robe?.data as { rows: [string, string][] })?.rows;
      expect(robeRows).toHaveLength(13);
      expect(robeRows[0]).toEqual(['01–08', 'Bag of 100 gp']);
      expect(robeRows[12]).toEqual(['97–00', 'Portable ram']);

      const wand = table('table:wand-of-wonder');
      expect(wand?.data).toMatchObject({ columns: ['d100', 'Effect'] });
      const wandRows = (wand?.data as { rows: [string, string][] })?.rows;
      expect(wandRows).toHaveLength(22);
      expect(wandRows[0]).toEqual(['01–05', 'You cast slow.']);
      expect(wandRows[21][0]).toBe('98–00');
      expect(wand?.provenance.locator).toBe('p. 250');
    });

    it('pins the Donning and Doffing Armor table (eshyra-4a7.3)', () => {
      const donning = table('table:donning-and-doffing-armor');
      expect(donning?.data).toMatchObject({
        columns: ['Category', 'Don', 'Doff'],
        rows: [
          ['Light Armor', '1 minute', '1 minute'],
          ['Medium Armor', '5 minutes', '1 minute'],
          ['Heavy Armor', '10 minutes', '5 minutes'],
          ['Shield', '1 action', '1 action'],
        ],
      });
      expect(donning?.provenance.locator).toBe('p. 64');
    });

    it('emits Spellcasting Services as a rule rather than lost prose (eshyra-0m9.19)', () => {
      const rule = pack.records.find(
        (record) => record.key === 'rule:spellcasting-services',
      );
      expect(
        rule,
        'expected rule:spellcasting-services in the pack',
      ).toBeDefined();
      expect(rule?.kind).toBe('rule');
      expect(rule?.name).toBe('Spellcasting Services');
      const text = (rule?.data as { text: string })?.text;
      expect(text).toContain('no established pay rates exist');
      expect(text).toContain('10 to 50 gold pieces');
      // The body is one reflowed block bounded by the Feats chapter — no
      // "Feats" heading should bleed in.
      expect(text).not.toContain('Feats');
      expect(rule?.provenance.locator).toBe('p. 74');
    });
  });

  describe('Races and Equipment guidance (eshyra-4a7.10.1)', () => {
    function rule(key: string): (typeof pack.records)[number] {
      const record = pack.records.find((candidate) => candidate.key === key);
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return record as (typeof pack.records)[number];
    }

    function ruleText(key: string): string {
      return (rule(key).data as { text: string }).text;
    }

    it('emits the complete racial-trait category hierarchy from p3', () => {
      const expectedKeys = [
        'rule:racial-traits',
        'rule:ability-score-increase',
        'rule:age',
        'rule:racial-traits-alignment',
        'rule:racial-traits-size',
        'rule:racial-traits-speed',
        'rule:racial-traits-languages',
        'rule:subraces',
      ];
      for (const key of expectedKeys) {
        expect(rule(key).provenance.locator).toBe('p. 3');
      }
      expect(ruleText('rule:racial-traits')).toContain(
        'following entries appear among the traits of most races',
      );
      expect(ruleText('rule:age')).toContain('expected lifespan');
      expect(ruleText('rule:racial-traits-size')).toContain(
        'Small characters have trouble wielding heavy weapons',
      );
      expect(ruleText('rule:subraces')).toContain('traits of the parent race');
    });

    it('emits armor and weapon guidance without table-cell leakage', () => {
      expect(
        rule('rule:getting-into-and-out-of-armor').provenance.locator,
      ).toBe('p. 64');
      expect(ruleText('rule:getting-into-and-out-of-armor')).toContain(
        'reduce this time by half',
      );
      expect(ruleText('rule:weapons')).toContain(
        'classified as either melee or ranged',
      );
      expect(rule('rule:weapons').name).toBe('Weapons Guidance');
      expect(ruleText('rule:weapon-proficiency')).toContain(
        'you do not add your proficiency bonus',
      );
      expect(ruleText('rule:weapon-properties')).toContain(
        'Ammunition. You can use a weapon',
      );
      expect(ruleText('rule:improvised-weapons')).toContain(
        'any object you can wield in one or two hands',
      );
      expect(ruleText('rule:silvered-weapons')).toContain(
        'ten pieces of ammunition for 100 gp',
      );
      expect(ruleText('rule:special-weapons')).toContain(
        'a net is restrained until it is freed',
      );
      for (const key of [
        'rule:weapon-proficiency',
        'rule:improvised-weapons',
        'rule:special-weapons',
      ]) {
        const text = ruleText(key);
        expect(text).not.toContain('Name Cost Damage Weight Properties');
        expect(text).not.toContain('Disadvantage 45 lb.');
        expect(text).not.toContain('Club 1 sp 1d4');
      }
    });

    it('emits the bounded Self-Sufficiency sidebar from p73', () => {
      const selfSufficiency = rule('rule:self-sufficiency');
      expect(selfSufficiency.provenance.locator).toBe('p. 73');
      const text = (selfSufficiency.data as { text: string }).text;
      expect(text).toContain('doesn’t require you to spend any coin');
      expect(text).toContain('equivalent of a comfortable lifestyle');
      expect(text).not.toContain('Food, Drink, and Lodging');
    });

    it('emits the remaining Equipment and Expenses chapter guidance', () => {
      expect(ruleText('rule:coinage')).toContain('fifty coins weigh a pound');
      expect(ruleText('rule:selling-treasure')).toContain('half their cost');
      expect(ruleText('rule:armor-guidance')).toContain('Armor Proficiency.');
      expect(ruleText('rule:armor-guidance')).toContain('Shields.');
      expect(ruleText('rule:light-armor')).toContain(
        'If you wear light armor, you add your Dexterity modifier',
      );
      expect(ruleText('rule:medium-armor')).toContain('to a maximum of +2');
      expect(ruleText('rule:heavy-armor-category')).toContain(
        'Heavy armor doesn’t let you add your Dexterity modifier',
      );
      expect(ruleText('rule:adventuring-gear')).toContain(
        'This section describes items that have special rules or require further explanation',
      );
      expect(ruleText('rule:equipment-packs')).toContain('starting equipment');
      expect(ruleText('rule:tools')).toContain('Proficiency with a tool');
      expect(ruleText('rule:mounts-and-vehicles')).toContain('Barding.');
      expect(ruleText('rule:mounts-and-vehicles')).toContain(
        'Vehicle Proficiency.',
      );
      expect(ruleText('rule:trade-goods')).toContain('Most wealth is not in');
      expect(ruleText('rule:expenses-lifestyle-expenses')).toContain(
        'Wretched.',
      );
      expect(ruleText('rule:food-drink-and-lodging')).toContain(
        'total lifestyle expenses',
      );
      expect(ruleText('rule:services')).toContain('Skilled hirelings');
    });

    it('emits disease and poison guidance including all delivery types', () => {
      expect(ruleText('rule:diseases')).toContain('primarily a plot device');
      expect(ruleText('rule:sample-diseases')).toContain(
        'alter the saving throw DCs',
      );
      const poisons = ruleText('rule:poisons');
      expect(poisons).toContain('Poisons come in the following four types');
      for (const phrase of [
        'Contact. Contact poison',
        'Ingested.',
        'Inhaled.',
        'Holding one’s breath is ineffective',
        'Injury.',
      ]) {
        expect(poisons).toContain(phrase);
      }
      expect(ruleText('rule:sample-poisons')).toContain('debilitating effects');
    });
  });

  describe('Beyond 1st Level character rules (eshyra-0m9.18)', () => {
    function ruleText(key: string): string {
      const record = pack.records.find(
        (candidate) => candidate.kind === 'rule' && candidate.key === key,
      );
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return (record?.data as { text: string })?.text;
    }

    it('emits the chapter intro as the character-advancement rule', () => {
      // The "Beyond 1st Level" chapter intro precedes any heading in the
      // slice, so it is emitted via parseRules's chapterIntro option. It IS
      // the SRD's advancement prose: gaining levels, the ability-score cap,
      // and per-level hit-point increases.
      const text = ruleText('rule:beyond-1st-level');
      expect(text).toContain('This advancement is called gaining a level.');
      expect(text).toContain('can’t increase an ability score above 20');
      expect(text).toContain('you gain 1 additional Hit Die');
      // The Character Advancement table that follows the intro is its own
      // `table` record; its rows must not bleed into the intro body.
      expect(text).not.toContain('305,000');
      const record = pack.records.find(
        (candidate) => candidate.key === 'rule:beyond-1st-level',
      );
      expect(record?.name).toBe('Beyond 1st Level');
      expect(record?.provenance.locator).toBe('p. 56');
    });

    it('emits the multiclassing rule tree with parent-qualified collisions', () => {
      expect(ruleText('rule:multiclassing')).toContain(
        'gain levels in multiple classes',
      );
      expect(ruleText('rule:prerequisites')).toContain(
        'ability score prerequisites for both your current class',
      );
      expect(ruleText('rule:experience-points')).toContain(
        'cleric 6/fighter 1',
      );
      expect(ruleText('rule:hit-points-and-hit-dice')).toContain(
        'pool of Hit Dice',
      );
      expect(ruleText('rule:proficiencies')).toContain(
        'only some of new class’s starting proficiencies',
      );
      expect(ruleText('rule:class-features')).toContain(
        'Channel Divinity, Extra Attack, Unarmored Defense, and Spellcasting',
      );
      // The chapter's "Proficiency Bonus" title collides with the core-rules
      // rule:proficiency-bonus, so it parent-qualifies; both records coexist
      // with distinct bodies.
      const multiclassPb = ruleText('rule:multiclassing-proficiency-bonus');
      expect(multiclassPb).toContain('fighter 3/rogue 2');
      const corePb = ruleText('rule:proficiency-bonus');
      expect(corePb).not.toContain('fighter 3/rogue 2');
    });

    it('keeps the multiclass Spellcasting rule complete and free of the slot table', () => {
      const text = ruleText('rule:spellcasting');
      // The run-in bold leads ("Spells Known and Prepared.", "Spell Slots.",
      // "Pact Magic.") are body paragraphs, not headings — they stay in this
      // record.
      expect(text).toContain('Spells Known and Prepared.');
      expect(text).toContain('Spell Slots.');
      expect(text).toContain('Pact Magic.');
      // The Multiclass Spellcaster table that follows is its own `table`
      // record; neither its caption nor its rows bleed in.
      expect(text).not.toContain('Lvl.');
      expect(text).not.toContain('Spell Slots per Spell Level');
    });

    it('emits the Alignment, Languages, and Inspiration sections', () => {
      const alignment = ruleText('rule:alignment');
      expect(alignment).toContain('nine distinct alignments');
      expect(alignment).toContain('Chaotic evil (CE)');
      // The "Alignment in the Multiverse" leaf is its own record, not part of
      // the parent body.
      expect(alignment).not.toContain('unaligned');
      expect(ruleText('rule:alignment-in-the-multiverse')).toContain(
        'unaligned',
      );

      const languages = ruleText('rule:languages');
      expect(languages).toContain('thieves’ cant');
      // The Standard/Exotic Languages tables are table records; no row text.
      expect(languages).not.toContain('Dwarvish Dwarves');

      expect(ruleText('rule:inspiration')).toContain(
        'reward you for playing your character',
      );
      expect(ruleText('rule:gaining-inspiration')).toContain(
        'can’t stockpile multiple “inspirations”',
      );
      expect(ruleText('rule:using-inspiration')).toContain(
        'gives you advantage on that roll',
      );
    });

    it('keeps the chapter table captions out of the rule kind', () => {
      const ruleNames = new Set(
        pack.records
          .filter((record) => record.kind === 'rule')
          .map((record) => record.name),
      );
      for (const caption of [
        'Character Advancement',
        'Multiclassing Prerequisites',
        'Multiclassing Proficiencies',
        'Multiclass Spellcaster:',
        'Spell Slots per Spell Level',
        'Standard Languages',
        'Exotic Languages',
      ]) {
        expect(ruleNames.has(caption), `no rule named "${caption}"`).toBe(
          false,
        );
      }
    });
  });

  describe('Magic Items usage rules (eshyra-0m9.21)', () => {
    function ruleRecord(key: string) {
      const record = pack.records.find(
        (candidate) => candidate.kind === 'rule' && candidate.key === key,
      );
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return record;
    }

    function ruleText(key: string): string {
      return (ruleRecord(key)?.data as { text: string })?.text;
    }

    it('emits the chapter intro as rule:magic-items with p206 provenance', () => {
      const record = ruleRecord('rule:magic-items');
      expect(record?.name).toBe('Magic Items');
      expect(record?.provenance.locator).toBe('p. 206');
      const text = ruleText('rule:magic-items');
      expect(text).toContain('gleaned from the hoards of conquered monsters');
      // The intro is bounded at the first heading; the Attunement body must
      // not bleed in.
      expect(text).not.toContain('attunement');
    });

    it('keeps the complete Attunement rule as one record', () => {
      const text = ruleText('rule:attunement');
      // The four pillars of the SRD attunement rules, in one body: the bond
      // and its prerequisites, the short-rest procedure, the three-item
      // limit, and how attunement ends.
      expect(text).toContain('This bond is called attunement');
      expect(text).toContain(
        'requires a creature to spend a short rest focused on only that item',
      );
      expect(text).toContain('no more than three magic items at a time');
      expect(text).toContain('more than 100 feet away for at least 24 hours');
      // Bounded at the next section heading.
      expect(text).not.toContain('Wearing and Wielding');
      expect(ruleRecord('rule:attunement')?.provenance.locator).toBe('p. 206');
    });

    it('emits the wearing/wielding tree with its leaves as separate records', () => {
      const wearing = ruleText('rule:wearing-and-wielding-items');
      expect(wearing).toContain('must be donned in the intended fashion');
      // The two h≈13.9 leaves are their own records, not part of the parent.
      expect(wearing).not.toContain('more than one pair of footwear');
      expect(ruleText('rule:multiple-items-of-the-same-kind')).toContain(
        'more than one pair of footwear',
      );
      expect(ruleText('rule:paired-items')).toContain(
        'impart their benefits only if both items of the pair are worn',
      );
    });

    it('emits the activation tree with its four leaves as separate records', () => {
      const activating = ruleText('rule:activating-an-item');
      expect(activating).toContain(
        'rogue’s Fast Hands can’t be used to activate the item',
      );
      expect(ruleText('rule:command-word')).toContain(
        'can’t be activated in an area where sound is prevented',
      );
      expect(ruleText('rule:consumables')).toContain(
        'Once used, a consumable item loses its magic',
      );
      // rule:spells is the "Activating an Item > Spells" leaf: casting a
      // spell FROM an item.
      const spells = ruleText('rule:spells');
      expect(spells).toContain('cast at the lowest possible spell level');
      expect(spells).toContain(
        'your spellcasting ability modifier is +0 for the item',
      );
      const charges = ruleText('rule:charges');
      expect(charges).toContain('revealed when an identify spell is cast');
      // Charges is the chapter's last rule; the A-Z slice owns everything
      // after the "Magic Items A-Z" boundary, so no item entry bleeds in.
      expect(charges).not.toContain('Adamantine');
      expect(ruleRecord('rule:charges')?.provenance.locator).toBe('p. 207');
    });
  });

  describe('Traps general rules (eshyra-0m9.20)', () => {
    function ruleRecord(key: string) {
      const record = pack.records.find(
        (candidate) => candidate.kind === 'rule' && candidate.key === key,
      );
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return record;
    }

    function ruleText(key: string): string {
      return (ruleRecord(key)?.data as { text: string })?.text;
    }

    it('emits the chapter intro as rule:traps with p195 provenance', () => {
      const record = ruleRecord('rule:traps');
      expect(record?.name).toBe('Traps');
      expect(record?.provenance.locator).toBe('p. 195');
      const text = ruleText('rule:traps');
      // The intro describes what traps are; bounded at the first heading.
      expect(text).toContain('trap');
      expect(text).not.toContain('Traps in Play');
    });

    it('emits rule:traps-in-play with body bounded at next heading', () => {
      const text = ruleText('rule:traps-in-play');
      expect(text.length).toBeGreaterThan(0);
      // Must not bleed into Triggering a Trap.
      expect(text).not.toContain('Triggering a Trap');
    });

    it('emits rule:triggering-a-trap and rule:detecting-and-disabling-a-trap', () => {
      expect(ruleText('rule:triggering-a-trap').length).toBeGreaterThan(0);
      expect(
        ruleText('rule:detecting-and-disabling-a-trap').length,
      ).toBeGreaterThan(0);
    });

    it('emits rule:trap-effects without emitting the two table captions as rules', () => {
      const text = ruleText('rule:trap-effects');
      expect(text.length).toBeGreaterThan(0);
      // TABLE_CAPTION_LEAF_TITLES prevents the two h≈12 table caption headings
      // from being emitted as standalone rule records — the `table` kind owns
      // those. The caption names DO appear in the "Trap Effects" body prose as
      // SRD cross-references; checking keys rather than body text is correct.
      const ruleKeys = pack.records
        .filter((r) => r.kind === 'rule')
        .map((r) => r.key);
      expect(ruleKeys).not.toContain('rule:trap-save-dcs-and-attack-bonuses');
      expect(ruleKeys).not.toContain('rule:damage-severity-by-level');
    });

    it('emits rule:complex-traps without leaking sample-trap entries', () => {
      const text = ruleText('rule:complex-traps');
      expect(text.length).toBeGreaterThan(0);
      // The slice is truncated before "Sample Traps"; no sample trap name
      // should appear in the complex-traps rule body.
      expect(text).not.toContain('Collapsing Roof');
    });

    it('keeps sample trap entries as hazard records only', () => {
      // The group intro has its own rule, but no individual sample trap name
      // appears as a rule key.
      const ruleKeys = pack.records
        .filter((r) => r.kind === 'rule')
        .map((r) => r.key);
      expect(ruleKeys).not.toContain('rule:collapsing-roof');
      expect(ruleKeys).not.toContain('rule:sphere-of-annihilation');
      expect(ruleKeys).toContain('rule:sample-traps');
      // All 8 sample traps remain as hazard records.
      expect(
        pack.records.find((r) => r.key === 'hazard:collapsing-roof'),
      ).toBeDefined();
      expect(
        pack.records.find((r) => r.key === 'hazard:sphere-of-annihilation'),
      ).toBeDefined();
    });
  });

  describe('Monster stat-block interpretation rules (eshyra-0m9.22)', () => {
    function ruleRecord(key: string) {
      const record = pack.records.find(
        (candidate) => candidate.kind === 'rule' && candidate.key === key,
      );
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return record;
    }

    function ruleText(key: string): string {
      return (ruleRecord(key)?.data as { text: string })?.text;
    }

    it('emits the chapter intro as rule:monsters with p254 provenance', () => {
      const record = ruleRecord('rule:monsters');
      expect(record?.name).toBe('Monsters');
      expect(record?.provenance.locator).toBe('p. 254');
      const text = ruleText('rule:monsters');
      expect(text).toContain(
        'statistics, sometimes referred to as its stat block',
      );
      // Bounded at the first heading ("Size").
      expect(text).not.toContain('Tiny, Small, Medium');
    });

    it('parent-qualifies the seven section titles other slices already own', () => {
      // The chapterIntro option seeds "Monsters" as the tier-0 ancestor, so
      // these qualify against the existing core / Beyond-1st-Level keys
      // instead of degrading to numeric suffixes. The record NAME stays the
      // bare SRD title.
      const qualified: readonly (readonly [string, string, string])[] = [
        ['rule:monsters-alignment', 'Alignment', 'alignment specified in'],
        ['rule:monsters-armor-class', 'Armor Class', 'natural armor'],
        ['rule:monsters-speed', 'Speed', 'how far it can move on its turn'],
        [
          'rule:monsters-saving-throws',
          'Saving Throws',
          'adept at resisting certain kinds of effects',
        ],
        ['rule:monsters-skills', 'Skills', 'proficient in one or more skills'],
        [
          'rule:monsters-languages',
          'Languages',
          'can speak are listed in alphabetical order',
        ],
        [
          'rule:monsters-reactions',
          'Reactions',
          'something special with its reaction',
        ],
      ];
      const ruleKeys = new Set(
        pack.records.filter((r) => r.kind === 'rule').map((r) => r.key),
      );
      for (const [key, name, snippet] of qualified) {
        expect(ruleRecord(key)?.name).toBe(name);
        expect(ruleText(key)).toContain(snippet);
        // No degenerate numeric-suffix fallback for any of them.
        const bare = key.replace('rule:monsters-', 'rule:');
        expect(ruleKeys.has(`${bare}-2`), `no ${bare}-2`).toBe(false);
      }
    });

    it('qualifies colliding leaves with their section parent', () => {
      // Blindsight / Darkvision / Truesight collide with the core Vision and
      // Light leaves; Experience Points and Spellcasting collide with
      // Beyond-1st-Level keys. Each qualifies with its nearest parent.
      expect(ruleText('rule:senses-blindsight')).toContain(
        'perceive its surroundings without relying on sight',
      );
      expect(ruleText('rule:senses-darkvision')).toContain(
        'see in the dark within a specific radius',
      );
      expect(ruleText('rule:senses-truesight')).toContain(
        'see in normal and magical darkness',
      );
      // Tremorsense has no core counterpart and keeps its bare slug.
      expect(ruleText('rule:tremorsense')).toContain(
        'detect and pinpoint the origin of vibrations',
      );
      expect(ruleRecord('rule:challenge-experience-points')?.name).toBe(
        'Experience Points',
      );
      expect(ruleText('rule:special-traits-spellcasting')).toContain(
        'spellcaster level and spell slots',
      );
    });

    it('emits each movement mode as its own bounded record', () => {
      expect(ruleText('rule:burrow')).toContain(
        'move through sand, earth, mud, or ice',
      );
      expect(ruleText('rule:climb')).toContain('vertical surfaces');
      expect(ruleText('rule:fly')).toContain('ability to hover');
      expect(ruleText('rule:swim')).toContain(
        'doesn’t need to spend extra movement to swim',
      );
      // The parent Speed section keeps only its intro prose.
      expect(ruleText('rule:monsters-speed')).not.toContain(
        'vertical surfaces',
      );
    });

    it('merges the wrapped Vulnerabilities heading into one record', () => {
      const record = ruleRecord(
        'rule:vulnerabilities-resistances-and-immunities',
      );
      expect(record?.name).toBe('Vulnerabilities, Resistances, and Immunities');
      expect(
        ruleText('rule:vulnerabilities-resistances-and-immunities'),
      ).toContain('vulnerability, resistance, or immunity');
    });

    it('emits the three gray callout boxes as standalone rules', () => {
      expect(ruleText('rule:modifying-creatures')).toContain(
        'might change its challenge rating',
      );
      expect(ruleText('rule:armor-weapon-and-tool-proficiencies')).toContain(
        'proficient with its armor, weapons, and tools',
      );
      expect(ruleText('rule:grapple-rules-for-monsters')).toContain(
        'DC is 10 + the monster’s Strength (Athletics)',
      );
    });

    it('keeps the section prose that resumes below a printed table', () => {
      // The Hit Points section continues after the Hit Dice by Size table
      // with the Constitution-modifier paragraph; excluding the caption must
      // drop only the table rows, not that resuming prose.
      const text = ruleText('rule:hit-points');
      expect(text).toContain('as shown in the Hit Dice by Size table');
      expect(text).toContain(
        'Constitution modifier also affects the number of hit points',
      );
      // The table rows themselves stay out of the rule body.
      expect(text).not.toContain('Gargantuan d20');
    });

    it('recovers the same resuming prose in the pre-existing core captions', () => {
      // Incidental, source-confirmed recoveries produced by the same fix
      // (eshyra-0m9.22): prose that resumes below the Ability Scores and
      // Modifiers, Typical Difficulty Classes, and Travel Pace tables was
      // previously swallowed with the excluded captions.
      expect(ruleText('rule:ability-scores-and-modifiers')).toContain(
        'subtract 10 from the ability score and then divide the total by 2',
      );
      expect(ruleText('rule:ability-checks')).toContain(
        'To make an ability check, roll a d20 and add the relevant ability',
      );
      const speed = ruleText('rule:speed');
      expect(speed).toContain('move at a normal, fast, or slow pace');
      expect(speed).toContain('Forced March.');
      // Table rows stay out: the Travel Pace table's distance cells do not
      // leak into the rule body.
      expect(speed).not.toContain('Fast 400 feet');
    });

    it('keeps the chapter table captions out of the rule kind', () => {
      const ruleNames = new Set(
        pack.records
          .filter((record) => record.kind === 'rule')
          .map((record) => record.name),
      );
      for (const caption of [
        'Size Categories',
        'Hit Dice by Size',
        'Proficiency Bonus by Challenge Rating',
        'Experience Points by Challenge Rating',
      ]) {
        expect(ruleNames.has(caption), `no rule named "${caption}"`).toBe(
          false,
        );
      }
    });

    it('does not leak stat-block entries into the rule kind', () => {
      // The rules sub-slice is truncated before "Monsters (A)", so no
      // alphabetic stat-block content can emit as a rule.
      const ruleKeys = pack.records
        .filter((r) => r.kind === 'rule')
        .map((r) => r.key);
      expect(ruleKeys).not.toContain('rule:aboleth');
      expect(ruleKeys).not.toContain('rule:monsters-a');
      // Regional Effects is the chapter's last rules section; the Aboleth
      // stat block that follows the boundary must not bleed into it.
      expect(ruleText('rule:regional-effects')).not.toContain('Aboleth');
      // Creature records are unaffected.
      expect(
        pack.records.find((r) => r.key === 'creature:aboleth'),
      ).toBeDefined();
    });
  });

  // eshyra-0m9.17: the SRD 5.1 Backgrounds chapter. The lone Acolyte entry is
  // a `background` record with structured grant fields and a NESTED feature
  // (`data.feature`, not a top-level `feature` record — the dnd5e feature
  // schema requires a class/subclass grantor and grant level a background
  // feature does not have). The chapter-intro sections emit as `rule` records
  // (cross-slice title repeats parent-qualified to `rule:backgrounds-*`), and
  // the entry's four caption-less roll tables emit as `table` records with
  // synthesized "<Background> <Label>s" names.
  describe('Backgrounds chapter (eshyra-0m9.17)', () => {
    const acolyte = pack.records.find(
      (record) => record.key === 'background:acolyte',
    );
    const acolyteData = acolyte?.data as Record<string, unknown>;

    function ruleText(key: string): string {
      const record = pack.records.find(
        (candidate) => candidate.kind === 'rule' && candidate.key === key,
      );
      expect(record, `expected ${key} in the committed pack`).toBeDefined();
      return (record?.data as { text: string })?.text;
    }

    it('emits Acolyte as the only background record with p60-61 provenance', () => {
      expect(acolyte?.kind).toBe('background');
      expect(acolyte?.name).toBe('Acolyte');
      // eshyra-lpk9: the Acolyte entry's suggested-characteristics tables
      // continue onto p61, so provenance now covers both pages.
      expect(acolyte?.provenance.locator).toBe('pp. 60, 61');
      expect(
        pack.records.filter((record) => record.kind === 'background'),
      ).toHaveLength(1);
    });

    it('carries the structured grant fields verbatim from the source', () => {
      expect(acolyteData.skillProficiencies).toEqual(['Insight', 'Religion']);
      expect(acolyteData.languages).toEqual([
        {
          fixed: [],
          choose: 2,
          from: [
            'Common',
            'Dwarvish',
            'Elvish',
            'Giant',
            'Gnomish',
            'Goblin',
            'Halfling',
            'Orc',
          ],
          sourceText: 'Two of your choice',
          // rule:languages GM-permission extension (eshyra-o9bd.19.3.3.1).
          extension: {
            ruleRef: 'rule:languages',
            exoticTableRef: 'table:exotic-languages',
            requiresGmApproval: true,
          },
        },
      ]);
      expect(acolyteData.equipment).toBe(
        'A holy symbol (a gift to you when you entered the priesthood), a prayer book or prayer wheel, 5 sticks of incense, vestments, a set of common clothes, and a pouch containing 15 gp',
      );
      // Acolyte grants no tool proficiencies; the field must be absent.
      expect(acolyteData.toolProficiencies).toBeUndefined();
      expect(acolyteData.description).toMatch(
        /^You have spent your life in the service of a temple/,
      );
      // The description is the entry's own prose: neither the chapter intro
      // before the entry nor the grant block after it may bleed in.
      expect(acolyteData.description).not.toContain('Every story has a');
      expect(acolyteData.description).not.toContain('Skill Proficiencies');
    });

    it('nests Shelter of the Faithful and emits no top-level feature record for it', () => {
      const feature = acolyteData.feature as { name: string; text: string };
      expect(feature.name).toBe('Shelter of the Faithful');
      expect(feature.text).toMatch(
        /^As an acolyte, you command the respect of those who share your faith/,
      );
      expect(feature.text).toContain('call upon the priests for assistance');
      // The Suggested Characteristics section must not bleed into the feature.
      expect(feature.text).not.toContain('shaped by their experience');
      expect(
        pack.records.filter(
          (record) =>
            record.kind === 'feature' &&
            record.name === 'Shelter of the Faithful',
        ),
      ).toEqual([]);
    });

    it('keeps the Suggested Characteristics prose without roll-table rows', () => {
      expect(acolyteData.suggestedCharacteristics).toMatch(
        /^Acolytes are shaped by their experience in temples/,
      );
      expect(acolyteData.suggestedCharacteristics).not.toContain('I idolize');
    });

    it('emits the four roll tables with source columns and full row sets', () => {
      const expected: ReadonlyArray<
        readonly [key: string, columns: readonly string[], rowCount: number]
      > = [
        ['table:acolyte-personality-traits', ['d8', 'Personality Trait'], 8],
        ['table:acolyte-ideals', ['d6', 'Ideal'], 6],
        ['table:acolyte-bonds', ['d6', 'Bond'], 6],
        ['table:acolyte-flaws', ['d6', 'Flaw'], 6],
      ];
      for (const [key, columns, rowCount] of expected) {
        const record = pack.records.find((candidate) => candidate.key === key);
        expect(record, `expected ${key} in the committed pack`).toBeDefined();
        expect(record?.provenance.locator).toBe('p. 61');
        const data = record?.data as {
          columns: readonly string[];
          rows: readonly (readonly unknown[])[];
        };
        expect(data.columns).toEqual(columns);
        expect(data.rows).toHaveLength(rowCount);
        // Rows are the die faces in order, with wrapped text re-joined.
        data.rows.forEach((row, index) => {
          expect(row[0]).toBe(index + 1);
          expect(typeof row[1]).toBe('string');
        });
      }
    });

    it('re-joins wrapped roll-table rows onto their numbered row', () => {
      const personality = pack.records.find(
        (record) => record.key === 'table:acolyte-personality-traits',
      );
      const rows = (personality?.data as { rows: readonly unknown[][] })?.rows;
      expect(rows[0][1]).toBe(
        'I idolize a particular hero of my faith, and constantly refer to that person’s deeds and example.',
      );
      expect(rows[7][1]).toBe(
        'I’ve spent so long in the temple that I have little practical experience dealing with people in the outside world.',
      );
    });

    it('emits the chapter intro as rule:backgrounds with p60 provenance', () => {
      const text = ruleText('rule:backgrounds');
      expect(text).toMatch(/^Every story has a beginning/);
      expect(text).toContain('what changed?');
      // Bounded at the first intro heading ("Proficiencies").
      expect(text).not.toContain('Each background gives a character');
    });

    it('parent-qualifies the three intro leaves other slices already own', () => {
      expect(ruleText('rule:backgrounds-proficiencies')).toContain(
        'proficiency in two skills',
      );
      expect(ruleText('rule:backgrounds-languages')).toContain(
        'additional languages beyond those given by race',
      );
      expect(ruleText('rule:backgrounds-equipment')).toContain(
        'package of starting equipment',
      );
    });

    it('emits the unique-titled intro leaves on bare slugs', () => {
      expect(ruleText('rule:suggested-characteristics')).toContain(
        'suggested personal characteristics',
      );
      expect(ruleText('rule:customizing-a-background')).toContain(
        'replace one feature with any other one',
      );
      // The intro rules region is truncated before the Acolyte entry, so no
      // entry content can emit as a rule.
      const ruleKeys = pack.records
        .filter((record) => record.kind === 'rule')
        .map((record) => record.key);
      expect(ruleKeys).not.toContain('rule:acolyte');
      expect(ruleText('rule:customizing-a-background')).not.toContain(
        'You have spent your life',
      );
    });
  });

  describe('audit findings', () => {
    it('reports no suspicious records', () => {
      const audit = auditPack(pack);
      expect(audit.suspiciousRecords).toEqual([]);
    });

    it('partially-populated optional fields match the reviewed baseline', () => {
      const audit = auditPack(pack);
      const compact = audit.missingFieldSummary.map((group) => ({
        kind: group.kind,
        field: group.field,
        missingCount: group.missingCount,
        totalInKind: group.totalInKind,
      }));
      expect(compact).toEqual(EXPECTED_PARTIAL_FIELDS);
    });
  });

  // eshyra-vk23.1: mechanics-looking fields must be validated structure, not
  // plausible-looking prose. The `spellGrants` projection previously captured
  // raw regex residue (e.g. "two cantrips of your choice from the bard"); it is
  // now a fail-closed list of `{ spell: 'spell:<slug>' }` refs that must each
  // resolve to a real spell record. This invariant guards the whole pack so the
  // corruption cannot return through any mechanics-bearing record kind.
  describe('spellGrants are validated spell refs (eshyra-vk23.1)', () => {
    const spellKeys = new Set(
      pack.records.filter((r) => r.kind === 'spell').map((r) => r.key),
    );

    // Every place a feature/trait `mechanics` object can hang in the pack.
    const mechanicsBlocks: { recordKey: string; mechanics: unknown }[] = [];
    for (const record of pack.records) {
      const data = record.data as {
        mechanics?: unknown;
        traits?: { mechanics?: unknown }[];
        feature?: { mechanics?: unknown };
      };
      if (data.mechanics !== undefined) {
        mechanicsBlocks.push({
          recordKey: record.key,
          mechanics: data.mechanics,
        });
      }
      for (const trait of data.traits ?? []) {
        if (trait.mechanics !== undefined) {
          mechanicsBlocks.push({
            recordKey: record.key,
            mechanics: trait.mechanics,
          });
        }
      }
      if (data.feature?.mechanics !== undefined) {
        mechanicsBlocks.push({
          recordKey: record.key,
          mechanics: data.feature.mechanics,
        });
      }
    }

    const grants = mechanicsBlocks.flatMap(({ recordKey, mechanics }) => {
      const value = (mechanics as { spellGrants?: unknown }).spellGrants;
      if (value === undefined) return [];
      return [{ recordKey, value }];
    });

    it('every spellGrants value is a non-empty array of objects', () => {
      for (const { recordKey, value } of grants) {
        expect(Array.isArray(value), `${recordKey} spellGrants`).toBe(true);
        const arr = value as unknown[];
        expect(arr.length, `${recordKey} spellGrants`).toBeGreaterThan(0);
        for (const entry of arr) {
          expect(typeof entry, `${recordKey} spellGrants entry`).toBe('object');
        }
      }
    });

    it('every granted spell ref resolves to a real spell record', () => {
      for (const { recordKey, value } of grants) {
        for (const entry of value as { spell?: unknown }[]) {
          const ref = entry.spell;
          expect(typeof ref, `${recordKey} spellGrants[].spell`).toBe('string');
          expect(
            spellKeys.has(ref as string),
            `${recordKey} grants unknown spell ${JSON.stringify(ref)}`,
          ).toBe(true);
        }
      }
    });

    it('no granted spell ref carries clipped natural-language prose', () => {
      // A real ref is `spell:<slug>` with no spaces; prose residue would.
      for (const { recordKey, value } of grants) {
        for (const entry of value as { spell?: unknown }[]) {
          const ref = entry.spell as string;
          expect(ref.startsWith('spell:'), `${recordKey} ref ${ref}`).toBe(
            true,
          );
          expect(/\s/.test(ref), `${recordKey} ref ${ref} has whitespace`).toBe(
            false,
          );
        }
      }
    });

    // eshyra-o9bd.19.3.1.1 (O5): the grant is printed only by the Pact of the
    // Chain option, so it moved from the parent feature to that option. This
    // replaces the former parent-level expectation (the parent carried it for
    // every option); the option-level assertion keeps the same known grant.
    it('grants find familiar only through the Pact of the Chain option', () => {
      const pactBoon = grants.find(
        (g) => g.recordKey === 'feature:warlock:pact-boon',
      );
      expect(pactBoon).toBeUndefined();
      const pactRecord = pack.records.find(
        (r) => r.key === 'feature:warlock:pact-boon',
      );
      const choices = (
        pactRecord?.data as
          | {
              choices?: { options?: { id: string; mechanics?: unknown }[] }[];
            }
          | undefined
      )?.choices;
      const chain = (choices ?? [])
        .flatMap((choice) => choice.options ?? [])
        .find((option) => option.id === 'pact-boon:pact-of-the-chain');
      expect(chain?.mechanics).toEqual({
        spellGrants: [{ spell: 'spell:find-familiar' }],
      });
    });
  });

  // eshyra-o9bd.19.2.1.3.1: the Eldritch Invocations option list is printed
  // ~3,000 characters after the feature's level-2 body, at the end of the
  // Warlock chapter, under a second "Eldritch Invocations" heading — a
  // separately printed source span, not a continuation of the body. The
  // description and the option-list body must therefore never be joined into
  // one field.
  // Registry row rock-gnome-boundary (indep:010, sol:CAP-012): the printed
  // "Artificer’s Lore." label bounds its own trait, so neither its text nor its
  // expertise projection is attributed to the Ability Score Increase trait.
  it('assigns Rock Gnome Artificer’s Lore to its own trait (rock-gnome-boundary)', () => {
    const rockGnome = pack.records.find((r) => r.key === 'ancestry:rock-gnome');
    if (rockGnome === undefined) throw new Error('ancestry:rock-gnome missing');
    const traits = (
      rockGnome.data as {
        traits?: readonly {
          name: string;
          text: string;
          mechanics?: { effects?: readonly { kind: string }[] };
        }[];
      }
    ).traits;
    const lore = traits?.find((t) => t.name === 'Artificer’s Lore');
    expect(lore?.text).toMatch(
      /^Whenever you make an Intelligence \(History\)/,
    );
    expect(lore?.mechanics?.effects?.map((e) => e.kind)).toEqual(['expertise']);
    for (const asi of traits?.filter(
      (t) => t.name === 'Ability Score Increase',
    ) ?? []) {
      expect(asi.text).not.toContain('Artificer');
      expect(asi.mechanics).toBeUndefined();
    }
  });

  // Registry row wererat-crossbow (opus:F-30), eshyra-o9bd.19.2.2.1. The
  // corpus-wide, source-derived proof is the importer's creature attack
  // lead-in gate (creatureAttackLeadIns.ts); this pins the two committed
  // records the label-only lead-in fix split — the Chain Devil member is not
  // an attack, so the attack gate cannot see it.
  it('keeps label-only lead-ins as their own committed entries (wererat-crossbow)', () => {
    const actionsOf = (key: string) => {
      const record = pack.records.find((r) => r.key === key);
      if (record === undefined) throw new Error(`${key} missing`);
      return (
        record.data as { actions?: readonly { name: string }[] }
      ).actions?.map((a) => a.name);
    };
    expect(actionsOf('creature:wererat')).toEqual([
      'Multiattack (Humanoid or Hybrid Form Only)',
      'Bite (Rat or Hybrid Form Only)',
      'Shortsword (Humanoid or Hybrid Form Only)',
      'Hand Crossbow (Humanoid or Hybrid Form Only)',
    ]);
    expect(actionsOf('creature:chain-devil')).toEqual([
      'Multiattack',
      'Chain',
      'Animate Chains (Recharges after a Short or Long Rest)',
    ]);
  });

  describe('eldritch invocations option list stays a separate optionCatalog (eshyra-o9bd.19.2.1.3.1)', () => {
    const eldritchInvocations = pack.records.find(
      (r) => r.key === 'feature:warlock:eldritch-invocations',
    );
    const data = eldritchInvocations?.data as {
      description?: string;
      optionCatalog?: string;
    };

    it('excludes the option-list body from description', () => {
      expect(data.description).toBeDefined();
      expect(data.description).not.toContain(
        'If an eldritch invocation has prerequisites',
      );
    });

    it('carries the option-list body verbatim in optionCatalog', () => {
      expect(data.optionCatalog).toBeDefined();
      expect(
        data.optionCatalog?.startsWith(
          'If an eldritch invocation has prerequisites',
        ),
      ).toBe(true);
    });
  });

  // eshyra-vk23.3: option prerequisites that wrap "Pact of the <X> feature"
  // across SRD lines must parse intact. The old lookahead truncated them to
  // "Pact of" and leaked "the <X> feature ..." into the option body. Guard the
  // whole pack so no choice option can carry a dangling prerequisite or a body
  // that begins with a leaked prerequisite continuation.
  describe('choice option prerequisites are intact (eshyra-vk23.3)', () => {
    const options = pack.records.flatMap((record) => {
      const choices =
        (record.data as { choices?: { options?: unknown[] }[] }).choices ?? [];
      return choices.flatMap((choice) =>
        (choice.options ?? []).map((option) => ({
          recordKey: record.key,
          option: option as {
            id?: string;
            prerequisite?: string;
            text?: string;
          },
        })),
      );
    });

    it('exposes the warlock invocation catalog under test', () => {
      const invocations = options.filter((o) =>
        o.option.id?.startsWith('eldritch-invocation:'),
      );
      expect(invocations.length).toBe(32);
    });

    it('has no dangling "Pact of" prerequisite fragment', () => {
      for (const { recordKey, option } of options) {
        const pre = option.prerequisite;
        if (pre === undefined) continue;
        expect(
          /\bPact of$/.test(pre.trim()),
          `${recordKey} option ${option.id} prerequisite: ${pre}`,
        ).toBe(false);
      }
    });

    it('has no body that begins with a leaked "the <Pact> feature" clause', () => {
      for (const { recordKey, option } of options) {
        const text = option.text ?? '';
        expect(
          /^the (?:Tome|Blade|Chain) feature\b/.test(text),
          `${recordKey} option ${option.id} body: ${text.slice(0, 40)}`,
        ).toBe(false);
      }
    });

    it('keeps the five wrapped pact-feature prerequisites complete', () => {
      const byId = new Map(
        options.map(({ option }) => [option.id, option.prerequisite]),
      );
      expect(byId.get('eldritch-invocation:book-of-ancient-secrets')).toBe(
        'Pact of the Tome feature',
      );
      expect(byId.get('eldritch-invocation:chains-of-carceri')).toBe(
        '15th level, Pact of the Chain feature',
      );
      expect(byId.get('eldritch-invocation:lifedrinker')).toBe(
        '12th level, Pact of the Blade feature',
      );
      expect(byId.get('eldritch-invocation:thirsting-blade')).toBe(
        '5th level, Pact of the Blade feature',
      );
      expect(byId.get('eldritch-invocation:voice-of-the-chain-master')).toBe(
        'Pact of the Chain feature',
      );
    });

    it('attributes invocation option sources to their own pages', () => {
      const byId = new Map(
        options.map(({ option }) => [
          option.id,
          (option as { source?: string }).source,
        ]),
      );
      expect(byId.get('eldritch-invocation:agonizing-blast')).toBe(
        'SRD 5.1 p. 48',
      );
      expect(byId.get('eldritch-invocation:lifedrinker')).toBe('SRD 5.1 p. 49');
      expect(byId.get('eldritch-invocation:thirsting-blade')).toBe(
        'SRD 5.1 p. 50',
      );
    });
  });

  // eshyra-vk23.9: invocation prerequisites are also parsed into structured
  // clauses (level / pactBoon / cantrip) so tools gate options from data, with
  // the prose preserved. Every clause ref must resolve to a real record.
  describe('structured invocation prerequisites (eshyra-vk23.9)', () => {
    type Clause = { kind: string; classRef?: string; ref?: string };
    const invocationOptions = (
      (
        pack.records.find(
          (r) => r.key === 'feature:warlock:eldritch-invocations',
        )?.data as {
          choices?: {
            options?: { id?: string; prerequisites?: Clause[] }[];
          }[];
        }
      )?.choices ?? []
    ).flatMap((c) => c.options ?? []);
    const byId = new Map(invocationOptions.map((o) => [o.id, o]));

    const spellKeys = new Set(
      pack.records.filter((r) => r.kind === 'spell').map((r) => r.key),
    );
    const classKeys = new Set(
      pack.records.filter((r) => r.kind === 'class').map((r) => r.key),
    );
    const pactBoonRefs = new Set(
      (
        (
          pack.records.find((r) => r.key === 'feature:warlock:pact-boon')
            ?.data as { choices?: { options?: { id?: string }[] }[] }
        )?.choices ?? []
      ).flatMap((c) => (c.options ?? []).map((o) => o.id)),
    );

    it('parses the five wrapped pact-feature prerequisites into clauses', () => {
      expect(
        byId.get('eldritch-invocation:book-of-ancient-secrets')?.prerequisites,
      ).toEqual([
        {
          kind: 'pactBoon',
          featureRef: 'feature:warlock:pact-boon',
          ref: 'pact-boon:pact-of-the-tome',
        },
      ]);
      expect(
        byId.get('eldritch-invocation:chains-of-carceri')?.prerequisites,
      ).toEqual([
        { kind: 'level', classRef: 'class:warlock', level: 15 },
        {
          kind: 'pactBoon',
          featureRef: 'feature:warlock:pact-boon',
          ref: 'pact-boon:pact-of-the-chain',
        },
      ]);
      expect(
        byId.get('eldritch-invocation:lifedrinker')?.prerequisites,
      ).toEqual([
        { kind: 'level', classRef: 'class:warlock', level: 12 },
        {
          kind: 'pactBoon',
          featureRef: 'feature:warlock:pact-boon',
          ref: 'pact-boon:pact-of-the-blade',
        },
      ]);
      expect(
        byId.get('eldritch-invocation:thirsting-blade')?.prerequisites,
      ).toEqual([
        { kind: 'level', classRef: 'class:warlock', level: 5 },
        {
          kind: 'pactBoon',
          featureRef: 'feature:warlock:pact-boon',
          ref: 'pact-boon:pact-of-the-blade',
        },
      ]);
      expect(
        byId.get('eldritch-invocation:voice-of-the-chain-master')
          ?.prerequisites,
      ).toEqual([
        {
          kind: 'pactBoon',
          featureRef: 'feature:warlock:pact-boon',
          ref: 'pact-boon:pact-of-the-chain',
        },
      ]);
    });

    it('parses a cantrip prerequisite into a resolvable spell ref', () => {
      expect(
        byId.get('eldritch-invocation:agonizing-blast')?.prerequisites,
      ).toEqual([{ kind: 'cantrip', ref: 'spell:eldritch-blast' }]);
    });

    it('every structured prerequisite ref resolves to a real record', () => {
      let clauseCount = 0;
      for (const option of invocationOptions) {
        for (const clause of option.prerequisites ?? []) {
          clauseCount++;
          if (clause.kind === 'level') {
            expect(
              classKeys.has(clause.classRef ?? ''),
              `${option.id} level classRef`,
            ).toBe(true);
          } else if (clause.kind === 'pactBoon') {
            expect(
              pactBoonRefs.has(clause.ref),
              `${option.id} pactBoon ref ${clause.ref}`,
            ).toBe(true);
          } else if (clause.kind === 'cantrip') {
            expect(
              spellKeys.has(clause.ref ?? ''),
              `${option.id} cantrip ref ${clause.ref}`,
            ).toBe(true);
          } else {
            throw new Error(`unknown clause kind ${clause.kind}`);
          }
        }
      }
      expect(clauseCount).toBeGreaterThan(0);
    });

    it('keeps the verbatim prerequisite prose alongside the structured clauses', () => {
      const carceri = byId.get('eldritch-invocation:chains-of-carceri') as {
        prerequisite?: string;
        prerequisites?: unknown;
      };
      expect(carceri.prerequisite).toBe(
        '15th level, Pact of the Chain feature',
      );
      expect(carceri.prerequisites).toBeDefined();
    });
  });

  // eshyra-vk23.2: deterministic class spell workflows. Spell-selection choices
  // must be structured filters (never prose strings); prepared casters carry a
  // machine-readable preparation formula; the Wizard spellbook and Mystic
  // Arcanum are fully modeled.
  describe('deterministic class spell workflows (eshyra-vk23.2)', () => {
    const featureByKey = new Map(
      pack.records
        .filter((r) => r.kind === 'feature')
        .map((r) => [r.key, r] as const),
    );
    const classByKey = new Map(
      pack.records
        .filter((r) => r.kind === 'class')
        .map((r) => [r.key, r] as const),
    );
    const choicesOf = (key: string) =>
      ((featureByKey.get(key)?.data as { choices?: Record<string, unknown>[] })
        ?.choices ?? []) as Record<string, unknown>[];

    it('every spell/cantrip choice uses structured selection, not a prose string', () => {
      // Structured = a discrete option-key array OR a spellFilter object; a bare
      // prose `from` string is exactly the pre-vk23.2 state this guards against.
      for (const record of pack.records) {
        const choices = (record.data as { choices?: Record<string, unknown>[] })
          .choices;
        if (choices === undefined) continue;
        for (const choice of choices) {
          if (choice.category !== 'spell' && choice.category !== 'cantrip') {
            continue;
          }
          const from = choice.from;
          if (from === undefined) continue;
          const label = `${record.key} choice ${String(choice.id)}`;
          if (Array.isArray(from)) {
            expect(from.length, `${label} option list`).toBeGreaterThan(0);
          } else {
            expect(
              typeof from === 'object' && from !== null,
              `${label} from must be a structured filter or option list`,
            ).toBe(true);
            expect((from as { kind?: unknown }).kind).toBe('spellFilter');
          }
        }
      }
    });

    it('known casters get a fixed spells-known pick plus a level-up replacement', () => {
      for (const key of [
        'feature:bard:spellcasting',
        'feature:sorcerer:spellcasting',
        'feature:ranger:spellcasting',
        'feature:warlock:pact-magic',
      ]) {
        const ids = choicesOf(key).map((c) => c.id);
        expect(ids, key).toContain('spells');
        expect(ids, key).toContain('spell-replacement');
        const replacement = choicesOf(key).find(
          (c) => c.id === 'spell-replacement',
        );
        expect(replacement?.replaces, key).toBe(true);
        expect(replacement?.trigger, key).toBe('level-up');
      }
    });

    it('prepared casters expose a formula-driven daily preparation choice', () => {
      const expected: Record<string, { ability: string; divisor: number }> = {
        'feature:cleric:spellcasting': { ability: 'wisdom', divisor: 1 },
        'feature:druid:spellcasting': { ability: 'wisdom', divisor: 1 },
        'feature:paladin:spellcasting': { ability: 'charisma', divisor: 2 },
        'feature:wizard:spellcasting': { ability: 'intelligence', divisor: 1 },
      };
      for (const [key, { ability, divisor }] of Object.entries(expected)) {
        const prepared = choicesOf(key).find((c) => c.id === 'prepared-spells');
        expect(prepared, key).toBeDefined();
        expect(prepared?.choose, key).toBeUndefined();
        expect(prepared?.chooseFormula, key).toMatchObject({
          ability,
          classLevelDivisor: divisor,
          minimum: 1,
        });
        expect(prepared?.trigger, key).toBe('daily-preparation');
      }
    });

    it('prepared caster classes carry a structured preparationFormula', () => {
      for (const key of [
        'class:cleric',
        'class:druid',
        'class:paladin',
        'class:wizard',
      ]) {
        const prep = (
          classByKey.get(key)?.data as {
            spellPreparation?: { preparationFormula?: Record<string, unknown> };
          }
        )?.spellPreparation;
        expect(prep?.preparationFormula, key).toBeDefined();
        expect(typeof prep?.preparationFormula?.classLevelDivisor, key).toBe(
          'number',
        );
      }
    });

    it('models the Wizard spellbook as starting contents plus per-level growth', () => {
      // eshyra-o9bd.19.2.2.4 D6: the retired feature:wizard:spellbook
      // parser-artifact record's choices move onto feature:wizard:
      // spellcasting, appended after its own cantrips/prepared-spells
      // choices (ids/content unchanged).
      const ids = choicesOf('feature:wizard:spellcasting').map((c) => c.id);
      expect(ids).toEqual([
        'cantrips',
        'prepared-spells',
        'spellbook-initial',
        'spellbook-growth',
      ]);
      const initial = choicesOf('feature:wizard:spellcasting').find(
        (c) => c.id === 'spellbook-initial',
      );
      expect(initial?.choose).toBe(6);
    });

    it('models Mystic Arcanum at the 11th/13th/15th/17th tiers', () => {
      const arcana = choicesOf('feature:warlock:mystic-arcanum');
      expect(arcana.map((c) => [c.id, c.level])).toEqual([
        ['arcanum-6', 11],
        ['arcanum-7', 13],
        ['arcanum-8', 15],
        ['arcanum-9', 17],
      ]);
    });
  });

  // eshyra-vk23.4: deterministic choice domains must not fall back to free-text
  // `from` strings. After vk23.2 (spell/cantrip filters) and vk23.4 (Expertise
  // character-state filters), NO choice in the pack carries a prose `from`
  // string — every `from` is a discrete option-key array or a structured filter
  // object. This guards the whole pack so a future importer change cannot
  // reintroduce a prose filter for a deterministic choice; if a genuinely
  // DM-only/unresolved prose choice is ever added, narrow this guard and justify
  // it rather than weakening it wholesale.
  describe('choice filters are structured, never prose strings (eshyra-vk23.4)', () => {
    const allChoices = pack.records.flatMap((record) =>
      (
        (record.data as { choices?: Record<string, unknown>[] }).choices ?? []
      ).map((choice) => ({ recordKey: record.key, choice })),
    );

    it('no choice uses a bare string `from`', () => {
      for (const { recordKey, choice } of allChoices) {
        const from = choice.from;
        if (from === undefined) continue;
        expect(
          typeof from === 'string',
          `${recordKey} choice ${String(choice.id)} has prose from: ${JSON.stringify(from)}`,
        ).toBe(false);
      }
    });

    it('models Expertise as a character-state filter (Rogue adds thieves’ tools)', () => {
      const expertiseFrom = (key: string) =>
        (
          (
            pack.records.find((r) => r.key === key)?.data as {
              choices?: Record<string, unknown>[];
            }
          )?.choices ?? []
        ).find((c) => c.id === 'expertise')?.from;
      expect(expertiseFrom('feature:bard:expertise')).toEqual({
        kind: 'characterStateFilter',
        proficiencyTypes: ['skill'],
      });
      expect(expertiseFrom('feature:rogue:expertise')).toEqual({
        kind: 'characterStateFilter',
        proficiencyTypes: ['skill'],
        tools: ['thieves-tools'],
      });
    });
  });

  describe('record and field locators (eshyra-o9bd.19.2.2.3)', () => {
    // Source-verified examples (pdftotext -layout on the vendored PDF). The
    // corpus-wide invariant is the importer's recordLocatorCompleteness gate,
    // run by verify:dnd5e-srd-pack; these pin what the committed pack ships.
    const byKey = new Map(pack.records.map((r) => [r.key, r] as const));
    const provenanceOf = (key: string) => {
      const record = byKey.get(key);
      expect(record, key).toBeDefined();
      return record?.provenance;
    };

    it('cites the page a record body continues onto', () => {
      expect(provenanceOf('feature:druid:wild-shape')?.locator).toBe(
        'pp. 20, 21',
      );
      expect(provenanceOf('spell:scrying')?.locator).toBe('pp. 176, 177');
      expect(provenanceOf('magic-item:deck-of-many-things')?.locator).toBe(
        'pp. 216, 217, 218',
      );
    });

    it('cites both pages of the shared Arcane Focus description on every member', () => {
      for (const key of [
        'equipment:crystal',
        'equipment:orb',
        'equipment:rod',
        'equipment:staff',
        'equipment:wand',
      ]) {
        expect(provenanceOf(key)?.locator, key).toBe('pp. 66, 67, 69');
      }
    });

    it('keeps rule:class-features on its own p57 heading', () => {
      expect(provenanceOf('rule:class-features')?.locator).toBe('p. 57');
    });

    it('cites the Container Capacity row page for capacity', () => {
      expect(provenanceOf('equipment:chest')?.fieldLocators).toEqual({
        '/capacity': 'p. 69',
      });
      expect(provenanceOf('equipment:vial')?.fieldLocators).toEqual({
        '/capacity': 'p. 70',
      });
    });

    it('cites the Multiclassing Prerequisites page for primary abilities', () => {
      expect(provenanceOf('class:barbarian')?.fieldLocators).toEqual({
        '/primaryAbilities': 'p. 56',
      });
    });

    it('cites only the spell-list pages that print the spell', () => {
      expect(provenanceOf('spell:fireball')?.fieldLocators).toEqual({
        '/classes': 'pp. 110, 112',
      });
      // The Wizard 5th-level list runs from p112 onto p113; Arcane Hand
      // prints only on p113.
      expect(provenanceOf('spell:arcane-hand')?.fieldLocators).toEqual({
        '/classes': 'p. 113',
      });
    });
  });

  describe('hidden-Unicode hygiene', () => {
    // Read the committed records.json verbatim (not the parsed pack) so the
    // assertion covers the exact bytes that ship — the durable artifact a
    // consumer downloads — rather than a post-load reconstruction.
    const recordsJson = readFileSync(join(PACK_DIR, 'records.json'), 'utf8');

    for (const { name, codePoint } of FORBIDDEN_HYPHEN_CODE_POINTS) {
      it(`contains no ${name} (PDF hyphen-cluster artifact)`, () => {
        const count = [...recordsJson].filter(
          (ch) => ch.codePointAt(0) === codePoint,
        ).length;
        expect(count).toBe(0);
      });
    }

    it('contains no dehyphenation spaces except source-legitimate suspended ranges', () => {
      const ledgerJson = readFileSync(
        join(PACK_DIR, 'source-region-ledger.json'),
        'utf8',
      );
      expect(`${recordsJson}\n${ledgerJson}`).not.toMatch(
        /(?:[A-Za-z]+|\d+(?!- to\b))- (?=[a-z])/,
      );
    });
  });

  describe('source-manifest alignment with the vendored SRD artifact', () => {
    const sourceManifest = readSourceManifest();

    it('pack source title and version match the vendored manifest', () => {
      expect(pack.meta.source.sourceTitle).toBe(sourceManifest.sourceTitle);
      expect(pack.meta.source.sourceVersion).toBe(sourceManifest.sourceVersion);
    });

    it('pack license name matches the vendored manifest', () => {
      expect(pack.meta.license.licenseName).toBe(sourceManifest.license.name);
    });

    it('pack records carry the verbatim SRD 5.1 attribution text', () => {
      // The vendored manifest's attribution.text is the verbatim Legal
      // Information preamble from the SRD PDF (loreweaver-bnb). The pack-level
      // license MUST carry that exact string; each record's per-record license
      // copy MUST also carry it. Paraphrasing is a licensing regression.
      expect(pack.meta.license.attributionText).toBe(
        sourceManifest.attribution.text,
      );
      for (const record of pack.records) {
        expect(record.license.attributionText).toBe(
          sourceManifest.attribution.text,
        );
      }
    });

    it('every record provenance references the SRD 5.1 source URL', () => {
      const sourceUrl = pack.meta.source.sourceUrl;
      expect(typeof sourceUrl).toBe('string');
      for (const record of pack.records) {
        expect(record.provenance.sourceRef).toBe(sourceUrl);
      }
    });
  });

  // -----------------------------------------------------------------------
  // Structured class progression + cross-references (eshyra-4a7.6 PR2).
  // -----------------------------------------------------------------------
  describe('structured class progression (eshyra-4a7.6)', () => {
    const byKey = new Map(pack.records.map((r) => [r.key, r]));
    const data = (key: string) => {
      const rec = byKey.get(key);
      expect(rec, `expected ${key} in the committed pack`).toBeDefined();
      return rec?.data as Record<string, unknown>;
    };

    it('links the Barbarian class to its progression table and types level 1 + resources', () => {
      const barb = data('class:barbarian');
      expect(barb.progressionTableRef).toBe('table:the-barbarian');
      expect(barb.features).toContain('feature:barbarian:rage');
      const progression = barb.progression as Array<Record<string, unknown>>;
      expect(progression).toHaveLength(20);
      // Level 1: Rage + Unarmored Defense as feature grants, then typed resources.
      expect(progression[0]).toEqual({
        level: 1,
        proficiencyBonus: '+2',
        advancement: [
          { kind: 'featureGrant', ref: 'feature:barbarian:rage', name: 'Rage' },
          {
            kind: 'featureGrant',
            ref: 'feature:barbarian:unarmored-defense',
            name: 'Unarmored Defense',
          },
          { kind: 'resourceProgression', resource: 'rages', value: 2 },
          { kind: 'resourceProgression', resource: 'rageDamage', value: '+2' },
        ],
      });
      // Level 20 preserves the verbatim "Unlimited" rages token.
      const l20Resources = (
        progression[19].advancement as Array<Record<string, unknown>>
      ).filter((e) => e.kind === 'resourceProgression');
      expect(l20Resources).toEqual([
        { kind: 'resourceProgression', resource: 'rages', value: 'Unlimited' },
        { kind: 'resourceProgression', resource: 'rageDamage', value: '+4' },
      ]);
    });

    it('represents a spellcaster spell-slot progression by level (Wizard)', () => {
      const progression = data('class:wizard').progression as Array<
        Record<string, unknown>
      >;
      expect(progression).toHaveLength(20);
      const spellcasting = (row: Record<string, unknown>) =>
        (row.advancement as Array<Record<string, unknown>>).find(
          (e) => e.kind === 'spellcastingProgression',
        );
      // L1: 3 cantrips known, two 1st-level slots, nothing higher.
      expect(spellcasting(progression[0])).toEqual({
        kind: 'spellcastingProgression',
        cantripsKnown: 3,
        slots: { '1': 2 },
      });
      // L20: full 4/3/3/3/3/2/2/1/1 slot progression keyed by spell level.
      expect(spellcasting(progression[19])).toEqual({
        kind: 'spellcastingProgression',
        cantripsKnown: 5,
        slots: {
          '1': 4,
          '2': 3,
          '3': 3,
          '4': 3,
          '5': 3,
          '6': 2,
          '7': 2,
          '8': 1,
          '9': 1,
        },
      });
    });

    it('exposes the Warlock Pact Magic columns and links Pact Magic as a feature grant', () => {
      const progression = data('class:warlock').progression as Array<
        Record<string, unknown>
      >;
      // L1 grants Otherworldly Patron + Pact Magic and a typed Pact Magic slot.
      expect(progression[0].advancement).toEqual([
        {
          kind: 'featureGrant',
          ref: 'feature:warlock:otherworldly-patron',
          name: 'Otherworldly Patron',
        },
        {
          kind: 'featureGrant',
          ref: 'feature:warlock:pact-magic',
          name: 'Pact Magic',
        },
        {
          kind: 'spellcastingProgression',
          cantripsKnown: 2,
          spellsKnown: 2,
          pactSlots: { count: 1, level: 1 },
        },
      ]);
      const l20Spellcasting = (
        progression[19].advancement as Array<Record<string, unknown>>
      ).find((e) => e.kind === 'spellcastingProgression');
      expect(l20Spellcasting).toMatchObject({
        pactSlots: { count: 4, level: 5 },
        invocationsKnown: 8,
      });
    });

    it('keeps Fighter repeated-use details as detail, not duplicate feature bodies', () => {
      const progression = data('class:fighter').progression as Array<
        Record<string, unknown>
      >;
      expect(progression[1].advancement).toEqual([
        {
          kind: 'featureGrant',
          name: 'Action Surge',
          ref: 'feature:fighter:action-surge',
          detail: 'one use',
        },
      ]);
      // L17 references the SAME action-surge feature with the updated detail,
      // plus Indomitable — no second feature record is invented.
      expect(progression[16].advancement).toEqual([
        {
          kind: 'featureGrant',
          name: 'Action Surge',
          ref: 'feature:fighter:action-surge',
          detail: 'two uses',
        },
        {
          kind: 'featureGrant',
          name: 'Indomitable',
          ref: 'feature:fighter:indomitable',
          detail: 'three uses',
        },
      ]);
    });

    it('normalizes the Druid metal-armor restriction out of the proficiency token', () => {
      const druid = data('class:druid');
      expect(druid.armorProficiencies).toEqual([
        'Light armor',
        'medium armor',
        'shields',
      ]);
      expect(druid.proficiencyNotes).toEqual([
        {
          field: 'armorProficiencies',
          text: 'druids will not wear armor or use shields made of metal',
        },
      ]);
    });

    it('links subclass spell tables and feature-owned tables without duplicating rows', () => {
      expect(data('subclass:oath-of-devotion').spellTableRefs).toEqual([
        'table:oath-of-devotion-spells',
      ]);
      expect(data('subclass:circle-of-the-land').spellTableRefs).toHaveLength(
        7,
      );
      expect(data('feature:druid:wild-shape').tableRefs).toEqual([
        'table:beast-shapes',
      ]);
      // The flattened Beast Shapes rows were trimmed out of the feature prose.
      const wildShape = data('feature:druid:wild-shape').description as string;
      expect(wildShape).not.toMatch(/Giant eagle|Limitations Example/);
      expect(wildShape).toMatch(/as shown in the Beast Shapes table/);
    });
  });
});

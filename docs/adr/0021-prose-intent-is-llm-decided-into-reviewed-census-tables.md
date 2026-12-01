# ADR 0021: Prose intent is decided by an LLM into reviewed census tables

- **Status:** Accepted
- **Date:** 2026-11-30
- **Bead:** eshyra-aaa3 (this record). Implementation: eshyra-rv4f (condition
  relations) and eshyra-o5pb with its family children (roll modifiers, saving
  throws, resources and resets, proficiency grants).
- **Refines:** [ADR 0007](0007-rules-pack-ingestion-policy.md) §2 (allowed
  model-assistance uses). ADR 0007 §3 (disallowed uses) and §4 remain in force
  verbatim.
- **Narrows:** [ADR 0017](0017-rules-pack-compiler-and-executable-curation-architecture.md)
  §4 (implementation-technique hierarchy), and with it `docs/rules-pack-compiler.md`
  §4.2–§4.4 and §10; and [ADR 0019](0019-typed-boundary-for-semi-structured-source-strings.md)'s
  grammar route to a `complete` projection (see §7 below).
- **Relates to:** [ADR 0020](0020-rules-pack-as-rule-awareness-infrastructure-with-bounded-deterministic-capabilities.md)
  (the truthfulness bar the pack is frozen against).

## Context

ADR 0017 §4 ranks **shared semantic grammars** second, after structural
parsing. The SRD compiler used them for recurring mechanical language: whether
a sentence applies, removes or merely mentions a condition, who holds an
advantage or disadvantage and on what, what a saving throw's success does,
which resource a feature spends and what resets it, and which proficiencies a
trait grants. `docs/rules-pack-compiler.md` §4.2 named the creature
`mechanicsProjections` grammar as the model of this technique.

These grammars decide the **intent** of prose with regular expressions. The
corpus they run on is the frozen SRD 5.1, and the importer is a one-time,
SRD-specific generator, so nothing requires them to generalize. They only need
to be right for the SRD. They were not:

- **Audits were sampled.** The independent candidate audit (`eshyra-o9bd.16`)
  states that its source-fidelity lane was "an adversarial sample plus bounded
  corpus queries", and that a clean lane "does not mean completeness". The
  second cross-model audit (`eshyra-o9bd.19.6.7`) was bounded the same way.
- **Complete enumeration found substantial defects.** When outputs were
  checked one by one against print (GPT-6.2 Sol, read-only):
  - **Condition relations** (555 leaves): a repair stack changed 47 labels,
    each verified correct against print (`eshyra-mx0d.2` S6). A review of every
    row of the resulting table then found **87 further wrong labels**, almost
    all inherited unchanged from the classifier. One example: `creature:bat`
    labelled deafened `mention` beside a printed prohibition on using
    blindsight while deafened, which is an exclusion. The same review found
    **9 rows whose quote omitted the operative sentence**. Those were evidence
    defects in the new table, not label errors (`eshyra-rv4f.2`; all repaired
    in `eshyra-rv4f.3`).
  - **Family enumerations at `895654d0`** (`eshyra-o5pb.1`–`.3`). Counting
    rules:
    - The denominators are the entries the pack emitted for the family, from
      the named heuristics **and** from other emitters. The rates therefore
      describe the family's typed data, and cannot be attributed to the named
      heuristics as a group. For example, the proficiency heuristic's six
      complete outputs were all correct; that family's two wrong entries came
      from other emitters.
    - "Wrong" includes both false values and correct-but-incomplete typing
      (incomplete typing dominates for saves).
    - Each of the first three families also had one uncertain entry.
    - Omissions are printed items with no qualifying projection, including
      where a related entry exists. They fall outside the denominator.
    - **Roll modifiers:** 93 of 293 wrong, plus 90 omitted.
    - **Saving throws:** 215 of 493 wrong, plus 130 omitted.
    - **Resources and resets:** 17 of 510 wrong (about 3%), plus 148 omitted.
    - **Proficiency grants:** 2 of 79 wrong (about 2.5%), plus 30 omitted.
- **Bounded review did not establish whole-family fidelity.** The first audit
  found wrong modifier holders and misowned save damage (`L1-F3`, `L1-F5`).
  Their repair (`eshyra-o9bd.16.7.1`) covered bounded classes: 45 spell
  modifier projections rechecked, and the same-sentence save repair
  generalized across a 14-attack cohort, with all 514 attack objects screened.
  A later source lane (`eshyra-o9bd.19.6.7.3`) sampled 12 feature resources and
  a bounded DC/ability slice. Each clean result was limited to its own
  denominator, and none claimed a whole-family pass. The later complete
  enumeration revealed residual defects outside what those bounded checks
  established.
- **Generalizing the grammar did not converge.** Two review rounds on the
  condition grammar (`eshyra-mx0d.2`, `.4`) each found five material defect
  classes on constructed inputs. The reviews did not clear the grammar's broader
  semantic contract.

Deciding what a sentence means is contextual judgment. It is the kind of task a
model is for, not a deterministic heuristic, even a generalized one.

## Decision

### 1. Prose intent is an LLM decision, recorded in a census table

Any typed pack value that depends on the **intent** of prose is decided by an
LLM reading the printed sentence, and is recorded as a row in a source-quoting
**census table**. A census table is a declarative curated specification in the
sense of ADR 0017 §3 and `docs/rules-pack-compiler.md` §4.3. Prose intent means
whether a sentence applies, removes, prevents, gates, grants, limits or merely
mentions something, and who, what, when and on what condition.

Each row carries:

- the record and the concrete location of the typed entry;
- the **verbatim** printed sentence or sentences that justify the value, taken
  from the prose field the producer actually reads;
- the typed value;
- **which model decided it** (`decidedBy`), and an ambiguity marking.

### 2. Every row is an explicit choice by an LLM

A row is valid only as a model's explicit decision about that printed sentence.
Copying a heuristic's output, or the current pack value, into a table is not a
decision. A table may be seeded from existing output only when every seeded row
is then individually decided or reviewed against print by a model, and that
review is recorded.

Lighter models (for example Claude Sonnet or Haiku, or GPT-6 Luna) may decide
rows with little ambiguity. Rows where the print admits more than one reasonable
reading are adjudicated by the strongest review model in use (currently GPT-6.2
Sol). The table as a whole receives a final review against print before it
merges.

### 3. The compiler emits from the table and fails closed; the audit is not circular

The importer emits the family's typed values from the table, and the heuristic
that previously produced them is deleted. The import fails if:

- a row's owning entry is absent;
- a quote is not verbatim in the owning prose;
- two rows claim one entry;
- a row is never emitted;
- a complete build uses any table other than the committed one.

The SRD audit checks that the pack equals the table and that every quote is
genuine. It must not re-derive values with the code that produced them. That
check is circular: it can catch hand edits but never a classification mistake.

### 4. Identified omissions are typed

The faithful-or-absent rule keeps what the pack includes accurate, without
requiring an unbounded search for everything it leaves out. It does **not**
license ignoring omissions that have actually been identified. When an
enumeration finds a printed modifier, save, resource or grant that the pack
lacks, or a typed entry that is correct but incomplete, the table types it.

### 5. What stays deterministic

Structural parsing of fixed notation stays deterministic code (ADR 0017 §4,
level 1): dice and damage terms, "DC 14 Wisdom saving throw", ranges, recharge
annotations, durations, table cells and headings. So does **lexical presence**,
for example whether a text names a condition at all. These are facts about the
source's typography, not interpretations of its meaning.

### 6. Relationship to ADR 0007

ADR 0007 §2 allows models to *propose* normalization mappings that a human
reviews, and calls the model "a development tool, not a data source". This ADR
refines §2. A model may **decide** a source-grounded interpretive value recorded
in a committed census table, with its decision and the deciding model recorded
per row, and with review by a stronger model where the reading is ambiguous.

The value is still derived from the vendored source, not from the model's
knowledge of the rules. It is still reproducible, because the table is committed
and the build is deterministic from source plus table. And it is still
auditable, because every row quotes the print. ADR 0007 §3 is unchanged: no
values from training-data knowledge, no filling gaps the source does not
contain, and no substitute for the importer round-trip.

### 7. Where prose intent sits in the existing decision tables

The rule applies however regular the phrasing is. A structurally regular clause
and an irregular clause that both carry an intent decision both route to a
census table. Two deterministic paths remain for both: their notation (dice,
DCs, ranges) may be parsed, and lexical presence may be detected. Finding the
word "deafened" in the bat's text is deterministic; assigning it `exclusion`
requires the census. No
rung of ADR 0017 §4 decides intent by inference:
- shared grammars (rung 2) parse notation;
- curated specification (rung 3) is the home of every intent decision, with
  census-row evidence;
- exceptional procedural code (rung 4) may not infer intent either.

For ADR 0019, a `complete` or `typed-core-with-prose-qualifier` projection
whose fields carry prose intent is reached through a census table, not through
a recognized grammar. Its disposition vocabulary and field scope are otherwise
unchanged.

## Consequences

- **Narrower grammar rung.** ADR 0017 §4 level 2 ("shared semantic grammars")
  no longer covers prose intent. It remains for genuinely notational,
  recurring structure. `docs/rules-pack-compiler.md` §4.2, §4.3 and §10 are
  updated to say so.
- **Review becomes row by row.** Each row is independently checkable against a
  quoted sentence, so review converges, as with the magic-item activation
  census (2026-10-13).
- **Tests change shape.** Permanent evidence becomes pack == table, quote
  verification, and the fail-closed import checks. Tests that pinned a
  heuristic's grammar on synthetic sentences are retired. Exact source
  regressions survive as table rows.
- **Pre-freeze cost.** Converting the families listed above is work before the
  re-freeze (`eshyra-o9bd.14`). After the freeze it would have no point.
- **Other systems.** A future rules system (for example Pathfinder) starts with
  census tables for prose intent rather than a grammar.

## Rejected alternatives

- **Generalize the heuristics.** Rejected: two review rounds on the condition
  grammar did not converge, and generality buys nothing for a one-time,
  single-source importer.
- **Keep the heuristics and disclose their limits.** Rejected: the measured
  wrong-entry and omission counts in these families are too high for a pack
  frozen against ADR 0020's
  truthfulness bar.
- **Sampled audits as the evidence.** Rejected: sampled and bounded audits
  certify only their own denominators. The later complete enumeration found
  residual defects outside them, with wrong-entry rates from about 2.5%
  (proficiency grants) to over 40% (saving throws, counting incomplete
  typing), plus omissions.
- **Human review of every row.** Rejected as impractical at this scale. Model
  decisions, with recorded provenance and escalation of ambiguous rows to a
  stronger reviewer, give per-row accountability.

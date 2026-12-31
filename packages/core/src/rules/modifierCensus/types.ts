import type { RollModifierValue } from '../rollModifierShape.js';

/**
 * One reviewed decision about one roll-modifier effect (eshyra-o87o; census
 * contract of eshyra-o5pb.4). A row owns exactly one entry of one owning
 * `mechanics.effects` array.
 */
export interface ModifierCensusRow {
  readonly recordKey: string;
  /**
   * JSON pointer, relative to `record.data`, of the owning modifier site: the
   * `mechanics` object itself (created, with its `effects`, when the pack has
   * none: the shape for rule, table, equipment and other records that carry
   * no mechanics yet), or any object nested beneath a `/mechanics` segment
   * (e.g. `/mechanics/levels/2`, a triggered-effect payload site), whose
   * `effects` array holds the modifier entries. A site beneath `/mechanics`
   * must already exist.
   */
  readonly path: string;
  /**
   * Optional JSON pointer, relative to `record.data`, of the string field that
   * carries this row's printed prose when it is not the owner's default
   * (`carriedProse`): a table cell (`/rows/5/1`), an equipment `description`,
   * a rule's `text`. Absent, the prose is the carried prose of the object that
   * owns the `mechanics` segment of `path`. `sourceText` and every quote must
   * occur in the field this names.
   */
  readonly proseAt?: string;
  /**
   * 0-based position among that object's modifier rows. The census defines
   * the order the importer emits the entries in (appended after the object's
   * other effects), so identity never depends on any heuristic's positions.
   * Per (recordKey, path) the ordinals are exactly 0..n-1.
   */
  readonly ordinal: number;
  /**
   * Verbatim printed prose, as carried by the final record for the owning object
   * (`carriedProse`): must occur in it, and every quote in `value` must occur in this.
   */
  readonly sourceText: string;
  /** The typed decision. */
  readonly value: RollModifierValue;
  /** Exact model id that made the decision, e.g. `claude-sonnet-5-5`. */
  readonly decidedBy: string;
  readonly ambiguity: 'low' | 'high';
  /** One line; required when ambiguity is `high`. */
  readonly basis?: string;
  /** Reviewable diff notes, e.g. the heuristic value this row replaces. */
  readonly notes?: string;
}

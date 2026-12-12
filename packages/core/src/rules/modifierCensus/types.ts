import type { RollModifierValue } from '../rollModifierShape.js';

/**
 * One reviewed decision about one roll-modifier effect (eshyra-o87o; census
 * contract of eshyra-o5pb.4). A row owns exactly one entry of one owning
 * `mechanics.effects` array.
 */
export interface ModifierCensusRow {
  readonly recordKey: string;
  /** JSON pointer, relative to `record.data`, of the owning `mechanics` object. */
  readonly path: string;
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

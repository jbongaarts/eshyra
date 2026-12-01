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
  /** Index of the entry within that object's `effects` array. */
  readonly index: number;
  /**
   * Verbatim printed prose from the OWNING producer's field (`ownerProse`):
   * must occur in it, and every quote in `value` must occur in this.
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

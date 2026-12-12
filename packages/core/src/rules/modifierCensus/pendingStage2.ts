/**
 * Explicit, named, temporary allowlists for legacy advantage/disadvantage
 * representations that the recursive full-tree scan (eshyra-o5pb.4.10, Sol
 * final review R2) found outside the census, and bindings that do not yet
 * resolve against their owning record (R4). Everything NOT listed here is
 * fail-closed.
 *
 * Disposition (AGENTS.md "Permanent Test Evidence"): STAGED. Accepted authority
 * (ADR 0021 section 4: the census is the sole source of modifier decisions)
 * requires every entry to migrate into a census row; eshyra-o5pb.4.11 (stage 2)
 * owns that and EMPTIES these lists. Each list fails when it holds an entry
 * that no longer exists, so a migrated entry cannot stay listed.
 */

import { deepFreeze } from '../censusCore.js';

/** An exact legacy representation: record key plus its pointer in `record.data`. */
export interface PendingNestedModifier {
  readonly recordKey: string;
  /**
   * Pointer, relative to `record.data`, of the representation: the object
   * carrying `kind: "advantage"` or a `mode`, or the named legacy key whose
   * string value prints advantage or disadvantage.
   */
  readonly path: string;
}

export const PENDING_STAGE2_NESTED_MODIFIERS: readonly PendingNestedModifier[] =
  [
    {
      recordKey: 'condition:exhaustion',
      path: '/mechanics/levels/0/effects/0',
    },
    {
      recordKey: 'condition:exhaustion',
      path: '/mechanics/levels/2/effects/0',
    },
    {
      recordKey: 'condition:exhaustion',
      path: '/mechanics/levels/2/effects/1',
    },
    {
      recordKey: 'creature:berserker',
      path: '/traits/0/mechanics/effects/0/benefit',
    },
    {
      recordKey: 'creature:berserker',
      path: '/traits/0/mechanics/effects/0/tradeoff',
    },
    {
      recordKey: 'creature:minotaur',
      path: '/traits/2/mechanics/effects/0/benefit',
    },
    {
      recordKey: 'creature:minotaur',
      path: '/traits/2/mechanics/effects/0/tradeoff',
    },
    {
      recordKey: 'magic-item:horn-of-blasting',
      path: '/mechanics/effects/0/glassOrCrystalSaveMode',
    },
    {
      recordKey: 'magic-item:staff-of-withering',
      path: '/mechanics/effects/0/failedSaveEffect',
    },
  ];

/** An exact census binding that does not resolve against its owning record yet. */
export interface PendingUnresolvedBinding {
  readonly recordKey: string;
  readonly path: string;
  readonly ordinal: number;
}

/**
 * Help's two bindings name `aid-task` and `aid-attack`, but the action record
 * types no choice, so they resolve against nothing. Stage 2 (R6) re-binds both
 * rows to the same Help instance and empties this list.
 */
export const PENDING_STAGE2_UNRESOLVED_BINDINGS: readonly PendingUnresolvedBinding[] =
  [
    { recordKey: 'action:help', path: '/mechanics', ordinal: 0 },
    { recordKey: 'action:help', path: '/mechanics', ordinal: 1 },
  ];

deepFreeze(PENDING_STAGE2_NESTED_MODIFIERS);
deepFreeze(PENDING_STAGE2_UNRESOLVED_BINDINGS);

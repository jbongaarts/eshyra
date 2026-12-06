import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EXPECTED_SRD_5_1_BACKGROUND_NAMES,
  EXPECTED_SRD_5_1_CREATURE_NAMES,
  EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES,
  EXPECTED_SRD_5_1_NPC_NAMES,
  EXPECTED_SRD_5_1_RULE_KEYS,
  EXPECTED_SRD_5_1_STAT_BLOCK_NAMES,
  EXPECTED_SRD_5_1_TABLE_NAMES,
  EXPECTED_SRD_5_1_TRAP_NAMES,
  MIN_EXPECTED_SRD_5_1_CLASSES,
  MIN_EXPECTED_SRD_5_1_FEATURES,
  MIN_EXPECTED_SRD_5_1_MAGIC_ITEMS,
  MIN_EXPECTED_SRD_5_1_SUBCLASSES,
  runImporter,
  SRD_5_1_STAT_BLOCK_CONTAINING_ITEMS,
} from '../../../scripts/importers/dnd5e-srd-5.1/index.js';
import { SRD_5_1_COVERAGE_RULES } from '../../../scripts/importers/dnd5e-srd-5.1/sourceInventoryCoverage.js';

// The reviewed census is the one authority a full import resolves against.
// `staleRow` lets a test append a stale row to that very authority (the only
// way to fault it); a genuine run reads the committed table untouched.
const injected = vi.hoisted(() => ({ staleRow: false }));
vi.mock('../../../src/rules/conditionRelationCensus.js', async (original) => {
  const actual =
    await original<
      typeof import('../../../src/rules/conditionRelationCensus.js')
    >();
  const rows = actual.CONDITION_RELATION_CENSUS;
  const dodge = rows.find((r) => r.recordKey === 'action:dodge');
  return {
    ...actual,
    get CONDITION_RELATION_CENSUS() {
      return injected.staleRow
        ? [...rows, { ...(dodge as object), recordKey: 'zz:test' } as never]
        : rows;
    },
  };
});

const VENDORED_PDF = join(
  process.cwd(),
  'packages/core/sources/dnd5e-srd-5.1/SRD_CC_v5.1.pdf',
);

const tmpDirs: string[] = [];
afterEach(() => {
  injected.staleRow = false;
  for (const dir of tmpDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const outDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'srd-census-'));
  tmpDirs.push(dir);
  return dir;
};

// The verifier's complete-corpus options: a genuine full import of the vendored
// PDF. (Census strictness does not depend on them; they only let the run reach
// a clean finish.)
const fullOptions = {
  pdfPath: VENDORED_PDF,
  assertDeclarationsAreLive: true,
  expectedCreatureNames: EXPECTED_SRD_5_1_CREATURE_NAMES,
  expectedNpcNames: EXPECTED_SRD_5_1_NPC_NAMES,
  expectedTrapNames: EXPECTED_SRD_5_1_TRAP_NAMES,
  expectedMagicItemNames: EXPECTED_SRD_5_1_MAGIC_ITEM_NAMES,
  expectedStatBlockNames: EXPECTED_SRD_5_1_STAT_BLOCK_NAMES,
  statBlockContainingItems: SRD_5_1_STAT_BLOCK_CONTAINING_ITEMS,
  expectedRuleKeys: EXPECTED_SRD_5_1_RULE_KEYS,
  expectedTableNames: EXPECTED_SRD_5_1_TABLE_NAMES,
  expectedBackgroundNames: EXPECTED_SRD_5_1_BACKGROUND_NAMES,
  minClassCount: MIN_EXPECTED_SRD_5_1_CLASSES,
  minSubclassCount: MIN_EXPECTED_SRD_5_1_SUBCLASSES,
  minFeatureCount: MIN_EXPECTED_SRD_5_1_FEATURES,
  minMagicItemCount: MIN_EXPECTED_SRD_5_1_MAGIC_ITEMS,
  sourceCoverageRules: SRD_5_1_COVERAGE_RULES,
};

describe('full import: bound to the committed census authority', () => {
  it('a clean full import against the committed census passes', async () => {
    const dir = outDir();
    await runImporter({
      ...fullOptions,
      outDir: dir,
      validateCrossReferences: true,
    });
    expect(existsSync(join(dir, 'records.json'))).toBe(true);
  }, 120_000);

  it('cannot be given a caller-supplied replacement census on the full path (an empty override would fail every leaf if honored)', async () => {
    const dir = outDir();
    await expect(
      runImporter({
        ...fullOptions,
        outDir: dir,
        validateCrossReferences: true,
        // The census override no longer exists on the importer input; a
        // caller that still passes one is ignored by construction, so the
        // resulting build can only use the committed authority.
        conditionRelationCensus: [],
      } as never),
    ).resolves.toBeDefined();
    expect(existsSync(join(dir, 'records.json'))).toBe(true);
  }, 120_000);

  it('fails on a stale row in the actual authority on the vendored digest alone (no validateCrossReferences, no census flag)', async () => {
    injected.staleRow = true;
    const dir = outDir();
    // Strictness here can only come from the vendored source digest: the
    // independent `validateCrossReferences` trigger is deliberately omitted, so
    // removing the digest branches in index.ts/emit.ts makes this test fail.
    await expect(
      runImporter({
        ...fullOptions,
        outDir: dir,
      }),
    ).rejects.toThrow(
      /zz:test: census rows exist but the record was not emitted/,
    );
    expect(existsSync(join(dir, 'records.json'))).toBe(false);
  }, 120_000);
});

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  runImporter,
  SRD_5_1_STAT_BLOCK_CONTAINING_ITEMS,
} from '../../../scripts/importers/dnd5e-srd-5.1/index.js';
import { CONDITION_RELATION_CENSUS } from '../../../src/rules/conditionRelationCensus.js';

const VENDORED_PDF = join(
  process.cwd(),
  'packages/core/sources/dnd5e-srd-5.1/SRD_CC_v5.1.pdf',
);

const tmpDirs: string[] = [];
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('full import: census reverse parity is bound to the complete source', () => {
  // The importer must not let an orphaned census row through merely because a
  // caller left the optional cross-reference switch off: the complete vendored
  // PDF always enforces reverse parity. Reduced fixture PDFs (pipeline.test.ts)
  // import with the committed census while omitting most of its rows.
  it('rejects an orphan census row on the complete vendored PDF with no optional gates set', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'srd-census-orphan-'));
    tmpDirs.push(outDir);
    const dodge = CONDITION_RELATION_CENSUS.find(
      (r) => r.recordKey === 'action:dodge',
    );
    expect(dodge).toBeDefined();
    await expect(
      runImporter({
        pdfPath: VENDORED_PDF,
        outDir,
        // Not a completeness gate: the vendored PDF's reviewed inline stat
        // blocks are needed for any full-source run to reach census resolution.
        statBlockContainingItems: SRD_5_1_STAT_BLOCK_CONTAINING_ITEMS,
        conditionRelationCensus: [
          ...CONDITION_RELATION_CENSUS,
          { ...(dodge as object), recordKey: 'zz:test' } as never,
        ],
      }),
    ).rejects.toThrow(
      /zz:test: census rows exist but the record was not emitted/,
    );
    expect(existsSync(join(outDir, 'records.json'))).toBe(false);
  }, 120_000);
});

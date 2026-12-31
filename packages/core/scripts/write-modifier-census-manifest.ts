/**
 * Regenerate `src/rules/modifierCensus/manifest.ts` (eshyra-o5pb.4.10, R3).
 * Tooling only: it records the committed census's per-owner row counts and the
 * independent emitters' observed input counts (written by the importer when
 * `ESHYRA_MODIFIER_INPUT_COUNTS_OUT` is set). Run it only after deciding the
 * census rows; it must never be used to paper over a lost row.
 *
 *   ESHYRA_MODIFIER_INPUT_COUNTS_OUT=<counts.json> npm run import:dnd5e-srd -- --out <scratch>
 *   npx tsx packages/core/scripts/write-modifier-census-manifest.ts <counts.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODIFIER_CENSUS } from '../src/rules/modifierCensus/index.js';

const countsPath = process.argv[2];
if (countsPath === undefined) {
  console.error('usage: write-modifier-census-manifest.ts <counts.json>');
  process.exit(1);
}
const observed = JSON.parse(readFileSync(countsPath, 'utf8')) as {
  recordKey: string;
  path: string;
  inputs: number;
}[];
const inputs = new Map(
  observed.map((o) => [`${o.recordKey}\u0000${o.path}`, o.inputs]),
);
const rows = new Map<
  string,
  { recordKey: string; path: string; rows: number }
>();
for (const row of MODIFIER_CENSUS) {
  const key = `${row.recordKey}\u0000${row.path}`;
  const entry = rows.get(key) ?? {
    recordKey: row.recordKey,
    path: row.path,
    rows: 0,
  };
  entry.rows += 1;
  rows.set(key, entry);
}
const entries = [...rows.entries()].map(([key, e]) => ({
  ...e,
  inputs: inputs.get(key) ?? 0,
}));
const target = fileURLToPath(
  new URL('../src/rules/modifierCensus/manifest.ts', import.meta.url),
);
const source = readFileSync(target, 'utf8');
const start = source.indexOf('export const MODIFIER_CENSUS_MANIFEST');
const end = source.indexOf('deepFreeze(MODIFIER_CENSUS_MANIFEST)');
const body = `export const MODIFIER_CENSUS_MANIFEST: readonly ModifierCensusManifestEntry[] =\n  ${JSON.stringify(entries)};\n\n`;
writeFileSync(target, source.slice(0, start) + body + source.slice(end));
console.log(
  `manifest: ${entries.length} owners, ${entries.reduce((n, e) => n + e.rows, 0)} rows`,
);

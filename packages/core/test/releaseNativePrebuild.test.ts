import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  findSourceBuiltSqlite,
  resetInstallForRetry,
  // @ts-expect-error - .mjs tooling script without type declarations
} from '../../../scripts/release/build-release-artifact.mjs';

// The release build retries its production install when better-sqlite3's
// install script silently falls back from the prebuild to `node-gyp rebuild`
// (eshyra-4cq0). The detector is the whole decision: it must flag a source
// build by what one leaves behind, and must never flag a clean prebuild, or
// every release build would retry and then fail.

let modules: string;

beforeEach(() => {
  modules = mkdtempSync(join(tmpdir(), 'release-native-'));
});

afterEach(() => {
  rmSync(modules, { recursive: true, force: true });
});

function installSqlite(dir: string, buildFiles: readonly string[]): string {
  const pkg = join(dir, 'better-sqlite3');
  for (const file of buildFiles) {
    const path = join(pkg, 'build', file);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, '');
  }
  writeFileSync(join(pkg, 'package.json'), '{"name":"better-sqlite3"}');
  return pkg;
}

describe('findSourceBuiltSqlite', () => {
  it('accepts a tree whose only build output is the prebuilt binary', () => {
    installSqlite(join(modules, '@eshyra', 'core', 'node_modules'), [
      join('Release', 'better_sqlite3.node'),
    ]);
    expect(findSourceBuiltSqlite(modules)).toEqual([]);
  });

  it('flags a nested copy that node-gyp built, naming the stray files', () => {
    const pkg = installSqlite(
      join(modules, '@eshyra', 'core', 'node_modules'),
      [
        join('Release', 'better_sqlite3.node'),
        join('Release', 'test_extension.node'),
        join('Release', 'obj.target', 'better_sqlite3.o'),
      ],
    );
    expect(findSourceBuiltSqlite(modules)).toEqual([
      {
        dir: pkg,
        extras: expect.arrayContaining([
          join('Release', 'test_extension.node'),
          join('Release', 'obj.target', 'better_sqlite3.o'),
        ]),
      },
    ]);
  });
});

describe('resetInstallForRetry', () => {
  // A corrupt download is cached by prebuild-install before it is unpacked and
  // reused without a new request, so a retry that kept it would compile from
  // source again however healthy the next response would have been.
  it('empties the install prefix and evicts cached prebuilds, keeping the rest of the npm cache', () => {
    const prefix = join(modules, 'app');
    const cache = join(modules, 'npm-cache');
    mkdirSync(join(prefix, 'lib', 'node_modules'), { recursive: true });
    mkdirSync(join(cache, '_prebuilds'), { recursive: true });
    mkdirSync(join(cache, '_cacache'), { recursive: true });
    writeFileSync(join(cache, '_prebuilds', 'corrupt.tar.gz'), 'x');

    resetInstallForRetry(prefix, cache);

    expect(existsSync(join(prefix, 'lib'))).toBe(false);
    expect(existsSync(prefix)).toBe(true);
    expect(existsSync(join(cache, '_prebuilds'))).toBe(false);
    expect(existsSync(join(cache, '_cacache'))).toBe(true);
  });
});

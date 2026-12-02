import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Isolation-pattern piece 3: a client is reached only through withTenant() or
 * asSystem(), and asSystem() - which sees no gym's records - only where no gym
 * applies: partition maintenance and readiness.
 */
const SRC = join(__dirname, '..', '..', 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

const sources = files(SRC).map((path) => ({ path: relative(SRC, path).replace(/\\/g, '/'), text: readFileSync(path, 'utf8') }));

describe('database access', () => {
  it('imports from database/db only withTenant, asSystem, openDatabase and closeDatabase', () => {
    const bad = sources.filter(({ text }) => {
      const m = /import\s*\{([^}]*)\}\s*from\s*'[./]*database\/db'/.exec(text) ?? /import\s*\{([^}]*)\}\s*from\s*'\.\/db'/.exec(text);
      if (!m) return false;
      return m[1].split(',').map((s) => s.trim()).filter(Boolean)
        .some((name) => !['withTenant', 'asSystem', 'openDatabase', 'closeDatabase', 'type Tx'].includes(name));
    });
    expect(bad.map((b) => b.path)).toEqual([]);
  });

  it('uses asSystem only for partitions', () => {
    const users = sources.filter(({ path, text }) => path !== 'database/db.ts' && /\basSystem\(/.test(text)).map((s) => s.path);
    expect(users).toEqual(['database/partitions.ts']);
  });

  it('opens and closes the pool only in the database module', () => {
    const users = sources.filter(({ path, text }) => path !== 'database/db.ts' && /\b(openDatabase|closeDatabase)\(/.test(text)).map((s) => s.path);
    expect(users).toEqual(['database/database.module.ts']);
  });
});

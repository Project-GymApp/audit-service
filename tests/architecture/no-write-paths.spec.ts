import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..', '..', 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

const sources = files(SRC).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

describe('no path changes a record (US2)', () => {
  it('has no UPDATE, DELETE, TRUNCATE, DETACH or DROP statement', () => {
    const offenders = sources.filter(({ text }) =>
      /\b(UPDATE\s+\w+\s+SET|DELETE\s+FROM|TRUNCATE\s|DETACH\s+PARTITION|DROP\s+TABLE)\b/i.test(text),
    );
    expect(offenders.map((o) => o.path)).toEqual([]);
  });

  it('serves no route but GET', () => {
    const offenders = sources.filter(({ text }) => /@(Post|Put|Patch|Delete|All)\(/.test(text));
    expect(offenders.map((o) => o.path)).toEqual([]);
  });
});

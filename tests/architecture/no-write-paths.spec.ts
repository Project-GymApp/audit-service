import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * User Story 2: the only write in this service is the insert of a new record.
 * No statement anywhere changes or removes one, no route accepts anything but
 * GET, and partition maintenance never detaches or drops a month.
 */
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

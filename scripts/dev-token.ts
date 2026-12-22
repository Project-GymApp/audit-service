import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { SignJWT, importPKCS8 } from 'jose';

async function main(): Promise<void> {
  const dir = process.env.AUTH_SIGNING_KEYS_DIR;
  const kid = process.env.AUTH_SIGNING_KID ?? 'dev-1';
  if (!dir) throw new Error('AUTH_SIGNING_KEYS_DIR is required');
  const key = await importPKCS8(readFileSync(join(dir, `${kid}.pem`), 'utf8'), 'RS256');
  const token = await new SignJWT({ scope: 'audit:activity-read', token_use: 'service' })
    .setProtectedHeader({ alg: 'RS256', typ: 'svc+jwt', kid })
    .setIssuer('virtue-auth')
    .setSubject('reporting')
    .setAudience('audit')
    .setIssuedAt()
    .setExpirationTime('5m')
    .setJti(randomUUID())
    .sign(key);
  process.stdout.write(token + '\n');
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});

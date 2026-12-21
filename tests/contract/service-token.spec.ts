import { randomUUID } from 'node:crypto';
import { RunningService } from '../support/service';
import { TestIssuer } from '../support/tokens';

/**
 * The service-token contract on the activity query: no token, a staff session,
 * a token for another audience and an expired one are 401; a token without the
 * scope is 403; the right token answers.
 */
describe('C17 accepts only a service token for audit with its scope', () => {
  let issuer: TestIssuer;
  let service: RunningService;
  let base: string;
  const tenant = randomUUID();

  beforeAll(async () => {
    issuer = await TestIssuer.start();
    service = await RunningService.start({ AUTH_JWKS_URL: issuer.jwksUrl });
    base = `${await service.url('application')}/internal/v1/activity`;
  });

  afterAll(async () => {
    await service.stop();
    await issuer.stop();
  });

  const status = async (token?: string) =>
    (await fetch(base, { headers: { 'X-Virtue-Tenant-Id': tenant, ...(token ? { authorization: `Bearer ${token}` } : {}) } })).status;

  it('no token is 401', async () => expect(await status()).toBe(401));
  it('a staff session is 401', async () => expect(await status(await issuer.session(tenant))).toBe(401));
  it('a token for another audience is 401', async () => expect(await status(await issuer.service({ aud: 'people' }))).toBe(401));
  it('an expired token is 401', async () => expect(await status(await issuer.service({ expiresIn: -120 }))).toBe(401));
  it('a session-typed token is 401', async () => expect(await status(await issuer.service({ typ: 'JWT' }))).toBe(401));
  it('a token not marked as a service token is 401', async () => expect(await status(await issuer.service({ tokenUse: 'session' }))).toBe(401));
  it('an operator of Virtue is 401 (015 FR-023)', async () => expect(await status(await issuer.operatorToken())).toBe(401));
  it('a token without the scope is 403', async () => expect(await status(await issuer.service({ scope: 'people:staff-active' }))).toBe(403));
  it('the right token answers', async () => expect(await status(await issuer.service())).toBe(200));
});

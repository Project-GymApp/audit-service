import { loadConfig } from '../../src/config/app-config';

const VALID = {
  DATABASE_URL: 'postgres://audit_app:secret-pw@localhost:5436/audit',
  MIGRATION_DATABASE_URL: 'postgres://audit_owner:owner-pw@localhost:5436/audit',
  BROKER_URL: 'amqp://virtue:broker-pw@localhost:5672',
  AUTH_JWKS_URL: 'http://localhost:8083/internal/v1/.well-known/jwks.json',
};

describe('configuration', () => {
  it('accepts a complete environment and applies the defaults', () => {
    const config = loadConfig(VALID);
    expect(config.APP_PORT).toBe(8085);
    expect(config.MANAGEMENT_PORT).toBe(8185);
    expect(config.CONSUMER_PREFETCH).toBe(50);
  });

  it('names a missing variable and never echoes a value', () => {
    const { DATABASE_URL: _omitted, ...rest } = VALID;
    let message = '';
    try {
      loadConfig({ ...rest, MIGRATION_DATABASE_URL: 'not a url owner-pw' });
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('MIGRATION_DATABASE_URL');
    expect(message).not.toContain('owner-pw');
  });

  it('refuses one port for both listeners', () => {
    expect(() => loadConfig({ ...VALID, APP_PORT: '9000', MANAGEMENT_PORT: '9000' })).toThrow('MANAGEMENT_PORT');
  });

  it('ignores variables it does not declare', () => {
    expect(loadConfig({ ...VALID, UNRELATED: 'x' })).not.toHaveProperty('UNRELATED');
  });
});

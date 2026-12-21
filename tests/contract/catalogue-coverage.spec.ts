import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CATALOGUE } from '../../src/recording/catalogue';

/**
 * The catalogue covers every event type the platform routes to Audit,
 * and every event type the running producers actually publish. Read from
 * the specification and the producers' own repositories, the way Auth checks
 * its contracts against its neighbours. A missing repository fails; it never
 * skips - a coverage test that can silently cover nothing is worse than none.
 */
const ROOT = resolve(__dirname, '..', '..', '..');
const SPECS_DIR = process.env.SPECS_DIR ?? resolve(ROOT, '..', 'specs');
const REPOS: Record<string, string> = {
  organization: process.env.ORGANIZATION_REPO ?? join(ROOT, 'organization-service'),
  people: process.env.PEOPLE_REPO ?? join(ROOT, 'people-service'),
  auth: process.env.AUTH_REPO ?? join(ROOT, 'auth-service'),
  notification: process.env.NOTIFICATION_REPO ?? join(ROOT, 'notification-service'),
  catalog: process.env.CATALOG_REPO ?? join(ROOT, 'catalog-service'),
  scheduling: process.env.SCHEDULING_REPO ?? join(ROOT, 'scheduling-service'),
  subscription: process.env.SUBSCRIPTION_REPO ?? join(ROOT, 'platform-subscription-service'),
};

/** The one event in the platform Audit must never receive. */
const NEVER_CONSUMED = new Set([
  'notification.message.send',
  // Permission codes of Platform Subscription, which read like two-part event types but are not events.
  'subscription.read',
  'subscription.manage',
]);

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((f) => {
    if (f === 'node_modules' || f === 'dist' || f === 'target' || f === 'test' || f === 'tests') return [];
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(f) ? [p] : [];
  });
}

describe('catalogue coverage', () => {
  it('maps every event type 001 routes to Audit', () => {
    const path = join(SPECS_DIR, '001-microservices-architecture', 'contracts', 'events.md');
    expect(existsSync(path)).toBe(true);
    const routed = readFileSync(path, 'utf8')
      .split('\n')
      .filter((line) => /^\| `[a-z]+\.[A-Za-z.]+` \|/.test(line) && /\bAudit\b/.test(line.split('|').slice(3).join('|')))
      .map((line) => /`([^`]+)`/.exec(line)![1]);
    expect(routed.length).toBeGreaterThan(30);
    expect(routed.filter((t) => !(t in CATALOGUE))).toEqual([]);
  });

  it.each(Object.entries(REPOS))('maps every event type %s publishes', (producer, repo) => {
    expect(existsSync(repo)).toBe(true);
    // Platform Subscription's events have two parts (`subscription.activated`), the others three.
    const shape = producer === 'subscription' ? '[A-Za-z]+' : '[A-Za-z]+\\.[A-Za-z]+';
    const pattern = new RegExp(`["'](${producer}\\.${shape})["']`, 'g');
    const published = new Set<string>();
    for (const file of files(join(repo, 'src'), /\.(ts|java)$/)) {
      for (const [, type] of readFileSync(file, 'utf8').matchAll(pattern)) published.add(type);
    }
    expect(published.size).toBeGreaterThan(0);
    expect([...published].filter((t) => !NEVER_CONSUMED.has(t) && !(t in CATALOGUE))).toEqual([]);
  });
});

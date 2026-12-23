# Virtue Audit Service

Each gym's trail of what happened, who did it and when: one immutable record per action, made from the
event the acting service already publishes. It calls no service and takes part in no producer's
transaction, so nothing in the platform waits for it.

Specification: `specs/006-audit-service` in the Virtue SaaS repository: `spec.md`, `plan.md`,
`research.md` (R-201 to R-212), `data-model.md`, `contracts/`, `quickstart.md`.

## Architecture

NestJS 11 on Node 24 · PostgreSQL through TypeORM 1.1 (own `DataSource`, no `@nestjs/typeorm`) · RabbitMQ through
`amqplib` · `jose` for C21 tokens · `@nestjs/config` and `class-validator` · `@nestjs/terminus` · `prom-client`.

| Port | Surface |
|---|---|
| `8085` | `GET /internal/v1/activity` - C17, for Reporting only, with a C21 service token |
| `8185` | `/health/live`, `/health/ready` (own database and next month's partition), `/metrics` |

No operator port: nothing here is written by an operator.

What a client does online is recorded with the client as its author, and what the payment part announces with
Virtue as its author (017): neither has a staff member.

```text
src/
  main.ts, app.ts       core, then the two listeners (as 004's R-014)
  core.module.ts        observability, database, partitions, messaging, recording - built once
  recording/            the consumer, envelope rules, the catalogue (event -> record), the one write
  activity/             C17: query DTO, cursor, keyset read - 8085 only
  messaging/            the broker connection, the activity queue, its four bindings, the dead-letter path
  partitions/           monthly partition maintenance
  database/             TenantTransaction (run/system), the TypeORM data source, migrations: 001 roles,
                        002 activity_logs (partitions, RLS, immutability triggers)
  health/  observability/  common/  config/
openapi/audit.yaml      C17; tests/contract/openapi-conformance.spec.ts holds the code to it
```

## What this service must never have

1. **A path that changes or removes a record.** The application role holds `INSERT` and `SELECT`
   only; triggers refuse `UPDATE`, `DELETE` and `TRUNCATE` to the owner too, on every partition.
   `tests/immutability/` and `tests/architecture/no-write-paths.spec.ts`.
2. **A binding that reaches `message.send`.** The `notification` exchange also carries Auth's
   delivery requests, which hold capabilities. Audit binds `notification.message.#` and nothing
   wider. `tests/contract/bindings.spec.ts`.
3. **A payload field outside a type's allowlist.** `src/recording/catalogue.ts` reads only the fields
   a type's template names. `tests/secrets/allowlist.spec.ts` salts every type.
4. **`BYPASSRLS`, a connection, data source or repository obtained outside `TenantTransaction`, a cache.**
   `tests/isolation/`, `tests/architecture/db-access.spec.ts`, ESLint.

## Reasons the code does not show

The code carries no comments (constitution, Principle X). What a change here could break without noticing:

- **Logs keep an allowlist of fields.** Anything not on the list is dropped, and the logger is given identifiers, never an event. A failed health check or a wrong setting is reported without its value: a driver error can name hosts and roles.
- **Metrics carry no tenant label.** Tenant identity is in logs and traces; a label would create a series per gym.
- **Readiness does not include the broker.** The activity query needs only the database, and recording resumes on reconnection.
- **The secrets suite runs first** (`tests/sequencer.js`), so its failure is never lost in the output.

## Local development

```bash
pnpm install
docker compose up -d          # PostgreSQL on 5436, RabbitMQ on 5672
cp .env.example .env
pnpm migrate
pnpm start:dev
```

`pnpm migrate` runs the TypeORM migrations in `src/database/migrations/` as the owner, each carrying
its SQL file from `sql/` unchanged; history is TypeORM's `migrations` table.

Running with the other services: Virtue SaaS `platform/README.md`. A C17 token until Reporting exists:
`AUTH_SIGNING_KEYS_DIR=<auth keys> pnpm dev:token`.

### Tests

Testcontainers start PostgreSQL and RabbitMQ. On Windows with Docker Desktop that negotiation fails, so
point the tests at your own (use `127.0.0.1`, not `localhost`, which resolves to IPv6):

```bash
TEST_DB_URL=postgres://audit_owner:owner_password@127.0.0.1:55438/audit \
TEST_AMQP_URL=amqp://virtue:virtue@127.0.0.1:5672/audit-test pnpm test
```

The broker URL may name a vhost of a shared broker; the tests declare their own queue there. Never the
default vhost, which the running platform consumes; Virtue SaaS `platform/README.md` creates `audit-test`. The
coverage test reads 001's event catalogue and the Organization, People, Auth and Notification
repositories (`SPECS_DIR`, `ORGANIZATION_REPO`, `PEOPLE_REPO`, `AUTH_REPO`, `NOTIFICATION_REPO`;
default: siblings). A missing one fails the test, never skips it.

## Bounds

| Bound | Value | Requirement |
|---|---|---|
| An action in its trail | under 60 s in normal operation | SC-005 |
| A one-hour backlog | recorded within 10 minutes | SC-004 |
| C17 | under 2 s at 100,000 records per gym (48 ms measured at 1,000,000 in all) | SC-008 |
| Partitions | current month and two ahead, at start and daily | R-205 |
| An `occurredAt` in the future | more than 24 h ahead is set aside | R-207 |
| C17 page | 1-100, default 50 | contracts/activity-query.md |

Operations: [`docs/operations.md`](docs/operations.md). What the deployment must provide:
[`SECURITY.md`](SECURITY.md).

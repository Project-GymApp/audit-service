# Security notes

## Immutability has a limit, and it is the owner role

The application role cannot change a record: it holds `INSERT` and `SELECT` only. Triggers refuse
`UPDATE`, `DELETE` and `TRUNCATE` to the owner as well. But whoever holds the **owner** credential
can drop the triggers in a migration, and a superuser can disable them. That is a reviewed code change
or a privileged operator action, not something the service can do. The deployment must keep the owner
credential out of the running service (it uses it only to migrate) and restrict who holds it.
Tamper-evident records (hash chaining) were not built: no threat model in the platform names a
privileged insider (research, *Not built*).

## The `notification` exchange carries capabilities

Auth's delivery requests travel on `notification` with routing key `message.send`; each holds a
capability that sets a staff member's password. This service binds that exchange with
`notification.message.#` only, so those messages never reach it. A wider binding - including `#` - would
put capabilities in this service's queue, and through FR-011's recording of unknown types, into the
trail. `tests/contract/bindings.spec.ts` fails on any change to the bindings.

## Records hold display names

A record's description may contain a client's or employee's display name, as the event carried it
(001 FR-136). No contact detail, document number, secret or changed value is ever recorded
(`tests/secrets/allowlist.spec.ts`). The trail is readable only by Reporting, with a C21 service
token, and only for the gym it names.

## Set-aside events are kept whole

`audit.activity.dlq` holds malformed events byte-for-byte, so an operator can see what a producer sent.
A malformed event could contain anything a producer put in it. Treat broker access as a security
boundary (Constitution, open decision 12).

## Partition creation is a definer function

`ensure_activity_partition` runs with the owner's rights so the running service can create next month
without holding DDL rights. It creates monthly partitions of `activity_logs` and nothing else; its
`search_path` is pinned and only `audit_app` may execute it.

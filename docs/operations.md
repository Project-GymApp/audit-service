# Audit Service - operations

## Is the trail keeping up?

`audit_recording_lag_seconds{producer}` is `recorded_at - occurred_at` of the latest record from that
producer. Under normal operation it stays under a minute (SC-005). After an outage it is large and
falls as the backlog drains; a value that stays large means recording is stuck - check
`/health/ready` and the logs for `recording paused`.

`audit_events_recorded_total{producer,type}` and `audit_events_duplicate_total{producer}` show volume
and redeliveries. Duplicates are normal after a producer or broker restart.

## Events set aside

An event that breaks an envelope rule (contracts/consumed-events.md) is never recorded. It is
republished, byte-for-byte, to `audit.activity.dlq` with header `x-audit-reason`, and
`audit_events_set_aside_total{reason}` counts it. Alert on any increase: a set-aside event is an
action missing from a gym's trail.

| Reason | Usually means |
|---|---|
| `tenant`, `actor`, `event-id`, `occurred-at`, `event-type` | A producer is publishing a malformed envelope - fix the producer |
| `entity-id` | A producer's payload lacks the identifier the catalogue expects |
| `not-json` | Something other than a Virtue service published to a producer's exchange |
| `store` | The database refused the row as malformed - a catalogue or schema defect here |

To inspect, use the broker's management UI (Queues -> `audit.activity.dlq` -> Get messages); the
header names the rule, the body is the original. To **re-drive** after the producer or this service
is fixed, move the messages back to the producer's exchange with the management UI's *Move messages*
(shovel) or by republishing each body with its original routing key. Recording is idempotent, so a
message re-driven twice is still one record.

`audit_events_unrecognised_total{type}` counts events recorded generically because their type is not
in the catalogue yet (FR-011). Add the type to `src/recording/catalogue.ts` and
`contracts/consumed-events.md`; records already written keep their generic description.

## Outages

- **This service down**: events wait in `audit.activity`; nothing is lost. On start, the backlog is
  recorded with its original times.
- **Its database down**: recording pauses with backoff (1 s doubling to 30 s), nothing is set aside,
  and it resumes by itself. `/health/ready` is down meanwhile; C17 answers 500.
- **The broker down**: the service stays ready and serves C17; recording resumes on reconnection.

## Partitions

`activity_logs` is partitioned by calendar month (UTC). The service creates the current month and the
next two at start and once a day (`PARTITION_MAINTENANCE_INTERVAL_MS`), through
`ensure_activity_partition`. `/health/ready` fails when next month's partition is missing - that is
the signal to look before anything breaks. Nothing detaches or drops a partition: retention is an open
decision (Constitution, open decision 21), and the table refuses deletion.

## The trail starts at first deployment

Events published before `audit.activity` first existed were never routed to it. They are not
recoverable here, and reading another service's datastore to reconstruct them is forbidden (001
FR-002).

-- The trail (data-model.md). One table, monthly partitions, row-level
-- security, insert-and-select only, and triggers that refuse every change.

CREATE TABLE activity_logs (
    id            uuid         NOT NULL,
    tenant_id     uuid         NOT NULL,
    event_id      uuid         NOT NULL,
    producer      varchar(40)  NOT NULL,
    action        varchar(100) NOT NULL,
    actor_type    varchar(6)   NOT NULL,
    staff_id      uuid,
    entity_type   varchar(30)  NOT NULL,
    entity_id     uuid,
    related_type  varchar(30),
    related_id    uuid,
    description   text         NOT NULL,
    recognised    boolean      NOT NULL,
    occurred_at   timestamptz  NOT NULL,
    recorded_at   timestamptz  NOT NULL DEFAULT now(),
    -- A partitioned table's keys must contain the partition key (research R-204).
    PRIMARY KEY (id, occurred_at),
    CONSTRAINT activity_logs_actor_type CHECK (actor_type IN ('STAFF', 'SYSTEM')),
    -- A staff action names its staff member; a system action names none (FR-007).
    CONSTRAINT activity_logs_actor CHECK ((actor_type = 'STAFF') = (staff_id IS NOT NULL)),
    CONSTRAINT activity_logs_related CHECK ((related_type IS NULL) = (related_id IS NULL)),
    -- Exactly one record per event (FR-012).
    CONSTRAINT activity_logs_once UNIQUE (tenant_id, event_id, occurred_at)
) PARTITION BY RANGE (occurred_at);

CREATE INDEX activity_logs_recent  ON activity_logs (tenant_id, occurred_at DESC, id DESC);
CREATE INDEX activity_logs_entity  ON activity_logs (tenant_id, entity_type, entity_id, occurred_at DESC);
CREATE INDEX activity_logs_related ON activity_logs (tenant_id, related_type, related_id, occurred_at DESC);
CREATE INDEX activity_logs_staff   ON activity_logs (tenant_id, staff_id, occurred_at DESC);

-- Isolation (research R-203): unset tenant compares as null, so nothing is
-- visible or insertable - fails closed. Queried only through the parent: the
-- application role holds no privilege on any partition.
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON activity_logs
    USING      (tenant_id = NULLIF(current_setting('virtue.tenant_id', true), '')::uuid)
    WITH CHECK (tenant_id = NULLIF(current_setting('virtue.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT ON activity_logs TO audit_app;

-- Immutability (research R-202). Grants bind audit_app; these bind the owner too.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'activity records are immutable';
END
$$;

-- Row triggers on a partitioned table are cloned onto every partition.
CREATE TRIGGER activity_logs_immutable
    BEFORE UPDATE OR DELETE ON activity_logs
    FOR EACH ROW EXECUTE FUNCTION refuse_change();

-- Statement triggers are not: each partition gets its own in ensure_activity_partition.
CREATE TRIGGER activity_logs_no_truncate
    BEFORE TRUNCATE ON activity_logs
    FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- Monthly partitions (research R-205), UTC month boundaries, never a default
-- partition. Owned by the owner and SECURITY DEFINER so the running service can
-- create next month without holding DDL rights; it creates and never detaches
-- or drops. search_path is pinned so the definer cannot be redirected.
CREATE FUNCTION ensure_activity_partition(month date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    first date := date_trunc('month', month)::date;
    name  text := format('activity_logs_%s', to_char(first, 'YYYY_MM'));
BEGIN
    IF to_regclass(name) IS NOT NULL THEN
        RETURN;
    END IF;
    EXECUTE format(
        'CREATE TABLE %I PARTITION OF activity_logs FOR VALUES FROM (%L) TO (%L)',
        name,
        to_char(first, 'YYYY-MM-DD') || ' 00:00:00+00',
        to_char((first + interval '1 month')::date, 'YYYY-MM-DD') || ' 00:00:00+00');
    EXECUTE format(
        'CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION refuse_change()',
        name || '_no_truncate', name);
END
$$;

REVOKE ALL ON FUNCTION ensure_activity_partition(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ensure_activity_partition(date) TO audit_app;

SELECT ensure_activity_partition((now() AT TIME ZONE 'UTC')::date);
SELECT ensure_activity_partition(((now() AT TIME ZONE 'UTC') + interval '1 month')::date);
SELECT ensure_activity_partition(((now() AT TIME ZONE 'UTC') + interval '2 months')::date);

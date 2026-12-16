-- 013 R-915: a client acting on their own record (their phone, their email).
-- Like the system, a client actor names no staff member; the client is the record's subject.
ALTER TABLE activity_logs DROP CONSTRAINT activity_logs_actor_type;
ALTER TABLE activity_logs ADD CONSTRAINT activity_logs_actor_type CHECK (actor_type IN ('STAFF', 'SYSTEM', 'CLIENT'));

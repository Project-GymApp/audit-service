-- 015 R-1121: someone at Virtue acting on a gym, for example suspending it.
-- Like the system, it names no staff member; who it was is Virtue's own record, never the gym's.
ALTER TABLE activity_logs DROP CONSTRAINT activity_logs_actor_type;
ALTER TABLE activity_logs ADD CONSTRAINT activity_logs_actor_type CHECK (actor_type IN ('STAFF', 'SYSTEM', 'CLIENT', 'VIRTUE'));

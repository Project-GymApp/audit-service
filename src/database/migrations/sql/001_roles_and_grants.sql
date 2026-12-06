-- The restricted application role (data-model.md, *Grants and immutability*).
--
-- Row-level security is only unbypassable when the connecting role is not the
-- table owner, not a superuser, and holds no BYPASSRLS. Granting BYPASSRLS to
-- this role would silently remove every isolation guarantee and break no
-- functional test; tests/isolation/database-role.spec.ts asserts its absence.
--
-- Unlike every other Virtue service, there are no default privileges here:
-- this role is granted INSERT and SELECT on activity_logs by name, in 002, and
-- nothing else, ever. A record cannot be changed by a role that cannot change.
--
-- The password arrives as the session setting virtue.app_password, set by the
-- migration runner with a bound parameter. It never appears in this file.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'audit_app') THEN
        EXECUTE format('CREATE ROLE audit_app LOGIN PASSWORD %L', current_setting('virtue.app_password'));
    ELSE
        EXECUTE format('ALTER ROLE audit_app LOGIN PASSWORD %L', current_setting('virtue.app_password'));
    END IF;
END
$$;

ALTER ROLE audit_app NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

DO $$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO audit_app', current_database());
END
$$;

GRANT USAGE ON SCHEMA public TO audit_app;

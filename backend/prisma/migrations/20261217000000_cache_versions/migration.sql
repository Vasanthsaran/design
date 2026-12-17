CREATE TABLE "CacheVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY,
    "public" UUID NOT NULL,
    "admin" UUID NOT NULL
);

INSERT INTO "CacheVersion" VALUES (1, gen_random_uuid(), gen_random_uuid());

-- Invalidate within the writing transaction, including changes from maintenance scripts.
CREATE FUNCTION invalidate_cache_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_ARGV[0] = 'public' THEN
        EXECUTE format('UPDATE %I."CacheVersion" SET "public" = gen_random_uuid(), "admin" = gen_random_uuid() WHERE "id" = 1', TG_TABLE_SCHEMA);
    ELSE
        EXECUTE format('UPDATE %I."CacheVersion" SET "admin" = gen_random_uuid() WHERE "id" = 1', TG_TABLE_SCHEMA);
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "Service"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "ServiceMedia"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "Project"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "ProjectMedia"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "ProjectService"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "MediaAsset"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "BusinessSettings"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('public');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "Enquiry"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('admin');
CREATE TRIGGER invalidate_cache AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "AdminActivity"
    FOR EACH STATEMENT EXECUTE FUNCTION invalidate_cache_version('admin');

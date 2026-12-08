-- Executed by the official postgres image on the first initialisation of an
-- empty data volume. Creates the dedicated integration-test database next to
-- the development database created through POSTGRES_DB.
CREATE DATABASE freezzle_test OWNER freezzle;

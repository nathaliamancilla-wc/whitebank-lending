-- Runs once, when the Postgres volume is first created.
-- An existing volume skips it: run `docker compose down -v` to recreate.
-- The e2e global setup also creates this database if it is missing.
CREATE DATABASE whitebank_lending_test OWNER whitebank;

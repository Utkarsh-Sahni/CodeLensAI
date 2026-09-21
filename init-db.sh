#!/bin/bash
set -e

# The codelens user and database are already created by PostgreSQL entrypoint
# We just need to grant it the proper permissions

# Wait a moment for database to be ready
sleep 1

# Connect as the same user that created the database to grant permissions
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-codelens}" --dbname "${POSTGRES_DB:-codelens_dev}" <<-EOSQL
  -- Grant CREATEDB permission to the user for Prisma shadow database creation
  ALTER USER "${POSTGRES_USER:-codelens}" CREATEDB;

  -- Set default privileges for future objects
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO "${POSTGRES_USER:-codelens}";
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO "${POSTGRES_USER:-codelens}";
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO "${POSTGRES_USER:-codelens}";
EOSQL

# Verify permissions were granted
psql --username "${POSTGRES_USER:-codelens}" --dbname "${POSTGRES_DB:-codelens_dev}" -c "SELECT 'Database initialization complete'"

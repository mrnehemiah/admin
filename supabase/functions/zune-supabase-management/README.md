# ZUNE Supabase Management — backend setup

This Edge Function is a protected, read-only management gateway for the ZUNE Admin workspace.

## Required Edge Function secret

Create a **scoped Supabase Personal Access Token** for project `rpkogiieegqgxqbzwxwo` and add it to Supabase Edge Function Secrets as:

`ZUNE_SUPABASE_MANAGEMENT_TOKEN`

Grant only read access to the project resources used by the workspace:
- Project Settings: Read
- Database: Read
- Edge Functions: Read
- Secrets: Read (the function returns names and timestamps only; never values)
- Logs: Read
- Advisors: Read
- API Keys: Read, if available in the token scope selector

Prefer a project-scoped token. Do not use a broad classic token if a scoped token is available.

The function also uses the project's existing Supabase Edge Function environment variables for authentication and Storage administration. It validates the caller's JWT and active `profiles.role = admin` before returning any project data.

## Included operations

- Project overview and service health
- Database table metadata and RLS policy inspection through the Management API read-only SQL endpoint
- Read-only SELECT/WITH SQL explorer
- Auth user inventory and Storage bucket inventory
- Edge Function inventory, security advisor, secret names, API key metadata, and project logs

No SQL writes, schema changes, RLS changes, secrets values, API key values, project setting mutations, function deployments, or user mutations are exposed by this first release. Those operations need separate scoped write permissions, explicit UI confirmation, and audit enforcement before they can be enabled.

## Deployment

Deploy the Edge Function only after the scoped PAT secret is configured. Do not commit PATs, service-role keys, database passwords, or other secrets to GitHub.

# Workspace Rules

1. **Never Run `git push`**: Never execute `git push` (or any command that pushes commits/tags/branches to a remote repository) under any circumstances.
2. **Preserve Working Functionality**: Do not touch, refactor, or break existing working functionality. Any already-working features, endpoints, or UI flows must remain intact and functional.
3. **Database Sync (`alter` Only, No Data Loss)**: In the backend, always use safe `alter` sync (e.g., `sync({ alter: true })` or non-destructive `ALTER TABLE` migrations) when adding new fields or updating schemas. Never use `force: true`, `DROP TABLE`, or destructive resets that could cause data loss.

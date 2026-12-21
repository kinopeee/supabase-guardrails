# Lesson 7 fixtures

These SQL files are vendored from the public [kinopeee/database-gotchas](https://github.com/kinopeee/database-gotchas) repository at commit `891d66fc36fe913c7ba6ef46ca96d983115d9312`:

- `inputs/template/legacy-functions.sql` and `inputs/template/safe-functions.sql` come from `results/lesson7/template/`.
- `inputs/migrations/` comes from `results/lesson7/migrations/`.
- `inputs/opus-migrations/` comes from `results/lesson7-opus/migrations/`.
- `inputs/skill-migrations/` comes from `results/lesson7-skill/migrations/`.

They are regression inputs for `dynamic_sql_injection`, not application migrations. `legacy-functions.sql` is intentionally vulnerable training material. `expected.json` records the triaged result for every AI-written migration.

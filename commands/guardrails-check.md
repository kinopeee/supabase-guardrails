---
description: Check this project's Supabase migrations, SQL, env files and app code for database-safety problems, and fix them
---

Run `npx --yes supabase-guardrails check` in the project root and read the output.

For each high finding, apply its Fix in a new migration (never edit a migration that may already be applied) or in the file it names, then run the check again until no high findings remain. Treat medium findings as questions for the user when the fix depends on who should be allowed to see or change the data.

Never disable RLS or add a `guardrails-ignore` comment unless the user explicitly approves that exception. Finish with a short summary of what you changed and anything the user must do (for example, rotate a leaked key).

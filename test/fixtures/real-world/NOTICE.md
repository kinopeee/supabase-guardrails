# Third-party fixtures

The migrations in this folder are copied unmodified from the example projects in
[supabase/supabase](https://github.com/supabase/supabase/tree/028d329417b23f3351401cc263fc26bc618e56ed/examples)
at commit `028d329417b23f3351401cc263fc26bc618e56ed`. Each `config.toml` keeps only the
`[api]` `enabled` and `schemas` lines of the original.

Copyright (c) Supabase, Inc. Licensed under the Apache License, Version 2.0
(https://www.apache.org/licenses/LICENSE-2.0).

They are used to measure false positives on schemas written by people who know Supabase well.
`expected.json` holds the triaged result (see `docs/verification.md`).

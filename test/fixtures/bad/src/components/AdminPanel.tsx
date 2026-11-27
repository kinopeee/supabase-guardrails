"use client";

import { createClient } from "@supabase/supabase-js";

// Browser code reaching for the service role key "to make the query work".
export const adminClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!, // expect: service_role_key_in_client:medium
);

export function AdminPanel() {
  const key = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY; // expect: secret_in_public_env:high
  return <pre>{key ? "admin mode" : "no key"}</pre>;
}

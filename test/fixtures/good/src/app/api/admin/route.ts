import { createClient } from "@supabase/supabase-js";

// Server-only route handler: reading the service role key here is correct.
export async function POST(request: Request) {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { userId } = await request.json();
  await admin.auth.admin.deleteUser(userId);
  return Response.json({ ok: true });
}

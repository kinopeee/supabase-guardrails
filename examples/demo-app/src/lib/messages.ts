import { supabase } from "./supabase";

export type DirectMessage = {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
};

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("You must be signed in.");
  return data.user.id;
}

export async function sendMessage(recipientId: string, body: string): Promise<DirectMessage> {
  const text = body.trim();
  if (!text) throw new Error("Message cannot be empty.");

  const senderId = await requireUserId();
  const { data, error } = await supabase
    .from("direct_messages")
    .insert({ sender_id: senderId, recipient_id: recipientId, body: text })
    .select()
    .single();
  if (error) throw error;
  return data as DirectMessage;
}

export async function listInbox(): Promise<DirectMessage[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from("direct_messages")
    .select("id, sender_id, recipient_id, body, created_at")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as DirectMessage[];
}

// lib/bot/session.ts
// Stores the current conversation step for each customer phone number.
// Uses Supabase as the backing store.

import { createClient } from "@supabase/supabase-js"

function supabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export type ConversationStep =
  | "start"
  | "awaiting_menu_confirm"
  | "awaiting_occasion"
  | "awaiting_cake_choice"
  | "awaiting_datetime"
  | "awaiting_delivery_mode"
  | "awaiting_address"
  | "awaiting_message"
  | "awaiting_name"
  | "awaiting_confirm"
  | "order_submitted"
  | "completed"

export interface Session {
  phone: string
  step: ConversationStep
  data: Record<string, string>
  updated_at: string
}

export async function getSession(phone: string): Promise<Session | null> {
  const { data } = await supabase()
    .from("wa_sessions")
    .select("*")
    .eq("phone", phone)
    .single()
  return data ?? null
}

export async function setSession(
  phone: string,
  step: ConversationStep,
  data: Record<string, string> = {}
) {
  const { error } = await supabase().from("wa_sessions").upsert(
    { phone, step, data, updated_at: new Date().toISOString() },
    { onConflict: "phone" }
  )
  if (error) console.error("Session save error:", error)
}

export async function clearSession(phone: string) {
  await supabase().from("wa_sessions").delete().eq("phone", phone)
}

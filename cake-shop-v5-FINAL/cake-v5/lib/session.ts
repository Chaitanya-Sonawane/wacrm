// lib/session.ts
// Supabase-backed conversation session per customer phone number.

import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// ALL valid step names — must match exactly what flow-engine uses
export type ConversationStep =
  | "FRESH"               // brand new customer — no session yet
  | "WELCOMED"            // welcome message sent, waiting for 1/2/3
  | "MENU_SHOWN"          // menu sent, customer browsing
  | "ASK_OCCASION"        // asking what the occasion is
  | "ASK_CAKE"            // asking which cake + size
  | "ASK_DATETIME"        // asking delivery date/time
  | "ASK_MODE"            // asking pickup or delivery
  | "ASK_ADDRESS"         // asking delivery address
  | "ASK_MSG"             // asking cake message text
  | "ASK_NAME"            // asking customer name
  | "CONFIRM"             // showing summary, waiting for CONFIRM/EDIT
  | "SUBMITTED"           // order saved, bill being generated

export interface Session {
  phone:      string
  step:       ConversationStep
  data:       Record<string, string>
  updated_at: string
}

export async function getSession(phone: string): Promise<Session | null> {
  const { data } = await supabase
    .from("wa_sessions")
    .select("*")
    .eq("phone", phone)
    .maybeSingle()        // maybeSingle never throws on 0 rows
  return data ?? null
}

export async function setSession(
  phone:  string,
  step:   ConversationStep,
  data:   Record<string, string> = {}
) {
  const { error } = await supabase.from("wa_sessions").upsert(
    { phone, step, data, updated_at: new Date().toISOString() },
    { onConflict: "phone" }
  )
  if (error) console.error("Session save error:", error)
}

export async function patchSession(
  phone: string,
  patch: Partial<{ step: ConversationStep; data: Record<string, string> }>
) {
  const current = await getSession(phone)
  await setSession(
    phone,
    patch.step   ?? current?.step ?? "FRESH",
    patch.data   ?? current?.data ?? {}
  )
}

export async function clearSession(phone: string) {
  await supabase.from("wa_sessions").delete().eq("phone", phone)
}

/*
  Run this SQL once in Supabase SQL Editor:

  CREATE TABLE IF NOT EXISTS wa_sessions (
    phone        TEXT PRIMARY KEY,
    step         TEXT NOT NULL DEFAULT 'FRESH',
    data         JSONB NOT NULL DEFAULT '{}',
    updated_at   TIMESTAMPTZ DEFAULT NOW()
  );
*/

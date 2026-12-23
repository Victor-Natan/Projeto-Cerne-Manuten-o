"use server";

import type { ActionState } from "@/lib/action-state";
import { requireStaff } from "@/lib/auth";
import { isValidPushEndpoint } from "@/lib/web-push";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function savePushSubscriptionAction(
  input: unknown,
): Promise<ActionState> {
  const { supabase, user } = await requireStaff();
  if (!isRecord(input) || !isRecord(input.keys)) {
    return { error: "A inscrição de notificações é inválida." };
  }

  const endpoint = input.endpoint;
  const p256dh = input.keys.p256dh;
  const auth = input.keys.auth;
  if (
    typeof endpoint !== "string" ||
    !isValidPushEndpoint(endpoint) ||
    typeof p256dh !== "string" ||
    !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) ||
    typeof auth !== "string" ||
    !/^[A-Za-z0-9_-]{16,32}$/.test(auth)
  ) {
    return { error: "A inscrição de notificações é inválida." };
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      profile_id: user.id,
      endpoint,
      keys: { p256dh, auth },
    },
    { onConflict: "endpoint" },
  );

  if (error) {
    console.error("Failed to save a Web Push subscription.", error);
    return { error: "Não foi possível ativar as notificações neste aparelho." };
  }

  return { success: "Notificações ativadas neste aparelho." };
}

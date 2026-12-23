"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireSupervisor } from "@/lib/auth";

function readInteger(formData: FormData, key: string) {
  const value = formData.get(key);
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    return null;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export async function saveRequestRateLimitAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase } = await requireSupervisor();
  const count = readInteger(formData, "count");
  const windowMinutes = readInteger(formData, "window_minutes");

  if (count === null || count < 1 || count > 100) {
    return { error: "O limite deve ficar entre 1 e 100 envios." };
  }
  if (windowMinutes === null || windowMinutes < 1 || windowMinutes > 1440) {
    return { error: "O período deve ficar entre 1 e 1440 minutos." };
  }

  const { error } = await supabase.from("settings").upsert(
    [
      { key: "request_rate_limit_count", value: String(count) },
      {
        key: "request_rate_limit_window_seconds",
        value: String(windowMinutes * 60),
      },
    ],
    { onConflict: "key" },
  );

  if (error) {
    console.error("Failed to update the public request rate limit.", error);
    return { error: "Não foi possível salvar o limite de envios." };
  }

  revalidatePath("/painel/cadastros/limite-envios");
  return { success: "Limite de envios atualizado." };
}

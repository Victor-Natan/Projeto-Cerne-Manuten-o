"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { createAdminClient } from "@/lib/supabase/admin";

const trackingTokenPattern = /^[0-9a-f]{48}$/i;

export async function cancelRequestAction(
  trackingToken: string,
  _previousState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  void _previousState;
  void _formData;

  if (!trackingTokenPattern.test(trackingToken)) {
    return { error: "O link de acompanhamento não é válido." };
  }

  const admin = createAdminClient();
  const { data: cancelledRequest, error } = await admin
    .from("requests")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
    })
    .eq("tracking_token", trackingToken)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Failed to cancel a public request.", error);
    return { error: "Não foi possível cancelar a solicitação. Tente novamente." };
  }
  if (!cancelledRequest) {
    return {
      error:
        "A solicitação não pode mais ser cancelada porque já foi aceita ou não está pendente.",
    };
  }

  revalidatePath(`/acompanhar/${trackingToken}`);
  return { success: "Solicitação cancelada." };
}

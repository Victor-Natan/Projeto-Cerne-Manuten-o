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

export async function submitRequestFeedbackAction(
  trackingToken: string,
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void _previousState;

  if (!trackingTokenPattern.test(trackingToken)) {
    return { error: "O link de acompanhamento não é válido." };
  }

  const ratingValue = formData.get("rating");
  const reasonValue = formData.get("reason");
  const ratingText =
    typeof ratingValue === "string" ? ratingValue.trim().replace(",", ".") : "";
  const reason = typeof reasonValue === "string" ? reasonValue.trim() : "";

  if (!/^(?:[0-4](?:\.\d)?|5(?:\.0)?)$/.test(ratingText)) {
    return { error: "Informe uma nota de 0 a 5, com no máximo uma casa decimal." };
  }
  if (!reason || Array.from(reason).length > 1000) {
    return { error: "Informe o motivo da avaliação, com até 1000 caracteres." };
  }

  const admin = createAdminClient();
  const { data: requestId, error } = await admin.rpc("submit_request_feedback", {
    p_tracking_token: trackingToken,
    p_rating: Number(ratingText),
    p_reason: reason,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: "Este chamado já recebeu uma avaliação, que não pode ser alterada." };
    }
    console.error("Failed to submit request feedback.", error);
    return { error: "Não foi possível enviar a avaliação." };
  }
  if (!requestId) {
    return {
      error: "A avaliação só pode ser enviada depois que o chamado for concluído.",
    };
  }

  revalidatePath(`/acompanhar/${trackingToken}`);
  return { success: "Obrigado pela avaliação." };
}

"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import type { ActionState } from "@/lib/action-state";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyRequestCategory } from "@/lib/web-push";

const requestIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxPhotoBytes = 850 * 1024;

function transitionErrorMessage() {
  return "O chamado já mudou de status. Atualize a página e tente novamente.";
}

function revalidateRequestPages(requestId: string) {
  revalidatePath("/chamados");
  revalidatePath(`/chamados/${requestId}`);
}

export async function acceptRequestAction(
  requestId: string,
  _previousState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  void _previousState;
  void _formData;

  const { supabase } = await requireStaff();
  if (!requestIdPattern.test(requestId)) {
    return { error: "Chamado inválido." };
  }

  const { data: acceptedId, error } = await supabase.rpc("accept_request", {
    p_request_id: requestId,
  });

  if (error) {
    console.error("Failed to accept a request.", error);
    return { error: "Não foi possível aceitar o chamado." };
  }
  if (acceptedId !== requestId) {
    return {
      error: "O chamado já foi aceito por outra pessoa ou foi cancelado.",
    };
  }

  revalidateRequestPages(requestId);
  return { success: "Chamado aceito. A equipe responsável já foi definida." };
}

export async function markOnSiteAction(
  requestId: string,
  _previousState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  void _previousState;
  void _formData;

  const { supabase } = await requireStaff();
  if (!requestIdPattern.test(requestId)) {
    return { error: "Chamado inválido." };
  }

  const { data: updatedId, error } = await supabase.rpc("mark_on_site", {
    p_request_id: requestId,
  });

  if (error) {
    console.error("Failed to mark a request as on site.", error);
    return { error: "Não foi possível atualizar o chamado." };
  }
  if (updatedId !== requestId) {
    return { error: transitionErrorMessage() };
  }

  revalidateRequestPages(requestId);
  return { success: "Chegada ao local registrada." };
}

export async function releaseRequestAction(
  requestId: string,
  _previousState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  void _previousState;
  void _formData;

  const { supabase } = await requireStaff();
  if (!requestIdPattern.test(requestId)) {
    return { error: "Chamado inválido." };
  }

  const { data: releasedId, error } = await supabase.rpc("release_request", {
    p_request_id: requestId,
  });

  if (error) {
    console.error("Failed to release a request.", error);
    return { error: "Não foi possível liberar o chamado." };
  }
  if (releasedId !== requestId) {
    return { error: transitionErrorMessage() };
  }

  await notifyRequestCategory(requestId);
  revalidateRequestPages(requestId);
  return { success: "Chamado liberado e devolvido à fila de pendentes." };
}

export async function completeRequestAction(
  requestId: string,
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void _previousState;

  const { supabase, user } = await requireStaff();
  if (!requestIdPattern.test(requestId)) {
    return { error: "Chamado inválido." };
  }

  const descriptionValue = formData.get("description");
  const description =
    typeof descriptionValue === "string" ? descriptionValue.trim() : "";
  if (!description || description.length > 2000) {
    return { error: "Informe a descrição do resultado, com até 2000 caracteres." };
  }

  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return { error: "Anexe uma foto do resultado para finalizar o chamado." };
  }
  if (photo.size > maxPhotoBytes) {
    return {
      error: "A foto excede o limite de 850 KB. Reduza a imagem e tente novamente.",
    };
  }

  const { data: request, error: requestError } = await supabase
    .from("requests")
    .select("id, assigned_to, status")
    .eq("id", requestId)
    .maybeSingle();

  if (requestError) {
    console.error("Failed to verify ownership before request completion.", requestError);
    return { error: "Não foi possível verificar o responsável pelo chamado." };
  }
  if (
    !request ||
    request.assigned_to !== user.id ||
    (request.status !== "accepted" && request.status !== "on_site")
  ) {
    return {
      error: "Somente o responsável pode finalizar um chamado em andamento.",
    };
  }

  const photoBytes = Buffer.from(await photo.arrayBuffer());
  const detectedType = await fileTypeFromBuffer(photoBytes);
  if (detectedType?.mime !== "image/jpeg") {
    return {
      error: "O arquivo enviado não é uma imagem JPEG válida. Selecione uma foto.",
    };
  }

  const photoPath = `resultados/${requestId}/${randomUUID()}.jpg`;
  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage
    .from("request-photos")
    .upload(photoPath, photoBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });

  if (uploadError) {
    console.error("Failed to upload a request result photo.", uploadError);
    return { error: "Não foi possível enviar a foto do resultado." };
  }

  const { data: completedId, error: completionError } = await supabase.rpc(
    "complete_request",
    {
      p_request_id: requestId,
      p_result_description: description,
      p_result_photo_path: photoPath,
    },
  );

  if (completionError) {
    console.error("Failed to complete a request.", completionError);
    const { error: cleanupError } = await admin.storage
      .from("request-photos")
      .remove([photoPath]);
    if (cleanupError) {
      console.error("Failed to remove a result photo after completion failed.", cleanupError);
    }
    return { error: "Não foi possível finalizar o chamado." };
  }
  if (completedId !== requestId) {
    const { error: cleanupError } = await admin.storage
      .from("request-photos")
      .remove([photoPath]);
    if (cleanupError) {
      console.error("Failed to remove an unclaimed result photo.", cleanupError);
    }
    return { error: transitionErrorMessage() };
  }

  revalidateRequestPages(requestId);
  return { success: "Chamado finalizado." };
}

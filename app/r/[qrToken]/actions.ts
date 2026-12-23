"use server";

import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { fileTypeFromBuffer } from "file-type";
import type { ActionState } from "@/lib/action-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyRequestCategory } from "@/lib/web-push";

const maxPhotoBytes = 850 * 1024;
const qrTokenPattern = /^[0-9a-f]{48}$/i;
const categories = ["cleaning", "maintenance"] as const;

function readText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function getIpHash(): Promise<string | null> {
  const requestHeaders = await headers();
  const forwardedIp = requestHeaders
    .get("x-forwarded-for")
    ?.split(",", 1)[0]
    ?.trim();
  const rawIp = requestHeaders.get("x-real-ip")?.trim() || forwardedIp;
  const clientIp =
    rawIp || (process.env.NODE_ENV !== "production" ? "127.0.0.1" : null);

  if (!clientIp || isIP(clientIp) === 0) {
    return null;
  }

  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("SUPABASE_SECRET_KEY is required to anonymize request IPs.");
  }

  return createHmac("sha256", secretKey).update(clientIp).digest("hex");
}

async function removeUploadedPhoto(
  admin: ReturnType<typeof createAdminClient>,
  path: string,
) {
  const { error } = await admin.storage.from("request-photos").remove([path]);
  if (error) {
    console.error("Failed to remove an orphaned request photo.", error);
  }
}

export async function submitRequestAction(
  qrToken: string,
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!qrTokenPattern.test(qrToken)) {
    return { error: "Este QR Code não é válido." };
  }

  const admin = createAdminClient();
  const { data: location, error: locationError } = await admin
    .from("locations")
    .select("id, active, unit_id")
    .eq("qr_token", qrToken)
    .maybeSingle();

  if (locationError) {
    console.error("Failed to validate a request QR token.", locationError);
    return { error: "Não foi possível verificar este local. Tente novamente." };
  }
  if (!location?.active) {
    return { error: "Este local não está disponível para novas solicitações." };
  }

  const { data: unit, error: unitError } = await admin
    .from("units")
    .select("active")
    .eq("id", location.unit_id)
    .maybeSingle();

  if (unitError) {
    console.error("Failed to validate the request location's unit.", unitError);
    return { error: "Não foi possível verificar este local. Tente novamente." };
  }
  if (!unit?.active) {
    return { error: "Este local não está disponível para novas solicitações." };
  }

  const ipHash = await getIpHash();
  if (!ipHash) {
    return {
      error:
        "Não foi possível identificar a rede desta solicitação. Tente novamente mais tarde.",
    };
  }

  const { data: rateLimitResult, error: rateLimitError } = await admin.rpc(
    "consume_request_submission_attempt",
    {
      p_location_id: location.id,
      p_ip_hash: ipHash,
    },
  );

  if (rateLimitError) {
    console.error("Failed to check the public request rate limit.", rateLimitError);
    return { error: "Não foi possível verificar o limite de envios. Tente novamente." };
  }
  if (rateLimitResult === "limited") {
    return {
      error:
        "Este local recebeu muitas solicitações da mesma rede. Aguarde antes de tentar novamente.",
    };
  }
  if (rateLimitResult !== "allowed") {
    return { error: "Este local não está disponível para novas solicitações." };
  }

  const category = readText(formData, "category");
  const description = readText(formData, "description");
  const photo = formData.get("photo");

  if (!categories.some((allowedCategory) => allowedCategory === category)) {
    return { error: "Selecione uma categoria válida." };
  }
  if (!description || description.length > 2000) {
    return { error: "Descreva a solicitação em até 2000 caracteres." };
  }
  if (!(photo instanceof File) || photo.size === 0) {
    return { error: "Anexe uma foto para enviar a solicitação." };
  }
  if (photo.size > maxPhotoBytes) {
    return {
      error: "A foto excede o limite de 850 KB. Reduza a imagem e tente novamente.",
    };
  }

  const photoBytes = Buffer.from(await photo.arrayBuffer());
  const detectedType = await fileTypeFromBuffer(photoBytes);
  if (detectedType?.mime !== "image/jpeg") {
    return {
      error: "O arquivo enviado não é uma imagem JPEG válida. Selecione uma foto.",
    };
  }

  const photoPath = `${location.id}/${randomUUID()}.jpg`;
  const { error: uploadError } = await admin.storage
    .from("request-photos")
    .upload(photoPath, photoBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });

  if (uploadError) {
    console.error("Failed to upload a request photo.", uploadError);
    return { error: "Não foi possível enviar a foto. Tente novamente." };
  }

  const { data: trackingToken, error: requestError } = await admin.rpc(
    "submit_public_request",
    {
      p_qr_token: qrToken,
      p_category: category,
      p_description: description,
      p_photo_path: photoPath,
    },
  );

  if (requestError) {
    console.error("Failed to create a public request.", requestError);
    await removeUploadedPhoto(admin, photoPath);
    return { error: "Não foi possível registrar a solicitação. Tente novamente." };
  }
  if (!trackingToken) {
    await removeUploadedPhoto(admin, photoPath);
    return {
      error: "Este local foi desativado antes do envio. Atualize a página e tente novamente.",
    };
  }

  try {
    const { data: createdRequest, error: createdRequestError } = await admin
      .from("requests")
      .select("id")
      .eq("tracking_token", trackingToken)
      .maybeSingle();

    if (createdRequestError) {
      console.error("Failed to load the new request for push notification.", createdRequestError);
    } else if (createdRequest) {
      await notifyRequestCategory(createdRequest.id);
    }
  } catch (error) {
    console.error("Failed to prepare push notification for the new request.", error);
  }

  redirect(`/acompanhar/${trackingToken}`);
}

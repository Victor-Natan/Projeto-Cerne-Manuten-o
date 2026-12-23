import QRCode from "qrcode";
import Image from "next/image";
import { Suspense } from "react";
import { PrintButton } from "@/app/painel/cadastros/locais/[id]/imprimir/print-button";
import { SupervisorShell } from "@/app/painel/supervisor-shell";
import { requireSupervisor } from "@/lib/auth";

export default function PrintLocationQrPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8">Preparando QR Code...</p>}>
      <PrintLocationQr params={params} />
    </Suspense>
  );
}

async function PrintLocationQr({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, { supabase, profile }] = await Promise.all([
    params,
    requireSupervisor(),
  ]);
  const { data: location, error } = await supabase
    .from("locations")
    .select("id, name, unit_id, qr_token")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Failed to load a location for QR printing.", error);
    throw new Error("Não foi possível carregar o QR Code.");
  }
  if (!location) {
    throw new Error("Local não encontrado.");
  }

  const { data: unit, error: unitError } = await supabase
    .from("units")
    .select("name")
    .eq("id", location.unit_id)
    .single();

  if (unitError) {
    console.error("Failed to load the unit for QR printing.", unitError);
    throw new Error("Não foi possível carregar a unidade do local.");
  }

  const baseUrl = process.env.APP_BASE_URL;
  if (!baseUrl) {
    throw new Error("APP_BASE_URL deve ser configurada para gerar QR Codes.");
  }

  let requestUrl: URL;
  try {
    requestUrl = new URL(`/r/${location.qr_token}`, baseUrl);
  } catch {
    throw new Error("APP_BASE_URL não contém uma URL válida.");
  }

  if (requestUrl.protocol !== "http:" && requestUrl.protocol !== "https:") {
    throw new Error("APP_BASE_URL deve usar HTTP ou HTTPS.");
  }

  const qrDataUrl = await QRCode.toDataURL(requestUrl.toString(), {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 360,
  });

  return (
    <SupervisorShell name={profile.name}>
      <section className="mx-auto max-w-xl rounded-lg border border-zinc-200 p-8 text-center print:border-0">
        <h1 className="text-2xl font-semibold">{unit.name}</h1>
        <p className="mt-1 text-lg">{location.name}</p>
        <Image
          src={qrDataUrl}
          alt={`QR Code para ${location.name}, ${unit.name}`}
          width={360}
          height={360}
          unoptimized
          className="mx-auto my-6 h-auto w-full max-w-[360px]"
        />
        <p className="mb-6 break-all text-sm text-zinc-600">{requestUrl.toString()}</p>
        <PrintButton />
      </section>
    </SupervisorShell>
  );
}

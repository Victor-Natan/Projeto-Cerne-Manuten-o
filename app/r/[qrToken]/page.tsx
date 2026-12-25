import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { submitRequestAction } from "@/app/r/[qrToken]/actions";
import { RequestForm } from "@/app/r/[qrToken]/request-form";
import { createAdminClient } from "@/lib/supabase/admin";

const qrTokenPattern = /^[0-9a-f]{48}$/i;

export default function PublicRequestPage({
  params,
}: {
  params: Promise<{ qrToken: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-center">Carregando local...</p>}>
      <PublicRequest params={params} />
    </Suspense>
  );
}

async function PublicRequest({
  params,
}: {
  params: Promise<{ qrToken: string }>;
}) {
  await io();
  const { qrToken } = await params;
  if (!qrTokenPattern.test(qrToken)) {
    notFound();
  }

  const admin = createAdminClient();
  const { data: location, error: locationError } = await admin
    .from("locations")
    .select("id, name, active, unit_id")
    .eq("qr_token", qrToken)
    .maybeSingle();

  if (locationError) {
    console.error("Failed to load a public request location.", locationError);
    throw new Error("Não foi possível carregar este local.");
  }
  if (!location?.active) {
    notFound();
  }

  const { data: unit, error: unitError } = await admin
    .from("units")
    .select("name, active")
    .eq("id", location.unit_id)
    .maybeSingle();

  if (unitError) {
    console.error("Failed to load the public request unit.", unitError);
    throw new Error("Não foi possível carregar este local.");
  }
  if (!unit?.active) {
    notFound();
  }

  const action = submitRequestAction.bind(null, qrToken);

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10">
      <section className="space-y-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <p className="text-sm font-medium text-blue-700">{unit.name}</p>
          <h1 className="mt-1 text-2xl font-semibold">{location.name}</h1>
          <p className="mt-3 text-sm text-zinc-600">
            Informe o que precisa de atenção e anexe uma foto.
          </p>
        </div>
        <RequestForm action={action} qrToken={qrToken} />
      </section>
    </main>
  );
}

import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  acceptRequestAction,
  completeRequestAction,
  markOnSiteAction,
  releaseRequestAction,
} from "@/app/chamados/actions";
import { CompleteRequestForm } from "@/app/chamados/[id]/complete-form";
import { RequestActionButton } from "@/app/chamados/request-action-button";
import { RefreshRequests } from "@/app/chamados/refresh-requests";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const requestIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const categoryLabels: Record<string, string> = {
  cleaning: "Limpeza",
  maintenance: "Manutenção",
};

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  accepted: "Aceito",
  on_site: "Equipe no local",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export default function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8">Carregando chamado...</p>}>
      <RequestDetail params={params} />
    </Suspense>
  );
}

async function RequestDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!requestIdPattern.test(id)) {
    notFound();
  }

  const { supabase, user, profile } = await requireStaff();
  const { data: request, error: requestError } = await supabase
    .from("requests")
    .select(
      "id, location_id, category, description, photo_path, status, assigned_to, result_description, result_photo_path",
    )
    .eq("id", id)
    .maybeSingle();

  if (requestError) {
    console.error("Failed to load an authorized request.", requestError);
    throw new Error("Não foi possível carregar o chamado.");
  }
  if (!request) {
    return (
      <UnavailableRequest />
    );
  }

  const admin = createAdminClient();
  const { data: location, error: locationError } = await admin
    .from("locations")
    .select("name, unit_id")
    .eq("id", request.location_id)
    .maybeSingle();

  if (locationError) {
    console.error("Failed to load the location for an authorized request.", locationError);
    throw new Error("Não foi possível carregar o local.");
  }
  if (!location) {
    notFound();
  }

  const { data: unit, error: unitError } = await admin
    .from("units")
    .select("name")
    .eq("id", location.unit_id)
    .maybeSingle();

  if (unitError) {
    console.error("Failed to load the unit for an authorized request.", unitError);
    throw new Error("Não foi possível carregar a unidade.");
  }

  const bucket = admin.storage.from("request-photos");
  const [{ data: requestPhoto, error: requestPhotoError }, resultPhotoResult] =
    await Promise.all([
      bucket.createSignedUrl(request.photo_path, 3600),
      request.result_photo_path
        ? bucket.createSignedUrl(request.result_photo_path, 3600)
        : Promise.resolve({ data: null, error: null }),
    ]);

  if (requestPhotoError) {
    console.error("Failed to create a signed URL for the request photo.", requestPhotoError);
    throw new Error("Não foi possível carregar a foto do chamado.");
  }
  if (resultPhotoResult.error) {
    console.error("Failed to create a signed URL for the result photo.", resultPhotoResult.error);
    throw new Error("Não foi possível carregar a foto do resultado.");
  }

  const assignedToCurrentUser = request.assigned_to === user.id;
  const acceptAction = acceptRequestAction.bind(null, request.id);
  const markOnSiteFormAction = markOnSiteAction.bind(null, request.id);
  const releaseAction = releaseRequestAction.bind(null, request.id);
  const completeAction = completeRequestAction.bind(null, request.id);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8">
      <RefreshRequests />
      <Link href="/chamados" className="text-sm text-blue-700 underline">
        ← Voltar aos chamados
      </Link>
      <article className="space-y-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <header>
          <p className="text-sm font-medium text-blue-700">
            {unit?.name ?? "Unidade"} · {location.name}
          </p>
          <h1 className="mt-2 text-2xl font-semibold">
            {categoryLabels[request.category] ?? "Solicitação"}
          </h1>
          <p className="mt-2 text-sm font-medium text-zinc-600">
            Status: {statusLabels[request.status] ?? request.status}
          </p>
        </header>

        <section>
          <h2 className="mb-2 font-semibold">Descrição</h2>
          <p className="whitespace-pre-wrap">{request.description}</p>
        </section>

        <section>
          <h2 className="mb-3 font-semibold">Foto enviada</h2>
          <Image
            src={requestPhoto.signedUrl}
            alt={`Foto do chamado em ${location.name}`}
            width={1200}
            height={900}
            unoptimized
            className="h-auto max-h-[560px] w-full rounded-lg border border-zinc-200 object-contain"
          />
        </section>

        {request.status === "pending" ? (
          <section className="border-t border-zinc-200 pt-5">
            <RequestActionButton action={acceptAction} label="Aceitar chamado" />
          </section>
        ) : null}

        {request.status === "accepted" && assignedToCurrentUser ? (
          <section className="space-y-5 border-t border-zinc-200 pt-5">
            <RequestActionButton
              action={markOnSiteFormAction}
              label="Cheguei no local"
            />
            <RequestActionButton
              action={releaseAction}
              label="Liberar chamado"
              confirmBeforeSubmit
            />
            <CompleteRequestForm action={completeAction} />
          </section>
        ) : null}

        {request.status === "on_site" && assignedToCurrentUser ? (
          <section className="space-y-5 border-t border-zinc-200 pt-5">
            <RequestActionButton
              action={releaseAction}
              label="Liberar chamado"
              confirmBeforeSubmit
            />
            <CompleteRequestForm action={completeAction} />
          </section>
        ) : null}

        {request.status === "completed" ? (
          <section className="space-y-4 border-t border-zinc-200 pt-5">
            <h2 className="font-semibold">Resultado</h2>
            <p className="whitespace-pre-wrap">{request.result_description}</p>
            {resultPhotoResult.data ? (
              <Image
                src={resultPhotoResult.data.signedUrl}
                alt={`Foto do resultado do chamado em ${location.name}`}
                width={1200}
                height={900}
                unoptimized
                className="h-auto max-h-[560px] w-full rounded-lg border border-zinc-200 object-contain"
              />
            ) : null}
          </section>
        ) : null}

        {profile.role === "supervisor" && request.assigned_to !== user.id ? (
          <p className="border-t border-zinc-200 pt-5 text-sm text-zinc-600">
            Para alterar este chamado, aceite-o para si ou peça ao responsável
            para atualizar o andamento.
          </p>
        ) : null}
      </article>
    </main>
  );
}

function UnavailableRequest() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 px-5 py-8">
      <RefreshRequests />
      <h1 className="text-2xl font-semibold">Chamado indisponível</h1>
      <p className="text-zinc-700">
        Este chamado não está mais disponível para você. Ele pode ter sido
        atualizado ou atribuído a outra pessoa.
      </p>
      <Link href="/chamados" className="inline-block text-sm text-blue-700 underline">
        Ir para a lista de chamados
      </Link>
    </main>
  );
}

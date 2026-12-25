import { io } from "next/cache";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  cancelRequestAction,
  submitRequestFeedbackAction,
} from "@/app/acompanhar/[trackingToken]/actions";
import { FeedbackForm } from "@/app/acompanhar/[trackingToken]/feedback-form";
import { TrackingControls } from "@/app/acompanhar/[trackingToken]/tracking-controls";
import { createAdminClient } from "@/lib/supabase/admin";

const trackingTokenPattern = /^[0-9a-f]{48}$/i;

const categoryLabels: Record<string, string> = {
  cleaning: "Limpeza",
  maintenance: "Manutenção",
};

const statusLabels: Record<string, string> = {
  pending: "Aguardando atendimento",
  accepted: "Aceita",
  on_site: "Equipe no local",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export default function TrackRequestPage({
  params,
}: {
  params: Promise<{ trackingToken: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-center">Carregando solicitação...</p>}>
      <TrackingDetails params={params} />
    </Suspense>
  );
}

async function TrackingDetails({
  params,
}: {
  params: Promise<{ trackingToken: string }>;
}) {
  await io();
  const { trackingToken } = await params;
  if (!trackingTokenPattern.test(trackingToken)) {
    notFound();
  }

  const admin = createAdminClient();
  const { data: request, error: requestError } = await admin
    .from("requests")
    .select(
      "id, location_id, category, description, status, result_description, result_photo_path, completed_at",
    )
    .eq("tracking_token", trackingToken)
    .maybeSingle();

  if (requestError) {
    console.error("Failed to load a public request status.", requestError);
    throw new Error("Não foi possível carregar o acompanhamento.");
  }
  if (!request) {
    notFound();
  }

  const { data: feedback, error: feedbackError } = await admin
    .from("request_feedback")
    .select("rating, reason, created_at")
    .eq("request_id", request.id)
    .maybeSingle();

  if (feedbackError) {
    console.error("Failed to load public request feedback.", feedbackError);
    throw new Error("Não foi possível carregar a avaliação.");
  }

  const { data: location, error: locationError } = await admin
    .from("locations")
    .select("name, unit_id")
    .eq("id", request.location_id)
    .maybeSingle();

  if (locationError) {
    console.error("Failed to load a tracked request location.", locationError);
    throw new Error("Não foi possível carregar o local da solicitação.");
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
    console.error("Failed to load a tracked request unit.", unitError);
    throw new Error("Não foi possível carregar a unidade da solicitação.");
  }

  const cancelAction = cancelRequestAction.bind(null, trackingToken);
  const feedbackAction = submitRequestFeedbackAction.bind(null, trackingToken);

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10">
      <section className="space-y-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <p className="text-sm font-medium text-blue-700">
            {unit?.name ?? "Unidade"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Acompanhar solicitação</h1>
        </div>

        <dl className="space-y-4">
          <div>
            <dt className="text-sm text-zinc-500">Local</dt>
            <dd className="font-medium">{location.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Categoria</dt>
            <dd className="font-medium">
              {categoryLabels[request.category] ?? "Solicitação"}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Descrição</dt>
            <dd className="whitespace-pre-wrap">{request.description}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Status</dt>
            <dd className="font-semibold">
              {statusLabels[request.status] ?? "Em andamento"}
            </dd>
          </div>
        </dl>

        {request.status === "completed" ? (
          <section className="space-y-4 border-t border-zinc-200 pt-5">
            <h2 className="font-semibold">Serviço realizado</h2>
            <p className="whitespace-pre-wrap">
              {request.result_description}
            </p>
            {request.result_photo_path ? (
              <Image
                src={`/api/public/requests/${trackingToken}/result-photo`}
                alt={`Foto do serviço realizado em ${location.name}`}
                width={1200}
                height={900}
                unoptimized
                className="h-auto max-h-[560px] w-full rounded-lg border border-zinc-200 object-contain"
              />
            ) : null}
          </section>
        ) : null}

        <TrackingControls
          status={request.status}
          cancelAction={cancelAction}
        />

        {feedback ? (
          <section className="space-y-2 border-t border-zinc-200 pt-5">
            <h2 className="font-semibold">Sua avaliação</h2>
            <p className="font-medium">
              Nota: {Number(feedback.rating).toLocaleString("pt-BR", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 1,
              })}{" "}
              / 5
            </p>
            <p className="whitespace-pre-wrap">{feedback.reason}</p>
            <p className="text-xs text-zinc-500">
              Enviada em{" "}
              {new Date(feedback.created_at).toLocaleString("pt-BR", {
                timeZone: "America/Sao_Paulo",
              })}
            </p>
          </section>
        ) : request.status === "completed" ? (
          <FeedbackForm action={feedbackAction} />
        ) : null}

        <Link
          href="/"
          className="inline-block text-sm text-blue-700 underline"
        >
          Voltar ao início
        </Link>
      </section>
    </main>
  );
}

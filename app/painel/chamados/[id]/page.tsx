import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireSupervisor } from "@/lib/auth";
import {
  dashboardCategoryLabels,
  dashboardStatusLabels,
} from "@/lib/dashboard";
import { createAdminClient } from "@/lib/supabase/admin";
import { SupervisorShell } from "../../supervisor-shell";

const requestIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

export default function SupervisorRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8">Carregando chamado...</p>}>
      <SupervisorRequestDetails params={params} />
    </Suspense>
  );
}

async function SupervisorRequestDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requireSupervisor();
  const { id } = await params;
  if (!requestIdPattern.test(id)) {
    notFound();
  }

  const admin = createAdminClient();
  const { data: request, error } = await admin
    .from("requests")
    .select(
      "id, location_id, category, description, photo_path, status, assigned_to, result_description, result_photo_path, created_at, accepted_at, on_site_at, completed_at, cancelled_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Failed to load supervisor request details.", error);
    throw new Error("Não foi possível carregar os detalhes do chamado.");
  }
  if (!request) {
    notFound();
  }

  const [locationResult, feedbackResult] = await Promise.all([
    admin
      .from("locations")
      .select("name, unit_id")
      .eq("id", request.location_id)
      .maybeSingle(),
    admin
      .from("request_feedback")
      .select("rating, reason, created_at")
      .eq("request_id", id)
      .maybeSingle(),
  ]);

  if (locationResult.error) {
    console.error("Failed to load the request location for supervisor detail.", locationResult.error);
    throw new Error("Não foi possível carregar o local do chamado.");
  }
  if (feedbackResult.error) {
    console.error("Failed to load feedback for supervisor request detail.", feedbackResult.error);
    throw new Error("Não foi possível carregar a avaliação.");
  }

  const location = locationResult.data;
  let unitName = "Unidade";
  if (location) {
    const { data: unit, error: unitError } = await admin
      .from("units")
      .select("name")
      .eq("id", location.unit_id)
      .maybeSingle();
    if (unitError) {
      console.error("Failed to load request unit for supervisor detail.", unitError);
      throw new Error("Não foi possível carregar a unidade do chamado.");
    }
    unitName = unit?.name ?? unitName;
  }

  let assignedName = "Não atribuído";
  if (request.assigned_to) {
    const { data: assigned, error: assignedError } = await admin
      .from("profiles")
      .select("name")
      .eq("id", request.assigned_to)
      .maybeSingle();
    if (assignedError) {
      console.error("Failed to load request assignee for supervisor detail.", assignedError);
      throw new Error("Não foi possível carregar o responsável pelo chamado.");
    }
    assignedName = assigned?.name ?? "Funcionário";
  }

  const feedback = feedbackResult.data;
  return (
    <SupervisorShell name={profile.name} active="dashboard">
      <section className="dashboard-detail" aria-label="Detalhes do chamado">
        <Link href="/painel" className="dashboard-back-link">
          ← Voltar ao painel
        </Link>
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">Chamado {request.id.slice(0, 8)}</p>
            <h1>{dashboardCategoryLabels[request.category as keyof typeof dashboardCategoryLabels] ?? request.category}</h1>
          </div>
          <strong className={`dashboard-status status-badge status-${request.status}`}>
            {dashboardStatusLabels[request.status as keyof typeof dashboardStatusLabels] ?? request.status}
          </strong>
        </header>

        <section className="dashboard-detail-card">
          <dl className="dashboard-metadata">
            <div><dt>Unidade</dt><dd>{unitName}</dd></div>
            <div><dt>Local</dt><dd>{location?.name ?? "Local"}</dd></div>
            <div><dt>Responsável</dt><dd>{assignedName}</dd></div>
            <div><dt>Abertura</dt><dd>{formatDate(request.created_at)}</dd></div>
            <div><dt>Aceite</dt><dd>{formatDate(request.accepted_at)}</dd></div>
            <div><dt>Chegada</dt><dd>{formatDate(request.on_site_at)}</dd></div>
            <div><dt>Conclusão</dt><dd>{formatDate(request.completed_at)}</dd></div>
            <div><dt>Cancelamento</dt><dd>{formatDate(request.cancelled_at)}</dd></div>
          </dl>
        </section>

        <section className="dashboard-detail-card">
          <h2>Descrição da abertura</h2>
          <p className="whitespace-pre-wrap">{request.description}</p>
          {request.photo_path ? (
            <Image
              src={`/api/requests/${request.id}/photos/request`}
              alt="Foto enviada na abertura do chamado"
              width={1200}
              height={900}
              unoptimized
              className="dashboard-photo"
            />
          ) : null}
        </section>

        {request.status === "completed" ? (
          <section className="dashboard-detail-card">
            <h2>Resultado do serviço</h2>
            <p className="whitespace-pre-wrap">
              {request.result_description || "Sem descrição do resultado."}
            </p>
            {request.result_photo_path ? (
              <Image
                src={`/api/requests/${request.id}/photos/result`}
                alt="Foto do resultado do serviço"
                width={1200}
                height={900}
                unoptimized
                className="dashboard-photo"
              />
            ) : null}
          </section>
        ) : null}

        <section className="dashboard-detail-card">
          <h2>Feedback do solicitante</h2>
          {feedback ? (
            <>
              <p>
                Nota:{" "}
                {Number(feedback.rating).toLocaleString("pt-BR", {
                  minimumFractionDigits: 1,
                })}{" "}
                / 5
              </p>
              <p className="whitespace-pre-wrap">{feedback.reason}</p>
              <small>Enviado em {formatDate(feedback.created_at)}</small>
            </>
          ) : (
            <p>Nenhuma avaliação enviada.</p>
          )}
        </section>
      </section>
    </SupervisorShell>
  );
}

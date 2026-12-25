import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireSupervisor } from "@/lib/auth";
import {
  dashboardPageSize,
  dashboardCategories,
  dashboardStatuses,
  dashboardStatusLabels,
  dashboardCategoryLabels,
  parseDashboardFilters,
  toDashboardSearchParams,
  type DashboardFilters,
} from "@/lib/dashboard";
import {
  getDashboardRequestCounts,
  getDashboardRequests,
  getDashboardSummary,
  getDashboardUnits,
} from "@/lib/supervisor-requests";
import { SupervisorShell } from "./supervisor-shell";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

function FilterForm({
  filters,
  units,
}: {
  filters: DashboardFilters;
  units: { id: string; name: string }[];
}) {
  return (
    <form action="/painel" method="get" className="dashboard-filters">
      <label>
        Unidade
        <select name="unit" defaultValue={filters.unitId}>
          <option value="">Todas</option>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Categoria
        <select name="category" defaultValue={filters.category}>
          <option value="">Todas</option>
          {dashboardCategories.map((category) => (
            <option key={category} value={category}>
              {dashboardCategoryLabels[category]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Status
        <select name="status" defaultValue={filters.status}>
          <option value="">Todos</option>
          {dashboardStatuses.map((status) => (
            <option key={status} value={status}>
              {dashboardStatusLabels[status]}
            </option>
          ))}
        </select>
      </label>
      <label>
        De
        <input type="date" name="from" defaultValue={filters.from} />
      </label>
      <label>
        Até
        <input type="date" name="to" defaultValue={filters.to} />
      </label>
      <div className="dashboard-filter-actions">
        <button type="submit" className="button-primary">
          Filtrar
        </button>
        <Link className="button-secondary" href="/painel">
          Limpar
        </Link>
      </div>
    </form>
  );
}

async function DashboardContent({ searchParams }: { searchParams: SearchParams }) {
  const { profile } = await requireSupervisor();
  const search = await searchParams;
  const filters = parseDashboardFilters(search);
  const [units, result, summary, counts] = await Promise.all([
    getDashboardUnits(),
    getDashboardRequests(filters),
    getDashboardSummary(filters),
    getDashboardRequestCounts(filters),
  ]);
  const pages = Math.max(1, Math.ceil(result.total / dashboardPageSize));
  if (filters.page > pages) {
    redirect(`/painel?${toDashboardSearchParams(filters, { page: pages })}`);
  }
  const previousHref = `/painel?${toDashboardSearchParams(filters, { page: Math.max(1, filters.page - 1) })}`;
  const nextHref = `/painel?${toDashboardSearchParams(filters, { page: Math.min(pages, filters.page + 1) })}`;
  const exportQuery = toDashboardSearchParams(filters, { page: 1 });

  return (
    <SupervisorShell name={profile.name} active="dashboard">
      <section className="dashboard-page" aria-label="Painel de chamados">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">Visão geral</p>
            <h1>Painel de chamados</h1>
          </div>
          <div className="dashboard-export-links">
            <a className="button-secondary" href={`/api/painel/export?formato=xlsx&${exportQuery}`}>
              Excel
            </a>
            <a className="button-secondary" href={`/api/painel/export?formato=pdf&${exportQuery}`}>
              PDF
            </a>
          </div>
        </header>

        <FilterForm filters={filters} units={units} />
        <p className="dashboard-date-note">
          O período é interpretado no fuso horário de São Paulo.
        </p>

        <section className="dashboard-summary" aria-label="Resumo dos chamados">
          <article className="summary-card summary-pending">
            <span>Pendentes</span>
            <strong>{counts.pending}</strong>
          </article>
          <article className="summary-card summary-progress">
            <span>Em andamento</span>
            <strong>{counts.inProgress}</strong>
          </article>
          <article className="summary-card summary-completed">
            <span>Concluídos</span>
            <strong>{counts.completed}</strong>
          </article>
          <article className="summary-card summary-rating">
            <span>Nota média</span>
            <strong>
              {summary.average === null
                ? "—"
                : summary.average.toLocaleString("pt-BR", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 2,
                  })}
            </strong>
            <small>
              {summary.count} {summary.count === 1 ? "avaliação" : "avaliações"}
            </small>
          </article>
        </section>

        <div className="dashboard-table-wrap">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Chamado</th>
                <th>Local / unidade</th>
                <th>Categoria</th>
                <th>Status</th>
                <th>Responsável</th>
                <th>Aberto em</th>
                <th>Avaliação</th>
              </tr>
            </thead>
            <tbody>
              {result.requests.map((request) => (
                <tr key={request.id}>
                  <td data-label="Chamado">
                    <Link href={`/painel/chamados/${request.id}`}>
                      {request.id.slice(0, 8)}
                    </Link>
                  </td>
                  <td data-label="Local / unidade">
                    {request.locationName}
                    <small>{request.unitName}</small>
                  </td>
                  <td data-label="Categoria">{dashboardCategoryLabels[request.category as keyof typeof dashboardCategoryLabels] ?? request.category}</td>
                  <td data-label="Status">
                    <span className={`status-badge status-${request.status}`}>
                      {dashboardStatusLabels[request.status as keyof typeof dashboardStatusLabels] ?? request.status}
                    </span>
                  </td>
                  <td data-label="Responsável">{request.assignedName}</td>
                  <td data-label="Aberto em">{formatDate(request.created_at)}</td>
                  <td data-label="Avaliação">
                    {request.feedback
                      ? request.feedback.rating.toLocaleString("pt-BR", {
                          minimumFractionDigits: 1,
                        })
                      : "—"}
                  </td>
                </tr>
              ))}
              {result.requests.length === 0 && (
                <tr>
                  <td className="dashboard-empty" colSpan={7}>
                    Nenhum chamado encontrado com esses filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <nav className="dashboard-pagination" aria-label="Paginação dos chamados">
          <span>
            {result.total === 0
              ? "0 chamados"
              : `${(filters.page - 1) * dashboardPageSize + 1}–${Math.min(filters.page * dashboardPageSize, result.total)} de ${result.total}`}
          </span>
          <div>
            {filters.page <= 1 ? (
              <span className="button-disabled" aria-disabled="true">
                Anterior
              </span>
            ) : (
              <Link className="button-secondary" href={previousHref}>
                Anterior
              </Link>
            )}
            <span>
              Página {filters.page} de {pages}
            </span>
            {filters.page >= pages ? (
              <span className="button-disabled" aria-disabled="true">
                Próxima
              </span>
            ) : (
              <Link className="button-secondary" href={nextHref}>
                Próxima
              </Link>
            )}
          </div>
        </nav>
      </section>
    </SupervisorShell>
  );
}

export default function SupervisorDashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<p className="loading-message">Carregando painel…</p>}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions/auth";
import { RefreshRequests } from "@/app/chamados/refresh-requests";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const categoryLabels: Record<string, string> = {
  cleaning: "Limpeza",
  maintenance: "Manutenção",
};

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  accepted: "Aceito",
  on_site: "Equipe no local",
};

type RequestRow = {
  id: string;
  location_id: string;
  category: string;
  description: string;
  status: string;
  assigned_to: string | null;
};

type LocationLabel = {
  name: string;
  unit_id: string;
};

export default function RequestsPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando chamados...</p>}>
      <RequestsContent />
    </Suspense>
  );
}

async function RequestsContent() {
  const { supabase, user, profile } = await requireStaff();
  const [
    { data: pendingRequests, error: pendingError },
    { data: activeRequests, error: activeError },
  ] = await Promise.all([
    supabase
      .from("requests")
      .select("id, location_id, category, description, status, assigned_to")
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    supabase
      .from("requests")
      .select("id, location_id, category, description, status, assigned_to")
      .eq("assigned_to", user.id)
      .in("status", ["accepted", "on_site"])
      .order("created_at", { ascending: false }),
  ]);

  if (pendingError) {
    console.error("Failed to load pending requests.", pendingError);
    throw new Error("Não foi possível carregar os chamados pendentes.");
  }
  if (activeError) {
    console.error("Failed to load the user's active requests.", activeError);
    throw new Error("Não foi possível carregar seus chamados.");
  }

  const allRequests = [
    ...((pendingRequests ?? []) as RequestRow[]),
    ...((activeRequests ?? []) as RequestRow[]),
  ];
  const locationIds = [...new Set(allRequests.map((request) => request.location_id))];
  const locationsById = new Map<string, LocationLabel>();
  const unitsById = new Map<string, string>();

  if (locationIds.length > 0) {
    const admin = createAdminClient();
    const { data: locations, error: locationsError } = await admin
      .from("locations")
      .select("id, name, unit_id")
      .in("id", locationIds);

    if (locationsError) {
      console.error("Failed to load locations for authorized requests.", locationsError);
      throw new Error("Não foi possível carregar os locais dos chamados.");
    }

    for (const location of locations) {
      locationsById.set(location.id, location);
    }

    const unitIds = [...new Set(locations.map((location) => location.unit_id))];
    if (unitIds.length > 0) {
      const { data: units, error: unitsError } = await admin
        .from("units")
        .select("id, name")
        .in("id", unitIds);

      if (unitsError) {
        console.error("Failed to load units for authorized requests.", unitsError);
        throw new Error("Não foi possível carregar as unidades dos chamados.");
      }

      for (const unit of units) {
        unitsById.set(unit.id, unit.name);
      }
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-8">
      <RefreshRequests />
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold">Chamados</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Olá, {profile.name} · atualização automática a cada 10 segundos
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={profile.role === "supervisor" ? "/painel" : "/"}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50"
          >
            {profile.role === "supervisor" ? "Painel" : "Início"}
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50"
            >
              Sair
            </button>
          </form>
        </div>
      </header>

      <div className="space-y-10">
        <RequestSection
          title="Pendentes"
          emptyText="Não há chamados pendentes para sua equipe."
          requests={(pendingRequests ?? []) as RequestRow[]}
          locationsById={locationsById}
          unitsById={unitsById}
        />
        <RequestSection
          title="Meus chamados"
          emptyText="Você não tem chamados em andamento."
          requests={(activeRequests ?? []) as RequestRow[]}
          locationsById={locationsById}
          unitsById={unitsById}
        />
      </div>
    </main>
  );
}

function RequestSection({
  title,
  emptyText,
  requests,
  locationsById,
  unitsById,
}: {
  title: string;
  emptyText: string;
  requests: RequestRow[];
  locationsById: Map<string, LocationLabel>;
  unitsById: Map<string, string>;
}) {
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      {requests.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 p-6 text-zinc-600">
          {emptyText}
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {requests.map((request) => {
            const location = locationsById.get(request.location_id);
            return (
              <li key={request.id}>
                <Link
                  href={`/chamados/${request.id}`}
                  className="block h-full rounded-xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:border-blue-400 hover:shadow-md"
                >
                  <p className="text-sm font-medium text-blue-700">
                    {unitsById.get(location?.unit_id ?? "") ?? "Unidade"} ·{" "}
                    {location?.name ?? "Local"}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold">
                    {categoryLabels[request.category] ?? "Solicitação"}
                  </h3>
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-zinc-700">
                    {request.description}
                  </p>
                  <p className="mt-4 text-sm font-medium text-zinc-500">
                    {statusLabels[request.status] ?? request.status}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

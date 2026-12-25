import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/app/login/action-form";
import { SupervisorShell } from "@/app/painel/supervisor-shell";
import { saveLocationAction } from "@/app/painel/cadastros/locais/actions";
import { requireSupervisor } from "@/lib/auth";

export default function LocationsPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando locais...</p>}>
      <LocationsContent />
    </Suspense>
  );
}

async function LocationsContent() {
  const { supabase, profile } = await requireSupervisor();
  const [
    { data: locations, error: locationsError },
    { data: units, error: unitsError },
  ] = await Promise.all([
    supabase
      .from("locations")
      .select("id, name, unit_id, active, qr_token")
      .order("name"),
    supabase.from("units").select("id, name, active").order("name"),
  ]);

  if (locationsError) {
    console.error("Failed to load locations.", locationsError);
    throw new Error("Não foi possível carregar os locais.");
  }
  if (unitsError) {
    console.error("Failed to load units for locations.", unitsError);
    throw new Error("Não foi possível carregar as unidades.");
  }

  const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
  const activeUnits = units.filter((unit) => unit.active);

  return (
    <SupervisorShell name={profile.name} active="locations">
      <section className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold">Locais e QR Codes</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Cada local recebe um token de QR exclusivo. Desative em vez de apagar.
          </p>
        </div>

        <section className="rounded-lg border border-zinc-200 p-5">
          <h2 className="mb-4 text-lg font-medium">Novo local</h2>
          {activeUnits.length ? (
            <ActionForm action={saveLocationAction} buttonLabel="Criar local">
              <label className="block space-y-1 text-sm font-medium">
                <span>Unidade</span>
                <select
                  name="unit_id"
                  required
                  defaultValue=""
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                >
                  <option value="" disabled>
                    Selecione uma unidade
                  </option>
                  {activeUnits.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Nome do local</span>
                <input
                  name="name"
                  required
                  maxLength={160}
                  className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                />
              </label>
              <input type="hidden" name="active" value="true" />
            </ActionForm>
          ) : (
            <p className="text-sm text-zinc-600">
              Ative uma unidade antes de cadastrar locais.
            </p>
          )}
        </section>

        <ul className="space-y-4">
          {locations.map((location) => (
            <li key={location.id} className="rounded-lg border border-zinc-200 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-medium">{location.name}</h2>
                  <p className="text-sm text-zinc-600">
                    {unitNames.get(location.unit_id) ?? "Unidade indisponível"} ·{" "}
                    {location.active ? "Ativo" : "Inativo"}
                  </p>
                </div>
                <Link
                  href={`/painel/cadastros/locais/${location.id}/imprimir`}
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm text-blue-700 hover:bg-zinc-50"
                >
                  Ver e imprimir QR
                </Link>
              </div>
              <ActionForm action={saveLocationAction} buttonLabel="Salvar alterações">
                <input type="hidden" name="id" value={location.id} />
                <label className="block space-y-1 text-sm font-medium">
                  <span>Unidade</span>
                  <select
                    name="unit_id"
                    required
                    defaultValue={location.unit_id}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  >
                    {units.map((unit) => (
                      <option
                        key={unit.id}
                        value={unit.id}
                        disabled={!unit.active && unit.id !== location.unit_id}
                      >
                        {unit.name}
                        {unit.active ? "" : " (inativa)"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  <span>Nome do local</span>
                  <input
                    name="name"
                    defaultValue={location.name}
                    required
                    maxLength={160}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  <span>Status</span>
                  <select
                    name="active"
                    defaultValue={String(location.active)}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                  </select>
                </label>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </SupervisorShell>
  );
}

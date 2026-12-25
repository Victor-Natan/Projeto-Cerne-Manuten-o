import { Suspense } from "react";
import { ActionForm } from "@/app/login/action-form";
import { SupervisorShell } from "@/app/painel/supervisor-shell";
import { saveUnitAction } from "@/app/painel/cadastros/unidades/actions";
import { requireSupervisor } from "@/lib/auth";

export default function UnitsPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando unidades...</p>}>
      <UnitsContent />
    </Suspense>
  );
}

async function UnitsContent() {
  const { supabase, profile } = await requireSupervisor();
  const { data: units, error } = await supabase
    .from("units")
    .select("id, name, active")
    .order("name");

  if (error) {
    console.error("Failed to load units.", error);
    throw new Error("Não foi possível carregar as unidades.");
  }

  return (
    <SupervisorShell name={profile.name} active="units">
      <section className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold">Unidades</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Unidades desativadas são preservadas para manter o histórico.
          </p>
        </div>

        <section className="rounded-lg border border-zinc-200 p-5">
          <h2 className="mb-4 text-lg font-medium">Nova unidade</h2>
          <ActionForm action={saveUnitAction} buttonLabel="Criar unidade">
            <label className="block space-y-1 text-sm font-medium">
              <span>Nome</span>
              <input
                name="name"
                required
                maxLength={120}
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              />
            </label>
            <input type="hidden" name="active" value="true" />
          </ActionForm>
        </section>

        <ul className="space-y-4">
          {units.map((unit) => (
            <li key={unit.id} className="rounded-lg border border-zinc-200 p-5">
              <p className="mb-4 text-sm text-zinc-600">
                Status atual: {unit.active ? "Ativa" : "Inativa"}
              </p>
              <ActionForm action={saveUnitAction} buttonLabel="Salvar alterações">
                <input type="hidden" name="id" value={unit.id} />
                <label className="block space-y-1 text-sm font-medium">
                  <span>Nome</span>
                  <input
                    name="name"
                    defaultValue={unit.name}
                    required
                    maxLength={120}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  <span>Status</span>
                  <select
                    key={`${unit.id}:${unit.active}`}
                    name="active"
                    defaultValue={String(unit.active)}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  >
                    <option value="true">Ativa</option>
                    <option value="false">Inativa</option>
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

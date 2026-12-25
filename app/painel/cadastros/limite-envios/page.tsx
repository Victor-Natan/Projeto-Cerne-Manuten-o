import { Suspense } from "react";
import { ActionForm } from "@/app/login/action-form";
import { SupervisorShell } from "@/app/painel/supervisor-shell";
import { saveRequestRateLimitAction } from "@/app/painel/cadastros/limite-envios/actions";
import { requireSupervisor } from "@/lib/auth";

export default function RequestRateLimitPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando limite de envios...</p>}>
      <RequestRateLimitContent />
    </Suspense>
  );
}

async function RequestRateLimitContent() {
  const { supabase, profile } = await requireSupervisor();
  const { data: settings, error } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", [
      "request_rate_limit_count",
      "request_rate_limit_window_seconds",
    ]);

  if (error) {
    console.error("Failed to load the public request rate limit.", error);
    throw new Error("Não foi possível carregar o limite de envios.");
  }

  const values = new Map(settings.map((setting) => [setting.key, setting.value]));
  const count = Number(values.get("request_rate_limit_count"));
  const windowSeconds = Number(
    values.get("request_rate_limit_window_seconds"),
  );

  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 100 ||
    !Number.isInteger(windowSeconds) ||
    windowSeconds < 60 ||
    windowSeconds > 86400 ||
    windowSeconds % 60 !== 0
  ) {
    throw new Error("As configurações atuais do limite de envios são inválidas.");
  }

  return (
    <SupervisorShell name={profile.name} active="limits">
      <section className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Limite de envios</h1>
          <p className="mt-2 text-sm text-zinc-600">
            O limite é contado por local e endereço IP anonimizado. O IP não é
            salvo: o servidor armazena somente um HMAC calculado com a chave
            secreta do Supabase.
          </p>
        </div>
        <section className="rounded-lg border border-zinc-200 p-5">
          <ActionForm
            action={saveRequestRateLimitAction}
            buttonLabel="Salvar limite"
          >
            <label className="block space-y-1 text-sm font-medium">
              <span>Quantidade de tentativas</span>
              <input
                name="count"
                type="number"
                min={1}
                max={100}
                required
                defaultValue={count}
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              />
            </label>
            <label className="block space-y-1 text-sm font-medium">
              <span>Período (minutos)</span>
              <input
                name="window_minutes"
                type="number"
                min={1}
                max={1440}
                required
                defaultValue={windowSeconds / 60}
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              />
            </label>
          </ActionForm>
        </section>
      </section>
    </SupervisorShell>
  );
}

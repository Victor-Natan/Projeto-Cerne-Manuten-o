import Link from "next/link";
import { Suspense } from "react";
import { requireSupervisor } from "@/lib/auth";
import { SupervisorShell } from "@/app/painel/supervisor-shell";

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando painel...</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { profile } = await requireSupervisor();

  return (
    <SupervisorShell name={profile.name}>
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Cadastros da fase 2</h1>
        <p className="text-zinc-600">
          Gerencie unidades, locais, QR Codes e contas de funcionários.
        </p>
        <Link
          href="/painel/cadastros/unidades"
          className="inline-block rounded-md bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Abrir cadastros
        </Link>
      </section>
    </SupervisorShell>
  );
}

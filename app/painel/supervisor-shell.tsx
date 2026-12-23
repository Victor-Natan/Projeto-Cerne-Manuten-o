import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";

export function SupervisorShell({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 print:hidden">
        <div>
          <Link href="/painel" className="text-xl font-semibold">
            Painel do supervisor
          </Link>
          <p className="mt-1 text-sm text-zinc-600">Olá, {name}</p>
        </div>
        <form action={signOutAction}>
          <button
            type="submit"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50"
          >
            Sair
          </button>
        </form>
      </header>
      <nav
        aria-label="Cadastros"
        className="mb-8 flex flex-wrap gap-3 text-sm print:hidden"
      >
        <Link className="text-blue-700 underline" href="/chamados">
          Chamados
        </Link>
        <Link className="text-blue-700 underline" href="/painel/cadastros/unidades">
          Unidades
        </Link>
        <Link className="text-blue-700 underline" href="/painel/cadastros/locais">
          Locais e QR Codes
        </Link>
        <Link className="text-blue-700 underline" href="/painel/cadastros/funcionarios">
          Funcionários
        </Link>
        <Link
          className="text-blue-700 underline"
          href="/painel/cadastros/limite-envios"
        >
          Limite de envios
        </Link>
      </nav>
      {children}
    </main>
  );
}

import { Suspense } from "react";
import { LoginForm } from "@/app/login/login-form";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="w-full max-w-md space-y-6 rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <div>
          <h1 className="text-2xl font-semibold">Entrar</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Acesse com seu e-mail individual e senha.
          </p>
        </div>
        <Suspense fallback={<p>Carregando...</p>}>
          <LoginMessage searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

async function LoginMessage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { erro } = await searchParams;
  const messages: Record<string, string> = {
    inactive: "Sua conta está inativa. Peça ao supervisor para verificar o cadastro.",
    supervisor: "Esta área é exclusiva para supervisores ativos.",
  };

  return <LoginForm message={erro ? messages[erro] : undefined} />;
}

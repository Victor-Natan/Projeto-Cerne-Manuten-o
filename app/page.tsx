import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <section className="max-w-xl text-center">
        <h1 className="text-3xl font-semibold">
          Sistema de demandas de limpeza e manutenção
        </h1>
        <p className="mt-3 text-zinc-600">
          Acesse com sua conta para continuar.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-block rounded-md bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Entrar
        </Link>
      </section>
    </main>
  );
}

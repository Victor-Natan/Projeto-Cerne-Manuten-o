import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireSupervisor } from "@/lib/auth";

export default function RegistrationsPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando cadastros...</p>}>
      <RegistrationsRedirect />
    </Suspense>
  );
}

async function RegistrationsRedirect(): Promise<never> {
  await requireSupervisor();
  return redirect("/painel/cadastros/unidades");
}

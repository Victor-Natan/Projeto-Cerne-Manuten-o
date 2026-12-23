"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { FormAction } from "@/lib/action-state";

export function TrackingControls({
  status,
  cancelAction,
}: {
  status: string;
  cancelAction: FormAction;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(cancelAction, {});

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      router.refresh();
    }, 10_000);

    return () => window.clearInterval(intervalId);
  }, [router]);

  return (
    <div className="space-y-4">
      {status === "pending" ? (
        <form action={formAction}>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            {pending ? "Cancelando..." : "Cancelar solicitação"}
          </button>
        </form>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p role="status" className="text-sm text-green-700">
          {state.success}
        </p>
      ) : null}
      <p className="text-xs text-zinc-500">
        Esta página atualiza automaticamente a cada 10 segundos.
      </p>
    </div>
  );
}

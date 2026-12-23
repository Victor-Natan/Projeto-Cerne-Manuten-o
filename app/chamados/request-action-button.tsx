"use client";

import { useActionState } from "react";
import { useState } from "react";
import type { FormAction } from "@/lib/action-state";

export function RequestActionButton({
  action,
  label,
  confirmBeforeSubmit = false,
}: {
  action: FormAction;
  label: string;
  confirmBeforeSubmit?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [confirming, setConfirming] = useState(false);
  const secondary = confirmBeforeSubmit;

  return (
    <form action={formAction} className="space-y-2">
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
      {confirming ? (
        <div className="space-y-3">
          <p className="text-sm text-zinc-700">
            Tem certeza que deseja liberar este chamado para a fila de pendentes?
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={pending}
              className="rounded-md border border-zinc-400 px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60"
            >
              {pending ? "Aguarde..." : "Confirmar liberação"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirming(false)}
              className="rounded-md px-4 py-2 font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-60"
            >
              Manter chamado
            </button>
          </div>
        </div>
      ) : (
        <button
          type={secondary ? "button" : "submit"}
          disabled={pending}
          onClick={secondary ? () => setConfirming(true) : undefined}
          className={
            secondary
              ? "rounded-md border border-zinc-400 px-4 py-2 font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-60"
              : "rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          }
        >
          {pending ? "Aguarde..." : label}
        </button>
      )}
    </form>
  );
}

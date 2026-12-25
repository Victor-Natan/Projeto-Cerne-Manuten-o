"use client";

import { useActionState } from "react";
import type { FormAction } from "@/lib/action-state";

export function FeedbackForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="space-y-4 border-t border-zinc-200 pt-5">
      <h2 className="font-semibold">Como foi o serviço?</h2>
      <label className="block space-y-1 text-sm font-medium">
        <span>Nota de 0 a 5</span>
        <input
          name="rating"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          pattern="(?:[0-4](?:[.,][0-9])?|5(?:[.,]0)?)"
          placeholder="Ex.: 4,5"
          required
          className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        <span>Motivo (obrigatório)</span>
        <textarea
          name="reason"
          required
          maxLength={1000}
          rows={4}
          className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
        />
      </label>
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
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {pending ? "Enviando..." : "Enviar avaliação"}
      </button>
      <p className="text-xs text-zinc-500">
        A avaliação não poderá ser alterada depois do envio.
      </p>
    </form>
  );
}

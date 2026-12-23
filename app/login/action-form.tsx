"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import type { FormAction } from "@/lib/action-state";

export function ActionForm({
  action,
  children,
  buttonLabel,
}: {
  action: FormAction;
  children: ReactNode;
  buttonLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="space-y-4">
      {children}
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
        className="w-full rounded-md bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {pending ? "Aguarde..." : buttonLabel}
      </button>
    </form>
  );
}

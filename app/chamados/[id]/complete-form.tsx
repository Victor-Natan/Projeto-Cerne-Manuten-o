"use client";

import { startTransition, useActionState, useState } from "react";
import type { FormEvent } from "react";
import type { FormAction } from "@/lib/action-state";
import { compressPhoto } from "@/lib/compress-photo";

export function CompleteRequestForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [compressing, setCompressing] = useState(false);
  const [clientError, setClientError] = useState<string>();
  const busy = pending || compressing;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClientError(undefined);

    const formData = new FormData(event.currentTarget);
    const photo = formData.get("photo");
    if (!(photo instanceof File) || photo.size === 0) {
      setClientError("Tire ou selecione uma foto do resultado.");
      return;
    }

    setCompressing(true);
    try {
      formData.set("photo", await compressPhoto(photo));
      startTransition(() => {
        formAction(formData);
      });
    } catch (error) {
      setClientError(
        error instanceof Error
          ? error.message
          : "Não foi possível preparar a foto.",
      );
    } finally {
      setCompressing(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
        <label className="block space-y-1 text-sm font-medium">
          <span>Descreva o resultado</span>
          <textarea
            name="description"
            required
            maxLength={2000}
            rows={4}
            className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Foto do resultado (obrigatória)</span>
          <input
            name="photo"
            type="file"
            accept="image/*"
            capture="environment"
            required
            className="block w-full text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-2"
          />
          <span className="block text-xs font-normal text-zinc-600">
            A foto será reduzida e enviada em JPEG.
          </span>
        </label>
      </fieldset>

      {clientError ? (
        <p role="alert" className="text-sm text-red-700">
          {clientError}
        </p>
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
      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-green-700 px-4 py-2 font-medium text-white hover:bg-green-800 disabled:cursor-wait disabled:opacity-60"
      >
        {compressing
          ? "Preparando foto..."
          : pending
            ? "Finalizando..."
            : "Finalizar chamado"}
      </button>
    </form>
  );
}

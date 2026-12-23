"use client";

import { startTransition, useActionState, useState } from "react";
import type { FormEvent } from "react";
import type { FormAction } from "@/lib/action-state";

const targetPhotoBytes = 800 * 1024;
const maxOriginalPhotoBytes = 20 * 1024 * 1024;
const maxImageDimension = 1600;

async function compressPhoto(source: File): Promise<File> {
  if (!source.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem.");
  }
  if (source.size > maxOriginalPhotoBytes) {
    throw new Error("A foto original não pode ultrapassar 20 MB.");
  }

  const bitmap = await createImageBitmap(source);
  try {
    const scale = Math.min(
      1,
      maxImageDimension / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Não foi possível preparar a foto neste navegador.");
    }

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );

      if (blob && blob.size <= targetPhotoBytes) {
        return new File([blob], "solicitacao.jpg", {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
      }
    }

    throw new Error(
      "Não foi possível reduzir a foto abaixo de 800 KB. Escolha outra imagem.",
    );
  } finally {
    bitmap.close();
  }
}

export function RequestForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [compressing, setCompressing] = useState(false);
  const [clientError, setClientError] = useState<string>();
  const busy = pending || compressing;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClientError(undefined);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const selectedPhoto = formData.get("photo");
    if (!(selectedPhoto instanceof File) || selectedPhoto.size === 0) {
      setClientError("Selecione uma foto para continuar.");
      return;
    }

    setCompressing(true);
    try {
      const compressedPhoto = await compressPhoto(selectedPhoto);
      formData.set("photo", compressedPhoto);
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
    <form onSubmit={handleSubmit} className="space-y-5">
      <fieldset disabled={busy} className="space-y-5 disabled:opacity-70">
        <legend className="sr-only">Detalhes da solicitação</legend>
        <label className="block space-y-1 text-sm font-medium">
          <span>Categoria</span>
          <select
            name="category"
            required
            defaultValue=""
            className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
          >
            <option value="" disabled>
              Selecione a categoria
            </option>
            <option value="cleaning">Limpeza</option>
            <option value="maintenance">Manutenção</option>
          </select>
        </label>

        <label className="block space-y-1 text-sm font-medium">
          <span>Descreva o que precisa</span>
          <textarea
            name="description"
            required
            maxLength={2000}
            rows={5}
            className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
          />
        </label>

        <label className="block space-y-1 text-sm font-medium">
          <span>Foto (obrigatória)</span>
          <input
            name="photo"
            type="file"
            accept="image/*"
            capture="environment"
            required
            className="block w-full text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-2"
          />
          <span className="block text-xs font-normal text-zinc-600">
            A imagem será ajustada para até 1600 px e enviada em JPEG.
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
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-md bg-blue-700 px-4 py-3 font-medium text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
      >
        {compressing
          ? "Preparando foto..."
          : pending
            ? "Enviando solicitação..."
            : "Enviar solicitação"}
      </button>
    </form>
  );
}

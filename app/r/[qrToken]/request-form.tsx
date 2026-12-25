"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FormAction } from "@/lib/action-state";
import { compressPhoto } from "@/lib/compress-photo";

type SavedRequest = {
  trackingToken: string;
  category: "cleaning" | "maintenance";
  submittedAt: string;
};

const trackingTokenPattern = /^[0-9a-f]{48}$/i;
const historyLimit = 50;

function parseRequestHistory(serialized: string): SavedRequest[] {
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is SavedRequest =>
        typeof item === "object" &&
        item !== null &&
        trackingTokenPattern.test(item.trackingToken) &&
        (item.category === "cleaning" || item.category === "maintenance") &&
        typeof item.submittedAt === "string",
    );
  } catch {
    return [];
  }
}

export function RequestForm({
  action,
  qrToken,
}: {
  action: FormAction;
  qrToken: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, {});
  const [compressing, setCompressing] = useState(false);
  const [clientError, setClientError] = useState<string>();
  const historyKey = `request-history:${qrToken}`;
  const historyEvent = `request-history-updated:${qrToken}`;
  const busy = pending || compressing;

  const subscribeToHistory = useCallback(
    (listener: () => void) => {
      window.addEventListener("storage", listener);
      window.addEventListener(historyEvent, listener);
      return () => {
        window.removeEventListener("storage", listener);
        window.removeEventListener(historyEvent, listener);
      };
    },
    [historyEvent],
  );
  const getHistorySnapshot = useCallback(() => {
    try {
      return window.localStorage.getItem(historyKey) ?? "[]";
    } catch {
      return "[]";
    }
  }, [historyKey]);
  const serializedHistory = useSyncExternalStore(
    subscribeToHistory,
    getHistorySnapshot,
    () => "[]",
  );
  const history = useMemo(
    () => parseRequestHistory(serializedHistory),
    [serializedHistory],
  );

  useEffect(() => {
    if (!state.trackingToken || !state.requestCategory) {
      return;
    }

    const entry: SavedRequest = {
      trackingToken: state.trackingToken,
      category: state.requestCategory,
      submittedAt: new Date().toISOString(),
    };
    const updated = [
      entry,
      ...parseRequestHistory(getHistorySnapshot()).filter(
        (item) => item.trackingToken !== entry.trackingToken,
      ),
    ].slice(0, historyLimit);

    try {
      window.localStorage.setItem(historyKey, JSON.stringify(updated));
      window.dispatchEvent(new Event(historyEvent));
    } catch (error) {
      console.error("Could not save the request link on this device.", error);
    }

    router.push(`/acompanhar/${entry.trackingToken}`);
  }, [
    getHistorySnapshot,
    historyEvent,
    historyKey,
    router,
    state.requestCategory,
    state.trackingToken,
  ]);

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
      {state.success && !state.trackingToken ? (
        <p role="status" className="text-sm text-green-700">
          {state.success}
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
      <section className="space-y-2 border-t border-zinc-200 pt-5">
        <h2 className="font-semibold">Solicitações enviadas neste aparelho</h2>
        {history.length === 0 ? (
          <p className="text-sm text-zinc-600">
            Os links dos chamados enviados por este QR aparecerão aqui.
          </p>
        ) : (
          <ul className="space-y-2">
            {history.map((item) => (
              <li key={item.trackingToken}>
                <Link
                  href={`/acompanhar/${item.trackingToken}`}
                  className="text-sm text-blue-700 underline"
                >
                  {item.category === "cleaning" ? "Limpeza" : "Manutenção"} ·{" "}
                  {new Date(item.submittedAt).toLocaleString("pt-BR")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </form>
  );
}

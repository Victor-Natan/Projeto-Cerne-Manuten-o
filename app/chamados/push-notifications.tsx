"use client";

import { useEffect, useState } from "react";
import { savePushSubscriptionAction } from "@/app/chamados/push-actions";

function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const decoded = window.atob(value.replace(/-/g, "+").replace(/_/g, "/") + padding);
  const buffer = new ArrayBuffer(decoded.length);
  const key = new Uint8Array(buffer);
  for (let index = 0; index < decoded.length; index += 1) {
    key[index] = decoded.charCodeAt(index);
  }
  return buffer;
}

export function PushNotifications() {
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => registration.pushManager.getSubscription())
      .then(async (subscription) => {
        if (cancelled || !subscription) {
          return;
        }
        const result = await savePushSubscriptionAction(subscription.toJSON());
        if (cancelled || result.error) {
          return;
        }
        setSubscribed(true);
        try {
          window.localStorage.setItem("pushEndpoint", subscription.endpoint);
        } catch (error) {
          console.error("Could not store the push endpoint for sign out.", error);
        }
      })
      .catch((error: unknown) => {
        console.error("Could not register the PWA service worker.", error);
        if (!cancelled) {
          setMessage("Não foi possível preparar este aparelho para notificações.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function activateNotifications() {
    setMessage("");
    if (
      !window.isSecureContext ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setMessage("Notificações exigem HTTPS e suporte do navegador.");
      return;
    }

    const publicKey = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY;
    if (!publicKey) {
      setMessage("As chaves de notificação ainda não foram configuradas.");
      return;
    }

    setBusy(true);
    try {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage("Permita as notificações nas configurações do navegador.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      const existingSubscription = await registration.pushManager.getSubscription();
      const subscription =
        existingSubscription ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(publicKey),
        }));
      const result = await savePushSubscriptionAction(subscription.toJSON());
      if (result.error) {
        setMessage(result.error);
        return;
      }

      try {
        window.localStorage.setItem("pushEndpoint", subscription.endpoint);
      } catch (error) {
        console.error("Could not store the push endpoint for sign out.", error);
      }
      setSubscribed(true);
      setMessage(result.success ?? "Notificações ativadas neste aparelho.");
    } catch (error) {
      console.error("Could not activate push notifications.", error);
      setMessage("Não foi possível ativar as notificações neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={activateNotifications}
        disabled={busy || subscribed}
        className="rounded-md border border-blue-700 px-3 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy
          ? "Ativando..."
          : subscribed
            ? "Notificações ativadas"
            : "Ativar notificações"}
      </button>
      {message ? (
        <p role="status" className="text-sm text-zinc-700">
          {message}
        </p>
      ) : null}
    </div>
  );
}

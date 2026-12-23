"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { signOutAction } from "@/app/actions/auth";

const defaultButtonClassName =
  "rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-50";

export function SignOutForm({
  buttonClassName = defaultButtonClassName,
}: {
  buttonClassName?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const preparing = useRef(false);
  const allowSubmit = useRef(false);
  const [pending, setPending] = useState(false);

  async function prepareSignOut(event: FormEvent<HTMLFormElement>) {
    if (allowSubmit.current) {
      allowSubmit.current = false;
      return;
    }

    event.preventDefault();
    if (preparing.current) {
      return;
    }

    preparing.current = true;
    setPending(true);
    let endpoint = "";

    try {
      endpoint = window.localStorage.getItem("pushEndpoint") ?? "";
      const registration = await navigator.serviceWorker?.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        endpoint = subscription.endpoint;
        await subscription.unsubscribe();
      }
    } catch (error) {
      console.error("Could not unsubscribe this device before signing out.", error);
    }

    const endpointInput = formRef.current?.elements.namedItem("pushEndpoint");
    if (endpointInput instanceof HTMLInputElement) {
      endpointInput.value = endpoint;
    }

    try {
      window.localStorage.removeItem("pushEndpoint");
    } catch (error) {
      console.error("Could not clear the stored push endpoint.", error);
    }

    allowSubmit.current = true;
    formRef.current?.requestSubmit();
  }

  return (
    <form
      ref={formRef}
      action={signOutAction}
      onSubmit={prepareSignOut}
    >
      <input type="hidden" name="pushEndpoint" />
      <button type="submit" disabled={pending} className={buttonClassName}>
        {pending ? "Saindo..." : "Sair"}
      </button>
    </form>
  );
}

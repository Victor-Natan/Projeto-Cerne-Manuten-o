"use client";

import { signInAction, signOutAction } from "@/app/actions/auth";
import { ActionForm } from "@/app/login/action-form";

export function LoginForm({ message }: { message?: string }) {
  return (
    <div className="space-y-4">
      {message ? (
        <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {message}
        </p>
      ) : null}
      <ActionForm action={signInAction} buttonLabel="Entrar">
        <label className="block space-y-1 text-sm font-medium">
          <span>E-mail</span>
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>Senha</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
          />
        </label>
      </ActionForm>
      <form action={signOutAction}>
        <button
          type="submit"
          className="w-full rounded-md border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50"
        >
          Sair
        </button>
      </form>
    </div>
  );
}

"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";

export async function signInAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  const email = typeof emailValue === "string" ? emailValue.trim() : "";
  const password = typeof passwordValue === "string" ? passwordValue : "";

  if (!email || !password) {
    return { error: "Informe o e-mail e a senha." };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    return { error: "E-mail ou senha inválidos." };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Failed to clear an invalid login session.", signOutError);
    }
    return { error: "Não foi possível validar a sessão. Tente novamente." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to load the profile during login.", profileError);
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Failed to clear a login session after a profile error.", signOutError);
    }
    return { error: "Não foi possível verificar o perfil. Tente novamente." };
  }

  if (!profile?.active) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Failed to sign out an inactive account.", signOutError);
    }
    return { error: "Esta conta está inativa ou ainda não foi cadastrada." };
  }

  if (profile.role === "supervisor") {
    redirect("/painel");
  }

  redirect("/chamados");
}

export async function signOutAction(formData: FormData) {
  const supabase = await createClient();
  const endpointValue = formData.get("pushEndpoint");
  const endpoint = typeof endpointValue === "string" ? endpointValue.trim() : "";
  if (endpoint) {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) {
      console.error("Failed to load the user before removing a push subscription.", userError);
    } else if (user) {
      const { error: subscriptionError } = await supabase
        .from("push_subscriptions")
        .delete()
        .eq("profile_id", user.id)
        .eq("endpoint", endpoint);

      if (subscriptionError) {
        console.error("Failed to remove the device push subscription during sign out.", subscriptionError);
      }
    }
  }

  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error("Failed to sign out.", error);
    throw new Error("Não foi possível encerrar a sessão.");
  }

  redirect("/login");
}

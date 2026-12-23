import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireStaff() {
  await io();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, name, role, active")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Failed to load the authenticated user's profile.", error);
    throw new Error("Não foi possível verificar o perfil autenticado.");
  }

  if (!profile || !profile.active) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Failed to sign out an inactive user.", signOutError);
    }
    redirect("/login?erro=inactive");
  }

  if (
    profile.role !== "cleaning" &&
    profile.role !== "maintenance" &&
    profile.role !== "supervisor"
  ) {
    redirect("/login?erro=supervisor");
  }

  return { supabase, user, profile };
}

export async function requireSupervisor() {
  const staff = await requireStaff();
  if (staff.profile.role !== "supervisor") {
    redirect("/login?erro=supervisor");
  }

  return staff;
}

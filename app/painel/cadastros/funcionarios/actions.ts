"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireSupervisor } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const roles = ["cleaning", "maintenance", "supervisor"] as const;
type ProfileRole = (typeof roles)[number];

function readText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function readPassword(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function isProfileRole(value: string): value is ProfileRole {
  return roles.some((role) => role === value);
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function saveEmployeeAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireSupervisor();
  const id = readText(formData, "id");
  const name = readText(formData, "name");
  const roleValue = readText(formData, "role");
  const activeValue = readText(formData, "active");

  if (!name || name.length > 120) {
    return { error: "Informe um nome de até 120 caracteres." };
  }
  if (!isProfileRole(roleValue)) {
    return { error: "Selecione um perfil válido." };
  }

  if (!id) {
    const email = readText(formData, "email").toLowerCase();
    const password = readPassword(formData, "password");
    if (!isValidEmail(email)) {
      return { error: "Informe um e-mail individual válido para o funcionário." };
    }
    if (password.length < 8) {
      return { error: "A senha inicial deve ter pelo menos 8 caracteres." };
    }

    const admin = createAdminClient();
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name },
      });

    if (createError) {
      console.error("Failed to create an employee Auth account.", createError);
      return {
        error: "Não foi possível criar a conta. Verifique se o e-mail já está cadastrado.",
      };
    }

    const { error: profileError } = await supabase.from("profiles").insert({
      id: created.user.id,
      name,
      role: roleValue,
      active: true,
    });

    if (profileError) {
      console.error("Failed to create the employee profile.", profileError);
      const { error: rollbackError } = await admin.auth.admin.deleteUser(
        created.user.id,
      );
      if (rollbackError) {
        console.error("Failed to remove the Auth user after profile creation failed.", rollbackError);
        return {
          error:
            "O perfil não foi criado e a conta Auth não pôde ser removida. Verifique o Supabase antes de tentar novamente.",
        };
      }
      return { error: "Não foi possível criar o perfil; a conta incompleta foi removida." };
    }

    revalidatePath("/painel/cadastros/funcionarios");
    return { success: "Funcionário cadastrado." };
  }

  if (activeValue !== "true" && activeValue !== "false") {
    return { error: "Os dados do funcionário são inválidos." };
  }
  if (id === user.id && (activeValue !== "true" || roleValue !== "supervisor")) {
    return { error: "Você não pode desativar sua conta nem alterar seu próprio perfil." };
  }

  const { data: existing, error: existingError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (existingError) {
    console.error("Failed to verify an employee profile.", existingError);
    return { error: "Não foi possível verificar o cadastro do funcionário." };
  }
  if (!existing) {
    return { error: "Funcionário não encontrado." };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      name,
      role: roleValue,
      active: activeValue === "true",
    })
    .eq("id", id);

  if (updateError) {
    console.error("Failed to update an employee profile.", updateError);
    return { error: "Não foi possível atualizar o cadastro do funcionário." };
  }

  revalidatePath("/painel/cadastros/funcionarios");
  return { success: "Cadastro do funcionário atualizado." };
}

export async function resetEmployeePasswordAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase } = await requireSupervisor();
  const id = readText(formData, "id");
  const password = readPassword(formData, "password");
  const confirmation = readPassword(formData, "password_confirmation");

  if (!id) {
    return { error: "Funcionário inválido." };
  }
  if (password.length < 8) {
    return { error: "A nova senha deve ter pelo menos 8 caracteres." };
  }
  if (password !== confirmation) {
    return { error: "As senhas informadas não coincidem." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to verify the profile before resetting its password.", profileError);
    return { error: "Não foi possível verificar o cadastro do funcionário." };
  }
  if (!profile) {
    return { error: "Funcionário não encontrado." };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });

  if (error) {
    console.error("Failed to reset an employee password.", error);
    return { error: "Não foi possível redefinir a senha." };
  }

  revalidatePath("/painel/cadastros/funcionarios");
  return { success: "Senha redefinida." };
}

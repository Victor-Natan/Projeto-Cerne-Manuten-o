"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { requireSupervisor } from "@/lib/auth";

function readText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function saveUnitAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase } = await requireSupervisor();
  const id = readText(formData, "id");
  const name = readText(formData, "name");
  const activeValue = readText(formData, "active");

  if (id && !uuidPattern.test(id)) {
    return { error: "Selecione uma unidade válida." };
  }
  if (!name || name.length > 120) {
    return { error: "Informe um nome de até 120 caracteres." };
  }
  if (activeValue !== "true" && activeValue !== "false") {
    return { error: "Selecione se a unidade ficará ativa." };
  }

  if (id) {
    const { data: existing, error: existingError } = await supabase
      .from("units")
      .select("id")
      .eq("id", id)
      .maybeSingle();

    if (existingError) {
      console.error("Failed to verify a unit before updating it.", existingError);
      return { error: "Não foi possível verificar a unidade." };
    }
    if (!existing) {
      return { error: "Unidade não encontrada." };
    }
  }

  const values = { name, active: activeValue === "true" };
  const result = id
    ? await supabase.from("units").update(values).eq("id", id)
    : await supabase.from("units").insert(values);

  if (result.error) {
    console.error("Failed to save a unit.", result.error);
    return { error: "Não foi possível salvar a unidade. Verifique se o nome já existe." };
  }

  revalidatePath("/painel/cadastros/unidades");
  revalidatePath("/painel/cadastros/locais");
  return { success: id ? "Unidade atualizada." : "Unidade criada." };
}

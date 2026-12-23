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

export async function saveLocationAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase } = await requireSupervisor();
  const id = readText(formData, "id");
  const unitId = readText(formData, "unit_id");
  const name = readText(formData, "name");
  const activeValue = readText(formData, "active");

  if ((id && !uuidPattern.test(id)) || !uuidPattern.test(unitId)) {
    return { error: "Selecione um local e uma unidade válidos." };
  }
  if (!name || name.length > 160) {
    return { error: "Informe um nome de até 160 caracteres." };
  }
  if (activeValue !== "true" && activeValue !== "false") {
    return { error: "Selecione se o local ficará ativo." };
  }

  let previousUnitId: string | undefined;
  if (id) {
    const { data: existing, error: existingError } = await supabase
      .from("locations")
      .select("id, unit_id")
      .eq("id", id)
      .maybeSingle();

    if (existingError) {
      console.error("Failed to load the location before updating it.", existingError);
      return { error: "Não foi possível verificar o local." };
    }
    if (!existing) {
      return { error: "O local não existe ou não está disponível." };
    }
    previousUnitId = existing.unit_id;
  }

  const { data: unit, error: unitError } = await supabase
    .from("units")
    .select("id, active")
    .eq("id", unitId)
    .maybeSingle();

  if (unitError) {
    console.error("Failed to validate the selected unit.", unitError);
    return { error: "Não foi possível verificar a unidade selecionada." };
  }
  if (!unit || (!unit.active && previousUnitId !== unitId)) {
    return { error: "Selecione uma unidade ativa." };
  }

  const values = {
    unit_id: unitId,
    name,
    active: activeValue === "true",
  };
  const result = id
    ? await supabase.from("locations").update(values).eq("id", id)
    : await supabase.from("locations").insert(values);

  if (result.error) {
    console.error("Failed to save a location.", result.error);
    return { error: "Não foi possível salvar o local." };
  }

  revalidatePath("/painel/cadastros/locais");
  return { success: id ? "Local atualizado." : "Local criado." };
}

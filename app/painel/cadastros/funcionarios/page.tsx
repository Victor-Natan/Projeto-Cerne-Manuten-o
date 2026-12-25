import { Suspense } from "react";
import { ActionForm } from "@/app/login/action-form";
import { SupervisorShell } from "@/app/painel/supervisor-shell";
import {
  resetEmployeePasswordAction,
  saveEmployeeAction,
} from "@/app/painel/cadastros/funcionarios/actions";
import { requireSupervisor } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

const roleLabels = {
  cleaning: "Limpeza",
  maintenance: "Manutenção",
  supervisor: "Supervisor",
} as const;

export default function EmployeesPage() {
  return (
    <Suspense fallback={<p className="p-8">Carregando funcionários...</p>}>
      <EmployeesContent />
    </Suspense>
  );
}

async function EmployeesContent() {
  const { supabase, profile } = await requireSupervisor();
  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, name, role, active")
    .order("name");

  if (profilesError) {
    console.error("Failed to load employee profiles.", profilesError);
    throw new Error("Não foi possível carregar os funcionários.");
  }

  const admin = createAdminClient();
  const authUsers: Array<{ id: string; email?: string }> = [];
  let page = 1;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 1000,
    });

    if (error) {
      console.error("Failed to load employee email addresses.", error);
      throw new Error("Não foi possível carregar os e-mails dos funcionários.");
    }

    authUsers.push(...data.users);
    if (data.users.length < 1000) {
      break;
    }
    page += 1;
  }

  const emails = new Map(
    authUsers.flatMap((authUser) =>
      authUser.email ? [[authUser.id, authUser.email] as const] : [],
    ),
  );

  return (
    <SupervisorShell name={profile.name} active="employees">
      <section className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold">Funcionários</h1>
          <p className="mt-2 text-sm text-zinc-600">
            Cada funcionário usa seu próprio e-mail e recebe uma senha inicial.
            Cadastros são desativados, nunca apagados.
          </p>
        </div>

        <section className="rounded-lg border border-zinc-200 p-5">
          <h2 className="mb-4 text-lg font-medium">Novo funcionário</h2>
          <ActionForm action={saveEmployeeAction} buttonLabel="Criar funcionário">
            <label className="block space-y-1 text-sm font-medium">
              <span>Nome</span>
              <input
                name="name"
                required
                maxLength={120}
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              />
            </label>
            <label className="block space-y-1 text-sm font-medium">
              <span>E-mail individual</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              />
            </label>
            <label className="block space-y-1 text-sm font-medium">
              <span>Perfil</span>
              <select
                name="role"
                defaultValue="cleaning"
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              >
                {Object.entries(roleLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm font-medium">
              <span>Senha inicial (mínimo 8 caracteres)</span>
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
              />
            </label>
            <input type="hidden" name="active" value="true" />
          </ActionForm>
        </section>

        <ul className="space-y-5">
          {profiles.map((employee) => (
            <li
              key={employee.id}
              className="space-y-6 rounded-lg border border-zinc-200 p-5"
            >
              <div>
                <h2 className="font-medium">{employee.name}</h2>
                <p className="text-sm text-zinc-600">
                  {emails.get(employee.id) ?? "E-mail indisponível"} ·{" "}
                  {employee.active ? "Ativo" : "Inativo"} ·{" "}
                  {roleLabels[employee.role as keyof typeof roleLabels]}
                </p>
              </div>

              <ActionForm action={saveEmployeeAction} buttonLabel="Salvar perfil">
                <input type="hidden" name="id" value={employee.id} />
                <label className="block space-y-1 text-sm font-medium">
                  <span>Nome</span>
                  <input
                    name="name"
                    defaultValue={employee.name}
                    required
                    maxLength={120}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  <span>Perfil</span>
                  <select
                    name="role"
                    defaultValue={employee.role}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  >
                    {Object.entries(roleLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  <span>Status</span>
                  <select
                    name="active"
                    defaultValue={String(employee.active)}
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                  </select>
                </label>
              </ActionForm>

              <ActionForm
                action={resetEmployeePasswordAction}
                buttonLabel="Redefinir senha"
              >
                <input type="hidden" name="id" value={employee.id} />
                <label className="block space-y-1 text-sm font-medium">
                  <span>Nova senha (mínimo 8 caracteres)</span>
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  />
                </label>
                <label className="block space-y-1 text-sm font-medium">
                  <span>Confirme a nova senha</span>
                  <input
                    name="password_confirmation"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    className="w-full rounded-md border border-zinc-300 px-3 py-2 font-normal"
                  />
                </label>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </SupervisorShell>
  );
}

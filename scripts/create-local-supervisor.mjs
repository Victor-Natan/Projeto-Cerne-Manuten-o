import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const name = process.env.LOCAL_SUPERVISOR_NAME?.trim();
const email = process.env.LOCAL_SUPERVISOR_EMAIL?.trim().toLowerCase();
const password = process.env.LOCAL_SUPERVISOR_PASSWORD;

if (!url) {
  console.error("NEXT_PUBLIC_SUPABASE_URL precisa apontar para 127.0.0.1.");
  process.exit(1);
}

let parsedUrl;
try {
  parsedUrl = new URL(url);
} catch {
  console.error("NEXT_PUBLIC_SUPABASE_URL não contém uma URL válida.");
  process.exit(1);
}

if (parsedUrl.hostname !== "127.0.0.1") {
  console.error("Por segurança, este script só pode usar uma URL em 127.0.0.1.");
  process.exit(1);
}

if (!secretKey || !name || !email || !password) {
  console.error(
    "Preencha SUPABASE_SECRET_KEY, LOCAL_SUPERVISOR_NAME, LOCAL_SUPERVISOR_EMAIL e LOCAL_SUPERVISOR_PASSWORD no .env.local.",
  );
  process.exit(1);
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("LOCAL_SUPERVISOR_EMAIL precisa ser um e-mail individual válido.");
  process.exit(1);
}
if (password.length < 8) {
  console.error("LOCAL_SUPERVISOR_PASSWORD precisa ter pelo menos 8 caracteres.");
  process.exit(1);
}

const supabase = createClient(url, secretKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
});

const { data: created, error: createError } =
  await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });

if (createError) {
  console.error("Não foi possível criar o usuário Auth:", createError.message);
  process.exit(1);
}

const { error: profileError } = await supabase.from("profiles").insert({
  id: created.user.id,
  name,
  role: "supervisor",
  active: true,
});

if (profileError) {
  console.error("Não foi possível criar o perfil do supervisor:", profileError.message);
  const { error: rollbackError } = await supabase.auth.admin.deleteUser(
    created.user.id,
  );
  if (rollbackError) {
    console.error("Também não foi possível remover o usuário Auth:", rollbackError.message);
  }
  process.exit(1);
}

console.log(`Supervisor local criado para ${email}.`);

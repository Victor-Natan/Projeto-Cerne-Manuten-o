const cronSecret = process.env.CRON_SECRET;
if (!cronSecret) {
  throw new Error("Preencha CRON_SECRET no .env.local para verificar os alertas.");
}

const endpoint = "http://127.0.0.1:3000/api/internal/request-alerts";
const intervalMs = 60_000;

async function checkAlerts() {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${cronSecret}` },
      signal: AbortSignal.timeout(10_000),
    });
    const result = await response.text();
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${result}`);
    }
    console.log(`[${new Date().toLocaleTimeString()}] ${result}`);
  } catch (error) {
    console.error(
      `[${new Date().toLocaleTimeString()}] Falha ao verificar alertas:`,
      error instanceof Error ? error.message : "erro desconhecido",
    );
  }
}

console.log("Verificação de alertas ativa; próxima chamada em até 1 minuto. Ctrl+C para parar.");
await checkAlerts();

while (true) {
  await new Promise((resolve) => setTimeout(resolve, intervalMs));
  await checkAlerts();
}

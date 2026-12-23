import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifySupervisorsOfOverdueRequest } from "@/lib/web-push";

function hasValidSecret(request: Request) {
  const expectedSecret = process.env.CRON_SECRET;
  const providedAuthorization = request.headers.get("authorization") ?? "";
  if (!expectedSecret || !providedAuthorization.startsWith("Bearer ")) {
    return false;
  }

  const providedSecret = providedAuthorization.slice("Bearer ".length);
  const expected = Buffer.from(expectedSecret);
  const provided = Buffer.from(providedSecret);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export async function POST(request: Request) {
  if (!hasValidSecret(request)) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: overdueRequests, error } = await admin.rpc(
    "claim_overdue_request_alerts",
  );

  if (error) {
    console.error("Failed to claim overdue request alerts.", error);
    return Response.json(
      { error: "Não foi possível verificar os chamados atrasados." },
      { status: 500 },
    );
  }

  const requestIds = (overdueRequests ?? []).map(
    (row: { request_id: string }) => row.request_id,
  );
  await Promise.all(requestIds.map(notifySupervisorsOfOverdueRequest));

  return Response.json({
    checked: true,
    overdueRequests: requestIds.length,
  });
}

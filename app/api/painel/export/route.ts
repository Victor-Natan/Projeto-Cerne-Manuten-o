import { requireSupervisor } from "@/lib/auth";
import { parseDashboardFilters } from "@/lib/dashboard";
import {
  buildRequestsPdf,
  buildRequestsXlsx,
} from "@/lib/request-exports";

export async function GET(request: Request) {
  await requireSupervisor();

  const url = new URL(request.url);
  const format = url.searchParams.get("formato");
  if (format !== "xlsx" && format !== "pdf") {
    return Response.json({ error: "Formato de exportação inválido." }, { status: 400 });
  }

  const filters = parseDashboardFilters(
    Object.fromEntries(url.searchParams.entries()),
  );

  try {
    const buffer =
      format === "xlsx"
        ? await buildRequestsXlsx(filters)
        : await buildRequestsPdf(filters);
    const contentType =
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/pdf";
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="chamados.${format}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(`Failed to generate a ${format} supervisor export.`, error);
    return Response.json(
      { error: "Não foi possível gerar a exportação dos chamados." },
      { status: 500 },
    );
  }
}

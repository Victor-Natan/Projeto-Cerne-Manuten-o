import "server-only";

import ExcelJS from "exceljs";
import { createRequire } from "node:module";
import path from "node:path";
import type { TDocumentDefinitions, TFontDictionary } from "pdfmake/interfaces";
import type { DashboardFilters } from "@/lib/dashboard";
import {
  dashboardCategoryLabels,
  dashboardStatusLabels,
} from "@/lib/dashboard";
import {
  downloadRequestPhoto,
  getRequestsForExport,
  type EnrichedRequest,
} from "@/lib/supervisor-requests";

const requireFromProject = createRequire(path.join(process.cwd(), "package.json"));
const pdfMake = requireFromProject("pdfmake") as {
  addFonts(fonts: TFontDictionary): void;
  setLocalAccessPolicy(policy: (filePath: string) => boolean): void;
  setUrlAccessPolicy(policy: (url: string) => boolean): void;
  createPdf(definition: TDocumentDefinitions): {
    getBuffer(): Promise<Buffer>;
  };
};

const fontPaths = [
  "Roboto-Regular.ttf",
  "Roboto-Medium.ttf",
  "Roboto-Italic.ttf",
  "Roboto-MediumItalic.ttf",
].map((fileName) =>
  path.resolve(
    process.cwd(),
    "node_modules",
    "pdfmake",
    "fonts",
    "Roboto",
    fileName,
  ),
);

pdfMake.addFonts({
  Roboto: {
    normal: fontPaths[0],
    bold: fontPaths[1],
    italics: fontPaths[2],
    bolditalics: fontPaths[3],
  },
});
pdfMake.setLocalAccessPolicy((filePath) =>
  fontPaths.includes(path.resolve(filePath)),
);
pdfMake.setUrlAccessPolicy(() => false);

type RequestExport = {
  request: EnrichedRequest;
  openingPhoto: Buffer;
  resultPhoto: Buffer;
};

function exportDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

async function loadExportData(filters: DashboardFilters): Promise<RequestExport[]> {
  const requests = await getRequestsForExport(filters);
  const exports: RequestExport[] = [];
  const batchSize = 6;

  for (let index = 0; index < requests.length; index += batchSize) {
    const batch = requests.slice(index, index + batchSize);
    const photos = await Promise.all(
      batch.map(async (request) => {
        const [openingPhoto, resultPhoto] = await Promise.all([
          downloadRequestPhoto(request.photo_path),
          request.result_photo_path
            ? downloadRequestPhoto(request.result_photo_path)
            : Promise.resolve(Buffer.alloc(0)),
        ]);
        return { request, openingPhoto, resultPhoto };
      }),
    );
    exports.push(...photos);
  }

  return exports;
}

function safeSpreadsheetText(value: string | null | undefined) {
  const text = value ?? "";
  return /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text;
}

export async function buildRequestsXlsx(filters: DashboardFilters) {
  const data = await loadExportData(filters);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Sistema de Manutenção";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Chamados");
  sheet.columns = [
    { header: "Chamado", key: "id", width: 14 },
    { header: "Unidade", key: "unit", width: 24 },
    { header: "Local", key: "location", width: 24 },
    { header: "Categoria", key: "category", width: 16 },
    { header: "Status", key: "status", width: 20 },
    { header: "Descrição da abertura", key: "openingDescription", width: 42 },
    { header: "Responsável", key: "assignee", width: 24 },
    { header: "Aberto em", key: "created", width: 20 },
    { header: "Aceito em", key: "accepted", width: 20 },
    { header: "Chegada", key: "onSite", width: 20 },
    { header: "Concluído em", key: "completed", width: 20 },
    { header: "Cancelado em", key: "cancelled", width: 20 },
    { header: "Resultado do serviço", key: "result", width: 42 },
    { header: "Nota", key: "rating", width: 10 },
    { header: "Motivo", key: "reason", width: 40 },
    { header: "Foto da abertura", key: "openingPhoto", width: 20 },
    { header: "Foto do resultado", key: "resultPhoto", width: 20 },
  ];
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1D4ED8" },
  };

  for (const entry of data) {
    const request = entry.request;
    const rowNumber = sheet.rowCount + 1;
    sheet.addRow({
      id: safeSpreadsheetText(request.id),
      unit: safeSpreadsheetText(request.unitName),
      location: safeSpreadsheetText(request.locationName),
      category: safeSpreadsheetText(
        dashboardCategoryLabels[request.category as keyof typeof dashboardCategoryLabels] ??
          request.category,
      ),
      status: safeSpreadsheetText(
        dashboardStatusLabels[request.status as keyof typeof dashboardStatusLabels] ??
          request.status,
      ),
      openingDescription: safeSpreadsheetText(request.description),
      assignee: safeSpreadsheetText(request.assignedName),
      created: exportDate(request.created_at),
      accepted: exportDate(request.accepted_at),
      onSite: exportDate(request.on_site_at),
      completed: exportDate(request.completed_at),
      cancelled: exportDate(request.cancelled_at),
      result: safeSpreadsheetText(request.result_description),
      rating: request.feedback?.rating ?? "",
      reason: safeSpreadsheetText(request.feedback?.reason),
      openingPhoto: "",
      resultPhoto: "",
    });
    sheet.getRow(rowNumber).height = 68;
    const openingImageId = workbook.addImage({
      base64: entry.openingPhoto.toString("base64"),
      extension: "jpeg",
    });
    sheet.addImage(openingImageId, {
      tl: { col: 14, row: rowNumber - 1 },
      ext: { width: 110, height: 82 },
      editAs: "oneCell",
    });
    if (entry.resultPhoto.length > 0) {
      const resultImageId = workbook.addImage({
        base64: entry.resultPhoto.toString("base64"),
        extension: "jpeg",
      });
      sheet.addImage(resultImageId, {
        tl: { col: 15, row: rowNumber - 1 },
        ext: { width: 110, height: 82 },
        editAs: "oneCell",
      });
    }
    sheet.getRow(rowNumber).alignment = { vertical: "top", wrapText: true };
  }

  sheet.autoFilter = {
    from: "A1",
    to: `P${sheet.rowCount}`,
  };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function imageData(buffer: Buffer) {
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

export async function buildRequestsPdf(filters: DashboardFilters) {
  const data = await loadExportData(filters);
  const content: TDocumentDefinitions["content"] = [];

  for (const [index, entry] of data.entries()) {
    const request = entry.request;
    if (index > 0) {
      content.push({ text: "", pageBreak: "before" });
    }
    content.push(
      { text: `Chamado ${request.id.slice(0, 8)}`, style: "title" },
      {
        text: `${request.unitName} · ${request.locationName} · ${dashboardCategoryLabels[request.category as keyof typeof dashboardCategoryLabels] ?? request.category}`,
        style: "subtitle",
      },
      {
        columns: [
          { text: `Responsável: ${request.assignedName}` },
          {
            text: `Status: ${dashboardStatusLabels[request.status as keyof typeof dashboardStatusLabels] ?? request.status}`,
          },
        ],
        margin: [0, 0, 0, 8],
      },
      {
        text: [
          `Aberto em ${exportDate(request.created_at)}`,
          `Aceito em ${exportDate(request.accepted_at)}`,
          `Chegada ${exportDate(request.on_site_at)}`,
          `Concluído em ${exportDate(request.completed_at)}`,
          `Cancelado em ${exportDate(request.cancelled_at)}`,
        ].join("  |  "),
        margin: [0, 0, 0, 12],
      },
      { text: "Descrição da abertura", style: "heading" },
      { text: request.description, margin: [0, 2, 0, 8] },
      { image: imageData(entry.openingPhoto), fit: [420, 180], margin: [0, 0, 0, 10] },
      { text: "Resultado do serviço", style: "heading" },
      {
        text:
          request.result_description ??
          "Este chamado ainda não tem resultado de serviço registrado.",
        margin: [0, 2, 0, 8],
      },
    );
    if (entry.resultPhoto.length > 0) {
      content.push({
        image: imageData(entry.resultPhoto),
        fit: [420, 180],
        margin: [0, 0, 0, 10],
      });
    }
    content.push(
      { text: "Feedback", style: "heading" },
      {
        text: request.feedback
          ? `Nota: ${request.feedback.rating.toLocaleString("pt-BR")} / 5`
          : "Sem avaliação",
        margin: [0, 2, 0, 4],
      },
      {
        text: request.feedback?.reason ?? "Motivo não informado.",
        margin: [0, 0, 0, 8],
      },
    );
  }

  if (data.length === 0) {
    content.push({ text: "Nenhum chamado encontrado com esses filtros." });
  }

  const definition: TDocumentDefinitions = {
    content,
    defaultStyle: { font: "Roboto", fontSize: 9 },
    styles: {
      title: { fontSize: 17, bold: true, color: "#1d4ed8", margin: [0, 0, 0, 4] },
      subtitle: { fontSize: 10, color: "#52525b", margin: [0, 0, 0, 8] },
      heading: { fontSize: 11, bold: true, margin: [0, 4, 0, 2] },
    },
    pageMargins: [36, 36, 36, 36],
    info: {
      title: "Chamados",
      author: "Sistema de Manutenção",
    },
  };

  return pdfMake.createPdf(definition).getBuffer();
}

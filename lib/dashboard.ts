import "server-only";

export const dashboardPageSize = 20;

export type DashboardFilters = {
  unitId: string;
  category: string;
  status: string;
  from: string;
  to: string;
  page: number;
};

export const dashboardStatuses = [
  "pending",
  "accepted",
  "on_site",
  "completed",
  "cancelled",
] as const;

export const dashboardCategories = ["cleaning", "maintenance"] as const;

export const dashboardCategoryLabels: Record<(typeof dashboardCategories)[number], string> = {
  cleaning: "Limpeza",
  maintenance: "Manutenção",
};

export const dashboardStatusLabels: Record<(typeof dashboardStatuses)[number], string> = {
  pending: "Pendente",
  accepted: "Aceito",
  on_site: "Equipe no local",
  completed: "Concluído",
  cancelled: "Cancelado",
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const saoPauloDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function readSingleParam(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

function validDate(value: string) {
  if (!datePattern.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseDashboardFilters(
  searchParams: Record<string, string | string[] | undefined>,
): DashboardFilters {
  const rawUnit = readSingleParam(searchParams.unit);
  const rawCategory = readSingleParam(searchParams.category);
  const rawStatus = readSingleParam(searchParams.status);
  const rawFrom = readSingleParam(searchParams.from);
  const rawTo = readSingleParam(searchParams.to);
  const rawPage = Number(readSingleParam(searchParams.page));

  const from = validDate(rawFrom) ? rawFrom : "";
  const to = validDate(rawTo) ? rawTo : "";
  const validRange = !from || !to || from <= to;

  return {
    unitId: uuidPattern.test(rawUnit) ? rawUnit : "",
    category: dashboardCategories.includes(
      rawCategory as (typeof dashboardCategories)[number],
    )
      ? rawCategory
      : "",
    status: dashboardStatuses.includes(rawStatus as (typeof dashboardStatuses)[number])
      ? rawStatus
      : "",
    from: validRange ? from : "",
    to: validRange ? to : "",
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1,
  };
}

function localDateBoundary(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  const parts = saoPauloDateFormatter.formatToParts(new Date(targetUtc));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  const localAsUtc = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  const zoneOffset = localAsUtc - targetUtc;
  return new Date(targetUtc - zoneOffset).toISOString();
}

export function getDashboardDateRange(filters: DashboardFilters) {
  let from: string | undefined;
  let to: string | undefined;

  if (filters.from) {
    from = localDateBoundary(filters.from);
  }
  if (filters.to) {
    const [year, month, day] = filters.to.split("-").map(Number);
    const followingDay = new Date(Date.UTC(year, month - 1, day + 1))
      .toISOString()
      .slice(0, 10);
    to = localDateBoundary(followingDay);
  }

  return { from, to };
}

export function toDashboardSearchParams(
  filters: DashboardFilters,
  overrides: Partial<DashboardFilters> = {},
) {
  const values = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (values.unitId) params.set("unit", values.unitId);
  if (values.category) params.set("category", values.category);
  if (values.status) params.set("status", values.status);
  if (values.from) params.set("from", values.from);
  if (values.to) params.set("to", values.to);
  if (values.page > 1) params.set("page", String(values.page));
  return params.toString();
}

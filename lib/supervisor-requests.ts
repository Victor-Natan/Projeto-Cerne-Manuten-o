import "server-only";

import type { DashboardFilters } from "@/lib/dashboard";
import { dashboardPageSize, getDashboardDateRange } from "@/lib/dashboard";
import { createAdminClient } from "@/lib/supabase/admin";

export type DashboardRequest = {
  id: string;
  location_id: string;
  category: string;
  description: string;
  photo_path: string;
  status: string;
  assigned_to: string | null;
  result_description: string | null;
  result_photo_path: string | null;
  created_at: string;
  accepted_at: string | null;
  on_site_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
};

export type RequestFeedback = {
  request_id: string;
  rating: number;
  reason: string;
  created_at: string;
};

export type EnrichedRequest = DashboardRequest & {
  locationName: string;
  unitName: string;
  assignedName: string;
  feedback: RequestFeedback | null;
};

export type UnitOption = {
  id: string;
  name: string;
};

type LocationRow = {
  id: string;
  name: string;
  unit_id: string;
};

type UnitRow = {
  id: string;
  name: string;
};

type ProfileRow = {
  id: string;
  name: string;
};

const queryPageSize = 500;

async function getLocationIdsForUnit(unitId: string) {
  const admin = createAdminClient();
  const ids: string[] = [];
  let start = 0;

  while (true) {
    const { data, error } = await admin
      .from("locations")
      .select("id")
      .eq("unit_id", unitId)
      .range(start, start + queryPageSize - 1);

    if (error) {
      console.error("Failed to load locations for a dashboard unit filter.", error);
      throw new Error("Não foi possível aplicar o filtro de unidade.");
    }

    ids.push(...data.map((location) => location.id));
    if (data.length < queryPageSize) {
      return ids;
    }
    start += queryPageSize;
  }
}

export async function getDashboardUnits(): Promise<UnitOption[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("units")
    .select("id, name")
    .order("name", { ascending: true });

  if (error) {
    console.error("Failed to load units for the supervisor dashboard.", error);
    throw new Error("Não foi possível carregar as unidades.");
  }

  return data as UnitOption[];
}

export async function getDashboardSummary(
  filters: DashboardFilters,
): Promise<{ average: number | null; count: number }> {
  if (filters.status && filters.status !== "completed") {
    return { average: null, count: 0 };
  }

  const admin = createAdminClient();
  const locationIds = filters.unitId
    ? await getLocationIdsForUnit(filters.unitId)
    : undefined;
  if (filters.unitId && locationIds?.length === 0) {
    return { average: null, count: 0 };
  }

  const range = getDashboardDateRange(filters);
  let start = 0;
  let count = 0;
  let sum = 0;

  while (true) {
    let query = admin
      .from("request_feedback")
      .select("rating, requests!inner(location_id, category, status, created_at)", {
        count: "exact",
      })
      .eq("requests.status", "completed");

    if (filters.category) {
      query = query.eq("requests.category", filters.category);
    }
    if (range.from) {
      query = query.gte("requests.created_at", range.from);
    }
    if (range.to) {
      query = query.lt("requests.created_at", range.to);
    }
    if (locationIds) {
      query = query.in("requests.location_id", locationIds);
    }

    const { data, error } = await query.range(start, start + queryPageSize - 1);
    if (error) {
      console.error("Failed to calculate the filtered request rating average.", error);
      throw new Error("Não foi possível calcular a média das avaliações.");
    }

    for (const feedback of data) {
      const rating = Number(feedback.rating);
      if (Number.isFinite(rating)) {
        sum += rating;
        count += 1;
      }
    }

    if (data.length < queryPageSize) {
      break;
    }
    start += queryPageSize;
  }

  return {
    average: count > 0 ? sum / count : null,
    count,
  };
}

export async function getDashboardRequestCounts(
  filters: DashboardFilters,
): Promise<{ pending: number; inProgress: number; completed: number }> {
  const locationIds = filters.unitId
    ? await getLocationIdsForUnit(filters.unitId)
    : undefined;
  if (filters.unitId && locationIds?.length === 0) {
    return { pending: 0, inProgress: 0, completed: 0 };
  }

  const range = getDashboardDateRange(filters);
  const count = async (statuses: string[]) => {
    let query = createAdminClient()
      .from("requests")
      .select("id", { count: "exact", head: true })
      .in("status", statuses);

    if (filters.status) query = query.eq("status", filters.status);
    if (filters.category) query = query.eq("category", filters.category);
    if (range.from) query = query.gte("created_at", range.from);
    if (range.to) query = query.lt("created_at", range.to);
    if (locationIds) query = query.in("location_id", locationIds);

    const { count: result, error } = await query;
    if (error) {
      console.error("Failed to count dashboard requests by status.", error);
      throw new Error("Não foi possível calcular os chamados por status.");
    }
    return result ?? 0;
  };

  const [pending, inProgress, completed] = await Promise.all([
    count(["pending"]),
    count(["accepted", "on_site"]),
    count(["completed"]),
  ]);

  return { pending, inProgress, completed };
}

export async function getDashboardRequests(
  filters: DashboardFilters,
): Promise<{ requests: EnrichedRequest[]; total: number }> {
  const admin = createAdminClient();
  const locationIds = filters.unitId
    ? await getLocationIdsForUnit(filters.unitId)
    : undefined;
  if (filters.unitId && locationIds?.length === 0) {
    return { requests: [], total: 0 };
  }

  const start = (filters.page - 1) * dashboardPageSize;
  const baseQuery = admin
    .from("requests")
    .select(
      "id, location_id, category, description, photo_path, status, assigned_to, result_description, result_photo_path, created_at, accepted_at, on_site_at, completed_at, cancelled_at",
      { count: "exact" },
    );
  const range = getDashboardDateRange(filters);
  let query = baseQuery;
  if (filters.category) query = query.eq("category", filters.category);
  if (filters.status) query = query.eq("status", filters.status);
  if (range.from) query = query.gte("created_at", range.from);
  if (range.to) query = query.lt("created_at", range.to);
  if (locationIds) query = query.in("location_id", locationIds);
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(start, start + dashboardPageSize - 1);

  if (error) {
    console.error("Failed to load supervisor dashboard requests.", error);
    throw new Error("Não foi possível carregar os chamados do painel.");
  }

  const requests = data as DashboardRequest[];
  const requestIds = requests.map((request) => request.id);
  const locationIdSet = [...new Set(requests.map((request) => request.location_id))];
  const profileIds = [
    ...new Set(
      requests.flatMap((request) =>
        request.assigned_to ? [request.assigned_to] : [],
      ),
    ),
  ];
  const [locationsResult, feedbackResult, profilesResult] = await Promise.all([
    locationIdSet.length
      ? admin.from("locations").select("id, name, unit_id").in("id", locationIdSet)
      : Promise.resolve({ data: [], error: null }),
    requestIds.length
      ? admin
          .from("request_feedback")
          .select("request_id, rating, reason, created_at")
          .in("request_id", requestIds)
      : Promise.resolve({ data: [], error: null }),
    profileIds.length
      ? admin.from("profiles").select("id, name").in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (locationsResult.error) {
    console.error("Failed to load dashboard request locations.", locationsResult.error);
    throw new Error("Não foi possível carregar os locais dos chamados.");
  }
  if (feedbackResult.error) {
    console.error("Failed to load supervisor-visible request feedback.", feedbackResult.error);
    throw new Error("Não foi possível carregar as avaliações.");
  }
  if (profilesResult.error) {
    console.error("Failed to load dashboard request assignees.", profilesResult.error);
    throw new Error("Não foi possível carregar os responsáveis.");
  }

  const locationRows = locationsResult.data as LocationRow[];
  const unitIds = [...new Set(locationRows.map((location) => location.unit_id))];
  const { data: units, error: unitsError } = unitIds.length
    ? await admin.from("units").select("id, name").in("id", unitIds)
    : { data: [], error: null };

  if (unitsError) {
    console.error("Failed to load dashboard request units.", unitsError);
    throw new Error("Não foi possível carregar as unidades dos chamados.");
  }

  const locationsById = new Map(locationRows.map((location) => [location.id, location]));
  const unitsById = new Map(
    (units as UnitRow[]).map((unit) => [unit.id, unit.name]),
  );
  const profilesById = new Map(
    (profilesResult.data as ProfileRow[]).map((profile) => [profile.id, profile.name]),
  );
  const feedbackByRequestId = new Map(
    (feedbackResult.data as RequestFeedback[]).map((feedback) => [
      feedback.request_id,
      feedback,
    ]),
  );

  return {
    total: count ?? 0,
    requests: requests.map((request) => {
      const location = locationsById.get(request.location_id);
      return {
        ...request,
        locationName: location?.name ?? "Local",
        unitName: unitsById.get(location?.unit_id ?? "") ?? "Unidade",
        assignedName: profilesById.get(request.assigned_to ?? "") ?? "Não atribuído",
        feedback: feedbackByRequestId.get(request.id) ?? null,
      };
    }),
  };
}

export async function getRequestsForExport(
  filters: DashboardFilters,
): Promise<EnrichedRequest[]> {
  const admin = createAdminClient();
  const locationIds = filters.unitId
    ? await getLocationIdsForUnit(filters.unitId)
    : undefined;
  if (filters.unitId && locationIds?.length === 0) {
    return [];
  }

  const range = getDashboardDateRange(filters);
  const requests: DashboardRequest[] = [];
  let start = 0;

  while (true) {
    let query = admin
      .from("requests")
      .select(
        "id, location_id, category, description, photo_path, status, assigned_to, result_description, result_photo_path, created_at, accepted_at, on_site_at, completed_at, cancelled_at",
      )
      .order("created_at", { ascending: false });

    if (filters.category) {
      query = query.eq("category", filters.category);
    }
    if (filters.status) {
      query = query.eq("status", filters.status);
    }
    if (range.from) {
      query = query.gte("created_at", range.from);
    }
    if (range.to) {
      query = query.lt("created_at", range.to);
    }
    if (locationIds) {
      query = query.in("location_id", locationIds);
    }

    const { data, error } = await query.range(start, start + queryPageSize - 1);
    if (error) {
      console.error("Failed to load requests for export.", error);
      throw new Error("Não foi possível carregar os chamados para exportação.");
    }

    requests.push(...(data as DashboardRequest[]));
    if (data.length < queryPageSize) {
      break;
    }
    start += queryPageSize;
  }

  const requestIds = requests.map((request) => request.id);
  if (requestIds.length === 0) {
    return [];
  }

  const locationIdsForRows = [...new Set(requests.map((request) => request.location_id))];
  const profileIds = [
    ...new Set(
      requests.flatMap((request) =>
        request.assigned_to ? [request.assigned_to] : [],
      ),
    ),
  ];
  const [locationsResult, feedbackResult, profilesResult] = await Promise.all([
    admin.from("locations").select("id, name, unit_id").in("id", locationIdsForRows),
    admin
      .from("request_feedback")
      .select("request_id, rating, reason, created_at")
      .in("request_id", requestIds),
    profileIds.length
      ? admin.from("profiles").select("id, name").in("id", profileIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (locationsResult.error || feedbackResult.error || profilesResult.error) {
    const error =
      locationsResult.error ?? feedbackResult.error ?? profilesResult.error;
    console.error("Failed to load related completed request export data.", error);
    throw new Error("Não foi possível carregar os dados da exportação.");
  }

  const locationRows = locationsResult.data as LocationRow[];
  const unitIds = [...new Set(locationRows.map((location) => location.unit_id))];
  const { data: units, error: unitsError } = unitIds.length
    ? await admin.from("units").select("id, name").in("id", unitIds)
    : { data: [], error: null };
  if (unitsError) {
    console.error("Failed to load units for completed request export.", unitsError);
    throw new Error("Não foi possível carregar as unidades da exportação.");
  }

  const locationsById = new Map(locationRows.map((location) => [location.id, location]));
  const unitsById = new Map(
    (units as UnitRow[]).map((unit) => [unit.id, unit.name]),
  );
  const profilesById = new Map(
    (profilesResult.data as ProfileRow[]).map((profile) => [profile.id, profile.name]),
  );
  const feedbackByRequestId = new Map(
    (feedbackResult.data as RequestFeedback[]).map((feedback) => [
      feedback.request_id,
      feedback,
    ]),
  );

  return requests.map((request) => {
    const location = locationsById.get(request.location_id);
    return {
      ...request,
      locationName: location?.name ?? "Local",
      unitName: unitsById.get(location?.unit_id ?? "") ?? "Unidade",
      assignedName: profilesById.get(request.assigned_to ?? "") ?? "Não atribuído",
      feedback: feedbackByRequestId.get(request.id) ?? null,
    };
  });
}

export async function downloadRequestPhoto(path: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from("request-photos").download(path);
  if (error) {
    console.error("Failed to load a request photo for supervisor export.", error);
    throw new Error("Não foi possível carregar uma foto dos chamados para exportação.");
  }
  return Buffer.from(await data.arrayBuffer());
}

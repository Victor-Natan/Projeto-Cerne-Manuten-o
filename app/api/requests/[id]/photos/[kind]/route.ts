import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const requestIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id, kind } = await params;
  if (!requestIdPattern.test(id) || (kind !== "request" && kind !== "result")) {
    return new Response(null, { status: 404 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(null, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("active, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to verify the profile for a request photo.", profileError);
    return new Response(null, { status: 500 });
  }
  if (
    !profile?.active ||
    (profile.role !== "cleaning" &&
      profile.role !== "maintenance" &&
      profile.role !== "supervisor")
  ) {
    return new Response(null, { status: 403 });
  }

  const { data: request, error: requestError } = await supabase
    .from("requests")
    .select("photo_path, result_photo_path")
    .eq("id", id)
    .maybeSingle();

  if (requestError) {
    console.error("Failed to authorize access to a request photo.", requestError);
    return new Response(null, { status: 500 });
  }
  if (!request) {
    return new Response(null, { status: 404 });
  }

  const photoPath =
    kind === "request" ? request.photo_path : request.result_photo_path;
  if (!photoPath) {
    return new Response(null, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: photo, error: photoError } = await admin.storage
    .from("request-photos")
    .download(photoPath);

  if (photoError) {
    console.error("Failed to read an authorized request photo.", photoError);
    return new Response(null, { status: 502 });
  }

  return new Response(await photo.arrayBuffer(), {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Type": "image/jpeg",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

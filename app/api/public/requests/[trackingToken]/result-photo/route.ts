import { createAdminClient } from "@/lib/supabase/admin";

const trackingTokenPattern = /^[0-9a-f]{48}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ trackingToken: string }> },
) {
  const { trackingToken } = await params;
  if (!trackingTokenPattern.test(trackingToken)) {
    return new Response(null, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: request, error: requestError } = await admin
    .from("requests")
    .select("result_photo_path")
    .eq("tracking_token", trackingToken)
    .eq("status", "completed")
    .maybeSingle();

  if (requestError) {
    console.error("Failed to validate a tracking token for the result photo.", requestError);
    return new Response(null, { status: 500 });
  }
  if (!request?.result_photo_path) {
    return new Response(null, { status: 404 });
  }

  const { data: photo, error: photoError } = await admin.storage
    .from("request-photos")
    .download(request.result_photo_path);

  if (photoError) {
    console.error("Failed to read a public result photo.", photoError);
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

import "server-only";

import { sendNotification } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

type SubscriptionRow = {
  id: string;
  endpoint: string;
  keys: unknown;
};

type StoredSubscription = {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
};

function isAllowedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const host = url.hostname.toLowerCase();
    const supportedHost =
      host === "fcm.googleapis.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host === "push.services.mozilla.com" ||
      host === "web.push.apple.com" ||
      host.endsWith(".push.apple.com") ||
      host.endsWith(".notify.windows.com");

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      supportedHost
    );
  } catch {
    return false;
  }
}

function readStoredSubscription(row: SubscriptionRow): StoredSubscription | null {
  if (!isAllowedPushEndpoint(row.endpoint) || typeof row.keys !== "object" || !row.keys) {
    return null;
  }

  const keys = row.keys as Record<string, unknown>;
  if (
    typeof keys.p256dh !== "string" ||
    !/^[A-Za-z0-9_-]{80,100}$/.test(keys.p256dh) ||
    typeof keys.auth !== "string" ||
    !/^[A-Za-z0-9_-]{16,32}$/.test(keys.auth)
  ) {
    return null;
  }

  return {
    endpoint: row.endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
  };
}

function getVapidDetails() {
  const subject = process.env.WEB_PUSH_SUBJECT;
  const publicKey = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;

  if (
    !subject ||
    !publicKey ||
    !privateKey ||
    (!subject.startsWith("mailto:") && !subject.startsWith("https://"))
  ) {
    console.error("Web Push VAPID settings are missing or invalid.");
    return null;
  }

  return { subject, publicKey, privateKey };
}

async function sendToProfiles(profileIds: string[], message: PushMessage) {
  if (profileIds.length === 0) {
    return { attempted: 0, delivered: 0 };
  }

  const admin = createAdminClient();
  const { data: subscriptions, error: subscriptionsError } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, keys")
    .in("profile_id", profileIds);

  if (subscriptionsError) {
    console.error("Failed to load Web Push subscriptions.", subscriptionsError);
    return { attempted: 0, delivered: 0 };
  }

  if (!subscriptions?.length) {
    return { attempted: 0, delivered: 0 };
  }

  const vapidDetails = getVapidDetails();
  if (!vapidDetails) {
    return { attempted: subscriptions.length, delivered: 0 };
  }

  let delivered = 0;
  await Promise.all(
    (subscriptions as SubscriptionRow[]).map(async (row) => {
      const subscription = readStoredSubscription(row);
      if (!subscription) {
        console.error("Skipped an invalid Web Push subscription.", { id: row.id });
        return;
      }

      try {
        await sendNotification(
          subscription,
          JSON.stringify(message),
          {
            vapidDetails,
            timeout: 8_000,
            TTL: 3600,
            urgency: "high",
          },
        );
        delivered += 1;
      } catch (error) {
        const statusCode =
          typeof error === "object" &&
          error !== null &&
          "statusCode" in error &&
          typeof error.statusCode === "number"
            ? error.statusCode
            : undefined;

        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await admin
            .from("push_subscriptions")
            .delete()
            .eq("id", row.id);
          if (deleteError) {
            console.error("Failed to remove an expired Web Push subscription.", {
              id: row.id,
              error: deleteError,
            });
          }
          return;
        }

        console.error("Failed to send a Web Push notification.", {
          id: row.id,
          statusCode,
          message: error instanceof Error ? error.message : "Unknown push error",
        });
      }
    }),
  );

  return { attempted: subscriptions.length, delivered };
}

export async function notifyRequestCategory(requestId: string) {
  try {
    const admin = createAdminClient();
    const { data: request, error: requestError } = await admin
      .from("requests")
      .select("category")
      .eq("id", requestId)
      .maybeSingle();

    if (requestError) {
      console.error("Failed to load the request category for push notification.", requestError);
      return;
    }
    if (!request) {
      console.error("The request for push notification no longer exists.", { requestId });
      return;
    }

    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select("id")
      .eq("role", request.category)
      .eq("active", true);

    if (profilesError) {
      console.error("Failed to load active staff for request notification.", profilesError);
      return;
    }

    const categoryName = request.category === "cleaning" ? "limpeza" : "manutenção";
    await sendToProfiles(
      profiles.map((profile) => profile.id),
      {
        title: "Novo chamado disponível",
        body: `Há um chamado de ${categoryName} aguardando atendimento.`,
        url: `/chamados/${requestId}`,
        tag: `request-${requestId}`,
      },
    );
  } catch (error) {
    console.error("Push notification failed without affecting the request.", {
      requestId,
      message: error instanceof Error ? error.message : "Unknown push error",
    });
  }
}

export async function notifySupervisorsOfOverdueRequest(requestId: string) {
  try {
    const admin = createAdminClient();
    const { data: profiles, error: profilesError } = await admin
      .from("profiles")
      .select("id")
      .eq("role", "supervisor")
      .eq("active", true);

    if (profilesError) {
      console.error("Failed to load active supervisors for overdue alert.", profilesError);
      return;
    }

    await sendToProfiles(
      profiles.map((profile) => profile.id),
      {
        title: "Chamado aguardando aceite",
        body: "Um chamado pendente ultrapassou o tempo configurado sem aceite.",
        url: `/chamados/${requestId}`,
        tag: `overdue-${requestId}`,
      },
    );
  } catch (error) {
    console.error("Could not send an overdue request notification.", {
      requestId,
      message: error instanceof Error ? error.message : "Unknown push error",
    });
  }
}

export function isValidPushEndpoint(endpoint: string) {
  return endpoint.length <= 4096 && isAllowedPushEndpoint(endpoint);
}

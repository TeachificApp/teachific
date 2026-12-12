import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { users } from "../../drizzle/schema";
import { getDb } from "../db";
import { ENV } from "./env";
import { emailWrapper, sendEmail } from "./email";
import { logAdminNotification } from "../lib/logAdminNotification";

export type NotificationPayload = {
  title: string;
  content: string;
};

const TITLE_MAX_LENGTH = 1200;
const CONTENT_MAX_LENGTH = 20000;

const trimValue = (value: string): string => value.trim();
const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const validatePayload = (input: NotificationPayload): NotificationPayload => {
  if (!isNonEmptyString(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required.",
    });
  }
  if (!isNonEmptyString(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required.",
    });
  }

  const title = trimValue(input.title);
  const content = trimValue(input.content);

  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`,
    });
  }

  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`,
    });
  }

  return { title, content };
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

/** OWNER_NOTIFICATION_EMAIL, else the platform owner's account email. */
async function resolveOwnerEmail(): Promise<string | null> {
  const configured = process.env.OWNER_NOTIFICATION_EMAIL?.trim();
  if (configured) return configured;
  try {
    const db = await getDb();
    if (!db) return null;
    const byOpenId = ENV.ownerOpenId
      ? await db.select({ email: users.email }).from(users).where(eq(users.openId, ENV.ownerOpenId)).limit(1)
      : [];
    if (byOpenId[0]?.email) return byOpenId[0].email;
    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.role, "site_owner")).limit(1);
    return owner?.email ?? null;
  } catch {
    return null;
  }
}

/**
 * Sends a platform-owner notification by email (SendGrid), replacing the old
 * Manus notification service. Returns `true` if the email was accepted,
 * `false` otherwise. Validation errors bubble up as TRPC errors.
 */
export async function notifyOwner(
  payload: NotificationPayload
): Promise<boolean> {
  const { title, content } = validatePayload(payload);
  // Keep a copy in the platform admin notification list (header bell and
  // /admin/notifications) even when no owner email is configured.
  await logAdminNotification({ title, content, source: "system" });
  const to = await resolveOwnerEmail();
  if (!to) {
    console.warn("[Notification] No owner email configured (set OWNER_NOTIFICATION_EMAIL); skipping.");
    return false;
  }
  try {
    return await sendEmail({
      to: { name: "Course360 owner", email: to },
      subject: title.slice(0, 200),
      htmlBody: emailWrapper(`<h2 style="margin:0 0 12px">${escapeHtml(title)}</h2><div style="white-space:pre-wrap">${escapeHtml(content)}</div>`),
    });
  } catch (error) {
    console.warn("[Notification] Owner email failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

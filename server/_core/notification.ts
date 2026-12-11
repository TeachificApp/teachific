import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { users } from "../../drizzle/schema";
import { getDb } from "../db";
import { ENV } from "./env";
import { emailWrapper, sendEmail } from "./email";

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

const splitEmails = (value: string | undefined) =>
  (value ?? "").split(/[,;\s]+/).map(e => e.trim()).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));

/** OWNER_NOTIFICATION_EMAIL, else the platform owner's account email. */
async function resolveOwnerEmails(): Promise<string[]> {
  const configured = splitEmails(process.env.OWNER_NOTIFICATION_EMAIL);
  if (configured.length) return configured;
  try {
    const db = await getDb();
    if (!db) return [];
    const byOpenId = ENV.ownerOpenId
      ? await db.select({ email: users.email }).from(users).where(eq(users.openId, ENV.ownerOpenId)).limit(1)
      : [];
    if (byOpenId[0]?.email) return [byOpenId[0].email];
    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.role, "site_owner")).limit(1);
    return owner?.email ? [owner.email] : [];
  } catch {
    return [];
  }
}

/**
 * Everyone who receives platform alerts: the owner (OWNER_NOTIFICATION_EMAIL,
 * else the owner account) plus the platform admin (PLATFORM_ADMIN_EMAIL, default
 * admin@course360.app). Both variables accept a comma-separated list.
 */
export async function resolveAlertRecipients(): Promise<string[]> {
  const admin = splitEmails(process.env.PLATFORM_ADMIN_EMAIL ?? "admin@course360.app");
  const all = [...(await resolveOwnerEmails()), ...admin];
  const seen = new Set<string>();
  return all.filter(email => {
    const key = email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Emails a ready-made alert (HTML body inside the platform wrapper) to every alert recipient. */
export async function sendAdminAlertEmail(subject: string, innerHtml: string): Promise<boolean> {
  const recipients = await resolveAlertRecipients();
  if (!recipients.length) {
    console.warn("[Notification] No owner/admin email configured (set OWNER_NOTIFICATION_EMAIL / PLATFORM_ADMIN_EMAIL); skipping.");
    return false;
  }
  let delivered = false;
  for (const email of recipients) {
    try {
      const ok = await sendEmail({
        to: { name: "Course360 admin", email },
        subject: subject.slice(0, 200),
        htmlBody: emailWrapper(innerHtml),
      });
      delivered = delivered || ok;
    } catch (error) {
      console.warn(`[Notification] Alert email to ${email} failed:`, error instanceof Error ? error.message : error);
    }
  }
  return delivered;
}

/**
 * Sends a platform notification by email (SendGrid) to the owner and the
 * platform admin, replacing the old Manus notification service. Returns `true` if the email was accepted,
 * `false` otherwise. Validation errors bubble up as TRPC errors.
 */
export async function notifyOwner(
  payload: NotificationPayload
): Promise<boolean> {
  const { title, content } = validatePayload(payload);
  return sendAdminAlertEmail(
    title,
    `<h2 style="margin:0 0 12px">${escapeHtml(title)}</h2><div style="white-space:pre-wrap">${escapeHtml(content)}</div>`,
  );
}

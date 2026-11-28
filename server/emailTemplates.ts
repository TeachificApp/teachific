/**
 * Course360™ transactional email templates
 *
 * All transactional emails use a consistent branded layout:
 * - Teal (#24abbc) header with Course360™ wordmark
 * - Clean white body with readable typography
 * - Teal CTA buttons
 * - Footer with copyright and contact info
 */

import { getCourse360PlatformAppUrl } from "../shared/brands";

const SITE_URL = getCourse360PlatformAppUrl();
const YEAR = new Date().getFullYear();

/** Escape user-controlled strings before interpolating into HTML email templates. */
function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ─── Base Layout ─────────────────────────────────────────────────────────────

function emailLayout(opts: {
  preheader?: string;
  title: string;
  body: string;
  footerNote?: string;
}): string {
  const preheaderHtml = opts.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${opts.preheader}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${opts.title}</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#f0f4f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  ${preheaderHtml}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f0f4f8;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#24abbc 0%,#0e8a96 100%);border-radius:12px 12px 0 0;padding:28px 40px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <span style="font-size:26px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;line-height:1;">Course</span><span style="font-size:26px;font-weight:800;letter-spacing:-0.5px;color:#4ad9e0;line-height:1;">360</span><span style="font-size:14px;font-weight:700;color:#ffffff;vertical-align:super;margin-left:1px;">™</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#ffffff;padding:40px;border-left:1px solid #e8edf2;border-right:1px solid #e8edf2;">
              ${opts.body}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;border:1px solid #e8edf2;border-top:none;border-radius:0 0 12px 12px;padding:20px 40px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size:12px;color:#94a3b8;line-height:1.6;">
                    ${opts.footerNote ? `<p style="margin:0 0 8px;">${opts.footerNote}</p>` : ""}
                    <p style="margin:0;">© ${YEAR} Course360™ · <a href="${SITE_URL}" style="color:#24abbc;text-decoration:none;">${SITE_URL.replace("https://", "")}</a> · <a href="mailto:support@course360.app" style="color:#24abbc;text-decoration:none;">support@course360.app</a> · <a href="https://soundmedianow.com/" style="color:#24abbc;text-decoration:none;">a SoundMedia, Inc. brand</a></p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ─── CTA Button ──────────────────────────────────────────────────────────────

function ctaButton(text: string, url: string): string {
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;">
    <tr>
      <td style="border-radius:8px;background:#24abbc;">
        <a href="${url}" style="display:inline-block;padding:14px 32px;background:#24abbc;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;border-radius:8px;letter-spacing:0.1px;">${text}</a>
      </td>
    </tr>
  </table>`;
}

function infoBox(content: string): string {
  return `<div style="background:#f0fafa;border:1px solid #b2e0e3;border-radius:8px;padding:16px 20px;margin:20px 0;font-size:13px;color:#0e6b72;line-height:1.6;">${content}</div>`;
}

function divider(): string {
  return `<hr style="border:none;border-top:1px solid #e8edf2;margin:28px 0;" />`;
}

// ─── Template: Email Verification ────────────────────────────────────────────

export function verifyEmailHtml(name: string, verifyUrl: string): string {
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Verify your email address</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(name) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">Thanks for signing up for Course360™! Please verify your email address to activate your account and start building your online school.</p>
    ${ctaButton("Verify Email Address", verifyUrl)}
    ${infoBox("This link expires in <strong>24 hours</strong>. If you didn't create a Course360™ account, you can safely ignore this email.")}
    ${divider()}
    <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">Can't click the button? Copy and paste this link into your browser:<br/><a href="${verifyUrl}" style="color:#24abbc;word-break:break-all;">${verifyUrl}</a></p>
  `;
  return emailLayout({
    preheader: "Verify your email to activate your Course360™ account.",
    title: "Verify your email — Course360™",
    body,
    footerNote: "You're receiving this email because you created a Course360™ account.",
  });
}

// ─── Template: Password Reset ─────────────────────────────────────────────────

export function resetPasswordHtml(name: string, resetUrl: string): string {
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Reset your password</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(name) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">We received a request to reset the password for your Course360™ account. Click the button below to choose a new password.</p>
    ${ctaButton("Reset Password", resetUrl)}
    ${infoBox("This link expires in <strong>1 hour</strong>. If you didn't request a password reset, you can safely ignore this email — your password will not be changed.")}
    ${divider()}
    <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">Can't click the button? Copy and paste this link into your browser:<br/><a href="${resetUrl}" style="color:#24abbc;word-break:break-all;">${resetUrl}</a></p>
  `;
  return emailLayout({
    preheader: "Reset your Course360™ password — link expires in 1 hour.",
    title: "Reset your password — Course360™",
    body,
    footerNote: "You're receiving this email because a password reset was requested for your account.",
  });
}

// ─── Template: Stripe-confirmed account setup ────────────────────────────────

export function accountSetupHtml(name: string, setupUrl: string, plan: string, options: { hasTrial?: boolean } = {}): string {
  const planName = escapeHtml(plan.charAt(0).toUpperCase() + plan.slice(1));
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">${options.hasTrial === false ? "Your Course360™ school is ready" : "Your Course360™ trial is ready"}</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(name) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">${options.hasTrial === false ? `Your ${planName} plan checkout is complete.` : `Your 14-day ${planName} plan trial is active.`} Set a password to finish creating your Course360™ account and start building your school.</p>
    ${ctaButton("Set up your account", setupUrl)}
    ${infoBox(options.hasTrial === false ? "Your billing schedule is shown in your Stripe checkout and billing page. This setup link expires in <strong>7 days</strong>." : "A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends. This setup link expires in <strong>7 days</strong>.")}
    ${divider()}
    <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">Can't click the button? Copy and paste this link into your browser:<br/><a href="${setupUrl}" style="color:#24abbc;word-break:break-all;">${setupUrl}</a></p>
  `;
  return emailLayout({
    preheader: options.hasTrial === false ? "Set a password to access your Course360™ school." : "Set a password to access your Course360™ trial.",
    title: "Set up your Course360™ account",
    body,
    footerNote: "You're receiving this email because a Course360™ subscription checkout was completed with this email address.",
  });
}

// ─── Template: Checkout completed for an existing account ────────────────────

export function trialActivatedHtml(name: string, signInUrl: string, plan: string, options: { hasTrial?: boolean; requiresClaim?: boolean } = {}): string {
  const planName = escapeHtml(plan.charAt(0).toUpperCase() + plan.slice(1));
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Your new Course360™ school is ready</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(name) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">${options.hasTrial === false ? `Your ${planName} plan checkout is complete.` : `Your 14-day ${planName} plan trial is active.`} ${options.requiresClaim ? "Sign in to your existing Course360™ account, verify your email if needed, and explicitly accept the pending paid-school claim on the account setup page. Your existing password and selected school are unchanged." : "We connected the new school to your existing Course360™ account—sign in to begin setting it up."}</p>
    ${ctaButton("Sign in to Course360™", signInUrl)}
    ${infoBox(options.hasTrial === false ? "Your billing schedule is shown in your Stripe checkout and billing page." : "A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends.")}
  `;
  return emailLayout({
    preheader: "Your new Course360™ school is ready.",
    title: "Your Course360™ school is ready",
    body,
    footerNote: "You're receiving this email because a Course360™ subscription checkout was completed with this email address.",
  });
}

// ─── Template: Welcome (post-verification) ───────────────────────────────────

export function welcomeEmailHtml(name: string, dashboardUrl: string = `${SITE_URL}/lms`): string {
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Welcome to Course360™!</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(name) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">Your account is verified and ready to go. Course360™ helps you create, sell, and deliver online learning content.</p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
      <tr>
        <td style="padding:12px 16px;background:#f8fafc;border:1px solid #e8edf2;border-radius:8px;font-size:14px;color:#475569;line-height:1.6;">
          <strong style="color:#0f172a;">✓ Your school is ready</strong> — Create your first course in minutes<br/>
          <strong style="color:#0f172a;">✓ Sell your knowledge</strong> — Built-in payments via Stripe<br/>
          <strong style="color:#0f172a;">✓ Track your learners</strong> — Analytics and completion tracking included
        </td>
      </tr>
    </table>
    ${ctaButton("Go to Your Dashboard", dashboardUrl)}
    <p style="margin:0;font-size:14px;color:#64748b;line-height:1.7;">Need help getting started? Visit our <a href="${SITE_URL}/help" style="color:#24abbc;text-decoration:none;">Help Center</a> or reply to this email and we'll get back to you.</p>
  `;
  return emailLayout({
    preheader: "Your Course360™ account is ready — start building your school today.",
    title: "Welcome to Course360™",
    body,
    footerNote: "You're receiving this email because you created a Course360™ account.",
  });
}

// ─── Template: Course Enrollment ─────────────────────────────────────────────

export function courseEnrollmentHtml(opts: {
  userName: string;
  orgName?: string;
  courseTitles: string[];
  loginUrl?: string;
  amountPaid?: number;
}): string {
  const { userName, orgName, courseTitles, loginUrl = `${SITE_URL}/login`, amountPaid } = opts;
  const courseListHtml = courseTitles
    .map((t) => `<li style="margin:6px 0;color:#475569;">${t}</li>`)
    .join("");
  const plural = courseTitles.length > 1;
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">You've been enrolled!</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(userName) || "there"},</p>
    ${orgName ? `<p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;"><strong>${orgName}</strong> has enrolled you in the following course${plural ? "s" : ""}:</p>` : `<p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">You have been enrolled in the following course${plural ? "s" : ""}:</p>`}
    <ul style="margin:16px 0;padding-left:20px;font-size:15px;line-height:1.7;">${courseListHtml}</ul>
    ${amountPaid ? `<p style="margin:0 0 16px;font-size:14px;color:#64748b;">Amount paid: <strong>$${amountPaid.toFixed(2)}</strong></p>` : ""}
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">Log in to your account to start learning right away.</p>
    ${ctaButton("Start Learning", loginUrl)}
    ${divider()}
    <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">${orgName ? `This enrollment was managed by ${orgName}.` : "Managed through Course360™."}</p>
  `;
  return emailLayout({
    preheader: `You've been enrolled in ${plural ? `${courseTitles.length} courses` : courseTitles[0]}${orgName ? ` at ${orgName}` : ""}.`,
    title: `Course enrollment${orgName ? ` — ${orgName}` : ""}`,
    body,
    footerNote: orgName ? `This email was sent on behalf of ${orgName}.` : undefined,
  });
}

// ─── Template: Purchase Confirmation ─────────────────────────────────────────

export function purchaseConfirmationHtml(opts: {
  userName: string;
  courseTitle: string;
  amountPaid: number;
  loginUrl?: string;
}): string {
  const { userName, courseTitle, amountPaid, loginUrl = `${SITE_URL}/login` } = opts;
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Payment confirmed! 🎓</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(userName) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">Your payment was successful and you now have full access to:</p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
      <tr>
        <td style="padding:16px 20px;background:#f0fafa;border:1px solid #b2e0e3;border-radius:8px;">
          <p style="margin:0;font-size:16px;font-weight:600;color:#0f172a;">${courseTitle}</p>
          <p style="margin:4px 0 0;font-size:14px;color:#64748b;">Amount paid: <strong>$${amountPaid.toFixed(2)}</strong></p>
        </td>
      </tr>
    </table>
    ${ctaButton("Start Learning Now", loginUrl)}
    <p style="margin:0;font-size:14px;color:#64748b;line-height:1.7;">Questions about your purchase? Reply to this email or visit our <a href="${SITE_URL}/help" style="color:#24abbc;text-decoration:none;">Help Center</a>.</p>
  `;
  return emailLayout({
    preheader: `Payment confirmed — you now have access to ${courseTitle}.`,
    title: "Purchase confirmation — Course360™",
    body,
    footerNote: "You're receiving this email because you made a purchase through Course360™.",
  });
}

// ─── Template: Group Manager Assignment ──────────────────────────────────────

export function groupManagerAssignmentHtml(opts: {
  managerName: string;
  groupName: string;
  orgName?: string;
  seats: number;
  portalUrl?: string;
}): string {
  const { managerName, groupName, orgName, seats, portalUrl = `${SITE_URL}/members/group-manager` } = opts;
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">You're now a Group Manager</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(managerName) || "there"},</p>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">You have been assigned as the Group Manager for <strong>${groupName}</strong>${orgName ? ` at <strong>${orgName}</strong>` : ""}.</p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
      <tr>
        <td style="padding:16px 20px;background:#f0fafa;border:1px solid #b2e0e3;border-radius:8px;font-size:14px;color:#475569;line-height:1.6;">
          <strong style="color:#0f172a;">Group:</strong> ${groupName}<br/>
          ${orgName ? `<strong style="color:#0f172a;">Organization:</strong> ${orgName}<br/>` : ""}
          <strong style="color:#0f172a;">Available seats:</strong> ${seats}
        </td>
      </tr>
    </table>
    <p style="margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;">Log in to your Group Manager portal to manage members and track enrollments.</p>
    ${ctaButton("Open Group Manager Portal", portalUrl)}
  `;
  return emailLayout({
    preheader: `You've been assigned as Group Manager for ${groupName}.`,
    title: "Group Manager assignment — Course360™",
    body,
    footerNote: `This email was sent on behalf of ${orgName ?? "your organization"}.`,
  });
}

// ─── Template: Email Campaign (org-sent) ─────────────────────────────────────
// Used when org admins send email campaigns to their learners.
// The html body is org-provided; we just wrap it in the branded layout.

export function campaignEmailHtml(opts: {
  orgName: string;
  bodyHtml: string;
  unsubscribeUrl?: string;
}): string {
  const { orgName, bodyHtml, unsubscribeUrl } = opts;
  const footerNote = unsubscribeUrl
    ? `This email was sent by <strong>${orgName}</strong>. <a href="${unsubscribeUrl}" style="color:#24abbc;">Unsubscribe</a>`
    : `This email was sent by <strong>${orgName}</strong>.`;
  return emailLayout({
    title: `Message from ${orgName}`,
    body: bodyHtml,
    footerNote,
  });
}

// ─── Template: Certificate of Completion ─────────────────────────────────────
export function certificateCompletionHtml(opts: {
  userName: string;
  courseTitle: string;
  orgName?: string;
  issuedAt: Date;
  verificationCode: string;
  certificateUrl?: string;
  courseUrl?: string;
}): string {
  const { userName, courseTitle, orgName, issuedAt, verificationCode, certificateUrl, courseUrl } = opts;
  const dateStr = issuedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Congratulations, ${escapeHtml(userName) || "there"}!</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">You have successfully completed:</p>
    <div style="background:#f0fafa;border:1px solid #b2e0e3;border-radius:8px;padding:16px 20px;margin:0 0 20px;text-align:center;">
      <p style="margin:0;font-size:18px;font-weight:700;color:#0e6b72;">${courseTitle}</p>
      ${orgName ? `<p style="margin:6px 0 0;font-size:13px;color:#64748b;">Offered by ${orgName}</p>` : ""}
    </div>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Your certificate of completion was issued on <strong>${dateStr}</strong>.</p>
    <div style="background:#f8fafc;border:1px solid #e8edf2;border-radius:8px;padding:12px 16px;margin:0 0 20px;font-size:13px;color:#64748b;">
      <strong>Verification Code:</strong> <span style="font-family:monospace;color:#0f172a;">${verificationCode}</span>
    </div>
    ${certificateUrl ? ctaButton("Download Your Certificate", certificateUrl) : ""}
    ${courseUrl && !certificateUrl ? ctaButton("View Course", courseUrl) : ""}
    ${divider()}
    <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">${orgName ? `This certificate was issued by ${orgName}.` : "Issued through Course360™."}</p>
  `;
  return emailLayout({
    preheader: `You've completed "${courseTitle}" — your certificate is ready!`,
    title: `Certificate of Completion — ${courseTitle}`,
    body,
    footerNote: orgName ? `This email was sent on behalf of ${orgName}.` : undefined,
  });
}

// ─── Template: Drip Content Unlock ───────────────────────────────────────────
export function dripUnlockHtml(opts: {
  userName: string;
  courseTitle: string;
  orgName?: string;
  unlockedLessons: string[];
  courseUrl?: string;
}): string {
  const { userName, courseTitle, orgName, unlockedLessons, courseUrl } = opts;
  const lessonListHtml = unlockedLessons
    .map((t) => `<li style="margin:6px 0;color:#475569;">${t}</li>`)
    .join("");
  const body = `
    <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">New content is available!</h2>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Hi ${escapeHtml(userName) || "there"},</p>
    <p style="margin:0 0 8px;font-size:15px;color:#475569;line-height:1.7;">New lessons have just unlocked in <strong>${courseTitle}</strong>${orgName ? ` at ${orgName}` : ""}:</p>
    <ul style="margin:16px 0;padding-left:20px;font-size:15px;line-height:1.7;">${lessonListHtml}</ul>
    <p style="margin:0 0 16px;font-size:15px;color:#475569;line-height:1.7;">Log in to continue your learning journey.</p>
    ${courseUrl ? ctaButton("Continue Learning", courseUrl) : ""}
    ${divider()}
    <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.6;">${orgName ? `This notification was sent on behalf of ${orgName}.` : "Sent through Course360™."}</p>
  `;
  return emailLayout({
    preheader: `New lessons are available in "${courseTitle}"!`,
    title: `New content unlocked — ${courseTitle}`,
    body,
    footerNote: orgName ? `This email was sent on behalf of ${orgName}.` : undefined,
  });
}

export function magicLinkEmailHtml(name: string, magicUrl: string, expiryMinutes = 15): string {
  return emailLayout({
    title: "Your sign-in link",
    preheader: "Click to sign in to Course360™ — link expires in " + expiryMinutes + " minutes.",
    body: `
      <p style="margin:0 0 20px;font-size:16px;color:#374151;">Hi ${escapeHtml(name) || "there"},</p>
      <p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.6;">
        Click the button below to sign in to your Course360™ account. This link expires in
        <strong>${expiryMinutes} minutes</strong> and can only be used once.
      </p>
      ${ctaButton("Sign in to Course360™", magicUrl)}
      <p style="margin:24px 0 0;font-size:13px;color:#6b7280;line-height:1.5;">
        If you didn't request this link, you can safely ignore this email — your account is secure.
      </p>
      ${divider()}
      <p style="margin:0;font-size:12px;color:#9ca3af;">
        Or copy and paste this URL into your browser:<br/>
        <a href="${magicUrl}" style="color:#24abbc;word-break:break-all;">${magicUrl}</a>
      </p>
    `,
  });
}

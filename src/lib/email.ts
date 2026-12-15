import nodemailer from "nodemailer";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";

interface SendVerificationEmailOptions {
  to: string;
  username: string;
  code: string;
  verifyLink?: string;
}

export interface EmailCredentials {
  resendApiKey: string;
  resendFrom: string;
  user: string;
  pass: string;
  host: string;
  port: number;
  from: string;
  verificationEnabled: boolean;
  source: "database" | "env" | "none";
}

function readEnvDiskFallback() {
  const result: Record<string, string> = {};
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, "utf-8");
      envContent.split("\n").forEach((line) => {
        const match = line.match(/^([^#=]+)=(.*)$/);
        if (match) {
          const key = match[1].trim();
          const val = match[2].trim().replace(/^["'](.*)["']$/, "$1").trim();
          result[key] = val;
        }
      });
    }
  } catch {
    // Non-fatal on serverless platforms
  }
  return result;
}

export async function getEmailCredentialsAsync(): Promise<EmailCredentials> {
  const disk = readEnvDiskFallback();
  const envOrDisk = (key: string) => (process.env[key] || disk[key] || "").trim();

  let dbSettings: Record<string, string> = {};
  try {
    const rows = await prisma.appSetting.findMany({
      where: {
        key: {
          in: [
            "email_gmail_user",
            "email_gmail_app_password",
            "email_verification_enabled",
          ],
        },
      },
    });
    for (const r of rows) {
      dbSettings[r.key] = r.value;
    }
  } catch {
    // Ignore DB lookup errors if called before schema push
  }

  const dbUser = (dbSettings.email_gmail_user || "").trim();
  const dbPass = (dbSettings.email_gmail_app_password || "").trim().replace(/\s+/g, "");

  const envUser = (envOrDisk("GMAIL_USER") || envOrDisk("SMTP_USER")).trim();
  const envPass = (envOrDisk("GMAIL_APP_PASSWORD") || envOrDisk("SMTP_PASS")).replace(/\s+/g, "");

  const user = dbUser || envUser;
  const pass = dbPass || envPass;
  const resendApiKey = envOrDisk("RESEND_API_KEY");
  const resendFrom = envOrDisk("RESEND_FROM") || envOrDisk("SMTP_FROM");
  const host = envOrDisk("SMTP_HOST") || "smtp.gmail.com";
  const port = Number(envOrDisk("SMTP_PORT")) || 465;
  const from = envOrDisk("SMTP_FROM") || `PadhoOrion Community <${user || "noreply@padhoorion.com"}>`;

  // Admin can explicitly pause verification via AppSetting even if env vars exist
  const explicitlyDisabled = dbSettings.email_verification_enabled === "false";
  const hasSmtp = Boolean(user && pass);
  const hasCustomResend = Boolean(resendApiKey && resendFrom && !resendFrom.includes("resend.dev"));

  const source: EmailCredentials["source"] =
    dbUser && dbPass ? "database" : hasSmtp || hasCustomResend ? "env" : "none";

  return {
    resendApiKey,
    resendFrom,
    user,
    pass,
    host,
    port,
    from,
    verificationEnabled: !explicitlyDisabled && (hasSmtp || hasCustomResend),
    source,
  };
}

export async function getEmailConfigStatus() {
  const creds = await getEmailCredentialsAsync();
  const hasSmtp = Boolean(creds.user && creds.pass);
  const hasCustomResend = Boolean(
    creds.resendApiKey && creds.resendFrom && !creds.resendFrom.includes("resend.dev")
  );
  return {
    configured: hasSmtp || hasCustomResend,
    verificationActive: creds.verificationEnabled,
    gmailUser: creds.user,
    source: creds.source,
    provider: hasSmtp ? "gmail_smtp" : hasCustomResend ? "resend" : "none",
  };
}

export async function isAutomatedEmailVerificationActive(): Promise<boolean> {
  const creds = await getEmailCredentialsAsync();
  return creds.verificationEnabled;
}

export function buildAppOrigin(request: Request): string {
  const proto = request.headers.get("x-forwarded-proto") || (request.url.startsWith("https://") ? "https" : "http");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) {
    return `${proto}://${host}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export async function sendVerificationEmail({
  to,
  username,
  code,
  verifyLink,
}: SendVerificationEmailOptions): Promise<{
  success: boolean;
  delivered: boolean;
  error?: string;
  messageId?: string;
}> {
  const {
    resendApiKey,
    resendFrom,
    user: smtpUser,
    pass: smtpPass,
    host: smtpHost,
    port: smtpPort,
    from: smtpFrom,
  } = await getEmailCredentialsAsync();

  const magicLinkSection = verifyLink
    ? `
      <div style="text-align: center; margin-bottom: 24px;">
        <a href="${verifyLink}" style="display: inline-block; background-color: #c96442; color: #ffffff; text-decoration: none; font-weight: 800; font-size: 14px; padding: 13px 26px; border-radius: 10px;">
          Verify Email Automatically &rarr;
        </a>
        <p style="margin: 10px 0 0 0; font-size: 11px; color: #78716c;">
          Or enter the 6-digit code above on the verification screen.
        </p>
      </div>
    `
    : "";

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Your PadhoOrion Verification Code</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #faf9f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #3d3929;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #faf9f5; padding: 40px 20px;">
          <tr>
            <td align="center">
              <table width="100%" max-width="540" cellpadding="0" cellspacing="0" style="max-width: 540px; background-color: #ffffff; border: 1px solid #e9e6dc; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
                <tr>
                  <td style="background-color: #c96442; padding: 24px; text-align: center;">
                    <h1 style="margin: 0; color: #ffffff; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">PadhoOrion</h1>
                    <p style="margin: 4px 0 0 0; color: #fde8e1; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700;">School Learning & Notes Community</p>
                  </td>
                </tr>

                <tr>
                  <td style="padding: 32px 28px;">
                    <h2 style="margin: 0 0 12px 0; color: #201e17; font-size: 18px; font-weight: 700;">Verify Your Email Address</h2>
                    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #57534e;">
                      Hi <strong>${username}</strong>,
                    </p>
                    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #57534e;">
                      Thank you for joining PadhoOrion! Use this 6-digit verification code or click the button below to confirm your email and activate your student account:
                    </p>

                    <div style="background-color: #faf9f5; border: 2px dashed #c96442; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 20px;">
                      <span style="display: block; font-size: 11px; text-transform: uppercase; font-weight: 700; color: #78716c; letter-spacing: 1px; margin-bottom: 8px;">6-Digit Verification Code</span>
                      <span style="font-family: 'SF Mono', Consolas, Monaco, monospace; font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #c96442; display: inline-block;">
                        ${code}
                      </span>
                    </div>

                    ${magicLinkSection}

                    <p style="margin: 0 0 8px 0; font-size: 12px; color: #78716c; line-height: 1.5;">
                      This code remains valid for 24 hours. Do not share this code with anyone.
                    </p>
                    <p style="margin: 0; font-size: 12px; color: #78716c; line-height: 1.5;">
                      If you did not create a PadhoOrion account, you can safely ignore this email.
                    </p>
                  </td>
                </tr>

                <tr>
                  <td style="background-color: #f7f6f2; border-top: 1px solid #e9e6dc; padding: 18px 24px; text-align: center; font-size: 11px; color: #8c887b;">
                    PadhoOrion Educational Platform &bull; Built by Students, for Students
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  let lastError = "";

  const deliverEmail = async (): Promise<{
    success: boolean;
    delivered: boolean;
    error?: string;
    messageId?: string;
  }> => {
    // 1. Send via Gmail / custom SMTP with strict serverless-safe timeouts
    if (smtpUser && smtpPass) {
      try {
        const isGmail = smtpUser.includes("@gmail.com") || smtpHost.includes("gmail");
        const transporter = nodemailer.createTransport({
          service: isGmail ? "gmail" : undefined,
          host: isGmail ? undefined : smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          connectionTimeout: 3500,
          greetingTimeout: 3500,
          socketTimeout: 4500,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

        const senderAddress = smtpUser.includes("@")
          ? `"PadhoOrion Verification" <${smtpUser}>`
          : smtpFrom;

        const info = await transporter.sendMail({
          from: senderAddress,
          to,
          subject: `${code} is your PadhoOrion verification code`,
          headers: {
            "X-Priority": "1 (Highest)",
            "X-MSMail-Priority": "High",
            Importance: "High",
          },
          text: `Welcome to PadhoOrion!\n\nYour 6-digit email verification code is: ${code}${
            verifyLink ? `\n\nOr click here to verify automatically:\n${verifyLink}` : ""
          }\n\nThis code remains valid for 24 hours.`,
          html: htmlContent,
        });

        return { success: true, delivered: true, messageId: info.messageId };
      } catch (err: any) {
        lastError = err?.message || "SMTP delivery failed";
        console.error(`[GMAIL SMTP ERROR] Failed to send email via SMTP to ${to}:`, lastError);
      }
    }

    // 2. Custom verified Resend fallback (strict 4s timeout)
    if (resendApiKey) {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4000);
      try {
        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom || "PadhoOrion <onboarding@resend.dev>",
            to: [to],
            subject: `${code} is your PadhoOrion verification code`,
            html: htmlContent,
            text: `Welcome to PadhoOrion! Your 6-digit email verification code is: ${code}`,
          }),
        });

        const resendData = await resendRes.json();
        if (resendRes.ok && resendData.id) {
          return { success: true, delivered: true, messageId: resendData.id };
        }
        lastError = resendData?.message || resendRes.statusText;
      } catch (resendErr: any) {
        lastError = resendErr?.message || "Resend error";
      } finally {
        clearTimeout(t);
      }
    }

    return {
      success: false,
      delivered: false,
      error: lastError || "Email credentials not configured",
    };
  };

  // Hard 5.5s guard ensures serverless endpoints never hit Vercel's 10s execution kill limit
  const timeoutGuard = new Promise<{
    success: boolean;
    delivered: boolean;
    error: string;
  }>((resolve) =>
    setTimeout(
      () =>
        resolve({
          success: false,
          delivered: false,
          error: "Email server connection timed out.",
        }),
      5500
    )
  );

  return Promise.race([deliverEmail(), timeoutGuard]);
}

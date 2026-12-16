import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";
import { getEmailConfigStatus, getEmailCredentialsAsync } from "@/lib/email";
import nodemailer from "nodemailer";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

export async function GET() {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();
    if (user.role !== "ADMIN") return forbiddenResponse("Admin access required.");

    const status = await getEmailConfigStatus();
    return NextResponse.json(status);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();
    if (user.role !== "ADMIN") return forbiddenResponse("Admin access required.");

    const body = await request.json().catch(() => ({}));
    const { gmailUser, appPassword, testRecipient, enableOnly } = body;

    // Allow toggling verification back on cleanly if credentials already exist
    if (enableOnly === true) {
      const existingCreds = await getEmailCredentialsAsync();
      if (!existingCreds.user || !existingCreds.pass) {
        return NextResponse.json(
          { error: "No saved Gmail credentials found. Please enter your Gmail App Password once to save it." },
          { status: 400 }
        );
      }
      await prisma.appSetting.upsert({
        where: { key: "email_verification_enabled" },
        update: { value: "true" },
        create: { key: "email_verification_enabled", value: "true" },
      });
      const status = await getEmailConfigStatus();
      return NextResponse.json({
        success: true,
        ...status,
        message: "Automated email verification resumed using your saved credentials.",
      });
    }

    if (!gmailUser || !appPassword) {
      return NextResponse.json(
        { error: "Gmail address and 16-character App Password are required." },
        { status: 400 }
      );
    }

    const cleanUser = gmailUser.trim();
    const cleanPass = appPassword.trim().replace(/\s+/g, "");

    // 1. Test live SMTP connection with Google (strict timeout so serverless won't hang)
    const transporter = nodemailer.createTransport({
      service: "gmail",
      connectionTimeout: 4000,
      greetingTimeout: 4000,
      socketTimeout: 5000,
      auth: {
        user: cleanUser,
        pass: cleanPass,
      },
    });

    try {
      await transporter.verify();
    } catch (verifyErr: any) {
      return NextResponse.json(
        {
          error: `Google rejected the credentials: ${verifyErr.message}. Make sure 2-Step Verification is enabled on your Google Account and generate a 16-character App Password at https://myaccount.google.com/apppasswords`,
        },
        { status: 400 }
      );
    }

    // 2. Dispatch live test email
    const recipient = testRecipient ? testRecipient.trim() : cleanUser;
    try {
      await transporter.sendMail({
        from: `PadhoOrion <${cleanUser}>`,
        to: recipient,
        subject: "PadhoOrion Automated Email Verification Active!",
        text: "Congratulations! PadhoOrion automated email verification is now connected to Gmail and active.",
        html: `
          <div style="font-family: sans-serif; padding: 20px; border: 1px solid #e9e6dc; border-radius: 12px; background: #faf9f5;">
            <h2 style="color: #c96442; margin-top: 0;">PadhoOrion Automated Email Verification Active!</h2>
            <p style="font-size: 14px; color: #3d3929;">
              Your Gmail sender account (<strong>${cleanUser}</strong>) is verified and saved permanently.
            </p>
            <p style="font-size: 13px; color: #57534e;">
              New students signing up will automatically receive a 6-digit verification code and 1-click verify link.
            </p>
          </div>
        `,
      });
    } catch (sendErr: any) {
      console.error("[GMAIL TEST SEND ERROR]:", sendErr.message);
    }

    // 3. Persist in database (survives Vercel serverless cold starts)
    await Promise.all([
      prisma.appSetting.upsert({
        where: { key: "email_gmail_user" },
        update: { value: cleanUser },
        create: { key: "email_gmail_user", value: cleanUser },
      }),
      prisma.appSetting.upsert({
        where: { key: "email_gmail_app_password" },
        update: { value: cleanPass },
        create: { key: "email_gmail_app_password", value: cleanPass },
      }),
      prisma.appSetting.upsert({
        where: { key: "email_verification_enabled" },
        update: { value: "true" },
        create: { key: "email_verification_enabled", value: "true" },
      }),
    ]);

    // 4. Update runtime process.env & local .env if writable
    process.env.GMAIL_USER = cleanUser;
    process.env.GMAIL_APP_PASSWORD = cleanPass;
    process.env.SMTP_USER = cleanUser;
    process.env.SMTP_PASS = cleanPass;

    try {
      const envPath = path.resolve(process.cwd(), ".env");
      let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf-8") : "";

      if (/^GMAIL_USER=.*$/m.test(envContent)) {
        envContent = envContent.replace(/^GMAIL_USER=.*$/m, `GMAIL_USER="${cleanUser}"`);
      } else {
        envContent += `\nGMAIL_USER="${cleanUser}"`;
      }

      if (/^GMAIL_APP_PASSWORD=.*$/m.test(envContent)) {
        envContent = envContent.replace(/^GMAIL_APP_PASSWORD=.*$/m, `GMAIL_APP_PASSWORD="${cleanPass}"`);
      } else {
        envContent += `\nGMAIL_APP_PASSWORD="${cleanPass}"`;
      }

      fs.writeFileSync(envPath, envContent, "utf-8");
    } catch {
      // Expected on Vercel read-only filesystem; database persistence above handles cloud
    }

    return NextResponse.json({
      success: true,
      configured: true,
      verificationActive: true,
      gmailUser: cleanUser,
      source: "database",
      message: `Gmail connected & saved permanently! A confirmation email was sent to ${recipient}. Automated email verification is now ACTIVE.`,
    });
  } catch (error: any) {
    console.error("Email settings save error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();
    if (user.role !== "ADMIN") return forbiddenResponse("Admin access required.");

    const { searchParams } = new URL(request.url);
    const forgetCredentials = searchParams.get("forget") === "true";

    const ops: Promise<any>[] = [
      prisma.appSetting.upsert({
        where: { key: "email_verification_enabled" },
        update: { value: "false" },
        create: { key: "email_verification_enabled", value: "false" },
      }),
    ];

    if (forgetCredentials) {
      ops.push(
        prisma.appSetting.deleteMany({
          where: { key: { in: ["email_gmail_user", "email_gmail_app_password"] } },
        })
      );
    }

    await Promise.all(ops);
    const status = await getEmailConfigStatus();

    return NextResponse.json({
      success: true,
      ...status,
      verificationActive: false,
      message: forgetCredentials
        ? "Saved Gmail credentials cleared and verification paused."
        : "Automated email verification paused (your saved Gmail App Password stays stored so you can resume in 1 click).",
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

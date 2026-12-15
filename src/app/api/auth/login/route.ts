import { NextResponse } from "next/server";
import { prisma, isEphemeralVercelSqlite } from "@/lib/prisma";
import { verifyPassword, createSessionToken, COOKIE_NAME } from "@/lib/auth";
import { ensureAdminBootstrapped } from "@/lib/bootstrap-admin";
import { isAutomatedEmailVerificationActive } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await ensureAdminBootstrapped();

    const body = await request.json();
    const { identifier, password } = body;

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Please provide your email/username and password." },
        { status: 400 }
      );
    }

    const cleanIdentifier = identifier.trim();
    const lowerIdentifier = cleanIdentifier.toLowerCase();

    // Fast path: exact email (always stored lowercase) or exact username
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: lowerIdentifier },
          { username: cleanIdentifier },
        ],
      },
    });

    // Case-insensitive username fallback (works cleanly across both SQLite and PostgreSQL)
    if (!user) {
      const allIdentifiers = await prisma.user.findMany({
        select: { id: true, username: true, email: true },
      });
      const matched = allIdentifiers.find(
        (u) =>
          u.email.toLowerCase() === lowerIdentifier ||
          u.username.toLowerCase() === lowerIdentifier
      );
      if (matched) {
        user = await prisma.user.findUnique({ where: { id: matched.id } });
      }
    }

    if (!user) {
      if (isEphemeralVercelSqlite()) {
        return NextResponse.json(
          {
            error:
              "Account not found in temporary Vercel storage. Please connect a free Neon PostgreSQL database in Vercel Storage and redeploy so accounts persist.",
          },
          { status: 401 }
        );
      }
      return NextResponse.json(
        {
          error:
            "No account found with that username or email. Please check your spelling or create a free account.",
        },
        { status: 401 }
      );
    }

    if (user.isBanned) {
      const reasonText = user.banReason ? ` Reason: "${user.banReason}".` : "";
      return NextResponse.json(
        {
          error: `Your account has been suspended by an administrator.${reasonText}`,
          banned: true,
          banReason: user.banReason,
        },
        { status: 403 }
      );
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return NextResponse.json(
        {
          error:
            "Incorrect password for this account. Please double-check your password or click 'Forgot password?' to reset it.",
        },
        { status: 401 }
      );
    }

    if (!user.isVerified) {
      const verificationRequired =
        Boolean(user.verificationToken) && (await isAutomatedEmailVerificationActive());
      if (verificationRequired) {
        return NextResponse.json(
          {
            error: `Please verify your email (${user.email}) using the 6-digit code sent to your inbox before logging in.`,
            requiresVerification: true,
            email: user.email,
          },
          { status: 403 }
        );
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { isVerified: true, verificationToken: null, lastActiveAt: new Date() },
      });
    } else {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastActiveAt: new Date() },
      });
    }

    const token = await createSessionToken({
      userId: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      grade: user.grade,
    });

    const response = NextResponse.json({
      message: "Login successful",
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        grade: user.grade,
        role: user.role,
        avatarUrl: user.avatarUrl,
        isVerified: true,
        isBanned: user.isBanned,
        warningCount: user.warningCount,
      },
    });

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      path: "/",
      maxAge: 30 * 24 * 60 * 60, // 30 days persistent cookie
      sameSite: "lax",
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred during login." },
      { status: 500 }
    );
  }
}

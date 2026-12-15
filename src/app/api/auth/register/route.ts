import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, createSessionToken, COOKIE_NAME } from "@/lib/auth";
import { GRADES } from "@/lib/constants";
import { ensureAdminBootstrapped } from "@/lib/bootstrap-admin";
import { isValidStoredAvatarValue } from "@/lib/avatar-upload";
import {
  buildAppOrigin,
  isAutomatedEmailVerificationActive,
  sendVerificationEmail,
} from "@/lib/email";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

export async function POST(request: Request) {
  try {
    await ensureAdminBootstrapped();

    const body = await request.json();
    const { username, email, password, confirmPassword, grade, avatarUrl } = body;

    if (!username || !email || !password || !grade) {
      return NextResponse.json(
        { error: "Username, email, password, and grade are required." },
        { status: 400 }
      );
    }

    const cleanUsername = username.trim();
    if (cleanUsername.length < 3) {
      return NextResponse.json(
        { error: "Username must be at least 3 characters long." },
        { status: 400 }
      );
    }

    if (!GRADES.includes(grade as any)) {
      return NextResponse.json(
        { error: "Please select a valid grade from 6th to 10th Grade." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 }
      );
    }

    const cleanEmail = email.toLowerCase().trim();
    const lowerUsername = cleanUsername.toLowerCase();

    const banned = await prisma.bannedEmail.findUnique({
      where: { email: cleanEmail },
    });

    if (banned) {
      return NextResponse.json(
        {
          error: `This email address (${cleanEmail}) has been permanently banned from PadhoOrion. Reason: ${banned.reason || "Community policy violation"}. Registration is not allowed.`,
        },
        { status: 403 }
      );
    }

    // Fast indexed email check + targeted case-insensitive username check
    const existingByEmail = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true },
    });
    if (existingByEmail) {
      return NextResponse.json(
        { error: "This email is already registered. Please log in directly." },
        { status: 409 }
      );
    }

    const matchingUsernames = await prisma.user.findMany({
      select: { username: true },
    });
    const usernameTaken = matchingUsernames.some(
      (u) => u.username.toLowerCase() === lowerUsername
    );
    if (usernameTaken) {
      return NextResponse.json(
        { error: "Username is already taken. Please choose another." },
        { status: 409 }
      );
    }

    if (typeof avatarUrl === "string" && avatarUrl.trim() && !isValidStoredAvatarValue(avatarUrl.trim())) {
      return NextResponse.json(
        { error: "Profile picture must be an uploaded PNG, JPG, WEBP, or GIF image." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);
    const shouldVerifyEmail = await isAutomatedEmailVerificationActive();
    const verificationCode = shouldVerifyEmail
      ? Math.floor(100000 + Math.random() * 900000).toString()
      : null;

    let user = await prisma.user.create({
      data: {
        username: cleanUsername,
        email: cleanEmail,
        passwordHash,
        grade,
        avatarUrl: typeof avatarUrl === "string" && avatarUrl.trim() ? avatarUrl.trim() : null,
        role: "STUDENT",
        isVerified: !shouldVerifyEmail,
        verificationToken: verificationCode,
        lastActiveAt: !shouldVerifyEmail ? new Date() : null,
      },
      select: {
        id: true,
        username: true,
        email: true,
        grade: true,
        role: true,
        avatarUrl: true,
        isVerified: true,
      },
    });

    if (shouldVerifyEmail && verificationCode) {
      const origin = buildAppOrigin(request);
      const verifyLink = `${origin}/verify?email=${encodeURIComponent(cleanEmail)}&code=${verificationCode}`;
      const emailResult = await sendVerificationEmail({
        to: cleanEmail,
        username: cleanUsername,
        code: verificationCode,
        verifyLink,
      });

      if (emailResult.delivered) {
        return NextResponse.json(
          {
            message: `We sent a 6-digit verification code to ${cleanEmail}. Check your inbox to activate your account!`,
            user,
            requiresVerification: true,
            emailDelivered: true,
          },
          { status: 201 }
        );
      }

      // Fail-open safeguard: if external SMTP fails at runtime, auto-activate instead of stranding the student
      console.warn(
        `[REGISTER EMAIL FALLBACK] Email delivery failed for ${cleanEmail} (${emailResult.error}); auto-activating student account.`
      );
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isVerified: true, verificationToken: null, lastActiveAt: new Date() },
        select: {
          id: true,
          username: true,
          email: true,
          grade: true,
          role: true,
          avatarUrl: true,
          isVerified: true,
        },
      });
    }

    const token = await createSessionToken({
      userId: user.id,
      username: user.username,
      email: user.email,
      grade: user.grade,
      role: user.role,
    });

    const response = NextResponse.json(
      {
        message: "Account created successfully! Welcome to PadhoOrion.",
        user,
        requiresVerification: false,
      },
      { status: 201 }
    );

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days persistent cookie
      path: "/",
    });

    return response;
  } catch (error: any) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Failed to register user. Please try again." },
      { status: 500 }
    );
  }
}

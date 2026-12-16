import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse } from "@/lib/server-auth";
import {
  isAllowedAvatarFileNameAndType,
  isValidStoredAvatarValue,
  MAX_AVATAR_RAW_BYTES,
} from "@/lib/avatar-upload";
import { SUBJECTS, SubjectType } from "@/lib/constants";

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const contentType = request.headers.get("content-type") || "";
    let nextBio = user.bio;
    let nextAvatarUrl: string | null = user.avatarUrl;
    let nextFavouriteSubject: string | null = user.favouriteSubject ?? null;
    let nextPromptSeen: boolean = Boolean(user.favouriteSubjectPromptSeen);

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawBio = formData.get("bio");
      if (typeof rawBio === "string") {
        nextBio = rawBio.trim();
      }

      const removeAvatar = formData.get("removeAvatar") === "true";
      const file = formData.get("file");

      if (removeAvatar) {
        nextAvatarUrl = null;
      } else if (file && typeof file !== "string" && file.size > 0) {
        if (!isAllowedAvatarFileNameAndType(file.name, file.type)) {
          return NextResponse.json(
            { error: "Please upload a valid PNG, JPG, JPEG, WEBP, or GIF image." },
            { status: 400 }
          );
        }
        if (file.size > MAX_AVATAR_RAW_BYTES) {
          return NextResponse.json(
            { error: "Profile picture must be under 10 MB." },
            { status: 400 }
          );
        }
        const buf = Buffer.from(await file.arrayBuffer());
        const mime =
          file.type && file.type.startsWith("image/")
            ? file.type
            : file.name.toLowerCase().endsWith(".png")
            ? "image/png"
            : "image/jpeg";
        nextAvatarUrl = `data:${mime};base64,${buf.toString("base64")}`;
      }
    } else {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return NextResponse.json({ error: "Invalid profile payload." }, { status: 400 });
      }
      if (typeof body.bio === "string") {
        nextBio = body.bio.trim();
      }
      if (body.favouriteSubject !== undefined) {
        if (body.favouriteSubject === null || (typeof body.favouriteSubject === "string" && !body.favouriteSubject.trim())) {
          nextFavouriteSubject = null;
        } else if (typeof body.favouriteSubject === "string") {
          const cleanSubj = body.favouriteSubject.trim();
          const matchedSubject = SUBJECTS.find(
            (s) => s.toLowerCase() === cleanSubj.toLowerCase()
          );
          if (!matchedSubject) {
            return NextResponse.json(
              { error: "Please select a valid school subject." },
              { status: 400 }
            );
          }
          nextFavouriteSubject = matchedSubject;
        } else {
          return NextResponse.json(
            { error: "Invalid favourite subject format." },
            { status: 400 }
          );
        }
        nextPromptSeen = true;
      }
      if (typeof body.favouriteSubjectPromptSeen === "boolean") {
        nextPromptSeen = body.favouriteSubjectPromptSeen;
      }
      if (typeof body.avatarUrl === "string") {
        const cleanAvatar = body.avatarUrl.trim();
        if (!isValidStoredAvatarValue(cleanAvatar)) {
          return NextResponse.json(
            { error: "Profile pictures must be uploaded PNG, JPG, WEBP, or GIF images (not external link URLs)." },
            { status: 400 }
          );
        }
        nextAvatarUrl = cleanAvatar || null;
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        bio: nextBio,
        avatarUrl: nextAvatarUrl,
        favouriteSubject: nextFavouriteSubject,
        favouriteSubjectPromptSeen: nextPromptSeen,
      },
      select: {
        id: true,
        username: true,
        email: true,
        grade: true,
        role: true,
        avatarUrl: true,
        bio: true,
        favouriteSubject: true,
        favouriteSubjectPromptSeen: true,
        isVerified: true,
      },
    });

    return NextResponse.json({
      message: "Profile updated successfully.",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}


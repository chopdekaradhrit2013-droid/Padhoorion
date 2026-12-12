import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";
import { issueStudentWarning } from "@/lib/moderation";
import fs from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();
    if (user.role !== "ADMIN") return forbiddenResponse("Administrator access required.");

    const pendingResources = await prisma.resource.findMany({
      where: { moderationStatus: "PENDING_ADMIN_REVIEW" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        description: true,
        grade: true,
        category: true,
        subject: true,
        chapter: true,
        topic: true,
        tags: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        moderationStatus: true,
        aiFlagReason: true,
        createdAt: true,
        author: {
          select: {
            id: true,
            username: true,
            email: true,
            grade: true,
            role: true,
            warningCount: true,
            isBanned: true,
            avatarUrl: true,
          },
        },
      },
    });

    return NextResponse.json({ pendingResources });
  } catch (error) {
    console.error("Fetch pending AI reviews error:", error);
    return NextResponse.json({ error: "Failed to fetch pending AI reviews" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getAuthUserFromRequest();
    if (!admin) return unauthorizedResponse();
    if (admin.role !== "ADMIN") return forbiddenResponse("Administrator access required.");

    const body = await request.json().catch(() => null);
    const resourceId = String(body?.resourceId || "").trim();
    const decision = String(body?.decision || "").trim();
    const customReason = String(body?.reason || "").trim();

    if (!resourceId || !["approve", "reject_warn"].includes(decision)) {
      return NextResponse.json(
        { error: "Provide resourceId and decision ('approve' or 'reject_warn')." },
        { status: 400 }
      );
    }

    const resource = await prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            role: true,
          },
        },
      },
    });

    if (!resource) {
      return NextResponse.json({ error: "Pending upload not found." }, { status: 404 });
    }

    if (decision === "approve") {
      await prisma.resource.update({
        where: { id: resourceId },
        data: {
          moderationStatus: "APPROVED",
          aiFlagReason: null,
        },
      });

      await prisma.activity.create({
        data: {
          userId: resource.authorId,
          type: "UPLOAD",
          title: `Uploaded ${resource.category}`,
          description: `${resource.title} (${resource.grade} • ${resource.subject})`,
          gradeAtTime: resource.authorGradeAtPublish,
          targetId: resource.id,
        },
      });

      await prisma.notification.create({
        data: {
          userId: resource.authorId,
          actorId: admin.id,
          type: "ADMIN",
          title: "Upload Approved by Admin",
          message: `Your study upload "${resource.title}" was verified by an admin and is now live!`,
          link: `/resource/${resource.id}`,
          isRead: false,
        },
      });

      return NextResponse.json({
        message: `"${resource.title}" has been approved as study-related and published live.`,
        approved: true,
      });
    }

    // decision === "reject_warn": Admin confirmed it is NOT study related -> warn user & remove upload
    const warnReason =
      customReason ||
      `Uploaded non-study / off-topic content ("${resource.title}"). ${resource.aiFlagReason || "Only school and study-related material is allowed on PadhoOrion."}`;

    let warningOutcome = null;
    if (resource.authorId !== admin.id && resource.author.role !== "ADMIN") {
      warningOutcome = await issueStudentWarning(admin.id, resource.authorId, warnReason);
    }

    if (resource.fileUrl.startsWith("/uploads/")) {
      const filePath = path.join(process.cwd(), "public", resource.fileUrl);
      await fs.unlink(filePath).catch(() => {});
    }

    await prisma.activity.deleteMany({ where: { targetId: resource.id } });
    await prisma.resource.delete({ where: { id: resource.id } });

    return NextResponse.json({
      message: warningOutcome
        ? `Rejected non-study upload and warned ${warningOutcome.targetUsername} (${warningOutcome.warningCount}/3).`
        : `Rejected non-study upload "${resource.title}".`,
      rejected: true,
      warningIssued: Boolean(warningOutcome),
      warningCount: warningOutcome?.warningCount ?? null,
      autoBanned: warningOutcome?.autoBanned ?? false,
    });
  } catch (error: any) {
    console.error("Admin review decision error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to process review decision." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { prisma, isEphemeralVercelSqlite } from "@/lib/prisma";
import { getAuthUserFromRequest, forbiddenResponse, unauthorizedResponse } from "@/lib/server-auth";
import { getOnlineCutoffDate } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();
    if (user.role !== "ADMIN") return forbiddenResponse("Administrator access required.");

    const onlineCutoff = getOnlineCutoffDate();

    const [
      totalUsers,
      activeUsersCount,
      nonBannedUsersCount,
      warnedUsersCount,
      bannedUsersCount,
      adminUsersCount,
      totalResources,
      totalComments,
      pendingReportsCount,
      activeAnnouncementsCount,
      pendingAiReviewsCount,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isBanned: false, lastActiveAt: { gte: onlineCutoff } } }),
      prisma.user.count({ where: { isBanned: false } }),
      prisma.user.count({ where: { warningCount: { gt: 0 }, isBanned: false } }),
      prisma.user.count({ where: { isBanned: true } }),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.resource.count({ where: { moderationStatus: "APPROVED" } }),
      prisma.comment.count(),
      prisma.report.count({ where: { status: "PENDING" } }),
      prisma.announcement.count({ where: { isActive: true } }),
      prisma.resource.count({ where: { moderationStatus: "PENDING_ADMIN_REVIEW" } }),
    ]);

    return NextResponse.json({
      stats: {
        totalUsers,
        activeUsersCount,
        nonBannedUsersCount,
        warnedUsersCount,
        bannedUsersCount,
        adminUsersCount,
        totalResources,
        totalComments,
        pendingReportsCount,
        activeAnnouncementsCount,
        pendingAiReviewsCount,
        isEphemeralSqlite: isEphemeralVercelSqlite(),
      },
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    return NextResponse.json({ error: "Failed to fetch admin stats" }, { status: 500 });
  }
}

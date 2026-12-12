import { prisma } from "@/lib/prisma";

export interface WarningOutcome {
  targetUsername: string;
  warningCount: number;
  chancesRemaining: number;
  autoBanned: boolean;
  message: string;
  user: any;
}

/**
 * Applies PadhoOrion's 3-strike warning rule against a student account,
 * sending the appropriate warning or automatic permanent ban notification.
 */
export async function issueStudentWarning(
  adminId: string,
  targetUserId: string,
  reason: string
): Promise<WarningOutcome> {
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error("A clear reason must be provided when issuing a warning.");
  }

  if (targetUserId === adminId) {
    throw new Error("You cannot issue a moderation warning to your own administrator account.");
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!targetUser) {
    throw new Error("Target user not found.");
  }

  const newWarningCount = (targetUser.warningCount || 0) + 1;

  if (newWarningCount >= 3) {
    const autoBanReason = `Account automatically banned after 3 warnings. Final strike: ${cleanReason}`;

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        warningCount: 3,
        lastWarningReason: cleanReason,
        lastWarningAt: new Date(),
        isBanned: true,
        banReason: autoBanReason,
        bannedAt: new Date(),
      },
    });

    await prisma.bannedEmail.upsert({
      where: { email: targetUser.email.toLowerCase() },
      update: { reason: autoBanReason, bannedAt: new Date() },
      create: { email: targetUser.email.toLowerCase(), reason: autoBanReason },
    });

    await prisma.notification.create({
      data: {
        userId: targetUserId,
        actorId: adminId,
        type: "BAN",
        title: "Account Banned: 3/3 Community Warnings",
        message: autoBanReason,
        link: "/",
        isRead: false,
      },
    });

    return {
      targetUsername: targetUser.username,
      warningCount: 3,
      chancesRemaining: 0,
      autoBanned: true,
      message: `User ${targetUser.username} received strike 3 of 3 and has been automatically banned. Email blocked.`,
      user: updated,
    };
  }

  const chancesRemaining = 3 - newWarningCount;

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      warningCount: newWarningCount,
      lastWarningReason: cleanReason,
      lastWarningAt: new Date(),
    },
  });

  await prisma.notification.create({
    data: {
      userId: targetUserId,
      actorId: adminId,
      type: "WARNING",
      title: `Official Warning (${newWarningCount}/3)`,
      message: `Reason: "${cleanReason}". You have ${chancesRemaining} chance${chancesRemaining === 1 ? "" : "s"} remaining before an automatic permanent ban.`,
      link: "/",
      isRead: false,
    },
  });

  return {
    targetUsername: targetUser.username,
    warningCount: newWarningCount,
    chancesRemaining,
    autoBanned: false,
    message: `Warning issued to ${targetUser.username} (${newWarningCount}/3). ${chancesRemaining} chance${chancesRemaining === 1 ? "" : "s"} remaining.`,
    user: updated,
  };
}

/**
 * Removes 1 warning strike (or clears all warnings) from a student account
 * and sends a notification confirming their updated standing.
 */
export async function removeStudentWarning(
  adminId: string,
  targetUserId: string,
  clearAll = false
): Promise<WarningOutcome> {
  if (targetUserId === adminId) {
    throw new Error("You cannot modify warnings on your own administrator account.");
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!targetUser) {
    throw new Error("Target user not found.");
  }

  const currentCount = targetUser.warningCount || 0;
  if (currentCount <= 0) {
    return {
      targetUsername: targetUser.username,
      warningCount: 0,
      chancesRemaining: 3,
      autoBanned: false,
      message: `${targetUser.username} already has 0 warning strikes.`,
      user: targetUser,
    };
  }

  const nextCount = clearAll ? 0 : Math.max(0, currentCount - 1);
  const chancesRemaining = 3 - nextCount;

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      warningCount: nextCount,
      lastWarningReason: nextCount === 0 ? null : targetUser.lastWarningReason,
      lastWarningAt: nextCount === 0 ? null : targetUser.lastWarningAt,
    },
  });

  await prisma.notification.create({
    data: {
      userId: targetUserId,
      actorId: adminId,
      type: "ADMIN",
      title: nextCount === 0 ? "All Warnings Cleared (0/3)" : `Warning Strike Removed (${nextCount}/3)`,
      message:
        nextCount === 0
          ? "An administrator cleared your warning record. Your standing is back to 0/3 warnings."
          : `An administrator removed 1 warning strike. Current warnings: ${nextCount}/3 (${chancesRemaining} chance${chancesRemaining === 1 ? "" : "s"} remaining).`,
      link: "/",
      isRead: false,
    },
  });

  return {
    targetUsername: targetUser.username,
    warningCount: nextCount,
    chancesRemaining,
    autoBanned: false,
    message:
      nextCount === 0
        ? `Cleared warnings for ${targetUser.username} (0/3).`
        : `Removed 1 warning strike from ${targetUser.username} (${nextCount}/3 remaining).`,
    user: updated,
  };
}

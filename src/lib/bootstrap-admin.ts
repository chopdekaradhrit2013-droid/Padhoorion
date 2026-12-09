import { prisma } from "./prisma";
import bcrypt from "bcryptjs";

let bootstrapPromise: Promise<void> | null = null;

/**
 * Ensures the initial Administrator account exists if connecting to a fresh empty database
 * (for example, a newly provisioned cloud PostgreSQL database on Vercel).
 */
export async function ensureAdminBootstrapped() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        const userCount = await prisma.user.count();
        if (userCount === 0) {
          const passwordHash = await bcrypt.hash("HALAMADRID123", 10);
          await prisma.user.create({
            data: {
              username: "Adhrit",
              email: "chopdekaradhrit2013@gmail.com",
              passwordHash,
              grade: "8th Grade",
              role: "ADMIN",
              isVerified: true,
              bio: "Administrator of PadhoOrion school community.",
            },
          });
          console.log("[bootstrap] Initialized Admin account on fresh database.");
        }
      } catch (err) {
        console.warn("[bootstrap] Admin bootstrap check skipped:", err);
      }
    })();
  }
  return bootstrapPromise;
}


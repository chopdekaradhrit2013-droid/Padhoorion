import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  try {
    const resource = await prisma.resource.findUnique({
      where: { id: params.id },
      select: {
        title: true,
        description: true,
        grade: true,
        subject: true,
        chapter: true,
        category: true,
        author: {
          select: { username: true },
        },
      },
    });

    if (!resource) {
      return {
        title: "Study Resource Not Found | PadhoOrion",
        description: "Browse student notes, question banks, and revision guides on PadhoOrion.",
      };
    }

    const metaTitle = `${resource.title} — ${resource.grade} ${resource.subject} | PadhoOrion`;
    const metaDesc = `${resource.category} • Chapter: ${resource.chapter} • Shared by ${resource.author.username}. ${resource.description.slice(0, 140)}`;

    return {
      title: metaTitle,
      description: metaDesc,
      openGraph: {
        title: metaTitle,
        description: metaDesc,
        type: "article",
        siteName: "PadhoOrion Student Knowledge Network",
      },
      twitter: {
        card: "summary_large_image",
        title: metaTitle,
        description: metaDesc,
      },
    };
  } catch {
    return {
      title: "PadhoOrion Study Resource",
      description: "Student-built open notes and study materials.",
    };
  }
}

export default function ResourceDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}


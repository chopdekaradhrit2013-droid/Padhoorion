/**
 * PadhoOrion Student Badges Engine
 * Calculates badges based on verified student community contributions
 */

export const HELPFUL_VOTES_REQUIRED = 5;
export const PEER_VERIFIED_TOPPER_MIN_POSTS = 10;
export const PEER_VERIFIED_TOPPER_MIN_LIKES_PER_POST = 10;

export interface StudentStats {
  uploadsCount: number;
  mathUploads: number;
  scienceUploads: number;
  techUploads?: number;
  languageUploads?: number;
  humanitiesUploads?: number;
  handwrittenUploads?: number;
  uniqueSubjectsCount?: number;
  uniqueGradesCount?: number;
  nightOwlUploads?: number;
  downloadsCount: number;
  likesCount: number;
  postsWithTenPlusLikes?: number;
  commentsCount: number;
  helpfulCount?: number;
  bookmarksCount?: number;
  requestRepliesCount?: number;
}

export interface StudentBadge {
  id: string;
  label: string;
  icon: string;
  desc: string;
  color: string;
}

export interface BadgeCatalogEntry {
  id: string;
  icon: string;
  title: string;
  desc: string;
}

export const BADGE_CATALOG: BadgeCatalogEntry[] = [
  {
    id: "first_contributor",
    icon: "🌟",
    title: "First Contributor",
    desc: "Awarded after sharing your first classroom study copy with peers.",
  },
  {
    id: "math_maestro",
    icon: "📐",
    title: "Math Maestro",
    desc: "Contributed 2+ Maths formula guides or solved problem sets.",
  },
  {
    id: "science_scribe",
    icon: "🔬",
    title: "Science Scribe",
    desc: "Authored 2+ Physics, Chemistry, or Biology summaries.",
  },
  {
    id: "tech_wizard",
    icon: "🤖",
    title: "Code & AI Wizard",
    desc: "Shared 2+ Computers or AI programming notes and guides.",
  },
  {
    id: "language_virtuoso",
    icon: "📜",
    title: "Language Virtuoso",
    desc: "Contributed 2+ Hindi, Marathi, Language, or Literature notes.",
  },
  {
    id: "humanities_ace",
    icon: "🏛️",
    title: "History & Biz Buff",
    desc: "Shared 2+ History, Geography, Commerce, or Economics resources.",
  },
  {
    id: "ink_pen_legend",
    icon: "✍️",
    title: "Ink & Pen Legend",
    desc: "Uploaded 3+ authentic Handwritten Notes sets for classmates.",
  },
  {
    id: "polymath_explorer",
    icon: "🧠",
    title: "Polymath Explorer",
    desc: "Shared verified study materials across 4+ different school subjects.",
  },
  {
    id: "senior_mentor",
    icon: "🧭",
    title: "Senior Mentor",
    desc: "Helped peers across 2+ different grades (6th–10th) with uploads.",
  },
  {
    id: "night_owl",
    icon: "🦉",
    title: "Night Owl Scholar",
    desc: "Shared verified study notes during late-night study hours (10 PM – 5 AM IST).",
  },
  {
    id: "exam_lifesaver",
    icon: "🏅",
    title: "Exam Lifesaver",
    desc: "High-yield revision notes that helped peers with 5+ downloads.",
  },
  {
    id: "viral_legend",
    icon: "🔥",
    title: "Viral Note Legend",
    desc: "Reached 25+ total downloads across your shared classroom resources.",
  },
  {
    id: "peer_verified_topper",
    icon: "🎯",
    title: "Peer Verified Topper",
    desc: "Awarded to students with at least 10 study posts having 10+ likes each.",
  },
  {
    id: "helpful_classmate",
    icon: "💡",
    title: "Helpful Classmate",
    desc: "Actively answered questions and shared 3+ tips in note discussions.",
  },
  {
    id: "quest_responder",
    icon: "⚡",
    title: "Quest Responder",
    desc: "Stepped up to answer 3+ classmate Note Requests in the Doubt Hub.",
  },
  {
    id: "verified_problem_solver",
    icon: "✅",
    title: "Doubt Solver",
    desc: "Awarded when 5+ other students find your comment or reply helpful.",
  },
  {
    id: "archive_vault_keeper",
    icon: "🗄️",
    title: "Archive Vault Keeper",
    desc: "Curated a personal revision vault with 5+ bookmarked resources.",
  },
];

interface ApprovedResourceSnapshot {
  subject: string;
  grade: string;
  category: string;
  downloadsCount?: number;
  createdAt?: Date | string;
  _count?: { likes?: number };
}

/**
 * Computes consistent aggregate contribution and badge metrics across approved uploads.
 */
export function extractResourceBadgeStats(resources: ApprovedResourceSnapshot[]) {
  let downloadsCount = 0;
  let likesCount = 0;
  let postsWithTenPlusLikes = 0;
  let mathUploads = 0;
  let scienceUploads = 0;
  let techUploads = 0;
  let languageUploads = 0;
  let humanitiesUploads = 0;
  let handwrittenUploads = 0;
  let nightOwlUploads = 0;
  const uniqueSubjects = new Set<string>();
  const uniqueGrades = new Set<string>();

  for (const r of resources) {
    const postLikes = r._count?.likes || 0;
    downloadsCount += r.downloadsCount || 0;
    likesCount += postLikes;
    if (postLikes >= PEER_VERIFIED_TOPPER_MIN_LIKES_PER_POST) {
      postsWithTenPlusLikes++;
    }

    if (r.subject) uniqueSubjects.add(r.subject);
    if (r.grade) uniqueGrades.add(r.grade);

    if (r.subject === "Maths" || r.subject === "Mathematics") mathUploads++;
    if (["Physics", "Chemistry", "Biology", "Science"].includes(r.subject)) scienceUploads++;
    if (["Computers", "AI", "Computer Science"].includes(r.subject)) techUploads++;
    if (["Hindi", "Marathi", "Language", "Literature"].includes(r.subject)) languageUploads++;
    if (["History", "Geography", "Commerce", "Economics"].includes(r.subject)) humanitiesUploads++;
    if (r.category === "Handwritten Notes") handwrittenUploads++;

    if (r.createdAt) {
      const ts = new Date(r.createdAt).getTime();
      if (!Number.isNaN(ts)) {
        // Convert UTC timestamp to IST (UTC+5:30) cleanly regardless of host timezone
        const istDate = new Date(ts + 5.5 * 60 * 60 * 1000);
        const istHour = istDate.getUTCHours();
        if (istHour >= 22 || istHour < 5) {
          nightOwlUploads++;
        }
      }
    }
  }

  return {
    uploadsCount: resources.length,
    downloadsCount,
    likesCount,
    postsWithTenPlusLikes,
    mathUploads,
    scienceUploads,
    techUploads,
    languageUploads,
    humanitiesUploads,
    handwrittenUploads,
    uniqueSubjectsCount: uniqueSubjects.size,
    uniqueGradesCount: uniqueGrades.size,
    nightOwlUploads,
  };
}

export function computeStudentBadges(userStats: StudentStats): StudentBadge[] {
  const badges: StudentBadge[] = [];

  if (userStats.uploadsCount >= 1) {
    badges.push({
      id: "first_contributor",
      label: "First Contributor",
      icon: "🌟",
      desc: "Uploaded their first classroom study copy",
      color: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
    });
  }

  if (userStats.mathUploads >= 2) {
    badges.push({
      id: "math_maestro",
      label: "Math Maestro",
      icon: "📐",
      desc: "Shared 2+ Maths formula sheets or solved problem sets",
      color: "bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/40",
    });
  }

  if (userStats.scienceUploads >= 2) {
    badges.push({
      id: "science_scribe",
      label: "Science Scribe",
      icon: "🔬",
      desc: "Authored 2+ Physics, Chemistry, or Biology summaries",
      color: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40",
    });
  }

  if ((userStats.techUploads || 0) >= 2) {
    badges.push({
      id: "tech_wizard",
      label: "Code & AI Wizard",
      icon: "🤖",
      desc: "Shared 2+ Computers or AI study guides",
      color: "bg-cyan-100 text-cyan-900 border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40",
    });
  }

  if ((userStats.languageUploads || 0) >= 2) {
    badges.push({
      id: "language_virtuoso",
      label: "Language Virtuoso",
      icon: "📜",
      desc: "Shared 2+ Hindi, Marathi, Language, or Literature notes",
      color: "bg-pink-100 text-pink-900 border-pink-300 dark:bg-pink-500/20 dark:text-pink-300 dark:border-pink-500/40",
    });
  }

  if ((userStats.humanitiesUploads || 0) >= 2) {
    badges.push({
      id: "humanities_ace",
      label: "History & Biz Buff",
      icon: "🏛️",
      desc: "Shared 2+ History, Geography, Commerce, or Economics resources",
      color: "bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40",
    });
  }

  if ((userStats.handwrittenUploads || 0) >= 3) {
    badges.push({
      id: "ink_pen_legend",
      label: "Ink & Pen Legend",
      icon: "✍️",
      desc: "Shared 3+ sets of authentic Handwritten Notes",
      color: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
    });
  }

  if ((userStats.uniqueSubjectsCount || 0) >= 4) {
    badges.push({
      id: "polymath_explorer",
      label: "Polymath Explorer",
      icon: "🧠",
      desc: "Shared verified notes across 4+ different school subjects",
      color: "bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-500/20 dark:text-violet-300 dark:border-violet-500/40",
    });
  }

  if ((userStats.uniqueGradesCount || 0) >= 2) {
    badges.push({
      id: "senior_mentor",
      label: "Senior Mentor",
      icon: "🧭",
      desc: "Contributed study guides across 2+ different grades",
      color: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/40",
    });
  }

  if ((userStats.nightOwlUploads || 0) >= 1) {
    badges.push({
      id: "night_owl",
      label: "Night Owl Scholar",
      icon: "🦉",
      desc: "Uploaded study notes during late-night hours (10 PM – 5 AM IST)",
      color: "bg-slate-200 text-slate-900 border-slate-300 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/40",
    });
  }

  if (userStats.downloadsCount >= 5) {
    badges.push({
      id: "exam_lifesaver",
      label: "Exam Lifesaver",
      icon: "🏅",
      desc: "Study notes helped classmates with 5+ downloads",
      color: "bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40",
    });
  }

  if (userStats.downloadsCount >= 25) {
    badges.push({
      id: "viral_legend",
      label: "Viral Note Legend",
      icon: "🔥",
      desc: "Reached 25+ total downloads across shared resources",
      color: "bg-orange-100 text-orange-900 border-orange-300 dark:bg-[#e07a56]/25 dark:text-[#ffb499] dark:border-[#e07a56]/50",
    });
  }

  if ((userStats.postsWithTenPlusLikes || 0) >= PEER_VERIFIED_TOPPER_MIN_POSTS) {
    badges.push({
      id: "peer_verified_topper",
      label: "Peer Verified Topper",
      icon: "🎯",
      desc: "Authored 10+ study posts with 10+ likes each",
      color: "bg-purple-100 text-purple-900 border-purple-300 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/40",
    });
  }

  if (userStats.commentsCount >= 3) {
    badges.push({
      id: "helpful_classmate",
      label: "Helpful Classmate",
      icon: "💡",
      desc: "Actively answered doubts and shared tips in note discussions",
      color: "bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/40",
    });
  }

  if ((userStats.requestRepliesCount || 0) >= 3) {
    badges.push({
      id: "quest_responder",
      label: "Quest Responder",
      icon: "⚡",
      desc: "Answered 3+ classmate Note Requests in the Doubt Hub",
      color: "bg-yellow-100 text-yellow-900 border-yellow-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40",
    });
  }

  if ((userStats.helpfulCount || 0) >= 1) {
    badges.push({
      id: "verified_problem_solver",
      label: "Doubt Solver",
      icon: "✅",
      desc: "Earned 5+ helpful votes from other students on a comment or reply",
      color: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40",
    });
  }

  if ((userStats.bookmarksCount || 0) >= 5) {
    badges.push({
      id: "archive_vault_keeper",
      label: "Archive Vault Keeper",
      icon: "🗄️",
      desc: "Built a personal revision vault with 5+ bookmarked notes",
      color: "bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300 dark:bg-fuchsia-500/20 dark:text-fuchsia-300 dark:border-fuchsia-500/40",
    });
  }

  return badges;
}

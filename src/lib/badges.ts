/**
 * PadhoOrion Student Badges Engine
 * Calculates badges based on student community contributions
 */

export const HELPFUL_VOTES_REQUIRED = 5;
export const PEER_VERIFIED_TOPPER_MIN_POSTS = 10;
export const PEER_VERIFIED_TOPPER_MIN_LIKES_PER_POST = 10;

export interface StudentStats {
  uploadsCount: number;
  mathUploads: number;
  scienceUploads: number;
  downloadsCount: number;
  likesCount: number;
  postsWithTenPlusLikes?: number;
  commentsCount: number;
  helpfulCount?: number;
}

export interface StudentBadge {
  id: string;
  label: string;
  icon: string;
  desc: string;
  color: string;
}

export function computeStudentBadges(userStats: StudentStats): StudentBadge[] {
  const badges: StudentBadge[] = [];

  if (userStats.uploadsCount >= 1) {
    badges.push({
      id: "first_contributor",
      label: "First Contributor",
      icon: "🌟",
      desc: "Uploaded their first classroom study copy",
      color: "bg-amber-100 text-amber-900 border-amber-300",
    });
  }

  if (userStats.mathUploads >= 2) {
    badges.push({
      id: "math_maestro",
      label: "Math Maestro",
      icon: "📐",
      desc: "Shared 2+ Maths formula sheets or solved problem sets",
      color: "bg-indigo-100 text-indigo-900 border-indigo-300",
    });
  }

  if (userStats.scienceUploads >= 2) {
    badges.push({
      id: "science_scribe",
      label: "Science Scribe",
      icon: "🔬",
      desc: "Authored 2+ Physics, Chemistry, or Biology summaries",
      color: "bg-emerald-100 text-emerald-900 border-emerald-300",
    });
  }

  if (userStats.downloadsCount >= 5) {
    badges.push({
      id: "exam_lifesaver",
      label: "Exam Lifesaver",
      icon: "🏅",
      desc: "Study notes helped classmates with 5+ downloads",
      color: "bg-rose-100 text-rose-900 border-rose-300",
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
      color: "bg-teal-100 text-teal-900 border-teal-300",
    });
  }

  if ((userStats.helpfulCount || 0) >= 1) {
    badges.push({
      id: "verified_problem_solver",
      label: "Doubt Solver",
      icon: "✅",
      desc: "Earned 5+ helpful votes from other students on a comment or reply",
      color: "bg-emerald-100 text-emerald-900 border-emerald-300",
    });
  }

  return badges;
}


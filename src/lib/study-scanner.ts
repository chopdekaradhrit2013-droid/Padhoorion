import mammoth from "mammoth";
import { isTextPreviewable } from "@/lib/file-types";

export interface StudyScanInput {
  title: string;
  description: string;
  subject: string;
  grade: string;
  category: string;
  chapter: string;
  topic: string;
  tags?: string;
  fileName: string;
  fileType: string;
  buffer?: Buffer;
}

export interface StudyScanResult {
  isStudyRelated: boolean;
  confidence: number;
  reason: string;
  flaggedTerms: string[];
  analyzer: "gemini" | "built-in";
}

const NON_STUDY_KEYWORDS = [
  "meme",
  "memes",
  "shitpost",
  "brainrot",
  "skibidi",
  "rizz",
  "gyatt",
  "sigma edit",
  "gaming",
  "valorant",
  "minecraft",
  "fortnite",
  "roblox",
  "pubg",
  "bgmi",
  "freefire",
  "free fire",
  "gta",
  "cheat code",
  "mod apk",
  "tiktok",
  "instagram reel",
  "reels",
  "prank",
  "roast",
  "selfie",
  "vlog",
  "celebrity",
  "gossip",
  "movie spoiler",
  "netflix",
  "anime edit",
  "fanfic",
  "dating",
  "crush confession",
  "crypto",
  "gambling",
  "casino",
  "betting",
  "giveaway",
  "promo code",
  "subscribe to my channel",
  "follow me on",
  "buy followers",
  "nsfw",
  "porn",
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "asdfgh",
  "qwertyuiop",
  "zxcvbnm",
];

const STUDY_KEYWORDS = [
  "note",
  "notes",
  "chapter",
  "lesson",
  "unit",
  "topic",
  "syllabus",
  "formula",
  "formulas",
  "equation",
  "equations",
  "theorem",
  "theorems",
  "proof",
  "definition",
  "summary",
  "revision",
  "worksheet",
  "homework",
  "assignment",
  "question",
  "questions",
  "answer",
  "answers",
  "q&a",
  "solution",
  "solutions",
  "solved",
  "exam",
  "quiz",
  "paper",
  "sample paper",
  "practice",
  "exercise",
  "diagram",
  "experiment",
  "lab",
  "practical",
  "lecture",
  "notebook",
  "copy",
  "study",
  "class",
  "grade",
  "math",
  "maths",
  "algebra",
  "geometry",
  "trigonometry",
  "polynomial",
  "polynomials",
  "fraction",
  "identities",
  "physics",
  "force",
  "motion",
  "light",
  "electricity",
  "gravity",
  "chemistry",
  "atom",
  "molecule",
  "acid",
  "reaction",
  "periodic",
  "biology",
  "cell",
  "cells",
  "photosynthesis",
  "respiration",
  "genetics",
  "history",
  "revolution",
  "civilization",
  "empire",
  "constitution",
  "geography",
  "climate",
  "latitude",
  "plateau",
  "literature",
  "essay",
  "poem",
  "poetry",
  "grammar",
  "comprehension",
  "hindi",
  "marathi",
  "vyakaran",
  "nibandh",
  "kavita",
  "computer",
  "python",
  "algorithm",
  "html",
  "sql",
  "artificial intelligence",
  "neural",
  "economics",
  "commerce",
  "demand",
  "supply",
  "ledger",
  "balance sheet",
  "accounting",
  "arts",
  "sketch",
  "perspective",
  "fitness",
  "athletics",
  "sports rules",
  "yoga",
  "health",
  "nutrition",
  "vocab",
  "vocabulary",
  "derived",
  "derivation",
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findMatchedTerms(text: string, terms: string[]): string[] {
  const lower = text.toLowerCase();
  const matched: string[] = [];
  for (const term of terms) {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}($|[^a-z0-9])`, "i");
    if (pattern.test(lower)) {
      matched.push(term);
    }
  }
  return matched;
}

function looksLikeGibberish(text: string): boolean {
  const cleaned = text.replace(/[^a-zA-Z]/g, "");
  if (cleaned.length < 4) return false;
  // Long repeating characters like "aaaaaaa" or "xxxxxxx"
  if (/(.)\1{4,}/i.test(cleaned)) return true;
  // Consonant cluster >= 7 letters with zero vowels
  if (/[bcdfghjklmnpqrstvwxyz]{7,}/i.test(cleaned)) return true;
  return false;
}

async function extractTextSnippet(input: StudyScanInput): Promise<string> {
  if (!input.buffer || input.buffer.length === 0) return "";

  try {
    const lowerName = (input.fileName || "").toLowerCase();
    const isDocx =
      lowerName.endsWith(".docx") ||
      (input.fileType || "").includes(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );

    if (isDocx) {
      const extracted = await mammoth.extractRawText({ buffer: input.buffer });
      return (extracted.value || "").slice(0, 4000);
    }

    if (isTextPreviewable(input.fileName, input.fileType)) {
      return input.buffer.toString("utf-8").slice(0, 4000);
    }
  } catch {
    // Non-fatal: continue scanning metadata & filename even if document text extraction fails
  }

  return "";
}

async function runGeminiStudyCheck(
  input: StudyScanInput,
  textSnippet: string
): Promise<StudyScanResult | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const promptText = [
      "You are the automated study content moderator for PadhoOrion (a Grade 6-10 student study notes community).",
      "Determine whether this uploaded post is genuinely related to school, academics, homework, exam preparation, or the selected school subject.",
      "Flag anything off-topic (memes, gaming, casual selfies, social media spam, entertainment/vlogs, profanity, gibberish/random jokes) as NOT study related.",
      `Title: ${input.title}`,
      `Subject: ${input.subject}`,
      `Grade: ${input.grade}`,
      `Category: ${input.category}`,
      `Chapter: ${input.chapter}`,
      `Topic: ${input.topic}`,
      `Description: ${input.description}`,
      `Tags: ${input.tags || ""}`,
      `File Name: ${input.fileName}`,
      textSnippet ? `Extracted Document Snippet:\n${textSnippet.slice(0, 2000)}` : "",
      'Respond strictly with valid JSON only: {"isStudyRelated": boolean, "confidence": number, "reason": "concise 1 sentence explanation"}',
    ]
      .filter(Boolean)
      .join("\n");

    const parts: any[] = [{ text: promptText }];
    if (
      input.buffer &&
      input.buffer.length <= 3_500_000 &&
      input.fileType?.startsWith("image/")
    ) {
      parts.push({
        inline_data: {
          mime_type: input.fileType,
          data: input.buffer.toString("base64"),
        },
      });
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    clearTimeout(timeout);
    if (!res.ok) return null;

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(rawText);
    if (typeof parsed?.isStudyRelated === "boolean") {
      return {
        isStudyRelated: parsed.isStudyRelated,
        confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.9,
        reason:
          String(parsed.reason || "").trim() ||
          (parsed.isStudyRelated
            ? "Verified as school and study related."
            : "Flagged by AI as not related to school or studies."),
        flaggedTerms: [],
        analyzer: "gemini",
      };
    }
  } catch {
    // Graceful fallback to built-in classifier if Gemini times out or fails
  }

  return null;
}

export async function scanStudyContent(input: StudyScanInput): Promise<StudyScanResult> {
  const textSnippet = await extractTextSnippet(input);

  // 1. Always check deterministic safety & off-topic guardrails first
  const userText = [
    input.title,
    input.description,
    input.chapter,
    input.topic,
    input.tags || "",
    input.fileName,
    textSnippet,
  ].join(" ");

  const nonStudyHits = findMatchedTerms(userText, NON_STUDY_KEYWORDS);
  if (nonStudyHits.length > 0) {
    return {
      isStudyRelated: false,
      confidence: 0.95,
      reason: `Detected non-study / off-topic terms (${nonStudyHits.slice(0, 3).map((t) => `"${t}"`).join(", ")}). Only school notes, worksheets, and academic resources are allowed.`,
      flaggedTerms: nonStudyHits,
      analyzer: "built-in",
    };
  }

  // 2. If Gemini API key is available, let Gemini analyze text + image nuance
  const geminiVerdict = await runGeminiStudyCheck(input, textSnippet);
  if (geminiVerdict) {
    return geminiVerdict;
  }

  // 3. Built-in classifier for gibberish or zero-academic-substance uploads
  const coreMeta = `${input.title} ${input.description} ${input.chapter} ${input.topic}`;
  if (looksLikeGibberish(input.title) || looksLikeGibberish(input.chapter)) {
    return {
      isStudyRelated: false,
      confidence: 0.9,
      reason: "Title or chapter appears to contain random characters/gibberish rather than real school study topics.",
      flaggedTerms: ["gibberish"],
      analyzer: "built-in",
    };
  }

  const studyHits = findMatchedTerms(
    `${coreMeta} ${input.category} ${input.subject} ${textSnippet}`,
    STUDY_KEYWORDS
  );

  // If title + description contain suspicious URLs without study context
  if (/https?:\/\//i.test(coreMeta) && studyHits.length === 0) {
    return {
      isStudyRelated: false,
      confidence: 0.85,
      reason: "External link detected without clear school or study relevance.",
      flaggedTerms: ["external-link"],
      analyzer: "built-in",
    };
  }

  if (studyHits.length === 0 && input.title.trim().length < 5 && input.description.trim().length < 10) {
    return {
      isStudyRelated: false,
      confidence: 0.8,
      reason: "Submission is too brief and lacks identifiable school or subject content.",
      flaggedTerms: ["insufficient-study-context"],
      analyzer: "built-in",
    };
  }

  return {
    isStudyRelated: true,
    confidence: Math.min(0.98, 0.72 + studyHits.length * 0.05),
    reason:
      studyHits.length > 0
        ? `Matches school study content (${studyHits.slice(0, 3).join(", ")}).`
        : "Accepted under selected academic category and subject.",
    flaggedTerms: [],
    analyzer: "built-in",
  };
}

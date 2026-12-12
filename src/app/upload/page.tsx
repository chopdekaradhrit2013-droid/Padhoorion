"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Upload as UploadIcon,
  FileText,
  AlertCircle,
  CheckCircle,
  ArrowLeft,
  X,
  Lock,
  ArrowUp,
  ArrowDown,
  Plus,
  Sparkles,
  Image as ImageIcon,
} from "lucide-react";
import { GRADES, CATEGORIES, SUBJECTS, getSubjectsForGrade, isSubjectValidForGrade, GradeType, CategoryType, SubjectType } from "@/lib/constants";
import { useAuth } from "@/context/AuthContext";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import {
  BLOCKED_EXECUTABLE_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  getFileExtension,
  isImageFile,
  getDisplayFileBadge,
} from "@/lib/file-types";
import { convertImagesToPdf } from "@/lib/images-to-pdf";
import { upload as blobUpload } from "@vercel/blob/client";

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function UploadContent() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMorePhotosRef = useRef<HTMLInputElement>(null);

  const paramGrade = searchParams.get("grade") as GradeType | null;
  const paramCategory = searchParams.get("category") as CategoryType | null;
  const paramSubject = searchParams.get("subject") as SubjectType | null;
  const paramTitle = searchParams.get("title");
  const paramRequestId = searchParams.get("requestId");

  const initialGrade: GradeType =
    paramGrade && GRADES.includes(paramGrade) ? paramGrade : "8th Grade";
  const initialCategory: CategoryType =
    paramCategory && CATEGORIES.some((c) => c.name === paramCategory)
      ? paramCategory
      : "Handwritten Notes";
  const initialSubject: SubjectType =
    paramSubject && SUBJECTS.includes(paramSubject) && isSubjectValidForGrade(paramSubject, initialGrade)
      ? paramSubject
      : "Maths";

  const [title, setTitle] = useState(paramTitle || "");
  const [description, setDescription] = useState("");
  const [grade, setGrade] = useState<GradeType>(initialGrade);
  const [category, setCategory] = useState<CategoryType>(initialCategory);
  const [subject, setSubject] = useState<SubjectType>(initialSubject);
  const [chapter, setChapter] = useState("");
  const [topic, setTopic] = useState("");
  const [tags, setTags] = useState("");

  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [blobEnabled, setBlobEnabled] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusStep, setStatusStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [aiReviewNotice, setAiReviewNotice] = useState<{
    title: string;
    reason: string;
    resourceId: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/upload-token")
      .then((res) => (res.ok ? res.json() : { blobEnabled: false }))
      .then((data) => setBlobEnabled(Boolean(data?.blobEnabled)))
      .catch(() => setBlobEnabled(false));
  }, []);

  useEffect(() => {
    if (!paramGrade && user?.grade && GRADES.includes(user.grade as GradeType)) {
      setGrade(user.grade as GradeType);
    }
  }, [user, paramGrade]);

  // Manage object URLs for image thumbnails cleanly
  useEffect(() => {
    const urls = attachedFiles.map((f) =>
      isImageFile(f.name, f.type) ? URL.createObjectURL(f) : ""
    );
    setPreviewUrls(urls);
    return () => {
      urls.forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, [attachedFiles]);

  const isMultiImageMode =
    attachedFiles.length > 1 &&
    attachedFiles.every((f) => isImageFile(f.name, f.type));

  const validateAndAttachFiles = (incomingList: FileList | File[] | null, append = false) => {
    setError(null);
    if (!incomingList) return;
    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;

    for (const f of incoming) {
      if (f.size === 0) {
        setError(`"${f.name}" is empty (0 bytes). Please select a valid file.`);
        return;
      }
      const ext = getFileExtension(f.name);
      if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
        setError(`Executable files (${ext}) cannot be uploaded for student safety.`);
        return;
      }
    }

    if (append) {
      const combined = [...attachedFiles, ...incoming];
      if (!combined.every((f) => isImageFile(f.name, f.type))) {
        setError("You can combine multiple images into a PDF, or upload 1 document/other file at a time.");
        return;
      }
      const totalSize = combined.reduce((sum, f) => sum + f.size, 0);
      if (totalSize > MAX_UPLOAD_BYTES * 2) {
        setError("Total selected photos exceed size limit.");
        return;
      }
      setAttachedFiles(combined);
      return;
    }

    if (incoming.length > 1) {
      const allImages = incoming.every((f) => isImageFile(f.name, f.type));
      if (!allImages) {
        setError(
          "To upload multiple files at once, select multiple photos (they will be merged into one PDF). For Word/PPT/PDF/ZIP or other files, upload 1 file at a time."
        );
        return;
      }
      setAttachedFiles(incoming);
    } else {
      const single = incoming[0];
      if (single.size > MAX_UPLOAD_BYTES) {
        setError("File exceeds the 25 MB maximum upload limit.");
        return;
      }
      setAttachedFiles([single]);
    }
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= attachedFiles.length) return;
    const updated = [...attachedFiles];
    const [moved] = updated.splice(index, 1);
    updated.splice(nextIdx, 0, moved);
    setAttachedFiles(updated);
  };

  const removeFile = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const appendMode =
      attachedFiles.length >= 1 &&
      attachedFiles.every((f) => isImageFile(f.name, f.type)) &&
      Array.from(e.dataTransfer.files || []).every((f) => isImageFile(f.name, f.type));
    validateAndAttachFiles(e.dataTransfer.files, appendMode);
  };

  const handlePreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      router.push("/login?redirect=/upload");
      return;
    }

    if (!title.trim() || !description.trim() || !chapter.trim() || !topic.trim()) {
      setError("Please fill in all required text fields (title, chapter, topic, and description).");
      return;
    }

    if (attachedFiles.length === 0) {
      setError("Please attach a document, image(s), or study file before continuing.");
      return;
    }

    setShowConfirmModal(true);
  };

  const uploadFormDataWithProgress = (formData: FormData): Promise<{ status: number; data: any }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/resources/upload", true);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
          setUploadProgress(pct);
          setStatusStep(`Uploading to PadhoOrion... ${pct}%`);
        }
      };

      xhr.onload = () => {
        let parsed: any = {};
        try {
          parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        } catch {
          parsed = {};
        }
        resolve({ status: xhr.status, data: parsed });
      };

      xhr.onerror = () => {
        reject(new Error("Network error while uploading file. Please check your connection."));
      };

      xhr.send(formData);
    });
  };

  const handleConfirmedUpload = async () => {
    if (attachedFiles.length === 0) return;
    setIsSubmitting(true);
    setError(null);
    setAiReviewNotice(null);
    setUploadProgress(0);

    try {
      let fileToUpload: File;

      if (attachedFiles.length > 1) {
        setStatusStep(`Converting ${attachedFiles.length} photos into a single PDF...`);
        fileToUpload = await convertImagesToPdf(attachedFiles, title);
      } else {
        fileToUpload = attachedFiles[0];
      }

      if (fileToUpload.size > MAX_UPLOAD_BYTES) {
        throw new Error("Generated file exceeds the 25 MB maximum upload limit.");
      }

      let uploadResStatus = 201;
      let data: any = {};

      if (blobEnabled) {
        setStatusStep("Uploading directly to cloud storage... 0%");
        const safeName = fileToUpload.name.replace(/[^a-zA-Z0-9._-]/g, "_") || "study_resource";
        const blobResult = await blobUpload(safeName, fileToUpload, {
          access: "public",
          handleUploadUrl: "/api/upload-token",
          multipart: fileToUpload.size > 4 * 1024 * 1024,
          onUploadProgress: (progress) => {
            const pct = Math.min(99, Math.round(progress.percentage));
            setUploadProgress(pct);
            setStatusStep(`Uploading to cloud storage... ${pct}%`);
          },
        });

        setUploadProgress(100);
        setStatusStep("Saving resource metadata...");

        const metaRes = await fetch("/api/resources/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            grade,
            category,
            subject,
            chapter: chapter.trim(),
            topic: topic.trim(),
            tags: tags.trim(),
            blobUrl: blobResult.url,
            fileName: fileToUpload.name,
            fileType: fileToUpload.type || blobResult.contentType,
            fileSize: fileToUpload.size,
          }),
        });
        uploadResStatus = metaRes.status;
        data = await metaRes.json().catch(() => ({}));
      } else {
        setStatusStep("Uploading to PadhoOrion... 0%");
        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("description", description.trim());
        formData.append("grade", grade);
        formData.append("category", category);
        formData.append("subject", subject);
        formData.append("chapter", chapter.trim());
        formData.append("topic", topic.trim());
        formData.append("tags", tags.trim());
        formData.append("file", fileToUpload);

        const xhrRes = await uploadFormDataWithProgress(formData);
        uploadResStatus = xhrRes.status;
        data = xhrRes.data;
        setUploadProgress(100);
      }

      if (uploadResStatus < 200 || uploadResStatus >= 300) {
        if (uploadResStatus === 413) {
          throw new Error(
            "File exceeds hosting body limit (~4 MB without cloud Blob storage). Ask admin to enable BLOB_READ_WRITE_TOKEN or attach a smaller file."
          );
        }
        if (uploadResStatus === 401) {
          router.push("/login?redirect=/upload");
          throw new Error("Your session expired. Please log in again.");
        }
        throw new Error(data.error || `Upload failed (HTTP ${uploadResStatus}). Please try again.`);
      }

      if (uploadResStatus === 202 || data?.pendingReview) {
        setShowConfirmModal(false);
        setAiReviewNotice({
          title: title.trim(),
          reason:
            data?.aiScan?.reason ||
            "Content appeared unrelated to school or studies.",
          resourceId: data?.resource?.id || "",
        });
        setAttachedFiles([]);
        setTitle("");
        setDescription("");
        setChapter("");
        setTopic("");
        setTags("");
        return;
      }

      if (paramRequestId && data?.resource?.id) {
        setStatusStep("Linking notes to student request...");
        await Promise.allSettled([
          fetch(`/api/requests/${paramRequestId}/reply`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: `Uploaded notes for this request: "${title.trim()}"`,
              resourceId: data.resource.id,
            }),
          }),
          fetch(`/api/requests/${paramRequestId}/fulfill`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ noteId: data.resource.id }),
          }),
        ]);
      }

      setSuccess(true);
      setShowConfirmModal(false);

      setTimeout(() => {
        router.push(paramRequestId ? `/requests` : `/resource/${data.resource.id}`);
      }, 900);
    } catch (err: any) {
      const msg =
        err?.message === "Load failed"
          ? "Upload connection was interrupted (if deploying or over 4 MB without Vercel Blob storage, wait a moment and try again)."
          : err?.message;
      setError(msg || "Failed to publish resource. Please try again.");
      setShowConfirmModal(false);
    } finally {
      setIsSubmitting(false);
      setStatusStep(null);
      setUploadProgress(null);
    }
  };

  if (authLoading) {
    return (
      <div className="p-12 text-center text-sm text-slate-500 font-medium">
        Checking your student session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 bg-white border border-slate-200 rounded-2xl shadow-lg text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#fbeee8] text-[#c96442] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-extrabold text-slate-900">Sign In to Upload Notes</h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          Please log in to your PadhoOrion student account so your notes show your name and grade badge.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            href="/login?redirect=/upload"
            className="px-5 py-2.5 bg-[#c96442] hover:bg-[#b05536] text-white text-xs font-bold rounded-xl shadow-sm transition"
          >
            Log In
          </Link>
          <Link
            href="/register"
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition"
          >
            Join Free
          </Link>
        </div>
      </div>
    );
  }

  const singleFile = attachedFiles.length === 1 ? attachedFiles[0] : null;
  const singleIsImage = singleFile ? isImageFile(singleFile.name, singleFile.type) : false;

  return (
    <div className="max-w-3xl mx-auto my-4 sm:my-8 animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 sm:p-8">
        {/* Header */}
        <div className="mb-6">
          <Link
            href="/grades"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 mb-2 font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Explorer</span>
          </Link>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Share Educational Resource
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 font-sans">
            Share documents (PDF, Word, PowerPoint, Excel, Text, ZIP, or any study file) or select multiple photos to auto-convert into a multi-page PDF.
          </p>

          <div className="mt-3.5 p-3.5 bg-indigo-50/60 border border-indigo-100 rounded-xl text-xs text-indigo-900 font-medium">
            <strong>Open School Policy:</strong> You can upload to any grade (6th through 10th) regardless of your current profile grade. A confirmation modal will verify your destination before upload.
          </div>

          {paramRequestId && (
            <div className="mt-3 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 font-semibold flex items-center justify-between gap-2">
              <span>
                Fulfilling Student Note Request: once published, this note will automatically be linked as the solution!
              </span>
              <Link href="/requests" className="underline text-emerald-700 shrink-0">
                View Request
              </Link>
            </div>
          )}

          {uploadProgress !== null && (
            <div className="mt-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>{statusStep || "Uploading..."}</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#c96442] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm rounded-xl flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {aiReviewNotice && (
          <div className="mb-5 p-4 bg-amber-50 border-2 border-amber-300 text-amber-950 rounded-2xl space-y-2 shadow-sm">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-extrabold text-sm">
                  Not Related to School or Studies — Sent to Admin Review Queue
                </div>
                <p className="text-xs leading-relaxed text-amber-900">
                  Our AI content checker flagged <strong>&ldquo;{aiReviewNotice.title}&rdquo;</strong> as not related to school or studies:{" "}
                  <span className="font-semibold">{aiReviewNotice.reason}</span>
                </p>
                <p className="text-xs leading-relaxed text-amber-900">
                  Your submission has been forwarded to the Admin for checking before it can go live.{" "}
                  <strong>If the admin confirms it is not study-related, your account will receive a warning.</strong>
                </p>
                <div className="pt-1 flex flex-wrap gap-2">
                  <Link
                    href="/my-uploads"
                    className="px-3 py-1.5 rounded-lg bg-amber-200/80 hover:bg-amber-300 text-amber-950 text-xs font-bold transition"
                  >
                    View Status in My Uploads
                  </Link>
                  {aiReviewNotice.resourceId && (
                    <Link
                      href={`/resource/${aiReviewNotice.resourceId}`}
                      className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-bold transition"
                    >
                      Inspect Submission
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {success && (
          <div className="mb-4 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl flex items-center gap-2 font-medium">
            <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" />
            <span>Resource published successfully! Redirecting to resource page...</span>
          </div>
        )}

        <form onSubmit={handlePreSubmit} className="space-y-5">
          {/* Title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Resource Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Chapter 4: Linear Equations & Coordinate Geometry Comprehensive Notes"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* Destination Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Destination Grade *
              </label>
              <select
                value={grade}
                onChange={(e) => {
                  const nextGrade = e.target.value as GradeType;
                  setGrade(nextGrade);
                  if (!isSubjectValidForGrade(subject, nextGrade)) {
                    setSubject("Maths");
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white font-medium"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryType)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white font-medium"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Subject *
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value as SubjectType)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white font-medium"
              >
                {getSubjectsForGrade(grade).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Chapter & Topic */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Chapter / Unit *
              </label>
              <input
                type="text"
                required
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="e.g. Chapter 4: Linear Equations"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Specific Topic *
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Graph Plotting & Distance Formula"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Description & Highlights *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what is covered in this resource, study tips, key formulas, or practice problems included..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* File Attachment: Any Document/File OR Multiple Photos -> Auto PDF */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Attachment * (Documents, Any File, or Multiple Photos → Auto PDF)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={handleDrop}
              className={`p-6 border-2 border-dashed rounded-2xl transition-colors text-center ${
                isDragging
                  ? "bg-indigo-50/70 border-indigo-500"
                  : "bg-slate-50 border-slate-200 hover:border-indigo-400"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                id="file-upload"
                multiple
                onChange={(e) => {
                  validateAndAttachFiles(e.target.files, false);
                  e.target.value = "";
                }}
                className="hidden"
              />
              <input
                ref={addMorePhotosRef}
                type="file"
                id="add-more-photos"
                multiple
                accept="image/*"
                onChange={(e) => {
                  validateAndAttachFiles(e.target.files, true);
                  e.target.value = "";
                }}
                className="hidden"
              />

              <label
                htmlFor="file-upload"
                className="cursor-pointer flex flex-col items-center justify-center gap-2"
              >
                <div className="p-3 rounded-full bg-indigo-50 text-indigo-600">
                  <UploadIcon className="w-6 h-6" />
                </div>
                <span className="font-bold text-sm text-slate-900">
                  {attachedFiles.length > 0
                    ? `${attachedFiles.length} ${attachedFiles.length === 1 ? "file" : "photos"} selected (click to replace)`
                    : isDragging
                    ? "Drop your files here!"
                    : "Click to select files or drag & drop"}
                </span>
                <span className="text-xs text-slate-400">
                  Supports PDF, Word, PPT, Excel, TXT, ZIP, any study file — or select multiple photos to auto-merge into a PDF
                </span>
              </label>

              {/* Single Document / File / Image Preview */}
              {singleFile && (
                <div className="mt-4 flex flex-col items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 shadow-xs">
                    {singleIsImage ? (
                      <ImageIcon className="w-4 h-4 text-[#c96442]" />
                    ) : (
                      <FileText className="w-4 h-4 text-indigo-600" />
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 font-bold text-[10px] text-slate-700">
                      {getDisplayFileBadge(singleFile.name, singleFile.type).label}
                    </span>
                    <span className="font-semibold truncate max-w-[200px] sm:max-w-xs">
                      {singleFile.name}
                    </span>
                    <span className="text-slate-400">({formatBytes(singleFile.size)})</span>
                    <button
                      type="button"
                      onClick={() => setAttachedFiles([])}
                      className="p-0.5 text-rose-500 hover:bg-slate-100 rounded"
                      title="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {singleIsImage && (
                    <div className="flex flex-col items-center gap-2">
                      {previewUrls[0] && (
                        <img
                          src={previewUrls[0]}
                          alt="Preview"
                          className="max-h-36 rounded-lg border border-slate-200 shadow-xs object-contain"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => addMorePhotosRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#fbeee8] hover:bg-[#f6dfd4] text-[#c96442] border border-[#f5d0c2] text-xs font-bold transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add More Photos (Auto-Convert to PDF)</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Multi-Photo PDF Merger Preview & Page Ordering */}
              {isMultiImageMode && (
                <div className="mt-4 p-4 bg-white border border-[#f0c8ba] rounded-xl text-left space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#c96442]">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        Multi-Photo PDF Mode ({attachedFiles.length} pages will be merged into 1 PDF)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addMorePhotosRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fbeee8] hover:bg-[#f6dfd4] text-[#c96442] text-[11px] font-bold transition"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add More Photos</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {attachedFiles.map((imgFile, idx) => (
                      <div
                        key={`${imgFile.name}-${idx}`}
                        className="flex items-center justify-between gap-3 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono font-bold text-[10px] shrink-0">
                            Page {idx + 1}
                          </span>
                          {previewUrls[idx] && (
                            <img
                              src={previewUrls[idx]}
                              alt={imgFile.name}
                              className="w-9 h-9 rounded object-cover border border-slate-200 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{imgFile.name}</p>
                            <p className="text-[10px] text-slate-400">{formatBytes(imgFile.size)}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveFile(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30"
                            title="Move page up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFile(idx, 1)}
                            disabled={idx === attachedFiles.length - 1}
                            className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30"
                            title="Move page down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFile(idx)}
                            className="p-1 rounded hover:bg-rose-100 text-rose-500"
                            title="Remove photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Optional Tags */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Keywords & Tags (Optional)
            </label>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g. algebra, coordinate-geometry, solved-numericals, unit-test-prep"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* Submit Trigger (Opens Confirmation Modal) */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-400 italic">
              * A confirmation prompt will verify your destination before upload.
            </span>

            <button
              type="submit"
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl shadow-md shadow-indigo-500/20 transition-all hover:shadow-lg"
            >
              Continue to Confirm
            </button>
          </div>
        </form>
      </div>

      {/* MANDATORY CONFIRMATION MODAL */}
      <ConfirmationModal
        isOpen={showConfirmModal}
        title="Confirm Educational Upload"
        message={
          statusStep ||
          (isMultiImageMode
            ? `Are you sure you want to convert these ${attachedFiles.length} photos into a PDF and upload it?`
            : "Are you sure you want to upload this resource?")
        }
        destinationDetails={[
          { label: "Grade", value: grade },
          { label: "Subject", value: subject },
          { label: "Category", value: category },
        ]}
        confirmText={isMultiImageMode ? "Convert to PDF & Upload" : "Yes, Upload"}
        cancelText="No, Go Back"
        isSubmitting={isSubmitting}
        onConfirm={handleConfirmedUpload}
        onCancel={() => !isSubmitting && setShowConfirmModal(false)}
      />
    </div>
  );
}

export default function UploadPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-500">Loading upload form...</div>}>
      <UploadContent />
    </Suspense>
  );
}

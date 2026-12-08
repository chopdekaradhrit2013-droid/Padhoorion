"use client";

import React, { useState, useEffect, Suspense } from "react";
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
} from "lucide-react";
import { GRADES, CATEGORIES, SUBJECTS, GradeType, CategoryType, SubjectType } from "@/lib/constants";
import { useAuth } from "@/context/AuthContext";
import { ConfirmationModal } from "@/components/ConfirmationModal";

const ALLOWED_EXT_REGEX = /\.(pdf|png|jpe?g|webp|svg)$/i;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function UploadContent() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const paramGrade = searchParams.get("grade") as GradeType | null;
  const paramCategory = searchParams.get("category") as CategoryType | null;

  const initialGrade: GradeType =
    paramGrade && GRADES.includes(paramGrade) ? paramGrade : "8th Grade";
  const initialCategory: CategoryType =
    paramCategory && CATEGORIES.some((c) => c.name === paramCategory)
      ? paramCategory
      : "Handwritten Notes";

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [grade, setGrade] = useState<GradeType>(initialGrade);
  const [category, setCategory] = useState<CategoryType>(initialCategory);
  const [subject, setSubject] = useState<SubjectType>("Mathematics");
  const [chapter, setChapter] = useState("");
  const [topic, setTopic] = useState("");
  const [tags, setTags] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Sync default grade once user finishes loading if URL didn't specify one
  useEffect(() => {
    if (!paramGrade && user?.grade && GRADES.includes(user.grade as GradeType)) {
      setGrade(user.grade as GradeType);
    }
  }, [user, paramGrade]);

  const validateAndAttachFile = (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }

    if (selected.size === 0) {
      setError("The selected file is empty (0 bytes). Please choose a valid PDF or image.");
      return;
    }

    if (selected.size > MAX_UPLOAD_BYTES) {
      setError("File exceeds the 25 MB maximum upload limit.");
      return;
    }

    const isValidExt = ALLOWED_EXT_REGEX.test(selected.name);
    const isValidMime =
      selected.type === "application/pdf" ||
      selected.type === "application/x-pdf" ||
      selected.type.startsWith("image/");

    if (!isValidExt && !isValidMime) {
      setError("Unsupported file type. Please attach a PDF, PNG, JPG, WEBP, or SVG file.");
      return;
    }

    setFile(selected);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] || null;
    validateAndAttachFile(droppedFile);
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

    if (!file) {
      setError("Please attach a PDF document or image file before continuing.");
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmedUpload = async () => {
    if (!file) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("grade", grade);
      formData.append("category", category);
      formData.append("subject", subject);
      formData.append("chapter", chapter.trim());
      formData.append("topic", topic.trim());
      formData.append("tags", tags.trim());
      formData.append("file", file);

      const res = await fetch("/api/resources/upload", {
        method: "POST",
        body: formData,
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        if (res.status === 413) {
          throw new Error(
            "File is too large for serverless hosting (max ~4 MB on cloud deployments). Please compress your PDF/image and try again."
          );
        }
        if (res.status === 401) {
          router.push("/login?redirect=/upload");
          throw new Error("Your session expired. Please log in again.");
        }
        throw new Error(data.error || `Upload failed (HTTP ${res.status}). Please try again.`);
      }

      setSuccess(true);
      setShowConfirmModal(false);

      setTimeout(() => {
        router.push(`/resource/${data.resource.id}`);
      }, 900);
    } catch (err: any) {
      setError(err.message || "Failed to publish resource. Please try again.");
      setShowConfirmModal(false);
    } finally {
      setIsSubmitting(false);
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
            Contribute your lecture notes, worksheets, or solved papers to help peers across the school.
          </p>

          <div className="mt-3.5 p-3.5 bg-indigo-50/60 border border-indigo-100 rounded-xl text-xs text-indigo-900 font-medium">
            <strong>Open School Policy:</strong> You can upload to any grade (6th through 10th) regardless of your current profile grade. A confirmation modal will verify your destination before upload.
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm rounded-xl flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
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
                onChange={(e) => setGrade(e.target.value as GradeType)}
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
                {SUBJECTS.map((s) => (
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

          {/* File Attachment with real Drag & Drop */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Attachment * (PDF or Images)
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
                type="file"
                id="file-upload"
                accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={(e) => validateAndAttachFile(e.target.files?.[0] || null)}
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
                  {file ? file.name : isDragging ? "Drop your file here!" : "Click to select file or drag & drop"}
                </span>
                <span className="text-xs text-slate-400">
                  Supports PDF, PNG, JPG, WEBP, SVG (keep under ~4 MB on cloud hosting)
                </span>
              </label>

              {file && (
                <div className="mt-3.5 inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 shadow-xs">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="font-semibold">{file.name}</span>
                  <span className="text-slate-400">
                    ({file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : `${(file.size / 1024).toFixed(1)} KB`})
                  </span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="p-0.5 text-rose-500 hover:bg-slate-100 rounded"
                    title="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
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
        message="Are you sure you want to upload this resource?"
        destinationDetails={[
          { label: "Grade", value: grade },
          { label: "Subject", value: subject },
          { label: "Category", value: category },
        ]}
        confirmText="Yes, Upload"
        cancelText="No, Go Back"
        isSubmitting={isSubmitting}
        onConfirm={handleConfirmedUpload}
        onCancel={() => setShowConfirmModal(false)}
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

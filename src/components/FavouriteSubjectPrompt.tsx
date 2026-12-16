"use client";

import React, { useState, useEffect } from "react";
import { Sparkles, Check, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getSubjectsForGrade } from "@/lib/constants";

export function FavouriteSubjectPrompt() {
  const { user, loading, refreshUser } = useAuth();
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDismissedLocally(false);
    setSelectedSubject("");
    setError(null);
  }, [user?.id]);

  const shouldShow =
    !loading &&
    Boolean(user) &&
    user?.favouriteSubjectPromptSeen === false &&
    !user?.favouriteSubject &&
    !user?.impersonatedBy &&
    !user?.isBanned &&
    !dismissedLocally;

  if (!shouldShow || !user) return null;

  const availableSubjects = getSubjectsForGrade(user.grade);

  const handleSave = async (subjectToSave: string | null) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/users/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          favouriteSubject: subjectToSave,
          favouriteSubjectPromptSeen: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not save favourite subject.");
      }
      setDismissedLocally(true);
      await refreshUser();
    } catch (err: any) {
      setError(err?.message || "Failed to update preference. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fav-subject-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#fbeee8] text-[#c96442] border border-[#f0c8ba]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 id="fav-subject-modal-title" className="text-base sm:text-lg font-extrabold text-slate-900">
                Quick Question, {user.username}!
              </h2>
              <p className="text-xs text-slate-500">
                Which school subject do you enjoy the most?
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSave(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 transition-colors"
            title="Skip for now"
            aria-label="Skip favourite subject question"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Pick your favourite subject to feature it on your student profile. We&apos;ll only ask once—you can add, change, or remove it anytime in Profile Settings.
          </p>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {availableSubjects.map((subject) => {
              const isSelected = selectedSubject === subject;
              return (
                <button
                  key={subject}
                  type="button"
                  disabled={submitting}
                  onClick={() => setSelectedSubject(isSelected ? "" : subject)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                    isSelected
                      ? "bg-[#c96442] text-white border-[#c96442] shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:border-[#c96442]/60 hover:bg-[#fbeee8]"
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{subject}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSave(null)}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              Skip (Don&apos;t ask again)
            </button>

            <button
              type="button"
              disabled={submitting || !selectedSubject}
              onClick={() => handleSave(selectedSubject)}
              className="px-5 py-2.5 rounded-xl bg-[#c96442] hover:bg-[#b05536] text-white text-xs font-extrabold shadow-sm transition-all disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save to My Profile"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

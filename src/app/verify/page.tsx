"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle,
  ArrowRight,
  Mail,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, refreshUser } = useAuth();

  const paramEmail = searchParams.get("email") || "";
  const paramCode = searchParams.get("code") || "";

  const [email, setEmail] = useState(paramEmail);
  const [code, setCode] = useState(paramCode);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    searchParams.get("sent") === "1" && paramEmail
      ? `We sent a 6-digit verification code and instant verify link to ${paramEmail}. Check your inbox (and spam folder).`
      : null
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submitVerification = async (targetEmail: string, targetCode: string) => {
    setVerifying(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail.trim() || undefined,
          code: targetCode.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Invalid verification code. Please check and try again.");
      }

      setVerifiedSuccess(true);
      await refreshUser();
      setTimeout(() => {
        router.replace("/");
        router.refresh();
      }, 1000);
    } catch (err: any) {
      setError(err?.message || "Verification failed.");
    } finally {
      setVerifying(false);
    }
  };

  // Automatically verify when user clicks the 1-click magic link from email
  useEffect(() => {
    if (paramCode && paramCode.trim().length >= 6) {
      submitVerification(paramEmail, paramCode);
    }
  }, [paramEmail, paramCode]);

  // If already logged in and verified without pending code, redirect home cleanly
  useEffect(() => {
    if (!paramEmail && !paramCode && user?.isVerified) {
      const timer = setTimeout(() => {
        router.replace("/");
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, [user, paramEmail, paramCode, router]);

  const handleResend = async () => {
    if (!email.trim()) {
      setError("Please enter your registered email address first.");
      return;
    }
    setResending(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resend",
          email: email.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not resend verification code.");
      }
      setNotice(data.message || `Fresh code sent to ${email.trim()}!`);
      setCooldown(30);
    } catch (err: any) {
      setError(err?.message || "Failed to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  if (verifiedSuccess || (!paramEmail && !paramCode && user?.isVerified)) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-white border border-slate-200 rounded-2xl shadow-xl text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Email Verified &amp; Account Active
          </h1>
          <p className="text-sm text-slate-600 font-sans">
            Welcome to PadhoOrion! Redirecting you straight to your dashboard...
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 bg-[#c96442] hover:bg-[#b05536] text-white font-bold rounded-xl transition-all shadow-md shadow-[#c96442]/20"
        >
          <span>Go to Dashboard</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto my-12 p-6 sm:p-8 bg-white border border-slate-200 rounded-2xl shadow-xl space-y-5">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-[#fbeee8] text-[#c96442] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Verify Your Email
        </h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          Enter the 6-digit verification code sent to your email address or click the automatic verify button in your inbox.
        </p>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-start gap-2 font-medium">
          <Mail className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start gap-2 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitVerification(email, code);
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            Registered Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="yourname@gmail.com"
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c96442]/30"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            6-Digit Verification Code
          </label>
          <input
            type="text"
            required
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-2xl font-black tracking-[0.4em] text-[#c96442] focus:outline-none focus:ring-2 focus:ring-[#c96442]/30"
          />
        </div>

        <button
          type="submit"
          disabled={verifying || code.trim().length < 6}
          className="w-full py-2.5 px-4 bg-[#c96442] hover:bg-[#b05536] text-white font-bold text-sm rounded-xl shadow-md shadow-[#c96442]/20 transition-all disabled:opacity-50"
        >
          {verifying ? "Verifying Code..." : "Verify Email & Continue"}
        </button>
      </form>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
          className="inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:underline disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
          <span>
            {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? "Sending..." : "Resend Code"}
          </span>
        </button>

        <Link href="/login" className="font-semibold text-slate-500 hover:text-slate-800">
          Back to Log In
        </Link>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-500">Loading verification...</div>}>
      <VerifyContent />
    </Suspense>
  );
}

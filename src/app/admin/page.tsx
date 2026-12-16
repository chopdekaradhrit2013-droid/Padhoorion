"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  Users,
  FileText,
  MessageSquare,
  Flag,
  Megaphone,
  Search,
  Trash2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  Plus,
  Key,
  LogIn,
  Copy,
  Check,
  Lock,
  Shield,
  Filter,
  StickyNote,
  Eye,
  EyeOff,
  Pencil,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ANNOUNCEMENT_DURATIONS } from "@/lib/constants";
import { UserAvatar } from "@/components/UserAvatar";
import { GradeTag } from "@/components/GradeTag";
import { formatTimeAgo } from "@/lib/utils";

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<"overview" | "ai-reviews" | "active-users" | "all-users" | "posts" | "reports" | "announcements" | "email" | "notes">("overview");
  const [stats, setStats] = useState<any>(null);

  // Private Admin Notes state (only visible to the logged-in admin himself)
  const [adminNotes, setAdminNotes] = useState<any[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [noteTitleInput, setNoteTitleInput] = useState("");
  const [noteContentInput, setNoteContentInput] = useState("");
  const [noteSensitiveInput, setNoteSensitiveInput] = useState(true);
  const [noteSaving, setNoteSaving] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState("");
  const [editNoteContent, setEditNoteContent] = useState("");
  const [editNoteSensitive, setEditNoteSensitive] = useState(true);
  const [revealedNoteIds, setRevealedNoteIds] = useState<Record<string, boolean>>({});
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);
  const [noteStatusMsg, setNoteStatusMsg] = useState<string | null>(null);
  const [noteErrorMsg, setNoteErrorMsg] = useState<string | null>(null);

  // AI Pending Reviews queue state
  const [pendingReviews, setPendingReviews] = useState<any[]>([]);
  const [pendingReviewsLoading, setPendingReviewsLoading] = useState(false);
  const [rejectReviewItem, setRejectReviewItem] = useState<any | null>(null);
  const [rejectReviewReason, setRejectReviewReason] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Email settings state
  const [gmailConfigured, setGmailConfigured] = useState(false);
  const [emailVerificationActive, setEmailVerificationActive] = useState(false);
  const [emailConfigSource, setEmailConfigSource] = useState<"database" | "env" | "none">("none");
  const [configuredGmailUser, setConfiguredGmailUser] = useState("");
  const [gmailInput, setGmailInput] = useState("chopdekaradhrit2013@gmail.com");
  const [appPasswordInput, setAppPasswordInput] = useState("");
  const [emailTesting, setEmailTesting] = useState(false);
  const [emailSettingsNotice, setEmailSettingsNotice] = useState<string | null>(null);
  const [emailSettingsError, setEmailSettingsError] = useState<string | null>(null);
  const [testCodeEmail, setTestCodeEmail] = useState("chopdekaradhrit2013@gmail.com");
  const [sendingTestCode, setSendingTestCode] = useState(false);
  const [testCodeResult, setTestCodeResult] = useState<{ code: string; email: string } | null>(null);

  // Live Active Users tab state (filter=online)
  const [activeUsersList, setActiveUsersList] = useState<any[]>([]);
  const [activeUserSearch, setActiveUserSearch] = useState("");
  const [activeUserLoading, setActiveUserLoading] = useState(false);

  // All Registered Users tab state (admin only - filter=all, active, warned, banned, student, admin)
  const [allUsersList, setAllUsersList] = useState<any[]>([]);
  const [allUserSearch, setAllUserSearch] = useState("");
  const [allUserFilter, setAllUserFilter] = useState<"all" | "active" | "warned" | "banned" | "student" | "admin">("all");
  const [allUserLoading, setAllUserLoading] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  // Delete User confirmation state
  const [deleteModalUser, setDeleteModalUser] = useState<any | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // All Posts / Content Management tab state (Admin can delete any post regardless of author)
  const [postsSubTab, setPostsSubTab] = useState<"resources" | "requests">("resources");
  const [postsList, setPostsList] = useState<any[]>([]);
  const [noteRequestsList, setNoteRequestsList] = useState<any[]>([]);
  const [postsSearch, setPostsSearch] = useState("");
  const [postsLoading, setPostsLoading] = useState(false);
  const [deleteModalPost, setDeleteModalPost] = useState<{
    type: "resource" | "request";
    id: string;
    title: string;
    authorName?: string;
  } | null>(null);
  const [deletePostSubmitting, setDeletePostSubmitting] = useState(false);

  // Reports tab state
  const [reportsList, setReportsList] = useState<any[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);

  // Announcements tab state
  const [announcementsList, setAnnouncementsList] = useState<any[]>([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementContent, setAnnouncementContent] = useState("");
  const [announcementPriority, setAnnouncementPriority] = useState<"NORMAL" | "HIGH" | "URGENT">("NORMAL");
  const [announcementDuration, setAnnouncementDuration] = useState<string>("7_DAYS");
  const [announcementSubmitting, setAnnouncementSubmitting] = useState(false);
  const [announcementNotice, setAnnouncementNotice] = useState<string | null>(null);

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Admin test access state
  const [resetModalUser, setResetModalUser] = useState<any | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  // Moderation Modals State (Warn, Ban, Unban)
  const [warnModalUser, setWarnModalUser] = useState<any | null>(null);
  const [warnReasonInput, setWarnReasonInput] = useState("");
  const [warnSubmitting, setWarnSubmitting] = useState(false);

  const [banModalUser, setBanModalUser] = useState<any | null>(null);
  const [banReasonInput, setBanReasonInput] = useState("");
  const [banSubmitting, setBanSubmitting] = useState(false);

  const [unbanModalUser, setUnbanModalUser] = useState<any | null>(null);
  const [unbanSubmitting, setUnbanSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user && user.role !== "ADMIN") {
      router.push("/");
    }
  }, [user, authLoading]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    const timer = setTimeout(() => {
      fetchActiveUsers(activeUserSearch);
    }, activeUserSearch.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [activeUserSearch]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    const timer = setTimeout(() => {
      fetchAllUsers(allUserFilter, allUserSearch);
    }, allUserSearch.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [allUserSearch]);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    const timer = setTimeout(() => {
      fetchAllPosts(postsSearch);
    }, postsSearch.trim() ? 200 : 0);
    return () => clearTimeout(timer);
  }, [postsSearch]);

  const fetchStats = async () => {
    try {
      const res = await fetch("/api/admin/overview");
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchActiveUsers = async (search = activeUserSearch) => {
    setActiveUserLoading(true);
    try {
      const res = await fetch(`/api/admin/users?filter=online&search=${encodeURIComponent(search)}`);
      if (res.ok) {
        const data = await res.json();
        setActiveUsersList(data.users || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setActiveUserLoading(false);
    }
  };

  const fetchAllUsers = async (filter = allUserFilter, search = allUserSearch) => {
    setAllUserLoading(true);
    try {
      const res = await fetch(`/api/admin/users?filter=${filter}&search=${encodeURIComponent(search)}`);
      if (res.ok) {
        const data = await res.json();
        setAllUsersList(data.users || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAllUserLoading(false);
    }
  };

  const fetchReports = async () => {
    setReportsLoading(true);
    try {
      const res = await fetch("/api/admin/reports");
      if (res.ok) {
        const data = await res.json();
        setReportsList(data.reports || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setReportsLoading(false);
    }
  };

  const fetchAnnouncements = async () => {
    try {
      const res = await fetch("/api/admin/announcements");
      if (res.ok) {
        const data = await res.json();
        setAnnouncementsList(data.announcements || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAllPosts = async (search = postsSearch) => {
    setPostsLoading(true);
    try {
      const q = encodeURIComponent(search.trim());
      const [resNotes, resReqs] = await Promise.all([
        fetch(`/api/resources?limit=100&search=${q}`),
        fetch(`/api/requests?search=${q}`),
      ]);
      if (resNotes.ok) {
        const data = await resNotes.json();
        setPostsList(data.resources || []);
      }
      if (resReqs.ok) {
        const data = await resReqs.json();
        setNoteRequestsList(data.requests || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setPostsLoading(false);
    }
  };

  const fetchEmailSettings = async () => {
    try {
      const res = await fetch("/api/admin/email-settings");
      if (res.ok) {
        const data = await res.json();
        setGmailConfigured(Boolean(data.configured));
        setEmailVerificationActive(Boolean(data.verificationActive));
        setEmailConfigSource(data.source || "none");
        if (data.gmailUser) {
          setConfiguredGmailUser(data.gmailUser);
          setGmailInput(data.gmailUser);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handlePauseEmailVerification = async () => {
    setEmailTesting(true);
    setEmailSettingsNotice(null);
    setEmailSettingsError(null);
    try {
      const res = await fetch("/api/admin/email-settings", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to pause email verification.");
      setEmailVerificationActive(false);
      setEmailSettingsNotice(data.message);
      await fetchEmailSettings();
    } catch (err: any) {
      setEmailSettingsError(err.message || "Error updating email settings.");
    } finally {
      setEmailTesting(false);
    }
  };

  const handleResumeEmailVerification = async () => {
    setEmailTesting(true);
    setEmailSettingsNotice(null);
    setEmailSettingsError(null);
    try {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enableOnly: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resume email verification.");
      setEmailVerificationActive(true);
      setEmailSettingsNotice(data.message);
      await fetchEmailSettings();
    } catch (err: any) {
      setEmailSettingsError(err.message || "Error resuming email verification.");
    } finally {
      setEmailTesting(false);
    }
  };

  const handleSaveEmailSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailTesting(true);
    setEmailSettingsNotice(null);
    setEmailSettingsError(null);

    try {
      const res = await fetch("/api/admin/email-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gmailUser: gmailInput.trim(),
          appPassword: appPasswordInput.trim(),
          testRecipient: user?.email || gmailInput.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setGmailConfigured(true);
        setEmailVerificationActive(true);
        setEmailConfigSource("database");
        setConfiguredGmailUser(gmailInput.trim());
        setAppPasswordInput("");
        setEmailSettingsNotice(data.message);
      } else {
        setEmailSettingsError(data.error || "Failed to authenticate Gmail credentials.");
      }
    } catch (err: any) {
      setEmailSettingsError(err.message || "Network error testing Gmail connection.");
    } finally {
      setEmailTesting(false);
    }
  };

  const handleSendTestVerificationCode = async () => {
    setSendingTestCode(true);
    setEmailSettingsNotice(null);
    setEmailSettingsError(null);
    setTestCodeResult(null);

    try {
      const res = await fetch("/api/admin/email-settings/test-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetEmail: testCodeEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to dispatch verification email");
      }
      setEmailSettingsNotice(`✅ Verification code [${data.code}] delivered live to ${testCodeEmail.trim()}! Check your inbox.`);
      setTestCodeResult({ code: data.code, email: testCodeEmail.trim() });
    } catch (err: any) {
      setEmailSettingsError(err.message || "Failed to send verification code");
    } finally {
      setSendingTestCode(false);
    }
  };

  const refreshAllUserData = async () => {
    await Promise.all([
      fetchStats(),
      fetchActiveUsers(),
      fetchAllUsers(allUserFilter, allUserSearch),
    ]);
  };

  const fetchPendingReviews = async () => {
    setPendingReviewsLoading(true);
    try {
      const res = await fetch("/api/admin/pending-reviews");
      if (res.ok) {
        const data = await res.json();
        setPendingReviews(data.pendingResources || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setPendingReviewsLoading(false);
    }
  };

  const handleApprovePendingReview = async (resourceId: string) => {
    setReviewSubmitting(true);
    try {
      const res = await fetch("/api/admin/pending-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resourceId, decision: "approve" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to approve upload.");
      }
      setFeedbackMessage(data.message);
      await Promise.all([fetchPendingReviews(), fetchStats()]);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      alert(err.message || "Error approving upload.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleRejectWarnPendingReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReviewItem) return;
    setReviewSubmitting(true);
    try {
      const res = await fetch("/api/admin/pending-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resourceId: rejectReviewItem.id,
          decision: "reject_warn",
          reason: rejectReviewReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to reject upload.");
      }
      setFeedbackMessage(data.message);
      setRejectReviewItem(null);
      setRejectReviewReason("");
      await Promise.all([fetchPendingReviews(), fetchStats(), fetchAllUsers(allUserFilter, allUserSearch)]);
      setTimeout(() => setFeedbackMessage(null), 5000);
    } catch (err: any) {
      alert(err.message || "Error rejecting upload.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  useEffect(() => {
    if (user?.role === "ADMIN") {
      fetchStats();
      if (activeTab === "ai-reviews") fetchPendingReviews();
      if (activeTab === "active-users") fetchActiveUsers();
      if (activeTab === "all-users") fetchAllUsers(allUserFilter, allUserSearch);
      if (activeTab === "posts") fetchAllPosts(postsSearch);
      if (activeTab === "reports") fetchReports();
      if (activeTab === "announcements") fetchAnnouncements();
      if (activeTab === "email") fetchEmailSettings();
      if (activeTab === "notes") fetchAdminNotes();
    }
  }, [user, activeTab, allUserFilter]);

  const fetchAdminNotes = async () => {
    setNotesLoading(true);
    setNoteErrorMsg(null);
    try {
      const res = await fetch("/api/admin/notes");
      const data = await res.json();
      if (res.ok) {
        setAdminNotes(data.notes || []);
      } else {
        setNoteErrorMsg(data.error || "Failed to load private notes.");
      }
    } catch {
      setNoteErrorMsg("Network error while loading private notes.");
    } finally {
      setNotesLoading(false);
    }
  };

  const handleCreateAdminNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoteSaving(true);
    setNoteStatusMsg(null);
    setNoteErrorMsg(null);
    try {
      const res = await fetch("/api/admin/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: noteTitleInput,
          content: noteContentInput,
          isSensitive: noteSensitiveInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save note.");
      setNoteTitleInput("");
      setNoteContentInput("");
      setNoteStatusMsg("Private note saved securely.");
      await fetchAdminNotes();
      setTimeout(() => setNoteStatusMsg(null), 4000);
    } catch (err: any) {
      setNoteErrorMsg(err.message || "Error saving note.");
    } finally {
      setNoteSaving(false);
    }
  };

  const handleUpdateAdminNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNoteId) return;
    setNoteSaving(true);
    setNoteStatusMsg(null);
    setNoteErrorMsg(null);
    try {
      const res = await fetch("/api/admin/notes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingNoteId,
          title: editNoteTitle,
          content: editNoteContent,
          isSensitive: editNoteSensitive,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update note.");
      setEditingNoteId(null);
      setNoteStatusMsg("Private note updated.");
      await fetchAdminNotes();
      setTimeout(() => setNoteStatusMsg(null), 4000);
    } catch (err: any) {
      setNoteErrorMsg(err.message || "Error updating note.");
    } finally {
      setNoteSaving(false);
    }
  };

  const handleDeleteAdminNote = async (id: string) => {
    if (!confirm("Delete this private note? This cannot be undone.")) return;
    setNoteErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/notes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete note.");
      if (editingNoteId === id) setEditingNoteId(null);
      setNoteStatusMsg("Private note deleted.");
      await fetchAdminNotes();
      setTimeout(() => setNoteStatusMsg(null), 3500);
    } catch (err: any) {
      setNoteErrorMsg(err.message || "Error deleting note.");
    }
  };

  const handleCopyAdminNote = async (note: any) => {
    try {
      await navigator.clipboard.writeText(note.content || "");
      setCopiedNoteId(note.id);
      setTimeout(() => setCopiedNoteId((prev) => (prev === note.id ? null : prev)), 2500);
    } catch {
      alert("Clipboard copy failed. You can reveal the note and copy manually.");
    }
  };

  // Keep live online count & Active Users list refreshed every 20 seconds
  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    const interval = setInterval(() => {
      fetchStats();
      if (activeTab === "active-users") {
        fetchActiveUsers(activeUserSearch);
      }
    }, 20_000);
    return () => clearInterval(interval);
  }, [user, activeTab, activeUserSearch]);

  const handleDeleteAnyPost = async () => {
    if (!deleteModalPost) return;
    setDeletePostSubmitting(true);
    try {
      const endpoint =
        deleteModalPost.type === "resource"
          ? `/api/resources/${deleteModalPost.id}`
          : `/api/requests?id=${deleteModalPost.id}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete post.");
      }
      setFeedbackMessage(
        `${deleteModalPost.type === "resource" ? "Study post" : "Note request"} "${deleteModalPost.title}" has been permanently deleted.`
      );
      setDeleteModalPost(null);
      await Promise.all([fetchAllPosts(postsSearch), fetchStats()]);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to delete post.");
    } finally {
      setDeletePostSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteModalUser) return;
    setDeleteSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users?userId=${deleteModalUser.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete user.");
      }
      setFeedbackMessage(data.message || `User ${deleteModalUser.username} permanently deleted.`);
      setDeleteModalUser(null);
      await refreshAllUserData();
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to delete user.");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleWarnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warnModalUser) return;
    const cleanReason = warnReasonInput.trim();
    if (!cleanReason) {
      alert("Please provide a reason for the warning.");
      return;
    }

    setWarnSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: warnModalUser.id,
          action: "warn",
          reason: cleanReason,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedbackMessage(data.message);
        setWarnModalUser(null);
        setWarnReasonInput("");
        await refreshAllUserData();
        setTimeout(() => setFeedbackMessage(null), 4000);
      } else {
        alert(data.error || "Failed to issue warning.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error issuing warning.");
    } finally {
      setWarnSubmitting(false);
    }
  };

  const handleRemoveWarning = async (targetUser: any, clearAll = false) => {
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: targetUser.id,
          action: clearAll ? "clear_warnings" : "remove_warning",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedbackMessage(data.message);
        await refreshAllUserData();
        setTimeout(() => setFeedbackMessage(null), 4000);
      } else {
        alert(data.error || "Failed to remove warning strike.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error removing warning strike.");
    }
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banModalUser) return;
    const cleanReason = banReasonInput.trim();
    if (!cleanReason) {
      alert("Please provide a reason for the ban.");
      return;
    }

    setBanSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: banModalUser.id,
          action: "ban",
          reason: cleanReason,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedbackMessage(data.message);
        setBanModalUser(null);
        setBanReasonInput("");
        await refreshAllUserData();
        setTimeout(() => setFeedbackMessage(null), 4000);
      } else {
        alert(data.error || "Failed to ban user.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error executing ban.");
    } finally {
      setBanSubmitting(false);
    }
  };

  const handleUnbanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unbanModalUser) return;

    setUnbanSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: unbanModalUser.id,
          action: "unban",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedbackMessage(data.message);
        setUnbanModalUser(null);
        await refreshAllUserData();
        setTimeout(() => setFeedbackMessage(null), 4000);
      } else {
        alert(data.error || "Failed to unban user.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error unbanning user.");
    } finally {
      setUnbanSubmitting(false);
    }
  };

  const handleImpersonate = async (targetUser: any) => {
    if (
      !confirm(
        `Start test session as "${targetUser.username}" (${targetUser.grade})?\n\nYou will be logged into their account to test actions, and can exit back to Admin at any time via the top banner.`
      )
    ) {
      return;
    }

    try {
      setFeedbackMessage(`Initiating testing session as ${targetUser.username}...`);
      const res = await fetch("/api/admin/impersonate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: targetUser.id }),
      });
      const data = await res.json();
      if (res.ok) {
        window.location.href = "/";
      } else {
        alert(data.error || "Failed to start test session.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error starting test session.");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser) return;
    if (newPasswordInput.length < 6) {
      alert("Password must be at least 6 characters.");
      return;
    }
    setResetLoading(true);
    setResetSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/users/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: resetModalUser.id,
          newPassword: newPasswordInput,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setResetSuccessMsg(
          `Password for ${resetModalUser.username} set to "${newPasswordInput}". You can copy this test password to log in directly.`
        );
        await refreshAllUserData();
      } else {
        alert(data.error || "Failed to update password.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error updating password.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleResolveReport = async (reportId: string, status: "RESOLVED" | "DISMISSED") => {
    try {
      const res = await fetch("/api/admin/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId, status }),
      });
      if (res.ok) {
        await fetchReports();
        await fetchStats();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteResource = async (resourceId: string) => {
    if (!confirm("Are you sure you want to delete this resource?")) return;
    try {
      const res = await fetch(`/api/resources/${resourceId}`, { method: "DELETE" });
      if (res.ok) {
        await fetchReports();
        await fetchStats();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm("Are you sure you want to delete this comment?")) return;
    try {
      const res = await fetch(`/api/comments?id=${commentId}`, { method: "DELETE" });
      if (res.ok) {
        await fetchReports();
        await fetchStats();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnouncementSubmitting(true);
    setAnnouncementNotice(null);

    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: announcementTitle,
          content: announcementContent,
          priority: announcementPriority,
          durationOption: announcementDuration,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setAnnouncementNotice("Announcement published successfully and notified to all students!");
        setAnnouncementTitle("");
        setAnnouncementContent("");
        await fetchAnnouncements();
        await fetchStats();
      } else {
        alert(data.error);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAnnouncementSubmitting(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!confirm("Delete this announcement?")) return;
    try {
      const res = await fetch(`/api/admin/announcements?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        await fetchAnnouncements();
        await fetchStats();
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (authLoading) {
    return (
      <div className="p-12 text-center text-sm text-slate-500 font-medium">
        Loading Administrator Console...
      </div>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="p-12 text-center bg-white border border-slate-200 rounded-2xl max-w-md mx-auto my-12">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="font-extrabold text-lg text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500 mt-1">
          Only authorized PadhoOrion school administrators can access this moderation interface.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto my-6 space-y-6 animate-fade-in">
      {/* Admin Header */}
      <div className="p-6 sm:p-8 bg-white border-2 border-slate-200 rounded-2xl shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-gradient-to-tr from-rose-600 to-rose-500 text-white rounded-xl shadow-md shadow-rose-500/20">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                School Administrative Console
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Logged in as School Administrator: <strong className="text-slate-800">{user.username}</strong>
              </p>
            </div>
          </div>
        </div>

        {stats?.isEphemeralSqlite && (
          <div className="mt-4 p-4 bg-amber-50 border-2 border-amber-300 text-amber-950 text-xs rounded-xl space-y-1">
            <div className="font-extrabold flex items-center gap-1.5 text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Temporary Storage Detected on Vercel (Connect PostgreSQL for Permanent Accounts &amp; Files)</span>
            </div>
            <p className="leading-relaxed">
              This deployment is currently running SQLite inside Vercel&apos;s temporary container storage, so new student accounts and uploaded files reset whenever Vercel restarts. Connect a free <strong>Neon / PostgreSQL</strong> database in your Vercel project&apos;s <strong>Storage</strong> tab (sets <code className="px-1 py-0.5 bg-amber-100 rounded">DATABASE_URL</code>) and redeploy — PadhoOrion will automatically configure tables and persist everything permanently.
            </p>
          </div>
        )}

        {feedbackMessage && (
          <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-xl">
            {feedbackMessage}
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "overview"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            System Overview
          </button>

          <button
            onClick={() => {
              setActiveTab("ai-reviews");
              fetchPendingReviews();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "ai-reviews"
                ? "bg-amber-600 text-white shadow-xs"
                : stats?.pendingAiReviewsCount > 0
                ? "bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>AI Study Review ({stats?.pendingAiReviewsCount || 0})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab("active-users");
              fetchActiveUsers();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "active-users"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            <span>Active Users Now ({stats?.activeUsersCount ?? 0})</span>
          </button>

          {/* Admin Exclusive All Registered Users Tab */}
          {user?.role === "ADMIN" && (
            <button
              onClick={() => {
                setActiveTab("all-users");
                fetchAllUsers(allUserFilter, allUserSearch);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === "all-users"
                  ? "bg-[#c96442] text-white shadow-xs"
                  : "bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
              }`}
            >
              <Lock className="w-3 h-3 text-amber-600" />
              <span>All Registered Users ({stats?.totalUsers || 0})</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-200 text-amber-950 font-black">Admin Only</span>
            </button>
          )}

          <button
            onClick={() => {
              setActiveTab("posts");
              fetchAllPosts(postsSearch);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "posts"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>All Posts ({stats?.totalResources || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab("reports")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "reports"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Report Queue ({stats?.pendingReportsCount || 0} Pending)
          </button>

          <button
            onClick={() => setActiveTab("announcements")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "announcements"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            School Announcements ({stats?.activeAnnouncementsCount || 0})
          </button>

          <button
            onClick={() => setActiveTab("email")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === "email"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Gmail Inbox Setup {gmailConfigured ? "✓" : "⚙️"}
          </button>

          <button
            onClick={() => {
              setActiveTab("notes");
              fetchAdminNotes();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "notes"
                ? "bg-[#c96442] text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Private Notes</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-black">
              Only You
            </span>
          </button>
        </div>
      </div>

      {/* TAB: AI STUDY REVIEW QUEUE */}
      {activeTab === "ai-reviews" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-lg text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>AI Flagged Uploads — Admin Study Check ({pendingReviews.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                AI detected these submissions as potentially unrelated to school or studies. Approve if genuine, or mark as <strong>Not Study Related</strong> to reject and warn the uploader.
              </p>
            </div>
            <button
              onClick={fetchPendingReviews}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
            >
              Refresh Queue
            </button>
          </div>

          {pendingReviewsLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Checking AI review queue...</div>
          ) : pendingReviews.length === 0 ? (
            <div className="p-10 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-2">
              <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto" />
              <div className="font-bold text-sm text-slate-900">All clear!</div>
              <p className="text-xs text-slate-500">
                No AI-flagged uploads are waiting for admin verification right now.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingReviews.map((item) => (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 bg-slate-50 border border-amber-200 rounded-xl space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                          PENDING ADMIN CHECK
                        </span>
                        <GradeTag grade={item.grade} size="sm" />
                        <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                          {item.subject} • {item.category}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-base text-slate-900">{item.title}</h3>
                      <div className="text-xs text-slate-600">
                        Chapter: <strong>{item.chapter}</strong> • Topic: <strong>{item.topic}</strong> • File: <code>{item.fileName}</code>
                      </div>
                      <p className="text-xs text-slate-600">{item.description}</p>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div className="text-xs font-bold text-slate-900">
                        {item.author?.username} ({item.author?.grade})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Current Warnings: <strong className={item.author?.warningCount > 0 ? "text-rose-600" : ""}>{item.author?.warningCount || 0}/3</strong>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatTimeAgo(item.createdAt)}
                      </div>
                    </div>
                  </div>

                  {item.aiFlagReason && (
                    <div className="p-3 bg-amber-100/70 border border-amber-300 rounded-lg text-xs text-amber-950">
                      <strong>AI Scanner Note:</strong> {item.aiFlagReason}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/resource/${item.id}`}
                        target="_blank"
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700"
                      >
                        Inspect Upload Details
                      </Link>
                      <a
                        href={`/api/resources/${item.id}/file`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-indigo-700"
                      >
                        Open Raw File
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={reviewSubmitting}
                        onClick={() => handleApprovePendingReview(item.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Approve as Study Related</span>
                      </button>

                      <button
                        type="button"
                        disabled={reviewSubmitting}
                        onClick={() => {
                          setRejectReviewItem(item);
                          setRejectReviewReason(
                            `Uploaded content not related to school or studies ("${item.title}"). ${item.aiFlagReason || ""}`
                          );
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Not Study Related (Reject &amp; Warn User)</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <button
              onClick={() => {
                setActiveTab("all-users");
                fetchAllUsers("all");
              }}
              className="p-4 bg-white hover:bg-amber-50/40 border border-slate-200 hover:border-[#c96442] rounded-xl shadow-xs text-left transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 uppercase font-bold">Total Users</span>
                <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-200">Admin</span>
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalUsers}</div>
              <div className="text-[11px] text-[#c96442] font-semibold mt-1 flex items-center gap-1 group-hover:underline">
                <span>View All Directory</span>
                <span>&rarr;</span>
              </div>
            </button>

            <button
              onClick={() => {
                setActiveTab("active-users");
                fetchActiveUsers();
              }}
              className="p-4 bg-white hover:bg-emerald-50/40 border border-slate-200 hover:border-emerald-400 rounded-xl shadow-xs text-left transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 uppercase font-bold">Active Users Now</span>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">{stats.activeUsersCount ?? 0}</div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-1 flex items-center gap-1 group-hover:underline">
                <span>Currently Online</span>
                <span>&rarr;</span>
              </div>
            </button>

            <button
              onClick={() => {
                setActiveTab("all-users");
                setAllUserFilter("warned");
                fetchAllUsers("warned");
              }}
              className="p-4 bg-white hover:bg-amber-50/40 border border-slate-200 hover:border-amber-400 rounded-xl shadow-xs text-left transition-all group"
            >
              <span className="text-xs text-slate-400 uppercase font-bold">Warned Accounts</span>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">{stats.warnedUsersCount || 0}</div>
              <div className="text-[11px] text-amber-700 font-semibold mt-1 flex items-center gap-1 group-hover:underline">
                <span>Review Strikes</span>
                <span>&rarr;</span>
              </div>
            </button>

            <button
              onClick={() => {
                setActiveTab("all-users");
                setAllUserFilter("banned");
                fetchAllUsers("banned");
              }}
              className="p-4 bg-white hover:bg-rose-50/40 border border-slate-200 hover:border-rose-400 rounded-xl shadow-xs text-left transition-all group"
            >
              <span className="text-xs text-slate-400 uppercase font-bold">Banned Accounts</span>
              <div className="text-2xl font-extrabold text-rose-600 mt-1">{stats.bannedUsersCount || 0}</div>
              <div className="text-[11px] text-rose-700 font-semibold mt-1 flex items-center gap-1 group-hover:underline">
                <span>Review Blacklist</span>
                <span>&rarr;</span>
              </div>
            </button>

            <button
              onClick={() => {
                setActiveTab("posts");
                fetchAllPosts(postsSearch);
              }}
              className="p-4 bg-white hover:bg-indigo-50/40 border border-slate-200 hover:border-indigo-400 rounded-xl shadow-xs text-left transition-all group"
            >
              <span className="text-xs text-slate-400 uppercase font-bold">Total Resources</span>
              <div className="text-2xl font-extrabold text-indigo-600 mt-1">{stats.totalResources}</div>
              <div className="text-[11px] text-indigo-700 font-semibold mt-1 flex items-center gap-1 group-hover:underline">
                <span>Manage All Posts ({stats.totalComments} comments)</span>
                <span>&rarr;</span>
              </div>
            </button>
          </div>

          <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-2">
            <h3 className="font-bold text-base text-slate-900">
              Administrative Policies & Controls
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              As a school administrator, you have permissions to moderate educational materials, suspend student accounts violating community standards, broadcast school announcements across grades, and review student complaints. All operations are strictly validated on the backend.
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVE USERS MANAGEMENT */}
      {activeTab === "active-users" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="font-extrabold text-lg text-slate-900">
                  Active Users Now ({activeUsersList.length})
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Users currently browsing or using PadhoOrion right now (active within the last 3 minutes). Updates automatically in real time.
              </p>
            </div>
            <div className="relative max-w-xs">
              <input
                type="text"
                value={activeUserSearch}
                onChange={(e) => setActiveUserSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchActiveUsers()}
                placeholder="Search active users..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-slate-700 font-bold">
                  <th className="p-3">User & Grade Tag</th>
                  <th className="p-3">Email Address</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Live Activity</th>
                  <th className="p-3">Uploads</th>
                  <th className="p-3">Standing Status</th>
                  <th className="p-3 text-right">Administrative Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeUsersList.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      {activeUserLoading
                        ? "Checking who is currently using PadhoOrion..."
                        : "No users are currently active on the website right now."}
                    </td>
                  </tr>
                )}
                {activeUsersList.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60">
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <UserAvatar name={u.username} avatarUrl={u.avatarUrl} size="xs" />
                        <span className="font-bold text-slate-900">{u.username}</span>
                        <GradeTag grade={u.grade} size="sm" />
                      </div>
                    </td>
                    <td className="p-3 text-slate-500">{u.email}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        u.role === "ADMIN" ? "bg-rose-500 text-white" : "bg-slate-100 text-slate-700"
                      }`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>
                          {u.lastActiveAt ? `Online • ${formatTimeAgo(u.lastActiveAt)}` : "Online now"}
                        </span>
                      </div>
                    </td>
                    <td className="p-3 text-slate-900 font-semibold">{u._count?.resources ?? 0}</td>
                    <td className="p-3">
                      {(u.warningCount || 0) > 0 ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                            <AlertTriangle className="w-3 h-3 text-amber-700" />
                            WARN {u.warningCount}/3
                          </span>
                          <p className="text-[10px] text-amber-800 font-medium truncate max-w-[160px]" title={u.lastWarningReason || "Warning issued"}>
                            {3 - u.warningCount} left: &ldquo;{u.lastWarningReason}&rdquo;
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle className="w-3 h-3 text-emerald-600" />
                          ACTIVE (0/3)
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {u.id !== user.id && (
                          <>
                            <button
                              onClick={() => handleImpersonate(u)}
                              disabled={u.isBanned}
                              title={`Log into ${u.username}'s session for testing`}
                              className="px-2 py-1 bg-[#faf9f5] hover:bg-stone-200 text-[#3d3929] border border-stone-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <LogIn className="w-3 h-3 text-[#c96442]" />
                              <span>Login As</span>
                            </button>

                            <button
                              onClick={() => {
                                setResetModalUser(u);
                                setNewPasswordInput("");
                                setResetSuccessMsg(null);
                              }}
                              title="Set or reset account password for testing"
                              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                            >
                              <Key className="w-3 h-3 text-amber-700" />
                              <span>Set Password</span>
                            </button>

                            <button
                              onClick={() => {
                                setWarnModalUser(u);
                                setWarnReasonInput("");
                              }}
                              title={`Issue warning to ${u.username} (${u.warningCount || 0}/3)`}
                              className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-700" />
                              <span>Warn</span>
                            </button>

                            {(u.warningCount || 0) > 0 && (
                              <button
                                onClick={() => handleRemoveWarning(u, false)}
                                title={`Remove 1 warning strike from ${u.username} (${u.warningCount}/3)`}
                                className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                              >
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                <span>-1 Strike</span>
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setBanModalUser(u);
                                setBanReasonInput("");
                              }}
                              title={`Permanently ban ${u.username}`}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                            >
                              <ShieldAlert className="w-3 h-3" />
                              <span>Ban</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ALL REGISTERED USERS (ADMIN ACCESS ONLY) */}
      {activeTab === "all-users" && user?.role === "ADMIN" && (
        <div className="space-y-6">
          {/* Admin Banner */}
          <div className="p-5 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100 border border-amber-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-3 rounded-xl bg-[#c96442] text-white shadow-md shadow-[#c96442]/20">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-black text-lg text-slate-900 tracking-tight">
                    All Registered Users Directory
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
                    🔒 Admin Only
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Complete master directory of every account registered in PadhoOrion (Active, Warned, Banned, Admins, Students).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => fetchAllUsers(allUserFilter, allUserSearch)}
                disabled={allUserLoading}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-amber-300 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-amber-700" />
                <span>{allUserLoading ? "Refreshing..." : "Refresh Directory"}</span>
              </button>
            </div>
          </div>

          {/* Directory Stats Counter Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <button
              onClick={() => {
                setAllUserFilter("all");
                fetchAllUsers("all", allUserSearch);
              }}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                allUserFilter === "all"
                  ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                  : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider opacity-70">All Accounts</div>
              <div className="text-xl font-black mt-0.5">{stats?.totalUsers || 0}</div>
            </button>

            <button
              onClick={() => {
                setAllUserFilter("active");
                fetchAllUsers("active", allUserSearch);
              }}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                allUserFilter === "active"
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                  : "bg-white hover:bg-emerald-50/50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider opacity-70">Not Banned</div>
              <div className="text-xl font-black mt-0.5 text-emerald-600 group-hover:text-emerald-700">{stats?.nonBannedUsersCount ?? stats?.totalUsers ?? 0}</div>
            </button>

            <button
              onClick={() => {
                setAllUserFilter("warned");
                fetchAllUsers("warned", allUserSearch);
              }}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                allUserFilter === "warned"
                  ? "bg-amber-500 text-amber-950 border-amber-500 shadow-sm"
                  : "bg-white hover:bg-amber-50/50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider opacity-70">Warned (1-2 Strikes)</div>
              <div className="text-xl font-black mt-0.5 text-amber-600">{stats?.warnedUsersCount || 0}</div>
            </button>

            <button
              onClick={() => {
                setAllUserFilter("banned");
                fetchAllUsers("banned", allUserSearch);
              }}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                allUserFilter === "banned"
                  ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                  : "bg-white hover:bg-rose-50/50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider opacity-70">Banned Accounts</div>
              <div className="text-xl font-black mt-0.5 text-rose-600">{stats?.bannedUsersCount || 0}</div>
            </button>

            <button
              onClick={() => {
                setAllUserFilter("admin");
                fetchAllUsers("admin", allUserSearch);
              }}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                allUserFilter === "admin"
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-white hover:bg-indigo-50/50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="text-[10px] uppercase font-bold tracking-wider opacity-70">Administrators</div>
              <div className="text-xl font-black mt-0.5 text-indigo-600">{stats?.adminUsersCount || 0}</div>
            </button>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: "all" as const, label: "All Users" },
                  { key: "active" as const, label: "Not Banned" },
                  { key: "warned" as const, label: "Warned" },
                  { key: "banned" as const, label: "Banned" },
                  { key: "student" as const, label: "Students" },
                  { key: "admin" as const, label: "Admins" },
                ].map((f) => (
                  <button
                    key={f.key}
                    onClick={() => {
                      setAllUserFilter(f.key);
                      fetchAllUsers(f.key, allUserSearch);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      allUserFilter === f.key
                        ? "bg-[#c96442] text-white shadow-xs"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative max-w-xs">
                <input
                  type="text"
                  value={allUserSearch}
                  onChange={(e) => setAllUserSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchAllUsers(allUserFilter, allUserSearch)}
                  placeholder="Search user, email, UUID..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c96442]/30 focus:border-[#c96442]"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-slate-700 font-bold">
                    <th className="p-3">User & UUID</th>
                    <th className="p-3">Email Address</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Standing Status</th>
                    <th className="p-3">Content</th>
                    <th className="p-3">Registered At</th>
                    <th className="p-3 text-right">Admin Suite</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allUsersList.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <UserAvatar name={u.username} avatarUrl={u.avatarUrl} size="xs" />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">{u.username}</span>
                              <GradeTag grade={u.grade} size="sm" />
                            </div>
                            <div className="flex items-center gap-1 mt-0.5 text-[10px] text-slate-400 font-mono">
                              <span>ID: {u.id.slice(0, 8)}...</span>
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(u.id);
                                  setCopiedUserId(u.id);
                                  setTimeout(() => setCopiedUserId(null), 2000);
                                }}
                                className="hover:text-slate-700 p-0.5 rounded"
                                title="Copy full User UUID"
                              >
                                {copiedUserId === u.id ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-slate-600 font-mono text-[11px]">{u.email}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.role === "ADMIN" ? "bg-rose-500 text-white" : "bg-slate-100 text-slate-700"
                        }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="p-3">
                        {u.isBanned ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                              <XCircle className="w-3 h-3 text-rose-600" />
                              BANNED
                            </span>
                            <p className="text-[10px] text-rose-600 font-medium truncate max-w-[160px]" title={u.banReason || "Policy violation"}>
                              Reason: {u.banReason || "Policy violation"}
                            </p>
                          </div>
                        ) : (u.warningCount || 0) > 0 ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-700" />
                              WARN {u.warningCount}/3
                            </span>
                            <p className="text-[10px] text-amber-800 font-medium truncate max-w-[160px]" title={u.lastWarningReason || "Warning issued"}>
                              {3 - u.warningCount} left: &ldquo;{u.lastWarningReason}&rdquo;
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            ACTIVE (0/3)
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-slate-700">
                        <span className="font-bold text-slate-900">{u._count?.resources ?? 0}</span> notes
                        <span className="text-slate-400 block text-[10px]">{u._count?.comments ?? 0} comments</span>
                      </td>
                      <td className="p-3 text-slate-500 text-[11px]">
                        <div>{new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</div>
                        <span className="text-[10px] text-slate-400">{formatTimeAgo(u.createdAt)}</span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {u.id !== user.id && (
                            <>
                              <button
                                onClick={() => handleImpersonate(u)}
                                disabled={u.isBanned}
                                title={`Log into ${u.username}'s session for testing`}
                                className="px-2 py-1 bg-[#faf9f5] hover:bg-stone-200 text-[#3d3929] border border-stone-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <LogIn className="w-3 h-3 text-[#c96442]" />
                                <span>Login As</span>
                              </button>

                              <button
                                onClick={() => {
                                  setResetModalUser(u);
                                  setNewPasswordInput("");
                                  setResetSuccessMsg(null);
                                }}
                                title="Set or reset account password for testing"
                                className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                              >
                                <Key className="w-3 h-3 text-amber-700" />
                                <span>Password</span>
                              </button>

                              {!u.isBanned ? (
                                <>
                                  <button
                                    onClick={() => {
                                      setWarnModalUser(u);
                                      setWarnReasonInput("");
                                    }}
                                    title={`Issue warning to ${u.username} (${u.warningCount || 0}/3)`}
                                    className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                                  >
                                    <AlertTriangle className="w-3 h-3 text-amber-700" />
                                    <span>Warn</span>
                                  </button>

                                  {(u.warningCount || 0) > 0 && (
                                    <button
                                      onClick={() => handleRemoveWarning(u, false)}
                                      title={`Remove 1 warning strike from ${u.username} (${u.warningCount}/3)`}
                                      className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                                    >
                                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                                      <span>-1 Strike</span>
                                    </button>
                                  )}

                                  <button
                                    onClick={() => {
                                      setBanModalUser(u);
                                      setBanReasonInput("");
                                    }}
                                    title={`Permanently ban ${u.username}`}
                                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                                  >
                                    <ShieldAlert className="w-3 h-3" />
                                    <span>Ban</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setUnbanModalUser(u)}
                                  title={`Restore access for ${u.username}`}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                                >
                                  <CheckCircle className="w-3 h-3" />
                                  <span>Unban</span>
                                </button>
                              )}

                              <button
                                onClick={() => setDeleteModalUser(u)}
                                title={`Permanently delete user ${u.username}`}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3 text-rose-600" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ALL POSTS & CONTENT MODERATION */}
      {activeTab === "posts" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-lg text-slate-900">
                All Community Posts & Doubt Requests
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                As Administrator, you can inspect and permanently delete any post or request from any user.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPostsSubTab("resources")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  postsSubTab === "resources"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Study Notes ({postsList.length})
              </button>
              <button
                onClick={() => setPostsSubTab("requests")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  postsSubTab === "requests"
                    ? "bg-[#c96442] text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Note Requests ({noteRequestsList.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={postsSearch}
                onChange={(e) => setPostsSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchAllPosts(postsSearch)}
                placeholder="Search posts by title, subject, chapter, or student username..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
            <button
              onClick={() => fetchAllPosts(postsSearch)}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition"
            >
              Search
            </button>
          </div>

          {postsLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading community posts...</div>
          ) : postsSubTab === "resources" ? (
            postsList.length > 0 ? (
              <div className="space-y-3">
                {postsList.map((post) => (
                  <div
                    key={post.id}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/resource/${post.id}`}
                          className="font-bold text-sm text-slate-900 hover:text-indigo-600 truncate"
                        >
                          {post.title}
                        </Link>
                        <GradeTag grade={post.grade} size="sm" />
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {post.subject}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-white text-slate-600 border border-slate-200">
                          {post.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-1 font-sans">
                        {post.description}
                      </p>
                      <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-3">
                        <span>
                          Author: <strong className="text-slate-700">{post.author?.username}</strong> [{post.author?.grade}]
                        </span>
                        <span>•</span>
                        <span>{post.downloadsCount ?? 0} downloads</span>
                        <span>•</span>
                        <span>{post._count?.comments ?? 0} comments</span>
                        <span>•</span>
                        <span suppressHydrationWarning>{formatTimeAgo(post.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/resource/${post.id}`}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition"
                      >
                        View Post
                      </Link>
                      <button
                        onClick={() =>
                          setDeleteModalPost({
                            type: "resource",
                            id: post.id,
                            title: post.title,
                            authorName: post.author?.username,
                          })
                        }
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Post</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                No study posts found.
              </div>
            )
          ) : noteRequestsList.length > 0 ? (
            <div className="space-y-3">
              {noteRequestsList.map((reqPost) => (
                <div
                  key={reqPost.id}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {reqPost.title}
                      </span>
                      <GradeTag grade={reqPost.grade} size="sm" />
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        {reqPost.status}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-white text-slate-600 border border-slate-200">
                        {reqPost.subject}
                      </span>
                    </div>
                    {reqPost.description && (
                      <p className="text-xs text-slate-600 line-clamp-1 font-sans">
                        {reqPost.description}
                      </p>
                    )}
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-3">
                      <span>
                        Requested by: <strong className="text-slate-700">{reqPost.author?.username}</strong> [{reqPost.author?.grade}]
                      </span>
                      <span>•</span>
                      <span>{reqPost.responses?.length ?? 0} replies</span>
                      <span>•</span>
                      <span suppressHydrationWarning>{formatTimeAgo(reqPost.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href="/requests"
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition"
                    >
                      Open Hub
                    </Link>
                    <button
                      onClick={() =>
                        setDeleteModalPost({
                          type: "request",
                          id: reqPost.id,
                          title: reqPost.title,
                          authorName: reqPost.author?.username,
                        })
                      }
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Request</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
              No note requests found.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REPORT QUEUE */}
      {activeTab === "reports" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
          <h2 className="font-bold text-lg text-slate-900">
            Content Reports & Moderation Queue
          </h2>

          {reportsLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading reports...</div>
          ) : reportsList.length > 0 ? (
            <div className="space-y-4">
              {reportsList.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white">
                        {rep.targetType} REPORT
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        Reason: {rep.reason}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        rep.status === "PENDING"
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {rep.status}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Reported by {rep.reporter?.username} [{rep.reporter?.grade}] • {formatTimeAgo(rep.createdAt)}
                    </span>
                  </div>

                  {rep.details && (
                    <p className="text-xs text-slate-700 italic bg-white p-3 rounded-lg border border-slate-200">
                      "{rep.details}"
                    </p>
                  )}

                  {/* Target Preview */}
                  {rep.resource && (
                    <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs space-y-1">
                      <span className="font-bold text-slate-400 uppercase text-[10px]">Resource Details:</span>
                      <p className="font-bold text-slate-900">{rep.resource.title} ({rep.resource.grade} • {rep.resource.subject})</p>
                      <p className="text-slate-500">Author: {rep.resource.author?.username} [{rep.resource.author?.grade}]</p>
                      <div className="pt-2 flex items-center gap-2">
                        <a
                          href={`/api/resources/${rep.resource.id}/file`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-[11px] font-semibold text-slate-700"
                        >
                          Inspect File
                        </a>
                        <button
                          onClick={() => handleDeleteResource(rep.resource.id)}
                          className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-[11px] font-bold hover:bg-rose-700 shadow-xs"
                        >
                          Delete Inappropriate Upload
                        </button>
                      </div>
                    </div>
                  )}

                  {rep.comment && (
                    <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs space-y-1">
                      <span className="font-bold text-slate-400 uppercase text-[10px]">Comment Details:</span>
                      <p className="text-slate-800 italic font-medium">"{rep.comment.content}"</p>
                      <p className="text-slate-500">Author: {rep.comment.author?.username} [{rep.comment.author?.grade}]</p>
                      <div className="pt-2">
                        <button
                          onClick={() => handleDeleteComment(rep.comment.id)}
                          className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-[11px] font-bold hover:bg-rose-700 shadow-xs"
                        >
                          Delete Inappropriate Comment
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                    {rep.status === "PENDING" && (
                      <>
                        <button
                          onClick={() => handleResolveReport(rep.id, "DISMISSED")}
                          className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Dismiss Report
                        </button>
                        <button
                          onClick={() => handleResolveReport(rep.id, "RESOLVED")}
                          className="px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 shadow-xs"
                        >
                          Mark Resolved
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic">No pending reports in moderation queue.</p>
          )}
        </div>
      )}

      {/* TAB 4: ANNOUNCEMENTS MANAGEMENT */}
      {activeTab === "announcements" && (
        <div className="space-y-6">
          {/* Create Announcement Form */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
            <h2 className="font-bold text-lg text-slate-900">
              Publish School-Wide Announcement
            </h2>
            <p className="text-xs text-slate-500">
              Announcements appear prominently at the top of every student's dashboard and trigger notifications.
            </p>

            {announcementNotice && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-medium">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{announcementNotice}</span>
              </div>
            )}

            <form onSubmit={handleCreateAnnouncement} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                  Announcement Title *
                </label>
                <input
                  type="text"
                  required
                  value={announcementTitle}
                  onChange={(e) => setAnnouncementTitle(e.target.value)}
                  placeholder="e.g. Science Olympiad Exam Sample Papers Now Available"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                  Announcement Details *
                </label>
                <textarea
                  required
                  rows={3}
                  value={announcementContent}
                  onChange={(e) => setAnnouncementContent(e.target.value)}
                  placeholder="Detail the exam schedule, revision targets, or school notice..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                    Priority Banner Level
                  </label>
                  <select
                    value={announcementPriority}
                    onChange={(e) => setAnnouncementPriority(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                  >
                    <option value="NORMAL">NORMAL (Indigo Notice)</option>
                    <option value="HIGH">HIGH (Amber Notice)</option>
                    <option value="URGENT">URGENT (Terracotta / Red Alert)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                    Active Duration *
                  </label>
                  <select
                    value={announcementDuration}
                    onChange={(e) => setAnnouncementDuration(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                  >
                    {ANNOUNCEMENT_DURATIONS.map((dur) => (
                      <option key={dur.value} value={dur.value}>
                        {dur.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={announcementSubmitting}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs shadow-indigo-500/20 transition-all hover:shadow-md"
                >
                  {announcementSubmitting ? "Broadcasting..." : "Publish Announcement"}
                </button>
              </div>
            </form>
          </div>

          {/* Existing Announcements List */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Active & Past School Announcements
            </h3>

            <div className="space-y-3">
              {announcementsList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                  No announcements have been published yet.
                </div>
              ) : announcementsList.map((ann) => (
                <div
                  key={ann.id}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {ann.title}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {ann.priority}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Duration: {ann.durationOption}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-sans">
                      {ann.content}
                    </p>
                    <div className="text-[11px] text-slate-400 font-medium">
                      Created {formatTimeAgo(ann.createdAt)}
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteAnnouncement(ann.id)}
                    className="p-1.5 text-rose-500 hover:bg-slate-200/60 rounded-lg"
                    title="Delete announcement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: GMAIL INBOX SETUP */}
      {activeTab === "email" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-xl text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                <span>Automated Email Verification Setup</span>
                {emailVerificationActive ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                    ACTIVE ✓ ({emailConfigSource === "database" ? "Saved in DB" : "Env Vars"})
                  </span>
                ) : gmailConfigured ? (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                    PAUSED (KEY SAVED ✓)
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
                    SETUP PENDING (INSTANT SIGNUP)
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Automatically sends a 6-digit verification code and 1-click verify link to every new student&apos;s inbox. Credentials saved here persist permanently in the database.
              </p>
            </div>
            {emailVerificationActive ? (
              <button
                type="button"
                disabled={emailTesting}
                onClick={handlePauseEmailVerification}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold shrink-0"
              >
                Pause Verification
              </button>
            ) : gmailConfigured ? (
              <button
                type="button"
                disabled={emailTesting}
                onClick={handleResumeEmailVerification}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs shrink-0 disabled:opacity-50"
              >
                {emailTesting ? "Resuming..." : "Resume Verification (Saved Key)"}
              </button>
            ) : null}
          </div>

          {emailSettingsNotice && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-medium">
              <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" />
              <span>{emailSettingsNotice}</span>
            </div>
          )}

          {emailSettingsError && (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2 font-medium">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
              <span>{emailSettingsError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Form */}
            <form onSubmit={handleSaveEmailSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                  Sender Gmail Address *
                </label>
                <input
                  type="email"
                  required
                  value={gmailInput}
                  onChange={(e) => setGmailInput(e.target.value)}
                  placeholder="chopdekaradhrit2013@gmail.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold uppercase text-slate-500">
                    Google 16-Character App Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("notes");
                      fetchAdminNotes();
                    }}
                    className="text-[11px] font-bold text-[#c96442] hover:underline flex items-center gap-1"
                  >
                    <StickyNote className="w-3 h-3" />
                    <span>Open Private Notes</span>
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={appPasswordInput}
                  onChange={(e) => setAppPasswordInput(e.target.value)}
                  placeholder={gmailConfigured ? "•••••••••••••••• (already saved permanently)" : "abcd efgh ijkl mnop"}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {gmailConfigured
                    ? `Gmail App Password is saved permanently for ${configuredGmailUser || gmailInput}. Only enter a new 16-character code here if rotating passwords.`
                    : "16-character password generated from Google Account (spaces are ignored)."}
                </p>
              </div>

              <button
                type="submit"
                disabled={emailTesting || !gmailInput.trim() || !appPasswordInput.trim()}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {emailTesting ? "Verifying & Sending Test Email..." : "Test Connection & Activate Live Delivery"}
              </button>
            </form>

            {/* Step-by-step instructions */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <span>How to Get Your Google App Password (30 Seconds)</span>
              </h3>
              <ol className="list-decimal pl-4 space-y-2 text-slate-600 leading-relaxed">
                <li>
                  Go to{" "}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-indigo-600 hover:underline"
                  >
                    https://myaccount.google.com/apppasswords &rarr;
                  </a>{" "}
                  while logged into your Google account (<code>{gmailInput}</code>).
                </li>
                <li>
                  Enter <strong>PadhoOrion</strong> in the App Name box and click <strong>Create</strong>.
                </li>
                <li>
                  Google will display a yellow 16-letter code (e.g. <code>abcd efgh ijkl mnop</code>).
                </li>
                <li>
                  Paste that 16-character code into the box on the left and click <strong>Test Connection & Activate Live Delivery</strong>.
                </li>
              </ol>
              <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-950 text-[11px] leading-relaxed">
                💡 <strong>Zero-Lockout Guarantee:</strong> While Gmail/SMTP is not configured (or paused), accounts activate immediately. Once activated here (or via <code>GMAIL_USER</code> &amp; <code>GMAIL_APP_PASSWORD</code> env vars), every new signup sends a live verification email with both a 6-digit code and a 1-click verify button.
              </div>
            </div>

            {/* Live Verification Test Tool */}
            <div className="md:col-span-2 pt-4 border-t border-slate-200">
              <div className="p-5 bg-amber-50/60 border border-amber-200/80 rounded-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <span>⚡ Instant 6-Digit Code Sender (Live Inbox Test)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Send a real 6-digit verification code email to any Gmail address right now to verify inbox delivery in less than 2 seconds.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2.5">
                  <input
                    type="email"
                    value={testCodeEmail}
                    onChange={(e) => setTestCodeEmail(e.target.value)}
                    placeholder="Enter your Gmail address"
                    className="w-full sm:flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleSendTestVerificationCode}
                    disabled={sendingTestCode || !testCodeEmail.trim()}
                    className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition disabled:opacity-50 flex items-center justify-center gap-2 shrink-0"
                  >
                    {sendingTestCode ? "Dispatching Code to Inbox..." : "🚀 Send 6-Digit Code Now"}
                  </button>
                </div>

                {testCodeResult && (
                  <div className="mt-3 p-3 bg-white border border-emerald-300 rounded-xl flex items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-800 font-semibold">
                      Dispatched to <strong>{testCodeResult.email}</strong>! 6-Digit Code:
                    </span>
                    <span className="font-mono text-base font-extrabold text-indigo-700 tracking-widest bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-200">
                      {testCodeResult.code}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PRIVATE ADMIN NOTES (ONLY VISIBLE TO HIMSELF) */}
      {activeTab === "notes" && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-xl text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                <Lock className="w-5 h-5 text-[#c96442]" />
                <span>Private Admin Notes ({adminNotes.length})</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                  Visible Only To {user.username}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Store your backup Google App Password, recovery reminders, or private admin notes here. Only your own logged-in admin account can view, copy, edit, or delete these notes.
              </p>
            </div>
          </div>

          {noteStatusMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-medium">
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{noteStatusMsg}</span>
            </div>
          )}

          {noteErrorMsg && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{noteErrorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Create Note Form */}
            <form onSubmit={handleCreateAdminNote} className="lg:col-span-2 p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4 h-fit">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#c96442]" />
                <span>New Private Note</span>
              </h3>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Note Title *
                </label>
                <input
                  type="text"
                  required
                  value={noteTitleInput}
                  onChange={(e) => setNoteTitleInput(e.target.value)}
                  placeholder="e.g., Gmail App Password Backup"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c96442]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Secret / Note Content *
                </label>
                <textarea
                  rows={5}
                  required
                  value={noteContentInput}
                  onChange={(e) => setNoteContentInput(e.target.value)}
                  placeholder="Paste your 16-character Gmail App Password or write private admin notes..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#c96442]/30 resize-y"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={noteSensitiveInput}
                  onChange={(e) => setNoteSensitiveInput(e.target.checked)}
                  className="rounded border-slate-300 text-[#c96442] focus:ring-[#c96442]"
                />
                <span>Hide text with dots until I click Show (recommended for passwords)</span>
              </label>

              <button
                type="submit"
                disabled={noteSaving || !noteTitleInput.trim() || !noteContentInput.trim()}
                className="w-full py-2.5 px-4 bg-[#c96442] hover:bg-[#b05536] text-white font-bold text-xs rounded-xl shadow-xs transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{noteSaving ? "Saving..." : "Save Private Note"}</span>
              </button>
            </form>

            {/* Saved Private Notes List */}
            <div className="lg:col-span-3 space-y-3">
              {notesLoading && adminNotes.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                  Loading your private notes...
                </div>
              ) : adminNotes.length === 0 ? (
                <div className="p-10 text-center border-2 border-dashed border-slate-200 rounded-2xl space-y-2">
                  <StickyNote className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="font-bold text-sm text-slate-900">No private notes saved yet</div>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Add your Gmail App Password or recovery notes on the left so you can copy-paste them anytime if email verification is ever paused.
                  </p>
                </div>
              ) : (
                adminNotes.map((note) => {
                  const isRevealed = !note.isSensitive || Boolean(revealedNoteIds[note.id]);
                  const isEditing = editingNoteId === note.id;

                  return (
                    <div
                      key={note.id}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3"
                    >
                      {isEditing ? (
                        <form onSubmit={handleUpdateAdminNote} className="space-y-3">
                          <input
                            type="text"
                            required
                            value={editNoteTitle}
                            onChange={(e) => setEditNoteTitle(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                          />
                          <textarea
                            rows={4}
                            required
                            value={editNoteContent}
                            onChange={(e) => setEditNoteContent(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900"
                          />
                          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editNoteSensitive}
                              onChange={(e) => setEditNoteSensitive(e.target.checked)}
                            />
                            <span>Hide text until I click Show</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={noteSaving}
                              className="px-3.5 py-1.5 bg-[#c96442] hover:bg-[#b05536] text-white text-xs font-bold rounded-lg"
                            >
                              {noteSaving ? "Saving..." : "Save Changes"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-extrabold text-sm text-slate-900">{note.title}</h4>
                                {note.isSensitive && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                                    Masked Secret
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                Updated {formatTimeAgo(note.updatedAt)}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              {note.isSensitive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedNoteIds((prev) => ({
                                      ...prev,
                                      [note.id]: !prev[note.id],
                                    }))
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1"
                                >
                                  {isRevealed ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>Hide</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Show</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleCopyAdminNote(note)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1"
                              >
                                {copiedNoteId === note.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditNoteTitle(note.title);
                                  setEditNoteContent(note.content);
                                  setEditNoteSensitive(Boolean(note.isSensitive));
                                }}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600"
                                title="Edit note"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteAdminNote(note.id)}
                                className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600"
                                title="Delete note"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="p-3 bg-white border border-slate-200 rounded-xl font-mono text-xs text-slate-800 whitespace-pre-wrap break-all">
                            {isRevealed ? note.content : "••••••••••••••••••••••••••••••••"}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Password Reset Modal for Admin Test Access */}
      {resetModalUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#faf9f5] border border-[#e9e6dc] rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                  <Key className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#3d3929]">
                    Set Test Password
                  </h3>
                  <p className="text-xs text-[#706d63]">
                    Assign credentials for {resetModalUser.username} [{resetModalUser.grade}]
                  </p>
                </div>
              </div>
              <button
                onClick={() => setResetModalUser(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {resetSuccessMsg ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl space-y-2 text-xs">
                <p className="font-bold">{resetSuccessMsg}</p>
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => setResetModalUser(null)}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-[11px] text-amber-900 leading-relaxed">
                  Enter a new password for this user. You can use this exact password to log into their account at <strong>/login</strong> for testing.
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#3d3929] mb-1">
                    New Password
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={6}
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Enter new password (min 6 chars)"
                      className="flex-1 px-3 py-2 bg-white border border-[#dad9d4] rounded-xl text-xs font-mono text-[#3d3929] focus:outline-none focus:ring-2 focus:ring-[#c96442]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setNewPasswordInput(`Padho@${Math.floor(1000 + Math.random() * 9000)}`)
                      }
                      className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold"
                    >
                      Generate
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => setResetModalUser(null)}
                    className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="px-4 py-2 bg-[#c96442] hover:bg-[#b05435] text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
                  >
                    {resetLoading ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Short Form Modal: Issue Official Warning */}
      {warnModalUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#faf9f5] border border-[#e9e6dc] rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                  <AlertTriangle className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#3d3929]">
                    Issue Official Warning
                  </h3>
                  <p className="text-xs text-[#706d63]">
                    Target: {warnModalUser.username} [{warnModalUser.grade}] &bull; {warnModalUser.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setWarnModalUser(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Strike status indicator */}
            <div className={`p-3 rounded-xl border text-xs leading-relaxed ${
              (warnModalUser.warningCount || 0) >= 2
                ? "bg-rose-50 border-rose-200 text-rose-900 font-bold"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}>
              {(warnModalUser.warningCount || 0) === 0 ? (
                <span>
                  <strong>Strike 1 of 3:</strong> The student will have 2 chances remaining before being banned.
                </span>
              ) : (warnModalUser.warningCount || 0) === 1 ? (
                <span>
                  <strong>Strike 2 of 3:</strong> The student will have only 1 chance remaining before an automatic permanent ban.
                </span>
              ) : (
                <span>
                  ⚠️ <strong>STRIKE 3 of 3 (FINAL STRIKE):</strong> Submitting this warning will <strong>AUTOMATICALLY PERMANENTLY BAN</strong> this student and blacklist their email address from ever registering again!
                </span>
              )}
            </div>

            <form onSubmit={handleWarnSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#3d3929] mb-1">
                  Reason for Warning * (Displayed to Student)
                </label>
                <textarea
                  required
                  rows={3}
                  value={warnReasonInput}
                  onChange={(e) => setWarnReasonInput(e.target.value)}
                  placeholder="e.g. Inappropriate language in comment section, spamming invalid notes..."
                  className="w-full px-3 py-2 bg-white border border-[#dad9d4] rounded-xl text-xs text-[#3d3929] focus:outline-none focus:ring-2 focus:ring-[#c96442]"
                />
              </div>

              {/* Quick Presets */}
              <div>
                <span className="text-[10px] uppercase font-bold text-stone-500 block mb-1">
                  Quick Reason Presets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Inappropriate language in comments",
                    "Spamming duplicate or low quality files",
                    "Disrespectful behavior towards classmates",
                    "Academic dishonesty / plagiarism",
                  ].map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => setWarnReasonInput(preset)}
                      className="px-2 py-0.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] rounded-md font-medium transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setWarnModalUser(null)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={warnSubmitting || !warnReasonInput.trim()}
                  className={`px-4 py-2 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50 ${
                    (warnModalUser.warningCount || 0) >= 2
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {warnSubmitting
                    ? "Submitting..."
                    : (warnModalUser.warningCount || 0) >= 2
                    ? "Confirm Strike 3 & Auto-Ban"
                    : "Issue Official Warning"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Short Form Modal: Permanent Ban */}
      {banModalUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#faf9f5] border border-[#e9e6dc] rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-100 text-rose-800 rounded-xl">
                  <ShieldAlert className="w-5 h-5 text-rose-700" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#3d3929]">
                    Permanently Ban Student
                  </h3>
                  <p className="text-xs text-[#706d63]">
                    Target: {banModalUser.username} [{banModalUser.grade}] &bull; {banModalUser.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBanModalUser(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 leading-relaxed font-semibold">
              ⚠️ Permanent Action: Banning will immediately revoke all active sessions and permanently block <span className="underline decoration-rose-400 font-mono">{banModalUser.email}</span> so this email address can NEVER be used to register an account on PadhoOrion again.
            </div>

            <form onSubmit={handleBanSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#3d3929] mb-1">
                  Reason for Permanent Ban * (Displayed to User on Login)
                </label>
                <textarea
                  required
                  rows={3}
                  value={banReasonInput}
                  onChange={(e) => setBanReasonInput(e.target.value)}
                  placeholder="e.g. Severe violation of school community safety guidelines, harassment..."
                  className="w-full px-3 py-2 bg-white border border-[#dad9d4] rounded-xl text-xs text-[#3d3929] focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {/* Quick Presets */}
              <div>
                <span className="text-[10px] uppercase font-bold text-stone-500 block mb-1">
                  Quick Reason Presets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Severe violation of community guidelines",
                    "Classmate harassment / abusive behavior",
                    "Malicious spam or harmful content upload",
                    "Fake student account / identity fraud",
                  ].map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => setBanReasonInput(preset)}
                      className="px-2 py-0.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] rounded-md font-medium transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setBanModalUser(null)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={banSubmitting || !banReasonInput.trim()}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
                >
                  {banSubmitting ? "Executing Ban..." : "Confirm Permanent Ban & Block Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Unban Confirmation */}
      {unbanModalUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#faf9f5] border border-[#e9e6dc] rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl">
                  <CheckCircle className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#3d3929]">
                    Unban Student Account
                  </h3>
                  <p className="text-xs text-[#706d63]">
                    Target: {unbanModalUser.username} [{unbanModalUser.grade}] &bull; {unbanModalUser.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUnbanModalUser(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 leading-relaxed">
              Unbanning will restore full login access for <strong>{unbanModalUser.username}</strong>, reset their warning count back to <strong>0 of 3</strong>, and remove <strong>{unbanModalUser.email}</strong> from the banned email registry.
            </div>

            <form onSubmit={handleUnbanSubmit} className="space-y-4">
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setUnbanModalUser(null)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={unbanSubmitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
                >
                  {unbanSubmitting ? "Restoring Account..." : "Confirm Unban & Reset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Permanent Delete Post Confirmation */}
      {deleteModalPost && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-2 border-rose-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl shadow-xs">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    Delete Community Post
                  </h3>
                  <p className="text-xs text-rose-600 font-bold">
                    Administrator Moderation Action
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDeleteModalPost(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-2 leading-relaxed">
              <p>
                Are you sure you want to permanently delete{" "}
                <strong>{deleteModalPost.title}</strong>
                {deleteModalPost.authorName ? ` (posted by ${deleteModalPost.authorName})` : ""}?
              </p>
              <p className="font-medium text-[11px] text-rose-700">
                This removes the post, attached file, comments/replies, and likes permanently.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteModalPost(null)}
                disabled={deletePostSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAnyPost}
                disabled={deletePostSubmitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/20 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletePostSubmitting ? "Deleting..." : "Delete Permanently"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Review Reject & Warn Confirmation Modal */}
      {rejectReviewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectWarnPendingReview}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-fade-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    Not Study Related — Issue Warning
                  </h3>
                  <p className="text-xs text-slate-500">
                    Uploader: <strong>{rejectReviewItem.author?.username}</strong> ({rejectReviewItem.author?.warningCount || 0}/3 warnings)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectReviewItem(null)}
                className="text-slate-400 hover:text-slate-700 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-slate-600 bg-rose-50 border border-rose-200 rounded-xl p-3">
              Confirming will delete <strong>&ldquo;{rejectReviewItem.title}&rdquo;</strong> and issue an official strike warning to <strong>{rejectReviewItem.author?.username}</strong> (3 warnings triggers an automatic permanent ban).
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Warning Reason Sent to Student
              </label>
              <textarea
                rows={3}
                required
                value={rejectReviewReason}
                onChange={(e) => setRejectReviewReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectReviewItem(null)}
                disabled={reviewSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewSubmitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {reviewSubmitting ? "Applying Warning..." : "Reject & Warn Student"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Permanent Delete User Confirmation */}
      {deleteModalUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-2 border-rose-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl shadow-xs">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    Permanently Delete Account
                  </h3>
                  <p className="text-xs text-rose-600 font-bold">
                    Irreversible Database Purge
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDeleteModalUser(null)}
                className="text-stone-400 hover:text-stone-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-2 leading-relaxed">
              <p>
                Are you sure you want to permanently delete user <strong>{deleteModalUser.username}</strong> ({deleteModalUser.email})?
              </p>
              <p className="font-medium text-[11px] text-rose-700">
                ⚠️ All uploaded study notes, homework solutions, comments, bookmarks, and activities associated with this account will be completely wiped from the database.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteModalUser(null)}
                disabled={deleteSubmitting}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={deleteSubmitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-600/20 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleteSubmitting ? "Purging User..." : "Confirm Delete"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

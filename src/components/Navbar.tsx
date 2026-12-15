"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Search,
  BookOpen,
  Bell,
  Upload,
  User as UserIcon,
  LogOut,
  ShieldAlert,
  AlertTriangle,
  Menu,
  X,
  Compass,
  Layers,
  GraduationCap,
  Bookmark,
  Home,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { UserAvatar } from "./UserAvatar";
import { GradeTag } from "./GradeTag";
import { ThemeToggle } from "./ThemeToggle";
import { GRADES } from "@/lib/constants";

export function Navbar() {
  const { user, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [liveResults, setLiveResults] = useState<{ resources: any[]; users: any[] }>({
    resources: [],
    users: [],
  });
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  const isLandingPage = pathname === "/landing" || (!user && pathname === "/");

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (desktopSearchRef.current && !desktopSearchRef.current.contains(event.target as Node)) {
        setLiveOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!user || !trimmed) {
      setLiveResults({ resources: [], users: [] });
      setLiveLoading(false);
      return;
    }

    const controller = new AbortController();
    setLiveLoading(true);
    setLiveOpen(true);

    const timer = setTimeout(async () => {
      try {
        const [resResp, userResp] = await Promise.all([
          fetch(`/api/resources?search=${encodeURIComponent(trimmed)}&limit=5`, {
            signal: controller.signal,
          }),
          fetch(`/api/users/search?q=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          }),
        ]);
        const [resJson, userJson] = await Promise.all([
          resResp.ok ? resResp.json() : { resources: [] },
          userResp.ok ? userResp.json() : { users: [] },
        ]);
        setLiveResults({
          resources: (resJson.resources || []).slice(0, 5),
          users: (userJson.users || []).slice(0, 5),
        });
      } catch (err: any) {
        if (controller.signal.aborted || err?.name === "AbortError" || err?.message === "Load failed") {
          return;
        }
        console.error(err);
      } finally {
        setLiveLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, user]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setLiveOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setMobileMenuOpen(false);
    }
  };

  return (
    <>
      {user?.impersonatedBy && (
        <div className="bg-[#c96442] text-[#faf9f5] px-4 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 sticky top-0 z-50 shadow-md border-b border-[#b05435]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-orange-200 animate-pulse shrink-0" />
            <span>
              ADMIN TESTING SESSION: Currently viewing & testing as <span className="underline decoration-white underline-offset-2">{user.username}</span> [{user.grade}]
            </span>
          </div>
          <button
            onClick={async () => {
              try {
                const res = await fetch("/api/admin/impersonate/exit", { method: "POST" });
                if (res.ok) {
                  window.location.href = "/admin";
                }
              } catch (e) {
                console.error(e);
              }
            }}
            className="px-3 py-1 bg-[#faf9f5] text-[#3d3929] hover:bg-white text-xs font-black rounded-lg transition-all shadow-xs flex items-center gap-1.5"
          >
            <span>Exit to Admin Console</span>
            <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      )}

      {user && (user.warningCount || 0) > 0 && !user.isBanned && (
        <div className="bg-amber-500 text-amber-950 px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 sticky top-0 z-50 shadow-md border-b border-amber-600">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-950 shrink-0" />
            <span>
              ⚠️ OFFICIAL WARNING ({user.warningCount}/3): &ldquo;{user.lastWarningReason || "Violation of guidelines"}&rdquo; &mdash; You have{" "}
              <span className="underline decoration-amber-950 underline-offset-2">
                {3 - (user.warningCount || 0)} chance{3 - (user.warningCount || 0) === 1 ? "" : "s"}
              </span>{" "}
              remaining before an automatic permanent ban.
            </span>
          </div>
          <Link
            href="/notifications"
            className="px-2.5 py-1 bg-amber-950 hover:bg-black text-amber-100 text-[11px] font-bold rounded-lg transition-colors shrink-0"
          >
            View Warning & Notifications &rarr;
          </Link>
        </div>
      )}
      <header
        className={`sticky top-0 z-40 w-full backdrop-blur-xl transition-colors ${
          isLandingPage
            ? "bg-[#faf9f5]/95 dark:bg-[#090e1a]/90 border-b border-[#e8e4dc] dark:border-slate-800/80 text-[#1c1917] dark:text-slate-100 shadow-xs"
            : "bg-white/95 dark:bg-[#090e1a]/90 border-b border-slate-200/90 dark:border-slate-800/80 shadow-xs"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand & Mobile Hamburger */}
          <div className="flex items-center gap-3">
            {user && (
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`md:hidden p-2 rounded-lg transition-colors ${
                  isLandingPage
                    ? "text-[#1c1917] dark:text-slate-100 hover:bg-[#ebdccc]/50 dark:hover:bg-slate-800"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            <Link href="/" className="flex items-center gap-2.5 group">
              <img
                src="/logo.png"
                alt="PadhoOrion Logo"
                className="w-10 h-10 rounded-xl object-contain shadow-xs border border-[#ebdccc]"
              />
              <div>
                <span
                  className={`font-extrabold text-xl tracking-tight transition-colors ${
                    isLandingPage
                      ? "text-[#1c1917] group-hover:text-[#c96442]"
                      : "text-slate-900 group-hover:text-[#c96442]"
                  }`}
                >
                  PadhoOrion
                </span>
                <span
                  className="block text-[10px] uppercase font-bold tracking-widest -mt-1 font-sans text-[#c96442]"
                >
                  School Community
                </span>
              </div>
            </Link>
          </div>

          {/* Global Live Search Bar (Only shown for authenticated students) */}
          {user && (
            <div ref={desktopSearchRef} className="hidden sm:block flex-1 max-w-md relative">
              <form onSubmit={handleSearch} className="flex items-center relative">
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => searchQuery.trim() && setLiveOpen(true)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search notes, subjects, or peers..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all shadow-2xs"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setLiveOpen(false);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-700 absolute right-2"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {liveOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden max-h-96 overflow-y-auto">
                  {liveLoading ? (
                    <div className="p-3 text-xs text-slate-400 text-center">Searching...</div>
                  ) : liveResults.resources.length === 0 && liveResults.users.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      No notes or peers matched &ldquo;{searchQuery.trim()}&rdquo;.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {liveResults.resources.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Study Materials
                          </div>
                          {liveResults.resources.map((resItem) => (
                            <Link
                              key={resItem.id}
                              href={`/resource/${resItem.id}`}
                              onClick={() => setLiveOpen(false)}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 text-xs transition"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">{resItem.title}</div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {resItem.grade} • {resItem.subject} • by {resItem.author?.username}
                                </div>
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}

                      {liveResults.users.length > 0 && (
                        <div className="p-2">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Peers & Classmates
                          </div>
                          {liveResults.users.map((peer) => (
                            <Link
                              key={peer.id}
                              href={`/profile/${encodeURIComponent(peer.username)}`}
                              onClick={() => setLiveOpen(false)}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-xs transition"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <UserAvatar name={peer.username} avatarUrl={peer.avatarUrl} size="xs" />
                                <span className="font-bold text-slate-900 truncate">{peer.username}</span>
                              </div>
                              <GradeTag grade={peer.grade} size="sm" />
                            </Link>
                          ))}
                        </div>
                      )}

                      <Link
                        href={`/search?q=${encodeURIComponent(searchQuery.trim())}`}
                        onClick={() => setLiveOpen(false)}
                        className="block p-2.5 text-center text-xs font-bold text-[#c96442] hover:bg-slate-50"
                      >
                        See all results for &ldquo;{searchQuery.trim()}&rdquo; &rarr;
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Right Nav Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />

            {user ? (
              <>
                <Link
                  href="/upload"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/20 transition-all hover:shadow-md"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload</span>
                </Link>

                {/* Notifications */}
                <Link
                  href="/notifications"
                  className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  title="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {user.unreadNotificationsCount ? user.unreadNotificationsCount > 0 && (
                    <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                      {user.unreadNotificationsCount > 9 ? "9+" : user.unreadNotificationsCount}
                    </span>
                  ) : null}
                </Link>

                {/* User Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setDropdownOpen(!dropdownOpen)}
                    className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-100 transition-colors border border-transparent hover:border-slate-200"
                  >
                    <UserAvatar
                      name={user.username}
                      avatarUrl={user.avatarUrl}
                      size="sm"
                    />
                    <div className="hidden lg:flex flex-col text-left">
                      <span className="text-xs font-bold text-slate-900 leading-none">
                        {user.username}
                      </span>
                      <span className="text-[10px] text-indigo-600 font-semibold mt-0.5 leading-none">
                        {user.grade}
                      </span>
                    </div>
                  </button>

                  {dropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setDropdownOpen(false)}
                      />
                      <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50 text-sm">
                        <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/50">
                          <p className="font-bold text-slate-900">
                            {user.username}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <GradeTag grade={user.grade} size="sm" />
                            {user.role === "ADMIN" && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 bg-rose-500 text-white rounded">
                                ADMIN
                              </span>
                            )}
                          </div>
                        </div>

                        <Link
                          href={`/profile/${encodeURIComponent(user.username)}`}
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/50 transition-colors"
                        >
                          <UserIcon className="w-4 h-4 text-slate-400" />
                          <span>My Public Profile</span>
                        </Link>

                        <Link
                          href="/my-uploads"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/50 transition-colors"
                        >
                          <BookOpen className="w-4 h-4 text-slate-400" />
                          <span>My Uploads</span>
                        </Link>

                        <Link
                          href="/settings"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/50 transition-colors"
                        >
                          <Compass className="w-4 h-4 text-slate-400" />
                          <span>Grade Progression</span>
                        </Link>

                        {user.role === "ADMIN" && (
                          <Link
                            href="/admin"
                            onClick={() => setDropdownOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-rose-600 font-semibold hover:bg-rose-50 transition-colors border-t border-slate-100"
                          >
                            <ShieldAlert className="w-4 h-4" />
                            <span>Admin Console</span>
                          </Link>
                        )}

                        <Link
                          href="/landing"
                          onClick={() => setDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-slate-700 hover:text-[#c96442] hover:bg-[#c96442]/10 transition-colors"
                        >
                          <Sparkles className="w-4 h-4 text-[#c96442]" />
                          <span>View Landing Page</span>
                        </Link>

                        <div className="border-t border-slate-100 my-1" />

                        <button
                          onClick={() => {
                            setDropdownOpen(false);
                            logout();
                          }}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-left text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Log Out</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  href="/login"
                  className={`px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                    isLandingPage
                      ? "text-[#57534e] dark:text-slate-300 hover:text-[#c96442] dark:hover:text-[#e07a56]"
                      : "text-slate-700 dark:text-slate-300 hover:text-[#c96442] dark:hover:text-[#e07a56]"
                  }`}
                >
                  Log In
                </Link>
                <Link
                  href="/register"
                  className="px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-[#c96442] hover:bg-[#b05536] text-white shadow-sm shadow-[#c96442]/20 transition-all hover:shadow-md"
                >
                  Join Community
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[80vw] bg-white border-r border-slate-200 shadow-2xl p-5 flex flex-col justify-between overflow-y-auto z-10 animate-fade-in">
            <div className="space-y-5">
              {/* Drawer Brand */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo.png"
                    alt="PadhoOrion"
                    className="w-8 h-8 rounded-lg object-contain border border-slate-200"
                  />
                  <span className="font-extrabold text-lg text-slate-900">PadhoOrion</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mobile Search */}
              <form onSubmit={handleSearch} className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search resources & peers..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              </form>

              {/* User summary if logged in */}
              {user && (
                <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar name={user.username} avatarUrl={user.avatarUrl} size="sm" />
                    <div>
                      <div className="font-bold text-xs text-slate-900">{user.username}</div>
                      <GradeTag grade={user.grade} size="sm" />
                    </div>
                  </div>
                </div>
              )}

              {/* Nav Links */}
              <nav className="space-y-1 text-xs font-semibold">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <Home className="w-4 h-4 text-indigo-500" />
                  <span>Home Dashboard</span>
                </Link>

                <Link
                  href="/grades"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <Layers className="w-4 h-4 text-indigo-500" />
                  <span>Explore Grades</span>
                </Link>

                <Link
                  href="/upload"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <Upload className="w-4 h-4 text-indigo-500" />
                  <span>Upload Resource</span>
                </Link>

                <Link
                  href="/bookmarks"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <Bookmark className="w-4 h-4 text-indigo-500" />
                  <span>Bookmarks</span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <GraduationCap className="w-4 h-4 text-indigo-500" />
                  <span>Grade Progression</span>
                </Link>

                {user?.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 p-2 rounded-lg text-rose-600 font-bold hover:bg-rose-50"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Admin Console</span>
                  </Link>
                )}
              </nav>

              {/* Grades Jump */}
              <div className="pt-3 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  School Grades
                </div>
                <div className="space-y-1">
                  {GRADES.map((g) => (
                    <Link
                      key={g}
                      href={`/grades/${encodeURIComponent(g)}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block p-1.5 rounded-md text-xs text-slate-700 hover:bg-slate-100 font-medium"
                    >
                      {g}
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-4 border-t border-slate-100">
              {user ? (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-rose-600 font-bold rounded-lg text-xs"
                >
                  Log Out
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 text-center bg-slate-100 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    Log In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 text-center bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

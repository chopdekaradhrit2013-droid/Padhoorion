"use client";

import React, { useState, useEffect } from "react";
import {
  CalendarClock,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  ListChecks,
} from "lucide-react";
import { SUBJECTS } from "@/lib/constants";

interface ExamItem {
  id: string;
  title: string;
  subject: string;
  examDate: string;
}

interface TaskItem {
  id: string;
  title: string;
  subject: string;
  isDone: boolean;
}

function getCountdownBadge(dateStr: string) {
  const target = new Date(dateStr);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return { label: "Today!", tone: "bg-rose-100 text-rose-700 border-rose-200" };
  if (diffDays === 1) return { label: "Tomorrow", tone: "bg-amber-100 text-amber-800 border-amber-200" };
  if (diffDays > 1) return { label: `${diffDays}d left`, tone: "bg-[#fbeee8] text-[#c96442] border-[#f0c8ba]" };
  return { label: `${Math.abs(diffDays)}d ago`, tone: "bg-slate-100 text-slate-500 border-slate-200" };
}

export function PersonalStudyHub() {
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [examTitle, setExamTitle] = useState("");
  const [examSubject, setExamSubject] = useState<string>(SUBJECTS[0]);
  const [examDate, setExamDate] = useState("");
  const [savingExam, setSavingExam] = useState(false);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState<string>(SUBJECTS[0]);
  const [savingTask, setSavingTask] = useState(false);

  const loadStudyHub = async () => {
    try {
      const res = await fetch("/api/study-hub");
      if (res.ok) {
        const data = await res.json();
        setExams(data.exams || []);
        setTasks(data.tasks || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudyHub();
  }, []);

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examDate) return;
    setSavingExam(true);
    try {
      const res = await fetch("/api/study-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "exam",
          title: examTitle.trim(),
          subject: examSubject,
          examDate,
        }),
      });
      if (res.ok) {
        setExamTitle("");
        setExamDate("");
        await loadStudyHub();
      }
    } finally {
      setSavingExam(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSavingTask(true);
    try {
      const res = await fetch("/api/study-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "task",
          title: taskTitle.trim(),
          subject: taskSubject,
        }),
      });
      if (res.ok) {
        setTaskTitle("");
        await loadStudyHub();
      }
    } finally {
      setSavingTask(false);
    }
  };

  const handleToggleTask = async (task: TaskItem) => {
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, isDone: !t.isDone } : t)));
    await fetch("/api/study-hub", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, isDone: !task.isDone }),
    });
    await loadStudyHub();
  };

  const handleDelete = async (kind: "exam" | "task", id: string) => {
    const res = await fetch(`/api/study-hub?kind=${kind}&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadStudyHub();
    }
  };

  const completedCount = tasks.filter((t) => t.isDone).length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Exam Countdowns */}
      <div className="p-5 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#fbeee8] text-[#c96442] flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                My Exam Countdown
              </h2>
              <p className="text-[11px] text-slate-500">
                Private to your account — track upcoming tests
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
            {exams.length} upcoming
          </span>
        </div>

        <form onSubmit={handleAddExam} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            required
            value={examTitle}
            onChange={(e) => setExamTitle(e.target.value)}
            placeholder="Exam name (e.g. Science Unit Test)"
            className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
          />
          <select
            value={examSubject}
            onChange={(e) => setExamSubject(e.target.value)}
            className="sm:col-span-3 px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="date"
            required
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="sm:col-span-3 px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
          />
          <button
            type="submit"
            disabled={savingExam}
            className="sm:col-span-1 px-2.5 py-2 rounded-xl bg-[#c96442] hover:bg-[#b05536] text-white flex items-center justify-center disabled:opacity-50"
            title="Add exam countdown"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        {loading ? (
          <p className="text-xs text-slate-400">Loading your study dates...</p>
        ) : exams.length === 0 ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
            No exam dates added yet. Add your next quiz or unit test above!
          </div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {exams.map((exam) => {
              const badge = getCountdownBadge(exam.examDate);
              return (
                <div
                  key={exam.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{exam.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {exam.subject} • {new Date(exam.examDate).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badge.tone}`}>
                      {badge.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete("exam", exam.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      title="Remove exam"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chapter Revision Checklist */}
      <div className="p-5 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ListChecks className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                Chapter Revision Tracker
              </h2>
              <p className="text-[11px] text-slate-500">
                Check off chapters as you revise them
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            {completedCount}/{tasks.length} done ({progressPct}%)
          </span>
        </div>

        {tasks.length > 0 && (
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            required
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Chapter or topic to revise (e.g. Ch 4 Quadratic Equations)"
            className="sm:col-span-7 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
          />
          <select
            value={taskSubject}
            onChange={(e) => setTaskSubject(e.target.value)}
            className="sm:col-span-4 px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <button
            type="submit"
            disabled={savingTask}
            className="sm:col-span-1 px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center disabled:opacity-50"
            title="Add revision goal"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        {loading ? (
          <p className="text-xs text-slate-400">Loading checklist...</p>
        ) : tasks.length === 0 ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
            Your revision list is empty. Add chapters you want to finish before exams!
          </div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => handleToggleTask(task)}
                  className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                >
                  {task.isDone ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <span
                      className={`font-semibold block truncate ${
                        task.isDone ? "line-through text-slate-400" : "text-slate-900"
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="text-[10px] text-slate-500">{task.subject}</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete("task", task.id)}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded shrink-0"
                  title="Delete task"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

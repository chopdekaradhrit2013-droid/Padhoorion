"use client";

import React, { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className={`w-9 h-9 rounded-xl bg-stone-100 dark:bg-[#131c2e] ${className}`} />
    );
  }

  return (
    <button
      onClick={toggleTheme}
      type="button"
      title={theme === "dark" ? "Switch to Light Mode" : "Switch to Midnight Orion Dark Mode"}
      className={`p-2 rounded-xl transition-all duration-200 border text-xs font-bold flex items-center justify-center ${
        theme === "dark"
          ? "bg-[#131c2e] border-[#293a58] text-amber-300 hover:bg-[#1b2740] hover:border-[#e07a56]/60 shadow-[0_0_12px_rgba(224,122,86,0.18)]"
          : "bg-white border-stone-200 text-stone-700 hover:bg-stone-100 hover:text-stone-900 shadow-2xs"
      } ${className}`}
      aria-label="Toggle Dark Mode"
    >
      {theme === "dark" ? (
        <Sun className="w-4 h-4 text-amber-300 transition-transform rotate-0 hover:rotate-45" />
      ) : (
        <Moon className="w-4 h-4 text-stone-600 transition-transform hover:-rotate-12" />
      )}
    </button>
  );
}


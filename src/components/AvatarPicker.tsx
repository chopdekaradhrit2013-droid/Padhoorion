"use client";

import React, { useRef, useState } from "react";
import { Upload, Trash2, Image as ImageIcon } from "lucide-react";
import { UserAvatar } from "@/components/UserAvatar";
import { processAvatarImageFile } from "@/lib/avatar-upload";

interface AvatarPickerProps {
  username: string;
  value: string;
  onChange: (nextAvatarDataUrl: string) => void | Promise<void>;
  size?: "md" | "lg";
  helperText?: string;
}

export function AvatarPicker({
  username,
  value,
  onChange,
  size = "lg",
  helperText = "Upload a PNG, JPG, JPEG, WEBP, or GIF photo. Leave empty to use your initial badge.",
}: AvatarPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setPickerError(null);
    setProcessing(true);
    try {
      const processedDataUrl = await processAvatarImageFile(file);
      await onChange(processedDataUrl);
    } catch (err: any) {
      setPickerError(err?.message || "Failed to load selected image.");
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          handleFile(dropped);
        }}
        className={`p-3.5 rounded-xl border-2 border-dashed transition-all flex flex-wrap items-center gap-4 ${
          dragging
            ? "border-[#c96442] bg-[#fbeee8]/50"
            : "border-slate-200 bg-slate-50/70"
        }`}
      >
        <UserAvatar
          name={username || "User"}
          avatarUrl={value?.trim() || undefined}
          size={size}
        />

        <div className="flex-1 min-w-[180px] space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />

            <button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="px-3.5 py-2 rounded-lg bg-[#c96442] hover:bg-[#b05536] text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{processing ? "Processing Photo..." : value ? "Change Picture" : "Upload Picture (PNG / JPG)"}</span>
            </button>

            {value && (
              <button
                type="button"
                disabled={processing}
                onClick={() => {
                  setPickerError(null);
                  onChange("");
                }}
                className="px-3 py-2 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-bold flex items-center gap-1 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500 flex items-center gap-1">
            <ImageIcon className="w-3 h-3 text-slate-400 shrink-0" />
            <span>{helperText}</span>
          </p>
        </div>
      </div>

      {pickerError && (
        <p className="text-xs text-rose-600 font-semibold">{pickerError}</p>
      )}
    </div>
  );
}

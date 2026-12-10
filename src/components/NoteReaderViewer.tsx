"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Minimize2,
  Download,
  Moon,
  Sun,
  FileText,
  RotateCcw,
} from "lucide-react";
import {
  isPdfFile,
  isImageFile,
  isTextPreviewable,
  getDisplayFileBadge,
} from "@/lib/file-types";

interface NoteReaderViewerProps {
  fileUrl: string;
  fileName: string;
  title: string;
  fileType: string;
  onDownload: () => void;
  downloading?: boolean;
}

export function NoteReaderViewer({
  fileUrl,
  fileName,
  title,
  fileType,
  onDownload,
  downloading = false,
}: NoteReaderViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [inverted, setInverted] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [textContent, setTextContent] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const isPdf = isPdfFile(fileName, fileType);
  const isImage = isImageFile(fileName, fileType);
  const isText = isTextPreviewable(fileName, fileType);
  const badge = getDisplayFileBadge(fileName, fileType);

  useEffect(() => {
    setLoadFailed(false);
    setTextContent(null);

    if (isText) {
      fetch(fileUrl)
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error("Load error"))))
        .then((txt) => setTextContent(txt.slice(0, 100_000)))
        .catch(() => setLoadFailed(true));
    }
  }, [fileUrl, isText]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullScreen(false);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const handleZoomIn = () => setZoom((z) => Math.min(z + 25, 250));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 25, 50));
  const handleReset = () => {
    setZoom(100);
    setRotation(0);
    setInverted(false);
  };
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  const toggleFullScreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!isFullScreen) {
        if (containerRef.current.requestFullscreen) {
          await containerRef.current.requestFullscreen();
        }
        setIsFullScreen(true);
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsFullScreen(false);
      }
    } catch {
      setIsFullScreen((prev) => !prev);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`rounded-2xl border transition-all duration-300 overflow-hidden flex flex-col ${
        isFullScreen
          ? "fixed inset-0 z-50 bg-stone-950 text-white rounded-none border-none p-4"
          : "bg-white dark:bg-stone-900 border-slate-200 dark:border-stone-800 shadow-sm"
      }`}
    >
      {/* Control Toolbar */}
      <div className="px-4 py-2.5 bg-slate-50 dark:bg-stone-800/90 border-b border-slate-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-bold text-[10px]">
            {badge.label}
          </span>
          <span className="font-bold text-slate-800 dark:text-stone-100 truncate max-w-xs sm:max-w-md">
            {fileName}
          </span>
          {(isPdf || isImage) && (
            <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-stone-700 text-[10px] font-mono text-slate-700 dark:text-stone-300">
              {zoom}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(isPdf || isImage) && (
            <div className="flex items-center rounded-lg bg-white dark:bg-stone-700 border border-slate-200 dark:border-stone-600 shadow-2xs">
              <button
                type="button"
                onClick={handleZoomOut}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-stone-600 text-slate-600 dark:text-stone-200 rounded-l-lg transition"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-2 py-1 text-[10px] font-bold text-slate-600 dark:text-stone-200 hover:bg-slate-100 dark:hover:bg-stone-600 border-x border-slate-200 dark:border-stone-600"
                title="Reset View"
              >
                <RotateCcw className="w-3 h-3 inline" />
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-stone-600 text-slate-600 dark:text-stone-200 rounded-r-lg transition"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isImage && (
            <button
              type="button"
              onClick={handleRotate}
              className="p-1.5 rounded-lg bg-white dark:bg-stone-700 border border-slate-200 dark:border-stone-600 text-slate-600 dark:text-stone-200 hover:bg-slate-100 dark:hover:bg-stone-600 transition shadow-2xs"
              title="Rotate 90° clockwise"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          )}

          {(isPdf || isImage) && (
            <button
              type="button"
              onClick={() => setInverted(!inverted)}
              className={`p-1.5 rounded-lg border transition shadow-2xs ${
                inverted
                  ? "bg-amber-100 text-amber-900 border-amber-300"
                  : "bg-white dark:bg-stone-700 border-slate-200 dark:border-stone-600 text-slate-600 dark:text-stone-200 hover:bg-slate-100"
              }`}
              title="Invert / Dark Reading Contrast"
            >
              {inverted ? <Sun className="w-3.5 h-3.5 text-amber-600" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullScreen}
            className="p-1.5 rounded-lg bg-white dark:bg-stone-700 border border-slate-200 dark:border-stone-600 text-slate-600 dark:text-stone-200 hover:bg-slate-100 dark:hover:bg-stone-600 transition shadow-2xs"
            title={isFullScreen ? "Exit Fullscreen" : "Fullscreen Reading Mode"}
          >
            {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onDownload}
            disabled={downloading}
            className="px-3 py-1.5 bg-[#c96442] hover:bg-[#b05536] text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-xs transition"
          >
            <Download className="w-3 h-3" />
            <span>{downloading ? "Downloading..." : "Download"}</span>
          </button>
        </div>
      </div>

      {/* Reader Canvas Area */}
      <div
        className={`flex-1 overflow-auto flex items-center justify-center p-4 min-h-[380px] ${
          isFullScreen ? "bg-stone-900" : "bg-slate-100/60 dark:bg-stone-950/60"
        }`}
      >
        {loadFailed ? (
          <div className="p-8 text-center space-y-3">
            <FileText className="w-16 h-16 text-[#c96442] mx-auto" />
            <p className="text-sm font-bold text-slate-900 dark:text-stone-100">
              Preview unavailable for {fileName}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Use the download button below to open the study file directly on your device.
            </p>
            <button
              type="button"
              onClick={onDownload}
              className="px-5 py-2.5 bg-[#c96442] text-white rounded-xl text-xs font-bold shadow-md hover:bg-[#b05536]"
            >
              Download File
            </button>
          </div>
        ) : isPdf ? (
          <div
            className="w-full h-full flex justify-center transition-all duration-200"
            style={{
              filter: inverted ? "invert(92%) hue-rotate(180deg)" : "none",
            }}
          >
            <iframe
              src={`${fileUrl}#zoom=${zoom}`}
              onError={() => setLoadFailed(true)}
              className="w-full h-[650px] sm:h-[750px] border-none rounded-xl shadow-md bg-white"
              title={title}
            />
          </div>
        ) : isImage ? (
          <div className="w-full flex justify-center overflow-auto p-4">
            <img
              src={fileUrl}
              alt={title}
              onError={() => setLoadFailed(true)}
              style={{
                transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                filter: inverted ? "invert(100%)" : "none",
                transformOrigin: "center center",
                transition: "transform 0.2s ease",
              }}
              className="max-h-[750px] w-auto object-contain rounded-xl shadow-lg border border-slate-200 dark:border-stone-800"
            />
          </div>
        ) : isText ? (
          <div className="w-full max-h-[650px] overflow-auto bg-white dark:bg-stone-900 border border-slate-200 dark:border-stone-800 rounded-xl p-5 shadow-sm text-left">
            {textContent === null ? (
              <p className="text-xs text-slate-400">Loading document preview...</p>
            ) : (
              <pre className="text-xs sm:text-sm font-mono text-slate-800 dark:text-stone-200 whitespace-pre-wrap break-words leading-relaxed">
                {textContent}
              </pre>
            )}
          </div>
        ) : (
          <div className="p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#fbeee8] text-[#c96442] border border-[#f5d0c2] flex items-center justify-center mx-auto font-black text-sm">
              {badge.label}
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-stone-100">
              {fileName}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              This {badge.label} document is ready. Download it to open in Word, PowerPoint, Excel, or your local viewer.
            </p>
            <button
              type="button"
              onClick={onDownload}
              disabled={downloading}
              className="px-5 py-2.5 bg-[#c96442] text-white rounded-xl text-xs font-bold shadow-md hover:bg-[#b05536] inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? "Downloading..." : "Download File to View"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

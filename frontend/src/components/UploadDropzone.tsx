"use client";

import React, { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, RefreshCw, Sparkles } from "lucide-react";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

interface UploadDropzoneProps {
  previewUrl: string | null;
  selectedFile: File | null;
  isScanning: boolean;
  onFileSelected: (file: File, previewDataUrl: string) => void;
  onClear: () => void;
  onScan: () => void;
  onValidationError: (msg: string) => void;
}

export function UploadDropzone({
  previewUrl,
  selectedFile,
  isScanning,
  onFileSelected,
  onClear,
  onScan,
  onValidationError,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const validType =
      ALLOWED_TYPES.has(file.type.toLowerCase()) ||
      ["jpg", "jpeg", "png", "webp"].includes(ext);

    if (!validType) {
      onValidationError("Please upload a JPG, PNG, or WebP photo of your fridge.");
      return;
    }

    if (file.size === 0) {
      onValidationError("That file appears to be empty. Please choose a valid fridge photo.");
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      onValidationError("Please choose an image under 10 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onFileSelected(file, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="h-full">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      {!previewUrl ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className={`flex h-full min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition ${
            isDragging
              ? "border-[#2D6A4F] bg-[#EAF5DF]"
              : "border-[#D6D0C1] bg-white hover:border-[#2D6A4F] hover:bg-[#FAF8F2]"
          }`}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF5DF] text-[#2D6A4F]">
            <ImagePlus className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-bold text-[#1E241E]">
            Drag &amp; drop a fridge photo
          </p>
          <p className="mt-1 text-xs text-[#636B65]">
            JPG, PNG, or WebP up to 10 MB
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1B4332]"
          >
            <Camera className="h-3.5 w-3.5" />
            Choose fridge photo
          </button>
        </div>
      ) : (
        <div className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-[#EAE6DC] bg-white p-3">
          <div className="overflow-hidden rounded-xl bg-[#F3ECE1]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected fridge preview"
              className="h-44 w-full object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-[#636B65]">
              {selectedFile
                ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                : "Photo ready to scan"}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isScanning}
                onClick={() => {
                  onClear();
                  inputRef.current?.click();
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E5E0D3] bg-white px-3 py-1.5 text-xs font-semibold text-[#37423C] hover:bg-[#F4F1E8] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Change
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={onScan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2EB74] px-3.5 py-1.5 text-xs font-bold text-[#1E241E] transition hover:bg-[#B2DF5C] disabled:opacity-60"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Scanning...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Scan photo
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

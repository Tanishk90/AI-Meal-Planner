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
    <div className="rounded-3xl border border-[#E5DCCD] bg-white p-5 shadow-sm sm:p-7">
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
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
            isDragging
              ? "border-[#2D6A4F] bg-[#E8F3EC]"
              : "border-[#D6CBB8] bg-[#FAF6F0] hover:border-[#2D6A4F] hover:bg-[#F3ECE1]"
          }`}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F3EC] text-[#2D6A4F]">
            <ImagePlus className="h-7 w-7" />
          </span>
          <p className="mt-4 text-base font-semibold text-[#1F2924]">
            Drag and drop a fridge photo here
          </p>
          <p className="mt-1 text-sm text-[#5C6460]">
            or click to browse from your Mac (JPG, PNG, or WebP up to 10 MB)
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1B4332]"
          >
            <Camera className="h-4 w-4" />
            Choose fridge photo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#E5DCCD] bg-[#F3ECE1]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected fridge preview"
              className="max-h-80 w-full object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#5C6460]">
              {selectedFile ? (
                <>
                  <span className="font-medium text-[#1F2924]">{selectedFile.name}</span>{" "}
                  <span>({Math.max(1, Math.round(selectedFile.size / 1024))} KB)</span>
                </>
              ) : (
                <span>Photo ready to scan</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isScanning}
                onClick={() => {
                  onClear();
                  inputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CBB8] bg-white px-4 py-2.5 text-sm font-medium text-[#37423C] hover:bg-[#F3ECE1] disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                Change photo
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={onScan}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1B4332] disabled:opacity-60"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Scanning fridge...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Scan your fridge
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

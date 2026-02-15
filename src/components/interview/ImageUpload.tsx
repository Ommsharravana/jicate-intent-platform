'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

interface ImageUploadProps {
  solutionSlug: string;
  sessionToken: string;
  onImageUploaded: (imageUrl: string) => void;
  onImageRemoved: () => void;
  onUploadingChange?: (isUploading: boolean) => void;
  territory?: string;
}

const HIGH_VALUE_TERRITORIES = ['what_they_see', 'happy_path', 'current_state'];
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB — must match server-side MAX_SIZE

export default function ImageUpload({
  solutionSlug,
  sessionToken,
  onImageUploaded,
  onImageRemoved,
  onUploadingChange,
  territory,
}: ImageUploadProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Abort any in-flight upload on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const isHighValueTerritory = territory && HIGH_VALUE_TERRITORIES.includes(territory);

  const hintText = isHighValueTerritory
    ? 'Got a sketch or screenshot? Drop it here — even a rough drawing helps!'
    : 'Attach an image (optional)';

  const uploadFile = useCallback(async (file: File) => {
    // Client-side validation (instant feedback before network round-trip)
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Please select a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('File too large. Maximum size is 10MB.');
      return;
    }

    // Cancel any existing upload
    abortControllerRef.current?.abort();
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setError(null);
    setIsUploading(true);
    onUploadingChange?.(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('solutionSlug', solutionSlug);

      const response = await fetch('/api/interview/upload-image', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${sessionToken}` },
        body: formData,
        signal: abortController.signal,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Upload failed');
      }

      setImageUrl(data.imageUrl);
      onImageUploaded(data.imageUrl);
    } catch (err) {
      // Silently ignore abort errors (component unmounted or new upload started)
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
      onUploadingChange?.(false);
    }
  }, [solutionSlug, sessionToken, onImageUploaded, onUploadingChange]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
    // Reset input so same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [uploadFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && ACCEPTED_TYPES.includes(file.type)) {
      uploadFile(file);
    } else if (file) {
      setError('Please drop a PNG, JPEG, WebP, or GIF image.');
    }
  }, [uploadFile]);

  const handleRemove = useCallback(() => {
    setImageUrl(null);
    setError(null);
    onImageRemoved();
  }, [onImageRemoved]);

  // Show preview if image is uploaded
  if (imageUrl) {
    return (
      <div className="pt-1">
        <div className="flex items-center gap-3 p-2 bg-gray-50 rounded-lg border border-gray-200">
          <img
            src={imageUrl}
            alt="Uploaded image preview"
            className="h-[80px] w-auto rounded object-cover"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500">Image attached</p>
          </div>
          <button
            onClick={handleRemove}
            className="p-1 text-gray-400 hover:text-red-500 transition-colors"
            title="Remove image"
            aria-label="Remove attached image"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>
    );
  }

  // Show uploading state
  if (isUploading) {
    return (
      <div className="pt-1">
        <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
          <svg className="animate-spin h-4 w-4 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-sm text-blue-600">Uploading image...</span>
        </div>
      </div>
    );
  }

  // Show drop zone / upload button
  return (
    <div className="pt-1">
      <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={(e) => {
          // Only clear dragging if leaving the drop zone entirely (not entering a child)
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        aria-label={hintText}
        className={`flex items-center gap-2 p-2.5 rounded-lg border-2 border-dashed cursor-pointer transition-colors ${
          isDragging
            ? 'border-blue-400 bg-blue-50'
            : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
        }`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-400 flex-shrink-0">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
        <span className="text-sm text-gray-400">{hintText}</span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>
      {error && (
        <p className="text-xs text-red-500 mt-1">{error}</p>
      )}
    </div>
  );
}

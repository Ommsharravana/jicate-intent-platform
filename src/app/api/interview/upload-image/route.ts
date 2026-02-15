// Upload an image attachment for an interview answer
import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { getSessionBySolutionIdWithToken, getSolutionBySlug } from '@/lib/db';

const MAX_SIZE = 10 * 1024 * 1024; // 10MB

// Map MIME type to file extension (source of truth — never trust filename)
const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

// Magic bytes for each image type (first N bytes)
const MAGIC_BYTES: Array<{ mime: string; bytes: number[] }> = [
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4E, 0x47] },        // \x89PNG
  { mime: 'image/jpeg', bytes: [0xFF, 0xD8, 0xFF] },              // JPEG SOI
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46] },               // GIF
  { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] },        // RIFF (WebP)
];

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  return authHeader.slice(7);
}

function detectImageType(header: Uint8Array): string | null {
  for (const { mime, bytes } of MAGIC_BYTES) {
    if (bytes.every((b, i) => header[i] === b)) {
      // WebP needs additional check: bytes 8-11 must be "WEBP"
      if (mime === 'image/webp') {
        const webpSig = [0x57, 0x45, 0x42, 0x50]; // "WEBP"
        if (header.length >= 12 && webpSig.every((b, i) => header[8 + i] === b)) {
          return mime;
        }
        continue; // RIFF but not WebP (could be AVI, WAV, etc.)
      }
      return mime;
    }
  }
  return null;
}

export async function POST(request: Request) {
  // Validate session token
  const sessionToken = extractBearerToken(request);
  if (!sessionToken) {
    return NextResponse.json(
      { error: 'Authorization header with Bearer token is required' },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  }

  const file = formData.get('file') as File | null;
  const solutionSlug = formData.get('solutionSlug') as string | null;

  if (!file || !solutionSlug) {
    return NextResponse.json(
      { error: 'file and solutionSlug are required' },
      { status: 400 }
    );
  }

  // Validate declared MIME type
  if (!MIME_TO_EXT[file.type]) {
    return NextResponse.json(
      { error: `Invalid file type. Allowed: PNG, JPEG, WebP, GIF` },
      { status: 400 }
    );
  }

  // Validate file size
  if (file.size === 0 || file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: file.size === 0 ? 'File is empty.' : 'File too large. Maximum size is 10MB.' },
      { status: 400 }
    );
  }

  // Validate actual file content via magic bytes (don't trust client MIME type)
  const headerBytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const detectedType = detectImageType(headerBytes);
  if (!detectedType) {
    return NextResponse.json(
      { error: 'File content does not match a supported image format.' },
      { status: 400 }
    );
  }

  // Validate session
  const solution = await getSolutionBySlug(solutionSlug);
  if (!solution) {
    return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
  }

  const session = await getSessionBySolutionIdWithToken(solution.id, sessionToken);
  if (!session) {
    return NextResponse.json({ error: 'Invalid session or token' }, { status: 401 });
  }

  // Derive extension from detected MIME type (never trust filename)
  const ext = MIME_TO_EXT[detectedType];
  const timestamp = Date.now();
  const filePath = `${solution.slug}/${session.id}/${timestamp}.${ext}`;

  // Upload to Supabase Storage
  const supabase = createServerClient();
  const { error: uploadError } = await supabase.storage
    .from('interview-images')
    .upload(filePath, file, {
      contentType: detectedType,
      upsert: true,
    });

  if (uploadError) {
    console.error('Image upload error:', uploadError);
    return NextResponse.json(
      { error: 'Failed to upload image' },
      { status: 500 }
    );
  }

  // Get public URL
  const { data: urlData } = supabase.storage
    .from('interview-images')
    .getPublicUrl(filePath);

  return NextResponse.json({
    success: true,
    imageUrl: urlData.publicUrl,
  });
}

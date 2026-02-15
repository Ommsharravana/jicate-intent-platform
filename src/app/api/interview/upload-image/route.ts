// Upload an image attachment for an interview answer
import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { getSessionBySolutionIdWithToken, getSolutionBySlug } from '@/lib/db';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  return authHeader.slice(7);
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

  // Validate file type
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json(
      { error: `Invalid file type. Allowed: ${ALLOWED_TYPES.join(', ')}` },
      { status: 400 }
    );
  }

  // Validate file size
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: 'File too large. Maximum size is 10MB.' },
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

  // Generate file path
  const ext = file.name.split('.').pop() || 'png';
  const timestamp = Date.now();
  const filePath = `${solutionSlug}/${session.id}/${timestamp}.${ext}`;

  // Upload to Supabase Storage
  const supabase = createServerClient();
  const { error: uploadError } = await supabase.storage
    .from('interview-images')
    .upload(filePath, file, {
      contentType: file.type,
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

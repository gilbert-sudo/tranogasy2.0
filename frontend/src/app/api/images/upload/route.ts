import { NextRequest, NextResponse } from 'next/server';
import { getGcsBucket, getGcsErrorMessage } from '@/lib/gcs';
import { getR2Config, uploadBufferToR2 } from '@/lib/r2';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-auth-token',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { error: 'Aucun fichier fourni' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Sanitize filename and create unique timestamped name
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const objectFileName = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${sanitizedName}`;
    const contentType =
      file.type || (objectFileName.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg');

    let imageUrl: string;
    if (getR2Config()) {
      const uploaded = await uploadBufferToR2({
        key: objectFileName,
        buffer,
        contentType,
      });
      imageUrl = uploaded.imageUrl;
    } else {
      const { bucket, bucketName } = getGcsBucket();
      const gcsFile = bucket.file(objectFileName);

      await gcsFile.save(buffer, {
        contentType,
        metadata: {
          contentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        resumable: false,
      });

      imageUrl = `https://storage.googleapis.com/${bucketName}/${objectFileName}`;
    }

    return NextResponse.json(
      {
        success: true,
        imageUrl,
        fileName: objectFileName,
        size: file.size,
        mimeType: contentType,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error: unknown) {
    console.error('Error uploading image:', error);
    const message = getGcsErrorMessage(
      error,
      'Erreur lors du téléversement de l’image'
    );
    return NextResponse.json(
      { error: message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

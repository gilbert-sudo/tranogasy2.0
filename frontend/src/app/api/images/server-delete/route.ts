import { NextRequest, NextResponse } from 'next/server';
import { getGcsBucket, getGcsErrorMessage } from '@/lib/gcs';
import { deleteObjectFromR2, extractR2KeyFromUrl, getR2Config } from '@/lib/r2';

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
    const body = await req.json();
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl : '';
    let fileName = typeof body.fileName === 'string' ? body.fileName : '';

    const r2KeyFromUrl = extractR2KeyFromUrl(imageUrl);
    const isLegacyGcsUrl = imageUrl.startsWith('https://storage.googleapis.com/');

    if (!fileName && r2KeyFromUrl) {
      fileName = r2KeyFromUrl;
    } else if (!fileName && imageUrl) {
      const cleanUrl = imageUrl.split('?')[0];
      const rawName = cleanUrl.split('/').pop();
      if (rawName) {
        fileName = decodeURIComponent(rawName);
      }
    }

    if (!fileName) {
      return NextResponse.json(
        { error: 'Aucun nom ou URL de fichier valide fourni' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const r2Configured = Boolean(getR2Config());

    // 1. Delete from Cloudflare R2 when URL points to R2 (or when R2 is active and URL isn't legacy GCS)
    if (r2Configured && (r2KeyFromUrl || !isLegacyGcsUrl)) {
      const r2Key = r2KeyFromUrl || fileName;
      console.log(`[R2 Delete] Attempting to delete object: ${r2Key}`);
      await deleteObjectFromR2(r2Key);
      return NextResponse.json(
        {
          success: true,
          message: 'Image supprimée avec succès de Cloudflare R2',
          deletedFile: r2Key,
        },
        { headers: CORS_HEADERS }
      );
    }

    // 2. Delete from legacy Google Cloud Storage
    const { bucket, bucketName } = getGcsBucket();

    console.log(`[GCS Delete] Attempting to delete object: ${fileName} from bucket: ${bucketName}`);
    const gcsFile = bucket.file(fileName);
    const [exists] = await gcsFile.exists();

    if (exists) {
      await gcsFile.delete();
      console.log(`[GCS Delete] Successfully deleted ${fileName}`);
    } else {
      console.log(`[GCS Delete] File ${fileName} does not exist in bucket, skipping delete.`);
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Image supprimée avec succès du cloud Google Cloud Storage',
        deletedFile: fileName,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error: unknown) {
    console.error('Error deleting image:', error);
    const message = getGcsErrorMessage(
      error,
      'Erreur lors de la suppression de l’image'
    );
    return NextResponse.json(
      { error: message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

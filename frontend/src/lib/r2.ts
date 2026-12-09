import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const DEFAULT_R2_BUCKET = 'tranogasy-images';
const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

interface CachedR2 {
  cacheKey: string;
  client: S3Client;
  config: R2Config;
}

let cachedR2: CachedR2 | null = null;

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucketName = process.env.R2_BUCKET_NAME?.trim() || DEFAULT_R2_BUCKET;
  const publicUrl = (process.env.R2_PUBLIC_URL?.trim() || '').replace(/\/+$/, '');

  if (!accountId || !accessKeyId || !secretAccessKey || !publicUrl) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

export function getR2Client(): { client: S3Client; config: R2Config } | null {
  const config = getR2Config();
  if (!config) return null;

  const cacheKey = [
    config.accountId,
    config.accessKeyId,
    config.secretAccessKey,
    config.bucketName,
    config.publicUrl,
  ].join('|');

  if (cachedR2 && cachedR2.cacheKey === cacheKey) {
    return { client: cachedR2.client, config: cachedR2.config };
  }

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  cachedR2 = { cacheKey, client, config };
  return { client, config };
}

export async function uploadBufferToR2(params: {
  key: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ imageUrl: string; fileName: string; bucketName: string }> {
  const r2 = getR2Client();
  if (!r2) {
    throw new Error('Cloudflare R2 is not configured.');
  }

  await r2.client.send(
    new PutObjectCommand({
      Bucket: r2.config.bucketName,
      Key: params.key,
      Body: params.buffer,
      ContentType: params.contentType,
      CacheControl: IMMUTABLE_CACHE_CONTROL,
    })
  );

  return {
    imageUrl: `${r2.config.publicUrl}/${params.key}`,
    fileName: params.key,
    bucketName: r2.config.bucketName,
  };
}

export function extractR2KeyFromUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const config = getR2Config();
  if (!config) return null;
  const prefix = `${config.publicUrl}/`;
  if (!url.startsWith(prefix)) return null;
  const rawKey = url.slice(prefix.length).split('?')[0];
  return rawKey ? decodeURIComponent(rawKey) : null;
}

export async function deleteObjectFromR2(key: string): Promise<boolean> {
  const r2 = getR2Client();
  if (!r2) return false;

  await r2.client.send(
    new DeleteObjectCommand({
      Bucket: r2.config.bucketName,
      Key: key,
    })
  );
  return true;
}

import { ConfigService } from '@nestjs/config';
import * as sharpNs from 'sharp';
import type sharpDefault from 'sharp';
import { FbGcsService } from './fb-gcs.service';

const sharp: typeof sharpDefault =
  (sharpNs as unknown as { default?: typeof sharpDefault }).default ??
  (sharpNs as unknown as typeof sharpDefault);

async function makeTestPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 42, g: 128, b: 96 },
    },
  })
    .png()
    .toBuffer();
}

describe('FbGcsService image optimization & redaction', () => {
  let service: FbGcsService;

  beforeEach(() => {
    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    service = new FbGcsService(configService);
  });

  it('downscales oversized images and encodes them as WebP', async () => {
    const largePng = await makeTestPng(2400, 1600);
    const result = await service.optimizeImageBuffer(
      largePng,
      'image/png',
      'https://fb.example/a.png',
    );

    expect(result.contentType).toBe('image/webp');
    expect(result.ext).toBe('webp');

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1280);
    expect(meta.height).toBe(853);
  });

  it('does not enlarge smaller images while still converting to WebP', async () => {
    const smallPng = await makeTestPng(640, 480);
    const result = await service.optimizeImageBuffer(smallPng, 'image/png');

    expect(result.contentType).toBe('image/webp');
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(640);
    expect(meta.height).toBe(480);
  });

  it('falls back gracefully when Sharp cannot decode a synthetic buffer', async () => {
    const raw = Buffer.from('not-a-real-image-buffer');
    const result = await service.optimizeImageBuffer(
      raw,
      'image/jpeg',
      'https://fb.example/photo.jpg',
    );

    expect(result.buffer).toBe(raw);
    expect(result.contentType).toBe('image/jpeg');
    expect(result.ext).toBe('jpg');
  });

  it('redacts bounding boxes on resized images and outputs compact WebP without coordinate errors', async () => {
    const largePng = await makeTestPng(2000, 1500);
    const result = await service.redactImageBuffer(largePng, {
      imageIndex: 0,
      boxes: [{ ymin: 700, xmin: 50, ymax: 950, xmax: 950 }],
    });

    expect(result.redacted).toBe(true);
    expect(result.mimeType).toBe('image/webp');

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1280);
    expect(meta.height).toBe(960);
  });

  it('blurs full contact cards and outputs compact WebP', async () => {
    const cardPng = await makeTestPng(1800, 1800);
    const result = await service.redactImageBuffer(cardPng, {
      imageIndex: 1,
      isFullContactCard: true,
    });

    expect(result.redacted).toBe(true);
    expect(result.mimeType).toBe('image/webp');

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1280);
    expect(meta.height).toBe(1280);
  });

  it('uploads admin images as WebP with immutable Cache-Control', async () => {
    const saveMock = jest.fn().mockResolvedValue(undefined);
    const fileMock = jest.fn().mockReturnValue({ save: saveMock });
    (service as unknown as { bucket: unknown }).bucket = { file: fileMock };

    const png = await makeTestPng(2000, 1000);
    const uploaded = await service.uploadAdminImage({
      base64: png.toString('base64'),
      mimeType: 'image/png',
      fileName: 'salon.png',
    });

    expect(uploaded.fileName).toMatch(
      /^fb-ingested\/admin_\d+_[a-f0-9]+\.webp$/,
    );
    expect(uploaded.imageUrl).toContain('.webp');
    expect(saveMock).toHaveBeenCalledTimes(1);

    const [savedBuffer, savedOptions] = saveMock.mock.calls[0];
    expect(savedOptions.contentType).toBe('image/webp');
    expect(savedOptions.metadata.cacheControl).toBe(
      'public, max-age=31536000, immutable',
    );

    const meta = await sharp(savedBuffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1440);
    expect(meta.height).toBe(720);
  });
});

import * as zlib from 'zlib';
import { Types } from 'mongoose';
import { PropertiesCatalogCacheService } from './properties-catalog-cache.service';

function createLeanQuery(result: any) {
  const chain: any = {
    populate: jest.fn(() => chain),
    sort: jest.fn(() => chain),
    limit: jest.fn(() => chain),
    lean: jest.fn().mockResolvedValue(result),
  };
  return chain;
}

describe('PropertiesCatalogCacheService', () => {
  const cityId = new Types.ObjectId();

  function buildService(propertyDocsRef: { docs: any[] }) {
    const cityModel: any = {
      find: jest.fn(() =>
        createLeanQuery([
          {
            _id: cityId,
            province: 'Antananarivo',
            region: 'Analamanga',
            district: 'Antananarivo Renivohitra',
            commune: '5ème Arrondissement',
            fokontany: 'Ivandry',
            market: 'antananarivo',
          },
        ]),
      ),
      bulkWrite: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({}),
    };

    const propertyModel: any = {
      find: jest.fn(() => createLeanQuery(propertyDocsRef.docs)),
      bulkWrite: jest.fn().mockResolvedValue({}),
      aggregate: jest.fn().mockResolvedValue([]),
    };

    const service = new PropertiesCatalogCacheService(propertyModel, cityModel);
    return { service, propertyModel, cityModel };
  }

  it('builds compact pre-compressed snapshot with truthy-only features, redacted snippet, and dispersed coords', async () => {
    const now = new Date();
    const exp = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);
    const propA = {
      _id: new Types.ObjectId(),
      title: 'Villa Ivandry contact 034 12 345 67',
      description: 'Belle villa moderne avec piscine. Appelez 034 12 345 67 pour visiter.',
      type: 'rent',
      houseType: 'villa',
      rent: 2500000,
      rooms: 4,
      bathrooms: 2,
      toilet: 2,
      area: 180,
      topProperty: true,
      propertyNumber: 'L-ANT-0001',
      contactAccessLocked: true,
      coords: { lat: -18.8778, lng: 47.5273 },
      city: {
        _id: cityId,
        fokontany: 'Ivandry',
        commune: '5ème Arrondissement',
        district: 'Antananarivo Renivohitra',
        region: 'Analamanga',
      },
      features: {
        _id: new Types.ObjectId(),
        carAccess: true,
        electricityJirama: true,
        swimmingPool: true,
        motoAccess: false,
        garden: false,
      },
      images: ['https://img.tranogasy.mg/1.webp', 'https://img.tranogasy.mg/2.webp', 'https://img.tranogasy.mg/3.webp', 'https://img.tranogasy.mg/4.webp'],
      owner: { _id: new Types.ObjectId(), username: 'Rabe', avatar: null },
      created_at: now,
      expiresAt: exp,
    };
    // Exact same coords as propA to verify deterministic server-side dispersion
    const propB = {
      ...propA,
      _id: new Types.ObjectId(),
      title: 'Appartement T3 Ivandry',
      type: 'sale',
      price: 250000000,
      rent: null,
      contactAccessLocked: false,
      images: ['https://img.tranogasy.mg/a.webp'],
    };

    const ref = { docs: [propA, propB] };
    const { service } = buildService(ref);

    const snap = await service.rebuildMarketSnapshot('antananarivo');
    expect(snap.market).toBe('antananarivo');
    expect(snap.payload.counts).toEqual({ total: 2, rent: 1, sale: 1 });
    expect(snap.payload.freshnessPolicy).toEqual({ rentDays: 30, saleDays: 60 });

    const itemA = snap.payload.items.find((i) => i._id === String(propA._id))!;
    const itemB = snap.payload.items.find((i) => i._id === String(propB._id))!;

    // Redacted title & snippet
    expect(itemA.t).not.toContain('034 12 345 67');
    expect(itemA.d).not.toContain('034 12 345 67');
    // Only truthy features kept
    expect(itemA.f.sort()).toEqual(['carAccess', 'electricityJirama', 'swimmingPool']);
    // Capped at 3 preview images while preserving total image count
    expect(itemA.im).toHaveLength(3);
    expect(itemA.ic).toBe(4);
    // Co-located pins were dispersed to distinct coordinates
    expect(itemA.mc[0] !== itemB.mc[0] || itemA.mc[1] !== itemB.mc[1]).toBe(true);

    // Pre-compressed buffers decompress cleanly to exact payload
    const unzipped = JSON.parse(zlib.gunzipSync(snap.gzipBuffer).toString('utf8'));
    const unbrotli = JSON.parse(zlib.brotliDecompressSync(snap.brotliBuffer).toString('utf8'));
    expect(unzipped.etag).toBe(snap.etag);
    expect(unbrotli.items).toHaveLength(2);
  });

  it('tracks incremental added/removed items for delta sync and falls back to full when since < boot', async () => {
    const t0 = Date.now() - 5000;
    const id1 = new Types.ObjectId();
    const id2 = new Types.ObjectId();
    const makeDoc = (id: Types.ObjectId, title: string, createdMs: number) => ({
      _id: id,
      title,
      type: 'rent',
      rent: 400000,
      coords: { lat: -18.88, lng: 47.52 },
      city: { _id: cityId, fokontany: 'Ivandry', commune: '5ème Arrondissement' },
      features: { carAccess: true },
      images: ['https://img.tranogasy.mg/1.webp'],
      created_at: new Date(createdMs),
      expiresAt: new Date(createdMs + 30 * 24 * 60 * 60 * 1000),
    });

    const ref = { docs: [makeDoc(id1, 'Maison 1', t0)] };
    const { service } = buildService(ref);

    const firstSnap = await service.rebuildMarketSnapshot('antananarivo');
    const firstVersion = firstSnap.version;

    // Request older than boot -> mode: 'full'
    const fullRes = await service.getMarketDelta('antananarivo', firstVersion - 60_000);
    expect(fullRes.mode).toBe('full');
    expect(fullRes.items).toHaveLength(1);

    // Wait 5ms so version advances, remove id1 and add id2
    await new Promise((r) => setTimeout(r, 10));
    ref.docs = [makeDoc(id2, 'Maison 2', Date.now())];
    await service.rebuildMarketSnapshot('antananarivo');

    const delta = await service.getMarketDelta('antananarivo', firstVersion);
    expect(delta.mode).toBe('delta');
    expect(delta.removedIds).toEqual([String(id1)]);
    expect(delta.added?.map((x) => x._id)).toEqual([String(id2)]);
  });
});

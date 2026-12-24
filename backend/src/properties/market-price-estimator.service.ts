import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { City, CityDocument } from '../cities/schemas/city.schema';
import { Feature, FeatureDocument } from '../features/schemas/feature.schema';
import { Property, PropertyDocument } from './schemas/property.schema';
import {
  MarketEstimateTarget,
  MarketPriceEstimationResult,
  MarketPriceModel,
  MarketTrainingSample,
} from './market-price-model.engine';

export interface MarketPriceEstimateInput extends MarketEstimateTarget {
  cityId?: string | null;
}

interface CachedCityMeta {
  fokontany: string | null;
  commune: string | null;
  district: string | null;
  lat: number | null;
  lng: number | null;
}

@Injectable()
export class MarketPriceEstimatorService implements OnModuleInit {
  private readonly logger = new Logger(MarketPriceEstimatorService.name);
  private readonly CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

  private rentModel = new MarketPriceModel('rent');
  private saleModel = new MarketPriceModel('sale');
  private cityMetaCache = new Map<string, CachedCityMeta>();
  private lastRefreshedAt = 0;
  private inFlightRefresh: Promise<{
    rentSamples: number;
    saleSamples: number;
    durationMs: number;
  }> | null = null;

  constructor(
    @InjectModel(Property.name) private propertyModel: Model<PropertyDocument>,
    @InjectModel(City.name) private cityModel: Model<CityDocument>,
    @InjectModel(Feature.name) private featureModel: Model<FeatureDocument>,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    // Non-blocking background warm-up so startup stays instant
    void this.refreshModel().catch((err) => {
      this.logger.warn(
        `Initial market price model warm-up failed (will retry on demand): ${err?.message || err}`,
      );
    });
  }

  public getModelStatus() {
    return {
      rentReady: this.rentModel.isReady,
      rentSamples: this.rentModel.sampleCount,
      saleReady: this.saleModel.isReady,
      saleSamples: this.saleModel.sampleCount,
      lastRefreshedAt: this.lastRefreshedAt
        ? new Date(this.lastRefreshedAt).toISOString()
        : null,
      cacheAgeMs: this.lastRefreshedAt ? Date.now() - this.lastRefreshedAt : null,
    };
  }

  public async refreshModel(): Promise<{
    rentSamples: number;
    saleSamples: number;
    durationMs: number;
  }> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    this.inFlightRefresh = (async () => {
      const startedAt = Date.now();
      try {
        const props = await this.propertyModel
          .find(
            {
              isPriceEstimated: { $ne: true },
              status: { $ne: 'canceled' },
              $or: [
                { type: 'rent', rent: { $gt: 0 } },
                { type: 'sale', price: { $gt: 0 } },
              ],
            },
            {
              type: 1,
              houseType: 1,
              price: 1,
              rent: 1,
              rooms: 1,
              livingRoom: 1,
              kitchen: 1,
              toilet: 1,
              bathrooms: 1,
              area: 1,
              estimatedArea: 1,
              city: 1,
              features: 1,
              visualCondition: 1,
              coords: 1,
              floor: 1,
            },
          )
          .lean()
          .exec();

        const cityIdSet = new Set<string>();
        const featIdSet = new Set<string>();
        for (const p of props as any[]) {
          if (p.city) cityIdSet.add(String(p.city));
          if (p.features) featIdSet.add(String(p.features));
        }

        const cityObjectIds = [...cityIdSet]
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));
        const featObjectIds = [...featIdSet]
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id));

        const [cities, features] = await Promise.all([
          cityObjectIds.length > 0
            ? this.cityModel
                .find(
                  { _id: { $in: cityObjectIds } },
                  { fokontany: 1, commune: 1, district: 1, coords: 1 },
                )
                .lean()
                .exec()
            : Promise.resolve([]),
          featObjectIds.length > 0
            ? this.featureModel
                .find({ _id: { $in: featObjectIds } })
                .lean()
                .exec()
            : Promise.resolve([]),
        ]);

        const nextCityCache = new Map<string, CachedCityMeta>();
        for (const c of cities as any[]) {
          nextCityCache.set(String(c._id), {
            fokontany: c.fokontany || null,
            commune: c.commune || null,
            district: c.district || null,
            lat: typeof c.coords?.lat === 'number' ? c.coords.lat : null,
            lng: typeof c.coords?.lng === 'number' ? c.coords.lng : null,
          });
        }

        const featMap = new Map<string, Record<string, unknown>>();
        for (const f of features as any[]) {
          featMap.set(String(f._id), f);
        }

        const samples: MarketTrainingSample[] = [];
        for (const p of props as any[]) {
          const txType: 'rent' | 'sale' = p.type === 'sale' ? 'sale' : 'rent';
          const amount =
            txType === 'sale' ? Number(p.price || 0) : Number(p.rent || 0);
          if (!Number.isFinite(amount) || amount <= 0) continue;

          const c = p.city ? nextCityCache.get(String(p.city)) : undefined;
          const f = p.features ? featMap.get(String(p.features)) || null : null;

          samples.push({
            type: txType,
            houseType: String(p.houseType || 'maison').toLowerCase(),
            amount,
            rooms: Number(p.rooms || 0),
            livingRoom: Number(p.livingRoom || 0),
            kitchen: Number(p.kitchen || 0),
            toilet: Number(p.toilet || 0),
            bathrooms: Number(p.bathrooms || 0),
            area: Number(p.area || 0),
            estimatedArea: Number(p.estimatedArea || 0),
            visualCondition: p.visualCondition || null,
            floor: p.floor || null,
            fokontany: c?.fokontany || null,
            commune: c?.commune || null,
            district: c?.district || null,
            lat:
              typeof p.coords?.lat === 'number'
                ? p.coords.lat
                : (c?.lat ?? null),
            lng:
              typeof p.coords?.lng === 'number'
                ? p.coords.lng
                : (c?.lng ?? null),
            features: f,
          });
        }

        const nextRentModel = new MarketPriceModel('rent');
        const nextSaleModel = new MarketPriceModel('sale');
        const rentSamples = nextRentModel.fit(samples);
        const saleSamples = nextSaleModel.fit(samples);

        this.rentModel = nextRentModel;
        this.saleModel = nextSaleModel;
        this.cityMetaCache = nextCityCache;
        this.lastRefreshedAt = Date.now();

        const durationMs = Date.now() - startedAt;
        this.logger.log(
          `MarketPriceEstimator trained on ${rentSamples} rent + ${saleSamples} sale listings (${nextCityCache.size} cities) in ${durationMs}ms`,
        );

        return { rentSamples, saleSamples, durationMs };
      } finally {
        this.inFlightRefresh = null;
      }
    })();

    return this.inFlightRefresh;
  }

  private async ensureFreshModel(): Promise<void> {
    const isStale =
      this.lastRefreshedAt === 0 ||
      Date.now() - this.lastRefreshedAt > this.CACHE_TTL_MS;

    if (!isStale) return;

    // If we already have a trained model, refresh in background so caller isn't delayed
    if (this.rentModel.isReady || this.saleModel.isReady) {
      void this.refreshModel().catch((err) => {
        this.logger.warn(
          `Background market price model refresh failed: ${err?.message || err}`,
        );
      });
      return;
    }

    // Cold start: wait for the initial load (with safety catch)
    try {
      await this.refreshModel();
    } catch (err: any) {
      this.logger.warn(
        `On-demand market price model load failed (falling back to static matrix): ${err?.message || err}`,
      );
    }
  }

  private async hydrateCityTarget(
    input: MarketPriceEstimateInput,
  ): Promise<MarketEstimateTarget> {
    if (
      (input.fokontany && input.commune) ||
      !input.cityId ||
      !Types.ObjectId.isValid(input.cityId)
    ) {
      return input;
    }

    let meta = this.cityMetaCache.get(String(input.cityId));
    if (!meta) {
      const cityDoc: any = await this.cityModel
        .findById(input.cityId, {
          fokontany: 1,
          commune: 1,
          district: 1,
          coords: 1,
        })
        .lean()
        .catch(() => null);
      if (cityDoc) {
        meta = {
          fokontany: cityDoc.fokontany || null,
          commune: cityDoc.commune || null,
          district: cityDoc.district || null,
          lat: typeof cityDoc.coords?.lat === 'number' ? cityDoc.coords.lat : null,
          lng: typeof cityDoc.coords?.lng === 'number' ? cityDoc.coords.lng : null,
        };
        this.cityMetaCache.set(String(input.cityId), meta);
      }
    }

    if (!meta) return input;
    return {
      ...input,
      fokontany: input.fokontany || meta.fokontany,
      commune: input.commune || meta.commune,
      district: input.district || meta.district,
      lat: input.lat ?? meta.lat,
      lng: input.lng ?? meta.lng,
    };
  }

  public async estimate(
    input: MarketPriceEstimateInput,
  ): Promise<MarketPriceEstimationResult> {
    await this.ensureFreshModel();
    const target = await this.hydrateCityTarget(input);
    return this.estimateSync(target);
  }

  public estimateSync(
    target: MarketEstimateTarget,
  ): MarketPriceEstimationResult {
    const txType: 'rent' | 'sale' = target.type === 'sale' ? 'sale' : 'rent';
    const model = txType === 'sale' ? this.saleModel : this.rentModel;
    return model.predict(target);
  }
}

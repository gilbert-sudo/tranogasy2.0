import {
  estimatePropertyArea,
  estimatePropertyPriceAriary,
  PriceEstimationResult,
} from '../fb-ingestion/fb-feature-analyzer.util';

export interface MarketTrainingSample {
  type: 'rent' | 'sale';
  houseType: string;
  amount: number;
  rooms: number;
  livingRoom: number;
  kitchen: number;
  toilet: number;
  bathrooms: number;
  area: number;
  estimatedArea: number;
  visualCondition: string | null;
  floor: string | null;
  fokontany: string | null;
  commune: string | null;
  district: string | null;
  lat: number | null;
  lng: number | null;
  features: Partial<Record<string, unknown>> | null;
}

export interface MarketEstimateTarget {
  type?: 'rent' | 'sale' | string | null;
  houseType?: string | null;
  fokontany?: string | null;
  commune?: string | null;
  district?: string | null;
  lat?: number | null;
  lng?: number | null;
  rooms?: number | null;
  livingRoom?: number | null;
  kitchen?: number | null;
  toilet?: number | null;
  bathrooms?: number | null;
  area?: number | null;
  estimatedArea?: number | null;
  floor?: string | null;
  features?: Partial<Record<string, unknown>> | null;
  visualCondition?: string | null;
  locationHints?: string[] | null;
  cityLabel?: string | null;
  rawText?: string | null;
  geminiEstimateAriary?: number | null;
}

export interface MarketPriceEstimationResult extends PriceEstimationResult {
  comparableCount: number;
  modelSource: 'database_hybrid' | 'static_fallback';
}

const BOOL_FEATURE_KEYS = [
  'furnishedProperty',
  'carAccess',
  'parkingSpaceAvailable',
  'garage',
  'motoAccess',
  'insideToilet',
  'insideBathroom',
  'waterFetchExternal',
  'waterPumpSupplyJirama',
  'waterPumpSupply',
  'electricityJirama',
  'electricityPower',
  'swimmingPool',
  'airConditionerAvailable',
  'hotWaterAvailable',
  'independentHouse',
  'balcony',
  'garden',
  'securitySystem',
  'kitchenFacilities',
  'placardKitchen',
  'openKitchen',
  'wifiAvailability',
  'solarPanels',
  'waterWellSupply',
  'roofTop',
  'bathtub',
  'surroundedByWalls',
  'courtyard',
  'bassin',
  'panoramicView',
] as const;

interface IndexedRecord {
  houseType: string;
  rooms: number;
  effArea: number;
  visualCondition: string;
  fok: string;
  comm: string;
  dist: string;
  lat: number | null;
  lng: number | null;
  furnished: boolean;
  hasCar: boolean;
  pool: boolean;
  outsideToilet: boolean;
  logY: number;
  hedonicLog: number;
}

function normStr(s?: string | null): string {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function haversineKm(
  lat1: number | null | undefined,
  lng1: number | null | undefined,
  lat2: number | null | undefined,
  lng2: number | null | undefined,
): number {
  if (
    lat1 === null ||
    lat1 === undefined ||
    lng1 === null ||
    lng1 === undefined ||
    lat2 === null ||
    lat2 === undefined ||
    lng2 === null ||
    lng2 === undefined
  ) {
    return 999;
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseFloorBucket(floor?: string | null): {
  isRdc: number;
  isUpper: number;
} {
  const s = normStr(floor);
  if (!s) return { isRdc: 0, isUpper: 0 };
  if (s.includes('rdc') || s.includes('rez') || s === '0') {
    return { isRdc: 1, isUpper: 0 };
  }
  if (/[1-9]|etage/.test(s)) {
    return { isRdc: 0, isUpper: 1 };
  }
  return { isRdc: 0, isUpper: 0 };
}

function roundMalagasyAmount(amount: number, type: 'rent' | 'sale'): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (type === 'sale') {
    if (amount < 20_000_000) return Math.round(amount / 500_000) * 500_000;
    return Math.round(amount / 1_000_000) * 1_000_000;
  }
  if (amount < 200_000) return Math.round(amount / 5_000) * 5_000;
  if (amount < 600_000) return Math.round(amount / 10_000) * 10_000;
  if (amount < 2_000_000) return Math.round(amount / 25_000) * 25_000;
  return Math.round(amount / 50_000) * 50_000;
}

function resolveEffectiveArea(sample: {
  houseType?: string | null;
  rooms?: number | null;
  livingRoom?: number | null;
  kitchen?: number | null;
  toilet?: number | null;
  bathrooms?: number | null;
  area?: number | null;
  estimatedArea?: number | null;
  features?: Partial<Record<string, unknown>> | null;
}): number {
  const explicitArea = Number(sample.area || 0);
  if (Number.isFinite(explicitArea) && explicitArea > 0) {
    return Math.max(12, Math.min(1000, explicitArea));
  }
  const estArea = Number(sample.estimatedArea || 0);
  if (Number.isFinite(estArea) && estArea > 0) {
    return Math.max(12, Math.min(1000, estArea));
  }
  return Math.max(
    12,
    Math.min(
      1000,
      estimatePropertyArea({
        houseType: sample.houseType,
        rooms: sample.rooms,
        livingRoom: sample.livingRoom,
        kitchen: sample.kitchen,
        toilet: sample.toilet,
        bathrooms: sample.bathrooms,
        features: sample.features,
      }),
    ),
  );
}

function extractFeatureVector(sample: {
  houseType?: string | null;
  rooms?: number | null;
  livingRoom?: number | null;
  kitchen?: number | null;
  toilet?: number | null;
  bathrooms?: number | null;
  area?: number | null;
  estimatedArea?: number | null;
  visualCondition?: string | null;
  floor?: string | null;
  features?: Partial<Record<string, unknown>> | null;
}): number[] {
  const ht = String(sample.houseType || 'maison').toLowerCase();
  const rooms = Math.max(0, Math.min(12, Number(sample.rooms || 0)));
  const living = Math.max(0, Math.min(4, Number(sample.livingRoom || 0)));
  const kitchen = Math.max(0, Math.min(3, Number(sample.kitchen || 0)));
  const bath = Math.max(0, Math.min(6, Number(sample.bathrooms || 0)));
  const toilet = Math.max(0, Math.min(6, Number(sample.toilet || 0)));
  const hasArea = Number(sample.area || 0) > 0 ? 1 : 0;
  const effArea = resolveEffectiveArea(sample);
  const logArea = Math.log(effArea);
  const logRooms = Math.log(rooms + 1);
  const vc = sample.visualCondition || 'average';
  const f = sample.features || {};
  const fl = parseFloorBucket(sample.floor);

  const isAppart = ht === 'appartement' ? 1 : 0;
  const isVilla = ht === 'villa' ? 1 : 0;
  const isTsena = ht === 'tsena' ? 1 : 0;
  const isBureau = ht === 'bureau' ? 1 : 0;
  const isComm = isTsena || isBureau ? 1 : 0;
  const isStudio = !isComm && rooms <= 1 && living === 0 ? 1 : 0;
  const hasCar =
    f.carAccess || f.parkingSpaceAvailable || f.garage ? 1 : 0;

  const vec: number[] = [
    1, // intercept
    isAppart,
    isVilla,
    isTsena,
    isBureau,
    isStudio,
    rooms,
    logRooms,
    living,
    kitchen,
    bath,
    toilet,
    logArea,
    hasArea,
    isComm * logArea,
    isVilla * logRooms,
    isAppart * logRooms,
    hasCar * logRooms,
    (f.furnishedProperty ? 1 : 0) * logRooms,
    fl.isRdc,
    fl.isUpper,
    vc === 'new_or_modern' ? 1 : 0,
    vc === 'good' ? 1 : 0,
    vc === 'basic_or_worn' ? 1 : 0,
  ];

  for (const key of BOOL_FEATURE_KEYS) {
    vec.push(f[key] === true ? 1 : 0);
  }
  vec.push(f.insideToilet === false ? 1 : 0);
  vec.push(f.insideBathroom === false ? 1 : 0);
  return vec;
}

function solveWeightedRidge(
  X: number[][],
  y: number[],
  sampleWeights: Float64Array,
  lambda: number,
): Float64Array {
  const n = X.length;
  const p = X[0].length;
  const A = Array.from({ length: p }, () => new Float64Array(p));
  const b = new Float64Array(p);

  for (let i = 0; i < n; i++) {
    const xi = X[i];
    const yi = y[i];
    const sw = sampleWeights[i];
    for (let j = 0; j < p; j++) {
      const xij = xi[j];
      if (xij === 0) continue;
      const wxij = sw * xij;
      b[j] += wxij * yi;
      for (let k = j; k < p; k++) {
        A[j][k] += wxij * xi[k];
      }
    }
  }

  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) A[j][k] = A[k][j];
    if (j > 0) A[j][j] += lambda;
  }

  // Gaussian elimination with partial pivoting
  for (let i = 0; i < p; i++) {
    let maxRow = i;
    for (let k = i + 1; k < p; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [b[i], b[maxRow]] = [b[maxRow], b[i]];
    const pivot = Math.abs(A[i][i]) > 1e-12 ? A[i][i] : 1e-12;
    for (let k = i + 1; k < p; k++) {
      const factor = A[k][i] / pivot;
      for (let j = i; j < p; j++) A[k][j] -= factor * A[i][j];
      b[k] -= factor * b[i];
    }
  }

  const w = new Float64Array(p);
  for (let i = p - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < p; j++) sum -= A[i][j] * w[j];
    const diag = Math.abs(A[i][i]) > 1e-12 ? A[i][i] : 1e-12;
    w[i] = sum / diag;
  }
  return w;
}

function dot(w: Float64Array, x: number[]): number {
  let s = 0;
  for (let i = 0; i < w.length; i++) s += w[i] * x[i];
  return s;
}

function weightedQuantile(
  items: Array<{ val: number; w: number }>,
  q: number,
): number {
  if (!items.length) return 0;
  const sorted = [...items].sort((a, b) => a.val - b.val);
  const totalW = sorted.reduce((s, it) => s + it.w, 0);
  if (totalW <= 0) return sorted[Math.floor(sorted.length * q)].val;
  const target = totalW * q;
  let cum = 0;
  for (const it of sorted) {
    cum += it.w;
    if (cum >= target) return it.val;
  }
  return sorted[sorted.length - 1].val;
}

/**
 * Pure TypeScript, data-driven real estate valuation model.
 * Combines:
 * 1) Huber IRLS Log-Linear Ridge Regression (hedonic pricing of houseType, rooms, area, condition, amenities)
 * 2) Empirical Bayes Hierarchical Location Effects (district -> commune -> fokontany)
 * 3) Hedonic-Adjusted Weighted K-Nearest Comparables (micro-neighborhood appraisal adjustment)
 */
export class MarketPriceModel {
  private readonly txType: 'rent' | 'sale';
  private weights: Float64Array | null = null;
  private fokEff = new Map<string, number>();
  private commEff = new Map<string, number>();
  private distEff = new Map<string, number>();
  private records: IndexedRecord[] = [];
  private trainedSampleCount = 0;

  constructor(txType: 'rent' | 'sale') {
    this.txType = txType;
  }

  public get sampleCount(): number {
    return this.trainedSampleCount;
  }

  public get isReady(): boolean {
    return this.weights !== null && this.trainedSampleCount >= 25;
  }

  public fit(samples: MarketTrainingSample[]): number {
    const minValid = this.txType === 'sale' ? 5_000_000 : 40_000;
    const maxValid = this.txType === 'sale' ? 5_000_000_000 : 30_000_000;

    const clean = samples.filter(
      (s) =>
        s.type === this.txType &&
        Number.isFinite(s.amount) &&
        s.amount >= minValid &&
        s.amount <= maxValid,
    );

    if (clean.length < 25) {
      this.weights = null;
      this.records = [];
      this.trainedSampleCount = clean.length;
      return clean.length;
    }

    const X = clean.map((s) => extractFeatureVector(s));
    const y = clean.map((s) => Math.log(s.amount));
    const sw = new Float64Array(clean.length).fill(1);

    const lambda = this.txType === 'sale' ? 18.0 : 12.0;
    const kDist = 6;
    const kComm = 5;
    const kFok = 4;
    const huberDelta = 0.45;

    let w = solveWeightedRidge(X, y, sw, lambda);
    let distEff = new Map<string, number>();
    let commEff = new Map<string, number>();
    let fokEff = new Map<string, number>();

    const lookupLoc = (
      fok: string,
      comm: string,
      dist: string,
      fMap: Map<string, number>,
      cMap: Map<string, number>,
      dMap: Map<string, number>,
    ): number => {
      if (fok && fMap.has(fok)) return fMap.get(fok)!;
      if (comm && cMap.has(comm)) return cMap.get(comm)!;
      if (dist && dMap.has(dist)) return dMap.get(dist)!;
      return 0;
    };

    const normLocs = clean.map((s) => ({
      fok: normStr(s.fokontany),
      comm: normStr(s.commune),
      dist: normStr(s.district),
    }));

    // 5 iterations of backfitting (Huber IRLS Ridge + Empirical Bayes hierarchical location effects)
    for (let iter = 0; iter < 5; iter++) {
      const dSum = new Map<string, number>();
      const dW = new Map<string, number>();
      const cSum = new Map<string, number>();
      const cW = new Map<string, number>();
      const cPar = new Map<string, string>();
      const fSum = new Map<string, number>();
      const fW = new Map<string, number>();
      const fPar = new Map<string, string>();

      for (let i = 0; i < clean.length; i++) {
        const { fok, comm, dist } = normLocs[i];
        const locPrev =
          iter === 0 ? 0 : lookupLoc(fok, comm, dist, fokEff, commEff, distEff);
        const totalRes = y[i] - (dot(w, X[i]) + locPrev);

        if (iter >= 1) {
          const absR = Math.abs(totalRes);
          sw[i] = absR <= huberDelta ? 1.0 : huberDelta / absR;
        }

        const res = y[i] - dot(w, X[i]);
        const wi = sw[i];
        if (dist) {
          dSum.set(dist, (dSum.get(dist) || 0) + wi * res);
          dW.set(dist, (dW.get(dist) || 0) + wi);
        }
        if (comm) {
          cSum.set(comm, (cSum.get(comm) || 0) + wi * res);
          cW.set(comm, (cW.get(comm) || 0) + wi);
          if (dist) cPar.set(comm, dist);
        }
        if (fok) {
          fSum.set(fok, (fSum.get(fok) || 0) + wi * res);
          fW.set(fok, (fW.get(fok) || 0) + wi);
          if (comm) fPar.set(fok, comm);
        }
      }

      distEff = new Map();
      for (const [d, s] of dSum) {
        distEff.set(d, s / ((dW.get(d) || 0) + kDist));
      }

      commEff = new Map();
      for (const [c, s] of cSum) {
        const parent = distEff.get(cPar.get(c) || '') || 0;
        commEff.set(c, (s + kComm * parent) / ((cW.get(c) || 0) + kComm));
      }

      fokEff = new Map();
      for (const [f, s] of fSum) {
        const parent = commEff.get(fPar.get(f) || '') || 0;
        fokEff.set(f, (s + kFok * parent) / ((fW.get(f) || 0) + kFok));
      }

      const yAdj = clean.map((_, i) => {
        const { fok, comm, dist } = normLocs[i];
        return y[i] - lookupLoc(fok, comm, dist, fokEff, commEff, distEff);
      });
      w = solveWeightedRidge(X, yAdj, sw, lambda);
    }

    this.weights = w;
    this.fokEff = fokEff;
    this.commEff = commEff;
    this.distEff = distEff;
    this.trainedSampleCount = clean.length;

    this.records = clean.map((s, i) => {
      const { fok, comm, dist } = normLocs[i];
      const f = s.features || {};
      return {
        houseType: String(s.houseType || 'maison').toLowerCase(),
        rooms: Math.max(0, Number(s.rooms || 0)),
        effArea: resolveEffectiveArea(s),
        visualCondition: s.visualCondition || 'average',
        fok,
        comm,
        dist,
        lat: s.lat,
        lng: s.lng,
        furnished: Boolean(f.furnishedProperty),
        hasCar: Boolean(
          f.carAccess || f.parkingSpaceAvailable || f.garage,
        ),
        pool: Boolean(f.swimmingPool),
        outsideToilet: f.insideToilet === false,
        logY: y[i],
        hedonicLog:
          dot(w, X[i]) + lookupLoc(fok, comm, dist, fokEff, commEff, distEff),
      };
    });

    return clean.length;
  }

  public predict(target: MarketEstimateTarget): MarketPriceEstimationResult {
    if (!this.isReady || !this.weights) {
      const fallback = estimatePropertyPriceAriary({
        ...target,
        type: this.txType,
      });
      return {
        ...fallback,
        comparableCount: 0,
        modelSource: 'static_fallback',
      };
    }

    const x = extractFeatureVector(target);
    const tFok = normStr(target.fokontany);
    const tComm = normStr(target.commune);
    const tDist = normStr(target.district);

    let locEffect = 0;
    let knownLocation = false;
    if (tFok && this.fokEff.has(tFok)) {
      locEffect = this.fokEff.get(tFok)!;
      knownLocation = true;
    } else if (tComm && this.commEff.has(tComm)) {
      locEffect = this.commEff.get(tComm)!;
      knownLocation = true;
    } else if (tDist && this.distEff.has(tDist)) {
      locEffect = this.distEff.get(tDist)!;
      knownLocation = true;
    }

    const hedonicLog = dot(this.weights, x) + locEffect;

    // Hedonic-Adjusted Weighted KNN Comparables
    const tHt = String(target.houseType || 'maison').toLowerCase();
    const tRooms = Math.max(0, Number(target.rooms || 0));
    const tArea = resolveEffectiveArea(target);
    const tFeat = target.features || {};
    const tFurnished = Boolean(tFeat.furnishedProperty);
    const tHasCar = Boolean(
      tFeat.carAccess || tFeat.parkingSpaceAvailable || tFeat.garage,
    );
    const tPool = Boolean(tFeat.swimmingPool);
    const tOutsideToilet = tFeat.insideToilet === false;
    const tVc = target.visualCondition || 'average';

    const scored: Array<{ val: number; w: number }> = [];
    for (const rec of this.records) {
      let htScore = 0;
      if (rec.houseType === tHt) {
        htScore = 1.0;
      } else if (
        (tHt === 'appartement' && rec.houseType === 'maison') ||
        (tHt === 'maison' && rec.houseType === 'appartement')
      ) {
        htScore = 0.55;
      } else if (
        (tHt === 'villa' && rec.houseType === 'maison') ||
        (tHt === 'maison' && rec.houseType === 'villa')
      ) {
        htScore = 0.35;
      } else if (
        (tHt === 'tsena' && rec.houseType === 'bureau') ||
        (tHt === 'bureau' && rec.houseType === 'tsena')
      ) {
        htScore = 0.4;
      } else {
        continue;
      }

      let geoScore = 0.08;
      if (tFok && rec.fok === tFok) {
        geoScore = 1.0;
      } else if (tComm && rec.comm === tComm) {
        geoScore = 0.55;
      } else if (target.lat != null && rec.lat != null) {
        const km = haversineKm(target.lat, target.lng, rec.lat, rec.lng);
        if (km <= 1.0) geoScore = 0.75;
        else if (km <= 2.5) geoScore = 0.45;
        else if (km <= 5.0) geoScore = 0.25;
        else if (tDist && rec.dist === tDist) geoScore = 0.18;
      } else if (tDist && rec.dist === tDist) {
        geoScore = 0.18;
      }

      if (geoScore < 0.15 && this.records.length > 200) continue;

      const roomDiff = Math.abs(tRooms - rec.rooms);
      const roomScore = Math.exp(-0.45 * roomDiff);
      const areaRatio = Math.abs(Math.log(tArea / rec.effArea));
      const areaScore = Math.exp(-0.85 * areaRatio);

      let featPenalty = 0;
      if (tFurnished !== rec.furnished) featPenalty += 0.35;
      if (tHasCar !== rec.hasCar) featPenalty += 0.2;
      if (tPool !== rec.pool) featPenalty += 0.35;
      if (tOutsideToilet !== rec.outsideToilet) featPenalty += 0.25;
      if (tVc !== rec.visualCondition) featPenalty += 0.15;
      const featScore = Math.exp(-featPenalty);

      const w = htScore * geoScore * roomScore * areaScore * featScore;
      if (w > 0.05) {
        const adjLog = rec.logY + (hedonicLog - rec.hedonicLog);
        scored.push({ val: adjLog, w });
      }
    }

    scored.sort((a, b) => b.w - a.w);
    const topK = scored.slice(0, 20);
    const totalW = topK.reduce((s, it) => s + it.w, 0);

    let finalLog = hedonicLog;
    if (topK.length >= 2 && totalW > 0.4) {
      const knnLog = weightedQuantile(topK, 0.5);
      const alpha = Math.min(0.6, totalW / (totalW + 2.8));
      finalLog = alpha * knnLog + (1 - alpha) * hedonicLog;
    }

    // Optional light Gemini signal ONLY when comparables are sparse and Gemini is plausible
    const geminiEst =
      typeof target.geminiEstimateAriary === 'number' &&
      Number.isFinite(target.geminiEstimateAriary) &&
      target.geminiEstimateAriary > 0
        ? target.geminiEstimateAriary
        : null;
    if (geminiEst !== null && topK.length < 4) {
      const dbEst = Math.exp(finalLog);
      if (geminiEst >= dbEst * 0.45 && geminiEst <= dbEst * 2.2) {
        const geminiWeight = topK.length === 0 ? 0.25 : 0.15;
        finalLog =
          (1 - geminiWeight) * finalLog + geminiWeight * Math.log(geminiEst);
      }
    }

    const rawAmount = Math.exp(finalLog);
    const minFloor = this.txType === 'sale' ? 15_000_000 : 50_000;
    const maxCap = this.txType === 'sale' ? 4_000_000_000 : 25_000_000;
    const clampedAmount = Math.max(minFloor, Math.min(maxCap, rawAmount));
    const estimatedAmount = Math.max(
      minFloor,
      roundMalagasyAmount(clampedAmount, this.txType),
    );

    // Empirical prediction interval from weighted comparable spread
    let lowMult = 0.85;
    let highMult = 1.15;
    if (topK.length >= 5) {
      const q25 = weightedQuantile(topK, 0.25);
      const q75 = weightedQuantile(topK, 0.75);
      const halfSpread = Math.max(0.12, Math.min(0.25, (q75 - q25) * 0.5));
      lowMult = Math.exp(-halfSpread);
      highMult = Math.exp(halfSpread);
    }

    const estimatedMin = Math.max(
      minFloor,
      roundMalagasyAmount(estimatedAmount * lowMult, this.txType),
    );
    const estimatedMax = Math.max(
      estimatedMin,
      roundMalagasyAmount(estimatedAmount * highMult, this.txType),
    );

    let confidence: 'high' | 'medium' | 'low' = 'low';
    if (topK.length >= 5 && totalW >= 3.0) {
      confidence = 'high';
    } else if ((topK.length >= 2 && totalW >= 0.9) || knownLocation) {
      confidence = 'medium';
    }

    const tier: PriceEstimationResult['tier'] =
      locEffect >= 0.35
        ? 'tier1_premium'
        : locEffect >= 0.1
        ? 'tier2_upper_mid'
        : locEffect <= -0.18
        ? 'tier4_popular'
        : 'tier3_accessible';

    return {
      estimatedAmount,
      estimatedMin,
      estimatedMax,
      minAmount: estimatedMin,
      maxAmount: estimatedMax,
      tier,
      confidence,
      comparableCount: topK.length,
      modelSource: 'database_hybrid',
    };
  }
}

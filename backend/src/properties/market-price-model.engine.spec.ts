import {
  MarketPriceModel,
  MarketTrainingSample,
} from './market-price-model.engine';

function makeSample(
  overrides: Partial<MarketTrainingSample>,
): MarketTrainingSample {
  return {
    type: 'rent',
    houseType: 'appartement',
    amount: 450_000,
    rooms: 2,
    livingRoom: 1,
    kitchen: 1,
    toilet: 1,
    bathrooms: 1,
    area: 55,
    estimatedArea: 55,
    visualCondition: 'good',
    floor: '1er étage',
    fokontany: 'analamahitsy',
    commune: 'antananarivo 5e',
    district: 'antananarivo renivohitra',
    lat: -18.875,
    lng: 47.545,
    features: {
      insideToilet: true,
      insideBathroom: true,
      electricityJirama: true,
      waterPumpSupplyJirama: true,
      carAccess: true,
    },
    ...overrides,
  };
}

describe('MarketPriceModel', () => {
  it('falls back to static estimator when fewer than 25 samples are provided', () => {
    const model = new MarketPriceModel('rent');
    model.fit([makeSample({ amount: 500_000 })]);

    expect(model.isReady).toBe(false);
    const result = model.predict({
      type: 'rent',
      houseType: 'appartement',
      rooms: 2,
      livingRoom: 1,
      fokontany: 'analamahitsy',
    });

    expect(result.modelSource).toBe('static_fallback');
    expect(result.estimatedAmount).toBeGreaterThan(100_000);
  });

  it('learns room, location, and amenity pricing accurately from DB samples and resists outliers', () => {
    const samples: MarketTrainingSample[] = [];
    // Generate 80 realistic synthetic listings across two neighborhoods & room counts
    for (let i = 0; i < 40; i++) {
      const rooms = (i % 3) + 1; // 1, 2, 3 rooms
      const furnished = i % 4 === 0;
      const base =
        rooms === 1 ? 260_000 : rooms === 2 ? 520_000 : 950_000;
      const amount = Math.round(base * (furnished ? 1.35 : 1.0));
      samples.push(
        makeSample({
          rooms,
          area: rooms * 25,
          estimatedArea: rooms * 25,
          amount,
          fokontany: 'analamahitsy',
          commune: 'antananarivo 5e',
          features: {
            insideToilet: true,
            insideBathroom: true,
            carAccess: true,
            furnishedProperty: furnished,
          },
        }),
      );
    }

    // Premium neighborhood (Ivandry: ~1.9x)
    for (let i = 0; i < 40; i++) {
      const rooms = (i % 3) + 1;
      const base =
        rooms === 1 ? 500_000 : rooms === 2 ? 1_000_000 : 1_800_000;
      samples.push(
        makeSample({
          rooms,
          area: rooms * 30,
          estimatedArea: rooms * 30,
          amount: base,
          fokontany: 'ivandry',
          commune: 'antananarivo 5e',
          lat: -18.862,
          lng: 47.526,
          features: {
            insideToilet: true,
            insideBathroom: true,
            carAccess: true,
          },
        }),
      );
    }

    // Inject extreme typos / outliers to verify Huber IRLS robustness
    samples.push(makeSample({ rooms: 2, amount: 45_000, fokontany: 'analamahitsy' }));
    samples.push(makeSample({ rooms: 2, amount: 25_000_000, fokontany: 'analamahitsy' }));

    const model = new MarketPriceModel('rent');
    const fitted = model.fit(samples);
    expect(fitted).toBe(82);
    expect(model.isReady).toBe(true);

    const analamahitsy2R = model.predict({
      type: 'rent',
      houseType: 'appartement',
      rooms: 2,
      livingRoom: 1,
      area: 50,
      fokontany: 'analamahitsy',
      commune: 'antananarivo 5e',
      district: 'antananarivo renivohitra',
      features: { insideToilet: true, insideBathroom: true, carAccess: true },
    });

    const ivandry2R = model.predict({
      type: 'rent',
      houseType: 'appartement',
      rooms: 2,
      livingRoom: 1,
      area: 60,
      fokontany: 'ivandry',
      commune: 'antananarivo 5e',
      district: 'antananarivo renivohitra',
      features: { insideToilet: true, insideBathroom: true, carAccess: true },
    });

    expect(analamahitsy2R.modelSource).toBe('database_hybrid');
    expect(analamahitsy2R.confidence).toBe('high');
    expect(analamahitsy2R.estimatedAmount).toBeGreaterThanOrEqual(450_000);
    expect(analamahitsy2R.estimatedAmount).toBeLessThanOrEqual(600_000);

    expect(ivandry2R.estimatedAmount).toBeGreaterThanOrEqual(850_000);
    expect(ivandry2R.estimatedAmount).toBeLessThanOrEqual(1_150_000);
    expect(ivandry2R.estimatedAmount).toBeGreaterThan(analamahitsy2R.estimatedAmount * 1.5);
    expect(analamahitsy2R.minAmount).toBeLessThan(analamahitsy2R.estimatedAmount);
    expect(analamahitsy2R.maxAmount).toBeGreaterThan(analamahitsy2R.estimatedAmount);
  });
});

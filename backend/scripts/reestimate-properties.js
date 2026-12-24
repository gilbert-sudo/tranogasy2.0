/**
 * Re-estimates all existing properties in MongoDB that have `isPriceEstimated: true`
 * (and no explicit rent/price) using the new data-driven MarketPriceModel trained on
 * all explicit-priced listings in the database.
 *
 * Usage:
 *   node scripts/reestimate-properties.js           # Dry-run (preview changes only)
 *   node scripts/reestimate-properties.js --apply   # Write updated estimates to MongoDB
 */
const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { MarketPriceModel } = require('../dist/properties/market-price-model.engine');

async function main() {
  const apply = process.argv.includes('--apply');
  if (!process.env.DATABASE_URI) {
    throw new Error('DATABASE_URI is missing in .env');
  }

  console.log(`Connecting to MongoDB (${apply ? 'APPLY MODE' : 'DRY-RUN MODE'})...`);
  await mongoose.connect(process.env.DATABASE_URI, { serverSelectionTimeoutMS: 20000 });
  const db = mongoose.connection.db;

  // 1. Load all explicit-priced listings for training
  const trainProps = await db
    .collection('properties')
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
        projection: {
          type: 1, houseType: 1, price: 1, rent: 1,
          rooms: 1, livingRoom: 1, kitchen: 1, toilet: 1, bathrooms: 1,
          area: 1, estimatedArea: 1, city: 1, features: 1,
          visualCondition: 1, coords: 1, floor: 1,
        },
      },
    )
    .toArray();

  // 2. Load all estimated listings to re-estimate
  const estProps = await db
    .collection('properties')
    .find(
      {
        $or: [
          { isPriceEstimated: true },
          { type: 'rent', $or: [{ rent: null }, { rent: 0 }, { rent: { $exists: false } }] },
          { type: 'sale', $or: [{ price: null }, { price: 0 }, { price: { $exists: false } }] },
        ],
      },
      {
        projection: {
          title: 1, type: 1, houseType: 1, price: 1, rent: 1,
          isPriceEstimated: 1, estimatedPrice: 1, estimatedRent: 1,
          rooms: 1, livingRoom: 1, kitchen: 1, toilet: 1, bathrooms: 1,
          area: 1, estimatedArea: 1, city: 1, features: 1,
          visualCondition: 1, coords: 1, floor: 1,
        },
      },
    )
    .toArray();

  const cityIds = [...new Set([...trainProps, ...estProps].map((p) => p.city).filter(Boolean))];
  const featIds = [...new Set([...trainProps, ...estProps].map((p) => p.features).filter(Boolean))];

  const [cities, features] = await Promise.all([
    db.collection('cities').find({ _id: { $in: cityIds } }, { projection: { fokontany: 1, commune: 1, district: 1, coords: 1 } }).toArray(),
    db.collection('features').find({ _id: { $in: featIds } }).toArray(),
  ]);

  const cityMap = new Map(cities.map((c) => [String(c._id), c]));
  const featMap = new Map(features.map((f) => [String(f._id), f]));

  const samples = trainProps.map((p) => {
    const txType = p.type === 'sale' ? 'sale' : 'rent';
    const c = p.city ? cityMap.get(String(p.city)) : null;
    const f = p.features ? featMap.get(String(p.features)) : null;
    return {
      type: txType,
      houseType: String(p.houseType || 'maison').toLowerCase(),
      amount: txType === 'sale' ? Number(p.price) : Number(p.rent),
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
      lat: p.coords?.lat ?? c?.coords?.lat ?? null,
      lng: p.coords?.lng ?? c?.coords?.lng ?? null,
      features: f,
    };
  });

  const rentModel = new MarketPriceModel('rent');
  const saleModel = new MarketPriceModel('sale');
  const nRent = rentModel.fit(samples);
  const nSale = saleModel.fit(samples);
  console.log(`Trained MarketPriceModel on ${nRent} rent + ${nSale} sale real listings.`);

  const bulkOps = [];
  let previewCount = 0;

  for (const p of estProps) {
    const txType = p.type === 'sale' ? 'sale' : 'rent';
    const explicitAmt = txType === 'sale' ? Number(p.price || 0) : Number(p.rent || 0);
    if (explicitAmt > 0 && !p.isPriceEstimated) continue;

    const c = p.city ? cityMap.get(String(p.city)) : null;
    const f = p.features ? featMap.get(String(p.features)) : null;
    const model = txType === 'sale' ? saleModel : rentModel;

    const est = model.predict({
      type: txType,
      houseType: p.houseType,
      fokontany: c?.fokontany || null,
      commune: c?.commune || null,
      district: c?.district || null,
      lat: p.coords?.lat ?? c?.coords?.lat ?? null,
      lng: p.coords?.lng ?? c?.coords?.lng ?? null,
      rooms: p.rooms,
      livingRoom: p.livingRoom,
      kitchen: p.kitchen,
      toilet: p.toilet,
      bathrooms: p.bathrooms,
      area: p.area,
      estimatedArea: p.estimatedArea,
      floor: p.floor || null,
      features: f,
      visualCondition: p.visualCondition || null,
    });

    const oldEst = txType === 'sale' ? p.estimatedPrice : p.estimatedRent;
    if (previewCount < 15) {
      previewCount++;
      console.log(
        `  [${txType}:${p.houseType}] ${(p.title || '').slice(0, 34).padEnd(34)} (${(c?.fokontany || '?').slice(0, 16).padEnd(16)}) | old=${String(oldEst || 0).padStart(11)} -> new=${String(est.estimatedAmount).padStart(11)} Ar (${est.confidence}, k=${est.comparableCount})`,
      );
    }

    const updateFields = {
      isPriceEstimated: true,
      estimatedPriceMin: est.minAmount,
      estimatedPriceMax: est.maxAmount,
      estimatedPriceConfidence: est.confidence,
    };
    if (txType === 'sale') {
      updateFields.estimatedPrice = est.estimatedAmount;
    } else {
      updateFields.estimatedRent = est.estimatedAmount;
    }

    bulkOps.push({
      updateOne: {
        filter: { _id: p._id },
        update: { $set: updateFields },
      },
    });
  }

  console.log(`\nTotal estimated properties to update: ${bulkOps.length}`);
  if (apply && bulkOps.length > 0) {
    const res = await db.collection('properties').bulkWrite(bulkOps, { ordered: false });
    console.log(`Updated ${res.modifiedCount} properties in MongoDB.`);
  } else {
    console.log('Dry-run complete. Re-run with --apply to write updates to MongoDB.');
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

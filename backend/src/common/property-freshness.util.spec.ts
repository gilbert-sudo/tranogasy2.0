import {
  MS_PER_DAY,
  RENT_FRESHNESS_DAYS,
  SALE_FRESHNESS_DAYS,
  buildPublicActivePropertyConditions,
  computePropertyExpiresAt,
  isPropertyTimeExpired,
  isPropertyUnavailableOrExpired,
} from './property-freshness.util';

describe('property-freshness.util', () => {
  const now = new Date('2026-12-12T12:00:00.000Z');
  const nowMs = now.getTime();

  it('computes 30 days expiry for rent and 60 days expiry for sale', () => {
    const rentExp = computePropertyExpiresAt('rent', now);
    const saleExp = computePropertyExpiresAt('sale', now);

    expect(rentExp.getTime() - nowMs).toBe(RENT_FRESHNESS_DAYS * MS_PER_DAY);
    expect(saleExp.getTime() - nowMs).toBe(SALE_FRESHNESS_DAYS * MS_PER_DAY);
  });

  it('correctly flags expired vs fresh rentals and sales', () => {
    const rent29d = { type: 'rent', created_at: new Date(nowMs - 29 * MS_PER_DAY) };
    const rent31d = { type: 'rent', created_at: new Date(nowMs - 31 * MS_PER_DAY) };
    const sale45d = { type: 'sale', created_at: new Date(nowMs - 45 * MS_PER_DAY) };
    const sale61d = { type: 'sale', created_at: new Date(nowMs - 61 * MS_PER_DAY) };

    expect(isPropertyTimeExpired(rent29d, nowMs)).toBe(false);
    expect(isPropertyTimeExpired(rent31d, nowMs)).toBe(true);
    expect(isPropertyTimeExpired(sale45d, nowMs)).toBe(false);
    expect(isPropertyTimeExpired(sale61d, nowMs)).toBe(true);
  });

  it('honors explicit renewed expiresAt over historical created_at', () => {
    const renewedRent = {
      type: 'rent',
      created_at: new Date(nowMs - 90 * MS_PER_DAY),
      expiresAt: new Date(nowMs + 10 * MS_PER_DAY),
      status: 'available',
    };
    expect(isPropertyTimeExpired(renewedRent, nowMs)).toBe(false);
    expect(isPropertyUnavailableOrExpired(renewedRent, nowMs)).toBe(false);
  });

  it('marks inactive statuses as unavailable even if within freshness window', () => {
    const occupated = {
      type: 'rent',
      created_at: new Date(nowMs - 2 * MS_PER_DAY),
      status: 'occupated',
    };
    expect(isPropertyTimeExpired(occupated, nowMs)).toBe(false);
    expect(isPropertyUnavailableOrExpired(occupated, nowMs)).toBe(true);
  });

  it('builds strict indexed conditions when backfill is completed', () => {
    const conditions = buildPublicActivePropertyConditions({
      now,
      market: 'antananarivo',
      useIndexedFieldsOnly: true,
    });
    expect(conditions).toEqual([
      { status: { $nin: ['canceled', 'unavailable', 'occupated'] } },
      { market: 'antananarivo' },
      { expiresAt: { $gt: now } },
    ]);
  });
});

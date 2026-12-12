import {
  DEFAULT_MARKET_SLUG,
  getEnabledMarketSlugs,
  isCityInEnabledMarket,
  resolveActiveMarketSlug,
  resolveMarketSlugForCity,
} from './markets.config';

describe('markets.config', () => {
  it('enables only Antananarivo by default', () => {
    expect(DEFAULT_MARKET_SLUG).toBe('antananarivo');
    expect(getEnabledMarketSlugs()).toEqual(['antananarivo']);
  });

  it('maps all 4 Grand Antananarivo districts to antananarivo', () => {
    const grandTanaCities = [
      { region: 'Analamanga', district: 'Antananarivo Renivohitra', commune: '5ème Arrondissement' },
      { region: 'Analamanga', district: 'Antananarivo Atsimondrano', commune: 'Tanjombato' },
      { region: 'Analamanga', district: 'Antananarivo Avaradrano', commune: 'Alasora' },
      { region: 'Analamanga', district: 'Ambohidratrimo', commune: 'Talatamaty' },
      { region: 'analamanga', district: 'antananarivo-renivohitra', commune: '1er Arrondissement' },
    ];

    for (const city of grandTanaCities) {
      expect(resolveMarketSlugForCity(city)).toBe('antananarivo');
      expect(isCityInEnabledMarket(city)).toBe(true);
    }
  });

  it('excludes outer rural Analamanga districts and other provinces from antananarivo', () => {
    const manjakandriana = { region: 'Analamanga', district: 'Manjakandriana' };
    expect(resolveMarketSlugForCity(manjakandriana)).toBe('other');
    expect(isCityInEnabledMarket(manjakandriana)).toBe(false);

    const toamasina = { region: 'Atsinanana', district: 'Toamasina I' };
    expect(resolveMarketSlugForCity(toamasina)).toBe('toamasina');
    expect(isCityInEnabledMarket(toamasina)).toBe(false);

    const nosyBe = { region: 'Diana', district: 'Nosy Be' };
    expect(resolveMarketSlugForCity(nosyBe)).toBe('nosy-be');
    expect(isCityInEnabledMarket(nosyBe)).toBe(false);
  });

  it('falls back to antananarivo when requesting disabled or unknown markets', () => {
    expect(resolveActiveMarketSlug('Antananarivo, Madagascar')).toBe('antananarivo');
    expect(resolveActiveMarketSlug('toamasina')).toBe('antananarivo');
    expect(resolveActiveMarketSlug('unknown-city')).toBe('antananarivo');
    expect(resolveActiveMarketSlug(undefined)).toBe('antananarivo');
  });
});

import { cache } from 'react';
import type { MapIndexPayload } from '@/lib/mapCatalogCache';
import { DEFAULT_MARKET_SLUG } from '@/lib/markets';
import {
  HOUSE_TYPE_VALUES,
  HouseType,
  getHouseTypeLabel,
  normalizeHouseType,
  stripAccentsLower,
} from '@/lib/propertyTypes';

export const SITE_URL = 'https://www.tranogasy.mg';
export const SITE_NAME = 'TranoGasy';
export const SITE_LOCALE = 'fr_MG';

const SERVER_API_BASE = (
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'https://api.tranogasy.mg/api'
).replace(/\/$/, '');

const IS_STATIC_MOBILE_EXPORT = process.env.CAP_STATIC_EXPORT === '1';

export type SeoTransaction = 'location' | 'vente';

export interface SeoLocationDef {
  slug: string;
  name: string;
  query: string;
  parentCity: string;
  region: string;
  zoneLabel: string;
  malagasyNote: string;
  highlights: string[];
  nearbySlugs: string[];
  priority: number;
}

export interface SeoPropertySummary {
  _id: string;
  title: string;
  description?: string;
  type: 'rent' | 'sale' | string;
  houseType?: string;
  floor?: string | null;
  price?: number | null;
  rent?: number | null;
  isPriceEstimated?: boolean;
  estimatedPrice?: number | null;
  estimatedRent?: number | null;
  estimatedPriceMin?: number | null;
  estimatedPriceMax?: number | null;
  rooms?: number;
  livingRoom?: number;
  kitchen?: number;
  bathrooms?: number;
  toilet?: number;
  area?: number;
  propertyNumber?: string;
  images?: Array<string | { src?: string }>;
  features?: Record<string, boolean>;
  coords?: { lat?: number; lng?: number } | null;
  city?: {
    _id?: string;
    fokontany?: string;
    commune?: string;
    district?: string;
    region?: string;
    province?: string;
    coords?: { lat?: number; lng?: number };
  } | null;
  owner?: {
    _id?: string;
    username?: string;
    avatar?: string | null;
    role?: string;
  } | null;
  sources?: {
    username?: string | null;
    avatar?: string | null;
  } | null;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SeoSitemapItem {
  _id: string;
  updated_at?: string;
  created_at?: string;
  image?: string | null;
  type?: string;
  houseType?: string;
}

export interface SeoPopularCity {
  _id: string;
  fokontany?: string;
  commune?: string;
  district?: string;
  region?: string;
  province?: string;
  stats?: {
    propertyCount?: number;
    averageRent?: number | null;
    averagePrice?: number | null;
  };
}

/**
 * High-intent Madagascar cities & Antananarivo neighborhoods (fokontany / communes)
 * mapped to clean canonical slugs for programmatic local SEO.
 */
export const SEO_LOCATIONS: readonly SeoLocationDef[] = [
  {
    slug: 'antananarivo',
    name: 'Antananarivo',
    query: 'antananarivo',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Capitale de Madagascar (Tana)',
    malagasyNote: 'trano ahofa sy amidy eto Antananarivo',
    highlights: [
      'Plus grand choix de maisons, appartements, studios, villas et locaux commerciaux',
      'Quartiers résidentiels prisés (Ivandry, Ambatobe, Ambohibao) et accessibles (Ambohipo, Itaosy, 67ha)',
      'Proximité des pôles économiques, universités, écoles internationales et axes majeurs',
    ],
    nearbySlugs: ['ivandry', 'ambohipo', 'itaosy', '67ha', 'ambatobe', 'ankorondrano', 'analamahitsy', 'ambohibao'],
    priority: 100,
  },
  {
    slug: 'ambohipo',
    name: 'Ambohipo',
    query: 'ambohipo',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '2e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Ambohipo',
    highlights: [
      'Quartier dynamique et très recherché à proximité de l’Université d’Ankatso',
      'Large offre de studios, appartements T2/T3 et maisons familiales à loyer compétitif',
      'Accès direct aux commerces, transports en commun et rocade Est',
    ],
    nearbySlugs: ['ambolokandrina', 'tsiadana', 'mandroseza', 'ambatoroka', 'alasora', 'antananarivo'],
    priority: 96,
  },
  {
    slug: 'itaosy',
    name: 'Itaosy',
    query: 'itaosy',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Atsimondrano',
    malagasyNote: 'trano ahofa eny Itaosy',
    highlights: [
      'Quartier résidentiel en plein essor à l’ouest d’Antananarivo',
      'Excellente variété de maisons indépendantes avec cour, appartements et villas familiales',
      'Budgets attractifs avec accès rapide vers Ampitatafika, Anosibe et le centre-ville',
    ],
    nearbySlugs: ['ampitatafika', '67ha', 'namontana', 'andavamamba', 'antananarivo'],
    priority: 95,
  },
  {
    slug: '67ha',
    name: '67ha',
    query: '67ha',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '1er Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny 67ha',
    highlights: [
      'Emplacement central stratégique proche d’Analakely, Andraharo et de la gare routière',
      'Forte disponibilité d’appartements, studios, box commerciaux (tsena) et bureaux',
      'Vie de quartier très animée, banques, marchés et transports accessibles à pied',
    ],
    nearbySlugs: ['andavamamba', 'andohatapenaka', 'ankorondrano', 'analakely', 'itaosy', 'antananarivo'],
    priority: 95,
  },
  {
    slug: 'ivandry',
    name: 'Ivandry',
    query: 'ivandry',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'villa sy appartement ahofa eny Ivandry',
    highlights: [
      'Quartier résidentiel haut de gamme prisé des familles, cadres et expatriés',
      'Villas modernes avec jardin/piscine, appartements meublés sécurisés et résidences de standing',
      'Proche du Lac Masay, British School, Ambassades, centres commerciaux et restaurants',
    ],
    nearbySlugs: ['ankorondrano', 'analamahitsy', 'ambatobe', 'soavimasoandro', 'androhibe', 'ambohibao', 'antananarivo'],
    priority: 98,
  },
  {
    slug: 'ambolokandrina',
    name: 'Ambolokandrina',
    query: 'ambolokandrina',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '2e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Ambolokandrina',
    highlights: [
      'Secteur central très demandé entre Ankatso, Tsiadana et Ambohipo',
      'Appartements pratiques, chambres étudiantes et maisons familiales accessibles',
      'Proche des commerces de proximité et axes rapides vers le centre-ville',
    ],
    nearbySlugs: ['ambohipo', 'tsiadana', 'ambatoroka', 'mandroseza', 'antananarivo'],
    priority: 92,
  },
  {
    slug: 'ambatobe',
    name: 'Ambatobe',
    query: 'ambatobe',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'villa sy trano ahofa eny Ambatobe',
    highlights: [
      'Quartier résidentiel calme et verdoyant autour du Lycée Français de Tananarive',
      'Villas de standing, maisons avec jardin clôturé et appartements récents',
      'Cadre familial sécurisé à proximité d’Analamahitsy, Nanisana et Ilafy',
    ],
    nearbySlugs: ['analamahitsy', 'nanisana', 'ilafy', 'ivandry', 'ambatomaro', 'antananarivo'],
    priority: 94,
  },
  {
    slug: 'ankorondrano',
    name: 'Ankorondrano',
    query: 'ankorondrano',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '3e Arrondissement, Antananarivo',
    malagasyNote: 'appartement sy bureau ahofa eny Ankorondrano',
    highlights: [
      'Pôle d’affaires moderne d’Antananarivo (Zoom Ankorondrano, Tana Water Front, entreprises)',
      'Appartements meublés, résidences modernes, bureaux open-space et locaux commerciaux',
      'Accès rapide au boulevard de l’Europe, Ivandry et centre-ville',
    ],
    nearbySlugs: ['ivandry', 'ankadifotsy', '67ha', 'analakely', 'analamahitsy', 'antananarivo'],
    priority: 94,
  },
  {
    slug: 'nanisana',
    name: 'Nanisana',
    query: 'nanisana',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Nanisana',
    highlights: [
      'Quartier central du 5e arrondissement bien desservi vers Analamahitsy et Ambatobe',
      'Large choix d’appartements rénovés, maisons familiales et locaux professionnels',
      'Excellent équilibre entre accessibilité, calme résidentiel et proximité services',
    ],
    nearbySlugs: ['analamahitsy', 'ambatobe', 'ambatomaro', 'betongolo', 'amboditsiry', 'antananarivo'],
    priority: 91,
  },
  {
    slug: 'andoharanofotsy',
    name: 'Andoharanofotsy',
    query: 'andoharanofotsy',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Atsimondrano (RN7)',
    malagasyNote: 'trano ahofa eny Andoharanofotsy',
    highlights: [
      'Axe sud (RN7) très prisé pour les maisons spacieuses, villas avec jardin et dépôts',
      'Loyers avantageux pour de grandes surfaces comparé au centre-ville',
      'Proximité de Tanjombato, commerces, supermarchés et zones industrielles',
    ],
    nearbySlugs: ['tanjombato', 'alasora', 'namontana', 'mandroseza', 'antananarivo'],
    priority: 90,
  },
  {
    slug: 'analamahitsy',
    name: 'Analamahitsy',
    query: 'analamahitsy',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'trano sy appartement ahofa eny Analamahitsy',
    highlights: [
      'Quartier stratégique entre Ivandry, Ambatobe et le centre d’Antananarivo',
      'Appartements modernes, villas familiales, bureaux et commerces bien situés',
      'Accès rapide au Marais Masay, écoles, banques et supermarchés',
    ],
    nearbySlugs: ['ivandry', 'ambatobe', 'nanisana', 'androhibe', 'soavimasoandro', 'antananarivo'],
    priority: 93,
  },
  {
    slug: 'ambohibao',
    name: 'Ambohibao',
    query: 'ambohibao',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antehiroka, Ambohidratrimo (Axe Ivato)',
    malagasyNote: 'trano sy villa ahofa eny Ambohibao',
    highlights: [
      'Quartier résidentiel recherché sur la route de l’aéroport d’Ivato',
      'Villas familiales avec jardin, résidences sécurisées et appartements modernes',
      'Proche de Talatamaty, écoles internationales, supermarchés et zone franche',
    ],
    nearbySlugs: ['talatamaty', 'ivato', 'ivandry', 'ankorondrano', 'antananarivo'],
    priority: 92,
  },
  {
    slug: 'talatamaty',
    name: 'Talatamaty',
    query: 'talatamaty',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Ambohidratrimo (Axe Ivato)',
    malagasyNote: 'villa sy trano ahofa eny Talatamaty',
    highlights: [
      'Commune dynamique et moderne à quelques minutes de l’aéroport international d’Ivato',
      'Villas spacieuses, résidences sécurisées avec parking et appartements neufs',
      'Supermarchés, cliniques, écoles et vie de quartier agréable',
    ],
    nearbySlugs: ['ambohibao', 'ivato', 'ivandry', 'antananarivo'],
    priority: 91,
  },
  {
    slug: 'alasora',
    name: 'Alasora',
    query: 'alasora',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Avaradrano (By-Pass)',
    malagasyNote: 'trano ahofa sy amidy eny Alasora',
    highlights: [
      'Secteur en forte croissance longeant le By-Pass et la rocade Est',
      'Maisons indépendantes neuves, villas familiales et opportunités d’achat',
      'Cadre aéré à accès rapide vers Ambohipo, Mandroseza et Andoharanofotsy',
    ],
    nearbySlugs: ['mandroseza', 'ambohipo', 'andoharanofotsy', 'ambohimangakely', 'antananarivo'],
    priority: 89,
  },
  {
    slug: 'ambatoroka',
    name: 'Ambatoroka',
    query: 'ambatoroka',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '2e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Ambatoroka',
    highlights: [
      'Quartier calme et apprécié proche d’Ambanidia, Ambohipo et du centre-ville',
      'Appartements lumineux, maisons familiales et belles vues sur la capitale',
      'Bon compromis entre tranquillité résidentielle et proximité du centre',
    ],
    nearbySlugs: ['ambanidia', 'ambohipo', 'ambolokandrina', 'mandroseza', 'antananarivo'],
    priority: 88,
  },
  {
    slug: 'ambatomaro',
    name: 'Ambatomaro',
    query: 'ambatomaro',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Ambatomaro',
    highlights: [
      'Quartier accessible et vivant sur l’axe Est vers Ambohimangakely',
      'Nombreuses locations d’appartements et maisons à loyer abordable',
      'Proximité de Nanisana, Ambatobe et de la rocade Est',
    ],
    nearbySlugs: ['nanisana', 'ambatobe', 'ambohimangakely', 'amboditsiry', 'antananarivo'],
    priority: 87,
  },
  {
    slug: 'mandroseza',
    name: 'Mandroseza',
    query: 'mandroseza',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '2e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Mandroseza',
    highlights: [
      'Secteur prisé entre Ambohipo, le By-Pass et le lac Mandroseza',
      'Appartements T1 à T4, maisons familiales et accès facile vers Alasora',
      'Bon rapport qualité/prix et transports fréquents vers le centre-ville',
    ],
    nearbySlugs: ['ambohipo', 'alasora', 'ambatoroka', 'ambolokandrina', 'antananarivo'],
    priority: 88,
  },
  {
    slug: 'tsiadana',
    name: 'Tsiadana',
    query: 'tsiadana',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '2e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Tsiadana',
    highlights: [
      'Quartier central au pied d’Ankatso, très demandé par les étudiants et jeunes actifs',
      'Appartements fonctionnels, studios et maisons avec accès rapide au centre',
      'Proche d’Ambolokandrina, Ambanidia et Ambohipo',
    ],
    nearbySlugs: ['ambolokandrina', 'ambohipo', 'ambanidia', 'ambatoroka', 'antananarivo'],
    priority: 86,
  },
  {
    slug: 'ankadifotsy',
    name: 'Ankadifotsy',
    query: 'ankadifotsy',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '3e Arrondissement, Antananarivo',
    malagasyNote: 'appartement sy trano ahofa eny Ankadifotsy',
    highlights: [
      'Quartier central historique à quelques minutes d’Analakely et Ankorondrano',
      'Studios meublés, appartements de ville, bureaux et commerces de proximité',
      'Idéal pour réduire les temps de trajet en centre-ville',
    ],
    nearbySlugs: ['ankorondrano', 'analakely', 'betongolo', 'antaninarenina', 'antananarivo'],
    priority: 87,
  },
  {
    slug: 'analakely',
    name: 'Analakely',
    query: 'analakely',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '1er Arrondissement, Centre-ville Antananarivo',
    malagasyNote: 'tsena, bureau sy appartement eny Analakely',
    highlights: [
      'Cœur commercial et administratif d’Antananarivo',
      'Forte demande en locaux commerciaux (tsena, box), bureaux et appartements centraux',
      'Proximité immédiate des banques, transports et grands axes',
    ],
    nearbySlugs: ['antaninarenina', 'ankadifotsy', '67ha', 'mahamasina', 'antananarivo'],
    priority: 89,
  },
  {
    slug: 'antaninarenina',
    name: 'Antaninarenina',
    query: 'antaninarenina',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '1er Arrondissement, Centre-ville Antananarivo',
    malagasyNote: 'bureau sy appartement eny Antaninarenina',
    highlights: [
      'Quartier prestigieux des affaires, hôtels et institutions au centre de Tana',
      'Bureaux de standing, appartements meublés et locaux professionnels',
      'Emplacement central sécurisé à deux pas d’Analakely et d’Ambohijatovo',
    ],
    nearbySlugs: ['analakely', 'mahamasina', 'ankadifotsy', 'ambanidia', 'antananarivo'],
    priority: 87,
  },
  {
    slug: 'mahamasina',
    name: 'Mahamasina',
    query: 'mahamasina',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '1er & 4e Arrondissement, Antananarivo',
    malagasyNote: 'trano sy appartement ahofa eny Mahamasina',
    highlights: [
      'Secteur central emblématique autour du lac Anosy et du stade Barea',
      'Appartements centraux, maisons et locaux commerciaux très bien situés',
      'Accès facile vers Analakely, Anosy, Ambanidia et Namontana',
    ],
    nearbySlugs: ['analakely', 'antaninarenina', 'namontana', 'ambanidia', 'antananarivo'],
    priority: 85,
  },
  {
    slug: 'namontana',
    name: 'Namontana',
    query: 'namontana',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '4e Arrondissement, Antananarivo',
    malagasyNote: 'trano sy box ahofa eny Namontana',
    highlights: [
      'Quartier accessible et commerçant proche d’Anosibe et de la route Digue',
      'Locations d’appartements, maisons à loyer doux et box commerciaux (tsena)',
      'Bien relié vers le centre-ville, 67ha et Itaosy',
    ],
    nearbySlugs: ['mahamasina', 'itaosy', 'andavamamba', 'tanjombato', 'antananarivo'],
    priority: 84,
  },
  {
    slug: 'andavamamba',
    name: 'Andavamamba',
    query: 'andavamamba',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '1er Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Andavamamba',
    highlights: [
      'Quartier central voisin de 67ha et de la route Digue',
      'Appartements économiques, studios et locaux commerciaux proches du centre',
      'Nombreux transports et commerces accessibles à pied',
    ],
    nearbySlugs: ['67ha', 'namontana', 'andohatapenaka', 'itaosy', 'antananarivo'],
    priority: 83,
  },
  {
    slug: 'andohatapenaka',
    name: 'Andohatapenaka',
    query: 'andohatapenaka',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '1er Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Andohatapenaka',
    highlights: [
      'Secteur proche du boulevard de l’Europe, 67ha et route Digue vers Ivato',
      'Offres variées de studios, appartements et maisons à prix accessibles',
      'Accès rapide aux axes ouest et nord de la capitale',
    ],
    nearbySlugs: ['67ha', 'andavamamba', 'ambohibao', 'itaosy', 'antananarivo'],
    priority: 82,
  },
  {
    slug: 'ampitatafika',
    name: 'Ampitatafika',
    query: 'ampitatafika',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Atsimondrano (RN1)',
    malagasyNote: 'trano ahofa eny Ampitatafika',
    highlights: [
      'Commune dynamique sur la RN1 voisine d’Itaosy',
      'Maisons spacieuses avec cour, appartements récents et entrepôts',
      'Budget maîtrisé avec accès direct vers le centre et la route Digue',
    ],
    nearbySlugs: ['itaosy', 'namontana', 'tanjombato', 'antananarivo'],
    priority: 83,
  },
  {
    slug: 'tanjombato',
    name: 'Tanjombato',
    query: 'tanjombato',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Atsimondrano (RN7)',
    malagasyNote: 'trano, bureau sy tsena eny Tanjombato',
    highlights: [
      'Pôle commercial et professionnel majeur au sud d’Antananarivo',
      'Appartements, maisons familiales, bureaux et locaux commerciaux près des centres commerciaux',
      'Accès direct au By-Pass et à la RN7',
    ],
    nearbySlugs: ['andoharanofotsy', 'alasora', 'namontana', 'ampitatafika', 'antananarivo'],
    priority: 85,
  },
  {
    slug: 'ilafy',
    name: 'Ankadikely Ilafy',
    query: 'ilafy',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Avaradrano (RN3)',
    malagasyNote: 'villa sy trano ahofa eny Ilafy',
    highlights: [
      'Secteur résidentiel très apprécié au nord-est d’Antananarivo',
      'Villas modernes, maisons familiales avec jardin et résidences calmes',
      'Proche d’Ambatobe, Analamahitsy, cliniques et supermarchés',
    ],
    nearbySlugs: ['ambatobe', 'analamahitsy', 'sabotsy-namehana', 'soavimasoandro', 'antananarivo'],
    priority: 87,
  },
  {
    slug: 'soavimasoandro',
    name: 'Soavimasoandro',
    query: 'soavimasoandro',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'trano sy villa ahofa eny Soavimasoandro',
    highlights: [
      'Quartier résidentiel recherché entre Ivandry, Analamahitsy et Ilafy',
      'Villas familiales, appartements récents et accès facile à la rocade',
      'Environnement calme et proche des commodités du nord de Tana',
    ],
    nearbySlugs: ['ivandry', 'analamahitsy', 'androhibe', 'ilafy', 'antananarivo'],
    priority: 86,
  },
  {
    slug: 'androhibe',
    name: 'Androhibe',
    query: 'androhibe',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'trano sy appartement ahofa eny Androhibe',
    highlights: [
      'Secteur prisé voisin d’Ivandry et d’Analamahitsy',
      'Appartements modernes, maisons familiales et résidences sécurisées',
      'Accès rapide au Marais Masay, écoles et pôles d’affaires',
    ],
    nearbySlugs: ['ivandry', 'analamahitsy', 'soavimasoandro', 'ankorondrano', 'antananarivo'],
    priority: 85,
  },
  {
    slug: 'sabotsy-namehana',
    name: 'Sabotsy Namehana',
    query: 'namehana',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Avaradrano (RN3)',
    malagasyNote: 'trano ahofa sy amidy eny Sabotsy Namehana',
    highlights: [
      'Commune dynamique au nord d’Antananarivo sur la RN3',
      'Maisons spacieuses, villas familiales et opportunités de vente attractives',
      'Accès facile vers Ilafy, Analamahitsy et Ivato',
    ],
    nearbySlugs: ['ilafy', 'ambatobe', 'soavimasoandro', 'ivato', 'antananarivo'],
    priority: 82,
  },
  {
    slug: 'ivato',
    name: 'Ivato',
    query: 'ivato',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Ambohidratrimo (Zone Aéroport)',
    malagasyNote: 'villa sy trano ahofa eny Ivato',
    highlights: [
      'Commune résidentielle et aéroportuaire très prisée au nord-ouest de Tana',
      'Villas spacieuses, résidences sécurisées et appartements meublés',
      'Proximité de l’aéroport international, Talatamaty et Ambohibao',
    ],
    nearbySlugs: ['talatamaty', 'ambohibao', 'sabotsy-namehana', 'antananarivo'],
    priority: 86,
  },
  {
    slug: 'ambohimangakely',
    name: 'Ambohimangakely',
    query: 'ambohimangakely',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: 'Antananarivo Avaradrano (RN2)',
    malagasyNote: 'trano ahofa sy amidy eny Ambohimangakely',
    highlights: [
      'Commune résidentielle en plein développement sur l’axe RN2 et By-Pass',
      'Maisons avec jardin, appartements récents et bonnes opportunités d’achat',
      'Proche d’Ambatomaro, Alasora et de la rocade Est',
    ],
    nearbySlugs: ['ambatomaro', 'alasora', 'nanisana', 'ambatobe', 'antananarivo'],
    priority: 84,
  },
  {
    slug: 'ambanidia',
    name: 'Ambanidia',
    query: 'ambanidia',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '2e Arrondissement, Antananarivo',
    malagasyNote: 'trano sy appartement ahofa eny Ambanidia',
    highlights: [
      'Quartier central très pratique reliant Ambohijatovo, Tsiadana et Ambatoroka',
      'Appartements, studios et maisons proches des écoles, banques et commerces',
      'Accès rapide au centre-ville d’Antananarivo',
    ],
    nearbySlugs: ['ambatoroka', 'tsiadana', 'mahamasina', 'antaninarenina', 'antananarivo'],
    priority: 84,
  },
  {
    slug: 'betongolo',
    name: 'Betongolo',
    query: 'betongolo',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '3e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Betongolo',
    highlights: [
      'Quartier résidentiel central entre Ankadifotsy, Nanisana et Ampandrana',
      'Appartements lumineux et maisons familiales bien situées',
      'Accès fluide vers le centre-ville et le 5e arrondissement',
    ],
    nearbySlugs: ['ankadifotsy', 'nanisana', 'amboditsiry', 'analamahitsy', 'antananarivo'],
    priority: 82,
  },
  {
    slug: 'amboditsiry',
    name: 'Amboditsiry',
    query: 'amboditsiry',
    parentCity: 'Antananarivo',
    region: 'Analamanga',
    zoneLabel: '5e Arrondissement, Antananarivo',
    malagasyNote: 'trano ahofa eny Amboditsiry',
    highlights: [
      'Quartier résidentiel calme voisin de Nanisana et d’Analamahitsy',
      'Maisons familiales, appartements confortables et accès rapide au centre',
      'Secteur apprécié pour son calme et sa proximité des services',
    ],
    nearbySlugs: ['nanisana', 'analamahitsy', 'betongolo', 'ambatomaro', 'antananarivo'],
    priority: 82,
  },
  {
    slug: 'toamasina',
    name: 'Toamasina',
    query: 'toamasina',
    parentCity: 'Toamasina',
    region: 'Atsinanana',
    zoneLabel: 'Côte Est de Madagascar (Tamatave)',
    malagasyNote: 'trano ahofa sy amidy ao Toamasina',
    highlights: [
      'Capitale économique et premier port de Madagascar',
      'Maisons, villas proches du bord de mer, appartements et locaux commerciaux',
      'Forte demande locative résidentielle et professionnelle',
    ],
    nearbySlugs: ['antananarivo', 'mahajanga', 'antsirabe', 'nosy-be'],
    priority: 84,
  },
  {
    slug: 'antsirabe',
    name: 'Antsirabe',
    query: 'antsirabe',
    parentCity: 'Antsirabe',
    region: 'Vakinankaratra',
    zoneLabel: 'Hauts Plateaux, Vakinankaratra',
    malagasyNote: 'trano ahofa sy amidy ao Antsirabe',
    highlights: [
      'Ville thermale et industrielle reconnue pour son cadre de vie agréable',
      'Maisons familiales, villas avec jardin et appartements à loyer abordable',
      'Proche des axes RN7 et des zones agricoles et commerciales',
    ],
    nearbySlugs: ['antananarivo', 'fianarantsoa', 'toamasina', 'mahajanga'],
    priority: 81,
  },
  {
    slug: 'mahajanga',
    name: 'Mahajanga',
    query: 'mahajanga',
    parentCity: 'Mahajanga',
    region: 'Boeny',
    zoneLabel: 'Côte Nord-Ouest de Madagascar',
    malagasyNote: 'trano ahofa sy amidy ao Mahajanga',
    highlights: [
      'Ville côtière ensoleillée très prisée pour l’habitat et les investissements',
      'Villas avec jardin, maisons de vacances et appartements en centre-ville',
      'Cadre agréable proche du bord de mer et des plages',
    ],
    nearbySlugs: ['antananarivo', 'nosy-be', 'toamasina', 'antsiranana'],
    priority: 81,
  },
  {
    slug: 'nosy-be',
    name: 'Nosy Be',
    query: 'nosy be',
    parentCity: 'Nosy Be',
    region: 'Diana',
    zoneLabel: 'Nord de Madagascar (Hell-Ville, Ambatoloaka)',
    malagasyNote: 'villa sy trano ahofa sy amidy ao Nosy Be',
    highlights: [
      'Destination phare de Madagascar pour les villas de charme et l’investissement locatif',
      'Villas vue mer, appartements meublés et opportunités immobilières touristiques',
      'Forte attractivité internationale et rendement locatif élevé',
    ],
    nearbySlugs: ['antsiranana', 'mahajanga', 'antananarivo', 'toamasina'],
    priority: 83,
  },
  {
    slug: 'fianarantsoa',
    name: 'Fianarantsoa',
    query: 'fianarantsoa',
    parentCity: 'Fianarantsoa',
    region: 'Haute Matsiatra',
    zoneLabel: 'Hauts Plateaux du Sud',
    malagasyNote: 'trano ahofa ao Fianarantsoa',
    highlights: [
      'Grand centre universitaire et culturel du sud des Hautes Terres',
      'Maisons familiales, appartements étudiants et locaux commerciaux',
      'Loyers accessibles et vie de quartier conviviale',
    ],
    nearbySlugs: ['antsirabe', 'antananarivo', 'toliara', 'toamasina'],
    priority: 78,
  },
  {
    slug: 'toliara',
    name: 'Toliara',
    query: 'toliara',
    parentCity: 'Toliara',
    region: 'Atsimo-Andrefana',
    zoneLabel: 'Côte Sud-Ouest de Madagascar (Tuléar)',
    malagasyNote: 'trano ahofa ao Toliara',
    highlights: [
      'Cité du Soleil sur le littoral sud-ouest de Madagascar',
      'Maisons, villas spacieuses et locaux commerciaux',
      'Accès vers Ifaty et les zones côtières touristiques',
    ],
    nearbySlugs: ['fianarantsoa', 'antananarivo', 'mahajanga', 'toamasina'],
    priority: 78,
  },
  {
    slug: 'antsiranana',
    name: 'Antsiranana',
    query: 'antsiranana',
    parentCity: 'Antsiranana',
    region: 'Diana',
    zoneLabel: 'Extrême Nord de Madagascar (Diego-Suarez)',
    malagasyNote: 'trano ahofa ao Antsiranana (Diego-Suarez)',
    highlights: [
      'Grande ville portuaire et touristique du nord de Madagascar',
      'Maisons coloniales, villas modernes, appartements et bureaux',
      'Proximité de Ramena, Nosy Be et des sites naturels du nord',
    ],
    nearbySlugs: ['nosy-be', 'mahajanga', 'antananarivo', 'toamasina'],
    priority: 79,
  },
] as const;

export const SEO_LOCATION_MAP: Record<string, SeoLocationDef> = Object.fromEntries(
  SEO_LOCATIONS.map((loc) => [loc.slug, loc]),
);

export const SEO_CATEGORY_INFO: Record<
  HouseType,
  {
    slug: HouseType;
    singular: string;
    plural: string;
    malagasyAlias: string;
    rentLead: string;
    saleLead: string;
  }
> = {
  maison: {
    slug: 'maison',
    singular: 'Maison',
    plural: 'Maisons',
    malagasyAlias: 'trano mitokana / trano ahofa',
    rentLead: 'maisons familiales, pavillons et trano mitokana à louer',
    saleLead: 'maisons familiales et propriétés individuelles à vendre',
  },
  appartement: {
    slug: 'appartement',
    singular: 'Appartement',
    plural: 'Appartements',
    malagasyAlias: 'appartement / studio / étage',
    rentLead: 'appartements T1, T2, T3, T4, studios meublés et étages à louer',
    saleLead: 'appartements modernes et résidences à vendre',
  },
  villa: {
    slug: 'villa',
    singular: 'Villa',
    plural: 'Villas',
    malagasyAlias: 'villa basse / villa à étage',
    rentLead: 'villas basses, villas à étage, villas modernes avec jardin ou piscine à louer',
    saleLead: 'villas de standing, villas neuves et propriétés résidentielles à vendre',
  },
  bureau: {
    slug: 'bureau',
    singular: 'Bureau',
    plural: 'Bureaux',
    malagasyAlias: 'espace professionnel / open-space',
    rentLead: 'bureaux professionnels, cabinets et espaces open-space à louer',
    saleLead: 'bureaux et locaux professionnels à vendre',
  },
  tsena: {
    slug: 'tsena',
    singular: 'Tsena / Local commercial',
    plural: 'Tsena & Locaux commerciaux',
    malagasyAlias: 'tsena / box commercial / magasin',
    rentLead: 'tsena, box commerciaux, boutiques, magasins et dépôts à louer',
    saleLead: 'locaux commerciaux, boutiques et murs commerciaux à vendre',
  },
};

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function slugifySeo(input?: string | null): string {
  return stripAccentsLower(input)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function truncateSeoText(text?: string | null, maxLen = 158): string {
  if (!text) return '';
  const normalized = text
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[#*_~`]+/g, '')
    .trim();
  if (normalized.length <= maxLen) return normalized;
  const sliced = normalized.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function capitalizePlaceName(value?: string | null): string {
  if (!value) return '';
  return value
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      if (/^\d+(er|e|ha)$/i.test(word)) return word.toLowerCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function formatAriary(amount?: number | null): string {
  if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return 'Sur demande';
  }
  return `${Math.round(Number(amount)).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} Ar`;
}

export function getEffectivePropertyPrice(property: SeoPropertySummary): {
  amount: number | null;
  isEstimated: boolean;
} {
  const explicit = property.type === 'sale' ? property.price : property.rent;
  if (explicit && Number(explicit) > 0) {
    return { amount: Number(explicit), isEstimated: false };
  }
  const estimated =
    property.type === 'sale' ? property.estimatedPrice : property.estimatedRent;
  if (estimated && Number(estimated) > 0) {
    return { amount: Number(estimated), isEstimated: true };
  }
  return { amount: null, isEstimated: false };
}

export function extractPropertyImageUrls(property?: SeoPropertySummary | null): string[] {
  if (!property?.images || !Array.isArray(property.images)) return [];
  return property.images
    .map((img) => (typeof img === 'string' ? img : img?.src || ''))
    .filter((src): src is string => Boolean(src && src.startsWith('http')));
}

export function matchPropertyLocationSlug(property?: SeoPropertySummary | null): SeoLocationDef | null {
  if (!property?.city) return null;
  const hay = stripAccentsLower(
    [
      property.city.fokontany,
      property.city.commune,
      property.city.district,
      property.city.region,
      property.city.province,
    ]
      .filter(Boolean)
      .join(' '),
  );
  if (!hay) return null;

  // Prefer specific neighborhoods over the broad "antananarivo" match
  const specific = SEO_LOCATIONS.filter((loc) => loc.slug !== 'antananarivo').find((loc) =>
    hay.includes(stripAccentsLower(loc.query)),
  );
  if (specific) return specific;
  if (hay.includes('antananarivo') || hay.includes('analamanga')) {
    return SEO_LOCATION_MAP.antananarivo;
  }
  return null;
}

export function formatPropertyLocationLabel(property?: SeoPropertySummary | null): string {
  const parts = [
    capitalizePlaceName(property?.city?.fokontany),
    capitalizePlaceName(property?.city?.commune),
    capitalizePlaceName(property?.city?.district),
  ].filter(Boolean);
  if (parts.length === 0) return 'Madagascar';
  const unique = Array.from(new Set(parts));
  return unique.slice(0, 2).join(', ');
}

export function buildPropertySeoTitle(property: SeoPropertySummary): string {
  const txLabel = property.type === 'sale' ? 'Vente' : 'Location';
  const typeLabel = getHouseTypeLabel(property.houseType, { compact: true });
  const place =
    capitalizePlaceName(property.city?.fokontany) ||
    capitalizePlaceName(property.city?.commune) ||
    'Madagascar';
  const { amount } = getEffectivePropertyPrice(property);
  const priceTag = amount
    ? ` — ${formatAriary(amount)}${property.type === 'rent' ? '/mois' : ''}`
    : '';

  const cleanTitle = (property.title || `${txLabel} ${typeLabel}`).trim();
  const titleNorm = stripAccentsLower(cleanTitle);
  const placeNorm = stripAccentsLower(place);

  let full = cleanTitle;
  if (place && place !== 'Madagascar' && !titleNorm.includes(placeNorm)) {
    full = `${full} à ${place}`;
  }
  if (priceTag && full.length + priceTag.length <= 68) {
    full = `${full}${priceTag}`;
  }
  return full;
}

export function buildPropertySeoDescription(property: SeoPropertySummary): string {
  const txLabel = property.type === 'sale' ? 'À vendre' : 'À louer';
  const typeLabel = getHouseTypeLabel(property.houseType, {
    compact: true,
    floor: property.floor,
  });
  const place = formatPropertyLocationLabel(property);
  const { amount, isEstimated } = getEffectivePropertyPrice(property);
  const priceStr = amount
    ? `${isEstimated ? 'environ ' : ''}${formatAriary(amount)}${property.type === 'rent' ? '/mois' : ''}`
    : 'prix sur demande';

  const specs: string[] = [];
  if (property.rooms && property.rooms > 0) {
    specs.push(`${property.rooms} chambre${property.rooms > 1 ? 's' : ''}`);
  }
  if (property.area && property.area > 0) {
    specs.push(`${property.area} m²`);
  }
  const specsStr = specs.length > 0 ? ` (${specs.join(', ')})` : '';
  const lead = `${txLabel} : ${typeLabel}${specsStr} à ${place} — ${priceStr}.`;
  const excerpt = property.description ? ` ${property.description}` : '';
  return truncateSeoText(`${lead}${excerpt}`, 158);
}

export const SEO_FEATURE_LABELS: Record<string, string> = {
  electricityJirama: 'Électricité JIRAMA',
  waterPumpSupplyJirama: 'Eau JIRAMA',
  waterWellSupply: "Puits d'eau",
  electricityPower: 'Électricité privée',
  waterPumpSupply: 'Pompe à eau privée',
  solarPanels: 'Panneaux solaires',
  motoAccess: 'Accès moto',
  carAccess: 'Accès voiture',
  surroundedByWalls: 'Propriété clôturée',
  courtyard: 'Cour',
  parkingSpaceAvailable: 'Parking',
  garage: 'Garage',
  garden: 'Jardin',
  independentHouse: 'Maison indépendante',
  guardianHouse: 'Maison gardien',
  openKitchen: 'Cuisine ouverte',
  kitchenFacilities: 'Cuisine équipée',
  placardKitchen: 'Cuisine placardée',
  hotWaterAvailable: 'Eau chaude',
  furnishedProperty: 'Meublé',
  airConditionerAvailable: 'Climatisation',
  bathtub: 'Baignoire',
  fireplace: 'Cheminée',
  elevator: 'Ascenseur',
  balcony: 'Balcon / Terrasse',
  roofTop: 'Toit terrasse',
  swimmingPool: 'Piscine',
  securitySystem: 'Système de sécurité',
  wifiAvailability: 'Wi-Fi',
  fiberOpticReady: 'Fibre optique',
  seaView: 'Vue mer',
  mountainView: 'Vue montagne',
  panoramicView: 'Vue panoramique',
  insideToilet: 'W.C intérieur',
  insideBathroom: 'Douche intérieure',
};

export function buildPropertyJsonLd(property: SeoPropertySummary) {
  const url = `${SITE_URL}/properties/${encodeURIComponent(property._id)}`;
  const images = extractPropertyImageUrls(property);
  const { amount } = getEffectivePropertyPrice(property);
  const canonicalType = normalizeHouseType(property.houseType);
  const residenceSchemaType =
    canonicalType === 'appartement'
      ? 'Apartment'
      : canonicalType === 'maison' || canonicalType === 'villa'
      ? 'House'
      : 'Place';

  const coords = property.coords?.lat && property.coords?.lng
    ? property.coords
    : property.city?.coords?.lat && property.city?.coords?.lng
    ? property.city.coords
    : null;

  const amenities = property.features
    ? Object.entries(property.features)
        .filter(([key, val]) => Boolean(val) && Boolean(SEO_FEATURE_LABELS[key]))
        .map(([key]) => ({
          '@type': 'LocationFeatureSpecification',
          name: SEO_FEATURE_LABELS[key],
          value: true,
        }))
    : [];

  const locality =
    capitalizePlaceName(property.city?.fokontany) ||
    capitalizePlaceName(property.city?.commune) ||
    'Antananarivo';
  const region =
    capitalizePlaceName(property.city?.region) ||
    capitalizePlaceName(property.city?.district) ||
    'Analamanga';

  const mainEntity: Record<string, unknown> = {
    '@type': residenceSchemaType,
    name: property.title,
    description: truncateSeoText(property.description, 400),
    url,
    ...(images.length > 0 ? { image: images.slice(0, 6) } : {}),
    address: {
      '@type': 'PostalAddress',
      streetAddress: capitalizePlaceName(property.city?.fokontany) || undefined,
      addressLocality: capitalizePlaceName(property.city?.commune) || locality,
      addressRegion: region,
      addressCountry: 'MG',
    },
    ...(coords
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: coords.lat,
            longitude: coords.lng,
          },
        }
      : {}),
    ...(property.rooms && property.rooms > 0 ? { numberOfRooms: property.rooms } : {}),
    ...(property.bathrooms && property.bathrooms > 0
      ? { numberOfBathroomsTotal: property.bathrooms }
      : {}),
    ...(property.area && property.area > 0
      ? {
          floorSize: {
            '@type': 'QuantitativeValue',
            value: property.area,
            unitCode: 'MTK',
          },
        }
      : {}),
    ...(amenities.length > 0 ? { amenityFeature: amenities } : {}),
  };

  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    url,
    priceCurrency: 'MGA',
    availability:
      property.status === 'unavailable' || property.status === 'occupated'
        ? 'https://schema.org/SoldOut'
        : 'https://schema.org/InStock',
    businessFunction:
      property.type === 'sale'
        ? 'http://purl.org/goodrelations/v1#Sell'
        : 'http://purl.org/goodrelations/v1#LeaseOut',
    ...(amount
      ? {
          price: Math.round(amount),
          ...(property.type === 'rent'
            ? {
                priceSpecification: {
                  '@type': 'UnitPriceSpecification',
                  price: Math.round(amount),
                  priceCurrency: 'MGA',
                  unitCode: 'MON',
                },
              }
            : {}),
        }
      : {}),
  };

  const txSlug: SeoTransaction = property.type === 'sale' ? 'vente' : 'location';
  const locationMatch = matchPropertyLocationSlug(property);

  const breadcrumbs: Array<{ name: string; url: string }> = [
    { name: 'Accueil', url: SITE_URL },
    { name: 'Immobilier Madagascar', url: `${SITE_URL}/immobilier` },
    {
      name: txSlug === 'vente' ? 'Vente' : 'Location',
      url: `${SITE_URL}/immobilier/${txSlug}`,
    },
  ];
  if (canonicalType) {
    breadcrumbs.push({
      name: SEO_CATEGORY_INFO[canonicalType].plural,
      url: `${SITE_URL}/immobilier/${txSlug}/${canonicalType}`,
    });
  }
  if (locationMatch) {
    breadcrumbs.push({
      name: locationMatch.name,
      url: canonicalType
        ? `${SITE_URL}/immobilier/${txSlug}/${canonicalType}/${locationMatch.slug}`
        : `${SITE_URL}/immobilier/${txSlug}/${locationMatch.slug}`,
    });
  }
  breadcrumbs.push({
    name: property.title,
    url,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateListing',
        '@id': `${url}#listing`,
        name: property.title,
        description: buildPropertySeoDescription(property),
        url,
        inLanguage: 'fr-MG',
        ...(property.created_at ? { datePosted: property.created_at } : {}),
        ...(images.length > 0 ? { image: images.slice(0, 6) } : {}),
        offers: offer,
        mainEntity,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: crumb.name,
          item: crumb.url,
        })),
      },
    ],
  };
}

export function buildItemListJsonLd(
  properties: SeoPropertySummary[],
  listName: string,
  pageUrl: string,
) {
  return {
    '@type': 'ItemList',
    name: listName,
    url: pageUrl,
    numberOfItems: properties.length,
    itemListElement: properties.slice(0, 24).map((prop, index) => {
      const images = extractPropertyImageUrls(prop);
      return {
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_URL}/properties/${encodeURIComponent(prop._id)}`,
        name: prop.title,
        ...(images[0] ? { image: images[0] } : {}),
      };
    }),
  };
}

export interface ParsedImmobilierRoute {
  transaction: SeoTransaction;
  category: HouseType | null;
  location: SeoLocationDef | null;
  canonicalPath: string;
}

/**
 * Parses `/immobilier/[...slug]` into canonical structured SEO dimensions:
 * - `/immobilier/location` | `/immobilier/vente`
 * - `/immobilier/location/maison` (transaction + category)
 * - `/immobilier/location/ivandry` (transaction + location)
 * - `/immobilier/location/maison/ivandry` (transaction + category + location)
 */
export function parseImmobilierSlug(segments?: string[]): ParsedImmobilierRoute | null {
  if (!segments || segments.length === 0 || segments.length > 3) return null;

  const clean = segments.map((s) => decodeURIComponent(s).trim().toLowerCase());
  const tx = clean[0];
  if (tx !== 'location' && tx !== 'vente') return null;

  if (clean.length === 1) {
    return {
      transaction: tx,
      category: null,
      location: null,
      canonicalPath: `/immobilier/${tx}`,
    };
  }

  const second = clean[1];
  const isSecondCategory = (HOUSE_TYPE_VALUES as readonly string[]).includes(second);

  if (clean.length === 2) {
    if (isSecondCategory) {
      return {
        transaction: tx,
        category: second as HouseType,
        location: null,
        canonicalPath: `/immobilier/${tx}/${second}`,
      };
    }
    const loc = SEO_LOCATION_MAP[second];
    if (!loc) return null;
    return {
      transaction: tx,
      category: null,
      location: loc,
      canonicalPath: `/immobilier/${tx}/${loc.slug}`,
    };
  }

  // 3 segments: must be [transaction, category, location]
  if (!isSecondCategory) return null;
  const loc = SEO_LOCATION_MAP[clean[2]];
  if (!loc) return null;
  return {
    transaction: tx,
    category: second as HouseType,
    location: loc,
    canonicalPath: `/immobilier/${tx}/${second}/${loc.slug}`,
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  revalidateSeconds: number,
  timeoutMs = 5500,
): Promise<{ data: T | null; status: number }> {
  if (IS_STATIC_MOBILE_EXPORT) {
    return { data: null, status: 0 };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      next: { revalidate: revalidateSeconds },
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { data: null, status: res.status };
    }
    const data = (await res.json()) as T;
    return { data, status: res.status };
  } catch {
    return { data: null, status: 0 };
  } finally {
    clearTimeout(timeout);
  }
}

export const fetchServerProperty = cache(
  async (
    id: string,
  ): Promise<{ property: SeoPropertySummary | null; notFound: boolean }> => {
    if (!id || IS_STATIC_MOBILE_EXPORT) {
      return { property: null, notFound: false };
    }
    const { data, status } = await fetchJsonWithTimeout<SeoPropertySummary>(
      `${SERVER_API_BASE}/properties/${encodeURIComponent(id)}`,
      3600,
      6000,
    );
    if (status === 404 || status === 400) {
      return { property: null, notFound: true };
    }
    return { property: data, notFound: false };
  },
);

const fetchServerPropertiesByQuery = cache(
  async (
    queryString: string,
    pageFallback: number,
    revalidateSeconds: number,
  ): Promise<{
    properties: SeoPropertySummary[];
    total: number;
    page: number;
    totalPages: number;
  }> => {
    const fallback = { properties: [], total: 0, page: pageFallback, totalPages: 1 };
    if (IS_STATIC_MOBILE_EXPORT) return fallback;

    const { data } = await fetchJsonWithTimeout<{
      properties?: SeoPropertySummary[];
      total?: number;
      page?: number;
      totalPages?: number;
    }>(`${SERVER_API_BASE}/properties/search?${queryString}`, revalidateSeconds, 6500);

    if (!data) return fallback;
    return {
      properties: Array.isArray(data.properties) ? data.properties : [],
      total: Number(data.total || 0),
      page: Number(data.page || pageFallback),
      totalPages: Number(data.totalPages || 1),
    };
  },
);

export async function fetchServerProperties(params: {
  page?: number;
  limit?: number;
  type?: 'rent' | 'sale' | 'all';
  houseType?: HouseType | 'all';
  q?: string;
  sortBy?: string;
  revalidateSeconds?: number;
}): Promise<{
  properties: SeoPropertySummary[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const sp = new URLSearchParams();
  sp.set('page', String(params.page || 1));
  sp.set('limit', String(params.limit || 12));
  if (params.type && params.type !== 'all') sp.set('type', params.type);
  if (params.houseType && params.houseType !== 'all') sp.set('houseType', params.houseType);
  if (params.q) sp.set('q', params.q);
  if (params.sortBy) sp.set('sortBy', params.sortBy);
  return fetchServerPropertiesByQuery(
    sp.toString(),
    params.page || 1,
    params.revalidateSeconds ?? 300,
  );
}

export const fetchServerMapIndex = cache(
  async (
    market: string = DEFAULT_MARKET_SLUG,
    revalidateSeconds = 60,
  ): Promise<MapIndexPayload | null> => {
    if (IS_STATIC_MOBILE_EXPORT) return null;
    const { data } = await fetchJsonWithTimeout<MapIndexPayload>(
      `${SERVER_API_BASE}/properties/map-index?market=${encodeURIComponent(market)}`,
      revalidateSeconds,
      3500,
    );
    if (!data || !Array.isArray(data.items)) {
      return null;
    }
    return data;
  },
);

export const fetchServerPopularCities = cache(
  async (limit = 30): Promise<SeoPopularCity[]> => {
    if (IS_STATIC_MOBILE_EXPORT) return [];
    const { data } = await fetchJsonWithTimeout<SeoPopularCity[]>(
      `${SERVER_API_BASE}/cities/popular?limit=${limit}`,
      1800,
      5000,
    );
    return Array.isArray(data) ? data : [];
  },
);

export const fetchServerPublicProfile = cache(
  async (identifier: string, sourceName?: string | null) => {
    if (!identifier || IS_STATIC_MOBILE_EXPORT) return null;
    const encoded = encodeURIComponent(identifier);
    const qs = sourceName ? `?source=${encodeURIComponent(sourceName)}` : '';
    const { data } = await fetchJsonWithTimeout<{
      user?: {
        _id?: string;
        username?: string;
        bio?: string | null;
        avatar?: string | null;
        location?: string | null;
      };
      stats?: {
        totalListings?: number;
        rentCount?: number;
        saleCount?: number;
        activeCommunes?: string[];
      };
    }>(`${SERVER_API_BASE}/users/profile/${encoded}${qs}`, 3600, 4500);
    return data;
  },
);

/**
 * Fetches lean property entries for sitemap.xml.
 * Uses the ultra-fast `/api/properties/sitemap` endpoint when deployed on api.tranogasy.mg,
 * and gracefully falls back to parallel paginated `/api/properties/search` calls otherwise.
 */
export async function fetchServerSitemapProperties(): Promise<SeoSitemapItem[]> {
  if (IS_STATIC_MOBILE_EXPORT) return [];

  // 1. Fast path: dedicated lean sitemap endpoint (returns up to 10,000 IDs in ~150ms)
  const fast = await fetchJsonWithTimeout<{ items?: SeoSitemapItem[] }>(
    `${SERVER_API_BASE}/properties/sitemap?limit=10000`,
    3600,
    5500,
  );
  if (fast.data?.items && Array.isArray(fast.data.items) && fast.data.items.length > 0) {
    return fast.data.items;
  }

  // 2. Graceful fallback before backend deploy: fetch top 800 most recent listings in parallel
  const pages = [1, 2, 3, 4];
  const results = await Promise.all(
    pages.map((p) =>
      fetchJsonWithTimeout<{ properties?: SeoPropertySummary[] }>(
        `${SERVER_API_BASE}/properties/search?page=${p}&limit=200`,
        3600,
        5500,
      ),
    ),
  );

  const seen = new Set<string>();
  const items: SeoSitemapItem[] = [];
  for (const res of results) {
    const props = res.data?.properties;
    if (!Array.isArray(props)) continue;
    for (const prop of props) {
      if (!prop?._id || seen.has(prop._id)) continue;
      seen.add(prop._id);
      const imgs = extractPropertyImageUrls(prop);
      items.push({
        _id: prop._id,
        updated_at: prop.updated_at || prop.created_at,
        created_at: prop.created_at,
        image: imgs[0] || null,
        type: prop.type,
        houseType: prop.houseType,
      });
    }
  }
  return items;
}

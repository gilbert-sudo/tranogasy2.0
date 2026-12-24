"use client";

import { useEffect, memo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BedDouble, Bath, Maximize, MapPin, Heart, Check, Grid2X2, Images } from 'lucide-react';
import { getHouseTypeLabel, isCommercialHouseType } from '@/lib/propertyTypes';
import {
  FaCar, FaMotorcycle, FaWifi, FaParking, FaShieldAlt, FaSwimmingPool, FaHotTub, FaBed, FaShower
} from "react-icons/fa";
import {
  FaBucket, FaFaucetDrip, FaPlugCircleBolt, FaPlugCircleCheck, FaOilWell, FaKitchenSet
} from "react-icons/fa6";
import {
  GiWell, GiBrickWall, GiFireplace, GiBathtub, GiSolarPower, GiMountainCave, GiSeatedMouse, GiSeaDragon, GiCastle
} from "react-icons/gi";
import { MdOutlineLiving, MdBalcony, MdLandscape, MdOutlineFiberSmartRecord, MdWc } from "react-icons/md";
import { TbAirConditioning, TbBuildingCastle, TbWash } from "react-icons/tb";
import { TfiLayoutSidebarLeft } from "react-icons/tfi";
import { usePropertyStore } from '@/store/propertyStore';
import { useFavoriteStore } from '@/store/favoriteStore';
import { useFavorite } from '@/hooks/useFavorite';
import { useUserStore } from '@/store/userStore';
import { useModalStore } from '@/store/modalStore';
import { usePropertyDetailModalStore } from '@/store/propertyDetailModalStore';
import { useProfileStore } from '@/store/profileStore';
import { formatPublicationDateTime, formatExactPublicationDateTime } from '@/lib/dateFormat';

const FEATURE_ICONS: Record<string, React.ElementType> = {
  electricityJirama: FaPlugCircleBolt,
  waterPumpSupplyJirama: FaFaucetDrip,
  waterWellSupply: GiWell,
  waterFetchExternal: FaBucket,
  electricityPower: FaPlugCircleCheck,
  waterPumpSupply: FaOilWell,
  solarPanels: GiSolarPower,
  motoAccess: FaMotorcycle,
  carAccess: FaCar,
  surroundedByWalls: GiBrickWall,
  courtyard: MdLandscape,
  parkingSpaceAvailable: FaParking,
  garage: FaCar,
  garden: GiWell,
  independentHouse: TbBuildingCastle,
  guardianHouse: FaShieldAlt,
  bassin: TbWash,
  openKitchen: TfiLayoutSidebarLeft,
  kitchenFacilities: FaKitchenSet,
  placardKitchen: FaBed,
  hotWaterAvailable: FaHotTub,
  furnishedProperty: MdOutlineLiving,
  airConditionerAvailable: TbAirConditioning,
  bathtub: GiBathtub,
  fireplace: GiFireplace,
  elevator: TbBuildingCastle,
  balcony: MdBalcony,
  roofTop: GiCastle,
  swimmingPool: FaSwimmingPool,
  securitySystem: FaShieldAlt,
  wifiAvailability: FaWifi,
  fiberOpticReady: MdOutlineFiberSmartRecord,
  seaView: GiSeaDragon,
  mountainView: GiMountainCave,
  panoramicView: GiSeatedMouse,
  insideToilet: MdWc,
  insideBathroom: FaShower,
};

function extractSurfaceFromText(text?: string): number | null {
  if (!text) return null;
  const match = text.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:m2|m²|mètres\s*carrés|metres\s*carres)\b/i
  );
  if (match && match[1]) {
    const val = parseFloat(match[1].replace(',', '.'));
    if (!isNaN(val) && val > 0) return val;
  }
  return null;
}

interface PropertyProps {
  priority?: boolean;
  distanceBadge?: string | null;
  property: {
    _id: string;
    title: string;
    description?: string;
    price?: number | null;
    rent?: number | null;
    isPriceEstimated?: boolean;
    estimatedPrice?: number | null;
    estimatedRent?: number | null;
    estimatedPriceMin?: number | null;
    estimatedPriceMax?: number | null;
    rooms?: number;
    bathrooms?: number;
    toilet?: number;
    area?: number;
    type: string;
    houseType?: string;
    floor?: string | null;
    city?: {
      district?: string;
      commune?: string;
      fokontany?: string;
    } | null;
    images?: Array<string | { src?: string }>;
    imageCount?: number;
    features?: Record<string, boolean>;
    created_at?: string;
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
  };
}

function PropertyCardComponent({ property, priority = false, distanceBadge = null }: PropertyProps) {
  const router = useRouter();
  const user = useUserStore((state) => state.user);
  const isFavorite = useFavoriteStore((state) => Boolean(state.favorites[property._id]));
  const { checkFavorite, toggleFavorite } = useFavorite();
  const openPropertyDetail = usePropertyDetailModalStore((state) => state.openPropertyDetail);

  const currentUser = user?.user || user;
  const currentUserId = currentUser?._id;

  // Batch load user favorites once globally, avoiding N redundant network/state updates
  useEffect(() => {
    if (currentUserId && property?._id && !useFavoriteStore.getState().loadedForUserId) {
      checkFavorite(property._id, currentUserId);
    }
  }, [currentUserId, property?._id, checkFavorite]);

  const openModal = useModalStore((state) => state.openModal);

  const handleFavoriteClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!currentUser) {
      openModal('login');
      return;
    }
    await toggleFavorite(property._id, currentUser._id);
  };

  const explicitPrice = property.type === 'rent' ? property.rent : property.price;
  const fallbackEstimatedPrice =
    property.type === 'rent' ? property.estimatedRent : property.estimatedPrice;
  const displayPrice =
    explicitPrice && Number(explicitPrice) > 0
      ? Number(explicitPrice)
      : fallbackEstimatedPrice && Number(fallbackEstimatedPrice) > 0
      ? Number(fallbackEstimatedPrice)
      : null;
  const isEstimatedDisplay =
    !(explicitPrice && Number(explicitPrice) > 0) &&
    Boolean(fallbackEstimatedPrice && Number(fallbackEstimatedPrice) > 0);
  
  const allImages = property.images && property.images.length > 0
    ? property.images
        .map((img: any) => (typeof img === 'string' ? img : img?.src))
        .filter((src: unknown): src is string => typeof src === 'string' && src.length > 0)
    : [];

  const hasRealImages = allImages.length > 0;
  const displayImages = allImages.slice(0, 3);
  const totalImagesCount = Math.max(allImages.length, Number(property.imageCount) || 0);
  const extraImagesCount = Math.max(0, totalImagesCount - displayImages.length);
  const altBase = `${property.title}${property.city?.fokontany ? ` à ${property.city.fokontany}` : ''}`;

  const activeFeatures = property.features 
    ? Object.entries(property.features)
        .filter(([key, value]) => Boolean(value) && key !== '_id' && key !== '__v')
        .map(([key]) => key)
    : [];

  const isCommercial = isCommercialHouseType(property.houseType);
  const categoryLabel = getHouseTypeLabel(property.houseType, {
    compact: true,
    floor: property.floor,
  });
  const toiletCount =
    property.toilet !== undefined && property.toilet !== null && Number(property.toilet) > 0
      ? Number(property.toilet)
      : property.features?.insideToilet
      ? 1
      : 0;

  const displayArea = (property.area && Number(property.area) > 0)
    ? Number(property.area)
    : extractSurfaceFromText(property.description);

  const handleCardClick = (e: React.MouseEvent) => {
    // Let browser handle new tab actions (Ctrl+Click, Cmd+Click, middle click, etc.)
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();

    let transitionOrigin = null;
    const cardEl = e.currentTarget as HTMLElement;
    const imgWrapper = cardEl.querySelector(`[data-property-card-image="${property._id}"]`) as HTMLElement | null;
    if (imgWrapper) {
      const rect = imgWrapper.getBoundingClientRect();
      const imgEl = (imgWrapper.querySelector('[data-bento-hero="true"] img') ||
        imgWrapper.querySelector('img')) as HTMLImageElement | null;
      const activeSrc =
        imgEl?.currentSrc ||
        imgEl?.src ||
        displayImages[0] ||
        (property.images && property.images[0]) ||
        '';
      transitionOrigin = {
        rect: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        },
        src: typeof activeSrc === 'string' ? activeSrc : (activeSrc as any)?.src || '',
        borderRadius: window.getComputedStyle(imgWrapper).borderRadius || '1.5rem',
      };
    }

    usePropertyStore.getState().addProperty(property);
    openPropertyDetail(property._id, property, transitionOrigin);
  };

  return (
    <Link 
      href={`/properties/${property._id}`} 
      onClick={handleCardClick}
      className="block h-full cursor-pointer"
    >
      <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-zinc-50 shadow-sm border border-zinc-200 transition-transform hover:-translate-y-1 hover:shadow-md dark:bg-zinc-800 dark:border-zinc-700 relative">
        <div 
          data-property-card-image={property._id}
          className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-zinc-50 dark:bg-zinc-800 group select-none"
        >
          {!hasRealImages ? (
            <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-100 via-zinc-200/70 to-zinc-200 dark:from-zinc-800 dark:via-zinc-800 dark:to-zinc-900">
              <Image
                src="/icon-logo.png"
                alt={property.title}
                width={88}
                height={88}
                className="object-contain opacity-40"
              />
            </div>
          ) : displayImages.length === 1 ? (
            /* Single Photo: Generous Editorial 4:3 Hero */
            <div
              data-bento-hero="true"
              className="relative h-full w-full overflow-hidden bg-zinc-200 dark:bg-zinc-700"
            >
              <Image
                src={displayImages[0]}
                alt={`${altBase} - Photo 1`}
                fill
                priority={priority}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                className="object-cover object-center contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            </div>
          ) : displayImages.length === 2 ? (
            /* Two Photos: Asymmetric 56/44 Editorial Split */
            <div className="grid h-full w-full grid-cols-[1.28fr_1fr] gap-[2px] bg-zinc-50 dark:bg-zinc-800">
              {displayImages.map((img, tileIdx) => (
                <div
                  key={tileIdx}
                  data-bento-hero={tileIdx === 0 ? 'true' : undefined}
                  className="relative h-full w-full overflow-hidden bg-zinc-200 dark:bg-zinc-700 group/tile"
                >
                  <Image
                    src={img}
                    alt={`${altBase} - Photo ${tileIdx + 1}`}
                    fill
                    priority={priority && tileIdx === 0}
                    sizes={
                      tileIdx === 0
                        ? '(max-width: 640px) 58vw, (max-width: 1024px) 30vw, 20vw'
                        : '(max-width: 640px) 44vw, (max-width: 1024px) 22vw, 15vw'
                    }
                    className="object-cover object-center contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out group-hover/tile:scale-[1.04]"
                  />
                </div>
              ))}
            </div>
          ) : (
            /* 3+ Photos: Signature Smart Bento Mosaic (65% Left Hero + 2 Equal 50/50 Stacked Right Tiles) */
            <div className="grid h-full w-full grid-cols-[1.85fr_1fr] gap-[2px] bg-zinc-50 dark:bg-zinc-800">
              {/* Left 65% Hero Tile */}
              <div
                data-bento-hero="true"
                className="relative h-full w-full overflow-hidden bg-zinc-200 dark:bg-zinc-700 group/tile"
              >
                <Image
                  src={displayImages[0]}
                  alt={`${altBase} - Photo 1`}
                  fill
                  priority={priority}
                  sizes="(max-width: 640px) 66vw, (max-width: 1024px) 34vw, 22vw"
                  className="object-cover object-center contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out group-hover/tile:scale-[1.04]"
                />
              </div>

              {/* Right 35% Stacked Tiles — Exact 50/50 Split */}
              <div className="grid h-full w-full grid-rows-2 gap-[2px] bg-zinc-50 dark:bg-zinc-800">
                <div className="relative h-full w-full overflow-hidden bg-zinc-200 dark:bg-zinc-700 group/tile">
                  <Image
                    src={displayImages[1]}
                    alt={`${altBase} - Photo 2`}
                    fill
                    priority={priority}
                    sizes="(max-width: 640px) 36vw, (max-width: 1024px) 18vw, 12vw"
                    className="object-cover object-center contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out group-hover/tile:scale-[1.05]"
                  />
                </div>
                <div className="relative h-full w-full overflow-hidden bg-zinc-200 dark:bg-zinc-700 group/tile">
                  <Image
                    src={displayImages[2]}
                    alt={`${altBase} - Photo 3`}
                    fill
                    priority={priority}
                    sizes="(max-width: 640px) 36vw, (max-width: 1024px) 18vw, 12vw"
                    className="object-cover object-center contrast-[1.02] saturate-[1.04] transition-transform duration-500 ease-out group-hover/tile:scale-[1.05]"
                  />
                  {/* Frosted Glass +N Counter Pill — Concentrically Inset Inside Bottom-Right Radius */}
                  {extraImagesCount > 0 && (
                    <div className="pointer-events-none absolute bottom-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-white backdrop-blur-md border border-white/25 shadow-[0_4px_12px_rgba(0,0,0,0.3)]">
                      <Images className="h-3 w-3 opacity-90" />
                      <span>+{extraImagesCount}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Feather-Light Top Scrim for Badge & Heart Legibility */}
          <div className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/25 via-black/5 to-transparent pointer-events-none z-[5]" />

          {/* Crisp Architectural Inner Rim Highlight Across All 4 Rounded Corners */}
          <div className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08] z-[6]" />

          {/* Top-Left Editorial Badge Rail (Keeps Top-Right Bento Tile Completely Unobstructed) */}
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 max-w-[calc(100%-56px)]">
            <div className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shadow-sm ${
              property.type === 'rent'
                ? 'bg-brand-green text-white'
                : 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-xs'
            }`}>
              {property.type === 'rent' ? 'Location' : 'Vente'}
            </div>
            <div
              className="truncate rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/95 backdrop-blur-md border border-white/15"
              title={formatExactPublicationDateTime(property.created_at) ? `Publiée le ${formatExactPublicationDateTime(property.created_at)}` : undefined}
              suppressHydrationWarning
            >
              {formatPublicationDateTime(property.created_at, { compact: true })}
            </div>
          </div>

          {/* Bottom-Left Distance Pill (used for nearby out-of-range suggestions — zero collision with +N bottom-right badge) */}
          {distanceBadge && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-zinc-950/75 px-2.5 py-0.5 text-[10px] font-semibold tracking-tight text-white backdrop-blur-md border border-white/20 shadow-[0_4px_12px_rgba(0,0,0,0.3)]">
              <MapPin className="h-3 w-3 text-brand-green shrink-0" />
              <span>{distanceBadge}</span>
            </div>
          )}

          {/* Top-Right Favorite Button (Airbnb-Style Placement — Zero Collision with +N Badge) */}
          <button 
            onClick={handleFavoriteClick}
            className="group/fav absolute top-2.5 right-2.5 z-20 flex h-9 w-9 cursor-pointer items-center justify-center p-0 transition-transform duration-200 active:scale-75 focus:outline-none"
            aria-label="Ajouter aux favoris"
          >
            <Heart 
              className={`h-6 w-6 transition-all duration-300 ${
                isFavorite 
                  ? 'fill-brand-red text-brand-red stroke-brand-red scale-110 drop-shadow-[0_2px_8px_rgba(236,28,36,0.45)]' 
                  : 'fill-black/25 text-white stroke-white stroke-[2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] group-hover/fav:scale-110 group-hover/fav:fill-black/40'
              }`} 
            />
          </button>
        </div>

        {/* Text Area */}
        <div className="relative z-10 flex flex-col flex-1 bg-zinc-50 dark:bg-zinc-800 p-3.5 pt-3">

          {/* Top line: Title & Price */}
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white line-clamp-1 flex-1 tracking-tight">
              {property.title}
            </h3>
            <p className="text-sm font-black text-brand-green whitespace-nowrap tracking-tight flex items-center gap-1">
              {displayPrice
                ? `${isEstimatedDisplay ? '~' : ''}${displayPrice.toLocaleString('fr-FR')} Ar`
                : 'Sur dmd'}
              {property.type === 'rent' && displayPrice && (
                <span className="text-[10px] font-normal text-zinc-500">/mois</span>
              )}
              {isEstimatedDisplay && (
                <span
                  title="Estimation générée par TranoGasy selon le quartier et les caractéristiques"
                  className="ml-0.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400"
                >
                  Est.
                </span>
              )}
            </p>
          </div>

          {/* Second line: Type & Location */}
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="font-semibold">
              {categoryLabel}
            </span>
            <span>•</span>
            <MapPin className="h-3 w-3 text-brand-green shrink-0" />
            <span className="truncate">
              {property.city?.fokontany}, {property.city?.commune}
            </span>
          </div>
          
          {/* Third line: Description */}
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed whitespace-pre-wrap">
            {property.description?.trim() || 'Aucune description disponible pour cette propriété...'}
          </p>

          {/* Publisher identity bar */}
          {(() => {
            const isAdminFallback =
              property.owner?.role === 'admin' && Boolean(property.sources?.username);
            const publisherName = isAdminFallback
              ? property.sources?.username || 'Membre TranoGasy'
              : property.owner?.username || null;
            if (!publisherName) return null;

            const publisherAvatar = isAdminFallback
              ? property.sources?.avatar || null
              : property.owner?.avatar || null;
            const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
              publisherName
            )}&background=7cbd1e&color=fff&size=64`;

            return (
              <div className="mt-1.5 flex items-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    useProfileStore
                      .getState()
                      .openProfileFromOwner(
                        property.owner,
                        property.sources,
                        publisherName
                      );
                  }}
                  title={`Voir le profil de ${publisherName}`}
                  className="inline-flex items-center gap-1.5 max-w-full rounded-full pr-2 py-0.5 text-left hover:bg-zinc-200/70 dark:hover:bg-zinc-700/70 transition-colors group/pub cursor-pointer"
                >
                  <img
                    src={publisherAvatar || fallbackAvatar}
                    alt={publisherName}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== fallbackAvatar) img.src = fallbackAvatar;
                    }}
                    className="h-5 w-5 rounded-full object-cover border border-zinc-200 dark:border-zinc-600 shrink-0"
                  />
                  <span className="truncate text-[11px] font-medium text-zinc-700 dark:text-zinc-300 group-hover/pub:text-brand-green transition-colors">
                    {publisherName}
                  </span>
                </button>
              </div>
            );
          })()}

          {/* Bottom line: Icons & Features */}
          <div className="mt-1 flex items-center pt-1.5 border-t border-zinc-100 dark:border-zinc-700/60 overflow-hidden">
            {/* Core Stats */}
            <div className="flex items-center gap-2.5 text-zinc-500 dark:text-zinc-400 shrink-0 pr-3 border-r border-zinc-200 dark:border-zinc-700">
              {!isCommercial && (
                <>
                  <span className="flex items-center gap-1 text-[11px]" title="Pièces">
                    <BedDouble className="h-3.5 w-3.5" />
                    {property.rooms || 0}
                  </span>
                  <span className="flex items-center gap-1 text-[11px]" title="Salles de bain">
                    <Bath className="h-3.5 w-3.5" />
                    {property.bathrooms || 0}
                  </span>
                </>
              )}
              {isCommercial && toiletCount > 0 && (
                <span className="flex items-center gap-1 text-[11px]" title="W.C / Toilettes">
                  <Grid2X2 className="h-3.5 w-3.5" />
                  {toiletCount}
                </span>
              )}
              <span className="flex items-center gap-1 text-[11px]" title="Surface">
                <Maximize className="h-3.5 w-3.5" />
                {displayArea ? `${displayArea}m²` : '-'}
              </span>
            </div>

            {/* Features */}
            {activeFeatures.length > 0 && (
              <div 
                className="pl-3 flex-1 overflow-hidden whitespace-nowrap text-ellipsis text-zinc-400 dark:text-zinc-500 font-bold tracking-widest leading-none"
              >
                {activeFeatures.map((key) => {
                  const Icon = FEATURE_ICONS[key] || Check;
                  return (
                    <span 
                      key={key} 
                      title={key} 
                      className="inline-block align-middle mr-2 text-zinc-500 dark:text-zinc-400"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

const PropertyCard = memo(
  PropertyCardComponent,
  (prev, next) =>
    prev.property._id === next.property._id &&
    prev.property.price === next.property.price &&
    prev.property.rent === next.property.rent &&
    prev.property.title === next.property.title &&
    prev.property.type === next.property.type &&
    prev.property.owner?._id === next.property.owner?._id &&
    prev.property.owner?.username === next.property.owner?.username &&
    prev.property.owner?.avatar === next.property.owner?.avatar
);

export default PropertyCard;

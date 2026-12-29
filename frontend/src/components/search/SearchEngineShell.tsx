'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Sparkles,
  Radar,
  RotateCcw,
  SlidersHorizontal,
  Map as MapIcon,
  ArrowUpDown,
  X,
  Eye,
  Compass,
  Navigation,
  ArrowRight,
} from 'lucide-react';
import {
  usePropertySearch,
  getPropertyMapCoords,
  formatDistanceLabel,
} from '@/hooks/usePropertySearch';
import {
  OfferTypeFilter,
  HouseCategoryFilter,
  SearchSortBy,
  SearchViewMode,
  SearchFilters,
  formatRadiusLabel,
  getNextSearchRadius,
} from '@/store/searchStore';
import { mapCategoryQueryParam } from '@/lib/propertyTypes';
import type { MapIndexPayload } from '@/lib/mapCatalogCache';
import { DEFAULT_MARKET, resolveFrontendMarket } from '@/lib/markets';
import FuturisticSearchMap from './FuturisticSearchMap';
import SearchTopOmnibox from './SearchTopOmnibox';
import SearchFloatingBottomHud from './SearchFloatingBottomHud';
import SearchRadiusFloatingBar from './SearchRadiusFloatingBar';
import MapPropertyPreviewCarousel from './MapPropertyPreviewCarousel';
import AdvancedFilterModal from './AdvancedFilterModal';
import PropertyCard from '@/components/PropertyCard';
import PropertyCardSkeleton from '@/components/PropertyCardSkeleton';
import TranogasyFeed from '@/components/feed/TranogasyFeed';
import { FeedProperty } from '@/components/feed/types';

const GOOGLE_MAPS_API_KEY =
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
  'AIzaSyBPQYtD-cm2GmdJGXhFcD7_2vXTkyPXqOs';

const SORT_OPTIONS: { id: SearchSortBy; label: string }[] = [
  { id: 'relevance', label: 'Pertinence' },
  { id: 'newest', label: 'Plus récents' },
  { id: 'price_asc', label: 'Prix croissant' },
  { id: 'price_desc', label: 'Prix décroissant' },
  { id: 'distance', label: 'Proximité' },
];

const CARDS_BATCH_SIZE = 25;
const NEARBY_BATCH_SIZE = 15;

export interface SearchSeoContext {
  routeKey: string;
  heading: string;
  subtitle?: string | null;
  initialFilters: Partial<SearchFilters>;
  initialCenter?: { lat: number; lng: number } | null;
  initialZoom?: number | null;
}

interface SearchEngineShellProps {
  initialSnapshot?: MapIndexPayload | null;
  initialSeedProperties?: Record<string, any>[] | null;
  seoContext?: SearchSeoContext | null;
  footerSlot?: React.ReactNode;
}

export default function SearchEngineShell({
  initialSnapshot = null,
  initialSeedProperties = null,
  seoContext = null,
  footerSlot = null,
}: SearchEngineShellProps) {
  const searchParams = useSearchParams();
  const initializedFromUrlRef = useRef(false);
  const appliedSeoRouteKeyRef = useRef<string | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const nearbyLoadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(CARDS_BATCH_SIZE);
  const [nearbyVisibleCount, setNearbyVisibleCount] = useState(NEARBY_BATCH_SIZE);
  const [zoneFocusNonce, setZoneFocusNonce] = useState(0);

  const {
    filteredProperties,
    nearbyOutOfRangeProperties,
    rawFilteredWithoutRadius,
    priceStats,
    activeFiltersCount,
    isLoading,
    isLocatingUser,
    filters,
    viewMode: storeViewMode,
    isFilterModalOpen,
    isRadarClickMode,
    selectedPropertyId,
    mapCenter,
    mapZoom,
    mapTypeId,
    userLocation,
    setFilter,
    setFilters,
    toggleFeature,
    resetFilters,
    setLocationZone,
    clearLocationZone,
    setViewMode: setStoreViewMode,
    setIsFilterModalOpen,
    setIsRadarClickMode,
    setSelectedPropertyId,
    setHoveredPropertyId,
    setMapCenter,
    setMapZoom,
    setMapTypeId,
    locateUserAndCenter,
  } = usePropertySearch(
    initialSnapshot,
    DEFAULT_MARKET.slug,
    seoContext?.initialFilters ?? null,
    seoContext?.routeKey,
    initialSeedProperties,
  );

  // Derive active viewMode synchronously from ?mode= so arriving on /search?mode=map opens directly on the map with zero flash of list mode
  const urlModeParam = searchParams.get('mode');
  const validUrlMode: SearchViewMode | null =
    urlModeParam && ['map', 'split', 'list', 'feed'].includes(urlModeParam)
      ? (urlModeParam as SearchViewMode)
      : null;
  const [prevUrlMode, setPrevUrlMode] = useState<SearchViewMode | null>(validUrlMode);
  const [hasManualViewOverride, setHasManualViewOverride] = useState(false);

  if (prevUrlMode !== validUrlMode) {
    setPrevUrlMode(validUrlMode);
    setHasManualViewOverride(false);
  }

  const viewMode: SearchViewMode =
    validUrlMode && !hasManualViewOverride ? validUrlMode : storeViewMode;

  const setViewMode = useCallback(
    (nextMode: SearchViewMode) => {
      setHasManualViewOverride(true);
      setStoreViewMode(nextMode);
    },
    [setStoreViewMode],
  );

  // Sync URL ?mode= into external Zustand store without calling React setState inside the effect
  const lastAppliedUrlModeRef = useRef<SearchViewMode | null>(null);
  useEffect(() => {
    if (!validUrlMode) {
      lastAppliedUrlModeRef.current = null;
      return;
    }
    if (lastAppliedUrlModeRef.current === validUrlMode) return;
    lastAppliedUrlModeRef.current = validUrlMode;
    setStoreViewMode(validUrlMode);
  }, [validUrlMode, setStoreViewMode]);

  // Sync map focus & default list mode when arriving on a programmatic SEO route (/immobilier/...)
  useEffect(() => {
    if (!seoContext?.routeKey) return;
    if (appliedSeoRouteKeyRef.current === seoContext.routeKey) return;
    appliedSeoRouteKeyRef.current = seoContext.routeKey;
    setSelectedPropertyId(null);
    if (seoContext.initialCenter) {
      setMapCenter(seoContext.initialCenter);
    }
    if (seoContext.initialZoom) {
      setMapZoom(seoContext.initialZoom);
    }
    if (!searchParams.get('mode')) {
      setStoreViewMode('list');
    }
  }, [
    seoContext,
    searchParams,
    setSelectedPropertyId,
    setMapCenter,
    setMapZoom,
    setStoreViewMode,
  ]);

  // Reset progressive list windows when filters or viewMode change
  useEffect(() => {
    setVisibleCount(CARDS_BATCH_SIZE);
    setNearbyVisibleCount(NEARBY_BATCH_SIZE);
  }, [filters, viewMode]);

  // Progressive infinite-scroll batching for 'split' and 'list' modes
  useEffect(() => {
    if (viewMode !== 'split' && viewMode !== 'list') return;
    if (visibleCount >= filteredProperties.length) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(filteredProperties.length, prev + CARDS_BATCH_SIZE)
          );
        }
      },
      { rootMargin: '450px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [viewMode, visibleCount, filteredProperties.length]);

  // Progressive infinite-scroll batching for nearby out-of-range suggestions
  useEffect(() => {
    if (viewMode !== 'split' && viewMode !== 'list') return;
    if (visibleCount < filteredProperties.length) return;
    if (nearbyVisibleCount >= nearbyOutOfRangeProperties.length) return;
    const sentinel = nearbyLoadMoreSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setNearbyVisibleCount((prev) =>
            Math.min(nearbyOutOfRangeProperties.length, prev + NEARBY_BATCH_SIZE)
          );
        }
      },
      { rootMargin: '450px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [viewMode, visibleCount, filteredProperties.length, nearbyVisibleCount, nearbyOutOfRangeProperties.length]);

  // Freeze background map/card canvas while the filter modal is open so sliding/clicking filters never triggers 200+ marker or card DOM re-renders behind the backdrop
  const committedCanvasPropertiesRef = useRef<any[]>(filteredProperties);
  const committedNearbyPropertiesRef = useRef<any[]>(nearbyOutOfRangeProperties);
  if (!isFilterModalOpen) {
    committedCanvasPropertiesRef.current = filteredProperties;
    committedNearbyPropertiesRef.current = nearbyOutOfRangeProperties;
  }
  const canvasProperties = isFilterModalOpen
    ? committedCanvasPropertiesRef.current
    : filteredProperties;
  const canvasNearbyProperties = isFilterModalOpen
    ? committedNearbyPropertiesRef.current
    : nearbyOutOfRangeProperties;

  const visibleGridProperties = useMemo(() => {
    return canvasProperties.slice(0, visibleCount);
  }, [canvasProperties, visibleCount]);

  const visibleNearbyProperties = useMemo(() => {
    return canvasNearbyProperties.slice(0, nearbyVisibleCount);
  }, [canvasNearbyProperties, nearbyVisibleCount]);

  const nextExpandRadius = useMemo(
    () => (filters.searchCoords && filters.searchRadius > 0 ? getNextSearchRadius(filters.searchRadius) : null),
    [filters.searchCoords, filters.searchRadius]
  );

  const nextExpandRadiusExtraCount = useMemo(() => {
    if (nextExpandRadius === null || canvasNearbyProperties.length === 0) return 0;
    if (nextExpandRadius === 0) {
      return Math.max(0, rawFilteredWithoutRadius.length - filteredProperties.length);
    }
    let count = 0;
    for (let i = 0; i < canvasNearbyProperties.length; i++) {
      if ((canvasNearbyProperties[i]._distanceMeters ?? Infinity) <= nextExpandRadius) {
        count++;
      } else {
        break; // sorted ascending by distance
      }
    }
    return count;
  }, [nextExpandRadius, canvasNearbyProperties, rawFilteredWithoutRadius.length, filteredProperties.length]);

  const handleOpenFilterModal = useCallback(() => {
    setIsFilterModalOpen(true);
  }, [setIsFilterModalOpen]);

  const handleCloseFilterModal = useCallback(() => {
    setIsFilterModalOpen(false);
  }, [setIsFilterModalOpen]);

  // Initialize search state from URL query params when arriving from Home / LandingNav
  useEffect(() => {
    if (initializedFromUrlRef.current) return;
    initializedFromUrlRef.current = true;

    const q = searchParams.get('q');
    const typeParam = searchParams.get('type') as OfferTypeFilter | null;
    const categoryParam = searchParams.get('category');
    const cityParam = searchParams.get('city');
    const openFiltersParam = searchParams.get('openFilters');

    const patch: Partial<SearchFilters> = {};

    if (q) {
      patch.query = q;
    }
    if (typeParam && ['all', 'rent', 'sale'].includes(typeParam)) {
      patch.type = typeParam;
    }
    if (categoryParam) {
      const mapped = mapCategoryQueryParam(categoryParam);
      if (mapped) {
        patch.houseType = mapped;
      }
    }

    if (Object.keys(patch).length > 0) {
      setFilters(patch);
    }

    if (cityParam) {
      const targetMarket = resolveFrontendMarket(cityParam);
      setMapCenter(targetMarket.center);
      setMapZoom(targetMarket.defaultZoom);
    }

    if (openFiltersParam === '1' || openFiltersParam === 'true') {
      setIsFilterModalOpen(true);
    }
  }, [
    searchParams,
    setFilters,
    setMapCenter,
    setMapZoom,
    setLocationZone,
    setIsFilterModalOpen,
  ]);

  // Feed key to refresh TranogasyFeed when filtered set changes
  const feedSignature = useMemo(() => {
    return `${filteredProperties.length}-${filteredProperties
      .slice(0, 5)
      .map((p) => p._id)
      .join('_')}`;
  }, [filteredProperties]);

  const handleToggleMapType = useCallback(() => {
    setMapTypeId(mapTypeId === 'roadmap' ? 'hybrid' : 'roadmap');
  }, [mapTypeId, setMapTypeId]);

  const handleSelectPropertyObject = useCallback(
    (property: any | null) => {
      if (!property) {
        setSelectedPropertyId(null);
        return;
      }
      setSelectedPropertyId(property._id);
    },
    [setSelectedPropertyId]
  );

  const handleFocusPropertyOnMap = useCallback(
    (propertyId: string) => {
      const target =
        filteredProperties.find((p) => p._id === propertyId) ||
        nearbyOutOfRangeProperties.find((p) => p._id === propertyId) ||
        null;
      if (target) {
        // If focusing a nearby out-of-range property, expand the search radius so its pin is visible on the map
        if (
          filters.searchCoords &&
          filters.searchRadius > 0 &&
          typeof target._distanceMeters === 'number' &&
          target._distanceMeters > filters.searchRadius
        ) {
          let expandedRadius: number | null = filters.searchRadius;
          while (
            expandedRadius !== null &&
            expandedRadius > 0 &&
            expandedRadius < target._distanceMeters
          ) {
            expandedRadius = getNextSearchRadius(expandedRadius);
          }
          setFilter('searchRadius', expandedRadius ?? 0);
        }
        const coords = target._mapCoords || getPropertyMapCoords(target);
        setSelectedPropertyId(propertyId);
        setMapCenter(coords);
        setMapZoom(16);
      }
    },
    [
      filteredProperties,
      nearbyOutOfRangeProperties,
      filters.searchCoords,
      filters.searchRadius,
      setFilter,
      setSelectedPropertyId,
      setMapCenter,
      setMapZoom,
    ]
  );

  const handleLocationZoneSelected = useCallback(
    (
      coords: { lat: number; lng: number } | null,
      placeName: string | null,
      city?: any,
      radius?: number
    ) => {
      setLocationZone(coords, placeName, city, radius);
      if (coords) {
        setSelectedPropertyId(null);
        setZoneFocusNonce((n) => n + 1);
      }
    },
    [setLocationZone, setSelectedPropertyId]
  );

  const handleChangeSearchRadius = useCallback(
    (nextRadius: number) => {
      setFilter('searchRadius', nextRadius);
      setSelectedPropertyId(null);
      setZoneFocusNonce((n) => n + 1);
    },
    [setFilter, setSelectedPropertyId]
  );

  const handleRefocusSearchZone = useCallback(() => {
    setSelectedPropertyId(null);
    setZoneFocusNonce((n) => n + 1);
  }, [setSelectedPropertyId]);

  const showNearbyOutOfRange =
    Boolean(filters.searchCoords && filters.searchRadius > 0) &&
    canvasNearbyProperties.length > 0 &&
    (filteredProperties.length === 0 || visibleCount >= filteredProperties.length);

  const renderNearbyOutOfRangeSection = (variant: 'list' | 'split') => {
    if (!showNearbyOutOfRange) return null;

    const currentRadiusLabel = formatRadiusLabel(filters.searchRadius);
    const placeLabel = filters.searchPlaceName || 'votre zone';
    const isZeroInRange = filteredProperties.length === 0;

    return (
      <section className={isZeroInRange ? 'mt-6' : 'mt-12 sm:mt-16'}>
        {/* Borderless Editorial Section Header — pure typography & whitespace directly on canvas */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5 sm:mb-6">
          <div className="min-w-0">
            <p className="font-outfit text-xs font-medium text-brand-green tracking-wide mb-1">
              Au-delà de {currentRadiusLabel} · {canvasNearbyProperties.length}{' '}
              {canvasNearbyProperties.length > 1 ? 'biens à proximité' : 'bien à proximité'}
            </p>
            <h2 className="font-outfit text-xl sm:text-[22px] font-semibold text-zinc-900 dark:text-white tracking-tight leading-snug">
              Continuez d&apos;explorer autour de{' '}
              <span className="font-normal text-zinc-500 dark:text-zinc-400">
                {placeLabel}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-4 shrink-0 sm:pb-0.5">
            {nextExpandRadius !== null && nextExpandRadius > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => handleChangeSearchRadius(nextExpandRadius)}
                  className="group/exp inline-flex items-center gap-1.5 font-outfit text-sm font-semibold text-zinc-900 dark:text-white hover:text-brand-green dark:hover:text-brand-green transition-colors cursor-pointer"
                >
                  <span>
                    Élargir à {formatRadiusLabel(nextExpandRadius)}
                    {nextExpandRadiusExtraCount > 0 && (
                      <span className="font-normal text-zinc-500 dark:text-zinc-400 ml-1">
                        (+{nextExpandRadiusExtraCount})
                      </span>
                    )}
                  </span>
                  <ArrowRight className="w-4 h-4 text-brand-green transition-transform duration-200 group-hover/exp:translate-x-0.5" />
                </button>
                <span className="text-zinc-300 dark:text-zinc-700 select-none">·</span>
                <button
                  type="button"
                  onClick={() => handleChangeSearchRadius(0)}
                  className="font-outfit text-sm font-normal text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Tout voir
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleChangeSearchRadius(0)}
                className="group/exp inline-flex items-center gap-1.5 font-outfit text-sm font-semibold text-zinc-900 dark:text-white hover:text-brand-green dark:hover:text-brand-green transition-colors cursor-pointer"
              >
                <span>Voir toute la carte</span>
                <ArrowRight className="w-4 h-4 text-brand-green transition-transform duration-200 group-hover/exp:translate-x-0.5" />
              </button>
            )}
          </div>
        </div>

        {/* Nearby Property Cards Grid */}
        <div
          className={
            variant === 'split'
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-5'
              : 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[2100px]:grid-cols-6'
          }
        >
          {visibleNearbyProperties.map((property) => {
            const distText = formatDistanceLabel(property._distanceMeters);
            const isSelected = selectedPropertyId === property._id;
            return (
              <div
                key={`nearby-${property._id}`}
                onMouseEnter={
                  variant === 'split'
                    ? () => setHoveredPropertyId(property._id)
                    : undefined
                }
                onMouseLeave={
                  variant === 'split'
                    ? () => setHoveredPropertyId(null)
                    : undefined
                }
                style={{ contentVisibility: 'auto', containIntrinsicSize: '0 340px' }}
                className={`relative group rounded-[1.5rem] transition-all duration-300 ${
                  variant === 'split' && isSelected
                    ? 'ring-2 ring-brand-green ring-offset-2 dark:ring-offset-zinc-950'
                    : ''
                }`}
              >
                <PropertyCard
                  property={property}
                  distanceBadge={distText ? `à ${distText}` : null}
                />
                {variant === 'split' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFocusPropertyOnMap(property._id);
                    }}
                    className="hidden lg:flex items-center gap-1.5 absolute top-3.5 right-20 xl:right-24 z-10
                      px-3 py-1 rounded-full
                      bg-zinc-950/80 hover:bg-zinc-950 text-white
                      border border-white/20 backdrop-blur-md
                      font-outfit font-light text-[11px] tracking-wide
                      shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  >
                    <Navigation className="w-3 h-3 text-brand-green" />
                    <span>Localiser</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFocusPropertyOnMap(property._id);
                      setViewMode('map');
                    }}
                    className="opacity-0 group-hover:opacity-100 flex items-center gap-1.5 absolute top-3.5 right-20 xl:right-24 z-10
                      px-3 py-1 rounded-full
                      bg-zinc-950/80 hover:bg-zinc-950 text-white
                      border border-white/20 backdrop-blur-md
                      font-outfit font-light text-[11px] tracking-wide
                      shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  >
                    <MapIcon className="w-3 h-3 text-brand-green" />
                    <span>Voir sur la carte</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Progressive Load More for Nearby Suggestions */}
        {nearbyVisibleCount < canvasNearbyProperties.length && (
          <div
            ref={nearbyLoadMoreSentinelRef}
            className="flex justify-center py-8"
          >
            <button
              type="button"
              onClick={() =>
                setNearbyVisibleCount((prev) =>
                  Math.min(canvasNearbyProperties.length, prev + NEARBY_BATCH_SIZE)
                )
              }
              className="min-h-[44px] px-7 py-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-outfit font-medium text-xs sm:text-sm tracking-wide shadow-xs hover:border-brand-green transition-all cursor-pointer"
            >
              Afficher plus de biens à proximité ({canvasNearbyProperties.length - nearbyVisibleCount} restants)
            </button>
          </div>
        )}
      </section>
    );
  };

  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={['places']}>
      <div
        className={`relative w-full -mb-16 md:-mb-24 lg:-mb-8 ${
          viewMode === 'list' ? 'min-h-[100dvh]' : 'h-[100dvh] overflow-hidden'
        } bg-zinc-50 dark:bg-zinc-950 font-sans selection:bg-brand-green/20`}
      >
        {/* ══════════════════════════════════════════════════════════════════
            FLOATING LIQUID-GLASS TOP OMNIBOX (Shown in all modes: map, split, list, feed)
        ══════════════════════════════════════════════════════════════════ */}
        <div className="fixed top-[calc(0.625rem+var(--ios-safe-top))] sm:top-[calc(1rem+var(--ios-safe-top))] inset-x-0 z-40 px-3 sm:px-5 pointer-events-none">
          <SearchTopOmnibox
            filters={filters}
            activeFiltersCount={activeFiltersCount}
            totalResults={filteredProperties.length}
            showCategoryRibbon={viewMode !== 'feed'}
            onSetFilter={setFilter}
            onToggleFeature={toggleFeature}
            onSetLocationZone={handleLocationZoneSelected}
            onClearLocationZone={clearLocationZone}
            onOpenFilterModal={handleOpenFilterModal}
            onLocateUser={locateUserAndCenter}
            isLocatingUser={isLocatingUser}
          />
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            MODE 1: INTERACTIVE FULL-SCREEN MAP MODE ('map')
        ══════════════════════════════════════════════════════════════════ */}
        {viewMode === 'map' && (
          <div className="relative w-full h-[100dvh] overflow-hidden select-none">
            <FuturisticSearchMap
              properties={canvasProperties}
              isLoading={isLoading}
              selectedPropertyId={selectedPropertyId}
              onSelectProperty={handleSelectPropertyObject}
              mapCenter={mapCenter}
              mapZoom={mapZoom}
              mapTypeId={mapTypeId}
              onToggleMapType={handleToggleMapType}
              userLocation={userLocation}
              isLocatingUser={isLocatingUser}
              onLocateUser={locateUserAndCenter}
              searchCoords={filters.searchCoords}
              searchPlaceName={filters.searchPlaceName}
              searchRadius={filters.searchRadius}
              zoneFocusNonce={zoneFocusNonce}
              onSetLocationZone={handleLocationZoneSelected}
              onClearLocationZone={clearLocationZone}
              isRadarClickMode={isRadarClickMode}
              onSetRadarClickMode={setIsRadarClickMode}
            />

            {/* Empty results floating glass alert on Map */}
            {!isLoading && filteredProperties.length === 0 && (
              <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[90%] max-w-md pointer-events-auto animate-glass-island">
                <div className="rounded-[2.5rem] p-6 sm:p-8 text-center bg-white/92 dark:bg-zinc-950/92 backdrop-blur-3xl border border-white/90 dark:border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.22)]">
                  <div className="w-14 h-14 rounded-full bg-brand-green/15 text-brand-green flex items-center justify-center mx-auto mb-4">
                    <Radar className="w-7 h-7" />
                  </div>
                  <h3 className="font-outfit font-medium text-lg sm:text-xl text-zinc-900 dark:text-white mb-1.5">
                    Aucun bien dans ce périmètre
                  </h3>
                  <p className="font-outfit font-light text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-6">
                    Essayez d&apos;élargir le rayon radar sur la carte ou d&apos;assouplir vos critères de recherche.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {filters.searchCoords && filters.searchRadius > 0 && (() => {
                      const widerRadius = getNextSearchRadius(filters.searchRadius);
                      if (widerRadius === null) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => handleChangeSearchRadius(widerRadius)}
                          className="min-h-[44px] px-6 py-3 rounded-full bg-brand-green text-white font-outfit font-medium text-sm tracking-wide shadow-[0_8px_24px_rgba(114,193,70,0.35)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                        >
                          {widerRadius === 0
                            ? 'Voir toute la carte'
                            : `Élargir à ${formatRadiusLabel(widerRadius)}`}
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="min-h-[44px] px-6 py-3 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-outfit font-medium text-sm tracking-wide hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    >
                      Tout réinitialiser
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            MODE 2: HYBRID SPLIT MODE ('split' — Bento Grid + Live Map)
        ══════════════════════════════════════════════════════════════════ */}
        {viewMode === 'split' && (
          <div className="w-full h-[100dvh] overflow-hidden flex flex-col pt-[calc(132px+var(--ios-safe-top))] sm:pt-[calc(138px+var(--ios-safe-top))] bg-zinc-50 dark:bg-zinc-950">
            <div className="flex-1 flex overflow-hidden w-full max-w-[2000px] mx-auto">
              {/* Left Scrollable Bento Results Pane */}
              <div className="w-full lg:w-[54%] xl:w-[52%] h-full overflow-y-auto px-4 sm:px-6 lg:px-8 pb-44 scrollbar-hide">
                {/* Split View Sticky Controls Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 py-3 mb-4 border-b border-zinc-200/70 dark:border-white/10">
                  <div className="flex items-center gap-2.5">
                    <span className="font-outfit font-medium text-base sm:text-lg text-zinc-900 dark:text-white">
                      {filteredProperties.length}{' '}
                      <span className="font-light text-zinc-500 dark:text-zinc-400">
                        {filteredProperties.length > 1 ? 'logements trouvés' : 'logement trouvé'}
                      </span>
                    </span>
                    {filters.searchCoords && filters.searchRadius > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 text-xs font-outfit font-normal">
                        <Radar className="w-3.5 h-3.5 text-brand-green" />
                        {filters.searchPlaceName || 'Zone'} •{' '}
                        {filters.searchRadius >= 1000
                          ? `${(filters.searchRadius / 1000).toFixed(1)} km`
                          : `${filters.searchRadius} m`}
                        <button
                          type="button"
                          onClick={clearLocationZone}
                          className="ml-0.5 text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                  </div>

                  {/* Sort Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
                    {SORT_OPTIONS.map((opt) => {
                      const active = filters.sortBy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFilter('sortBy', opt.id)}
                          className={`px-4 py-2 rounded-full font-outfit text-xs transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-normal shadow-sm'
                              : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 font-light border border-zinc-200/80 dark:border-white/10 hover:text-zinc-900 dark:hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cards Grid */}
                {isLoading && filteredProperties.length === 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <PropertyCardSkeleton key={`split-skeleton-${idx}`} />
                    ))}
                  </div>
                ) : filteredProperties.length === 0 ? (
                  showNearbyOutOfRange ? (
                    <div className="py-2 mb-2 flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-outfit text-sm text-zinc-500 dark:text-zinc-400">
                        Aucun bien dans un rayon de{' '}
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {formatRadiusLabel(filters.searchRadius)}
                        </span>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="font-outfit text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        Réinitialiser les filtres
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-[2.5rem] p-10 text-center bg-white dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-white/10 my-6">
                      <Radar className="w-10 h-10 text-brand-green mx-auto mb-3 stroke-[1.5]" />
                      <h3 className="font-outfit font-medium text-lg text-zinc-900 dark:text-white mb-1">
                        Aucun résultat ne correspond à ces filtres
                      </h3>
                      <p className="font-outfit font-light text-sm text-zinc-500 dark:text-zinc-400 mb-6">
                        Modifiez vos critères ou élargissez la zone géographique sur la carte.
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="px-7 py-3.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-outfit font-light text-sm hover:scale-105 active:scale-95 transition-all cursor-pointer"
                      >
                        Réinitialiser les filtres
                      </button>
                    </div>
                  )
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      {visibleGridProperties.map((property) => {
                        const isSelected = selectedPropertyId === property._id;
                        return (
                          <div
                            key={property._id}
                            onMouseEnter={() => setHoveredPropertyId(property._id)}
                            onMouseLeave={() => setHoveredPropertyId(null)}
                            style={{ contentVisibility: 'auto', containIntrinsicSize: '0 340px' }}
                            className={`relative rounded-[1.5rem] transition-all duration-300 ${
                              isSelected
                                ? 'ring-2 ring-brand-green ring-offset-2 dark:ring-offset-zinc-950'
                                : ''
                            }`}
                          >
                            <PropertyCard property={property} />
                            {/* Locate on right-hand map quick pill (placed on thumbnail image header so it never hides specs/amenities) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleFocusPropertyOnMap(property._id);
                              }}
                              className="hidden lg:flex items-center gap-1.5 absolute top-3.5 right-20 xl:right-24 z-10
                                px-3 py-1 rounded-full
                                bg-zinc-950/80 hover:bg-zinc-950 text-white
                                border border-white/20 backdrop-blur-md
                                font-outfit font-light text-[11px] tracking-wide
                                shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                            >
                              <Navigation className="w-3 h-3 text-brand-green" />
                              <span>Localiser</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {visibleCount < filteredProperties.length && (
                      <div
                        ref={loadMoreSentinelRef}
                        className="flex justify-center py-8"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleCount((prev) =>
                              Math.min(filteredProperties.length, prev + CARDS_BATCH_SIZE)
                            )
                          }
                          className="px-7 py-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-outfit font-light text-xs tracking-wider shadow-xs hover:border-brand-green transition-all cursor-pointer"
                        >
                          Afficher plus de biens ({filteredProperties.length - visibleCount} restants)
                        </button>
                      </div>
                    )}
                  </>
                )}

                {renderNearbyOutOfRangeSection('split')}
              </div>

              {/* Right Interactive Map Pane (Desktop lg+) */}
              <div className="hidden lg:block lg:w-[46%] xl:w-[48%] h-full pr-6 pb-24 pt-2">
                <div className="relative w-full h-full rounded-[2.5rem] overflow-hidden border border-zinc-200/80 dark:border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.12)]">
                  <FuturisticSearchMap
                    properties={filteredProperties}
                    isLoading={isLoading}
                    selectedPropertyId={selectedPropertyId}
                    onSelectProperty={handleSelectPropertyObject}
                    mapCenter={mapCenter}
                    mapZoom={mapZoom}
                    mapTypeId={mapTypeId}
                    onToggleMapType={handleToggleMapType}
                    userLocation={userLocation}
                    isLocatingUser={isLocatingUser}
                    onLocateUser={locateUserAndCenter}
                    searchCoords={filters.searchCoords}
                    searchPlaceName={filters.searchPlaceName}
                    searchRadius={filters.searchRadius}
                    zoneFocusNonce={zoneFocusNonce}
                    onSetLocationZone={handleLocationZoneSelected}
                    onClearLocationZone={clearLocationZone}
                    isRadarClickMode={isRadarClickMode}
                    onSetRadarClickMode={setIsRadarClickMode}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            MODE 3: FULL BENTO LIST MODE ('list')
        ══════════════════════════════════════════════════════════════════ */}
        {viewMode === 'list' && (
          <div className="w-full min-h-[100dvh] pt-[calc(132px+var(--ios-safe-top))] sm:pt-[calc(138px+var(--ios-safe-top))] pb-36 sm:pb-40 px-4 sm:px-6 md:px-8 lg:px-28 xl:px-32 2xl:px-36 max-w-[2000px] mx-auto">
            {/* List Header & Sort Bar - Space Optimized & Compact */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 pb-3 sm:pb-4 mb-4 sm:mb-6 border-b border-zinc-200/70 dark:border-white/10">
              <div>
                {(() => {
                  const isInitialSeoView = Boolean(
                    seoContext?.heading &&
                      !filters.searchCoords &&
                      filters.type === (seoContext.initialFilters.type ?? 'rent') &&
                      filters.houseType === (seoContext.initialFilters.houseType ?? 'all') &&
                      filters.query.trim().toLowerCase() ===
                        String(seoContext.initialFilters.query || '').trim().toLowerCase()
                  );
                  return (
                    <>
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        {isInitialSeoView && seoContext ? (
                          <>
                            <h1 className="font-outfit font-semibold text-lg sm:text-xl text-zinc-900 dark:text-white tracking-tight">
                              {seoContext.heading}
                            </h1>
                            <span className="font-outfit font-light text-sm sm:text-base text-zinc-500 dark:text-zinc-400">
                              · {filteredProperties.length}{' '}
                              {filteredProperties.length > 1 ? 'biens' : 'bien'}
                            </span>
                          </>
                        ) : (
                          <h1 className="font-outfit font-medium text-lg sm:text-xl text-zinc-900 dark:text-white tracking-tight">
                            {filteredProperties.length}{' '}
                            <span className="font-light text-zinc-500 dark:text-zinc-400">
                              {filteredProperties.length > 1
                                ? 'propriétés disponibles'
                                : 'propriété disponible'}
                            </span>
                          </h1>
                        )}
                        {activeFiltersCount > 0 && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-outfit font-medium text-xs sm:text-sm hover:bg-zinc-300/70 dark:hover:bg-zinc-700 transition-all cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Réinitialiser ({activeFiltersCount})</span>
                          </button>
                        )}
                      </div>
                      {filters.searchCoords && filters.searchRadius > 0 ? (
                        <p className="font-outfit font-light text-xs text-brand-green mt-0.5">
                          Dans un rayon de{' '}
                          {filters.searchRadius >= 1000
                            ? `${(filters.searchRadius / 1000).toFixed(1)} km`
                            : `${filters.searchRadius} m`}{' '}
                          autour de {filters.searchPlaceName || 'votre point radar'}
                          {canvasNearbyProperties.length > 0 && (
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {' '}• +{canvasNearbyProperties.length} à proximité hors rayon
                            </span>
                          )}
                        </p>
                      ) : isInitialSeoView && seoContext?.subtitle ? (
                        <p className="font-outfit font-light text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {seoContext.subtitle}
                        </p>
                      ) : (
                        <p className="hidden sm:block font-outfit font-light text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Grand Antananarivo • Annonces fraîches vérifiées en temps réel
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Sort Selector Pills + Prominent Map CTA */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4.5 py-2.5 rounded-full bg-brand-green text-white font-outfit text-sm font-semibold shadow-[0_6px_18px_rgba(124,189,30,0.32)] hover:brightness-105 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MapIcon className="w-4 h-4 stroke-[2.2]" />
                  <span>Voir sur la carte</span>
                </button>
                <div className="hidden sm:flex items-center gap-1 text-xs font-outfit font-light text-zinc-400 ml-1 mr-1 shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Trier :</span>
                </div>
                {SORT_OPTIONS.map((opt) => {
                  const active = filters.sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilter('sortBy', opt.id)}
                      className={`min-h-[42px] px-4.5 py-2.5 rounded-full font-outfit text-sm transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold shadow-xs'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 font-medium border border-zinc-200/80 dark:border-white/10 hover:border-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bento Grid or Empty State */}
            {isLoading && filteredProperties.length === 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[2100px]:grid-cols-6">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <PropertyCardSkeleton key={`list-skeleton-${idx}`} />
                ))}
              </div>
            ) : filteredProperties.length === 0 ? (
              showNearbyOutOfRange ? (
                <div className="py-2 mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-outfit text-sm text-zinc-500 dark:text-zinc-400">
                    Aucun bien exactement dans un rayon de{' '}
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {formatRadiusLabel(filters.searchRadius)}
                    </span>{' '}
                    autour de {filters.searchPlaceName || 'votre zone'}.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="font-outfit text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                </div>
              ) : (
                <div className="max-w-lg mx-auto my-12 rounded-[2.75rem] p-8 sm:p-12 text-center bg-white dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.06)]">
                  <div className="w-16 h-16 rounded-full bg-brand-green/15 text-brand-green flex items-center justify-center mx-auto mb-5">
                    <Sparkles className="w-8 h-8 stroke-[1.6]" />
                  </div>
                  <h2 className="font-outfit font-medium text-xl text-zinc-900 dark:text-white mb-2">
                    Aucun bien trouvé pour ces critères
                  </h2>
                  <p className="font-outfit font-light text-sm text-zinc-500 dark:text-zinc-400 mb-7">
                    Essayez de modifier votre fourchette de budget, de réduire le nombre d&apos;équipements exigés ou de repasser sur la carte interactive.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-7 py-3.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-outfit font-light text-sm hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    >
                      Réinitialiser tous les filtres
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('map')}
                      className="px-7 py-3.5 rounded-full bg-brand-green text-white font-outfit font-light text-sm shadow-[0_8px_24px_rgba(114,193,70,0.3)] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    >
                      Ouvrir la Carte
                    </button>
                  </div>
                </div>
              )
            ) : (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[2100px]:grid-cols-6">
                  {visibleGridProperties.map((property) => (
                    <div
                      key={property._id}
                      style={{ contentVisibility: 'auto', containIntrinsicSize: '0 340px' }}
                      className="relative group"
                    >
                      <PropertyCard property={property} />
                      {/* View on map hover pill (placed on thumbnail header so it never hides specs/amenities) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFocusPropertyOnMap(property._id);
                          setViewMode('map');
                        }}
                        className="opacity-0 group-hover:opacity-100 flex items-center gap-1.5 absolute top-3.5 right-20 xl:right-24 z-10
                          px-3 py-1 rounded-full
                          bg-zinc-950/80 hover:bg-zinc-950 text-white
                          border border-white/20 backdrop-blur-md
                          font-outfit font-light text-[11px] tracking-wide
                          shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
                      >
                        <MapIcon className="w-3 h-3 text-brand-green" />
                        <span>Voir sur la carte</span>
                      </button>
                    </div>
                  ))}
                </div>

                {visibleCount < filteredProperties.length && (
                  <div
                    ref={loadMoreSentinelRef}
                    className="flex justify-center py-10"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) =>
                          Math.min(filteredProperties.length, prev + CARDS_BATCH_SIZE)
                        )
                      }
                      className="min-h-[46px] px-8 py-3.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 font-outfit font-medium text-sm tracking-wide shadow-xs hover:border-brand-green transition-all cursor-pointer"
                    >
                      Afficher plus de biens ({filteredProperties.length - visibleCount} restants)
                    </button>
                  </div>
                )}
              </>
            )}

            {renderNearbyOutOfRangeSection('list')}

            {footerSlot && (
              <div className="mt-16 sm:mt-20">
                {footerSlot}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            MODE 4: IMMERSIVE TIKTOK FEED MODE ('feed')
        ══════════════════════════════════════════════════════════════════ */}
        {viewMode === 'feed' && (
          <div className="relative w-full h-[100dvh] overflow-hidden bg-zinc-950">
            {filteredProperties.length > 0 ? (
              <TranogasyFeed
                key={feedSignature}
                embeddedInSearch
                initialProperties={filteredProperties as unknown as FeedProperty[]}
              />
            ) : (
              <div className="h-full flex items-center justify-center p-6">
                <div className="max-w-md w-full rounded-[2.5rem] p-8 text-center bg-zinc-900/90 border border-white/10 text-white">
                  <Compass className="w-12 h-12 text-brand-green mx-auto mb-4 stroke-[1.5]" />
                  <h3 className="font-outfit font-medium text-xl mb-2">
                    Aucun bien à afficher en mode Feed
                  </h3>
                  <p className="font-outfit font-light text-sm text-zinc-400 mb-6">
                    Réinitialisez vos filtres pour parcourir les propriétés en mode immersif.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-7 py-3.5 rounded-full bg-brand-green text-white font-outfit font-light text-sm hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            FLOATING BOTTOM DOCK: PREVIEW CAROUSEL + THUMB-ZONE RADIUS BAR + LIQUID-GLASS HUD
        ══════════════════════════════════════════════════════════════════ */}
        <div className="fixed bottom-1.5 sm:bottom-3 inset-x-0 z-30 flex flex-col items-center gap-2 pointer-events-none">
          {viewMode === 'map' && (
            <MapPropertyPreviewCarousel
              properties={canvasProperties}
              selectedPropertyId={selectedPropertyId}
              onSelectProperty={(prop) => {
                if (!prop) {
                  setSelectedPropertyId(null);
                  return;
                }
                handleFocusPropertyOnMap(prop._id);
              }}
            />
          )}

          {filters.searchCoords && viewMode !== 'feed' && (
            <SearchRadiusFloatingBar
              placeName={filters.searchPlaceName}
              searchRadius={filters.searchRadius}
              onChangeRadius={handleChangeSearchRadius}
              onRefocusZone={handleRefocusSearchZone}
              onClearZone={clearLocationZone}
            />
          )}

          <SearchFloatingBottomHud
            filters={filters}
            totalResults={filteredProperties.length}
            activeFiltersCount={activeFiltersCount}
            viewMode={viewMode}
            onSetViewMode={setViewMode}
            onOpenFilterModal={handleOpenFilterModal}
          />
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            ADVANCED FILTER STUDIO MODAL / DRAWER
        ══════════════════════════════════════════════════════════════════ */}
        <AdvancedFilterModal
          isOpen={isFilterModalOpen}
          onClose={handleCloseFilterModal}
          filters={filters}
          priceStats={priceStats}
          totalMatching={filteredProperties.length}
          rawMatchingWithoutRadius={rawFilteredWithoutRadius.length}
          activeFiltersCount={activeFiltersCount}
          viewMode={viewMode}
          onSetFilter={setFilter}
          onToggleFeature={toggleFeature}
          onResetFilters={resetFilters}
          onSetViewMode={setViewMode}
          onLocateUser={locateUserAndCenter}
          onClearLocationZone={clearLocationZone}
        />
      </div>
    </APIProvider>
  );
}

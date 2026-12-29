import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Heart, RotateCcw } from 'lucide-react';
import type { FilterCategory, ManualAdjustments } from '../../types';
import { DEFAULT_ADJUSTMENTS } from '../../types';
import { ALL_FILTERS, FILTER_CATEGORIES } from '../../data/filters';
import { buildCssFilterString, buildLiveOverlayStyle } from '../../lib/imageProcessor';
import { useStudio } from '../../context/StudioContext';

interface FilterCarouselProps {
  selectedFilterId: string;
  onSelectFilter: (filterId: string) => void;
  previewImageUrl?: string;
  intensity: number;
  onIntensityChange: (val: number) => void;
  dark?: boolean;
  compact?: boolean;
  showIntensity?: boolean;
}

export const FilterCarousel: React.FC<FilterCarouselProps> = ({
  selectedFilterId,
  onSelectFilter,
  previewImageUrl = '/samples/sample-solo-pastel.jpg',
  intensity,
  onIntensityChange,
  dark = false,
  compact = false,
  showIntensity = true,
}) => {
  const [category, setCategory] = useState<FilterCategory>('ALL');
  const { favorites, toggleFavorite } = useStudio();
  const scrollRef = useRef<HTMLDivElement>(null);

  const visibleFilters = useMemo(() => {
    if (category === 'ALL') return ALL_FILTERS;
    if (category === 'FAVOURITES') {
      return ALL_FILTERS.filter((f) => favorites.includes(f.id));
    }
    return ALL_FILTERS.filter((f) => f.category === category);
  }, [category, favorites]);

  const scrollByAmount = (dir: number) => {
    scrollRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };

  const neutralAdj: ManualAdjustments = { ...DEFAULT_ADJUSTMENTS, filterIntensity: 100 };

  return (
    <div className="w-full select-none">
      {/* Category tabs */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`relative shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.1em] transition ${
                  active
                    ? dark
                      ? 'bg-cream-50 text-charcoal-900 shadow-sm'
                      : 'bg-charcoal-900 text-cream-50 shadow-sm'
                    : dark
                    ? 'bg-white/10 text-cream-100/75 hover:bg-white/20'
                    : 'bg-cream-200/80 text-charcoal-500 hover:bg-cream-300/80 hover:text-charcoal-800'
                }`}
              >
                <span className="flex items-center gap-1">
                  {cat.id === 'FAVOURITES' && (
                    <Heart
                      className={`h-3 w-3 ${
                        active ? 'fill-blush-400 text-blush-400' : 'text-blush-400'
                      }`}
                    />
                  )}
                  {cat.label}
                  {cat.id === 'FAVOURITES' && favorites.length > 0 && (
                    <span className="opacity-70">({favorites.length})</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Reset to Original button */}
        {selectedFilterId !== 'original' && (
          <button
            onClick={() => onSelectFilter('original')}
            className={`hidden shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition sm:flex ${
              dark
                ? 'bg-white/10 text-cream-100 hover:bg-white/20'
                : 'bg-white text-charcoal-600 ring-1 ring-charcoal-900/10 hover:text-charcoal-900'
            }`}
            title="Return to original unfiltered image"
          >
            <RotateCcw className="h-3 w-3" />
            Original
          </button>
        )}
      </div>

      {/* Horizontal Filter Strip */}
      <div className="relative">
        <button
          onClick={() => scrollByAmount(-1)}
          aria-label="Scroll filters left"
          className={`absolute -left-2 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full shadow-md transition md:flex ${
            dark
              ? 'bg-charcoal-800/90 text-cream-50 hover:bg-charcoal-700'
              : 'bg-white/95 text-charcoal-800 hover:bg-white'
          }`}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          ref={scrollRef}
          className="no-scrollbar flex gap-2.5 overflow-x-auto scroll-smooth px-0.5 py-1"
        >
          {visibleFilters.length === 0 ? (
            <div
              className={`flex w-full items-center justify-center rounded-2xl py-6 text-xs font-medium ${
                dark ? 'bg-white/5 text-cream-200/70' : 'bg-cream-200/50 text-charcoal-500'
              }`}
            >
              Tap the heart icon on any filter to build your Favourites collection.
            </div>
          ) : (
            visibleFilters.map((filter) => {
              const active = filter.id === selectedFilterId;
              const fav = favorites.includes(filter.id);
              const cssFilter = buildCssFilterString(filter, neutralAdj);
              const overlay = buildLiveOverlayStyle(filter, neutralAdj);

              return (
                <div key={filter.id} className="group relative shrink-0">
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    onClick={() => onSelectFilter(filter.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl p-1 transition ${
                      compact ? 'w-[70px]' : 'w-[80px]'
                    } ${
                      active
                        ? dark
                          ? 'bg-white/15 ring-2 ring-blush-300'
                          : 'bg-white shadow-soft ring-2 ring-charcoal-900'
                        : dark
                        ? 'hover:bg-white/10'
                        : 'hover:bg-white/70'
                    }`}
                  >
                    <div
                      className={`relative w-full overflow-hidden rounded-xl ${
                        compact ? 'h-[62px]' : 'h-[72px]'
                      }`}
                    >
                      <img
                        src={previewImageUrl}
                        alt={filter.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                        style={{ filter: cssFilter }}
                      />
                      {overlay.tintBg && (
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: overlay.tintBg,
                            mixBlendMode: overlay.blendMode as React.CSSProperties['mixBlendMode'],
                          }}
                        />
                      )}
                      {overlay.vignetteStrength > 0.08 && (
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background: `radial-gradient(circle, transparent 45%, rgba(16,12,16,${(
                              overlay.vignetteStrength * 0.68
                            ).toFixed(2)}) 100%)`,
                          }}
                        />
                      )}
                      {overlay.showVhs && (
                        <div
                          className="pointer-events-none absolute inset-0 opacity-25"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(0deg, #000 0px, #000 1px, transparent 1px, transparent 3px)',
                          }}
                        />
                      )}
                    </div>
                    <span
                      className={`w-full truncate px-0.5 text-center text-[10.5px] font-semibold leading-tight ${
                        active
                          ? dark
                            ? 'text-cream-50'
                            : 'text-charcoal-900'
                          : dark
                          ? 'text-cream-100/75'
                          : 'text-charcoal-600'
                      }`}
                    >
                      {filter.name}
                    </span>
                  </motion.button>

                  {filter.id !== 'original' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(filter.id);
                      }}
                      aria-label={fav ? `Remove ${filter.name} from favourites` : `Save ${filter.name} to favourites`}
                      className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full backdrop-blur-md transition ${
                        fav
                          ? 'bg-blush-400 text-white opacity-100 shadow-sm'
                          : 'bg-charcoal-900/45 text-white opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Heart className={`h-2.5 w-2.5 ${fav ? 'fill-white' : ''}`} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <button
          onClick={() => scrollByAmount(1)}
          aria-label="Scroll filters right"
          className={`absolute -right-2 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full shadow-md transition md:flex ${
            dark
              ? 'bg-charcoal-800/90 text-cream-50 hover:bg-charcoal-700'
              : 'bg-white/95 text-charcoal-800 hover:bg-white'
          }`}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Filter Strength Slider */}
      {showIntensity && selectedFilterId !== 'original' && (
        <div className="mt-2.5 flex items-center gap-3 px-1">
          <span
            className={`shrink-0 text-[11px] font-bold uppercase tracking-[0.12em] ${
              dark ? 'text-cream-100/70' : 'text-charcoal-500'
            }`}
          >
            Strength
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={intensity}
            onChange={(e) => onIntensityChange(Number(e.target.value))}
            className={dark ? 'studio-slider-dark' : 'studio-slider'}
          />
          <span
            className={`w-9 shrink-0 text-right font-mono text-[11px] font-semibold ${
              dark ? 'text-cream-50' : 'text-charcoal-700'
            }`}
          >
            {intensity}%
          </span>
        </div>
      )}
    </div>
  );
};

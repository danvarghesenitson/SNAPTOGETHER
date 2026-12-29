import React from 'react';
import type { BoothTemplate } from '../../types';
import { SAMPLE_IMAGES } from '../../lib/samples';

interface TemplatePreviewCardProps {
  template: BoothTemplate;
  onSelect: (template: BoothTemplate) => void;
  compact?: boolean;
}

export const TemplatePreviewCard: React.FC<TemplatePreviewCardProps> = ({
  template,
  onSelect,
  compact = false,
}) => {
  const imgs = SAMPLE_IMAGES.map((s) => s.src);

  const renderMiniFrame = () => {
    const baseStyle: React.CSSProperties = {
      backgroundColor: template.defaultFrameColor,
      color: template.textColor,
      backgroundImage:
        template.borderPattern === 'pastel-gradient'
          ? `linear-gradient(135deg, ${template.defaultFrameColor}, #FAD7DE, #FCE0CE)`
          : template.borderPattern === 'dots'
          ? 'radial-gradient(rgba(255,255,255,0.65) 1.5px, transparent 1.5px)'
          : template.borderPattern === 'grid-lines'
          ? 'linear-gradient(rgba(42,35,38,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(42,35,38,0.06) 1px, transparent 1px)'
          : undefined,
      backgroundSize:
        template.borderPattern === 'dots'
          ? '12px 12px'
          : template.borderPattern === 'grid-lines'
          ? '14px 14px'
          : undefined,
    };

    const r = Math.min(10, Math.round(template.cornerRadius * 0.55));

    if (template.layout === 'strip-4' || template.layout === 'film-reel-4') {
      return (
        <div
          style={baseStyle}
          className="relative mx-auto flex w-[108px] flex-col gap-1.5 rounded-lg p-2 shadow-strip"
        >
          {template.borderPattern === 'film-holes' && (
            <>
              <div className="pointer-events-none absolute inset-y-2 left-0.5 flex flex-col justify-between">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <span key={i} className="block h-2 w-1 rounded-[1px] bg-cream-100/80" />
                ))}
              </div>
              <div className="pointer-events-none absolute inset-y-2 right-0.5 flex flex-col justify-between">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <span key={i} className="block h-2 w-1 rounded-[1px] bg-cream-100/80" />
                ))}
              </div>
            </>
          )}
          {[0, 1, 2, 3].map((i) => (
            <img
              key={i}
              src={imgs[i]}
              alt="Sample design frame"
              style={{ borderRadius: `${r}px` }}
              className="aspect-[4/3] w-full object-cover"
            />
          ))}
          <p className="pt-0.5 text-center font-display text-[6.5px] font-semibold tracking-wider opacity-85">
            {template.defaultCaption}
          </p>
        </div>
      );
    }

    if (template.layout === 'strip-3') {
      return (
        <div
          style={baseStyle}
          className="mx-auto flex w-[118px] flex-col gap-1.5 rounded-lg p-2 shadow-strip"
        >
          {[0, 1, 2].map((i) => (
            <img
              key={i}
              src={imgs[i]}
              alt="Sample design frame"
              style={{ borderRadius: `${r}px` }}
              className="aspect-[4/3] w-full object-cover"
            />
          ))}
          <p className="pt-0.5 text-center font-display text-[6.5px] font-semibold tracking-wider opacity-85">
            {template.defaultCaption}
          </p>
        </div>
      );
    }

    if (template.layout === 'strip-2') {
      return (
        <div
          style={baseStyle}
          className="mx-auto flex w-[124px] flex-col gap-1.5 rounded-lg p-2 shadow-strip"
        >
          {[0, 2].map((i) => (
            <img
              key={i}
              src={imgs[i]}
              alt="Sample design frame"
              style={{ borderRadius: `${r}px` }}
              className="aspect-[5/4] w-full object-cover"
            />
          ))}
          <p className="pt-0.5 text-center font-display text-[7px] font-semibold tracking-wider opacity-85">
            {template.defaultCaption}
          </p>
        </div>
      );
    }

    if (
      template.layout === 'grid-4' ||
      template.layout === 'remote-grid-4' ||
      template.layout === 'remote-split-4'
    ) {
      return (
        <div style={baseStyle} className="mx-auto w-[176px] rounded-xl p-2.5 shadow-strip">
          <div className="grid grid-cols-2 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="relative overflow-hidden" style={{ borderRadius: `${r}px` }}>
                <img
                  src={imgs[i]}
                  alt="Sample design frame"
                  className={`${
                    template.layout === 'remote-split-4' ? 'aspect-[4/5]' : 'aspect-square'
                  } w-full object-cover`}
                />
                {template.mode === 'remote' && (
                  <span className="absolute bottom-1 left-1 rounded-full bg-charcoal-900/60 px-1.5 py-0.5 text-[6px] font-bold text-white">
                    {i % 2 === 0 ? 'YOU' : 'FRIEND'}
                  </span>
                )}
              </div>
            ))}
          </div>
          <p className="pt-2 text-center font-display text-[7.5px] font-semibold tracking-wider opacity-85">
            {template.defaultCaption}
          </p>
        </div>
      );
    }

    if (template.layout === 'remote-duo-2' || template.layout === 'polaroid-duo') {
      return (
        <div style={baseStyle} className="mx-auto w-[198px] rounded-xl p-2.5 shadow-strip">
          <div className="grid grid-cols-2 gap-2">
            {[1, 2].map((imgIdx, idx) => (
              <div
                key={idx}
                className={
                  template.layout === 'polaroid-duo'
                    ? `rounded-md bg-white p-1 pb-3 shadow-md ${
                        idx === 0 ? '-rotate-3' : 'rotate-3'
                      }`
                    : ''
                }
              >
                <img
                  src={imgs[imgIdx]}
                  alt="Sample design frame"
                  style={{ borderRadius: `${r}px` }}
                  className="aspect-[4/5] w-full object-cover"
                />
              </div>
            ))}
          </div>
          <p className="pt-2 text-center font-display text-[7.5px] font-semibold tracking-wider opacity-85">
            {template.defaultCaption}
          </p>
        </div>
      );
    }

    // single polaroid or editorial
    return (
      <div style={baseStyle} className="mx-auto w-[150px] rounded-xl p-2.5 pb-4 shadow-strip">
        <img
          src={template.layout === 'single-editorial' ? imgs[2] : imgs[1]}
          alt="Sample design frame"
          style={{ borderRadius: `${r}px` }}
          className="aspect-[4/5] w-full object-cover"
        />
        <p className="pt-2 text-center font-display text-[8px] font-semibold tracking-wider opacity-85">
          {template.defaultCaption}
        </p>
      </div>
    );
  };

  return (
    <button
      onClick={() => onSelect(template)}
      className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white text-left shadow-soft ring-1 ring-charcoal-900/5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-card focus:outline-none"
    >
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden bg-gradient-to-br from-cream-100 via-blush-100/40 to-lavender-100/50 ${
          compact ? 'h-[210px] p-4' : 'h-[250px] p-5'
        }`}
      >
        <div className="transition-transform duration-500 group-hover:scale-[1.04]">
          {renderMiniFrame()}
        </div>
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-charcoal-700 shadow-sm backdrop-blur-sm">
            {template.photoCount} {template.photoCount === 1 ? 'cut' : 'cuts'}
          </span>
          {template.mode === 'remote' && (
            <span className="rounded-full bg-lavender-300/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-charcoal-900 shadow-sm">
              Remote
            </span>
          )}
        </div>
        <span className="absolute bottom-2.5 right-3 rounded-full bg-charcoal-900/50 px-2 py-0.5 text-[9px] font-medium text-white backdrop-blur-sm">
          Sample Preview
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-charcoal-900">
              {template.name}
            </h3>
            <span className="text-[11px] font-semibold text-charcoal-400">{template.category}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-charcoal-500">{template.subtitle}</p>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs font-bold text-charcoal-800 transition-colors group-hover:text-studio-rose">
          <span>Use this template</span>
          <span className="transition-transform group-hover:translate-x-1">→</span>
        </div>
      </div>
    </button>
  );
};

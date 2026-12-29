import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BOOTH_TEMPLATES } from '../data/templates';
import { TemplatePreviewCard } from '../components/ui/TemplatePreviewCard';
import { useStudio } from '../context/StudioContext';
import type { BoothTemplate } from '../types';

const CATEGORIES = ['All', 'Korean', 'Pastel', 'Remote', 'Film', 'Editorial', 'Classic'] as const;

export const TemplatesPage: React.FC = () => {
  const [params] = useSearchParams();
  const initial = params.get('category') || 'All';
  const [category, setCategory] = useState<string>(initial);
  const navigate = useNavigate();
  const { setPendingTemplateId } = useStudio();

  const filtered = useMemo(() => {
    if (category === 'All') return BOOTH_TEMPLATES;
    return BOOTH_TEMPLATES.filter((t) => t.category === category);
  }, [category]);

  const handleSelect = (tpl: BoothTemplate) => {
    setPendingTemplateId(tpl.id);
    navigate(tpl.mode === 'remote' ? '/remote' : '/booth');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <span className="text-xs font-bold uppercase tracking-[0.22em] text-studio-purple">
          Studio Frames
        </span>
        <h1 className="mt-2 font-display text-4xl font-semibold text-charcoal-900 sm:text-5xl">
          Photobooth Templates
        </h1>
        <p className="mt-3 text-sm text-charcoal-500 sm:text-base">
          Choose from classic Korean 4-cuts, pastel clouds, 35mm film reels, Polaroid prints, and
          synchronized remote split frames.
        </p>
      </div>

      <div className="mt-9 flex flex-wrap justify-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`rounded-full px-4 py-2 text-xs font-bold tracking-wide transition ${
              category === cat
                ? 'bg-charcoal-900 text-cream-50 shadow-sm'
                : 'bg-white text-charcoal-600 ring-1 ring-charcoal-900/10 hover:bg-cream-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tpl) => (
          <TemplatePreviewCard key={tpl.id} template={tpl} onSelect={handleSelect} />
        ))}
      </div>
    </div>
  );
};

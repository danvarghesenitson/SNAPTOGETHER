import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Download,
  Globe2,
  Layers,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { BOOTH_TEMPLATES } from '../data/templates';
import { ALL_FILTERS, POPULAR_FILTER_IDS, getFilterById } from '../data/filters';
import { buildCssFilterString, buildLiveOverlayStyle } from '../lib/imageProcessor';
import { DEFAULT_ADJUSTMENTS, type BoothTemplate } from '../types';
import { SAMPLE_IMAGES, loadSamplePhotos } from '../lib/samples';
import { createDefaultCreationState, useStudio } from '../context/StudioContext';
import { TemplatePreviewCard } from '../components/ui/TemplatePreviewCard';

const STEPS = [
  {
    step: '01',
    title: 'Choose your booth',
    desc: 'Go solo on one phone or open a live Remote Booth with a 6-character joining code.',
    icon: Smartphone,
    bg: 'bg-blush-100 text-studio-rose',
  },
  {
    step: '02',
    title: 'Pick a studio filter',
    desc: 'Scroll 60+ Korean, retro, cinematic & aesthetic presets applied live to your camera feed.',
    icon: Sparkles,
    bg: 'bg-lavender-100 text-studio-purple',
  },
  {
    step: '03',
    title: 'Snap together',
    desc: 'Use 3s, 5s, or 10s countdowns with gentle flash — simultaneously across devices.',
    icon: Camera,
    bg: 'bg-peach-100 text-peach-400',
  },
  {
    step: '04',
    title: 'Edit & keep forever',
    desc: 'Customize frames, captions, stickers & fine-tune sliders before downloading in crisp HD.',
    icon: Download,
    bg: 'bg-cream-200 text-charcoal-800',
  },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { setPendingTemplateId, setPendingFilterId, setEditorDraft } = useStudio();

  const popularTemplates = BOOTH_TEMPLATES.filter((t) => t.popular).slice(0, 6);
  const popularFilters = POPULAR_FILTER_IDS.map((id) => getFilterById(id));

  const handleSelectTemplate = (template: BoothTemplate) => {
    setPendingTemplateId(template.id);
    if (template.mode === 'remote') {
      navigate('/remote');
    } else {
      navigate('/booth');
    }
  };

  const handleTryFilter = async (filterId: string) => {
    setPendingFilterId(filterId);
    navigate('/booth');
  };

  const handleOpenSampleInEditor = async (sampleIdx: number) => {
    const meta = SAMPLE_IMAGES[sampleIdx];
    const photos = await loadSamplePhotos(4, 'solo');
    setEditorDraft({
      photos,
      mode: 'single',
      initialState: {
        ...createDefaultCreationState(meta.defaultTemplateId, meta.defaultFilterId),
        frameColor: meta.frameColor,
        textColor: meta.frameColor === '#1E191B' ? '#FAF6F1' : '#2A2326',
        caption: meta.caption,
      },
    });
    navigate('/editor');
  };

  return (
    <div className="overflow-x-hidden">
      {/* 1. HERO SECTION */}
      <section className="relative studio-grain pb-20 pt-10 sm:pt-14 lg:pb-28 lg:pt-16">
        {/* Soft pastel studio glows */}
        <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-blush-200/50 blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-24 h-80 w-80 rounded-full bg-lavender-200/50 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-peach-200/40 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Copy */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-bold tracking-wide text-charcoal-700 shadow-sm ring-1 ring-charcoal-900/5">
              <span className="h-2 w-2 rounded-full bg-blush-400" />
              <span>60+ Aesthetic Filters · Single & Remote Rooms</span>
            </div>

            <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.06] tracking-tight text-charcoal-900 sm:text-6xl lg:text-[64px]">
              Good Times.{' '}
              <span className="italic text-studio-rose">Better Pictures.</span>{' '}
              Together.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-charcoal-600 sm:text-lg">
              Capture memories, create beautiful photo strips, and take pictures with your
              favourite people — wherever they are.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/booth"
                className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-charcoal-900 px-7 py-4 text-sm font-bold tracking-wide text-cream-50 shadow-card transition hover:-translate-y-0.5 hover:bg-studio-rose"
              >
                <Camera className="h-4 w-4" />
                <span>START PHOTOBOOTH</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                to="/remote"
                className="inline-flex items-center justify-center gap-2.5 rounded-full bg-white px-7 py-4 text-sm font-bold tracking-wide text-charcoal-900 shadow-soft ring-1 ring-charcoal-900/10 transition hover:-translate-y-0.5 hover:bg-lavender-100"
              >
                <Users className="h-4 w-4 text-studio-purple" />
                <span>CREATE A ROOM</span>
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-charcoal-500">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-studio-rose" /> Korean studio look
              </span>
              <span className="flex items-center gap-1.5">
                <Globe2 className="h-3.5 w-3.5 text-studio-purple" /> Global join codes
              </span>
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-peach-400" /> Full Canvas editor
              </span>
            </div>
          </motion.div>

          {/* Visual Hero Photobooth Showcase */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex items-center justify-center lg:col-span-6"
          >
            <div className="relative h-[470px] w-full max-w-[490px] sm:h-[520px]">
              {/* Left Tilted 4-Cut Korean Strip */}
              <div className="animate-float-slow absolute left-2 top-8 z-20 w-[160px] -rotate-6 rounded-2xl bg-cream-50 p-2.5 shadow-strip ring-1 ring-charcoal-900/5 sm:left-4 sm:w-[178px]">
                <div className="flex flex-col gap-1.5">
                  {SAMPLE_IMAGES.map((s) => (
                    <img
                      key={s.id}
                      src={s.src}
                      alt={s.alt}
                      className="aspect-[4/3] w-full rounded-lg object-cover"
                    />
                  ))}
                </div>
                <div className="mt-2.5 flex items-center justify-between px-1">
                  <span className="font-display text-[9px] font-semibold tracking-wider text-charcoal-800">
                    SEOUL MEMORIES
                  </span>
                  <span className="font-mono text-[8px] text-charcoal-400">2026.12</span>
                </div>
              </div>

              {/* Right Soft Pastel 2x2 Remote Card */}
              <div
                className="animate-float-slow absolute right-0 top-14 z-10 w-[235px] rotate-3 rounded-3xl bg-blush-200/95 p-3.5 shadow-strip ring-1 ring-white/60 sm:right-2 sm:w-[270px]"
                style={{ animationDelay: '1.5s' }}
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-charcoal-800">
                    ● Remote Room
                  </span>
                  <span className="font-mono text-[9px] font-bold text-charcoal-700">
                    CODE: K7P4M2
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { src: SAMPLE_IMAGES[1].src, name: 'YOU' },
                    { src: SAMPLE_IMAGES[2].src, name: 'MINJI' },
                    { src: SAMPLE_IMAGES[3].src, name: 'MINJI' },
                    { src: SAMPLE_IMAGES[0].src, name: 'YOU' },
                  ].map((tile, i) => (
                    <div key={i} className="relative overflow-hidden rounded-xl">
                      <img
                        src={tile.src}
                        alt="Illustrative sample remote booth tile"
                        className="aspect-[4/5] w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 rounded-full bg-charcoal-900/55 px-1.5 py-0.5 text-[7px] font-bold text-white backdrop-blur-sm">
                        {tile.name}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2.5 text-center font-display text-[10px] font-semibold tracking-wider text-charcoal-800">
                  MILES APART · SAME FRAME
                </p>
              </div>

              {/* Floating Filter Badge */}
              <div className="absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-white/95 px-4 py-2.5 shadow-card ring-1 ring-charcoal-900/5 backdrop-blur-md">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-lavender-200 text-studio-purple">
                  <Wand2 className="h-4 w-4" />
                </div>
                <div className="text-left leading-tight">
                  <p className="text-[11px] font-bold text-charcoal-900">
                    {ALL_FILTERS.length - 1}+ Pro Studio Filters
                  </p>
                  <p className="text-[10px] text-charcoal-400">
                    Illustrative Sample Previews
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. HOW SNAPTOGETHER WORKS */}
      <section className="border-y border-charcoal-900/5 bg-white/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-studio-rose">
              Simple Studio Flow
            </span>
            <h2 className="mt-2 font-display text-3xl font-semibold text-charcoal-900 sm:text-4xl">
              How SnapTogether works
            </h2>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: idx * 0.08 }}
                  className="rounded-3xl bg-cream-50 p-6 shadow-soft ring-1 ring-charcoal-900/5"
                >
                  <div className="flex items-center justify-between">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${item.bg}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-charcoal-300">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-charcoal-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-charcoal-500">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3 & 4. SINGLE-DEVICE + REMOTE BOOTH INTRODUCTION */}
      <section className="py-20">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          {/* Single Device Card */}
          <div className="group relative overflow-hidden rounded-4xl bg-gradient-to-br from-blush-100 via-cream-50 to-peach-100 p-8 shadow-soft ring-1 ring-charcoal-900/5 sm:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-studio-rose shadow-sm">
              <Smartphone className="h-3.5 w-3.5" /> Single-Device Booth
            </span>
            <h3 className="mt-5 font-display text-3xl font-semibold text-charcoal-900">
              A Korean self-photo studio in your pocket.
            </h3>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-charcoal-600">
              Switch front or rear camera, choose 1–4 shots, pick a 3s/5s/10s countdown, toggle
              flash, and preview 60+ filters live before capturing and editing in full resolution.
            </p>
            <div className="mt-7 flex items-center gap-4">
              <Link
                to="/booth"
                className="inline-flex items-center gap-2 rounded-full bg-charcoal-900 px-6 py-3 text-xs font-bold tracking-wide text-cream-50 transition hover:bg-studio-rose"
              >
                Open Camera Booth <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                onClick={() => handleOpenSampleInEditor(0)}
                className="text-xs font-bold text-charcoal-700 underline decoration-charcoal-300 underline-offset-4 hover:text-studio-rose"
              >
                Try Editor with Sample
              </button>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3">
              <img
                src={SAMPLE_IMAGES[0].src}
                alt={SAMPLE_IMAGES[0].alt}
                className="aspect-[4/3] w-full rounded-2xl object-cover shadow-soft transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <img
                src={SAMPLE_IMAGES[1].src}
                alt={SAMPLE_IMAGES[1].alt}
                className="aspect-[4/3] w-full rounded-2xl object-cover shadow-soft transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
          </div>

          {/* Remote Friends Card */}
          <div className="group relative overflow-hidden rounded-4xl bg-gradient-to-br from-lavender-100 via-cream-50 to-cream-200 p-8 shadow-soft ring-1 ring-charcoal-900/5 sm:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-studio-purple shadow-sm">
              <Globe2 className="h-3.5 w-3.5" /> Remote Friends Booth
            </span>
            <h3 className="mt-5 font-display text-3xl font-semibold text-charcoal-900">
              Take pictures together from anywhere in the world.
            </h3>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-charcoal-600">
              Create a private room, share a 6-character code, sync countdowns in real time, and
              combine both camera feeds into one adorable shared photobooth strip.
            </p>
            <div className="mt-7 flex items-center gap-4">
              <Link
                to="/remote"
                className="inline-flex items-center gap-2 rounded-full bg-studio-purple px-6 py-3 text-xs font-bold tracking-wide text-white transition hover:bg-charcoal-900"
              >
                Create or Join Room <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/templates?category=Remote"
                className="text-xs font-bold text-charcoal-700 underline decoration-charcoal-300 underline-offset-4 hover:text-studio-purple"
              >
                View Remote Frames
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3">
              <img
                src={SAMPLE_IMAGES[2].src}
                alt={SAMPLE_IMAGES[2].alt}
                className="aspect-[4/3] w-full rounded-2xl object-cover shadow-soft transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <img
                src={SAMPLE_IMAGES[3].src}
                alt={SAMPLE_IMAGES[3].alt}
                className="aspect-[4/3] w-full rounded-2xl object-cover shadow-soft transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. POPULAR TEMPLATES */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.22em] text-studio-purple">
                Curated Frames
              </span>
              <h2 className="mt-2 font-display text-3xl font-semibold text-charcoal-900 sm:text-4xl">
                Popular photobooth templates
              </h2>
            </div>
            <Link
              to="/templates"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-charcoal-800 shadow-sm ring-1 ring-charcoal-900/10 hover:bg-cream-200"
            >
              <Layers className="h-3.5 w-3.5" /> See all 12 templates
            </Link>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {popularTemplates.map((tpl) => (
              <TemplatePreviewCard
                key={tpl.id}
                template={tpl}
                onSelect={handleSelectTemplate}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 6. POPULAR FILTERS */}
      <section className="border-y border-charcoal-900/5 bg-white/75 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.22em] text-studio-rose">
                60+ Studio Color Grades
              </span>
              <h2 className="mt-2 font-display text-3xl font-semibold text-charcoal-900 sm:text-4xl">
                Popular aesthetic filters
              </h2>
              <p className="mt-2 text-sm text-charcoal-500">
                Every preset is baked permanently via Canvas when you export — never just a CSS
                preview.
              </p>
            </div>
            <Link
              to="/booth"
              className="inline-flex items-center gap-1.5 rounded-full bg-charcoal-900 px-5 py-2.5 text-xs font-bold text-cream-50 hover:bg-studio-rose"
            >
              Try all 60+ filters →
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {popularFilters.map((filter) => {
              const adj = { ...DEFAULT_ADJUSTMENTS, filterIntensity: 100 };
              const cssFilter = buildCssFilterString(filter, adj);
              const ov = buildLiveOverlayStyle(filter, adj);
              return (
                <button
                  key={filter.id}
                  onClick={() => handleTryFilter(filter.id)}
                  className="group flex flex-col overflow-hidden rounded-3xl bg-cream-50 p-2 text-left shadow-soft ring-1 ring-charcoal-900/5 transition hover:-translate-y-1 hover:shadow-card"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl">
                    <img
                      src={SAMPLE_IMAGES[1].src}
                      alt={`Sample preview with ${filter.name} filter`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      style={{ filter: cssFilter }}
                    />
                    {ov.tintBg && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: ov.tintBg,
                          mixBlendMode: ov.blendMode as React.CSSProperties['mixBlendMode'],
                        }}
                      />
                    )}
                    {ov.vignetteStrength > 0.08 && (
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `radial-gradient(circle, transparent 45%, rgba(16,12,16,${(
                            ov.vignetteStrength * 0.65
                          ).toFixed(2)}) 100%)`,
                        }}
                      />
                    )}
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-charcoal-900/55 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                      {filter.category}
                    </span>
                  </div>
                  <div className="px-2 pb-2 pt-3">
                    <p className="font-display text-base font-semibold text-charcoal-900">
                      {filter.name}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-charcoal-500">
                      {filter.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. RECENTLY CREATED SAMPLE DESIGNS */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.22em] text-charcoal-400">
                Illustrative Studio Gallery
              </span>
              <h2 className="mt-2 font-display text-3xl font-semibold text-charcoal-900 sm:text-4xl">
                Sample designs to remix
              </h2>
              <p className="mt-2 text-sm text-charcoal-500">
                These are illustrative sample creations built with SnapTogether frames. Open any one
                in the editor to customize filters, stickers & captions.
              </p>
            </div>
            <Link
              to="/creations"
              className="text-xs font-bold text-charcoal-700 underline decoration-charcoal-300 underline-offset-4 hover:text-studio-rose"
            >
              View my real creations →
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SAMPLE_IMAGES.map((sample, idx) => (
              <div
                key={sample.id}
                className="group overflow-hidden rounded-3xl bg-white p-3 shadow-soft ring-1 ring-charcoal-900/5 transition hover:-translate-y-1 hover:shadow-card"
              >
                <div className="relative overflow-hidden rounded-2xl">
                  <img
                    src={sample.src}
                    alt={sample.alt}
                    className="aspect-[3/4] w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-charcoal-900/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                    Sample Design
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between px-1">
                  <div>
                    <p className="font-display text-base font-semibold text-charcoal-900">
                      {sample.label}
                    </p>
                    <p className="text-[11px] text-charcoal-400">
                      {getFilterById(sample.defaultFilterId).name}
                    </p>
                  </div>
                  <button
                    onClick={() => handleOpenSampleInEditor(idx)}
                    className="rounded-full bg-cream-200 px-3 py-1.5 text-[11px] font-bold text-charcoal-800 transition hover:bg-charcoal-900 hover:text-cream-50"
                  >
                    Remix
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. CALL TO ACTION */}
      <section className="px-4 pb-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-4xl bg-charcoal-900 px-6 py-16 text-center text-cream-50 shadow-strip sm:px-12">
          <div className="mx-auto max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold tracking-wider text-blush-200">
              <Sparkles className="h-3.5 w-3.5" /> Ready to snap?
            </span>
            <h2 className="mt-5 font-display text-4xl font-semibold leading-tight sm:text-5xl">
              Your next favourite memory is one countdown away.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-cream-200/80 sm:text-base">
              Open the camera right in your browser or invite someone special across the world with
              a single room code.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                to="/booth"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-cream-50 px-8 py-4 text-sm font-bold text-charcoal-900 transition hover:bg-blush-200"
              >
                <Camera className="h-4 w-4" /> START PHOTOBOOTH
              </Link>
              <Link
                to="/remote"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-8 py-4 text-sm font-bold text-cream-50 ring-1 ring-white/20 transition hover:bg-white/20"
              >
                <Users className="h-4 w-4" /> CREATE A ROOM
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

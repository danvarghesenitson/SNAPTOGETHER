import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Download,
  Eye,
  Heart,
  LayoutTemplate,
  Palette,
  QrCode,
  RotateCcw,
  Save,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sticker,
  Trash2,
} from 'lucide-react';
import type { CreationState, ManualAdjustments, StickerId } from '../types';
import { DEFAULT_ADJUSTMENTS } from '../types';
import { BOOTH_TEMPLATES, FRAME_COLOR_SWATCHES, STICKER_OPTIONS, getTemplateById } from '../data/templates';
import { getFilterById } from '../data/filters';
import { downloadCanvasImage, renderCompositeCreation } from '../lib/imageProcessor';
import { publishSharedPhoto } from '../lib/sharing';
import { loadSamplePhotos } from '../lib/samples';
import { createDefaultCreationState, useStudio } from '../context/StudioContext';
import { FilterCarousel } from '../components/filters/FilterCarousel';
import { MemoryQrPanel } from '../components/editor/MemoryQrPanel';

type EditorTab = 'memory' | 'filters' | 'adjust' | 'frame' | 'stickers';

interface SliderDef {
  key: keyof ManualAdjustments;
  label: string;
  min: number;
  max: number;
  unit?: string;
}

const ADJUSTMENT_SLIDERS: SliderDef[] = [
  { key: 'filterIntensity', label: 'Filter Intensity', min: 0, max: 100, unit: '%' },
  { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
  { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'warmth', label: 'Warmth / Temp', min: -50, max: 50 },
  { key: 'tint', label: 'Tint (Green / Pink)', min: -50, max: 50 },
  { key: 'exposure', label: 'Exposure', min: -50, max: 50 },
  { key: 'highlights', label: 'Highlights', min: -50, max: 50 },
  { key: 'shadows', label: 'Shadows', min: -50, max: 50 },
  { key: 'fade', label: 'Fade / Matte', min: 0, max: 100 },
  { key: 'sharpen', label: 'Sharpen / Clarity', min: 0, max: 100 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
  { key: 'grain', label: 'Film Grain', min: 0, max: 100 },
  { key: 'bloom', label: 'Soft Glow / Bloom', min: 0, max: 100 },
  { key: 'blur', label: 'Soft Blur', min: 0, max: 10 },
  { key: 'hueRotate', label: 'Hue Shift', min: -180, max: 180, unit: '°' },
];

function hydrateCreationState(input?: Partial<CreationState>): CreationState {
  const base = createDefaultCreationState(
    input?.templateId || 'seoul-4cut',
    input?.filterId || 'korean-studio',
    input?.shareSettings?.shareId
  );
  if (!input) return base;
  return {
    ...base,
    ...input,
    memoryCaption: input.memoryCaption ?? {
      ...base.memoryCaption,
      text: input.caption ?? base.memoryCaption.text,
    },
    dateConfig: input.dateConfig ?? {
      ...base.dateConfig,
      enabled: input.showDate ?? base.dateConfig.enabled,
    },
    qrConfig: input.qrConfig ?? base.qrConfig,
    shareSettings: input.shareSettings ?? base.shareSettings,
  };
}

export const EditorPage: React.FC = () => {
  const navigate = useNavigate();
  const { editorDraft, setEditorDraft, saveCreation, notify, favorites, toggleFavorite } =
    useStudio();

  const [tab, setTab] = useState<EditorTab>(() =>
    (editorDraft?.initialState?.templateId || 'seoul-4cut') === 'seoul-4cut'
      ? 'memory'
      : 'filters'
  );
  const [state, setState] = useState<CreationState>(() =>
    hydrateCreationState(editorDraft?.initialState)
  );
  const [showOriginal, setShowOriginal] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  const renderCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync draft when navigated from Booth / Remote / Creations
  useEffect(() => {
    if (editorDraft?.initialState) {
      setState(hydrateCreationState(editorDraft.initialState));
    }
  }, [editorDraft]);

  const photos = editorDraft?.photos ?? [];

  const updateAdjustment = (key: keyof ManualAdjustments, val: number) => {
    setState((prev) => ({
      ...prev,
      adjustments: { ...prev.adjustments, [key]: val },
    }));
  };

  const resetAdjustments = () => {
    setState((prev) => ({
      ...prev,
      adjustments: { ...DEFAULT_ADJUSTMENTS, filterIntensity: prev.adjustments.filterIntensity },
    }));
    notify('Adjustments reset', 'neutral');
  };

  const resetAllToOriginal = () => {
    setState((prev) => ({
      ...prev,
      filterId: 'original',
      adjustments: { ...DEFAULT_ADJUSTMENTS },
    }));
    notify('Returned to original unfiltered look', 'neutral');
  };

  // Re-render REAL Canvas composite (debounced slightly for smooth slider scrubbing)
  useEffect(() => {
    if (!photos.length) return;
    let cancelled = false;
    setIsRendering(true);

    const timer = window.setTimeout(async () => {
      try {
        const effectiveState: CreationState = showOriginal
          ? { ...state, filterId: 'original', adjustments: { ...DEFAULT_ADJUSTMENTS } }
          : state;
        const canvas = await renderCompositeCreation(photos, effectiveState, { maxScale: 1 });
        if (!cancelled) {
          renderCanvasRef.current = canvas;
          setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.88));
        }
      } catch (err) {
        console.warn('Composite render error:', err);
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [photos, state, showOriginal]);

  const handleLoadSamples = async () => {
    const samplePhotos = await loadSamplePhotos(4, 'solo');
    setEditorDraft({
      photos: samplePhotos,
      mode: 'single',
      initialState: createDefaultCreationState('seoul-4cut', 'korean-studio'),
    });
    notify('Sample photos loaded into editor!', 'neutral');
  };

  const handleAddSticker = (sticker: StickerId) => {
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const next = {
      id,
      sticker,
      x: 0.18 + Math.random() * 0.64,
      y: 0.12 + Math.random() * 0.7,
      scale: 1,
      rotation: Math.round((Math.random() - 0.5) * 26),
    };
    setState((prev) => ({ ...prev, stickers: [...prev.stickers, next] }));
    setSelectedStickerId(id);
  };

  const handleUpdateSticker = (
    id: string,
    patch: Partial<{ x: number; y: number; scale: number; rotation: number }>
  ) => {
    setState((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleRemoveSticker = (id: string) => {
    setState((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((s) => s.id !== id),
    }));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const renderFinalExportCanvas = useCallback(async () => {
    return renderCompositeCreation(photos, state, { maxScale: 1.5, forExport: true });
  }, [photos, state]);

  const handleDownload = async (format: 'png' | 'jpeg') => {
    if (!photos.length) return;
    notify(`Preparing high-res ${format.toUpperCase()}…`, 'neutral');
    const canvas = await renderFinalExportCanvas();

    // Ensure QR target exists & points to this exact exported photo when Unlisted + QR enabled
    if (
      state.shareSettings.visibility === 'unlisted' &&
      state.qrConfig.enabled &&
      state.qrConfig.includeInExport
    ) {
      const tpl = getTemplateById(state.templateId);
      const id = editorDraft?.existingId || `cr_${Date.now().toString(36)}`;
      await publishSharedPhoto({
        id,
        title: (state.memoryCaption.enabled && state.memoryCaption.text.trim()) || `${tpl.name} Strip`,
        mode: editorDraft?.mode || 'single',
        createdAt: new Date().toISOString(),
        compositeDataUrl: canvas.toDataURL('image/png'),
        photos,
        state,
        roomCode: editorDraft?.roomCode,
        partnerName: editorDraft?.partnerName,
        shareId: state.shareSettings.shareId,
        visibility: state.shareSettings.visibility,
        allowDownload: state.shareSettings.allowDownload,
        version: state.shareSettings.version,
      });
    }

    downloadCanvasImage(canvas, `snaptogether-${state.shareSettings.shareId}`, format);
    notify(`Downloaded filtered ${format.toUpperCase()}!`, 'success');
  };

  const handleSaveCreation = async () => {
    if (!photos.length) return;
    setIsSaving(true);
    try {
      const nextVersion = editorDraft?.existingId
        ? state.shareSettings.version + 1
        : state.shareSettings.version;
      const updatedState: CreationState = {
        ...state,
        caption: state.memoryCaption.enabled ? state.memoryCaption.text : '',
        showDate: state.dateConfig.enabled,
        shareSettings: {
          ...state.shareSettings,
          version: nextVersion,
        },
      };
      // Render AFTER shareId is finalized so the QR code baked inside matches the saved record
      const canvas = await renderCompositeCreation(photos, updatedState, {
        maxScale: 1.5,
        forExport: true,
      });
      const compositeDataUrl = canvas.toDataURL('image/png');
      const tpl = getTemplateById(updatedState.templateId);
      const id = editorDraft?.existingId || `cr_${Date.now().toString(36)}`;
      setState(updatedState);
      await saveCreation({
        id,
        title:
          (updatedState.memoryCaption.enabled && updatedState.memoryCaption.text.trim()) ||
          `${tpl.name} Strip`,
        mode: editorDraft?.mode || 'single',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        compositeDataUrl,
        photos,
        state: updatedState,
        roomCode: editorDraft?.roomCode,
        partnerName: editorDraft?.partnerName,
        shareId: updatedState.shareSettings.shareId,
        visibility: updatedState.shareSettings.visibility,
        allowDownload: updatedState.shareSettings.allowDownload,
        version: nextVersion,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleShare = async () => {
    try {
      const canvas = await renderFinalExportCanvas();
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob && navigator.share) {
        const file = new File([blob], 'snaptogether.png', { type: 'image/png' });
        await navigator.share({
          title: 'SNAPTOGETHER Creation',
          text: 'Check out our photobooth strip made on SnapTogether ✨',
          files: [file],
        });
        return;
      }
      await navigator.clipboard.writeText(window.location.origin);
      notify('Link copied! Download the PNG to share directly.', 'neutral');
    } catch {
      notify('Share cancelled', 'neutral');
    }
  };

  if (!photos.length) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-24 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-lavender-200 text-studio-purple">
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="mt-6 font-display text-4xl font-semibold text-charcoal-900">
          Photo Editor Studio
        </h1>
        <p className="mt-3 text-sm text-charcoal-500">
          Capture photos in the booth or load our illustrative studio sample set to explore all 60+
          filters, 16 manual adjustments, frames, and stickers.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={() => navigate('/booth')}
            className="inline-flex items-center gap-2 rounded-full bg-charcoal-900 px-6 py-3.5 text-xs font-bold text-cream-50 hover:bg-studio-rose"
          >
            <Camera className="h-4 w-4" /> Open PhotoBooth
          </button>
          <button
            onClick={handleLoadSamples}
            className="inline-flex items-center gap-2 rounded-full bg-blush-200 px-6 py-3.5 text-xs font-bold text-charcoal-900 hover:bg-blush-300"
          >
            <Sparkles className="h-4 w-4" /> Load Studio Samples
          </button>
        </div>
      </div>
    );
  }

  const activeFilter = getFilterById(state.filterId);
  const isFav = favorites.includes(activeFilter.id);
  const selectedSticker = state.stickers.find((s) => s.id === selectedStickerId);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Action Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-semibold text-charcoal-900 sm:text-3xl">
              Studio Editor
            </h1>
            <span className="rounded-full bg-blush-100 px-2.5 py-0.5 text-[11px] font-bold text-studio-rose">
              {activeFilter.name}
            </span>
          </div>
          <p className="text-xs text-charcoal-500">
            Live Canvas preview — downloads permanently bake every filter &amp; adjustment
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSaveCreation}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-charcoal-800 shadow-sm ring-1 ring-charcoal-900/10 hover:bg-lavender-100 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5 text-studio-purple" />
            {isSaving ? 'Saving...' : 'Save'}
          </button>
          <button
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-charcoal-800 shadow-sm ring-1 ring-charcoal-900/10 hover:bg-cream-200"
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>
          <button
            onClick={() => handleDownload('jpeg')}
            className="inline-flex items-center gap-1.5 rounded-full bg-cream-200 px-4 py-2.5 text-xs font-bold text-charcoal-900 hover:bg-cream-300"
          >
            <Download className="h-3.5 w-3.5" /> JPG
          </button>
          <button
            onClick={() => handleDownload('png')}
            className="inline-flex items-center gap-1.5 rounded-full bg-charcoal-900 px-5 py-2.5 text-xs font-bold text-cream-50 shadow-sm hover:bg-studio-rose"
          >
            <Download className="h-3.5 w-3.5" /> Download PNG
          </button>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LIVE COMPOSITE PREVIEW */}
        <div className="flex flex-col items-center justify-center rounded-4xl bg-gradient-to-br from-cream-200/70 via-cream-100 to-blush-100/40 p-6 ring-1 ring-charcoal-900/5 lg:col-span-6 xl:col-span-7">
          <div className="mb-3 flex w-full max-w-md items-center justify-between">
            <button
              onMouseDown={() => setShowOriginal(true)}
              onMouseUp={() => setShowOriginal(false)}
              onMouseLeave={() => setShowOriginal(false)}
              onTouchStart={() => setShowOriginal(true)}
              onTouchEnd={() => setShowOriginal(false)}
              onClick={() => setShowOriginal((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold shadow-sm transition ${
                showOriginal
                  ? 'bg-charcoal-900 text-cream-50'
                  : 'bg-white text-charcoal-700 ring-1 ring-charcoal-900/10'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {showOriginal ? 'Showing Original' : 'Compare Original'}
            </button>

            <div className="flex items-center gap-2">
              {activeFilter.id !== 'original' && (
                <button
                  onClick={() => toggleFavorite(activeFilter.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold shadow-sm transition ${
                    isFav
                      ? 'bg-blush-400 text-white'
                      : 'bg-white text-charcoal-600 ring-1 ring-charcoal-900/10'
                  }`}
                >
                  <Heart className={`h-3 w-3 ${isFav ? 'fill-white' : ''}`} />
                  {isFav ? 'Saved' : 'Favourite'}
                </button>
              )}
              {isRendering && (
                <span className="text-[11px] font-semibold text-charcoal-400">Rendering…</span>
              )}
            </div>
          </div>

          <div className="relative flex max-h-[68vh] w-full items-center justify-center">
            {previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt="Live photobooth composite preview"
                className="max-h-[66vh] w-auto max-w-full rounded-xl object-contain shadow-strip transition-opacity"
              />
            ) : (
              <div className="flex h-[420px] w-[240px] items-center justify-center rounded-2xl bg-white/80">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-studio-rose border-t-transparent" />
              </div>
            )}
          </div>
        </div>

        {/* EDITING CONTROLS PANEL */}
        <div className="flex flex-col rounded-4xl bg-white p-5 shadow-soft ring-1 ring-charcoal-900/5 lg:col-span-6 xl:col-span-5">
          {/* Tabs */}
          <div className="grid grid-cols-5 gap-1 rounded-2xl bg-cream-200/80 p-1">
            {[
              { id: 'memory' as const, label: 'Text & QR', icon: QrCode },
              { id: 'filters' as const, label: 'Filters', icon: Sparkles },
              { id: 'adjust' as const, label: 'Adjust', icon: SlidersHorizontal },
              { id: 'frame' as const, label: 'Frame', icon: LayoutTemplate },
              { id: 'stickers' as const, label: 'Stickers', icon: Sticker },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[10px] font-bold transition ${
                    active
                      ? 'bg-white text-charcoal-900 shadow-sm'
                      : 'text-charcoal-500 hover:text-charcoal-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="mt-5 max-h-[58vh] flex-1 overflow-y-auto pr-1">
            {tab === 'memory' && (
              <MemoryQrPanel
                memoryCaption={state.memoryCaption}
                dateConfig={state.dateConfig}
                qrConfig={state.qrConfig}
                shareSettings={state.shareSettings}
                isRemote={editorDraft?.mode === 'remote'}
                onChangeCaption={(memoryCaption) =>
                  setState((prev) => ({
                    ...prev,
                    memoryCaption,
                    caption: memoryCaption.enabled ? memoryCaption.text : '',
                  }))
                }
                onChangeDate={(dateConfig) =>
                  setState((prev) => ({
                    ...prev,
                    dateConfig,
                    showDate: dateConfig.enabled,
                  }))
                }
                onChangeQr={(qrConfig) => setState((prev) => ({ ...prev, qrConfig }))}
                onChangeShare={(shareSettings) =>
                  setState((prev) => ({ ...prev, shareSettings }))
                }
                onNotify={notify}
              />
            )}

            {tab === 'filters' && (
              <div className="space-y-4">
                <FilterCarousel
                  selectedFilterId={state.filterId}
                  onSelectFilter={(id) => setState((prev) => ({ ...prev, filterId: id }))}
                  previewImageUrl={photos[0].originalDataUrl}
                  intensity={state.adjustments.filterIntensity}
                  onIntensityChange={(v) => updateAdjustment('filterIntensity', v)}
                />
                <div className="rounded-2xl bg-cream-100 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg font-semibold text-charcoal-900">
                        {activeFilter.name}
                      </p>
                      <p className="text-xs text-charcoal-500">{activeFilter.description}</p>
                    </div>
                    <button
                      onClick={resetAllToOriginal}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-charcoal-700 ring-1 ring-charcoal-900/10 hover:bg-blush-100"
                    >
                      <RotateCcw className="h-3 w-3" /> Original
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'adjust' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold text-charcoal-900">
                    Manual Adjustments
                  </h3>
                  <button
                    onClick={resetAdjustments}
                    className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-3 py-1 text-[11px] font-bold text-charcoal-700 hover:bg-cream-300"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset Sliders
                  </button>
                </div>
                <div className="space-y-3.5">
                  {ADJUSTMENT_SLIDERS.map((sl) => {
                    const value = state.adjustments[sl.key];
                    return (
                      <div key={sl.key}>
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                          <span className="font-semibold text-charcoal-700">{sl.label}</span>
                          <span className="font-mono text-[11px] font-bold text-charcoal-500">
                            {value > 0 && sl.min < 0 ? '+' : ''}
                            {value}
                            {sl.unit ?? ''}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={sl.min}
                          max={sl.max}
                          value={value}
                          onChange={(e) => updateAdjustment(sl.key, Number(e.target.value))}
                          className="studio-slider"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'frame' && (
              <div className="space-y-5">
                {/* Templates */}
                <div>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-[0.15em] text-charcoal-400">
                    Layout Template
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {BOOTH_TEMPLATES.map((tpl) => {
                      const active = tpl.id === state.templateId;
                      return (
                        <button
                          key={tpl.id}
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              templateId: tpl.id,
                              frameColor: tpl.defaultFrameColor,
                              textColor: tpl.textColor,
                              cornerRadius: tpl.cornerRadius,
                            }))
                          }
                          className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                            active
                              ? 'bg-charcoal-900 text-cream-50'
                              : 'bg-cream-100 text-charcoal-700 hover:bg-cream-200'
                          }`}
                        >
                          <span
                            className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15"
                            style={{ backgroundColor: tpl.defaultFrameColor }}
                          />
                          <span className="truncate">{tpl.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Swatches */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.15em] text-charcoal-400">
                      <Palette className="h-3.5 w-3.5" /> Frame Color
                    </h3>
                    <input
                      type="color"
                      value={state.frameColor}
                      onChange={(e) => setState((prev) => ({ ...prev, frameColor: e.target.value }))}
                      className="h-7 w-10 cursor-pointer rounded-lg border-0 bg-transparent"
                      title="Custom frame color"
                    />
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {FRAME_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.value}
                        title={sw.name}
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            frameColor: sw.value,
                            textColor: sw.text,
                          }))
                        }
                        className={`h-9 w-full rounded-xl ring-1 transition hover:scale-105 ${
                          state.frameColor === sw.value
                            ? 'ring-2 ring-charcoal-900 ring-offset-2'
                            : 'ring-charcoal-900/15'
                        }`}
                        style={{ backgroundColor: sw.value }}
                      />
                    ))}
                  </div>
                </div>

                {/* Caption & Corners */}
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-[0.15em] text-charcoal-400">
                      Bottom Caption
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={state.caption}
                      onChange={(e) => setState((prev) => ({ ...prev, caption: e.target.value }))}
                      placeholder="Write a sweet caption..."
                      className="mt-1.5 w-full rounded-xl border border-charcoal-900/10 bg-cream-50 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-studio-purple"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-semibold text-charcoal-700">Photo Corner Radius</span>
                      <span className="font-mono text-charcoal-500">{state.cornerRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      value={state.cornerRadius}
                      onChange={(e) =>
                        setState((prev) => ({ ...prev, cornerRadius: Number(e.target.value) }))
                      }
                      className="studio-slider"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setState((prev) => ({ ...prev, showDate: !prev.showDate }))}
                      className={`rounded-xl py-2.5 text-xs font-bold transition ${
                        state.showDate
                          ? 'bg-charcoal-900 text-cream-50'
                          : 'bg-cream-200 text-charcoal-600'
                      }`}
                    >
                      Date Stamp: {state.showDate ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => setState((prev) => ({ ...prev, showBrand: !prev.showBrand }))}
                      className={`rounded-xl py-2.5 text-xs font-bold transition ${
                        state.showBrand
                          ? 'bg-charcoal-900 text-cream-50'
                          : 'bg-cream-200 text-charcoal-600'
                      }`}
                    >
                      Studio Mark: {state.showBrand ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'stickers' && (
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-charcoal-400">
                  Tap to Stamp on Your Strip
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {STICKER_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => handleAddSticker(st.id)}
                      className="flex flex-col items-center gap-1.5 rounded-2xl bg-cream-100 p-3 text-center transition hover:bg-blush-100"
                    >
                      <span
                        className="h-5 w-5 rounded-full shadow-sm"
                        style={{ backgroundColor: st.color }}
                      />
                      <span className="text-[11px] font-bold text-charcoal-800">{st.label}</span>
                    </button>
                  ))}
                </div>

                {state.stickers.length > 0 && (
                  <div className="space-y-3 border-t border-charcoal-900/10 pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-charcoal-700">
                        Placed Stickers ({state.stickers.length})
                      </span>
                      <button
                        onClick={() => setState((prev) => ({ ...prev, stickers: [] }))}
                        className="text-[11px] font-bold text-studio-rose hover:underline"
                      >
                        Clear All
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {state.stickers.map((s, i) => (
                        <button
                          key={s.id}
                          onClick={() => setSelectedStickerId(s.id)}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                            selectedStickerId === s.id
                              ? 'bg-charcoal-900 text-cream-50'
                              : 'bg-cream-200 text-charcoal-700'
                          }`}
                        >
                          <span>#{i + 1} {s.sticker}</span>
                          <Trash2
                            className="h-3 w-3 opacity-75 hover:text-blush-300"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSticker(s.id);
                            }}
                          />
                        </button>
                      ))}
                    </div>

                    {selectedSticker && (
                      <div className="space-y-2.5 rounded-2xl bg-cream-100 p-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] font-semibold text-charcoal-600">
                              Horizontal (X)
                            </label>
                            <input
                              type="range"
                              min={0.08}
                              max={0.92}
                              step={0.01}
                              value={selectedSticker.x}
                              onChange={(e) =>
                                handleUpdateSticker(selectedSticker.id, {
                                  x: Number(e.target.value),
                                })
                              }
                              className="studio-slider mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-charcoal-600">
                              Vertical (Y)
                            </label>
                            <input
                              type="range"
                              min={0.06}
                              max={0.94}
                              step={0.01}
                              value={selectedSticker.y}
                              onChange={(e) =>
                                handleUpdateSticker(selectedSticker.id, {
                                  y: Number(e.target.value),
                                })
                              }
                              className="studio-slider mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-charcoal-600">
                              Scale
                            </label>
                            <input
                              type="range"
                              min={0.5}
                              max={2.2}
                              step={0.05}
                              value={selectedSticker.scale}
                              onChange={(e) =>
                                handleUpdateSticker(selectedSticker.id, {
                                  scale: Number(e.target.value),
                                })
                              }
                              className="studio-slider mt-1"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-charcoal-600">
                              Rotate
                            </label>
                            <input
                              type="range"
                              min={-180}
                              max={180}
                              value={selectedSticker.rotation}
                              onChange={(e) =>
                                handleUpdateSticker(selectedSticker.id, {
                                  rotation: Number(e.target.value),
                                })
                              }
                              className="studio-slider mt-1"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

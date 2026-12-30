import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Check,
  FlipHorizontal2,
  ImagePlus,
  LayoutTemplate,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import type { AspectMode, CapturedPhoto } from '../types';
import { DEFAULT_ADJUSTMENTS } from '../types';
import { getFilterById } from '../data/filters';
import { BOOTH_TEMPLATES, getTemplateById } from '../data/templates';
import { buildCssFilterString, buildLiveOverlayStyle } from '../lib/imageProcessor';
import { loadSamplePhotos } from '../lib/samples';
import { createDefaultCreationState, useStudio } from '../context/StudioContext';
import { FilterCarousel } from '../components/filters/FilterCarousel';

const COUNTDOWN_OPTIONS: Array<3 | 5 | 10> = [3, 5, 10];
const COUNT_OPTIONS: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];

export const BoothPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    pendingTemplateId,
    setPendingTemplateId,
    pendingFilterId,
    setPendingFilterId,
    setEditorDraft,
    notify,
  } = useStudio();

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [templateId, setTemplateId] = useState<string>(pendingTemplateId || 'seoul-4cut');
  const [filterId, setFilterId] = useState<string>(pendingFilterId || 'korean-studio');
  const [intensity, setIntensity] = useState<number>(100);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [aspect, setAspect] = useState<AspectMode>('portrait');
  const [photoCount, setPhotoCount] = useState<1 | 2 | 3 | 4>(
    getTemplateById(pendingTemplateId || 'seoul-4cut').photoCount
  );
  const [countdownSec, setCountdownSec] = useState<3 | 5 | 10>(3);
  const [flashEnabled, setFlashEnabled] = useState<boolean>(true);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [isCapturingSequence, setIsCapturingSequence] = useState<boolean>(false);
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null);
  const [showTemplateDrawer, setShowTemplateDrawer] = useState(false);

  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string>('');
  const [liveThumb, setLiveThumb] = useState<string>('/samples/sample-solo-pastel.jpg');

  // Clear one-shot pending presets
  useEffect(() => {
    if (pendingTemplateId) setPendingTemplateId(null);
    if (pendingFilterId) setPendingFilterId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async (mode: 'user' | 'environment') => {
    stopCamera();
    setCameraState('starting');
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError('Camera API is unavailable in this browser. Upload photos or use studio samples.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState('ready');
    } catch {
      setCameraState('error');
      setCameraError(
        'Camera permission was declined or no camera was detected. You can still upload photos or test with studio samples.'
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera(facingMode);
    return () => stopCamera();
  }, [facingMode, startCamera, stopCamera]);

  // Always ensure the active MediaStream is attached once <video> is mounted/ready
  useEffect(() => {
    const v = videoRef.current;
    const stream = streamRef.current;
    if (!v || !stream) return;
    if (v.srcObject !== stream) {
      v.srcObject = stream;
    }
    v.play().catch(() => undefined);
  }, [cameraState, facingMode]);

  // Periodically sample a tiny unfiltered frame for live filter carousel thumbnails
  useEffect(() => {
    if (cameraState !== 'ready') return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      const c = document.createElement('canvas');
      c.width = 120;
      c.height = 120;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const size = Math.min(v.videoWidth, v.videoHeight);
      const sx = (v.videoWidth - size) / 2;
      const sy = (v.videoHeight - size) / 2;
      if (facingMode === 'user') {
        ctx.translate(120, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, sx, sy, size, size, 0, 0, 120, 120);
      setLiveThumb(c.toDataURL('image/jpeg', 0.65));
    }, 1800);
    return () => window.clearInterval(id);
  }, [cameraState, facingMode]);

  const activeFilter = getFilterById(filterId);
  const liveAdj = { ...DEFAULT_ADJUSTMENTS, filterIntensity: intensity };
  const cssFilter = buildCssFilterString(activeFilter, liveAdj);
  const liveOverlay = buildLiveOverlayStyle(activeFilter, liveAdj);

  const captureSingleFrame = useCallback((): CapturedPhoto | null => {
    const v = videoRef.current;
    if (!v || v.readyState < 2) return null;

    const targetRatio = aspect === 'portrait' ? 3 / 4 : 4 / 3;
    const vw = v.videoWidth || 720;
    const vh = v.videoHeight || 960;
    const srcRatio = vw / vh;

    let sw = vw;
    let sh = vh;
    if (srcRatio > targetRatio) {
      sw = vh * targetRatio;
    } else {
      sh = vw / targetRatio;
    }
    const sx = (vw - sw) / 2;
    const sy = (vh - sh) / 2;

    const outW = aspect === 'portrait' ? 900 : 1200;
    const outH = aspect === 'portrait' ? 1200 : 900;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // ALWAYS save the original unfiltered photo so users can re-edit non-destructively!
    if (facingMode === 'user') {
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, outW, outH);

    if (flashEnabled) {
      setIsFlashing(true);
      window.setTimeout(() => setIsFlashing(false), 420);
    }

    return {
      id: `shot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      originalDataUrl: canvas.toDataURL('image/jpeg', 0.92),
      width: outW,
      height: outH,
      aspect,
      takenAt: new Date().toISOString(),
      owner: 'solo',
    };
  }, [aspect, facingMode, flashEnabled]);

  const runCountdownAndCapture = useCallback(async () => {
    if (isCapturingSequence || cameraState !== 'ready') return;
    const targetSlot = retakeIndex;
    const remaining =
      targetSlot !== null ? 1 : Math.max(0, photoCount - photos.length);
    if (remaining <= 0) {
      notify('All shots captured! Retake any slot or continue to editor.', 'neutral');
      return;
    }

    setIsCapturingSequence(true);

    for (let s = 0; s < remaining; s++) {
      for (let t = countdownSec; t >= 1; t--) {
        setCountdownValue(t);
        await new Promise((res) => window.setTimeout(res, 950));
      }
      setCountdownValue(null);

      const shot = captureSingleFrame();
      if (shot) {
        if (targetSlot !== null) {
          setPhotos((prev) => prev.map((p, i) => (i === targetSlot ? shot : p)));
          setRetakeIndex(null);
        } else {
          setPhotos((prev) => [...prev, shot]);
        }
      }
      if (s < remaining - 1) {
        await new Promise((res) => window.setTimeout(res, 650));
      }
    }

    setCountdownValue(null);
    setIsCapturingSequence(false);
    notify('Photos captured! Review or continue to Editor.', 'success');
  }, [
    cameraState,
    captureSingleFrame,
    countdownSec,
    isCapturingSequence,
    notify,
    photoCount,
    photos.length,
    retakeIndex,
  ]);

  const handleUploadFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, photoCount);
    if (!files.length) return;
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const img = new Image();
        img.onload = () => {
          setPhotos((prev) => {
            if (prev.length >= photoCount) return prev;
            return [
              ...prev,
              {
                id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                originalDataUrl: dataUrl,
                width: img.width,
                height: img.height,
                aspect: img.width >= img.height ? 'landscape' : 'portrait',
                takenAt: new Date().toISOString(),
                owner: 'solo',
              },
            ];
          });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
    notify('Photo added to session!', 'success');
  };

  const handleLoadSamples = async () => {
    const samples = await loadSamplePhotos(photoCount, 'solo');
    setPhotos(samples);
    notify(`Loaded ${photoCount} studio sample photos for testing`, 'neutral');
  };

  const handleDeletePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
    if (retakeIndex === idx) setRetakeIndex(null);
  };

  const handleRetake = (idx: number) => {
    setRetakeIndex(idx);
    notify(`Ready to retake slot #${idx + 1}. Tap the shutter!`, 'neutral');
  };

  const handleContinueToEditor = () => {
    if (photos.length === 0) {
      notify('Capture or upload at least 1 photo first', 'error');
      return;
    }
    const tpl = getTemplateById(templateId);
    setEditorDraft({
      photos,
      mode: 'single',
      initialState: {
        ...createDefaultCreationState(tpl.id, filterId),
        frameColor: tpl.defaultFrameColor,
        textColor: tpl.textColor,
        caption: tpl.defaultCaption,
        cornerRadius: tpl.cornerRadius,
        adjustments: { ...DEFAULT_ADJUSTMENTS, filterIntensity: intensity },
      },
    });
    navigate('/editor');
  };

  const selectedTemplate = getTemplateById(templateId);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-charcoal-900 text-cream-50">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUploadFiles}
        className="hidden"
      />

      {/* Flash overlay */}
      {isFlashing && (
        <div className="animate-flash pointer-events-none fixed inset-0 z-50 bg-white" />
      )}

      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-3 py-3 sm:px-6 sm:py-5 lg:grid lg:grid-cols-12 lg:gap-6">
        {/* LEFT / MAIN CAMERA STAGE */}
        <div className="flex flex-col gap-3 lg:col-span-8">
          {/* Top Booth Bar */}
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-xs font-bold text-cream-50 backdrop-blur-md transition hover:bg-white/20"
            >
              <X className="h-4 w-4" />
              <span>Exit</span>
            </button>

            <button
              onClick={() => setShowTemplateDrawer(true)}
              className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2 text-xs font-semibold text-cream-50 backdrop-blur-md transition hover:bg-white/20"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-blush-300" />
              <span className="max-w-[130px] truncate">{selectedTemplate.name}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setFlashEnabled((f) => !f)}
                aria-label="Toggle flash"
                className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition ${
                  flashEnabled
                    ? 'bg-peach-300 text-charcoal-900'
                    : 'bg-white/10 text-cream-200'
                }`}
              >
                {flashEnabled ? <Zap className="h-4 w-4" /> : <ZapOff className="h-4 w-4" />}
              </button>
              <button
                onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                aria-label="Switch camera"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-cream-50 backdrop-blur-md transition hover:bg-white/20"
              >
                <FlipHorizontal2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Live Preview Frame */}
          <div
            className={`relative mx-auto w-full overflow-hidden rounded-3xl bg-black shadow-strip ring-1 ring-white/10 ${
              aspect === 'portrait'
                ? 'max-w-[430px] aspect-[3/4]'
                : 'max-w-[680px] aspect-[4/3]'
            }`}
          >
            {/* Keep <video> always mounted so streamRef attaches reliably before cameraState becomes ready */}
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onLoadedMetadata={(e) => {
                e.currentTarget.play().catch(() => undefined);
              }}
              className={`h-full w-full object-cover transition-[filter,opacity] duration-200 ${
                cameraState === 'ready' ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
              style={{
                transform: facingMode === 'user' ? 'scaleX(-1)' : undefined,
                filter: cssFilter,
              }}
            />

            {cameraState === 'ready' && (
              <>
                {/* Live overlay approximation matching Canvas output */}
                {liveOverlay.tintBg && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: liveOverlay.tintBg,
                      mixBlendMode: liveOverlay.blendMode as React.CSSProperties['mixBlendMode'],
                    }}
                  />
                )}
                {liveOverlay.vignetteStrength > 0.05 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(circle, transparent 42%, rgba(12,8,10,${(
                        liveOverlay.vignetteStrength * 0.72
                      ).toFixed(2)}) 100%)`,
                    }}
                  />
                )}
                {liveOverlay.bloomOpacity > 0.05 && (
                  <div
                    className="pointer-events-none absolute inset-0 bg-white mix-blend-screen"
                    style={{ opacity: liveOverlay.bloomOpacity * 0.25 }}
                  />
                )}
                {liveOverlay.showVhs && (
                  <div
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(0deg, #000 0px, #000 1px, transparent 1px, transparent 4px)',
                    }}
                  />
                )}
              </>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex h-full flex-col items-center justify-center gap-3 bg-charcoal-900/90 p-6 text-center">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-blush-300 border-t-transparent" />
                <p className="text-sm font-medium text-cream-200/80">Opening studio camera…</p>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex h-full flex-col items-center justify-center gap-4 bg-gradient-to-b from-charcoal-800 to-charcoal-900 p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-blush-300">
                  <Camera className="h-7 w-7" />
                </div>
                <div>
                  <p className="font-display text-xl font-semibold text-cream-50">
                    Camera Preview Unavailable
                  </p>
                  <p className="mt-2 max-w-xs text-xs leading-relaxed text-cream-200/70">
                    {cameraError}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    onClick={() => startCamera(facingMode)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-cream-50 hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Camera
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-blush-300 px-4 py-2 text-xs font-bold text-charcoal-900 hover:bg-blush-200"
                  >
                    <ImagePlus className="h-3.5 w-3.5" /> Upload Photos
                  </button>
                  <button
                    onClick={handleLoadSamples}
                    className="inline-flex items-center gap-1.5 rounded-full bg-lavender-300 px-4 py-2 text-xs font-bold text-charcoal-900 hover:bg-lavender-200"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Use Studio Samples
                  </button>
                </div>
              </div>
            )}

            {/* Active Filter Tag */}
            <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-charcoal-900/60 px-3 py-1 text-[11px] font-semibold text-cream-50 backdrop-blur-md">
              <Sparkles className="h-3 w-3 text-blush-300" />
              <span>{activeFilter.name}</span>
            </div>

            {/* Shot Progress Tag */}
            <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-charcoal-900/60 px-3 py-1 font-mono text-[11px] font-bold text-cream-50 backdrop-blur-md">
              {photos.length} / {photoCount}
            </div>

            {/* Retake Indicator */}
            {retakeIndex !== null && (
              <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-blush-400 px-3 py-1 text-[11px] font-bold text-white shadow-md">
                Retaking Slot #{retakeIndex + 1}
              </div>
            )}

            {/* Countdown Number */}
            <AnimatePresence>
              {countdownValue !== null && (
                <motion.div
                  key={countdownValue}
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.5 }}
                  transition={{ duration: 0.35 }}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20"
                >
                  <span className="font-display text-8xl font-semibold text-white drop-shadow-[0_10px_25px_rgba(0,0,0,0.45)] sm:text-9xl">
                    {countdownValue}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Filter Carousel directly below camera preview */}
          <div className="rounded-3xl bg-white/5 p-3 ring-1 ring-white/10 backdrop-blur-md">
            <FilterCarousel
              selectedFilterId={filterId}
              onSelectFilter={setFilterId}
              previewImageUrl={liveThumb}
              intensity={intensity}
              onIntensityChange={setIntensity}
              dark
              compact
            />
          </div>

          {/* Primary Camera Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white/5 px-4 py-3.5 ring-1 ring-white/10">
            {/* Countdown & Aspect */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
                <Timer className="ml-1.5 h-3.5 w-3.5 text-cream-200/70" />
                {COUNTDOWN_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    onClick={() => setCountdownSec(sec)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                      countdownSec === sec
                        ? 'bg-cream-50 text-charcoal-900'
                        : 'text-cream-200/70 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
              <button
                onClick={() => setAspect((a) => (a === 'portrait' ? 'landscape' : 'portrait'))}
                className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-cream-50 hover:bg-white/20"
              >
                {aspect === 'portrait' ? '3:4' : '4:3'}
              </button>
            </div>

            {/* Big Shutter Button */}
            <button
              onClick={runCountdownAndCapture}
              disabled={isCapturingSequence || cameraState !== 'ready'}
              aria-label="Capture photo"
              className="group relative flex h-16 w-16 items-center justify-center rounded-full border-4 border-cream-50 bg-white/20 transition active:scale-90 disabled:opacity-40"
            >
              <span className="h-12 w-12 rounded-full bg-cream-50 transition group-hover:scale-95 group-hover:bg-blush-200" />
            </button>

            {/* Upload / Photo Count */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-cream-50 transition hover:bg-white/20"
                title="Upload photos from device"
              >
                <ImagePlus className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-0.5 rounded-full bg-white/10 p-1">
                {COUNT_OPTIONS.map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setPhotoCount(c);
                      setPhotos((prev) => prev.slice(0, c));
                    }}
                    className={`h-7 w-7 rounded-full text-[11px] font-bold transition ${
                      photoCount === c
                        ? 'bg-blush-300 text-charcoal-900'
                        : 'text-cream-200/70 hover:text-white'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR — CAPTURED SHOTS & CONTINUE */}
        <aside className="flex flex-col gap-4 rounded-3xl bg-white/5 p-5 ring-1 ring-white/10 lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-cream-50">Captured Shots</h2>
              <p className="text-xs text-cream-200/60">
                Originals are saved so you can re-filter anytime
              </p>
            </div>
            {photos.length > 0 && (
              <button
                onClick={() => setPhotos([])}
                className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-cream-200 hover:bg-white/20"
              >
                Clear
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: photoCount }).map((_, idx) => {
              const photo = photos[idx];
              const isRetaking = retakeIndex === idx;
              return (
                <div
                  key={idx}
                  className={`group relative overflow-hidden rounded-2xl border ${
                    isRetaking
                      ? 'border-blush-400 ring-2 ring-blush-400/50'
                      : photo
                      ? 'border-white/15'
                      : 'border-dashed border-white/20 bg-white/5'
                  } ${aspect === 'portrait' ? 'aspect-[3/4]' : 'aspect-[4/3]'}`}
                >
                  {photo ? (
                    <>
                      <img
                        src={photo.originalDataUrl}
                        alt={`Captured shot ${idx + 1}`}
                        className="h-full w-full object-cover"
                        style={{ filter: cssFilter }}
                      />
                      <span className="absolute left-2 top-2 rounded-full bg-charcoal-900/65 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        #{idx + 1}
                      </span>
                      <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                        <button
                          onClick={() => handleRetake(idx)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-full bg-charcoal-900/80 py-1.5 text-[10px] font-bold text-white backdrop-blur-md hover:bg-studio-purple"
                        >
                          <RotateCcw className="h-3 w-3" /> Retake
                        </button>
                        <button
                          onClick={() => handleDeletePhoto(idx)}
                          aria-label="Delete shot"
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-charcoal-900/80 text-blush-300 backdrop-blur-md hover:bg-studio-rose hover:text-white"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1 text-cream-200/40">
                      <span className="font-mono text-xs font-bold">0{idx + 1}</span>
                      <span className="text-[10px]">Waiting</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-auto space-y-2.5 pt-2">
            <button
              onClick={handleContinueToEditor}
              disabled={photos.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blush-300 py-4 text-sm font-extrabold tracking-wide text-charcoal-900 shadow-glow transition hover:bg-blush-200 disabled:opacity-35"
            >
              <span>OPEN IN EDITOR</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              onClick={handleLoadSamples}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 text-xs font-bold text-cream-100 transition hover:bg-white/20"
            >
              <Sparkles className="h-3.5 w-3.5 text-lavender-300" />
              Fill with Studio Sample Photos
            </button>
          </div>
        </aside>
      </div>

      {/* Template Picker Modal */}
      <AnimatePresence>
        {showTemplateDrawer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowTemplateDrawer(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          >
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-cream-50 p-6 text-charcoal-900 shadow-strip"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-2xl font-semibold">Choose a Template</h3>
                <button
                  onClick={() => setShowTemplateDrawer(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-cream-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {BOOTH_TEMPLATES.map((tpl) => {
                  const active = tpl.id === templateId;
                  return (
                    <button
                      key={tpl.id}
                      onClick={() => {
                        setTemplateId(tpl.id);
                        setPhotoCount(tpl.photoCount);
                        setPhotos((prev) => prev.slice(0, tpl.photoCount));
                        setShowTemplateDrawer(false);
                      }}
                      className={`relative rounded-2xl p-3 text-left transition ${
                        active
                          ? 'bg-charcoal-900 text-cream-50 shadow-sm'
                          : 'bg-white text-charcoal-800 ring-1 ring-charcoal-900/10 hover:bg-cream-200/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="h-5 w-5 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: tpl.defaultFrameColor }}
                        />
                        {active && <Check className="h-4 w-4 text-blush-300" />}
                      </div>
                      <p className="mt-2 font-display text-sm font-semibold">{tpl.name}</p>
                      <p className={`text-[10.5px] ${active ? 'text-cream-200/70' : 'text-charcoal-400'}`}>
                        {tpl.photoCount} {tpl.photoCount === 1 ? 'cut' : 'cuts'} · {tpl.category}
                      </p>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

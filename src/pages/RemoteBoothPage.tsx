import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FlipHorizontal2,
  Globe2,
  LogOut,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  RotateCcw,
  Timer,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { CapturedPhoto, SharedRoomDesign } from '../types';
import { DEFAULT_ADJUSTMENTS, formatTodayKoreanDate } from '../types';
import { BOOTH_TEMPLATES, getTemplateById } from '../data/templates';
import { getFilterById } from '../data/filters';
import { buildCssFilterString, buildLiveOverlayStyle } from '../lib/imageProcessor';
import { generateSecureShareId } from '../lib/sharing';
import { createClientId, generateRoomCode } from '../lib/remoteRoom';
import { isSupabaseConfigured } from '../lib/supabase';
import { createDefaultCreationState, useStudio } from '../context/StudioContext';
import { FilterCarousel } from '../components/filters/FilterCarousel';
import { MemoryQrPanel } from '../components/editor/MemoryQrPanel';
import { useWebRTCBooth, type CaptureScheduleEvent } from '../hooks/useWebRTCBooth';

const REMOTE_TEMPLATES = BOOTH_TEMPLATES.filter((t) => t.mode === 'remote' || t.photoCount === 4);

function createDefaultSharedDesign(caption = 'Miles apart · same frame ♡'): SharedRoomDesign {
  return {
    shareId: generateSecureShareId(),
    memoryCaption: {
      enabled: true,
      text: caption,
      font: 'fraunces',
      fontSize: 28,
      color: '#FAF6F1',
      align: 'center',
      letterSpacing: 0.5,
    },
    dateConfig: {
      enabled: true,
      text: formatTodayKoreanDate(),
      font: 'mono',
      fontSize: 15,
    },
    qrConfig: {
      enabled: false,
      size: 132,
      position: 'center',
      includeInExport: true,
      showLabel: true,
      labelText: 'SCAN TO VIEW THIS MEMORY ♡',
    },
    visibility: 'private',
    allowDownload: true,
  };
}

export const RemoteBoothPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const {
    displayName,
    setDisplayName,
    pendingTemplateId,
    setPendingTemplateId,
    setEditorDraft,
    notify,
  } = useStudio();

  const [nameInput, setNameInput] = useState(displayName || '');
  const [joinCodeInput, setJoinCodeInput] = useState((params.get('code') || '').toUpperCase());
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    pendingTemplateId && getTemplateById(pendingTemplateId).mode === 'remote'
      ? pendingTemplateId
      : 'remote-split-4'
  );
  const [countdownSec, setCountdownSec] = useState<3 | 5 | 10>(3);
  const [photoCount, setPhotoCount] = useState<2 | 4>(
    getTemplateById(
      pendingTemplateId && getTemplateById(pendingTemplateId).mode === 'remote'
        ? pendingTemplateId
        : 'remote-split-4'
    ).photoCount === 2
      ? 2
      : 4
  );

  // Active room session identity
  const [clientId] = useState(() => createClientId());
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<'host' | 'guest'>('host');
  const [sharedFilterId, setSharedFilterId] = useState<string>('korean-studio');
  const [sharedDesign, setSharedDesign] = useState<SharedRoomDesign>(() =>
    createDefaultSharedDesign()
  );

  // Synchronized capture state
  const [shots, setShots] = useState<CapturedPhoto[]>([]);
  const [countdownVal, setCountdownVal] = useState<number | null>(null);
  const [activeRoundLabel, setActiveRoundLabel] = useState<string>('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);

  const timersRef = useRef<number[]>([]);
  const activeRoundRef = useRef<string>('');

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    if (pendingTemplateId) setPendingTemplateId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => clearScheduledTimers();
  }, [clearScheduledTimers]);

  // Ref for capture function so callback passed to hook always reads latest state
  const executeScheduleRef = useRef<(s: CaptureScheduleEvent, isInitiator: boolean) => void>(
    () => undefined
  );

  const rtc = useWebRTCBooth({
    roomCode,
    clientId,
    displayName: nameInput.trim() || (myRole === 'host' ? 'Host' : 'Friend'),
    role: myRole,
    onFilterChange: (fid) => setSharedFilterId(fid),
    onTemplateChange: (tplId, count) => {
      setSelectedTemplateId(tplId);
      setPhotoCount(count);
    },
    onSharedDesignSync: (design) => setSharedDesign(design),
    onCaptureSchedule: (schedule) => executeScheduleRef.current(schedule, false),
    onShotCaptured: (_roundId, shot) => {
      setShots((prev) => {
        if (prev.some((s) => s.id === shot.id)) return prev;
        return [...prev, shot].sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));
      });
    },
    onRoomReset: () => {
      clearScheduledTimers();
      setShots([]);
      setCountdownVal(null);
      setIsCapturing(false);
      setActiveRoundLabel('');
    },
    onNotify: notify,
  });

  // Synchronized scheduled capture engine using clockOffsetMs compensation!
  executeScheduleRef.current = (schedule: CaptureScheduleEvent, isInitiator: boolean) => {
    clearScheduledTimers();
    activeRoundRef.current = schedule.roundId;
    setShots([]);
    setIsCapturing(true);

    const shotsPerPerson = schedule.photoCount / 2;
    // Convert initiator's target timestamp into our local Date.now() clock
    const localFirstCaptureAt = isInitiator
      ? schedule.firstCaptureAt
      : schedule.firstCaptureAt - rtc.clockOffsetMs;

    for (let round = 0; round < shotsPerPerson; round++) {
      const targetCaptureAt = localFirstCaptureAt + round * schedule.intervalMs;

      // Schedule countdown numbers (3, 2, 1...) relative to exact target timestamp
      for (let sec = schedule.countdownSeconds; sec >= 1; sec--) {
        const displayAt = targetCaptureAt - sec * 1000;
        const delay = Math.max(0, displayAt - Date.now());
        const tId = window.setTimeout(() => {
          setActiveRoundLabel(
            shotsPerPerson > 1 ? `Pose ${round + 1} of ${shotsPerPerson}` : 'Smile together!'
          );
          setCountdownVal(sec);
        }, delay);
        timersRef.current.push(tId);
      }

      // Schedule the actual frame grab at the exact target timestamp
      const captureDelay = Math.max(0, targetCaptureAt - Date.now());
      const capId = window.setTimeout(() => {
        setCountdownVal(null);
        setIsFlashing(true);
        window.setTimeout(() => setIsFlashing(false), 380);

        const slotIdx = myRole === 'host' ? round * 2 : round * 2 + 1;
        const shot = rtc.captureLocalHighResFrame(myRole, slotIdx);
        if (shot) {
          setShots((prev) => {
            if (prev.some((s) => s.id === shot.id)) return prev;
            return [...prev, shot].sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));
          });
          rtc.bridgeRef.current?.send({
            type: 'shot-captured',
            roundId: schedule.roundId,
            shot,
          });
        } else {
          notify('Could not capture local frame — check camera permission', 'error');
        }

        if (round === shotsPerPerson - 1) {
          const doneId = window.setTimeout(() => {
            setIsCapturing(false);
            setActiveRoundLabel('');
            notify('Captured together! Review your combined photos below.', 'success');
          }, 450);
          timersRef.current.push(doneId);
        }
      }, captureDelay);
      timersRef.current.push(capId);
    }
  };

  // Lobby actions
  const handleCreateRoom = () => {
    const cleanName = nameInput.trim() || 'Host';
    setDisplayName(cleanName);
    setNameInput(cleanName);
    const code = generateRoomCode();
    const tpl = getTemplateById(selectedTemplateId);
    const count: 2 | 4 = tpl.photoCount === 2 ? 2 : 4;
    setMyRole('host');
    setPhotoCount(count);
    setSharedDesign(createDefaultSharedDesign(tpl.defaultCaption));
    setShots([]);
    setRoomCode(code);
    notify(`Room ${code} created! Share the code with your friend.`, 'success');
  };

  const handleJoinRoom = () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (code.length !== 6) {
      notify('Enter a valid 6-character room code', 'error');
      return;
    }
    const cleanName = nameInput.trim() || 'Friend';
    setDisplayName(cleanName);
    setNameInput(cleanName);
    setMyRole('guest');
    setShots([]);
    setRoomCode(code);
    notify(`Joining room ${code}…`, 'neutral');
  };

  const handleLeaveRoom = () => {
    clearScheduledTimers();
    setRoomCode(null);
    setShots([]);
    setCountdownVal(null);
    setIsCapturing(false);
    setActiveRoundLabel('');
  };

  // Initiator clicks CAPTURE TOGETHER
  const handleCaptureTogether = async () => {
    if (!rtc.canCaptureTogether || isCapturing || !roomCode) return;
    const roundId = `rnd_${Date.now().toString(36)}`;
    // Add 450ms network buffer so both phones receive the schedule before T-countdown begins
    const firstCaptureAt = Date.now() + countdownSec * 1000 + 450;
    const intervalMs = countdownSec * 1000 + 1800;

    const schedule: CaptureScheduleEvent = {
      initiatorId: clientId,
      roundId,
      firstCaptureAt,
      countdownSeconds: countdownSec,
      photoCount,
      intervalMs,
    };

    await rtc.bridgeRef.current?.send({
      type: 'capture-schedule',
      ...schedule,
    });

    executeScheduleRef.current(schedule, true);
  };

  const handleUpdateSharedDesign = (next: SharedRoomDesign) => {
    setSharedDesign(next);
    rtc.bridgeRef.current?.send({ type: 'shared-design-sync', sharedDesign: next });
  };

  const handleOpenInEditor = () => {
    if (shots.length === 0 || !roomCode) return;
    const tpl = getTemplateById(selectedTemplateId);
    setEditorDraft({
      photos: shots,
      mode: 'remote',
      roomCode,
      partnerName: rtc.remotePeer?.name,
      initialState: {
        ...createDefaultCreationState(tpl.id, sharedFilterId, sharedDesign.shareId),
        frameColor: tpl.defaultFrameColor,
        textColor: tpl.textColor,
        caption: sharedDesign.memoryCaption.enabled ? sharedDesign.memoryCaption.text : '',
        showDate: sharedDesign.dateConfig.enabled,
        cornerRadius: tpl.cornerRadius,
        memoryCaption: {
          ...sharedDesign.memoryCaption,
          color: sharedDesign.memoryCaption.color || tpl.textColor,
        },
        dateConfig: sharedDesign.dateConfig,
        qrConfig: sharedDesign.qrConfig,
        shareSettings: {
          shareId: sharedDesign.shareId,
          visibility: sharedDesign.visibility,
          allowDownload: sharedDesign.allowDownload,
          version: 1,
        },
      },
    });
    navigate('/editor');
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    await navigator.clipboard.writeText(roomCode);
    notify(`Copied room code ${roomCode}!`, 'success');
  };

  const handleCopyInvite = async () => {
    if (!roomCode) return;
    await navigator.clipboard.writeText(`${window.location.origin}/remote?code=${roomCode}`);
    notify('Copied invite link!', 'success');
  };

  // =========================================================================
  // LOBBY SCREEN
  // =========================================================================
  if (!roomCode) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-lavender-100 px-3.5 py-1.5 text-xs font-bold text-studio-purple">
            <Globe2 className="h-3.5 w-3.5" />
            <span>
              {isSupabaseConfigured
                ? 'Live WebRTC + Supabase Signaling Active'
                : 'Local Multi-Tab WebRTC Mode (Add Supabase for Global Calls)'}
            </span>
          </div>
          <h1 className="mt-4 font-display text-4xl font-semibold text-charcoal-900 sm:text-5xl">
            Live Video PhotoBooth
          </h1>
          <p className="mt-3 text-sm text-charcoal-500 sm:text-base">
            Connect face-to-face over real-time WebRTC video, see each other live, count down
            together, and capture one shared photobooth strip at the exact same moment.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-md">
          <label className="text-xs font-bold uppercase tracking-[0.15em] text-charcoal-400">
            Your Display Name
          </label>
          <input
            type="text"
            maxLength={18}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="e.g. Dan or Minji"
            className="mt-1.5 w-full rounded-2xl border border-charcoal-900/10 bg-white px-4 py-3.5 text-sm font-semibold shadow-sm outline-none focus:border-studio-purple"
          />
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {/* Create Room */}
          <div className="flex flex-col rounded-4xl bg-gradient-to-br from-lavender-100 via-white to-blush-100/60 p-7 shadow-soft ring-1 ring-charcoal-900/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-studio-purple text-white shadow-sm">
              <Video className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-semibold text-charcoal-900">
              Create a New Room
            </h2>
            <p className="mt-1.5 text-sm text-charcoal-500">
              Start a private live video booth and send your friend the 6-character code.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2">
              {REMOTE_TEMPLATES.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setPhotoCount(tpl.photoCount === 2 ? 2 : 4);
                  }}
                  className={`rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                    selectedTemplateId === tpl.id
                      ? 'bg-charcoal-900 text-cream-50'
                      : 'bg-white text-charcoal-700 ring-1 ring-charcoal-900/10'
                  }`}
                >
                  <p className="truncate">{tpl.name}</p>
                  <p className="text-[10px] opacity-65">{tpl.photoCount} cuts</p>
                </button>
              ))}
            </div>

            <button
              onClick={handleCreateRoom}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-charcoal-900 py-4 text-sm font-bold text-cream-50 transition hover:bg-studio-purple"
            >
              <span>Create Room &amp; Get Code</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Join Room */}
          <div className="flex flex-col rounded-4xl bg-white p-7 shadow-soft ring-1 ring-charcoal-900/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blush-200 text-studio-rose shadow-sm">
              <UserPlus className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-semibold text-charcoal-900">
              Join with a Code
            </h2>
            <p className="mt-1.5 text-sm text-charcoal-500">
              Enter your friend&apos;s 6-character code to establish a direct live video stream.
            </p>

            <input
              type="text"
              maxLength={6}
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. K7P4M2"
              className="mt-6 w-full rounded-2xl border border-charcoal-900/15 bg-cream-50 py-4 text-center font-mono text-2xl font-bold tracking-[0.28em] text-charcoal-900 outline-none focus:border-studio-rose"
            />

            <button
              onClick={handleJoinRoom}
              disabled={joinCodeInput.trim().length !== 6}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-blush-400 py-4 text-sm font-bold text-white transition hover:bg-studio-rose disabled:opacity-40"
            >
              <span>Join Live Booth</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE WEBRTC MULTIPLAYER VIDEO BOOTH
  // =========================================================================
  const activeFilter = getFilterById(sharedFilterId);
  const cssFilter = buildCssFilterString(activeFilter, DEFAULT_ADJUSTMENTS);
  const liveOverlay = buildLiveOverlayStyle(activeFilter, DEFAULT_ADJUSTMENTS);

  const phaseColor =
    rtc.phase === 'video_connected'
      ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/30'
      : rtc.phase === 'connection_failed'
      ? 'bg-rose-500/20 text-rose-300 ring-rose-400/30'
      : rtc.phase === 'reconnecting'
      ? 'bg-amber-500/20 text-amber-200 ring-amber-400/30'
      : 'bg-lavender-300/20 text-lavender-200 ring-lavender-300/30';

  const captureDisabledReason = !rtc.remotePeer
    ? 'Waiting for your friend to join'
    : rtc.cameraState !== 'ready'
    ? 'Allow your camera to continue'
    : !rtc.remotePeer.cameraReady
    ? `Waiting for ${rtc.remotePeer.name}'s camera`
    : !(rtc.remoteStream && rtc.remoteVideoPlaying)
    ? 'Waiting for live WebRTC video connection…'
    : !rtc.localReady
    ? 'Tap Ready when you’re set'
    : !rtc.remotePeer.ready
    ? `Waiting for ${rtc.remotePeer.name} to tap Ready`
    : '';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-charcoal-900 px-3 py-4 text-cream-50 sm:px-6 lg:px-8">
      {isFlashing && (
        <div className="animate-flash pointer-events-none fixed inset-0 z-50 bg-white" />
      )}

      <div className="mx-auto max-w-6xl space-y-4">
        {/* Top Room & Honest Connection Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-3xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-wide ring-1 ${phaseColor}`}
            >
              {rtc.phase === 'video_connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : rtc.phase === 'connection_failed' ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Radio className="h-3.5 w-3.5 animate-pulse" />
              )}
              {rtc.phaseLabel}
              {rtc.phase === 'video_connected' && rtc.rttMs !== null && (
                <span className="ml-1 font-mono text-[10px] opacity-80">{rtc.rttMs}ms</span>
              )}
            </span>

            <button
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 font-mono text-xs font-bold tracking-[0.2em] text-cream-50 hover:bg-white/20"
            >
              {roomCode} <Copy className="h-3 w-3 opacity-70" />
            </button>

            <button
              onClick={handleCopyInvite}
              className="hidden rounded-full bg-lavender-300/20 px-3 py-1.5 text-[11px] font-bold text-lavender-200 hover:bg-lavender-300/30 sm:inline-flex"
            >
              Copy Invite
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {rtc.remotePeer && (rtc.phase === 'connection_failed' || rtc.phase === 'reconnecting') && (
              <button
                onClick={rtc.reconnectVideo}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1.5 text-xs font-bold text-charcoal-900 hover:bg-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reconnect
              </button>
            )}
            <button
              onClick={handleLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-cream-200 hover:bg-studio-rose hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Leave
            </button>
          </div>
        </div>

        {/* Helpful TURN notice when running Supabase without TURN credentials */}
        {rtc.transport === 'supabase' && !rtc.hasTurn && (
          <div className="flex items-center gap-2 rounded-2xl bg-amber-500/10 px-4 py-2 text-[11px] text-amber-200/90 ring-1 ring-amber-400/20">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              Using STUN only. If mobile/carrier networks block direct P2P video, add{' '}
              <code className="font-mono">VITE_TURN_URL</code>,{' '}
              <code className="font-mono">VITE_TURN_USERNAME</code>, and{' '}
              <code className="font-mono">VITE_TURN_CREDENTIAL</code>.
            </span>
          </div>
        )}

        {/* DUAL LIVE WEBRTC VIDEO STAGE (Side-by-side on desktop AND compact dual grid on mobile) */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          {/* LEFT: PERSON A (YOU — LOCAL CAMERA) */}
          <div className="relative aspect-[3/4] max-h-[520px] w-full overflow-hidden rounded-3xl bg-black ring-1 ring-white/15">
            <video
              ref={rtc.localVideoRef}
              playsInline
              muted
              autoPlay
              onLoadedMetadata={(e) => e.currentTarget.play().catch(() => undefined)}
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                rtc.cameraState === 'ready' ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
              style={{
                transform: rtc.facingMode === 'user' ? 'scaleX(-1)' : undefined,
                filter: cssFilter,
              }}
            />

            {rtc.cameraState === 'ready' && liveOverlay.tintBg && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: liveOverlay.tintBg,
                  mixBlendMode: liveOverlay.blendMode as React.CSSProperties['mixBlendMode'],
                }}
              />
            )}

            {rtc.cameraState !== 'ready' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-charcoal-800/95 p-4 text-center">
                {rtc.cameraState === 'requesting' ? (
                  <>
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blush-300 border-t-transparent" />
                    <p className="text-xs font-semibold text-cream-100">
                      Requesting camera permission…
                    </p>
                  </>
                ) : (
                  <>
                    <VideoOff className="h-8 w-8 text-blush-300" />
                    <p className="max-w-xs text-[11px] leading-relaxed text-cream-200/80">
                      {rtc.cameraError || 'Camera inactive'}
                    </p>
                    <button
                      onClick={() => rtc.startLocalCamera(rtc.facingMode)}
                      className="rounded-full bg-blush-300 px-4 py-2 text-[11px] font-bold text-charcoal-900 hover:bg-blush-200"
                    >
                      Enable Camera
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Local overlay badges */}
            <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-1">
              <span className="truncate rounded-full bg-charcoal-900/65 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md sm:text-xs">
                {nameInput || 'You'} (You)
              </span>
              {rtc.localReady && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  <Check className="h-2.5 w-2.5" /> Ready
                </span>
              )}
            </div>

            {/* Local media controls */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
              <span className="rounded-full bg-charcoal-900/65 px-2 py-0.5 text-[9.5px] font-semibold text-cream-100 backdrop-blur-md">
                {rtc.cameraState === 'ready' ? '● Cam On' : 'Cam Off'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={rtc.toggleAudio}
                  aria-label={rtc.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
                  className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition ${
                    rtc.audioEnabled
                      ? 'bg-emerald-500 text-white'
                      : 'bg-charcoal-900/70 text-cream-200 hover:bg-charcoal-800'
                  }`}
                >
                  {rtc.audioEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={rtc.switchCamera}
                  aria-label="Switch camera"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-charcoal-900/70 text-cream-50 backdrop-blur-md transition hover:bg-charcoal-800"
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Synchronized countdown overlay (video stays visible behind!) */}
            <AnimatePresence>
              {countdownVal !== null && (
                <motion.div
                  key={countdownVal}
                  initial={{ scale: 0.55, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 1.4, opacity: 0 }}
                  className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/15"
                >
                  <span className="font-display text-7xl font-bold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.6)] sm:text-8xl">
                    {countdownVal}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* RIGHT: PERSON B (LIVE WEBRTC REMOTE STREAM — NEVER A STATIC SAMPLE!) */}
          <div className="relative aspect-[3/4] max-h-[520px] w-full overflow-hidden rounded-3xl bg-charcoal-800 ring-1 ring-white/15">
            <video
              ref={rtc.remoteVideoRef}
              playsInline
              autoPlay
              onLoadedData={(e) => {
                if (e.currentTarget.videoWidth > 0) rtc.setRemoteVideoPlaying(true);
              }}
              onPlaying={(e) => {
                if (e.currentTarget.videoWidth > 0) rtc.setRemoteVideoPlaying(true);
              }}
              onPause={() => rtc.setRemoteVideoPlaying(false)}
              onEmptied={() => rtc.setRemoteVideoPlaying(false)}
              className={`h-full w-full object-cover transition-opacity duration-300 ${
                rtc.remoteStream && rtc.remoteVideoPlaying
                  ? 'opacity-100'
                  : 'pointer-events-none opacity-0'
              }`}
              style={{ transform: 'scaleX(-1)', filter: cssFilter }}
            />

            {rtc.remoteStream && rtc.remoteVideoPlaying && liveOverlay.tintBg && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: liveOverlay.tintBg,
                  mixBlendMode: liveOverlay.blendMode as React.CSSProperties['mixBlendMode'],
                }}
              />
            )}

            {/* Honest status overlay whenever live remote MediaStream is NOT actively playing */}
            {!(rtc.remoteStream && rtc.remoteVideoPlaying) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-charcoal-800 to-charcoal-900 p-4 text-center">
                {!rtc.remotePeer ? (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-lavender-300 sm:h-14 sm:w-14">
                      <Users className="h-6 w-6 sm:h-7 sm:w-7" />
                    </div>
                    <p className="font-display text-base font-semibold text-cream-50 sm:text-xl">
                      Waiting for friend
                    </p>
                    <p className="max-w-[200px] text-[10.5px] leading-relaxed text-cream-200/70 sm:text-xs">
                      Share room code{' '}
                      <span className="font-mono font-bold text-white">{roomCode}</span>
                    </p>
                    <button
                      onClick={handleCopyInvite}
                      className="rounded-full bg-lavender-300 px-3.5 py-1.5 text-[10.5px] font-bold text-charcoal-900 hover:bg-lavender-200"
                    >
                      Copy Invite Link
                    </button>
                  </>
                ) : rtc.phase === 'connection_failed' ? (
                  <>
                    <WifiOff className="h-8 w-8 text-rose-300" />
                    <p className="font-display text-base font-semibold text-cream-50">
                      Connection failed
                    </p>
                    <p className="max-w-[200px] text-[10.5px] text-cream-200/70">
                      Could not establish live WebRTC video with {rtc.remotePeer.name}.
                    </p>
                    <button
                      onClick={rtc.reconnectVideo}
                      className="inline-flex items-center gap-1.5 rounded-full bg-blush-300 px-4 py-2 text-[11px] font-bold text-charcoal-900"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Retry Video
                    </button>
                  </>
                ) : (
                  <>
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-lavender-300 border-t-transparent" />
                    <p className="font-display text-base font-semibold text-cream-50">
                      {rtc.phaseLabel}…
                    </p>
                    <p className="max-w-[210px] text-[10.5px] text-cream-200/70">
                      {rtc.remotePeer.cameraReady
                        ? `Establishing live WebRTC video with ${rtc.remotePeer.name}`
                        : `Waiting for ${rtc.remotePeer.name} to allow camera access`}
                    </p>
                    <button
                      onClick={rtc.reconnectVideo}
                      className="rounded-full bg-white/10 px-3.5 py-1.5 text-[10.5px] font-bold text-cream-100 hover:bg-white/20"
                    >
                      Reconnect
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Autoplay blocked unlock prompt */}
            {rtc.autoplayBlocked && rtc.remoteStream && (
              <button
                onClick={rtc.unlockRemoteAutoplay}
                className="absolute bottom-12 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-charcoal-900/85 px-3.5 py-1.5 text-[10.5px] font-bold text-white shadow-lg ring-1 ring-white/20"
              >
                <Volume2 className="h-3.5 w-3.5 text-blush-300" /> Tap to Enable Sound
              </button>
            )}

            {/* Remote overlay badges */}
            {rtc.remotePeer && (
              <>
                <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-1">
                  <span className="truncate rounded-full bg-charcoal-900/65 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md sm:text-xs">
                    {rtc.remotePeer.name}
                  </span>
                  {rtc.remotePeer.ready && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                      <Check className="h-2.5 w-2.5" /> Ready
                    </span>
                  )}
                </div>

                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
                  <span className="rounded-full bg-charcoal-900/65 px-2 py-0.5 text-[9.5px] font-semibold text-cream-100 backdrop-blur-md">
                    {rtc.remoteStream && rtc.remoteVideoPlaying
                      ? '● Live Video'
                      : rtc.remotePeer.cameraReady
                      ? 'Connecting…'
                      : 'Cam Off'}
                  </span>
                  <span className="rounded-full bg-charcoal-900/65 px-2 py-0.5 text-[9.5px] text-cream-200 backdrop-blur-md">
                    {rtc.remotePeer.audioEnabled ? 'Mic On' : 'Muted'}
                  </span>
                </div>
              </>
            )}

            {/* Synchronized countdown overlay on partner panel too */}
            <AnimatePresence>
              {countdownVal !== null && (
                <motion.div
                  key={countdownVal}
                  initial={{ scale: 0.55, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 1.4, opacity: 0 }}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15"
                >
                  <span className="font-display text-7xl font-bold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.6)] sm:text-8xl">
                    {countdownVal}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* CENTRAL READY CHECK + CAPTURE TOGETHER BAR */}
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/5 p-5 ring-1 ring-white/10">
          {activeRoundLabel && (
            <span className="rounded-full bg-blush-300/20 px-3 py-1 text-xs font-bold tracking-wider text-blush-200">
              {activeRoundLabel}
            </span>
          )}

          <div className="flex w-full flex-wrap items-center justify-center gap-3">
            {/* Countdown Picker */}
            <div className="flex items-center gap-1 rounded-full bg-white/10 p-1">
              <Timer className="ml-2 h-3.5 w-3.5 text-cream-200/70" />
              {([3, 5, 10] as const).map((sec) => (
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

            {/* Ready Toggle */}
            <button
              onClick={rtc.toggleReady}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-extrabold tracking-wide transition ${
                rtc.localReady
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'bg-white/15 text-cream-50 hover:bg-white/25'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {rtc.localReady ? 'I’M READY' : 'TAP WHEN READY'}
            </button>

            {/* LARGE CENTRAL CAPTURE TOGETHER BUTTON */}
            <button
              onClick={handleCaptureTogether}
              disabled={!rtc.canCaptureTogether || isCapturing}
              className="inline-flex items-center justify-center gap-2.5 rounded-full bg-blush-300 px-8 py-4 text-sm font-extrabold tracking-wide text-charcoal-900 shadow-glow transition hover:scale-[1.02] hover:bg-blush-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
            >
              <Camera className="h-5 w-5" />
              <span>
                {isCapturing
                  ? countdownVal !== null
                    ? `CAPTURING IN ${countdownVal}…`
                    : 'SMILE!'
                  : 'CAPTURE TOGETHER'}
              </span>
            </button>

            {shots.length > 0 && (
              <button
                onClick={() => {
                  clearScheduledTimers();
                  setShots([]);
                  setIsCapturing(false);
                  rtc.bridgeRef.current?.send({ type: 'room-reset' });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-3 text-xs font-bold text-cream-100 hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retake
              </button>
            )}
          </div>

          {!rtc.canCaptureTogether && captureDisabledReason && (
            <p className="text-center text-xs font-medium text-cream-200/70">
              {captureDisabledReason}
            </p>
          )}
        </div>

        {/* Shared Live Filter Carousel */}
        <div className="rounded-3xl bg-white/5 p-3.5 ring-1 ring-white/10">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-cream-200/60">
            Shared Live Filter (syncs on both video panels)
          </p>
          <FilterCarousel
            selectedFilterId={sharedFilterId}
            onSelectFilter={(fid) => {
              setSharedFilterId(fid);
              rtc.bridgeRef.current?.send({ type: 'filter-change', filterId: fid });
            }}
            intensity={100}
            onIntensityChange={() => undefined}
            dark
            compact
            showIntensity={false}
          />
        </div>

        {/* COMBINED CAPTURED PHOTOS + SHARED MEMORY CAPTION / DATE / QR */}
        {shots.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-semibold text-cream-50">
                Captured Together ({shots.length} / {photoCount})
              </h3>
              <button
                onClick={handleOpenInEditor}
                className="inline-flex items-center gap-2 rounded-full bg-cream-50 px-6 py-3 text-xs font-extrabold text-charcoal-900 hover:bg-lavender-200"
              >
                <span>Open Combined Strip in Editor</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {shots.map((s) => (
                <div
                  key={s.id}
                  className="relative overflow-hidden rounded-2xl ring-1 ring-white/15"
                >
                  <img
                    src={s.originalDataUrl}
                    alt={`Captured by ${s.ownerName || s.owner}`}
                    className="aspect-[3/4] w-full object-cover"
                    style={{ filter: cssFilter }}
                  />
                  <span className="absolute bottom-2 left-2 rounded-full bg-charcoal-900/75 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    {s.ownerName || s.owner}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-3xl bg-cream-50 p-5 text-charcoal-900 shadow-strip">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-xl font-semibold">
                    Shared Caption, Date &amp; QR Code
                  </h4>
                  <p className="text-xs text-charcoal-500">
                    Synced in real time — single shared link ID:{' '}
                    <span className="font-mono font-semibold text-charcoal-700">
                      {sharedDesign.shareId}
                    </span>
                  </p>
                </div>
                <button
                  onClick={handleOpenInEditor}
                  className="inline-flex items-center gap-1.5 rounded-full bg-charcoal-900 px-5 py-2.5 text-xs font-bold text-cream-50 hover:bg-studio-rose"
                >
                  <span>Finish &amp; Export</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <MemoryQrPanel
                memoryCaption={sharedDesign.memoryCaption}
                dateConfig={sharedDesign.dateConfig}
                qrConfig={sharedDesign.qrConfig}
                shareSettings={{
                  shareId: sharedDesign.shareId,
                  visibility: sharedDesign.visibility,
                  allowDownload: sharedDesign.allowDownload,
                  version: 1,
                }}
                isRemote
                compact
                onChangeCaption={(memoryCaption) =>
                  handleUpdateSharedDesign({ ...sharedDesign, memoryCaption })
                }
                onChangeDate={(dateConfig) =>
                  handleUpdateSharedDesign({ ...sharedDesign, dateConfig })
                }
                onChangeQr={(qrConfig) =>
                  handleUpdateSharedDesign({ ...sharedDesign, qrConfig })
                }
                onChangeShare={(s) =>
                  handleUpdateSharedDesign({
                    ...sharedDesign,
                    shareId: s.shareId,
                    visibility: s.visibility,
                    allowDownload: s.allowDownload,
                  })
                }
                onNotify={notify}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

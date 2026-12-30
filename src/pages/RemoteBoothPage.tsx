import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Globe2,
  LogOut,
  Radio,
  RotateCcw,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import type { CapturedPhoto, RoomParticipant, RoomState, SharedRoomDesign } from '../types';
import { DEFAULT_ADJUSTMENTS, formatTodayKoreanDate } from '../types';
import { BOOTH_TEMPLATES, getTemplateById } from '../data/templates';
import { getFilterById } from '../data/filters';
import { buildCssFilterString } from '../lib/imageProcessor';
import { generateSecureShareId } from '../lib/sharing';
import {
  RemoteRoomBridge,
  createClientId,
  generateRoomCode,
  type RoomEvent,
} from '../lib/remoteRoom';
import { isSupabaseConfigured } from '../lib/supabase';
import { SAMPLE_IMAGES } from '../lib/samples';
import { createDefaultCreationState, useStudio } from '../context/StudioContext';
import { FilterCarousel } from '../components/filters/FilterCarousel';
import { MemoryQrPanel } from '../components/editor/MemoryQrPanel';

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

const REMOTE_TEMPLATES = BOOTH_TEMPLATES.filter((t) => t.mode === 'remote' || t.photoCount === 4);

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

  const [nameInput, setNameInput] = useState(displayName || 'You');
  const [joinCodeInput, setJoinCodeInput] = useState((params.get('code') || '').toUpperCase());
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    pendingTemplateId && getTemplateById(pendingTemplateId).mode === 'remote'
      ? pendingTemplateId
      : 'remote-split-4'
  );
  const [clientId] = useState(() => createClientId());
  const [room, setRoom] = useState<RoomState | null>(null);
  const [countdownVal, setCountdownVal] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [partnerPreview, setPartnerPreview] = useState<string | null>(null);

  const bridgeRef = useRef<RemoteRoomBridge | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const roomRef = useRef<RoomState | null>(null);
  roomRef.current = room;

  useEffect(() => {
    if (pendingTemplateId) setPendingTemplateId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch {
      setCameraReady(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    if (room) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [room?.code, startCamera, stopCamera]);

  // Always ensure the active MediaStream is attached once <video> is mounted/ready
  useEffect(() => {
    const v = videoRef.current;
    const stream = streamRef.current;
    if (!v || !stream) return;
    if (v.srcObject !== stream) {
      v.srcObject = stream;
    }
    v.play().catch(() => undefined);
  }, [cameraReady, room?.code]);

  const captureOwnFrame = useCallback(
    (ownerRole: 'host' | 'guest', slotIndex: number): CapturedPhoto => {
      const v = videoRef.current;
      if (v && v.readyState >= 2) {
        const w = 720;
        const h = 960;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const ratio = w / h;
          const vw = v.videoWidth;
          const vh = v.videoHeight;
          let sw = vw;
          let sh = vh;
          if (vw / vh > ratio) sw = vh * ratio;
          else sh = vw / ratio;
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
          return {
            id: `rm_${clientId}_${slotIndex}_${Date.now()}`,
            originalDataUrl: canvas.toDataURL('image/jpeg', 0.85),
            width: w,
            height: h,
            aspect: 'portrait',
            takenAt: new Date().toISOString(),
            owner: ownerRole,
            ownerName: nameInput.trim() || 'You',
            slotIndex,
          };
        }
      }
      // Fallback sample if camera not available
      const fallbackSrc =
        ownerRole === 'host' ? SAMPLE_IMAGES[1].src : SAMPLE_IMAGES[2].src;
      return {
        id: `rm_sample_${clientId}_${slotIndex}_${Date.now()}`,
        originalDataUrl: fallbackSrc,
        width: 720,
        height: 960,
        aspect: 'portrait',
        takenAt: new Date().toISOString(),
        owner: ownerRole,
        ownerName: nameInput.trim() || 'You',
        slotIndex,
      };
    },
    [clientId, nameInput]
  );

  const runSynchronizedCountdown = useCallback(
    async (seconds: 3 | 5 | 10, photoCount: 2 | 4) => {
      const currentRoom = roomRef.current;
      if (!currentRoom) return;
      const myRole: 'host' | 'guest' = currentRoom.hostId === clientId ? 'host' : 'guest';
      const shotsPerPerson = photoCount / 2;

      for (let round = 0; round < shotsPerPerson; round++) {
        for (let t = seconds; t >= 1; t--) {
          setCountdownVal(t);
          await new Promise((r) => window.setTimeout(r, 950));
        }
        setCountdownVal(null);
        setIsFlashing(true);
        window.setTimeout(() => setIsFlashing(false), 380);

        const slotIdx = myRole === 'host' ? round * 2 : round * 2 + 1;
        const shot = captureOwnFrame(myRole, slotIdx);

        setRoom((prev) => {
          if (!prev) return prev;
          return { ...prev, shots: [...prev.shots, shot], status: 'capturing' };
        });
        await bridgeRef.current?.broadcast({ type: 'shot-captured', shot });

        // If a simulated partner is in the room, also capture their matching sample pose
        const hasSimGuest = currentRoom.participants.some((p) => p.id === 'sim_partner');
        if (hasSimGuest && myRole === 'host') {
          const simShot: CapturedPhoto = {
            id: `sim_${round}_${Date.now()}`,
            originalDataUrl: SAMPLE_IMAGES[(round + 2) % SAMPLE_IMAGES.length].src,
            width: 720,
            height: 960,
            aspect: 'portrait',
            takenAt: new Date().toISOString(),
            owner: 'guest',
            ownerName: 'Minji',
            slotIndex: round * 2 + 1,
          };
          setRoom((prev) => (prev ? { ...prev, shots: [...prev.shots, simShot] } : prev));
        }

        if (round < shotsPerPerson - 1) {
          await new Promise((r) => window.setTimeout(r, 800));
        }
      }

      setRoom((prev) => (prev ? { ...prev, status: 'review' } : prev));
      notify('Combined photos ready! Open in Editor to style & save.', 'success');
    },
    [captureOwnFrame, clientId, notify]
  );

  const handleRoomEvent = useCallback(
    (event: RoomEvent) => {
      switch (event.type) {
        case 'state-sync':
          setRoom(event.state);
          break;
        case 'participant-join':
          setRoom((prev) => {
            if (!prev) return prev;
            const exists = prev.participants.some((p) => p.id === event.participant.id);
            const nextParticipants = exists
              ? prev.participants
              : [...prev.participants, event.participant];
            const next = { ...prev, participants: nextParticipants };
            if (prev.hostId === clientId) {
              bridgeRef.current?.broadcast({ type: 'state-sync', state: next });
            }
            return next;
          });
          notify(`${event.participant.name} joined the booth!`, 'success');
          break;
        case 'participant-update':
          if (event.patch.previewDataUrl) {
            setPartnerPreview(event.patch.previewDataUrl);
          }
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              participants: prev.participants.map((p) =>
                p.id === event.participantId ? { ...p, ...event.patch } : p
              ),
            };
          });
          break;
        case 'filter-change':
          setRoom((prev) => (prev ? { ...prev, sharedFilterId: event.filterId } : prev));
          break;
        case 'template-change':
          setRoom((prev) =>
            prev
              ? { ...prev, templateId: event.templateId, photoCount: event.photoCount }
              : prev
          );
          break;
        case 'shared-design-sync':
          setRoom((prev) =>
            prev ? { ...prev, sharedDesign: event.sharedDesign } : prev
          );
          break;
        case 'countdown-start':
          runSynchronizedCountdown(event.countdownSeconds, event.photoCount);
          break;
        case 'shot-captured':
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.shots.some((s) => s.id === event.shot.id)) return prev;
            return { ...prev, shots: [...prev.shots, event.shot] };
          });
          break;
        case 'room-reset':
          setRoom((prev) => (prev ? { ...prev, shots: [], status: 'lobby' } : prev));
          break;
      }
    },
    [clientId, notify, runSynchronizedCountdown]
  );

  // Send compact live preview frames to partner
  useEffect(() => {
    if (!room || !cameraReady) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 320;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.translate(240, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(v, 0, 0, 240, 320);
      bridgeRef.current?.broadcast({
        type: 'participant-update',
        participantId: clientId,
        patch: { previewDataUrl: c.toDataURL('image/jpeg', 0.45) },
      });
    }, 1200);
    return () => window.clearInterval(id);
  }, [room, cameraReady, clientId]);

  const attachBridge = useCallback(
    async (code: string) => {
      bridgeRef.current?.disconnect();
      const bridge = new RemoteRoomBridge(code, handleRoomEvent);
      await bridge.connect();
      bridgeRef.current = bridge;
      return bridge;
    },
    [handleRoomEvent]
  );

  useEffect(() => {
    return () => {
      bridgeRef.current?.disconnect();
    };
  }, []);

  const handleCreateRoom = async () => {
    const cleanName = nameInput.trim() || 'Host';
    setDisplayName(cleanName);
    const code = generateRoomCode();
    const tpl = getTemplateById(selectedTemplateId);
    const bridge = await attachBridge(code);
    const host: RoomParticipant = {
      id: clientId,
      name: cleanName,
      role: 'host',
      ready: true,
      joinedAt: new Date().toISOString(),
    };
    const nextRoom: RoomState = {
      code,
      hostId: clientId,
      hostName: cleanName,
      templateId: tpl.id,
      photoCount: tpl.photoCount === 2 ? 2 : 4,
      countdownSeconds: 3,
      status: 'lobby',
      participants: [host],
      shots: [],
      sharedFilterId: 'korean-studio',
      sharedDesign: createDefaultSharedDesign(tpl.defaultCaption),
      createdAt: new Date().toISOString(),
      transport: bridge.transport,
    };
    setRoom(nextRoom);
    await bridge.saveSnapshot(nextRoom);
    notify(`Room ${code} created! Share it with your friend.`, 'success');
  };

  const handleJoinRoom = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (code.length !== 6) {
      notify('Enter a valid 6-character room code', 'error');
      return;
    }
    const cleanName = nameInput.trim() || 'Friend';
    setDisplayName(cleanName);
    const bridge = await attachBridge(code);

    const existing = RemoteRoomBridge.loadLocalSnapshot(code);
    const guest: RoomParticipant = {
      id: clientId,
      name: cleanName,
      role: 'guest',
      ready: false,
      joinedAt: new Date().toISOString(),
    };

    const nextRoom: RoomState = existing
      ? {
          ...existing,
          sharedDesign: existing.sharedDesign ?? createDefaultSharedDesign(),
          participants: [...existing.participants.filter((p) => p.id !== clientId), guest],
          transport: bridge.transport,
        }
      : {
          code,
          hostId: 'remote_host',
          hostName: 'Host',
          templateId: 'remote-split-4',
          photoCount: 4,
          countdownSeconds: 3,
          status: 'lobby',
          participants: [guest],
          shots: [],
          sharedFilterId: 'korean-studio',
          sharedDesign: createDefaultSharedDesign('Miles apart · same frame ♡'),
          createdAt: new Date().toISOString(),
          transport: bridge.transport,
        };

    setRoom(nextRoom);
    await bridge.broadcast({ type: 'participant-join', participant: guest });
    notify(`Joined room ${code}!`, 'success');
  };

  const handleSimulateFriend = () => {
    if (!room) return;
    if (room.participants.some((p) => p.id === 'sim_partner')) return;
    const sim: RoomParticipant = {
      id: 'sim_partner',
      name: 'Minji',
      role: 'guest',
      ready: true,
      joinedAt: new Date().toISOString(),
    };
    setPartnerPreview(SAMPLE_IMAGES[2].src);
    setRoom((prev) => (prev ? { ...prev, participants: [...prev.participants, sim] } : prev));
    notify('Demo friend Minji joined your room!', 'success');
  };

  const handleStartShoot = async () => {
    if (!room) return;
    setRoom((prev) => (prev ? { ...prev, shots: [], status: 'countdown' } : prev));
    await bridgeRef.current?.broadcast({
      type: 'countdown-start',
      targetAt: Date.now() + room.countdownSeconds * 1000,
      countdownSeconds: room.countdownSeconds,
      photoCount: room.photoCount,
    });
    runSynchronizedCountdown(room.countdownSeconds, room.photoCount);
  };

  const handleCopyCode = async () => {
    if (!room) return;
    await navigator.clipboard.writeText(room.code);
    notify(`Copied room code ${room.code}!`, 'success');
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}/remote?code=${room.code}`;
    await navigator.clipboard.writeText(url);
    notify('Copied invite link!', 'success');
  };

  const handleUpdateSharedDesign = (next: SharedRoomDesign) => {
    setRoom((prev) => (prev ? { ...prev, sharedDesign: next } : prev));
    bridgeRef.current?.broadcast({ type: 'shared-design-sync', sharedDesign: next });
  };

  const handleOpenInEditor = () => {
    if (!room || room.shots.length === 0) return;
    const sorted = [...room.shots].sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));
    const tpl = getTemplateById(room.templateId);
    const partner = room.participants.find((p) => p.id !== clientId);
    const sd = room.sharedDesign ?? createDefaultSharedDesign(tpl.defaultCaption);
    setEditorDraft({
      photos: sorted,
      mode: 'remote',
      roomCode: room.code,
      partnerName: partner?.name,
      initialState: {
        ...createDefaultCreationState(tpl.id, room.sharedFilterId, sd.shareId),
        frameColor: tpl.defaultFrameColor,
        textColor: tpl.textColor,
        caption: sd.memoryCaption.enabled ? sd.memoryCaption.text : '',
        showDate: sd.dateConfig.enabled,
        cornerRadius: tpl.cornerRadius,
        memoryCaption: { ...sd.memoryCaption, color: sd.memoryCaption.color || tpl.textColor },
        dateConfig: sd.dateConfig,
        qrConfig: sd.qrConfig,
        shareSettings: {
          shareId: sd.shareId,
          visibility: sd.visibility,
          allowDownload: sd.allowDownload,
          version: 1,
        },
      },
    });
    navigate('/editor');
  };

  const handleLeaveRoom = () => {
    bridgeRef.current?.disconnect();
    bridgeRef.current = null;
    stopCamera();
    setRoom(null);
    setPartnerPreview(null);
  };

  // LOBBY SCREEN
  if (!room) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-lavender-100 px-3.5 py-1.5 text-xs font-bold text-studio-purple">
            <Globe2 className="h-3.5 w-3.5" />
            <span>
              {isSupabaseConfigured
                ? 'Supabase Global Realtime Active'
                : 'Live Multi-Tab Mode (Ready for Supabase Keys)'}
            </span>
          </div>
          <h1 className="mt-4 font-display text-4xl font-semibold text-charcoal-900 sm:text-5xl">
            Remote Friends PhotoBooth
          </h1>
          <p className="mt-3 text-sm text-charcoal-500 sm:text-base">
            Connect with your favourite person anywhere in the world using a 6-character code,
            snap simultaneously, and combine both cameras into one shared photobooth strip.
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
            placeholder="Enter your name"
            className="mt-1.5 w-full rounded-2xl border border-charcoal-900/10 bg-white px-4 py-3.5 text-sm font-semibold shadow-sm outline-none focus:border-studio-purple"
          />
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {/* Create Room Card */}
          <div className="flex flex-col rounded-4xl bg-gradient-to-br from-lavender-100 via-white to-blush-100/60 p-7 shadow-soft ring-1 ring-charcoal-900/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-studio-purple text-white shadow-sm">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-semibold text-charcoal-900">
              Create a New Room
            </h2>
            <p className="mt-1.5 text-sm text-charcoal-500">
              Host a private booth, pick your shared frame, and send the invite code.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2">
              {REMOTE_TEMPLATES.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => setSelectedTemplateId(tpl.id)}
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

          {/* Join Room Card */}
          <div className="flex flex-col rounded-4xl bg-white p-7 shadow-soft ring-1 ring-charcoal-900/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blush-200 text-studio-rose shadow-sm">
              <UserPlus className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-semibold text-charcoal-900">
              Join with a Code
            </h2>
            <p className="mt-1.5 text-sm text-charcoal-500">
              Got a 6-character code from your friend? Enter it below to connect live.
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
              <span>Join Friends Room</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE REMOTE BOOTH
  const activeFilter = getFilterById(room.sharedFilterId);
  const cssFilter = buildCssFilterString(activeFilter, DEFAULT_ADJUSTMENTS);
  const partner = room.participants.find((p) => p.id !== clientId);
  const sortedShots = [...room.shots].sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-charcoal-900 px-3 py-5 text-cream-50 sm:px-6 lg:px-8">
      {isFlashing && (
        <div className="animate-flash pointer-events-none fixed inset-0 z-50 bg-white" />
      )}

      <div className="mx-auto max-w-6xl space-y-5">
        {/* Room Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white/5 px-5 py-3.5 ring-1 ring-white/10">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              {room.transport === 'supabase' ? 'LIVE GLOBAL' : 'MULTI-TAB SYNC'}
            </span>
            <button
              onClick={handleCopyCode}
              className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 font-mono text-sm font-bold tracking-[0.2em] text-cream-50 hover:bg-white/20"
            >
              {room.code} <Copy className="h-3.5 w-3.5 opacity-70" />
            </button>
            <button
              onClick={handleCopyInvite}
              className="hidden rounded-full bg-lavender-300/20 px-3.5 py-1.5 text-xs font-bold text-lavender-200 hover:bg-lavender-300/30 sm:inline-flex"
            >
              Copy Invite Link
            </button>
          </div>

          <button
            onClick={handleLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 text-xs font-bold text-cream-200 hover:bg-studio-rose hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Leave Room
          </button>
        </div>

        {/* Dual Side-by-Side Cameras */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Local Camera */}
          <div className="relative aspect-[3/4] max-h-[460px] w-full overflow-hidden rounded-3xl bg-black ring-1 ring-white/10">
            {/* Keep <video> always mounted so streamRef attaches reliably */}
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onLoadedMetadata={(e) => {
                e.currentTarget.play().catch(() => undefined);
              }}
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                cameraReady ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
              style={{ transform: 'scaleX(-1)', filter: cssFilter }}
            />
            {!cameraReady && (
              <div className="absolute inset-0 flex h-full flex-col items-center justify-center gap-3 bg-charcoal-900/90 p-6 text-center">
                <img
                  src={SAMPLE_IMAGES[1].src}
                  alt="Fallback studio preview"
                  className="h-36 w-28 rounded-2xl object-cover opacity-80"
                  style={{ filter: cssFilter }}
                />
                <p className="text-xs text-cream-200/70">
                  Camera unavailable — using studio sample preview on capture
                </p>
              </div>
            )}
            <span className="absolute left-3 top-3 rounded-full bg-charcoal-900/65 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
              {nameInput || 'You'} (You)
            </span>
          </div>

          {/* Partner Camera / Waiting */}
          <div className="relative aspect-[3/4] max-h-[460px] w-full overflow-hidden rounded-3xl bg-charcoal-800 ring-1 ring-white/10">
            {partner ? (
              <>
                <img
                  src={partnerPreview || SAMPLE_IMAGES[2].src}
                  alt={`${partner.name} camera`}
                  className="h-full w-full object-cover"
                  style={{ filter: cssFilter }}
                />
                <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-charcoal-900/65 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
                  <Check className="h-3 w-3 text-emerald-400" />
                  {partner.name}
                </span>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/10 text-lavender-300">
                  <Users className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-semibold">Waiting for your friend</h3>
                  <p className="mt-1.5 max-w-xs text-xs text-cream-200/70">
                    Share code <span className="font-mono font-bold text-white">{room.code}</span>{' '}
                    (or open this link in another tab to test live sync).
                  </p>
                </div>
                <button
                  onClick={handleSimulateFriend}
                  className="inline-flex items-center gap-2 rounded-full bg-lavender-300 px-5 py-2.5 text-xs font-bold text-charcoal-900 hover:bg-lavender-200"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Simulate Friend Joining (Demo)
                </button>
              </div>
            )}

            <AnimatePresence>
              {countdownVal !== null && (
                <motion.div
                  key={countdownVal}
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 1.4, opacity: 0 }}
                  className="absolute inset-0 flex items-center justify-center bg-black/35"
                >
                  <span className="font-display text-8xl font-bold text-white">{countdownVal}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Shared Filter Carousel */}
        <div className="rounded-3xl bg-white/5 p-3.5 ring-1 ring-white/10">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-cream-200/60">
            Shared Filter (syncs live across room)
          </p>
          <FilterCarousel
            selectedFilterId={room.sharedFilterId}
            onSelectFilter={(fid) => {
              setRoom((prev) => (prev ? { ...prev, sharedFilterId: fid } : prev));
              bridgeRef.current?.broadcast({ type: 'filter-change', filterId: fid });
            }}
            intensity={100}
            onIntensityChange={() => undefined}
            dark
            compact
            showIntensity={false}
          />
        </div>

        {/* Shoot Controls + Combined Preview */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl bg-white/5 p-5 ring-1 ring-white/10 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleStartShoot}
              disabled={countdownVal !== null}
              className="inline-flex items-center gap-2 rounded-full bg-blush-300 px-6 py-3.5 text-sm font-extrabold text-charcoal-900 shadow-glow transition hover:bg-blush-200 disabled:opacity-45"
            >
              <Camera className="h-4 w-4" />
              {countdownVal !== null ? `Capturing (${countdownVal})…` : 'Start Synchronized Shoot'}
            </button>

            {sortedShots.length > 0 && (
              <button
                onClick={() => {
                  setRoom((prev) => (prev ? { ...prev, shots: [], status: 'lobby' } : prev));
                  bridgeRef.current?.broadcast({ type: 'room-reset' });
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-3 text-xs font-bold text-cream-100 hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retake All
              </button>
            )}
          </div>

          {sortedShots.length > 0 && (
            <button
              onClick={handleOpenInEditor}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-cream-50 px-6 py-3.5 text-sm font-bold text-charcoal-900 hover:bg-lavender-200"
            >
              <span>Edit Combined Strip ({sortedShots.length})</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>

        {sortedShots.length > 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {sortedShots.map((s) => (
                <div
                  key={s.id}
                  className="relative overflow-hidden rounded-2xl ring-1 ring-white/15"
                >
                  <img
                    src={s.originalDataUrl}
                    alt={`Combined shot by ${s.ownerName}`}
                    className="aspect-[3/4] w-full object-cover"
                    style={{ filter: cssFilter }}
                  />
                  <span className="absolute bottom-2 left-2 rounded-full bg-charcoal-900/75 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    {s.ownerName || s.owner}
                  </span>
                </div>
              ))}
            </div>

            {/* Live Synced Shared Caption, Date & QR Code Settings */}
            <div className="rounded-3xl bg-cream-50 p-5 text-charcoal-900 shadow-strip">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl font-semibold">
                    Shared Memory Caption &amp; QR Code
                  </h3>
                  <p className="text-xs text-charcoal-500">
                    Both participants share this exact link &amp; QR code ID:{' '}
                    <span className="font-mono font-semibold text-charcoal-700">
                      {room.sharedDesign.shareId}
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
                memoryCaption={room.sharedDesign.memoryCaption}
                dateConfig={room.sharedDesign.dateConfig}
                qrConfig={room.sharedDesign.qrConfig}
                shareSettings={{
                  shareId: room.sharedDesign.shareId,
                  visibility: room.sharedDesign.visibility,
                  allowDownload: room.sharedDesign.allowDownload,
                  version: 1,
                }}
                isRemote
                compact
                onChangeCaption={(memoryCaption) =>
                  handleUpdateSharedDesign({ ...room.sharedDesign, memoryCaption })
                }
                onChangeDate={(dateConfig) =>
                  handleUpdateSharedDesign({ ...room.sharedDesign, dateConfig })
                }
                onChangeQr={(qrConfig) =>
                  handleUpdateSharedDesign({ ...room.sharedDesign, qrConfig })
                }
                onChangeShare={(s) =>
                  handleUpdateSharedDesign({
                    ...room.sharedDesign,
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

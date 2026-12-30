import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RemoteRoomBridge,
  type PresencePeer,
  type RoomSignalMessage,
} from '../lib/remoteRoom';
import type { CapturedPhoto, SharedRoomDesign } from '../types';

export type BoothConnectionPhase =
  | 'waiting_for_friend'
  | 'friend_joined'
  | 'requesting_camera'
  | 'camera_connected'
  | 'connecting_video'
  | 'video_connected'
  | 'reconnecting'
  | 'connection_failed';

export const PHASE_LABELS: Record<BoothConnectionPhase, string> = {
  waiting_for_friend: 'Waiting for friend',
  friend_joined: 'Friend joined',
  requesting_camera: 'Requesting camera permission',
  camera_connected: 'Camera connected',
  connecting_video: 'Connecting video',
  video_connected: 'Video connected',
  reconnecting: 'Reconnecting',
  connection_failed: 'Connection failed',
};

/**
 * Builds ICE server list with reliable STUN defaults + optional TURN relay
 * configured via Vite environment variables for strict NAT / mobile networks.
 */
function buildIceServers(): { iceServers: RTCIceServer[]; hasTurn: boolean } {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  const turnUrlRaw = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
  const turnUsername = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
  const turnCredential = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();

  let hasTurn = false;
  if (turnUrlRaw) {
    const urls = turnUrlRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
      hasTurn = true;
    }
  }

  return { iceServers, hasTurn };
}

export interface CaptureScheduleEvent {
  initiatorId: string;
  roundId: string;
  firstCaptureAt: number;
  countdownSeconds: 3 | 5 | 10;
  photoCount: 2 | 4;
  intervalMs: number;
}

interface UseWebRTCBoothOptions {
  roomCode: string | null;
  clientId: string;
  displayName: string;
  role: 'host' | 'guest';
  onFilterChange?: (filterId: string) => void;
  onTemplateChange?: (templateId: string, photoCount: 2 | 4) => void;
  onSharedDesignSync?: (design: SharedRoomDesign) => void;
  onCaptureSchedule?: (schedule: CaptureScheduleEvent) => void;
  onShotCaptured?: (roundId: string, shot: CapturedPhoto) => void;
  onRoomReset?: () => void;
  onNotify?: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export function useWebRTCBooth(options: UseWebRTCBoothOptions) {
  const {
    roomCode,
    clientId,
    displayName,
    role,
    onFilterChange,
    onTemplateChange,
    onSharedDesignSync,
    onCaptureSchedule,
    onShotCaptured,
    onRoomReset,
    onNotify,
  } = options;

  const { hasTurn } = buildIceServers();

  // State
  const [transport, setTransport] = useState<'supabase' | 'local-demo'>('local-demo');
  const [signalingReady, setSignalingReady] = useState(false);
  const [cameraState, setCameraState] = useState<'idle' | 'requesting' | 'ready' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [micAvailable, setMicAvailable] = useState(false);
  const [localReady, setLocalReady] = useState(false);

  const [remotePeer, setRemotePeer] = useState<PresencePeer | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteVideoPlaying, setRemoteVideoPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [iceConnectionState, setIceConnectionState] = useState<RTCIceConnectionState>('new');
  const [clockOffsetMs, setClockOffsetMs] = useState(0); // remoteNow - localNow
  const [rttMs, setRttMs] = useState<number | null>(null);

  // Refs to avoid stale closures inside WebRTC callbacks
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const bridgeRef = useRef<RemoteRoomBridge | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const remotePeerRef = useRef<PresencePeer | null>(null);
  const isCreatingOfferRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const cameraStateRef = useRef(cameraState);
  const localReadyRef = useRef(localReady);
  const audioEnabledRef = useRef(audioEnabled);
  const displayNameRef = useRef(displayName);
  const pendingPingsRef = useRef<Map<string, number>>(new Map());
  const callbacksRef = useRef({
    onFilterChange,
    onTemplateChange,
    onSharedDesignSync,
    onCaptureSchedule,
    onShotCaptured,
    onRoomReset,
    onNotify,
  });

  remotePeerRef.current = remotePeer;
  cameraStateRef.current = cameraState;
  localReadyRef.current = localReady;
  audioEnabledRef.current = audioEnabled;
  displayNameRef.current = displayName;
  callbacksRef.current = {
    onFilterChange,
    onTemplateChange,
    onSharedDesignSync,
    onCaptureSchedule,
    onShotCaptured,
    onRoomReset,
    onNotify,
  };

  // Helper to build my current PresencePeer payload
  const buildSelfPeer = useCallback((): PresencePeer => {
    return {
      id: clientId,
      name: displayNameRef.current || (role === 'host' ? 'Host' : 'Friend'),
      role,
      cameraReady: cameraStateRef.current === 'ready',
      ready: localReadyRef.current,
      audioEnabled: audioEnabledRef.current,
      joinedAt: new Date().toISOString(),
    };
  }, [clientId, role]);

  // Attach local MediaStream to always-mounted <video>
  const attachLocalStream = useCallback((stream: MediaStream | null) => {
    const v = localVideoRef.current;
    if (!v) return;
    if (v.srcObject !== stream) {
      v.srcObject = stream;
    }
    if (stream) {
      v.play().catch(() => undefined);
    }
  }, []);

  // Attach remote MediaStream to always-mounted <video> with autoplay safeguard
  const attachRemoteStream = useCallback(async (stream: MediaStream | null) => {
    const v = remoteVideoRef.current;
    if (!v) return;
    if (v.srcObject !== stream) {
      v.srcObject = stream;
    }
    if (!stream) {
      setRemoteVideoPlaying(false);
      setAutoplayBlocked(false);
      return;
    }
    try {
      v.muted = false;
      await v.play();
      setAutoplayBlocked(false);
    } catch {
      // Mobile/desktop autoplay policy may block unmuted video — fall back to muted play + banner
      try {
        v.muted = true;
        await v.play();
        setAutoplayBlocked(true);
      } catch {
        setAutoplayBlocked(true);
      }
    }
  }, []);

  // Stop & close existing RTCPeerConnection
  const closePeerConnection = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    pendingIceRef.current = [];
    remoteStreamRef.current = null;
    setRemoteStream(null);
    setRemoteVideoPlaying(false);
    setIceConnectionState('new');
    attachRemoteStream(null);
  }, [attachRemoteStream]);

  // Stop local camera & mic tracks
  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    attachLocalStream(null);
    setCameraState('idle');
    setMicAvailable(false);
  }, [attachLocalStream]);

  // Flush queued ICE candidates after remoteDescription is set
  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale candidate
      }
    }
  }, []);

  // Deterministic offer initiator prevents glare / conflicting offers
  const amOfferer = useCallback(
    (otherId: string) => {
      return clientId.localeCompare(otherId) > 0;
    },
    [clientId]
  );

  // Create or reuse RTCPeerConnection and attach current local tracks
  const ensurePeerConnection = useCallback(
    (targetPeerId: string): RTCPeerConnection => {
      if (pcRef.current && pcRef.current.connectionState !== 'closed') {
        return pcRef.current;
      }

      const { iceServers } = buildIceServers();
      const pc = new RTCPeerConnection({
        iceServers,
        iceCandidatePoolSize: 10,
      });

      // Attach local video & audio tracks
      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && bridgeRef.current) {
          bridgeRef.current.send({
            type: 'webrtc-ice',
            fromId: clientId,
            toId: targetPeerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        let inbound = event.streams[0];
        if (!inbound) {
          inbound = remoteStreamRef.current ?? new MediaStream();
          inbound.addTrack(event.track);
        }
        remoteStreamRef.current = inbound;
        setRemoteStream(inbound);
        attachRemoteStream(inbound);
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setIceConnectionState(state);
        if (state === 'connected' || state === 'completed') {
          reconnectAttemptsRef.current = 0;
        } else if (state === 'disconnected' && reconnectAttemptsRef.current < 2) {
          reconnectAttemptsRef.current += 1;
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          reconnectAttemptsRef.current = 0;
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [attachRemoteStream, clientId]
  );

  // Send WebRTC offer if I'm the deterministic offerer and both sides have cameras ready
  const initiateOfferIfReady = useCallback(
    async (targetPeerId: string, force = false) => {
      const bridge = bridgeRef.current;
      if (!bridge || !localStreamRef.current || isCreatingOfferRef.current) return;
      if (!force && !amOfferer(targetPeerId)) {
        // Tell the offerer we're ready so they initiate cleanly
        await bridge.send({
          type: 'webrtc-restart',
          fromId: clientId,
          toId: targetPeerId,
        });
        return;
      }

      isCreatingOfferRef.current = true;
      try {
        const pc = ensurePeerConnection(targetPeerId);

        // Ensure all local tracks are attached before creating offer
        const senders = pc.getSenders();
        for (const track of localStreamRef.current.getTracks()) {
          if (!senders.some((s) => s.track?.kind === track.kind)) {
            pc.addTrack(track, localStreamRef.current);
          }
        }

        const offer = await pc.createOffer({
          offerToReceiveVideo: true,
          offerToReceiveAudio: true,
        });
        await pc.setLocalDescription(offer);

        await bridge.send({
          type: 'webrtc-offer',
          fromId: clientId,
          toId: targetPeerId,
          sdp: pc.localDescription ?? offer,
        });
      } catch (err) {
        console.warn('WebRTC offer error:', err);
      } finally {
        isCreatingOfferRef.current = false;
      }
    },
    [amOfferer, clientId, ensurePeerConnection]
  );

  // Measure RTT + clock offset with partner so CAPTURE TOGETHER fires simultaneously
  const sendClockPing = useCallback(() => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    const pingId = `ck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const sentAt = Date.now();
    pendingPingsRef.current.set(pingId, sentAt);
    bridge.send({ type: 'clock-ping', fromId: clientId, sentAt, pingId });
  }, [clientId]);

  // Acquire local camera (+ optional microphone)
  const startLocalCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      setCameraState('requesting');
      setCameraError('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError('Camera API unavailable in this browser. Open over HTTPS on Chrome/Safari.');
        return false;
      }

      // Stop previous tracks before requesting new stream (critical for mobile cameras)
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      let stream: MediaStream | null = null;
      let hasMic = false;

      try {
        // Request video + audio first (best video-call experience)
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode,
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
        hasMic = stream.getAudioTracks().length > 0;
        // Start muted by default to avoid unexpected feedback during photobooth sessions
        stream.getAudioTracks().forEach((t) => {
          t.enabled = audioEnabledRef.current;
        });
      } catch {
        // Fall back to video-only if microphone permission was denied or absent
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: mode,
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
          hasMic = false;
        } catch (err) {
          const msg =
            err instanceof Error && err.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow camera access in your browser settings and tap Retry.'
              : 'Could not access your camera. Close other camera apps and tap Retry.';
          setCameraState('error');
          setCameraError(msg);
          return false;
        }
      }

      localStreamRef.current = stream;
      setMicAvailable(hasMic);
      setCameraState('ready');
      attachLocalStream(stream);

      // If a peer connection already exists, hot-swap tracks seamlessly!
      const pc = pcRef.current;
      if (pc && pc.connectionState !== 'closed') {
        const videoTrack = stream.getVideoTracks()[0];
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender && videoTrack) {
          await videoSender.replaceTrack(videoTrack).catch(() => undefined);
        } else if (videoTrack) {
          pc.addTrack(videoTrack, stream);
        }

        const audioTrack = stream.getAudioTracks()[0];
        const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
        if (audioSender && audioTrack) {
          await audioSender.replaceTrack(audioTrack).catch(() => undefined);
        } else if (audioTrack) {
          pc.addTrack(audioTrack, stream);
        }
      }

      // Update presence & kick off WebRTC if friend is already in the room
      await bridgeRef.current?.trackPresence({
        ...buildSelfPeer(),
        cameraReady: true,
      });

      const peer = remotePeerRef.current;
      if (peer && !remoteStreamRef.current) {
        initiateOfferIfReady(peer.id);
      }

      return true;
    },
    [attachLocalStream, buildSelfPeer, facingMode, initiateOfferIfReady]
  );

  // Switch front/rear camera live without dropping the peer connection
  const switchCamera = useCallback(async () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    await startLocalCamera(next);
  }, [facingMode, startLocalCamera]);

  // Toggle microphone mute/unmute
  const toggleAudio = useCallback(() => {
    if (!micAvailable || !localStreamRef.current) {
      callbacksRef.current.onNotify?.('Microphone not available on this device', 'neutral');
      return;
    }
    const next = !audioEnabledRef.current;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setAudioEnabled(next);
    bridgeRef.current?.trackPresence({ ...buildSelfPeer(), audioEnabled: next });
  }, [buildSelfPeer, micAvailable]);

  // Toggle Ready status
  const toggleReady = useCallback(() => {
    const next = !localReadyRef.current;
    setLocalReady(next);
    bridgeRef.current?.trackPresence({ ...buildSelfPeer(), ready: next });
  }, [buildSelfPeer]);

  // Manual reconnect / ICE restart
  const reconnectVideo = useCallback(async () => {
    const peer = remotePeerRef.current;
    if (!peer) return;
    closePeerConnection();
    callbacksRef.current.onNotify?.('Reconnecting live video…', 'neutral');
    await initiateOfferIfReady(peer.id, true);
  }, [closePeerConnection, initiateOfferIfReady]);

  // Unmute remote video after user gesture if autoplay was blocked
  const unlockRemoteAutoplay = useCallback(async () => {
    const v = remoteVideoRef.current;
    if (!v) return;
    try {
      v.muted = false;
      await v.play();
      setAutoplayBlocked(false);
    } catch {
      await v.play().catch(() => undefined);
    }
  }, []);

  // Re-attach local stream whenever <video> or cameraState updates
  useEffect(() => {
    if (localStreamRef.current) {
      attachLocalStream(localStreamRef.current);
    }
  }, [cameraState, roomCode, attachLocalStream]);

  // Re-attach remote stream whenever remoteStream updates
  useEffect(() => {
    if (remoteStream) {
      attachRemoteStream(remoteStream);
    }
  }, [remoteStream, attachRemoteStream]);

  // Main signaling lifecycle when joining/creating a room
  useEffect(() => {
    if (!roomCode) {
      closePeerConnection();
      stopLocalMedia();
      setRemotePeer(null);
      setSignalingReady(false);
      setLocalReady(false);
      return;
    }

    let cancelled = false;

    const handleMessage = async (msg: RoomSignalMessage, senderId: string) => {
      if (cancelled) return;
      const bridge = bridgeRef.current;
      if (!bridge) return;

      switch (msg.type) {
        case 'peer-hello': {
          if (msg.peer.id === clientId) return;
          const isNew = remotePeerRef.current?.id !== msg.peer.id;
          setRemotePeer(msg.peer);
          if (isNew) {
            callbacksRef.current.onNotify?.(`${msg.peer.name} joined the room!`, 'success');
            // Reply with my current peer info so both sides discover each other on BroadcastChannel too
            await bridge.send({ type: 'peer-hello', peer: buildSelfPeer() });
            sendClockPing();
          }
          if (msg.peer.cameraReady && localStreamRef.current && !remoteStreamRef.current) {
            await initiateOfferIfReady(msg.peer.id);
          }
          break;
        }

        case 'peer-status': {
          if (msg.peerId === clientId) return;
          setRemotePeer((prev) => {
            if (!prev || prev.id !== msg.peerId) {
              return {
                id: msg.peerId,
                name: msg.patch.name || 'Friend',
                role: msg.patch.role || 'guest',
                cameraReady: Boolean(msg.patch.cameraReady),
                ready: Boolean(msg.patch.ready),
                audioEnabled: Boolean(msg.patch.audioEnabled),
                joinedAt: msg.patch.joinedAt || new Date().toISOString(),
              };
            }
            return { ...prev, ...msg.patch };
          });
          if (msg.patch.cameraReady && localStreamRef.current && !remoteStreamRef.current) {
            await initiateOfferIfReady(msg.peerId);
          }
          break;
        }

        case 'peer-leave': {
          if (remotePeerRef.current?.id === msg.peerId) {
            callbacksRef.current.onNotify?.(`${remotePeerRef.current.name} left the room`, 'neutral');
            setRemotePeer(null);
            closePeerConnection();
          }
          break;
        }

        case 'webrtc-restart': {
          if (msg.toId !== clientId) return;
          if (localStreamRef.current && amOfferer(msg.fromId)) {
            await initiateOfferIfReady(msg.fromId, true);
          }
          break;
        }

        case 'webrtc-offer': {
          if (msg.toId !== clientId) return;
          try {
            const pc = ensurePeerConnection(msg.fromId);
            // Make sure local tracks are attached before answering
            if (localStreamRef.current) {
              const senders = pc.getSenders();
              for (const track of localStreamRef.current.getTracks()) {
                if (!senders.some((s) => s.track?.kind === track.kind)) {
                  pc.addTrack(track, localStreamRef.current);
                }
              }
            }
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            await flushPendingIce(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await bridge.send({
              type: 'webrtc-answer',
              fromId: clientId,
              toId: msg.fromId,
              sdp: pc.localDescription ?? answer,
            });
          } catch (err) {
            console.warn('Error handling WebRTC offer:', err);
          }
          break;
        }

        case 'webrtc-answer': {
          if (msg.toId !== clientId) return;
          const pc = pcRef.current;
          if (!pc) return;
          try {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
              await flushPendingIce(pc);
            }
          } catch (err) {
            console.warn('Error handling WebRTC answer:', err);
          }
          break;
        }

        case 'webrtc-ice': {
          if (msg.toId !== clientId) return;
          const pc = pcRef.current;
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            } catch {
              // ignore stale candidate
            }
          } else {
            // Queue ICE candidate until remoteDescription is set!
            pendingIceRef.current.push(msg.candidate);
          }
          break;
        }

        case 'clock-ping': {
          bridge.send({
            type: 'clock-pong',
            fromId: clientId,
            toId: senderId,
            pingId: msg.pingId,
            origSentAt: msg.sentAt,
            responderNow: Date.now(),
          });
          break;
        }

        case 'clock-pong': {
          if (msg.toId !== clientId) return;
          const sentAt = pendingPingsRef.current.get(msg.pingId);
          if (sentAt !== undefined) {
            pendingPingsRef.current.delete(msg.pingId);
            const now = Date.now();
            const rtt = Math.max(0, now - sentAt);
            const estimatedRemoteNow = msg.responderNow + rtt / 2;
            const offset = estimatedRemoteNow - now;
            setRttMs(rtt);
            setClockOffsetMs(offset);
          }
          break;
        }

        case 'capture-schedule': {
          callbacksRef.current.onCaptureSchedule?.({
            initiatorId: msg.initiatorId,
            roundId: msg.roundId,
            firstCaptureAt: msg.firstCaptureAt,
            countdownSeconds: msg.countdownSeconds,
            photoCount: msg.photoCount,
            intervalMs: msg.intervalMs,
          });
          break;
        }

        case 'shot-captured': {
          callbacksRef.current.onShotCaptured?.(msg.roundId, msg.shot);
          break;
        }

        case 'filter-change': {
          callbacksRef.current.onFilterChange?.(msg.filterId);
          break;
        }

        case 'template-change': {
          callbacksRef.current.onTemplateChange?.(msg.templateId, msg.photoCount);
          break;
        }

        case 'shared-design-sync': {
          callbacksRef.current.onSharedDesignSync?.(msg.sharedDesign);
          break;
        }

        case 'room-reset': {
          callbacksRef.current.onRoomReset?.();
          break;
        }
      }
    };

    const handlePresence = (peers: PresencePeer[]) => {
      if (cancelled) return;
      const other = peers.find((p) => p.id !== clientId) ?? null;
      if (other) {
        const wasAbsent = !remotePeerRef.current;
        setRemotePeer(other);
        if (wasAbsent) {
          callbacksRef.current.onNotify?.(`${other.name} joined the room!`, 'success');
          sendClockPing();
        }
        if (other.cameraReady && localStreamRef.current && !remoteStreamRef.current) {
          initiateOfferIfReady(other.id);
        }
      }
    };

    const setup = async () => {
      const bridge = new RemoteRoomBridge(roomCode, clientId, handleMessage, handlePresence);
      bridgeRef.current = bridge;
      setTransport(bridge.transport);

      try {
        // Connect signaling BEFORE requesting/sending any offers
        await bridge.connect(buildSelfPeer());
        if (cancelled) {
          bridge.disconnect();
          return;
        }
        setSignalingReady(true);
      } catch (err) {
        console.warn('Signaling connect error:', err);
        callbacksRef.current.onNotify?.('Could not connect signaling channel. Retrying…', 'error');
        setSignalingReady(false);
        return;
      }

      // Start camera immediately after signaling channel is subscribed
      await startLocalCamera(facingMode);
    };

    setup();

    return () => {
      cancelled = true;
      closePeerConnection();
      stopLocalMedia();
      bridgeRef.current?.disconnect();
      bridgeRef.current = null;
      setSignalingReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, clientId]);

  // Periodically refresh clock sync once peer is connected
  useEffect(() => {
    if (!roomCode || !remotePeer) return;
    const id = window.setInterval(sendClockPing, 15000);
    return () => window.clearInterval(id);
  }, [roomCode, remotePeer, sendClockPing]);

  // Compute EXACT, honest connection phase
  const phase: BoothConnectionPhase = (() => {
    if (!remotePeer) return 'waiting_for_friend';
    if (cameraState === 'requesting') return 'requesting_camera';
    if (iceConnectionState === 'failed') return 'connection_failed';
    if (iceConnectionState === 'disconnected') return 'reconnecting';
    if (remoteStream && remoteVideoPlaying) return 'video_connected';
    if (cameraState === 'ready' && remotePeer.cameraReady) return 'connecting_video';
    if (cameraState === 'ready') return 'camera_connected';
    return 'friend_joined';
  })();

  const captureLocalHighResFrame = useCallback(
    (ownerRole: 'host' | 'guest', slotIndex: number): CapturedPhoto | null => {
      const v = localVideoRef.current;
      if (!v || v.readyState < 2 || v.videoWidth === 0) return null;

      const outW = 900;
      const outH = 1200;
      const targetRatio = outW / outH;
      const vw = v.videoWidth;
      const vh = v.videoHeight;
      let sw = vw;
      let sh = vh;
      if (vw / vh > targetRatio) sw = vh * targetRatio;
      else sh = vw / targetRatio;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      if (facingMode === 'user') {
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, outW, outH);

      return {
        id: `rtc_${clientId}_${slotIndex}_${Date.now()}`,
        originalDataUrl: canvas.toDataURL('image/jpeg', 0.88),
        width: outW,
        height: outH,
        aspect: 'portrait',
        takenAt: new Date().toISOString(),
        owner: ownerRole,
        ownerName: displayNameRef.current || 'You',
        slotIndex,
      };
    },
    [clientId, facingMode]
  );

  // Ready to enable the big CAPTURE TOGETHER button ONLY when ALL 4 requirements hold!
  const canCaptureTogether = Boolean(
    remotePeer &&
      cameraState === 'ready' &&
      remotePeer.cameraReady &&
      localReady &&
      remotePeer.ready &&
      remoteStream &&
      remoteVideoPlaying &&
      iceConnectionState !== 'failed'
  );

  return {
    transport,
    hasTurn,
    signalingReady,
    phase,
    phaseLabel: PHASE_LABELS[phase],
    cameraState,
    cameraError,
    facingMode,
    audioEnabled,
    micAvailable,
    localReady,
    remotePeer,
    remoteStream,
    remoteVideoPlaying,
    setRemoteVideoPlaying,
    autoplayBlocked,
    iceConnectionState,
    clockOffsetMs,
    rttMs,
    canCaptureTogether,
    localVideoRef,
    remoteVideoRef,
    bridgeRef,
    startLocalCamera,
    switchCamera,
    toggleAudio,
    toggleReady,
    reconnectVideo,
    unlockRemoteAutoplay,
    captureLocalHighResFrame,
  };
}

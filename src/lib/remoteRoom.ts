import { isSupabaseConfigured, supabase } from './supabase';
import type { CapturedPhoto, SharedRoomDesign } from '../types';
import type { RealtimeChannel } from '@supabase/supabase-js';

export interface PresencePeer {
  id: string;
  name: string;
  role: 'host' | 'guest';
  cameraReady: boolean;
  ready: boolean;
  audioEnabled: boolean;
  joinedAt: string;
}

export type RoomSignalMessage =
  | { type: 'peer-hello'; peer: PresencePeer }
  | { type: 'peer-status'; peerId: string; patch: Partial<PresencePeer> }
  | { type: 'peer-leave'; peerId: string }
  | { type: 'webrtc-offer'; fromId: string; toId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'webrtc-answer'; fromId: string; toId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'webrtc-ice'; fromId: string; toId: string; candidate: RTCIceCandidateInit }
  | { type: 'webrtc-restart'; fromId: string; toId: string }
  | { type: 'clock-ping'; fromId: string; sentAt: number; pingId: string }
  | { type: 'clock-pong'; fromId: string; toId: string; pingId: string; origSentAt: number; responderNow: number }
  | {
      type: 'capture-schedule';
      initiatorId: string;
      roundId: string;
      /** Target capture time in initiator's Date.now() ms */
      firstCaptureAt: number;
      countdownSeconds: 3 | 5 | 10;
      photoCount: 2 | 4;
      intervalMs: number;
    }
  | { type: 'shot-captured'; roundId: string; shot: CapturedPhoto }
  | { type: 'filter-change'; filterId: string }
  | { type: 'template-change'; templateId: string; photoCount: 2 | 4 }
  | { type: 'shared-design-sync'; sharedDesign: SharedRoomDesign }
  | { type: 'room-reset' };

interface Envelope {
  msgId: string;
  senderId: string;
  payload: RoomSignalMessage;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export function createClientId(): string {
  const rnd = new Uint8Array(4);
  crypto.getRandomValues(rnd);
  const hex = Array.from(rnd)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `p_${Date.now().toString(36)}_${hex}`;
}

/**
 * Signaling & Presence bridge for WebRTC Remote Booth.
 *
 * Key guarantees:
 * 1. `connect()` resolves ONLY after Supabase Realtime reports `SUBSCRIBED`
 *    so WebRTC offers / ICE candidates are never dropped prematurely.
 * 2. Deduplicates envelopes received across Supabase Realtime + BroadcastChannel.
 * 3. Uses Supabase Realtime Presence (plus BroadcastChannel hello/leave fallback)
 *    to track exact live membership in the room.
 * 4. WebRTC handles ALL continuous video streaming — this bridge strictly sends
 *    lightweight JSON signaling, presence, clock pings, and final captured stills.
 */
export class RemoteRoomBridge {
  public readonly code: string;
  public readonly clientId: string;
  public readonly transport: 'supabase' | 'local-demo';

  private onMessage: (msg: RoomSignalMessage, senderId: string) => void;
  private onPresenceChange?: (peers: PresencePeer[]) => void;
  private sbChannel: RealtimeChannel | null = null;
  private bcChannel: BroadcastChannel | null = null;
  private seenIds = new Set<string>();
  private connected = false;

  constructor(
    code: string,
    clientId: string,
    onMessage: (msg: RoomSignalMessage, senderId: string) => void,
    onPresenceChange?: (peers: PresencePeer[]) => void
  ) {
    this.code = code.toUpperCase();
    this.clientId = clientId;
    this.onMessage = onMessage;
    this.onPresenceChange = onPresenceChange;
    this.transport = isSupabaseConfigured && supabase ? 'supabase' : 'local-demo';
  }

  private handleEnvelope(env: Envelope) {
    if (!env || !env.msgId || env.senderId === this.clientId) return;
    if (this.seenIds.has(env.msgId)) return;
    this.seenIds.add(env.msgId);
    if (this.seenIds.size > 400) {
      const first = this.seenIds.values().next().value;
      if (first) this.seenIds.delete(first);
    }
    this.onMessage(env.payload, env.senderId);
  }

  private readPresenceList(channel: RealtimeChannel): PresencePeer[] {
    const state = channel.presenceState<PresencePeer>();
    const list: PresencePeer[] = [];
    for (const key of Object.keys(state)) {
      const entries = state[key];
      if (Array.isArray(entries) && entries.length > 0) {
        const latest = entries[entries.length - 1];
        if (latest?.id) list.push(latest);
      }
    }
    return list;
  }

  async connect(initialPeer: PresencePeer): Promise<void> {
    if (this.connected) return;

    // 1. Always open BroadcastChannel for ultra-fast same-browser multi-tab testing
    if (typeof BroadcastChannel !== 'undefined') {
      this.bcChannel = new BroadcastChannel(`snaptogether_rtc_${this.code}`);
      this.bcChannel.onmessage = (ev) => {
        if (ev.data) this.handleEnvelope(ev.data as Envelope);
      };
    }

    // 2. Connect Supabase Realtime signaling + Presence channel and AWAIT SUBSCRIBED
    if (this.transport === 'supabase' && supabase) {
      const ch = supabase.channel(`snaptogether:rtc:${this.code}`, {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: this.clientId },
        },
      });

      ch.on('broadcast', { event: 'signal' }, (event) => {
        if (event?.payload) {
          this.handleEnvelope(event.payload as Envelope);
        }
      });

      ch.on('presence', { event: 'sync' }, () => {
        this.onPresenceChange?.(this.readPresenceList(ch));
      });

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const timeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Signaling channel subscription timed out'));
          }
        }, 12000);

        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED' && !settled) {
            settled = true;
            window.clearTimeout(timeout);
            resolve();
          } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !settled) {
            settled = true;
            window.clearTimeout(timeout);
            reject(new Error(`Realtime channel error: ${status}`));
          }
        });
      });

      this.sbChannel = ch;
      await ch.track(initialPeer).catch(() => undefined);
    }

    this.connected = true;

    // Announce presence over BroadcastChannel too
    await this.send({ type: 'peer-hello', peer: initialPeer });
  }

  async trackPresence(peer: PresencePeer): Promise<void> {
    if (this.sbChannel) {
      await this.sbChannel.track(peer).catch(() => undefined);
    }
    await this.send({
      type: 'peer-status',
      peerId: peer.id,
      patch: peer,
    });
  }

  async send(payload: RoomSignalMessage): Promise<void> {
    const env: Envelope = {
      msgId: `${this.clientId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: this.clientId,
      payload,
    };

    const tasks: Promise<unknown>[] = [];

    if (this.sbChannel) {
      tasks.push(
        this.sbChannel
          .send({
            type: 'broadcast',
            event: 'signal',
            payload: env,
          })
          .catch(() => undefined)
      );
    }

    if (this.bcChannel) {
      try {
        this.bcChannel.postMessage(env);
      } catch {
        // ignore closed channel
      }
    }

    await Promise.all(tasks);
  }

  async saveRoomMeta(meta: {
    hostId: string;
    hostName: string;
    templateId: string;
    photoCount: 2 | 4;
    sharedFilterId: string;
    sharedDesign?: SharedRoomDesign;
    status: string;
  }): Promise<void> {
    if (this.transport !== 'supabase' || !supabase) return;
    try {
      await supabase.from('rooms').upsert({
        code: this.code,
        host_id: meta.hostId,
        host_name: meta.hostName,
        template_id: meta.templateId,
        photo_count: meta.photoCount,
        shared_filter_id: meta.sharedFilterId,
        shared_design: meta.sharedDesign ?? {},
        status: meta.status,
        updated_at: new Date().toISOString(),
      });
    } catch {
      // non-fatal metadata write
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.send({ type: 'peer-leave', peerId: this.clientId }).catch(() => undefined);
    }
    this.connected = false;
    if (this.sbChannel && supabase) {
      await this.sbChannel.untrack().catch(() => undefined);
      await supabase.removeChannel(this.sbChannel).catch(() => undefined);
      this.sbChannel = null;
    }
    if (this.bcChannel) {
      this.bcChannel.close();
      this.bcChannel = null;
    }
    this.seenIds.clear();
  }
}

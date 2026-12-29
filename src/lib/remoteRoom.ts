import { isSupabaseConfigured, supabase } from './supabase';
import type { CapturedPhoto, RoomParticipant, RoomState, SharedRoomDesign } from '../types';
import type { RealtimeChannel } from '@supabase/supabase-js';

export type RoomEvent =
  | { type: 'state-sync'; state: RoomState }
  | { type: 'participant-join'; participant: RoomParticipant }
  | { type: 'participant-update'; participantId: string; patch: Partial<RoomParticipant> }
  | { type: 'countdown-start'; targetAt: number; countdownSeconds: 3 | 5 | 10; photoCount: 2 | 4 }
  | { type: 'shot-captured'; shot: CapturedPhoto }
  | { type: 'filter-change'; filterId: string }
  | { type: 'template-change'; templateId: string; photoCount: 2 | 4 }
  | { type: 'shared-design-sync'; sharedDesign: SharedRoomDesign }
  | { type: 'room-reset' };

const ROOM_STORAGE_PREFIX = 'snaptogether_room_';

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function createClientId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Dual-mode room transport bridge:
 * - Uses Supabase Realtime Broadcast + Postgres room snapshots when env keys are configured.
 * - Falls back seamlessly to BroadcastChannel + localStorage so multi-tab testing works immediately.
 */
export class RemoteRoomBridge {
  private code: string;
  private onEvent: (event: RoomEvent) => void;
  private channel: BroadcastChannel | null = null;
  private sbChannel: RealtimeChannel | null = null;
  public readonly transport: 'supabase' | 'local-demo';

  constructor(code: string, onEvent: (event: RoomEvent) => void) {
    this.code = code.toUpperCase();
    this.onEvent = onEvent;
    this.transport = isSupabaseConfigured && supabase ? 'supabase' : 'local-demo';
  }

  async connect(): Promise<void> {
    if (this.transport === 'supabase' && supabase) {
      const ch = supabase.channel(`snaptogether:room:${this.code}`, {
        config: { broadcast: { self: false } },
      });
      ch.on('broadcast', { event: 'room-event' }, (payload) => {
        if (payload?.payload) {
          this.onEvent(payload.payload as RoomEvent);
        }
      });
      await ch.subscribe();
      this.sbChannel = ch;
    }

    // Always also listen to BroadcastChannel so same-browser tabs stay ultra fast
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`snaptogether_room_${this.code}`);
      this.channel.onmessage = (msg) => {
        if (msg.data) this.onEvent(msg.data as RoomEvent);
      };
    }
  }

  async broadcast(event: RoomEvent): Promise<void> {
    if (this.transport === 'supabase' && this.sbChannel) {
      await this.sbChannel.send({
        type: 'broadcast',
        event: 'room-event',
        payload: event,
      });
    }
    if (this.channel) {
      this.channel.postMessage(event);
    }
  }

  async saveSnapshot(state: RoomState): Promise<void> {
    try {
      // Save compact snapshot (strip full high-res preview images for localStorage quota safety)
      const compact: RoomState = {
        ...state,
        participants: state.participants.map((p) => ({ ...p, previewDataUrl: undefined })),
        shots: state.shots.slice(-8),
      };
      localStorage.setItem(`${ROOM_STORAGE_PREFIX}${this.code}`, JSON.stringify(compact));
    } catch {
      // ignore quota error when storing large shots locally
    }

    if (this.transport === 'supabase' && supabase) {
      try {
        await supabase.from('rooms').upsert({
          code: this.code,
          host_id: state.hostId,
          host_name: state.hostName,
          template_id: state.templateId,
          photo_count: state.photoCount,
          status: state.status,
          shared_filter_id: state.sharedFilterId,
          shared_design: state.sharedDesign,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // non-fatal
      }
    }
  }

  static loadLocalSnapshot(code: string): RoomState | null {
    try {
      const raw = localStorage.getItem(`${ROOM_STORAGE_PREFIX}${code.toUpperCase()}`);
      if (!raw) return null;
      return JSON.parse(raw) as RoomState;
    } catch {
      return null;
    }
  }

  disconnect(): void {
    if (this.sbChannel && supabase) {
      supabase.removeChannel(this.sbChannel);
      this.sbChannel = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}

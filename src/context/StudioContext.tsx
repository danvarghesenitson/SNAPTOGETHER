import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import type {
  CapturedPhoto,
  CreationState,
  SavedCreation,
  ShareVisibility,
} from '../types';
import { DEFAULT_ADJUSTMENTS, formatTodayKoreanDate } from '../types';
import {
  loadFavoriteFilters,
  saveFavoriteFilters,
  listCreationsLocal,
  saveCreationLocal,
  deleteCreationLocal,
} from '../lib/storage';
import {
  deleteSharedPhotoRecord,
  generateSecureShareId,
  publishSharedPhoto,
  updateSharedPhotoSettings,
} from '../lib/sharing';
import {
  loadDisplayName,
  saveDisplayName,
} from '../lib/storage';
import {
  isSupabaseConfigured,
  supabase,
  syncCreationToCloud,
  syncFavoriteFiltersToCloud,
} from '../lib/supabase';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'neutral' | 'success' | 'error';
}

interface EditorDraft {
  photos: CapturedPhoto[];
  mode: 'single' | 'remote';
  roomCode?: string;
  partnerName?: string;
  existingId?: string;
  initialState: CreationState;
}

interface StudioContextValue {
  user: User | null;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  signOut: () => Promise<void>;
  displayName: string;
  setDisplayName: (name: string) => void;

  favorites: string[];
  toggleFavorite: (filterId: string) => void;
  isFavorite: (filterId: string) => boolean;

  creations: SavedCreation[];
  refreshCreations: () => Promise<void>;
  saveCreation: (creation: SavedCreation) => Promise<void>;
  removeCreation: (id: string) => Promise<void>;
  updateCreationSharing: (
    id: string,
    patch: Partial<{ visibility: ShareVisibility; allowDownload: boolean; shareId: string; version: number }>
  ) => Promise<void>;

  editorDraft: EditorDraft | null;
  setEditorDraft: (draft: EditorDraft | null) => void;
  pendingTemplateId: string | null;
  setPendingTemplateId: (id: string | null) => void;
  pendingFilterId: string | null;
  setPendingFilterId: (id: string | null) => void;

  toasts: ToastMessage[];
  notify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const StudioContext = createContext<StudioContextValue | undefined>(undefined);

export function createDefaultCreationState(
  templateId = 'seoul-4cut',
  filterId = 'korean-studio',
  existingShareId?: string
): CreationState {
  const defaultText = templateId === 'seoul-4cut' ? 'Some memories last forever ♡' : 'SNAPTOGETHER MOMENTS';
  const todayStr = formatTodayKoreanDate();
  return {
    templateId,
    filterId,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    frameColor: '#FDFBF9',
    textColor: '#2A2326',
    caption: defaultText,
    showDate: true,
    showBrand: true,
    cornerRadius: 12,
    stickers: [],
    memoryCaption: {
      enabled: true,
      text: defaultText,
      font: 'fraunces',
      fontSize: 28,
      color: '#2A2326',
      align: 'center',
      letterSpacing: 0.5,
    },
    dateConfig: {
      enabled: true,
      text: todayStr,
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
    shareSettings: {
      shareId: existingShareId || generateSecureShareId(),
      visibility: 'private',
      allowDownload: true,
      version: 1,
    },
  };
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [displayName, setDisplayNameState] = useState<string>(() => loadDisplayName());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteFilters());
  const [creations, setCreations] = useState<SavedCreation[]>([]);
  const [editorDraft, setEditorDraft] = useState<EditorDraft | null>(null);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [pendingFilterId, setPendingFilterId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: 'neutral' | 'success' | 'error' = 'neutral') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const refreshCreations = useCallback(async () => {
    const list = await listCreationsLocal();
    setCreations(list);
  }, []);

  useEffect(() => {
    refreshCreations();
  }, [refreshCreations]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const setDisplayName = useCallback((name: string) => {
    setDisplayNameState(name);
    saveDisplayName(name);
  }, []);

  const toggleFavorite = useCallback(
    (filterId: string) => {
      if (filterId === 'original') return;
      setFavorites((prev) => {
        const exists = prev.includes(filterId);
        const next = exists ? prev.filter((id) => id !== filterId) : [...prev, filterId];
        saveFavoriteFilters(next);
        syncFavoriteFiltersToCloud(next);
        return next;
      });
    },
    []
  );

  const isFavorite = useCallback((filterId: string) => favorites.includes(filterId), [favorites]);

  const saveCreation = useCallback(
    async (creation: SavedCreation) => {
      await saveCreationLocal(creation);
      const sharedRes = await publishSharedPhoto(creation);
      const synced = await syncCreationToCloud(creation);
      if (synced || sharedRes.cloudSynced) {
        creation.cloudSynced = true;
        await saveCreationLocal(creation);
      }
      await refreshCreations();
      notify(
        creation.visibility === 'unlisted'
          ? sharedRes.cloudSynced
            ? 'Saved & QR link published to cloud!'
            : 'Saved & QR link ready locally!'
          : synced
          ? 'Saved to My Creations & cloud!'
          : 'Saved to My Creations!',
        'success'
      );
    },
    [notify, refreshCreations]
  );

  const updateCreationSharing = useCallback(
    async (
      id: string,
      patch: Partial<{ visibility: ShareVisibility; allowDownload: boolean; shareId: string; version: number }>
    ) => {
      const target = creations.find((c) => c.id === id);
      if (!target) return;
      const nextShareId = patch.shareId ?? target.shareId;
      const nextVisibility = patch.visibility ?? target.visibility;
      const nextAllowDownload = patch.allowDownload ?? target.allowDownload;
      const nextVersion = patch.version ?? target.version;

      const updated: SavedCreation = {
        ...target,
        shareId: nextShareId,
        visibility: nextVisibility,
        allowDownload: nextAllowDownload,
        version: nextVersion,
        updatedAt: new Date().toISOString(),
        state: {
          ...target.state,
          shareSettings: {
            shareId: nextShareId,
            visibility: nextVisibility,
            allowDownload: nextAllowDownload,
            version: nextVersion,
          },
        },
      };

      await saveCreationLocal(updated);
      if (patch.shareId && patch.shareId !== target.shareId) {
        await updateSharedPhotoSettings(target.shareId, { visibility: 'disabled' });
        await publishSharedPhoto(updated);
      } else {
        await updateSharedPhotoSettings(nextShareId, {
          visibility: nextVisibility,
          allowDownload: nextAllowDownload,
          version: nextVersion,
        });
      }
      await refreshCreations();
    },
    [creations, refreshCreations]
  );

  const removeCreation = useCallback(
    async (id: string) => {
      const target = creations.find((c) => c.id === id);
      if (target?.shareId) {
        await deleteSharedPhotoRecord(target.shareId);
      }
      await deleteCreationLocal(id);
      if (supabase && user) {
        await supabase.from('creations').delete().eq('id', id).eq('user_id', user.id);
      }
      await refreshCreations();
      notify('Creation & shared link deleted', 'neutral');
    },
    [creations, notify, refreshCreations, user]
  );

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    notify('Signed out', 'neutral');
  }, [notify]);

  return (
    <StudioContext.Provider
      value={{
        user,
        authModalOpen,
        setAuthModalOpen,
        signOut,
        displayName,
        setDisplayName,
        favorites,
        toggleFavorite,
        isFavorite,
        creations,
        refreshCreations,
        saveCreation,
        removeCreation,
        updateCreationSharing,
        editorDraft,
        setEditorDraft,
        pendingTemplateId,
        setPendingTemplateId,
        pendingFilterId,
        setPendingFilterId,
        toasts,
        notify,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}

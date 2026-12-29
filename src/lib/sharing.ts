import QRCode from 'qrcode';
import type {
  SavedCreation,
  ShareVisibility,
  SharedPhotoRecord,
} from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

const DB_NAME = 'snaptogether_shared_db';
const DB_VERSION = 1;
const STORE_NAME = 'shared_photos';

const SAFE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/**
 * Generates a cryptographically strong, URL-safe unique sharing identifier
 * (16 chars ≈ 92 bits of entropy) before rendering the final Canvas image.
 */
export function generateSecureShareId(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = '';
  for (let i = 0; i < length; i++) {
    id += SAFE_CHARS[bytes[i] % SAFE_CHARS.length];
  }
  return id;
}

/**
 * Returns the persistent public URL encoded into the photo QR code.
 * Uses VITE_PUBLIC_SITE_URL if set, otherwise falls back to window.location.origin.
 */
export function buildShareUrl(shareId: string): string {
  const envBase = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined)?.trim();
  const base =
    envBase && !envBase.includes('yourwebsite.com')
      ? envBase.replace(/\/+$/, '')
      : typeof window !== 'undefined'
      ? window.location.origin
      : '';
  return `${base}/p/${encodeURIComponent(shareId)}`;
}

/**
 * Renders a real, high-contrast, scannable QR code onto an offscreen HTMLCanvasElement
 * with a proper quiet zone (margin: 4 modules) and error correction level H/M.
 */
export async function generateQrCanvas(url: string, size = 256): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, url, {
    width: size,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1E191B',
      light: '#FFFFFF',
    },
  });
  return canvas;
}

/**
 * Generates a crisp data URL preview of a real scannable QR code for the Editor UI.
 */
export async function generateQrDataUrl(url: string, size = 240): Promise<string> {
  return QRCode.toDataURL(url, {
    width: size,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1E191B',
      light: '#FFFFFF',
    },
  });
}

// =========================================================================
// Local IndexedDB fallback store (so /p/:shareId works offline / pre-Supabase)
// =========================================================================
function openSharedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'shareId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSharedPhotoLocal(record: SharedPhotoRecord): Promise<void> {
  try {
    const db = await openSharedDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Local shared photo store failed:', err);
  }
}

export async function getSharedPhotoLocal(shareId: string): Promise<SharedPhotoRecord | null> {
  try {
    const db = await openSharedDb();
    return await new Promise<SharedPhotoRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(shareId);
      req.onsuccess = () => resolve((req.result as SharedPhotoRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteSharedPhotoLocal(shareId: string): Promise<void> {
  try {
    const db = await openSharedDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(shareId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, content] = dataUrl.split(',');
  const mimeMatch = meta.match(/data:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(content);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Publishes or updates a shared creation record under its persistent `shareId`.
 * Uploads to private Supabase Storage + `shared_photos` table when configured,
 * and always mirrors locally in IndexedDB for instant offline testing.
 */
export async function publishSharedPhoto(creation: SavedCreation): Promise<{
  ok: boolean;
  cloudSynced: boolean;
  shareUrl: string;
}> {
  const shareId = creation.shareId;
  const shareUrl = buildShareUrl(shareId);
  const now = new Date().toISOString();
  const caption = creation.state.memoryCaption?.enabled ? creation.state.memoryCaption.text.trim() : '';
  const dateText = creation.state.dateConfig?.enabled ? creation.state.dateConfig.text.trim() : '';

  const localRecord: SharedPhotoRecord = {
    shareId,
    creationId: creation.id,
    title: creation.title,
    mode: creation.mode,
    imageUrl: creation.compositeDataUrl,
    caption,
    dateText,
    visibility: creation.visibility,
    allowDownload: creation.allowDownload,
    version: creation.version,
    roomCode: creation.roomCode,
    partnerName: creation.partnerName,
    createdAt: creation.createdAt,
    updatedAt: now,
    source: 'local',
  };

  await saveSharedPhotoLocal(localRecord);

  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, cloudSynced: false, shareUrl };
  }

  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    const ownerFolder = user?.id ?? 'shared-rooms';
    const storagePath = `${ownerFolder}/${shareId}.png`;
    const blob = dataUrlToBlob(creation.compositeDataUrl);

    const { error: uploadError } = await supabase.storage
      .from('shared-photos')
      .upload(storagePath, blob, { upsert: true, contentType: 'image/png' });

    if (uploadError) {
      console.warn('Private storage upload skipped:', uploadError.message);
      return { ok: true, cloudSynced: false, shareUrl };
    }

    const { error: dbError } = await supabase.from('shared_photos').upsert({
      share_id: shareId,
      creation_id: creation.id,
      owner_id: user?.id ?? null,
      room_code: creation.roomCode ?? null,
      title: creation.title,
      mode: creation.mode,
      storage_path: storagePath,
      caption,
      date_text: dateText,
      visibility: creation.visibility,
      allow_download: creation.allowDownload,
      version: creation.version,
      updated_at: now,
    });

    if (dbError) {
      console.warn('shared_photos upsert skipped:', dbError.message);
      return { ok: true, cloudSynced: false, shareUrl };
    }

    return { ok: true, cloudSynced: true, shareUrl };
  } catch (err) {
    console.warn('publishSharedPhoto error:', err);
    return { ok: true, cloudSynced: false, shareUrl };
  }
}

/**
 * Updates visibility / allowDownload flags for an existing shared photo record.
 */
export async function updateSharedPhotoSettings(
  shareId: string,
  patch: Partial<{ visibility: ShareVisibility; allowDownload: boolean; version: number }>
): Promise<boolean> {
  const existing = await getSharedPhotoLocal(shareId);
  if (existing) {
    await saveSharedPhotoLocal({
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  if (!isSupabaseConfigured || !supabase) return true;
  try {
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.visibility !== undefined) dbPatch.visibility = patch.visibility;
    if (patch.allowDownload !== undefined) dbPatch.allow_download = patch.allowDownload;
    if (patch.version !== undefined) dbPatch.version = patch.version;

    const { error } = await supabase
      .from('shared_photos')
      .update(dbPatch)
      .eq('share_id', shareId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Permanently deletes a shared photo record and storage object.
 */
export async function deleteSharedPhotoRecord(shareId: string): Promise<void> {
  await deleteSharedPhotoLocal(shareId);
  if (!isSupabaseConfigured || !supabase) return;
  try {
    const { data } = await supabase
      .from('shared_photos')
      .select('storage_path')
      .eq('share_id', shareId)
      .maybeSingle();
    if (data?.storage_path) {
      await supabase.storage.from('shared-photos').remove([data.storage_path]);
    }
    await supabase.from('shared_photos').delete().eq('share_id', shareId);
  } catch {
    // ignore cleanup error
  }
}

export type SharedFetchResult =
  | { status: 'ok'; record: SharedPhotoRecord }
  | { status: 'private' }
  | { status: 'disabled' }
  | { status: 'not_found' };

/**
 * Fetches a shared photo securely by `shareId`.
 * Checks Supabase Edge Function (`shared-photo`) first so unlisted/private/disabled
 * status is verified server-side and returns a short-lived signed Storage URL.
 * Falls back cleanly to IndexedDB when running in local studio mode.
 */
export async function fetchSharedPhoto(shareId: string): Promise<SharedFetchResult> {
  if (isSupabaseConfigured && supabase) {
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
      const res = await fetch(
        `${supabaseUrl}/functions/v1/shared-photo?shareId=${encodeURIComponent(shareId)}`,
        {
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${anonKey}`,
          },
        }
      );

      if (res.status === 403) return { status: 'private' };
      if (res.status === 410) return { status: 'disabled' };
      if (res.ok) {
        const json = await res.json();
        return {
          status: 'ok',
          record: {
            shareId: json.shareId,
            creationId: json.creationId ?? json.shareId,
            title: json.title ?? 'SnapTogether Memory',
            mode: json.mode ?? 'single',
            imageUrl: json.imageUrl,
            caption: json.caption ?? '',
            dateText: json.dateText ?? '',
            visibility: json.visibility ?? 'unlisted',
            allowDownload: Boolean(json.allowDownload),
            version: json.version ?? 1,
            roomCode: json.roomCode ?? undefined,
            createdAt: json.createdAt,
            updatedAt: json.updatedAt,
            source: 'supabase',
          },
        };
      }
    } catch {
      // fall through to local fallback below
    }
  }

  // Local fallback for same-browser testing / pre-Supabase deployment
  const local = await getSharedPhotoLocal(shareId);
  if (!local) return { status: 'not_found' };
  if (local.visibility === 'private') return { status: 'private' };
  if (local.visibility === 'disabled') return { status: 'disabled' };
  return { status: 'ok', record: local };
}

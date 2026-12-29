import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SavedCreation } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

/**
 * Converts a dataURL into a Blob for Supabase Storage upload.
 */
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
 * Uploads a creation to Supabase Storage and records metadata in `creations` table
 * when Supabase is configured and the user is authenticated.
 */
export async function syncCreationToCloud(creation: SavedCreation): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) return false;

    const path = `${user.id}/${creation.id}.png`;
    const blob = dataUrlToBlob(creation.compositeDataUrl);

    const { error: uploadError } = await supabase.storage
      .from('creations')
      .upload(path, blob, { upsert: true, contentType: 'image/png' });
    if (uploadError) {
      console.warn('Cloud upload skipped:', uploadError.message);
      return false;
    }

    const { error: dbError } = await supabase.from('creations').upsert({
      id: creation.id,
      user_id: user.id,
      title: creation.title,
      mode: creation.mode,
      template_id: creation.state.templateId,
      filter_id: creation.state.filterId,
      image_url: path,
      metadata: {
        state: creation.state,
        roomCode: creation.roomCode,
        partnerName: creation.partnerName,
        shareId: creation.shareId,
        visibility: creation.visibility,
        allowDownload: creation.allowDownload,
        version: creation.version,
      },
      created_at: creation.createdAt,
    });

    if (dbError) {
      console.warn('Cloud metadata insert skipped:', dbError.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Cloud sync error:', err);
    return false;
  }
}

export async function syncFavoriteFiltersToCloud(filterIds: string[]): Promise<void> {
  if (!supabase) return;
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) return;
    await supabase.from('favorite_filters').upsert({
      user_id: user.id,
      filter_ids: filterIds,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // silently ignore offline sync
  }
}

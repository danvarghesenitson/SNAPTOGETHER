// Supabase Edge Function: shared-photo
// Deploy via: supabase functions deploy shared-photo
//
// Securely validates a photo's sharing status before returning metadata and a
// short-lived signed Storage URL from the PRIVATE `shared-photos` bucket.
//
// Responses:
//   200 OK   - Unlisted photo returned with signed URL (valid 10 minutes)
//   403      - Photo is PRIVATE
//   410      - Share link has been DISABLED
//   404      - Not found

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const shareId = url.searchParams.get('shareId')?.trim() ?? '';
  const isDownload = url.searchParams.get('download') === '1';

  if (!shareId || shareId.length < 12) {
    return new Response(JSON.stringify({ error: 'Invalid share identifier' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  const { data: row, error } = await supabase
    .from('shared_photos')
    .select(
      'share_id, creation_id, room_code, title, mode, storage_path, caption, date_text, visibility, allow_download, version, created_at, updated_at'
    )
    .eq('share_id', shareId)
    .maybeSingle();

  if (error || !row) {
    return new Response(JSON.stringify({ error: 'Photo not found' }), {
      status: 404,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (row.visibility === 'private') {
    return new Response(JSON.stringify({ error: 'This memory is private' }), {
      status: 403,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (row.visibility === 'disabled') {
    return new Response(JSON.stringify({ error: 'This share link has been disabled' }), {
      status: 410,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  if (isDownload && !row.allow_download) {
    return new Response(JSON.stringify({ error: 'Downloads are disabled for this memory' }), {
      status: 403,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  // Generate short-lived signed URL (10 minutes) from PRIVATE bucket
  const { data: signed, error: signErr } = await supabase.storage
    .from('shared-photos')
    .createSignedUrl(row.storage_path, 600, {
      download: isDownload ? `snaptogether-${row.share_id}.png` : undefined,
    });

  if (signErr || !signed?.signedUrl) {
    return new Response(JSON.stringify({ error: 'Unable to sign image URL' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({
      shareId: row.share_id,
      creationId: row.creation_id,
      roomCode: row.room_code,
      title: row.title,
      mode: row.mode,
      imageUrl: signed.signedUrl,
      caption: row.caption,
      dateText: row.date_text,
      visibility: row.visibility,
      allowDownload: row.allow_download,
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
    {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    }
  );
});

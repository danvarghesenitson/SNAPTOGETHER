import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Camera, Download, EyeOff, Lock, Share2, Sparkles } from 'lucide-react';
import { fetchSharedPhoto, type SharedFetchResult } from '../lib/sharing';
import { useStudio } from '../context/StudioContext';

export const SharedPhotoPage: React.FC = () => {
  const { shareId = '' } = useParams<{ shareId: string }>();
  const { notify } = useStudio();
  const [result, setResult] = useState<SharedFetchResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSharedPhoto(shareId)
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  const handleDownload = async () => {
    if (!result || result.status !== 'ok' || !result.record.allowDownload) return;
    try {
      const url = result.record.imageUrl;
      const a = document.createElement('a');
      a.href = url;
      a.download = `snaptogether-${result.record.shareId}.png`;
      a.target = '_blank';
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      notify('Downloading memory photo!', 'success');
    } catch {
      notify('Could not download image', 'error');
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: result?.status === 'ok' ? result.record.title : 'SnapTogether Memory',
          text:
            result?.status === 'ok' && result.record.caption
              ? result.record.caption
              : 'View this SnapTogether photobooth memory ♡',
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      notify('Memory link copied!', 'success');
    } catch {
      // cancelled
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[75vh] flex-col items-center justify-center gap-3 px-4">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-studio-rose border-t-transparent" />
        <p className="text-xs font-semibold tracking-wider text-charcoal-400">
          Opening shared memory…
        </p>
      </div>
    );
  }

  if (!result || result.status !== 'ok') {
    const isPrivate = result?.status === 'private';
    const isDisabled = result?.status === 'disabled';
    return (
      <div className="mx-auto flex min-h-[72vh] max-w-md flex-col items-center justify-center px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-cream-200 text-charcoal-700">
          {isPrivate ? (
            <Lock className="h-7 w-7 text-studio-purple" />
          ) : isDisabled ? (
            <EyeOff className="h-7 w-7 text-studio-rose" />
          ) : (
            <Camera className="h-7 w-7 text-charcoal-500" />
          )}
        </div>
        <h1 className="mt-6 font-display text-3xl font-semibold text-charcoal-900">
          {isPrivate
            ? 'This memory is private'
            : isDisabled
            ? 'Share link disabled'
            : 'Memory not found'}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-charcoal-500">
          {isPrivate
            ? 'The creator has kept this photobooth strip private.'
            : isDisabled
            ? 'The owner turned off sharing for this link, so this QR code is no longer active.'
            : 'This link may have been deleted, regenerated, or created only in another browser without cloud sync enabled.'}
        </p>
        <Link
          to="/booth"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-charcoal-900 px-6 py-3.5 text-xs font-bold text-cream-50 hover:bg-studio-rose"
        >
          <Sparkles className="h-4 w-4" /> Create Your Own Memory
        </Link>
      </div>
    );
  }

  const { record } = result;

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold tracking-[0.16em] text-charcoal-600 shadow-sm ring-1 ring-charcoal-900/5">
        <Sparkles className="h-3.5 w-3.5 text-studio-rose" />
        <span>SNAPTOGETHER MEMORY</span>
      </div>

      {/* Main full-size photograph stage */}
      <div className="flex w-full justify-center rounded-4xl bg-white p-4 shadow-strip ring-1 ring-charcoal-900/5 sm:p-7">
        <img
          src={record.imageUrl}
          alt={record.caption || record.title}
          className="max-h-[78vh] w-auto max-w-full rounded-2xl object-contain"
        />
      </div>

      {/* Caption & Date summary */}
      {(record.caption || record.dateText) && (
        <div className="mt-7 text-center">
          {record.caption && (
            <p className="font-display text-2xl font-medium text-charcoal-900 sm:text-3xl">
              {record.caption}
            </p>
          )}
          {record.dateText && (
            <p className="mt-2 font-mono text-xs tracking-[0.2em] text-charcoal-400">
              {record.dateText}
            </p>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {record.allowDownload && (
          <button
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-full bg-charcoal-900 px-7 py-3.5 text-xs font-bold tracking-wide text-cream-50 shadow-card transition hover:bg-studio-rose"
          >
            <Download className="h-4 w-4" />
            DOWNLOAD PHOTO
          </button>
        )}

        <button
          onClick={handleShare}
          className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-xs font-bold tracking-wide text-charcoal-900 shadow-soft ring-1 ring-charcoal-900/10 transition hover:bg-lavender-100"
        >
          <Share2 className="h-4 w-4 text-studio-purple" />
          SHARE PHOTO
        </button>
      </div>

      {!record.allowDownload && (
        <p className="mt-3 text-[11px] font-medium text-charcoal-400">
          Downloads are turned off by the owner of this memory.
        </p>
      )}

      <Link
        to="/booth"
        className="mt-10 text-xs font-semibold text-charcoal-500 underline decoration-charcoal-300 underline-offset-4 hover:text-studio-rose"
      >
        Take your own photobooth strip on SnapTogether →
      </Link>
    </div>
  );
};

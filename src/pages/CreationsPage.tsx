import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Cloud,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  Globe2,
  Lock,
  QrCode,
  RefreshCw,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { SavedCreation, ShareVisibility } from '../types';
import { getFilterById } from '../data/filters';
import { getTemplateById } from '../data/templates';
import { buildShareUrl, generateSecureShareId } from '../lib/sharing';

export const CreationsPage: React.FC = () => {
  const { creations, removeCreation, updateCreationSharing, setEditorDraft, notify } = useStudio();
  const [filterMode, setFilterMode] = useState<'all' | 'single' | 'remote'>('all');
  const [activeShareModalId, setActiveShareModalId] = useState<string | null>(null);
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    if (filterMode === 'all') return creations;
    return creations.filter((c) => c.mode === filterMode);
  }, [creations, filterMode]);

  const modalCreation = creations.find((c) => c.id === activeShareModalId) ?? null;

  const handleEdit = (c: SavedCreation) => {
    setEditorDraft({
      photos: c.photos,
      mode: c.mode,
      roomCode: c.roomCode,
      partnerName: c.partnerName,
      existingId: c.id,
      initialState: c.state,
    });
    navigate('/editor');
  };

  const handleDownload = (c: SavedCreation) => {
    const a = document.createElement('a');
    a.href = c.compositeDataUrl;
    a.download = `snaptogether-${c.shareId || c.id}.png`;
    a.click();
    notify('Downloaded high-res creation!', 'success');
  };

  const handleShare = async (c: SavedCreation) => {
    const visibility = c.visibility ?? 'private';
    if (visibility === 'unlisted' && c.shareId) {
      const shareUrl = buildShareUrl(c.shareId);
      try {
        if (navigator.share) {
          await navigator.share({
            title: c.title,
            text: 'View our SnapTogether memory ♡',
            url: shareUrl,
          });
          return;
        }
        await navigator.clipboard.writeText(shareUrl);
        notify('Shareable memory link copied!', 'success');
        return;
      } catch {
        return;
      }
    }
    setActiveShareModalId(c.id);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.22em] text-studio-rose">
            Personal Archive
          </span>
          <h1 className="mt-2 font-display text-4xl font-semibold text-charcoal-900">
            My Creations
          </h1>
          <p className="mt-2 text-sm text-charcoal-500">
            Manage your saved photo strips, toggle QR sharing privacy, allow or pause downloads,
            or re-open any strip to edit again.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-full bg-white p-1 shadow-sm ring-1 ring-charcoal-900/10">
          {(['all', 'single', 'remote'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setFilterMode(m)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                filterMode === m ? 'bg-charcoal-900 text-cream-50' : 'text-charcoal-500'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center rounded-4xl bg-white px-6 py-20 text-center shadow-soft ring-1 ring-charcoal-900/5">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-blush-100 text-studio-rose">
            <Camera className="h-7 w-7" />
          </div>
          <h3 className="mt-5 font-display text-2xl font-semibold text-charcoal-900">
            No saved creations yet
          </h3>
          <p className="mt-2 max-w-md text-sm text-charcoal-500">
            Take your first photo strip in the Single PhotoBooth or start a synchronized session
            with a friend in the Remote Booth.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              to="/booth"
              className="inline-flex items-center gap-2 rounded-full bg-charcoal-900 px-6 py-3 text-xs font-bold text-cream-50 hover:bg-studio-rose"
            >
              <Camera className="h-4 w-4" /> Start PhotoBooth
            </Link>
            <Link
              to="/remote"
              className="inline-flex items-center gap-2 rounded-full bg-lavender-200 px-6 py-3 text-xs font-bold text-charcoal-900 hover:bg-lavender-300"
            >
              <Users className="h-4 w-4" /> Open Remote Booth
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const visibility = c.visibility ?? 'private';
            return (
              <div
                key={c.id}
                className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-charcoal-900/5 transition hover:shadow-card"
              >
                <div className="relative flex aspect-[4/5] items-center justify-center bg-cream-100 p-4">
                  <img
                    src={c.compositeDataUrl}
                    alt={c.title}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-strip"
                  />
                  <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-charcoal-900/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {c.mode === 'remote' ? 'Remote' : 'Solo'}
                    </span>
                    <button
                      onClick={() => setActiveShareModalId(c.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white ${
                        visibility === 'unlisted'
                          ? 'bg-emerald-600/95'
                          : visibility === 'disabled'
                          ? 'bg-studio-rose/90'
                          : 'bg-charcoal-700/85'
                      }`}
                    >
                      {visibility === 'unlisted' ? (
                        <Globe2 className="h-2.5 w-2.5" />
                      ) : visibility === 'disabled' ? (
                        <EyeOff className="h-2.5 w-2.5" />
                      ) : (
                        <Lock className="h-2.5 w-2.5" />
                      )}
                      {visibility}
                    </button>
                    {c.cloudSynced && (
                      <span className="flex items-center gap-1 rounded-full bg-sky-600/90 px-2 py-1 text-[10px] font-bold text-white">
                        <Cloud className="h-2.5 w-2.5" /> Cloud
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-5">
                  <h3 className="truncate font-display text-lg font-semibold text-charcoal-900">
                    {c.title}
                  </h3>
                  <p className="mt-1 text-xs text-charcoal-500">
                    {getTemplateById(c.state.templateId).name} ·{' '}
                    {getFilterById(c.state.filterId).name}
                    {c.version ? ` · v${c.version}` : ''}
                  </p>
                  <div className="mt-4 grid grid-cols-5 gap-1.5">
                    <button
                      onClick={() => handleEdit(c)}
                      className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-charcoal-900 py-2.5 text-xs font-bold text-cream-50 transition hover:bg-studio-purple"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Re-edit
                    </button>
                    <button
                      onClick={() => setActiveShareModalId(c.id)}
                      aria-label="QR and privacy settings"
                      className="flex items-center justify-center rounded-xl bg-lavender-100 py-2.5 text-studio-purple transition hover:bg-lavender-200"
                    >
                      <QrCode className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDownload(c)}
                      aria-label="Download"
                      className="flex items-center justify-center rounded-xl bg-cream-200 py-2.5 text-charcoal-800 transition hover:bg-cream-300"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleShare(c)}
                      aria-label="Share"
                      className="flex items-center justify-center rounded-xl bg-blush-100 py-2.5 text-studio-rose transition hover:bg-blush-200"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Privacy & QR Sharing Modal */}
      <AnimatePresence>
        {modalCreation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveShareModalId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-900/50 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl bg-cream-50 p-6 shadow-strip"
            >
              <button
                onClick={() => setActiveShareModalId(null)}
                aria-label="Close"
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-cream-200 text-charcoal-700"
              >
                <X className="h-4 w-4" />
              </button>

              <h3 className="font-display text-2xl font-semibold text-charcoal-900">
                QR &amp; Privacy Settings
              </h3>
              <p className="mt-1 truncate text-xs text-charcoal-500">{modalCreation.title}</p>

              <div className="mt-5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'private', label: 'Private', icon: Lock },
                    { id: 'unlisted', label: 'Unlisted', icon: Globe2 },
                    { id: 'disabled', label: 'Disabled', icon: EyeOff },
                  ] as Array<{ id: ShareVisibility; label: string; icon: React.ElementType }>
                ).map(({ id, label, icon: Icon }) => {
                  const active = (modalCreation.visibility ?? 'private') === id;
                  return (
                    <button
                      key={id}
                      onClick={async () => {
                        await updateCreationSharing(modalCreation.id, { visibility: id });
                        notify(`Sharing updated to ${label}`, 'success');
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                        active
                          ? id === 'unlisted'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-charcoal-900 text-cream-50'
                          : 'bg-white text-charcoal-600 ring-1 ring-charcoal-900/10'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

              {modalCreation.shareId && (
                <div className="mt-4 rounded-2xl bg-white p-3.5 ring-1 ring-charcoal-900/5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-charcoal-400">
                    Unique Share URL
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-charcoal-700">
                    {buildShareUrl(modalCreation.shareId)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(buildShareUrl(modalCreation.shareId));
                        notify('Link copied!', 'success');
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-3 py-1.5 text-[11px] font-bold text-charcoal-800"
                    >
                      <Copy className="h-3 w-3" /> Copy Link
                    </button>
                    {modalCreation.visibility === 'unlisted' && (
                      <a
                        href={`/p/${modalCreation.shareId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-blush-100 px-3 py-1.5 text-[11px] font-bold text-studio-rose"
                      >
                        <ExternalLink className="h-3 w-3" /> Open Page
                      </a>
                    )}
                    <button
                      onClick={async () => {
                        const newId = generateSecureShareId();
                        await updateCreationSharing(modalCreation.id, {
                          shareId: newId,
                          version: (modalCreation.version || 1) + 1,
                        });
                        notify('Regenerated QR link (old link disabled)!', 'success');
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-lavender-100 px-3 py-1.5 text-[11px] font-bold text-studio-purple"
                    >
                      <RefreshCw className="h-3 w-3" /> Regenerate QR
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between rounded-2xl bg-white p-3.5 ring-1 ring-charcoal-900/5">
                <div>
                  <p className="text-xs font-bold text-charcoal-900">Allow Downloads</p>
                  <p className="text-[11px] text-charcoal-500">
                    Visitors on /p/ link can download full photo
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await updateCreationSharing(modalCreation.id, {
                      allowDownload: !(modalCreation.allowDownload ?? true),
                    });
                    notify('Download permission updated', 'success');
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    (modalCreation.allowDownload ?? true)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-cream-200 text-charcoal-600'
                  }`}
                >
                  {(modalCreation.allowDownload ?? true) ? 'ON' : 'OFF'}
                </button>
              </div>

              <button
                onClick={async () => {
                  const id = modalCreation.id;
                  setActiveShareModalId(null);
                  await removeCreation(id);
                }}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-blush-100 py-3 text-xs font-bold text-studio-rose transition hover:bg-blush-200"
              >
                <Trash2 className="h-4 w-4" /> Delete Shared Photograph
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

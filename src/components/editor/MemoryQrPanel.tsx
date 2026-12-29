import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Calendar,
  Copy,
  ExternalLink,
  EyeOff,
  Globe2,
  Lock,
  QrCode,
  RefreshCw,
  Trash2,
  Type,
} from 'lucide-react';
import {
  CAPTION_FONTS,
  formatTodayKoreanDate,
  type CaptionFontId,
  type DateStampConfig,
  type MemoryCaptionConfig,
  type QrCodeConfig,
  type QrPosition,
  type ShareSettings,
  type ShareVisibility,
  type TextAlignOption,
} from '../../types';
import { buildShareUrl, generateQrDataUrl, generateSecureShareId } from '../../lib/sharing';

const CAPTION_COLORS = [
  '#2A2326',
  '#5B2E3B',
  '#3A2D66',
  '#4E3122',
  '#C95A75',
  '#7F63D4',
  '#FAF6F1',
  '#FFFFFF',
];

interface MemoryQrPanelProps {
  memoryCaption: MemoryCaptionConfig;
  dateConfig: DateStampConfig;
  qrConfig: QrCodeConfig;
  shareSettings: ShareSettings;
  onChangeCaption: (next: MemoryCaptionConfig) => void;
  onChangeDate: (next: DateStampConfig) => void;
  onChangeQr: (next: QrCodeConfig) => void;
  onChangeShare: (next: ShareSettings) => void;
  onNotify: (msg: string, tone?: 'neutral' | 'success' | 'error') => void;
  compact?: boolean;
  isRemote?: boolean;
}

export const MemoryQrPanel: React.FC<MemoryQrPanelProps> = ({
  memoryCaption,
  dateConfig,
  qrConfig,
  shareSettings,
  onChangeCaption,
  onChangeDate,
  onChangeQr,
  onChangeShare,
  onNotify,
  compact = false,
  isRemote = false,
}) => {
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string>('');
  const shareUrl = buildShareUrl(shareSettings.shareId);
  const isUnlisted = shareSettings.visibility === 'unlisted';

  useEffect(() => {
    if (!isUnlisted || !qrConfig.enabled) {
      setQrPreviewUrl('');
      return;
    }
    let cancelled = false;
    generateQrDataUrl(shareUrl, 180)
      .then((url) => {
        if (!cancelled) setQrPreviewUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [shareUrl, isUnlisted, qrConfig.enabled]);

  const handleToggleQr = (nextEnabled: boolean) => {
    onChangeQr({ ...qrConfig, enabled: nextEnabled });
    if (nextEnabled && shareSettings.visibility === 'private') {
      // Enabling QR automatically switches to Unlisted so the QR is genuinely scannable
      onChangeShare({ ...shareSettings, visibility: 'unlisted' });
      onNotify('Sharing switched to Unlisted Link so your QR code works!', 'success');
    }
  };

  const handleRegenerateQr = () => {
    const newId = generateSecureShareId();
    onChangeShare({
      ...shareSettings,
      shareId: newId,
      version: shareSettings.version + 1,
    });
    onNotify('Generated a fresh secure QR code & share link!', 'success');
  };

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    onNotify('Share link copied!', 'success');
  };

  const handleVisibilityChange = (visibility: ShareVisibility) => {
    onChangeShare({ ...shareSettings, visibility });
    if (visibility !== 'unlisted' && qrConfig.enabled) {
      onNotify(
        visibility === 'private'
          ? 'Private mode hides the external QR code from exports.'
          : 'Share link disabled — QR code will stop opening.',
        'neutral'
      );
    }
  };

  return (
    <div className="space-y-4">
      {isRemote && (
        <div className="rounded-2xl bg-lavender-100 px-3.5 py-2.5 text-[11px] font-semibold text-charcoal-800 ring-1 ring-lavender-300/60">
          Synced live with your partner — both of you share the exact same caption, date &amp; QR
          code.
        </div>
      )}

      {/* 1. ADD YOUR MEMORY TEXT */}
      <div className="rounded-2xl bg-cream-100 p-4 ring-1 ring-charcoal-900/5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-studio-rose" />
            <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-charcoal-900">
              Add Your Memory Text
            </span>
          </div>
          <button
            onClick={() => onChangeCaption({ ...memoryCaption, enabled: !memoryCaption.enabled })}
            className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
              memoryCaption.enabled
                ? 'bg-charcoal-900 text-cream-50'
                : 'bg-white text-charcoal-500 ring-1 ring-charcoal-900/10'
            }`}
          >
            {memoryCaption.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {memoryCaption.enabled && (
          <div className="mt-3.5 space-y-3">
            <div className="relative">
              <textarea
                rows={2}
                maxLength={120}
                value={memoryCaption.text}
                onChange={(e) => onChangeCaption({ ...memoryCaption, text: e.target.value })}
                placeholder="Some memories last forever ♡"
                className="w-full resize-none rounded-xl border border-charcoal-900/10 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-studio-rose"
              />
              {memoryCaption.text && (
                <button
                  onClick={() => onChangeCaption({ ...memoryCaption, text: '' })}
                  aria-label="Clear caption"
                  className="absolute right-2.5 top-2.5 rounded-lg p-1 text-charcoal-400 hover:bg-blush-100 hover:text-studio-rose"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Font Selector */}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {CAPTION_FONTS.map((font) => (
                <button
                  key={font.id}
                  onClick={() =>
                    onChangeCaption({ ...memoryCaption, font: font.id as CaptionFontId })
                  }
                  style={{ fontFamily: font.cssFamily }}
                  className={`rounded-xl px-2.5 py-2 text-xs transition ${
                    memoryCaption.font === font.id
                      ? 'bg-charcoal-900 text-cream-50 shadow-sm'
                      : 'bg-white text-charcoal-700 ring-1 ring-charcoal-900/10 hover:bg-cream-200'
                  }`}
                >
                  {font.label}
                </button>
              ))}
            </div>

            {/* Size & Letter Spacing */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="font-semibold text-charcoal-600">Font Size</span>
                  <span className="font-mono text-charcoal-500">{memoryCaption.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={44}
                  value={memoryCaption.fontSize}
                  onChange={(e) =>
                    onChangeCaption({ ...memoryCaption, fontSize: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="font-semibold text-charcoal-600">Spacing</span>
                  <span className="font-mono text-charcoal-500">
                    {memoryCaption.letterSpacing}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={0.5}
                  value={memoryCaption.letterSpacing}
                  onChange={(e) =>
                    onChangeCaption({ ...memoryCaption, letterSpacing: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>
            </div>

            {/* Alignment & Color */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-charcoal-900/10">
                {(
                  [
                    { id: 'left', icon: AlignLeft },
                    { id: 'center', icon: AlignCenter },
                    { id: 'right', icon: AlignRight },
                  ] as Array<{ id: TextAlignOption; icon: React.ElementType }>
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => onChangeCaption({ ...memoryCaption, align: id })}
                    aria-label={`Align ${id}`}
                    className={`rounded-lg p-1.5 transition ${
                      memoryCaption.align === id
                        ? 'bg-charcoal-900 text-cream-50'
                        : 'text-charcoal-500 hover:bg-cream-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {CAPTION_COLORS.slice(0, compact ? 5 : 7).map((hex) => (
                  <button
                    key={hex}
                    onClick={() => onChangeCaption({ ...memoryCaption, color: hex })}
                    className={`h-5 w-5 rounded-full ring-1 transition ${
                      memoryCaption.color === hex
                        ? 'scale-110 ring-2 ring-charcoal-900 ring-offset-1'
                        : 'ring-charcoal-900/20'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Text color ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={memoryCaption.color}
                  onChange={(e) => onChangeCaption({ ...memoryCaption, color: e.target.value })}
                  className="h-6 w-6 cursor-pointer rounded-md border-0 bg-transparent"
                  title="Custom caption color"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. ADD DATE */}
      <div className="rounded-2xl bg-cream-100 p-4 ring-1 ring-charcoal-900/5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-studio-purple" />
            <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-charcoal-900">
              Add Date
            </span>
          </div>
          <button
            onClick={() =>
              onChangeDate({
                ...dateConfig,
                enabled: !dateConfig.enabled,
                text: dateConfig.text || formatTodayKoreanDate(),
              })
            }
            className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
              dateConfig.enabled
                ? 'bg-charcoal-900 text-cream-50'
                : 'bg-white text-charcoal-500 ring-1 ring-charcoal-900/10'
            }`}
          >
            {dateConfig.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {dateConfig.enabled && (
          <div className="mt-3 space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={dateConfig.text}
                onChange={(e) => onChangeDate({ ...dateConfig, text: e.target.value })}
                placeholder="27.12.2026"
                className="flex-1 rounded-xl border border-charcoal-900/10 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-studio-purple"
              />
              <button
                onClick={() => onChangeDate({ ...dateConfig, text: formatTodayKoreanDate() })}
                className="shrink-0 rounded-xl bg-white px-3 py-2 text-[11px] font-bold text-charcoal-700 ring-1 ring-charcoal-900/10 hover:bg-lavender-100"
              >
                Today
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={dateConfig.font}
                onChange={(e) =>
                  onChangeDate({ ...dateConfig, font: e.target.value as CaptionFontId })
                }
                className="rounded-xl border border-charcoal-900/10 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none"
              >
                {CAPTION_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-charcoal-500">Size</span>
                <input
                  type="range"
                  min={12}
                  max={28}
                  value={dateConfig.fontSize}
                  onChange={(e) =>
                    onChangeDate({ ...dateConfig, fontSize: Number(e.target.value) })
                  }
                  className="studio-slider"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. ADD PHOTO QR CODE */}
      <div className="rounded-2xl bg-cream-100 p-4 ring-1 ring-charcoal-900/5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-charcoal-900" />
            <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-charcoal-900">
              Add Photo QR Code
            </span>
          </div>
          <button
            onClick={() => handleToggleQr(!qrConfig.enabled)}
            className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
              qrConfig.enabled
                ? 'bg-studio-rose text-white'
                : 'bg-white text-charcoal-500 ring-1 ring-charcoal-900/10'
            }`}
          >
            {qrConfig.enabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Privacy Mode Selector */}
        <div className="mt-3.5">
          <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-charcoal-400">
            Privacy &amp; Sharing Status
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'private', label: 'Private', icon: Lock },
                { id: 'unlisted', label: 'Unlisted', icon: Globe2 },
                { id: 'disabled', label: 'Disabled', icon: EyeOff },
              ] as Array<{ id: ShareVisibility; label: string; icon: React.ElementType }>
            ).map(({ id, label, icon: Icon }) => {
              const active = shareSettings.visibility === id;
              return (
                <button
                  key={id}
                  onClick={() => handleVisibilityChange(id)}
                  className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
                    active
                      ? id === 'unlisted'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-charcoal-900 text-cream-50 shadow-sm'
                      : 'bg-white text-charcoal-600 ring-1 ring-charcoal-900/10 hover:bg-cream-200'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-charcoal-500">
            {shareSettings.visibility === 'private'
              ? 'Only you & authorized participants can view. No external QR code is embedded.'
              : shareSettings.visibility === 'unlisted'
              ? 'Anyone with this unique QR code or link can view this specific memory.'
              : 'Existing sharing link and QR code are revoked and will not open.'}
          </p>
        </div>

        {qrConfig.enabled && (
          <div className="mt-3.5 space-y-3 border-t border-charcoal-900/10 pt-3.5">
            {isUnlisted && qrPreviewUrl && (
              <div className="flex items-center gap-3.5 rounded-2xl bg-white p-3 ring-1 ring-charcoal-900/5">
                <img
                  src={qrPreviewUrl}
                  alt="Scannable QR code preview"
                  className="h-20 w-20 shrink-0 rounded-lg border border-charcoal-900/10 bg-white p-1"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-[11px] font-bold text-charcoal-900">Real Scannable Link</p>
                  <p className="truncate font-mono text-[10px] text-charcoal-500">{shareUrl}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-2.5 py-1 text-[10px] font-bold text-charcoal-800 hover:bg-cream-300"
                    >
                      <Copy className="h-2.5 w-2.5" /> Copy
                    </button>
                    <button
                      onClick={handleRegenerateQr}
                      className="inline-flex items-center gap-1 rounded-full bg-lavender-100 px-2.5 py-1 text-[10px] font-bold text-studio-purple hover:bg-lavender-200"
                    >
                      <RefreshCw className="h-2.5 w-2.5" /> Regenerate
                    </button>
                    <a
                      href={`/p/${shareSettings.shareId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-blush-100 px-2.5 py-1 text-[10px] font-bold text-studio-rose hover:bg-blush-200"
                    >
                      <ExternalLink className="h-2.5 w-2.5" /> Test
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* QR Size & Position */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="font-semibold text-charcoal-600">QR Size</span>
                  <span className="font-mono text-charcoal-500">{qrConfig.size}px</span>
                </div>
                <input
                  type="range"
                  min={96}
                  max={184}
                  step={4}
                  value={qrConfig.size}
                  onChange={(e) => onChangeQr({ ...qrConfig, size: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-semibold text-charcoal-600">
                  Position
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 ring-1 ring-charcoal-900/10">
                  {(['left', 'center', 'right'] as QrPosition[]).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => onChangeQr({ ...qrConfig, position: pos })}
                      className={`rounded-lg py-1 text-[10px] font-bold capitalize transition ${
                        qrConfig.position === pos
                          ? 'bg-charcoal-900 text-cream-50'
                          : 'text-charcoal-500'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Label Text & Toggles */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[11px] font-semibold text-charcoal-600">
                  Optional Label Under QR
                </label>
                <button
                  onClick={() => onChangeQr({ ...qrConfig, showLabel: !qrConfig.showLabel })}
                  className="text-[10.5px] font-bold text-studio-purple hover:underline"
                >
                  {qrConfig.showLabel ? 'Hide' : 'Show'}
                </button>
              </div>
              {qrConfig.showLabel && (
                <input
                  type="text"
                  maxLength={36}
                  value={qrConfig.labelText}
                  onChange={(e) => onChangeQr({ ...qrConfig, labelText: e.target.value })}
                  className="w-full rounded-xl border border-charcoal-900/10 bg-white px-3 py-2 text-[11px] font-semibold tracking-wider outline-none"
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() =>
                  onChangeQr({ ...qrConfig, includeInExport: !qrConfig.includeInExport })
                }
                className={`rounded-xl py-2 text-[11px] font-bold transition ${
                  qrConfig.includeInExport
                    ? 'bg-charcoal-900 text-cream-50'
                    : 'bg-white text-charcoal-500 ring-1 ring-charcoal-900/10'
                }`}
              >
                In Download: {qrConfig.includeInExport ? 'YES' : 'NO'}
              </button>
              <button
                onClick={() =>
                  onChangeShare({
                    ...shareSettings,
                    allowDownload: !shareSettings.allowDownload,
                  })
                }
                className={`rounded-xl py-2 text-[11px] font-bold transition ${
                  shareSettings.allowDownload
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-charcoal-500 ring-1 ring-charcoal-900/10'
                }`}
              >
                Allow Downloads: {shareSettings.allowDownload ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

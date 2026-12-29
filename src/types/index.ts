export type FilterCategory =
  | 'ALL'
  | 'FAVOURITES'
  | 'AESTHETIC'
  | 'KOREAN'
  | 'RETRO'
  | 'CINEMATIC'
  | 'B&W'
  | 'CREATIVE';

export interface FilterOverlay {
  color: string;
  blendMode: GlobalCompositeOperation;
  opacity: number;
}

export interface FilterGradient {
  type: 'linear' | 'radial';
  angle?: number;
  stops: Array<{ offset: number; color: string }>;
  blendMode: GlobalCompositeOperation;
  opacity: number;
}

export interface FilterPreset {
  id: string;
  name: string;
  category: Exclude<FilterCategory, 'ALL' | 'FAVOURITES'>;
  description: string;
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  grayscale: number;
  hueRotate: number;
  blur: number;
  warmth?: number;
  tint?: number;
  fade?: number;
  grain?: number;
  vignette?: number;
  bloom?: number;
  sharpen?: number;
  vhs?: boolean;
  lightLeak?: 'warm' | 'pink' | 'cool' | 'golden';
  dateStampTint?: string;
  overlays?: FilterOverlay[];
  gradient?: FilterGradient;
}

export interface ManualAdjustments {
  filterIntensity: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  exposure: number;
  highlights: number;
  shadows: number;
  fade: number;
  sharpen: number;
  vignette: number;
  grain: number;
  bloom: number;
  blur: number;
  hueRotate: number;
}

export const DEFAULT_ADJUSTMENTS: ManualAdjustments = {
  filterIntensity: 100,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  fade: 0,
  sharpen: 0,
  vignette: 0,
  grain: 0,
  bloom: 0,
  blur: 0,
  hueRotate: 0,
};

export type AspectMode = 'portrait' | 'landscape';

export interface CapturedPhoto {
  id: string;
  originalDataUrl: string;
  width: number;
  height: number;
  aspect: AspectMode;
  takenAt: string;
  owner: 'host' | 'guest' | 'solo';
  ownerName?: string;
  slotIndex?: number;
}

export type TemplateLayoutId =
  | 'strip-4'
  | 'strip-3'
  | 'strip-2'
  | 'grid-4'
  | 'single-polaroid'
  | 'single-editorial'
  | 'remote-split-4'
  | 'remote-duo-2'
  | 'remote-grid-4'
  | 'film-reel-4'
  | 'strip-4-wide'
  | 'polaroid-duo';

export interface BoothTemplate {
  id: string;
  name: string;
  subtitle: string;
  layout: TemplateLayoutId;
  photoCount: 1 | 2 | 3 | 4;
  mode: 'single' | 'remote' | 'both';
  category: 'Classic' | 'Korean' | 'Remote' | 'Film' | 'Editorial' | 'Pastel';
  defaultFrameColor: string;
  accentColor: string;
  textColor: string;
  defaultCaption: string;
  cornerRadius: number;
  borderPattern?: 'none' | 'film-holes' | 'dots' | 'pastel-gradient' | 'hearts' | 'grid-lines' | 'checker';
  popular?: boolean;
  previewAspect: 'portrait' | 'square' | 'wide';
  description: string;
}

export type StickerId =
  | 'none'
  | 'sparkle'
  | 'heart'
  | 'bow'
  | 'star'
  | 'cherry'
  | 'seoul-stamp'
  | 'love-tag'
  | 'film-frame'
  | 'cloud';

export interface StickerPlacement {
  id: string;
  sticker: StickerId;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

// ============================================================
// Memory Caption, Date, QR Code & Privacy Sharing Types
// ============================================================

export type CaptionFontId = 'fraunces' | 'cormorant' | 'jakarta' | 'caveat' | 'mono';
export type TextAlignOption = 'left' | 'center' | 'right';
export type QrPosition = 'left' | 'center' | 'right';
export type ShareVisibility = 'private' | 'unlisted' | 'disabled';

export interface CaptionFontDef {
  id: CaptionFontId;
  label: string;
  cssFamily: string;
  canvasFamily: string;
  weight: string;
}

export const CAPTION_FONTS: CaptionFontDef[] = [
  {
    id: 'fraunces',
    label: 'Editorial Serif',
    cssFamily: '"Fraunces", Georgia, serif',
    canvasFamily: '"Fraunces", Georgia, serif',
    weight: '500',
  },
  {
    id: 'cormorant',
    label: 'Seoul Italic',
    cssFamily: '"Cormorant Garamond", Georgia, serif',
    canvasFamily: '"Cormorant Garamond", Georgia, serif',
    weight: 'italic 600',
  },
  {
    id: 'jakarta',
    label: 'Clean Sans',
    cssFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
    canvasFamily: '"Plus Jakarta Sans", sans-serif',
    weight: '600',
  },
  {
    id: 'caveat',
    label: 'Handwritten',
    cssFamily: '"Caveat", cursive',
    canvasFamily: '"Caveat", cursive',
    weight: '600',
  },
  {
    id: 'mono',
    label: 'Film Mono',
    cssFamily: '"JetBrains Mono", monospace',
    canvasFamily: '"JetBrains Mono", monospace',
    weight: '500',
  },
];

export function getCaptionFont(id: CaptionFontId): CaptionFontDef {
  return CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[0];
}

export function formatTodayKoreanDate(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export interface MemoryCaptionConfig {
  enabled: boolean;
  text: string;
  font: CaptionFontId;
  fontSize: number; // 18 to 44
  color: string;
  align: TextAlignOption;
  letterSpacing: number; // 0 to 8 px
}

export interface DateStampConfig {
  enabled: boolean;
  text: string;
  font: CaptionFontId;
  fontSize: number; // 12 to 28
}

export interface QrCodeConfig {
  enabled: boolean;
  size: number; // 88 to 190 px (on base canvas)
  position: QrPosition;
  includeInExport: boolean;
  showLabel: boolean;
  labelText: string;
}

export interface ShareSettings {
  shareId: string;
  visibility: ShareVisibility;
  allowDownload: boolean;
  version: number;
}

export interface CreationState {
  templateId: string;
  filterId: string;
  adjustments: ManualAdjustments;
  frameColor: string;
  textColor: string;
  caption: string; // legacy convenience mirror of memoryCaption.text
  showDate: boolean; // legacy convenience mirror of dateConfig.enabled
  showBrand: boolean;
  cornerRadius: number;
  stickers: StickerPlacement[];
  memoryCaption: MemoryCaptionConfig;
  dateConfig: DateStampConfig;
  qrConfig: QrCodeConfig;
  shareSettings: ShareSettings;
}

export interface SharedPhotoRecord {
  shareId: string;
  creationId: string;
  title: string;
  mode: 'single' | 'remote';
  imageUrl: string;
  storagePath?: string;
  caption: string;
  dateText: string;
  visibility: ShareVisibility;
  allowDownload: boolean;
  version: number;
  roomCode?: string;
  partnerName?: string;
  createdAt: string;
  updatedAt: string;
  ownerId?: string;
  source?: 'supabase' | 'local';
}

export interface SavedCreation {
  id: string;
  title: string;
  mode: 'single' | 'remote';
  createdAt: string;
  updatedAt?: string;
  compositeDataUrl: string;
  photos: CapturedPhoto[];
  state: CreationState;
  roomCode?: string;
  partnerName?: string;
  cloudSynced?: boolean;
  shareId: string;
  visibility: ShareVisibility;
  allowDownload: boolean;
  version: number;
}

export interface SharedRoomDesign {
  shareId: string;
  memoryCaption: MemoryCaptionConfig;
  dateConfig: DateStampConfig;
  qrConfig: QrCodeConfig;
  visibility: ShareVisibility;
  allowDownload: boolean;
}

export interface RoomParticipant {
  id: string;
  name: string;
  role: 'host' | 'guest';
  ready: boolean;
  joinedAt: string;
  previewDataUrl?: string;
  filterId?: string;
  lastCaptureCount?: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  hostName: string;
  templateId: string;
  photoCount: 2 | 4;
  countdownSeconds: 3 | 5 | 10;
  status: 'lobby' | 'countdown' | 'capturing' | 'review' | 'completed';
  participants: RoomParticipant[];
  shots: CapturedPhoto[];
  sharedFilterId: string;
  sharedDesign: SharedRoomDesign;
  createdAt: string;
  countdownTargetAt?: number;
  currentShotIndex?: number;
  transport: 'supabase' | 'local-demo';
}

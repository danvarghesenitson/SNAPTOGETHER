import type { CapturedPhoto } from '../types';

export interface SamplePhotoMeta {
  id: string;
  src: string;
  label: string;
  alt: string;
  caption: string;
  defaultFilterId: string;
  defaultTemplateId: string;
  frameColor: string;
}

/**
 * Curated studio sample photography generated exclusively for SnapTogether.
 * Always labeled clearly as "Sample Design" / "Illustrative Sample" in the UI
 * so visitors distinguish demo previews from real user creations.
 */
export const SAMPLE_IMAGES: SamplePhotoMeta[] = [
  {
    id: 'besties',
    src: '/samples/sample-besties.jpg',
    label: 'Seoul Besties',
    alt: 'Illustrative sample: two friends smiling in a minimalist Korean photobooth studio',
    caption: 'BESTIES IN SEOUL',
    defaultFilterId: 'korean-studio',
    defaultTemplateId: 'seoul-4cut',
    frameColor: '#FDFBF9',
  },
  {
    id: 'solo',
    src: '/samples/sample-solo-pastel.jpg',
    label: 'Pastel Solo',
    alt: 'Illustrative sample: soft pastel solo portrait in a Korean pink-lavender booth',
    caption: 'SOFT STUDIO DAY',
    defaultFilterId: 'pink-dream',
    defaultTemplateId: 'blush-cloud-4',
    frameColor: '#FAD7DE',
  },
  {
    id: 'couple',
    src: '/samples/sample-couple-warm.jpg',
    label: 'Warm Duo',
    alt: 'Illustrative sample: couple laughing in a warm golden photobooth studio',
    caption: 'GOOD TIMES TOGETHER',
    defaultFilterId: 'warm-seoul',
    defaultTemplateId: 'remote-duo-2',
    frameColor: '#FEF1E9',
  },
  {
    id: 'retro',
    src: '/samples/sample-friends-retro.jpg',
    label: 'Analog Friends',
    alt: 'Illustrative sample: friends posing candidly in a vintage analog photobooth',
    caption: 'ROLL NO. 04',
    defaultFilterId: 'kodak',
    defaultTemplateId: 'analog-reel',
    frameColor: '#1E191B',
  },
];

export const HERO_SAMPLE_PATHS = SAMPLE_IMAGES.map((s) => s.src);

/**
 * Loads one or more sample images as CapturedPhoto objects (so users can try
 * the Editor & filters immediately without a camera).
 */
export async function loadSamplePhotos(
  count: number,
  owner: 'solo' | 'host' | 'guest' = 'solo'
): Promise<CapturedPhoto[]> {
  const chosen = Array.from({ length: count }, (_, i) => SAMPLE_IMAGES[i % SAMPLE_IMAGES.length]);
  return chosen.map((s, idx) => ({
    id: `sample_${s.id}_${idx}_${Date.now()}`,
    originalDataUrl: s.src,
    width: 900,
    height: 1200,
    aspect: 'portrait',
    takenAt: new Date().toISOString(),
    owner,
    ownerName: owner === 'host' ? 'You' : owner === 'guest' ? 'Minji (Demo)' : undefined,
    slotIndex: idx,
  }));
}

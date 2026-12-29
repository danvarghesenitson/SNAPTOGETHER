import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, Database, Globe2, Lock, Sparkles, Sliders } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

export const AboutPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="text-center">
        <span className="text-xs font-bold uppercase tracking-[0.22em] text-studio-rose">
          Our Story
        </span>
        <h1 className="mt-2 font-display text-4xl font-semibold text-charcoal-900 sm:text-5xl">
          Built for closeness, even miles apart.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-charcoal-600">
          SNAPTOGETHER blends the tactile charm of Seoul self-photo studios with a real-time
          multiplayer camera experience. Whether you&apos;re laughing beside your best friend or
          celebrating across time zones, every strip preserves genuine moments beautifully.
        </p>
      </div>

      <div className="mt-12 grid gap-5 sm:grid-cols-2">
        {[
          {
            icon: Sparkles,
            title: '60+ True Canvas Filters',
            desc: 'Live 60fps CSS previews paired with permanent pixel-level Canvas rendering — warmth, matte fade, bloom, grain, VHS scanlines, and light leaks bake straight into your downloaded image.',
          },
          {
            icon: Lock,
            title: 'Non-Destructive Originals',
            desc: 'We always keep your original unfiltered captures inside your device IndexedDB archive so you can re-open any strip in the editor and experiment with new palettes later.',
          },
          {
            icon: Globe2,
            title: 'Dual-Mode Remote Rooms',
            desc: 'Powered by Supabase Realtime Broadcast across the globe, with a built-in BroadcastChannel fallback so you can test multi-tab rooms instantly before adding backend keys.',
          },
          {
            icon: Sliders,
            title: 'Editorial Control',
            desc: 'Fine-tune 16 manual adjustments, switch Korean & film templates, customize frame swatches, add crisp vector stickers, date stamps, and custom captions.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-charcoal-900/5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-lavender-100 text-studio-purple">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-xl font-semibold text-charcoal-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-charcoal-500">{item.desc}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-10 rounded-3xl bg-cream-50 p-7 shadow-soft ring-1 ring-charcoal-900/5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-charcoal-900 text-cream-50">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold text-charcoal-900">
              Backend Connection Status
            </h2>
            <p className="text-xs text-charcoal-500">
              {isSupabaseConfigured
                ? 'Supabase Connected — Global Realtime & Cloud Sync active.'
                : 'Local Studio Mode — IndexedDB & BroadcastChannel active.'}
            </p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-white p-4 font-mono text-xs leading-relaxed text-charcoal-700 ring-1 ring-charcoal-900/5">
          <p className="font-bold text-charcoal-900"># Netlify / Supabase Setup</p>
          <p className="mt-2">1. Create a Supabase project &amp; run supabase/schema.sql</p>
          <p>2. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env or Netlify env vars</p>
          <p>3. Optional: deploy supabase/functions/room-cleanup to prune expired rooms</p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/booth"
            className="inline-flex items-center gap-2 rounded-full bg-charcoal-900 px-6 py-3 text-xs font-bold text-cream-50 hover:bg-studio-rose"
          >
            <Camera className="h-4 w-4" /> Open PhotoBooth
          </Link>
          <Link
            to="/remote"
            className="inline-flex items-center gap-2 rounded-full bg-lavender-200 px-6 py-3 text-xs font-bold text-charcoal-900 hover:bg-lavender-300"
          >
            Create Remote Room
          </Link>
        </div>
      </div>
    </div>
  );
};

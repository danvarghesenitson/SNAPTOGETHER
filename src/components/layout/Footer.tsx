import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, Heart } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-charcoal-900/5 bg-cream-50">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-charcoal-900 text-cream-50">
                <Camera className="h-4 w-4" />
              </div>
              <span className="text-[15px] font-extrabold tracking-[0.14em] text-charcoal-900">
                SNAPTOGETHER
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-charcoal-500">
              Good Times. Better Pictures. Together. A modern Korean-inspired photobooth studio for
              solo snapshots, bestie sessions, and synchronized long-distance memories.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-charcoal-400">
                Studio
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm font-medium text-charcoal-600">
                <li>
                  <Link to="/booth" className="transition hover:text-studio-rose">
                    Single PhotoBooth
                  </Link>
                </li>
                <li>
                  <Link to="/remote" className="transition hover:text-studio-rose">
                    Remote Friends Booth
                  </Link>
                </li>
                <li>
                  <Link to="/templates" className="transition hover:text-studio-rose">
                    Template Gallery
                  </Link>
                </li>
                <li>
                  <Link to="/creations" className="transition hover:text-studio-rose">
                    My Creations
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-charcoal-400">
                Explore
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm font-medium text-charcoal-600">
                <li>
                  <Link to="/editor" className="transition hover:text-studio-rose">
                    Photo Editor
                  </Link>
                </li>
                <li>
                  <Link to="/templates?category=Korean" className="transition hover:text-studio-rose">
                    Korean 4-Cuts
                  </Link>
                </li>
                <li>
                  <Link to="/templates?category=Remote" className="transition hover:text-studio-rose">
                    Long-Distance Frames
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="transition hover:text-studio-rose">
                    About & Privacy
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-charcoal-400">
                Privacy
              </h4>
              <p className="mt-4 text-xs leading-relaxed text-charcoal-500">
                Live camera feeds are processed in your browser. Nothing is uploaded unless you
                explicitly join a remote room or save to your cloud account.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-charcoal-900/5 pt-6 text-xs text-charcoal-400 sm:flex-row">
          <p>© {new Date().getFullYear()} SNAPTOGETHER Studio. All rights reserved.</p>
          <p className="flex items-center gap-1.5 font-medium">
            Crafted for memories together <Heart className="h-3.5 w-3.5 fill-blush-400 text-blush-400" />
          </p>
        </div>
      </div>
    </footer>
  );
};

import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Menu, Sparkles, User as UserIcon, X } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/booth', label: 'PhotoBooth' },
  { to: '/remote', label: 'Remote Booth' },
  { to: '/templates', label: 'Templates' },
  { to: '/creations', label: 'My Creations' },
  { to: '/about', label: 'About' },
];

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, setAuthModalOpen } = useStudio();
  const location = useLocation();

  // Hide heavy nav padding on full-screen camera booth for maximum preview space
  const isBooth = location.pathname === '/booth';

  return (
    <header
      className={`sticky top-0 z-40 border-b border-charcoal-900/5 glass-nav transition-all ${
        isBooth ? 'hidden md:block' : 'block'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="group flex items-center gap-2.5 focus:outline-none"
        >
          <div className="relative flex h-9 w-9 items-center justify-center rounded-2xl bg-charcoal-900 text-cream-50 shadow-sm transition-transform duration-300 group-hover:scale-105">
            <Camera className="h-4 w-4" strokeWidth={2.2} />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-cream-100 bg-blush-400" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-extrabold tracking-[0.14em] text-charcoal-900">
              SNAPTOGETHER
            </span>
            <span className="mt-0.5 text-[10px] font-medium tracking-[0.2em] text-charcoal-400">
              STUDIO
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `relative rounded-full px-3.5 py-2 text-[13.5px] font-semibold transition-colors ${
                  isActive
                    ? 'text-charcoal-900'
                    : 'text-charcoal-500 hover:bg-cream-200/70 hover:text-charcoal-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm ring-1 ring-charcoal-900/5"
                    />
                  )}
                  {link.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAuthModalOpen(true)}
            className="hidden items-center gap-2 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-charcoal-700 shadow-sm ring-1 ring-charcoal-900/10 transition hover:bg-cream-50 sm:flex"
          >
            <UserIcon className="h-3.5 w-3.5 text-studio-purple" />
            <span>{user ? user.email?.split('@')[0] : 'Sign In'}</span>
          </button>

          <Link
            to="/booth"
            className="hidden items-center gap-1.5 rounded-full bg-charcoal-900 px-4 py-2 text-xs font-bold tracking-wide text-cream-50 shadow-sm transition hover:bg-studio-rose sm:flex"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>START BOOTH</span>
          </Link>

          <button
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-charcoal-800 shadow-sm ring-1 ring-charcoal-900/10 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-charcoal-900/5 bg-cream-50/95 backdrop-blur-xl lg:hidden"
          >
            <nav className="mx-auto flex max-w-md flex-col gap-1.5 px-4 py-5">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-2xl px-4 py-3 text-[15px] font-semibold transition ${
                      isActive
                        ? 'bg-charcoal-900 text-cream-50 shadow-sm'
                        : 'text-charcoal-700 hover:bg-cream-200/70'
                    }`
                  }
                >
                  <span>{link.label}</span>
                  <span className="text-xs opacity-50">→</span>
                </NavLink>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-charcoal-900/5 pt-4">
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-white py-3 text-sm font-semibold text-charcoal-800 ring-1 ring-charcoal-900/10"
                >
                  <UserIcon className="h-4 w-4 text-studio-purple" />
                  {user ? 'Account' : 'Sign In'}
                </button>
                <Link
                  to="/remote"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-lavender-200 py-3 text-sm font-bold text-charcoal-900"
                >
                  Create Room
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

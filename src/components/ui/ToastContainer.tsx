import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

export const ToastContainer: React.FC = () => {
  const { toasts } = useStudio();

  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex w-full max-w-sm -translate-x-1/2 flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            className="flex items-center gap-2 rounded-full bg-charcoal-900 px-4 py-2.5 text-xs font-semibold text-cream-50 shadow-strip"
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : toast.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 text-blush-300" />
            ) : (
              <Sparkles className="h-4 w-4 text-lavender-300" />
            )}
            <span>{toast.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

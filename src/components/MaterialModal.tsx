import { useEffect, useRef, useState } from 'react';
import type { MaterialSwatch } from '../data/content';
import { PortfolioImage } from './PortfolioImage';
import { X } from 'lucide-react';

interface MaterialModalProps {
  swatch: MaterialSwatch | null;
  onClose: () => void;
  triggerElement: HTMLElement | null;
}

export function MaterialModal({ swatch, onClose, triggerElement }: MaterialModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    clearCloseTimer();

    if (swatch) {
      setIsClosing(false);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        closeButtonRef.current?.focus({ preventScroll: true });
      });
    } else {
      setIsClosing(false);
      if (dialog.open) {
        dialog.close();
      }
      triggerElement?.focus({ preventScroll: true });
    }

    return () => {
      clearCloseTimer();
    };
  }, [swatch, triggerElement]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !swatch) return;

    const handleTabTrap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener('keydown', handleTabTrap);
    return () => dialog.removeEventListener('keydown', handleTabTrap);
  }, [swatch]);

  const handleInitiateClose = () => {
    if (isClosing) return;

    clearCloseTimer();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      if (dialogRef.current?.open) dialogRef.current.close();
      onClose();
      triggerElement?.focus({ preventScroll: true });
      return;
    }

    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (dialogRef.current?.open) {
        dialogRef.current.close();
      }
      setIsClosing(false);
      onClose();
      triggerElement?.focus({ preventScroll: true });
    }, 140);
  };

  const handleCloseButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    handleInitiateClose();
  };

  const handleCancel = (e: React.SyntheticEvent) => {
    e.preventDefault();
    handleInitiateClose();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      handleInitiateClose();
    }
  };

  if (!swatch?.image) return null;

  const displayLabel = swatch.label.toUpperCase();

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={`fixed inset-0 z-50 m-auto p-0 bg-transparent backdrop:bg-black/92 w-[92vw] max-w-5xl h-auto max-h-[88dvh] md:w-[94vw] md:h-[640px] md:max-h-[90dvh] overflow-hidden border-0 text-[#F5F3EF] ${
        isClosing ? 'animate-modal-close' : 'animate-modal-open'
      }`}
      aria-labelledby="material-modal-title"
      aria-describedby="material-modal-desc"
    >
      <div className="bg-[#060606] h-auto md:h-full max-h-[88dvh] md:max-h-none p-5 sm:p-7 md:p-10 flex flex-col justify-between gap-4 md:gap-0 overflow-hidden">
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <span className="text-[9px] sm:text-[10px] font-mono tracking-[0.2em] sm:tracking-[0.28em] text-[#B8B5B1] uppercase block mb-1.5 leading-snug md:mb-1 md:leading-normal">
              Material Specimen · Close Inspection
            </span>
            <h2
              id="material-modal-title"
              className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 md:block text-[1.75rem] leading-[0.95] sm:text-4xl md:leading-normal font-display uppercase tracking-tight"
            >
              <span>{displayLabel}</span>
              <span className="font-mono text-[11px] sm:text-xs text-[#B8B5B1] tracking-[0.06em] md:tracking-normal md:align-middle md:ml-2">
                {swatch.id}
              </span>
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleCloseButtonClick}
            className="relative z-20 shrink-0 -mr-2 -mt-2 md:mr-0 md:mt-0 min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 inline-flex items-center justify-center p-2 cursor-pointer touch-manipulation text-[#F5F3EF]/85 hover:text-[#F5F3EF] transition-colors focus-visible:outline-2 focus-visible:outline-[#F5F3EF] focus-visible:outline-offset-2"
            aria-label="Close enlarged material view"
          >
            <X className="w-6 h-6 pointer-events-none" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto overscroll-contain pr-0.5 md:overflow-visible md:pr-0 md:grid md:grid-cols-12 md:gap-10 md:items-center md:my-4">
          <div className="shrink-0 md:shrink md:col-span-7 h-[min(32dvh,220px)] sm:h-64 md:h-full md:self-stretch min-h-0 min-w-0 flex items-center justify-center p-1 md:p-0">
            <PortfolioImage
              asset={swatch.image}
              className="max-h-full max-w-full w-auto h-auto object-contain drop-shadow-[0_24px_48px_rgba(0,0,0,0.9)]"
              eager
            />
          </div>

          <div className="md:col-span-5 flex flex-col justify-start md:justify-center space-y-4 md:space-y-5 min-h-0 md:overflow-y-auto md:pr-1">
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#B8B5B1] block">
                Source Mapping
              </span>
              <p id="material-modal-desc" className="font-serif italic text-xl sm:text-2xl text-[#F5F3EF] leading-snug">
                {swatch.provisionalPage}
              </p>
              <p className="text-[13px] sm:text-xs text-[#B8B5B1]/85 font-sans leading-relaxed pt-0.5 md:pt-1">
                {swatch.textureHint}. Visual record preserved from original portfolio plate without inferred fibre composition.
              </p>
            </div>

            <div className="space-y-1 pt-2 font-mono text-[11px] leading-relaxed text-[#B8B5B1] md:leading-normal">
              <p>Archive identifier: {displayLabel} · {swatch.id}</p>
              <p>Native source plate: {swatch.image.width} × {swatch.image.height}px</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-white/10 md:border-t-0 md:pt-0 text-[10px] sm:text-[11px] font-mono text-[#B8B5B1] shrink-0">
          <span className="leading-snug md:leading-normal">
            <span className="md:hidden">Tap outside to return</span>
            <span className="hidden md:inline">ESC or click outside to return</span>
          </span>
          <button
            type="button"
            onClick={handleCloseButtonClick}
            className="editorial-link shrink-0 whitespace-nowrap min-h-[44px] md:min-h-0 inline-flex items-center text-xs uppercase tracking-[0.22em] text-[#F5F3EF] cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-[#F5F3EF] focus-visible:outline-offset-4"
          >
            Close View
          </button>
        </div>
      </div>
    </dialog>
  );
}

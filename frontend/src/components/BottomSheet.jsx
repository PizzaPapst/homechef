import { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function BottomSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  closeLabel = 'Schließen',
  panelClassName = '',
  stickyHeader = null,
  children,
  footer,
}) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose?.();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-ink/35 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative z-10 w-full max-w-[430px] max-h-[85vh] supports-[height:100dvh]:max-h-[85dvh] flex flex-col bg-card rounded-t-[20px] border-t border-x border-hairline shadow-sheet overflow-hidden${panelClassName ? ` ${panelClassName}` : ''}`}
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div
            aria-hidden="true"
            className="w-9 h-1 rounded-full bg-ink/20"
          />
        </div>

        <div className="px-4 pt-2 pb-3 flex items-start justify-between gap-3 border-b border-hairline shrink-0">
          <div className="min-w-0 flex-1 pt-1">
            <h2
              id={titleId}
              className="font-editorial text-[20px] leading-[1.2] font-normal text-ink"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="inline-flex items-center justify-center w-11 h-11 -mr-2 rounded-[10px] text-ink-secondary hover:bg-raised hover:text-ink active:scale-[0.98] transition-[background-color,color,transform] duration-150 shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {stickyHeader && (
          <div className="max-h-[30vh] supports-[height:100dvh]:max-h-[30dvh] overflow-y-auto overflow-x-hidden px-4 pt-3 pb-2.5 border-b border-hairline bg-card shrink-0">
            {stickyHeader}
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-3">
          {children}
        </div>

        {footer && (
          <div className="px-4 pt-3 pb-4 bg-card shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

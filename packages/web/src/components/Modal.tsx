import { type ReactNode, useEffect } from "react";
import { useScrollLock } from "../useScrollLock";
import { useDialogFocus } from "../useDialogFocus";
import { useSwipeToDismiss } from "../useSwipeToDismiss";

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}

/** Minimal centered modal: an X (top-right), backdrop click, Escape, and swipe-down all close it.
 *  Background scroll is locked while open. */
export function Modal({ title, onClose, children, wide = false }: ModalProps) {
  useScrollLock();
  const { dragY, scrollRef, handlers } = useSwipeToDismiss(onClose);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Moves focus in on open, keeps Tab inside, and puts it back on the trigger on close.
  const focusPanel = useDialogFocus();

  return (
    <div className="sheet-dim fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        ref={(el) => {
          scrollRef.current = el;
          focusPanel(el);
        }}
        tabIndex={-1}
        className={`relative w-full ${wide ? "max-w-4xl" : "dialog-panel"} max-h-[85dvh] overflow-y-auto overscroll-contain rounded-2xl bg-ink-soft border border-white/15 p-5 sm:p-7`}
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragY ? "none" : "transform 0.2s ease",
        }}
        onClick={(e) => e.stopPropagation()}
        {...handlers}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-lg text-muted hover:bg-white/10 hover:text-cream transition-colors"
        >
          ✕
        </button>
        <h2 tabIndex={-1} className="font-display text-3xl font-bold mb-5 pr-12 [overflow-wrap:anywhere]">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

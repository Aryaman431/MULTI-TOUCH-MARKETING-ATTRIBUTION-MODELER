'use client';

import { useEffect, useRef, useState } from 'react';

const INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="option"]',
  '[role="treeitem"]',
  'summary',
  '[data-cursor]',
].join(',');

/**
 * Adaptive custom cursor: a fast dot + a lerped ring, blended with
 * `difference` so it always contrasts with the content beneath it.
 * Only rendered on fine-pointer devices without reduced-motion.
 */
export default function Cursor() {
  const [enabled, setEnabled] = useState(false);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  const posRef = useRef({ x: 0, y: 0 });
  const ringPosRef = useRef({ x: 0, y: 0 });
  const dotScaleRef = useRef(1);
  const ringScaleRef = useRef(1);
  const tintRef = useRef(false);

  // Capability gate — render nothing on touch devices / reduced motion.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    // Hide the native cursor only while the custom cursor is rendered.
    document.documentElement.classList.add('custom-cursor-active');

    let rafId = 0;
    let initialised = false;

    const onPointerMove = (e: PointerEvent) => {
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      if (!initialised) {
        initialised = true;
        ringPosRef.current.x = e.clientX;
        ringPosRef.current.y = e.clientY;
      }
    };

    const onPointerDown = () => {
      dotScaleRef.current = 1.6;
    };

    const onPointerUp = () => {
      dotScaleRef.current = 1;
    };

    const onPointerOver = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const hit =
        target && typeof target.closest === 'function'
          ? target.closest(INTERACTIVE_SELECTOR)
          : null;
      if (hit) {
        ringScaleRef.current = 1.6;
        tintRef.current = true;
      } else {
        ringScaleRef.current = 1;
        tintRef.current = false;
      }
    };

    const loop = () => {
      const { x, y } = posRef.current;
      const ringPos = ringPosRef.current;
      ringPos.x += (x - ringPos.x) * 0.18;
      ringPos.y += (y - ringPos.y) * 0.18;

      dot.style.transform = `translate3d(${x - 4}px, ${y - 4}px, 0) scale(${dotScaleRef.current})`;
      ring.style.transform = `translate3d(${ringPos.x - 17}px, ${ringPos.y - 17}px, 0) scale(${ringScaleRef.current})`;
      ring.style.borderColor = tintRef.current
        ? '#22d3ee'
        : 'rgba(234, 241, 248, 0.55)';

      rafId = requestAnimationFrame(loop);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointerover', onPointerOver, { passive: true });
    rafId = requestAnimationFrame(loop);

    return () => {
      document.documentElement.classList.remove('custom-cursor-active');
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointerover', onPointerOver);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[9999] mix-blend-difference"
    >
      <div
        ref={dotRef}
        className="absolute left-0 top-0 h-2 w-2 rounded-full bg-white"
      />
      <div
        ref={ringRef}
        className="absolute left-0 top-0 h-[34px] w-[34px] rounded-full border border-white/55"
      />
    </div>
  );
}

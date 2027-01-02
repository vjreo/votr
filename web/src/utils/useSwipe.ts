import { useEffect, useRef, useState, type PointerEvent } from 'react';

/** A slow drag past this many pixels counts, even if the finger then stops. */
const FAR_PX = 64;
/** A quick flick counts sooner: this far, still moving at this speed (pixels per ms) on release. */
const FLICK_PX = 24;
const FLICK_SPEED = 0.12;
/** Movement before a touch is read as a swipe or a scroll. */
const SLOP_PX = 6;
/** Only the last moments before letting go set the speed. */
const SPEED_WINDOW_MS = 100;

interface Gesture {
  id: number;
  x: number;
  y: number;
  swiping: boolean;
  trail: { x: number; at: number }[];
}

/** Which way a finished drag goes: 1 right, -1 left, 0 back to the middle. */
export function swipeDirection(dx: number, speed: number): -1 | 0 | 1 {
  const side = dx > 0 ? 1 : -1;
  if (Math.abs(dx) >= FAR_PX) return speed * side < -FLICK_SPEED ? 0 : side; // Flung back: changed their mind.
  if (Math.abs(dx) >= FLICK_PX && speed * side >= FLICK_SPEED) return side;
  return 0;
}

/**
 * Sideways swipes on a card that still lets the page scroll up and down.
 * `dragX` is null when nobody is dragging.
 */
export function useSwipe(onSwipe: (direction: -1 | 1) => void) {
  const [dragX, setDragX] = useState<number | null>(null);
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  const gesture = useRef<Gesture | null>(null);

  /** Sideways or not, decided once. An up or down movement is left to the page. */
  const isSwipe = (x: number, y: number) => {
    const g = gesture.current;
    if (!g) return false;
    if (!g.swiping) {
      const dx = Math.abs(x - g.x);
      const dy = Math.abs(y - g.y);
      if (Math.max(dx, dy) < SLOP_PX) return false;
      if (dx < dy) {
        gesture.current = null;
        return false;
      }
      g.swiping = true;
    }
    return true;
  };

  // Once it's a swipe, keep the page still: a thumb moves in an arc, and the
  // browser would otherwise take over to scroll and cancel the swipe.
  // React's own touch listeners are passive, so this one is added by hand.
  useEffect(() => {
    if (!surface) return;
    const hold = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (e.touches.length === 1 && e.cancelable && isSwipe(touch.clientX, touch.clientY)) e.preventDefault();
    };
    surface.addEventListener('touchmove', hold, { passive: false });
    return () => surface.removeEventListener('touchmove', hold);
  }, [surface]);

  const stop = () => {
    gesture.current = null;
    setDragX(null);
  };

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, swiping: false, trail: [{ x: e.clientX, at: e.timeStamp }] };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (gesture.current?.id !== e.pointerId || !isSwipe(e.clientX, e.clientY)) return;
      const g = gesture.current;
      g.trail.push({ x: e.clientX, at: e.timeStamp });
      setDragX(e.clientX - g.x);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const g = gesture.current;
      if (g?.id !== e.pointerId) return;
      stop();
      if (!g.swiping) return;
      const from = g.trail.find((p) => e.timeStamp - p.at <= SPEED_WINDOW_MS);
      const speed = from ? (e.clientX - from.x) / Math.max(1, e.timeStamp - from.at) : 0;
      const direction = swipeDirection(e.clientX - g.x, speed);
      if (direction) onSwipe(direction);
    },
    // The browser took the touch away, so it was never an answer.
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      if (gesture.current === null || gesture.current.id === e.pointerId) stop();
    },
  };

  return { dragX, surfaceRef: setSurface, handlers };
}

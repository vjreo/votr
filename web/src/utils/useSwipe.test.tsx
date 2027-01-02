import { describe, it, expect, vi } from 'vitest';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { swipeDirection, useSwipe } from './useSwipe';

function Card({ onSwipe }: { onSwipe: (d: -1 | 1) => void }) {
  const { dragX, surfaceRef, handlers } = useSwipe(onSwipe);
  return <div ref={surfaceRef}><div data-testid="card" {...handlers}>{dragX ?? 'still'}</div></div>;
}

/** jsdom has no PointerEvent, so the fields are set by hand. */
function send(type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', x: number, y: number, at: number) {
  const card = screen.getByTestId('card');
  const event = createEvent[type](card);
  for (const [k, value] of Object.entries({ clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, timeStamp: at })) {
    Object.defineProperty(event, k, { value });
  }
  fireEvent(card, event);
}

describe('swipeDirection', () => {
  it('counts a long drag, or a short quick flick, and nothing less', () => {
    expect(swipeDirection(120, 0)).toBe(1);
    expect(swipeDirection(-120, 0)).toBe(-1);
    expect(swipeDirection(40, 0.8)).toBe(1);
    expect(swipeDirection(-40, -0.8)).toBe(-1);
    expect(swipeDirection(40, 0.05)).toBe(0);
    expect(swipeDirection(8, 2)).toBe(0);
  });

  it('does not count a card flung back toward the middle', () => {
    expect(swipeDirection(120, -0.8)).toBe(0);
  });
});

describe('useSwipe', () => {
  it('follows the finger and answers on a quick flick', () => {
    const onSwipe = vi.fn();
    render(<Card onSwipe={onSwipe} />);
    send('pointerDown', 200, 300, 0);
    send('pointerMove', 160, 305, 40);
    expect(screen.getByTestId('card')).toHaveTextContent('-40');
    send('pointerUp', 150, 305, 50);
    expect(onSwipe).toHaveBeenCalledExactlyOnceWith(-1);
    expect(screen.getByTestId('card')).toHaveTextContent('still');
  });

  it('leaves an up or down movement to the page', () => {
    const onSwipe = vi.fn();
    render(<Card onSwipe={onSwipe} />);
    send('pointerDown', 200, 300, 0);
    send('pointerMove', 203, 260, 30);
    send('pointerMove', 330, 200, 60);
    send('pointerUp', 330, 200, 70);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('never answers when the browser cancels the touch', () => {
    const onSwipe = vi.fn();
    render(<Card onSwipe={onSwipe} />);
    send('pointerDown', 200, 300, 0);
    send('pointerMove', 340, 300, 60);
    send('pointerCancel', 340, 300, 70);
    expect(onSwipe).not.toHaveBeenCalled();
    expect(screen.getByTestId('card')).toHaveTextContent('still');
  });

  it('holds the page still during a swipe but not during a scroll', () => {
    render(<Card onSwipe={() => {}} />);
    const card = screen.getByTestId('card');
    const touch = (clientX: number, clientY: number) => fireEvent.touchMove(card, { touches: [{ clientX, clientY }] });
    send('pointerDown', 200, 300, 0);
    expect(touch(260, 320)).toBe(false); // Default prevented.
    send('pointerCancel', 260, 320, 20);
    send('pointerDown', 200, 300, 30);
    expect(touch(205, 250)).toBe(true);
  });
});

import { useLayoutEffect, useRef, type RefObject } from 'react';

type Point = { x: number; y: number };
type Gesture = MouseEvent & { scale: number };

// The diagram is centered with auto margins until it overflows the viewport.
export function anchoredScroll(
  scroll: number,
  viewport: number,
  size: number,
  before: number,
  after: number,
  anchor: number,
) {
  const margin = Math.max(0, (viewport - size * before) / 2);
  return Math.max(0, (scroll + anchor - margin) * (after / before) - anchor);
}

export function useCanvasZoom(
  viewport: RefObject<HTMLDivElement | null>,
  zoom: number,
  setScale: (value: number) => void,
  width: number,
  height: number,
) {
  const previous = useRef(zoom);
  const pending = useRef(zoom);
  const anchor = useRef<Point | null>(null);

  useLayoutEffect(() => {
    const el = viewport.current!;
    const x = anchor.current?.x ?? el.clientWidth / 2;
    const y = anchor.current?.y ?? el.clientHeight / 2;
    el.scrollLeft = anchoredScroll(el.scrollLeft, el.clientWidth, width, previous.current, zoom, x);
    el.scrollTop = anchoredScroll(el.scrollTop, el.clientHeight, height, previous.current, zoom, y);
    previous.current = pending.current = zoom;
    anchor.current = null;
  }, [zoom, width, height, viewport]);

  useLayoutEffect(() => {
    const el = viewport.current!;
    const controller = new AbortController();
    const options = { passive: false, signal: controller.signal };
    const pointers = new Map<number, Point>();
    let gestureScale = 0;

    function scaleAt(factor: number, clientX: number, clientY: number) {
      if (!Number.isFinite(factor) || factor <= 0) return;
      const next = Math.min(2, Math.max(Math.min(0.1, pending.current), pending.current * factor));
      if (next === pending.current) return;
      const rect = el.getBoundingClientRect();
      anchor.current = { x: clientX - rect.left, y: clientY - rect.top };
      pending.current = next;
      setScale(next);
    }

    // Chromium and Firefox deliver trackpad pinches as Ctrl+wheel.
    el.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey) return;
        event.preventDefault();
        if (!gestureScale) scaleAt(Math.exp(-event.deltaY * 0.01), event.clientX, event.clientY);
      },
      options,
    );

    // Safari sends cumulative gesture scales. Touchscreens use the pointers below.
    el.addEventListener(
      'gesturestart',
      (event) => {
        event.preventDefault();
        gestureScale = 1;
      },
      options,
    );
    el.addEventListener(
      'gesturechange',
      (event) => {
        event.preventDefault();
        const { scale, clientX, clientY } = event as Gesture;
        if (gestureScale && pointers.size < 2) scaleAt(scale / gestureScale, clientX, clientY);
        gestureScale = scale;
      },
      options,
    );
    el.addEventListener(
      'gestureend',
      (event) => {
        event.preventDefault();
        gestureScale = 0;
      },
      options,
    );

    el.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        const link = (event.target as Element).closest('a,button');
        if (link && event.pointerType !== 'touch') return;
        // Preserve ordinary taps on table and column links.
        (link ?? el).setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      },
      options,
    );
    el.addEventListener(
      'pointermove',
      (event) => {
        const last = pointers.get(event.pointerId);
        if (!last) return;
        const { clientX: x, clientY: y } = event;
        if (pointers.size === 1) {
          el.scrollBy(last.x - x, last.y - y);
        } else if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const other = (a === last ? b : a)!;
          const distance = Math.hypot(last.x - other.x, last.y - other.y);
          if (distance) scaleAt(Math.hypot(x - other.x, y - other.y) / distance, (x + other.x) / 2, (y + other.y) / 2);
        }
        pointers.set(event.pointerId, { x, y });
      },
      options,
    );
    const release = (event: PointerEvent) => pointers.delete(event.pointerId);
    el.addEventListener('pointerup', release, options);
    el.addEventListener('pointercancel', release, options);
    el.addEventListener('lostpointercapture', release, options);
    return () => controller.abort();
  }, [viewport, setScale]);
}

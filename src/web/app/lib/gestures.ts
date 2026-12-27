// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What a hand does with a picture or a video on the whole screen. A finger drawn sideways: what is
// under it follows, and the next one comes in behind it. On a picture two fingers, two taps or a
// wheel zoom, and then one finger moves around in it. It loads apart, with the first one opened
// (components/media-view.tsx).

/** How far a finger goes, in pixels, for it to count. */
const ENOUGH = 56;
/** Less than this, it is a tap. */
const STILL = 8;
/** The strip at a video's foot where a finger moves its time bar. */
const CONTROLS = 80;
/** Two taps within this time, in milliseconds, are one gesture. */
const DOUBLE = 300;
const MAX_ZOOM = 5;
const DOUBLE_ZOOM = 2.5;
const TIME = { duration: 200, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" };

type Point = { x: number; y: number };
/** How large the picture is, and how far from the middle. */
type View = Point & { scale: number };
const WHOLE: View = { scale: 1, x: 0, y: 0 };
const within = (value: number, most: number) => Math.min(most, Math.max(-most, value));

/** A picture kept over the screen: it cannot be dragged out of sight. */
const kept = (image: HTMLImageElement, stage: HTMLElement, to: View): View => {
  const scale = Math.min(MAX_ZOOM, Math.max(1, to.scale));
  const { clientWidth: width, clientHeight: height } = stage;
  // As its `object-fit` shows it: whole, and never larger than it is.
  const { naturalWidth: w, naturalHeight: h } = image;
  const fit = Math.min(1, width / w, height / h);
  return {
    scale,
    x: within(to.x, Math.max(0, (w * fit * scale - width) / 2)),
    y: within(to.y, Math.max(0, (h * fit * scale - height) / 2)),
  };
};

type Way = 1 | -1;
type Stage = {
  stage: HTMLElement;
  /** Zooms and taps are a picture's: a video has its own controls. */
  isPhoto: () => boolean;
  /** Whether there is one more: 1 for the next (a finger goes leftwards), -1 for the one before. */
  can: (way: Way) => boolean;
  go: (way: Way) => void;
};

export const mountGestures = ({ stage, isPhoto, can, go }: Stage) => {
  // Around it: while the next one comes in, a finger may land where it is not yet.
  const around = stage.parentElement ?? stage;
  let view = WHOLE;
  const fingers = new Map<number, Point>();
  /** Where a gesture began; `spread` between two fingers. */
  let from: (Point & { view: View; spread?: number; moved: boolean }) | null = null;
  let tapped = -DOUBLE;
  const moves = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** The page itself is zoomed in: a finger then moves around in it. */
  const pageZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

  const picture = () => (isPhoto() ? stage.querySelector("img") : null);
  const put = (to: View) => {
    const image = picture();
    if (!image) return;
    view = kept(image, stage, to);
    const { scale, x, y } = view;
    image.style.transform = scale > 1 ? `translate(${x}px, ${y}px) scale(${scale})` : "";
    stage.toggleAttribute("data-zoomed", scale > 1);
  };
  const middleOf = (): Point => {
    const { left, top, width, height } = stage.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  };
  /** The point of the picture under the hand stays under it. */
  const zoomTo = (scale: number, at: Point, start = view, dragged: Point = at) => {
    const middle = middleOf();
    const times = Math.min(MAX_ZOOM, Math.max(1, scale)) / start.scale;
    put({
      scale: start.scale * times,
      x: dragged.x - middle.x - (at.x - middle.x - start.x) * times,
      y: dragged.y - middle.y - (at.y - middle.y - start.y) * times,
    });
  };
  /** At once under a finger; smoothly when it is asked for with a tap or a key. */
  const smoothly = (change: () => void) => {
    const image = picture();
    const before = image && getComputedStyle(image).transform;
    change();
    if (image && before && moves()) {
      image.animate([{ transform: before }, { transform: image.style.transform || "none" }], TIME);
    }
  };
  /** The stage where it was, from where the finger left it. */
  const settle = () => {
    const before = stage.style.transform;
    stage.style.transform = "";
    if (before && moves()) stage.animate([{ transform: before }, { transform: "none" }], TIME);
  };
  /** The one leaving goes on to its side, and the next one comes in behind it. */
  const slide = (way: Way, far: number) => {
    stage.style.transform = "";
    const old = moves() && picture()?.cloneNode();
    go(way);
    if (!old || !(old instanceof HTMLElement)) return;
    const width = stage.clientWidth;
    const across = (start: number, end: number) => [
      { transform: `translateX(${start}px)` },
      { transform: `translateX(${end}px)` },
    ];
    old.ariaHidden = "true";
    old.style.pointerEvents = "none";
    stage.before(old);
    const out = old.animate(across(far, -way * width), TIME);
    out.onfinish = out.oncancel = () => old.remove();
    stage.animate(across(way * width + far, 0), TIME);
  };
  const begin = () => {
    const [a, b] = [...fingers.values()];
    if (!a) {
      from = null;
      return;
    }
    const middle = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
    const spread = b && Math.hypot(a.x - b.x, a.y - b.y);
    from = { ...middle, view, spread, moved: Boolean(b) };
    if (b) stage.style.transform = "";
  };
  const lift = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    // The finger left of two goes on from here, and is no tap.
    begin();
    if (from) from.moved = true;
  };
  const onDown = (event: PointerEvent) => {
    const { target, clientX: x, clientY: y } = event;
    if (pageZoomed() || event.button > 0) return;
    if (target !== around && !stage.contains(target as Node)) return;
    if (target instanceof HTMLVideoElement) {
      // Its pinching is the browser's.
      if (event.pointerType === "mouse" || !event.isPrimary) return onCancel(event);
      if (y > target.getBoundingClientRect().bottom - CONTROLS) return;
    }
    for (const moving of stage.getAnimations()) moving.cancel();
    fingers.set(event.pointerId, { x, y });
    begin();
  };
  const onMove = (event: PointerEvent) => {
    if (!from || !fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const [a, b] = [...fingers.values()];
    if (a && b && from.spread) {
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const spread = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(from.view.scale * (spread / from.spread), from, from.view, middle);
      return;
    }
    const far = event.clientX - from.x;
    const down = event.clientY - from.y;
    if (Math.hypot(far, down) > STILL && !from.moved) {
      from.moved = true;
      // A finger is followed out of the picture anyway.
      if (event.pointerType === "mouse") around.setPointerCapture(event.pointerId);
    }
    if (from.view.scale > 1) {
      put({ ...from.view, x: from.view.x + far, y: from.view.y + down });
    } else if (event.pointerType !== "mouse" && from.moved) {
      // Heavier where there is nothing more.
      const shown = can(far < 0 ? 1 : -1) ? far : far / 4;
      stage.style.transform = `translateX(${shown}px)`;
    }
  };
  const onUp = (event: PointerEvent) => {
    const start = from;
    if (!start || !fingers.has(event.pointerId)) return;
    const alone = fingers.size === 1;
    lift(event);
    if (!alone) return;
    if (!start.moved) {
      const twice = event.timeStamp - tapped < DOUBLE;
      tapped = twice ? -DOUBLE : event.timeStamp;
      const at = { x: event.clientX, y: event.clientY };
      if (twice) smoothly(() => (view.scale > 1 ? put(WHOLE) : zoomTo(DOUBLE_ZOOM, at)));
      return;
    }
    if (start.view.scale > 1 || event.pointerType === "mouse") return;
    const far = event.clientX - start.x;
    const way = far < 0 ? 1 : -1;
    const sideways = Math.abs(far) > Math.abs(event.clientY - start.y);
    if (Math.abs(far) >= ENOUGH && sideways && can(way)) slide(way, far);
    else settle();
  };
  const onCancel = (event: PointerEvent) => {
    lift(event);
    settle();
  };
  const onWheel = (event: WheelEvent) => {
    if (!isPhoto()) return;
    event.preventDefault();
    const at = { x: event.clientX, y: event.clientY };
    zoomTo(view.scale * Math.exp(-event.deltaY / (event.ctrlKey ? 100 : 400)), at);
  };
  around.addEventListener("pointerdown", onDown);
  around.addEventListener("pointermove", onMove);
  around.addEventListener("pointerup", onUp);
  around.addEventListener("pointercancel", onCancel);
  around.addEventListener("wheel", onWheel);

  return {
    zoomBy: (times: number) => smoothly(() => zoomTo(view.scale * times, middleOf())),
    /** Another one is shown: it starts whole. */
    reset: () => {
      view = WHOLE;
      from = null;
      stage.removeAttribute("data-zoomed");
    },
  };
};
export type Gestures = ReturnType<typeof mountGestures>;

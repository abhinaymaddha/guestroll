"use client";
/* eslint-disable @next/next/no-img-element -- photos come from an auth-checked route, not a static asset */

import { Download, Heart, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { useT } from "@/components/I18nProvider";
import { mediaUrl } from "@/components/guest/PhotoGrid";
import { cn } from "@/components/ui";
import type { PhotoDto } from "@/lib/photos";
import type { Team } from "@/lib/teams";

const DOUBLE_TAP_MS = 300;
/** Past this many px sideways a swipe moves to the next photo; down, it closes. */
const SWIPE_PX = 60;
const CLOSE_PX = 110;

interface Props {
  photos: PhotoDto[];
  index: number;
  onIndex: (index: number | null) => void;
  /** Hearts: absent when the event takes none. `on` true = a double tap, which only ever adds. */
  onReact?: (photo: PhotoDto, on?: boolean) => void;
  reactError?: string | null;
  onDelete?: (photo: PhotoDto) => Promise<void>;
  /** The side names, bride first, while the challenge runs. */
  teams: Record<Team, string> | null;
  /** More photos on the server: asked for as the guest nears the end of the strip. */
  hasMore: boolean;
  onLoadMore: () => void;
}

/**
 * Fork addition: the #ShivaNay photo viewer. The photo full size over a soft blur of
 * its own colours; swipe to move, swipe down to close, a filmstrip to jump, and the
 * sender, side and heart in one glass bar. A double tap on the photo gives it a heart.
 */
export function WeddingViewer({ photos, index, onIndex, onReact, reactError, onDelete, teams, hasMore, onLoadMore }: Props) {
  const t = useT();
  const photo = photos[index];
  const [burst, setBurst] = useState<{ id: string; key: number } | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const lastTap = useRef<{ at: number; id: string } | null>(null);
  const touch = useRef<{ x: number; y: number; axis: "x" | "y" | null } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const reactable = onReact !== undefined && photo?.reactions !== undefined;

  const go = useCallback(
    (delta: number) => {
      const next = index + delta;
      if (next >= 0 && next < photos.length) onIndex(next);
    },
    [index, onIndex, photos.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onIndex(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onIndex]);

  // The album behind stays put while the viewer is open.
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  // Keep the current thumbnail in view, and fetch the next page before the strip runs out.
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    if (hasMore && index >= photos.length - 4) onLoadMore();
  }, [index, photos.length, hasMore, onLoadMore]);

  if (!photo) return null;

  const onPhotoTap = () => {
    if (!reactable) return;
    const now = Date.now();
    if (lastTap.current?.id === photo.id && now - lastTap.current.at < DOUBLE_TAP_MS) {
      lastTap.current = null;
      setBurst({ id: photo.id, key: now });
      onReact?.(photo, true);
    } else lastTap.current = { at: now, id: photo.id };
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null };
  };
  const onTouchMove = (e: TouchEvent) => {
    const start = touch.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    // The first clear direction wins: a sideways swipe never also closes, and back.
    if (!start.axis && Math.hypot(dx, dy) > 10) start.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (start.axis === "x") setDrag({ x: dx, y: 0 });
    if (start.axis === "y" && dy > 0) setDrag({ x: 0, y: dy });
  };
  const onTouchEnd = () => {
    const d = drag;
    touch.current = null;
    setDrag(null);
    if (!d) return;
    if (d.y > CLOSE_PX) onIndex(null);
    else if (d.x < -SWIPE_PX) go(1);
    else if (d.x > SWIPE_PX) go(-1);
  };

  const side = teams && photo.team ? photo.team : null;
  const fade = drag ? Math.max(0.35, 1 - drag.y / 400) : 1;

  return (
    <div role="dialog" aria-modal aria-label={t("guest.wedding.viewerTitle")} className="wedding fixed inset-0 z-50 overflow-hidden bg-[#FFF8F3] text-ink">
      {/* The photo's own colours, blurred, behind it: the screen stays light and warm. */}
      <img
        key={`bg-${photo.id}`}
        src={mediaUrl(photo.id, "thumb")}
        alt=""
        aria-hidden
        className="absolute inset-0 size-full scale-125 object-cover opacity-80 blur-3xl transition-opacity duration-500"
        style={{ opacity: 0.8 * fade }}
      />
      <div aria-hidden className="absolute inset-0 bg-[#FFF8F3]/45" />

      <div
        className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+60px)] bottom-[calc(env(safe-area-inset-bottom)+178px)] flex touch-none items-center justify-center px-3"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <div
          className={cn("relative flex max-h-full max-w-full items-center justify-center", !drag && "transition-transform duration-200 ease-out")}
          style={{ transform: drag ? `translate(${drag.x}px, ${drag.y}px) scale(${1 - drag.y / 1600})` : undefined }}
        >
          {photo.video ? (
            <video
              key={photo.id}
              src={mediaUrl(photo.id, "play")}
              poster={mediaUrl(photo.id, "display")}
              controls
              playsInline
              preload="metadata"
              className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-250px)] max-w-full rounded-[22px] shadow-[0_24px_60px_rgb(59_31_43/0.22)]"
            />
          ) : (
            // `touch-manipulation`: no double-tap zoom, so the double tap reaches the heart at once.
            <img
              key={photo.id}
              src={mediaUrl(photo.id, "display")}
              alt=""
              onClick={onPhotoTap}
              draggable={false}
              className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-250px)] max-w-full touch-manipulation rounded-[22px] object-contain shadow-[0_24px_60px_rgb(59_31_43/0.22)] select-none"
            />
          )}
          {burst?.id === photo.id && (
            <Heart
              key={burst.key}
              onAnimationEnd={() => setBurst(null)}
              className="heart-burst pointer-events-none absolute size-28 fill-[#E2457E] text-[#E2457E] drop-shadow-lg"
              aria-hidden
            />
          )}
        </div>
      </div>

      {/* Top: where you are, and the way out. */}
      <div className="absolute inset-x-4 top-[calc(env(safe-area-inset-top)+10px)] flex items-center justify-between gap-2">
        <span className="wedding-glass flex h-9 items-center rounded-full px-3.5 text-sm font-semibold tabular-nums">
          {t("guest.wedding.position", { n: index + 1, total: photos.length })}
        </span>
        <div className="flex items-center gap-2">
          {onDelete && photo.mine && (
            <button
              type="button"
              onClick={async () => {
                if (confirming !== photo.id) return setConfirming(photo.id);
                setConfirming(null);
                await onDelete(photo);
              }}
              onBlur={() => setConfirming(null)}
              aria-label={confirming === photo.id ? t("guest.deleteConfirm") : t("guest.delete")}
              className={cn(
                "wedding-glass flex h-11 items-center justify-center gap-1.5 rounded-full",
                confirming === photo.id ? "bg-danger/90 px-4 text-sm font-semibold text-white" : "w-11 text-ink",
              )}
            >
              <Trash2 className="size-[18px]" aria-hidden />
              {confirming === photo.id && t("guest.deleteConfirm")}
            </button>
          )}
          {photo.mine && (
            <a href={mediaUrl(photo.id, "original", true)} aria-label={t("guest.download")} className="wedding-glass flex size-11 items-center justify-center rounded-full text-ink">
              <Download className="size-[18px]" aria-hidden />
            </a>
          )}
          <button type="button" onClick={() => onIndex(null)} aria-label={t("common.close")} className="wedding-glass flex size-11 items-center justify-center rounded-full text-ink">
            <X className="size-[19px]" aria-hidden />
          </button>
        </div>
      </div>

      {/* Bottom: who sent it, the heart, and the strip to jump around. */}
      <div className="wedding-glass absolute inset-x-2.5 bottom-[calc(env(safe-area-inset-bottom)+12px)] flex flex-col gap-3 rounded-[30px] px-3.5 pt-3.5 pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-base font-semibold">{photo.guestName ?? t("guest.wedding.aGuest")}</span>
            {side && teams && (
              <span className="flex items-center gap-1.5 font-[family-name:var(--font-cormorant)] text-[15px] text-ink-muted italic">
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", side === "bride" ? "bg-[#A3185A]" : "bg-[#C8A25A]")} />
                {t("guest.wedding.side", { name: teams[side] })}
              </span>
            )}
          </div>
          {reactable && (
            <button
              type="button"
              onClick={() => onReact?.(photo)}
              aria-pressed={photo.reacted ?? false}
              aria-label={t(photo.reacted ? "guest.wedding.unheart" : "guest.wedding.heart")}
              className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-[#E2457E]/25 bg-white/80 px-4 text-base font-semibold tabular-nums"
            >
              <Heart className={cn("size-5", photo.reacted ? "fill-[#E2457E] text-[#E2457E]" : "text-ink")} aria-hidden />
              {photo.reactions}
            </button>
          )}
        </div>
        {reactable && reactError && (
          <p role="alert" className="text-center text-sm font-medium text-danger">
            {reactError}
          </p>
        )}
        {photos.length > 1 && (
          <div ref={strip} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {photos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                data-index={i}
                onClick={() => onIndex(i)}
                aria-label={t("guest.wedding.position", { n: i + 1, total: photos.length })}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "h-[52px] shrink-0 overflow-hidden rounded-[10px] transition-[width,opacity] duration-200",
                  i === index ? "w-[52px] border-2 border-white opacity-100 shadow-[0_0_0_2px_#A3185A]" : "w-10 border border-white/70 opacity-75",
                )}
              >
                <img src={mediaUrl(p.id, "thumb")} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { Camera, ImagePlus, Video } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useFileInput } from "@/components/capture/useFileInput";
import { useT } from "@/components/I18nProvider";
import { UploadTray } from "@/components/upload/UploadTray";
import { useUploadQueue } from "@/components/upload/useUploadQueue";
import type { PublicEvent } from "@/lib/events";
import type { PhotoDto } from "@/lib/photos";

interface WeddingCaptureProps {
  event: PublicEvent;
  spotId: string | null;
  closedReason: "closed" | "quota" | null;
  remaining: number | null;
  onUploaded: (photo: PhotoDto) => void;
}

/**
 * Fork addition: a floating glass "Add photos" button that opens a sheet
 * (take a photo, record a video, choose from the gallery). The upload queue is
 * the stock one, so compression, retries and moderation work as before.
 */
export function WeddingCapture({ event, spotId, closedReason, remaining, onUploaded }: WeddingCaptureProps) {
  const t = useT();
  const [sheet, setSheet] = useState(false);
  const effects = useMemo(() => ({ frame: event.frame, event }), [event]);
  const queue = useUploadQueue(`/api/e/${event.slug}/photos${spotId ? `?at=${encodeURIComponent(spotId)}` : ""}`, onUploaded, effects);

  const pending = queue.items.filter((i) => i.status !== "done" && i.status !== "error").length;
  const unsent = queue.items.filter((i) => i.status !== "done");
  const left = remaining === null ? null : Math.max(remaining - pending, 0);
  const disabled = closedReason !== null || left === 0;

  const onFiles = (files: File[]) => {
    setSheet(false);
    queue.add(left === null ? files : files.slice(0, left), null, "none");
  };
  const camera = event.captureMode !== "picker";
  const gallery = event.captureMode !== "camera";
  const photo = useFileInput(onFiles, { camera: true, multiple: false, accept: "photos" });
  const video = useFileInput(onFiles, { camera: true, multiple: false, accept: "videos" });
  const picker = useFileInput(onFiles, { camera: false, multiple: true, accept: event.videos ? "media" : "photos" });

  useEffect(() => {
    if (!sheet) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sheet]);

  const action = "flex h-14 items-center justify-center gap-2.5 rounded-[18px] text-[17px] font-semibold disabled:opacity-50";
  return (
    <>
      {photo.input}
      {event.videos && video.input}
      {picker.input}

      {/* Only while something is on its way or failed: once sent, the photo is in the grid below. */}
      {unsent.length > 0 && (
        <div className="wedding-glass rounded-3xl px-3 pt-3 pb-1">
          {pending > 0 && <p className="px-1 pb-1 text-sm font-medium text-ink-muted">{t("guest.wedding.uploading", { n: pending })}</p>}
          <UploadTray items={unsent} onRetry={queue.retry} onDismiss={queue.dismiss} />
        </div>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        {closedReason && <p className="wedding-glass pointer-events-auto rounded-full px-4 py-2 text-center text-sm font-medium text-ink">{t(closedReason === "quota" ? "guest.quota" : "guest.closed")}</p>}
        {!closedReason && (
          <button
            type="button"
            onClick={() => setSheet(true)}
            disabled={disabled}
            className="wedding-glass-primary pointer-events-auto flex h-14 items-center gap-2.5 rounded-full px-7 text-[17px] font-semibold disabled:opacity-60"
          >
            <Camera className="size-[22px]" aria-hidden />
            {t("guest.wedding.addPhotos")}
          </button>
        )}
      </div>

      {sheet && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-labelledby="wedding-sheet-title">
          <button type="button" aria-label={t("common.cancel")} onClick={() => setSheet(false)} className="absolute inset-0 bg-[#3b1f2b]/15 backdrop-blur-[3px]" />
          <div className="absolute inset-x-2.5 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto flex max-w-md flex-col gap-2.5 rounded-[34px] border border-white/85 bg-[#fffaf7]/75 px-4 pt-5 pb-4 shadow-[0_20px_50px_rgb(59_31_43/0.22)] backdrop-blur-[30px] backdrop-saturate-[170%]">
            <p id="wedding-sheet-title" className="mb-1 text-center font-[family-name:var(--font-cormorant)] text-[22px] font-medium text-[#A3185A]">
              {t("guest.wedding.sheetTitle")}
            </p>
            {camera && (
              <button type="button" onClick={photo.open} disabled={disabled} className={`${action} bg-[#A3185A] text-white`} autoFocus>
                <Camera className="size-5" aria-hidden />
                {t("guest.wedding.takePhoto")}
              </button>
            )}
            {camera && event.videos && (
              <button type="button" onClick={video.open} disabled={disabled} className={`${action} border border-[#A3185A]/25 bg-white/70 text-[#A3185A]`}>
                <Video className="size-5" aria-hidden />
                {t("guest.wedding.takeVideo")}
              </button>
            )}
            {gallery && (
              <button type="button" onClick={picker.open} disabled={disabled} className={`${action} border border-[#A3185A]/25 bg-white/70 text-[#A3185A]`}>
                <ImagePlus className="size-5" aria-hidden />
                {t(event.videos ? "guest.wedding.pickMedia" : "guest.wedding.pickPhotos")}
              </button>
            )}
            {event.moderation === "pre" && <p className="mx-2 mt-0.5 text-center text-[12.5px] leading-[1.45] text-ink-muted">{t("guest.wedding.approvalNote")}</p>}
            <button type="button" onClick={() => setSheet(false)} className="h-12 text-base font-medium text-ink">
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

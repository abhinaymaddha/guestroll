"use client";

/* eslint-disable @next/next/no-img-element -- photos come from an auth-checked route, not a static asset */
import { Heart, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useT } from "@/components/I18nProvider";
import { mediaUrl, formatDuration } from "@/components/guest/PhotoGrid";
import { useHearts } from "@/components/guest/useHearts";
import { cn } from "@/components/ui";
import type { PublicEvent } from "@/lib/events";
import { formatNumber } from "@/lib/format";
import { errorText } from "@/lib/i18n/errors";
import { pluralSuffix } from "@/lib/i18n/plural";
import type { PhotoDto } from "@/lib/photos";
import type { Team, TeamScores } from "@/lib/teams";
import type { WeddingHeaderData } from "@/lib/wedding";
import { WeddingViewer } from "./WeddingViewer";
import { WeddingCapture } from "./WeddingCapture";
import { WeddingHeader } from "./WeddingHeader";

interface WeddingGuestAppProps {
  event: PublicEvent;
  header: WeddingHeaderData;
  guestName: string | null;
  initialTeam: Team | null;
  /** The side the scanned QR stands for, preselected until the guest picks. */
  suggestedTeam?: Team | null;
  initialScores: TeamScores;
  initialPhotos: PhotoDto[];
  initialCursor: number | null;
  closedReason: "closed" | "quota" | null;
  remaining: number | null;
  spot: { id: string; label: string; remember?: boolean } | null;
}

const skipKey = (slug: string) => `guestroll:skip-name:${slug}`;
type View = "all" | "mine";

/**
 * Fork addition: the #ShivaNay guest page. Album first: the names, the shared
 * album with hearts, the guest's own photos a tap away, and a floating button
 * to add more. Same data and endpoints as the stock GuestApp.
 */
export function WeddingGuestApp({ event, header, guestName, initialTeam, suggestedTeam, initialScores, initialPhotos, initialCursor, closedReason, remaining: initialRemaining, spot }: WeddingGuestAppProps) {
  const t = useT();
  const locale = useLocale();
  const [name, setName] = useState(guestName);
  // The side challenge runs when the event's name holds two names ("Shivani & Abhinay"): bride first.
  const teamsOn = header.names.length >= 2;
  const teamName = { bride: header.names[0], groom: header.names[1] ?? "" };
  const [team, setTeam] = useState(initialTeam);
  const [scores, setScores] = useState(initialScores);
  const [askName, setAskName] = useState(false);
  const [photos, setPhotos] = useState(initialPhotos);
  const [cursor, setCursor] = useState(initialCursor);
  const [remaining, setRemaining] = useState(initialRemaining);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [view, setView] = useState<View>(event.albumShared ? "all" : "mine");
  const [album, setAlbum] = useState<{ photos: PhotoDto[]; cursor: number | null } | null>(null);

  useEffect(() => {
    if (spot?.remember) void fetch(`/api/e/${event.slug}/spot`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at: spot.id }) }).catch(() => null);
  }, [spot, event.slug]);

  useEffect(() => {
    const needsName = event.askGuestName && !guestName;
    const needsTeam = teamsOn && !initialTeam;
    if (!needsName && !needsTeam) return;
    let skipped = false;
    try {
      skipped = !needsTeam && localStorage.getItem(skipKey(event.slug)) === "1";
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    if (!skipped) setAskName(true);
  }, [event.askGuestName, event.slug, guestName, teamsOn, initialTeam]);

  // The score: on load, every 20 s while the page is open, and right after a heart.
  const refreshScores = useCallback(async () => {
    if (!teamsOn) return;
    const res = await fetch(`/api/e/${event.slug}/teams`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setScores(((await res.json()) as { scores: TeamScores }).scores);
  }, [teamsOn, event.slug]);
  useEffect(() => {
    if (!teamsOn) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refreshScores();
    }, 20_000);
    return () => clearInterval(timer);
  }, [teamsOn, refreshScores]);

  const fetchPage = useCallback(
    async (scope: View, before: number | null) => {
      const query = new URLSearchParams(scope === "all" ? { scope: "all" } : {});
      if (before !== null) query.set("before", String(before));
      const res = await fetch(`/api/e/${event.slug}/photos?${query}`).catch(() => null);
      return res?.ok ? ((await res.json()) as { photos: PhotoDto[]; nextCursor: number | null }) : null;
    },
    [event.slug],
  );

  // The album loads with the page when it opens first.
  const loadedAlbum = useRef(false);
  useEffect(() => {
    if (view !== "all" || loadedAlbum.current) return;
    loadedAlbum.current = true;
    void fetchPage("all", null).then((data) => setAlbum(data ? { photos: data.photos, cursor: data.nextCursor } : { photos: [], cursor: null }));
  }, [view, fetchPage]);

  const listed = useRef(photos);
  useEffect(() => {
    listed.current = photos;
  }, [photos]);
  const onUploaded = useCallback(
    (uploaded: PhotoDto) => {
      if (uploaded.status === "hidden" || listed.current.some((p) => p.id === uploaded.id)) return;
      const photo = event.reactions && uploaded.status === "visible" && uploaded.reactions === undefined ? { ...uploaded, reactions: 0, reacted: false } : uploaded;
      setPhotos((list) => (list.some((p) => p.id === photo.id) ? list : [photo, ...list]));
      setAlbum((a) => (a && photo.status === "visible" && !a.photos.some((p) => p.id === photo.id) ? { ...a, photos: [photo, ...a.photos] } : a));
      setRemaining((n) => (n === null ? null : Math.max(n - 1, 0)));
    },
    [event.reactions],
  );

  const patchPhoto = useCallback((id: string, change: Partial<PhotoDto>) => {
    const apply = (list: PhotoDto[]) => list.map((p) => (p.id === id ? { ...p, ...change } : p));
    setPhotos(apply);
    setAlbum((a) => (a ? { ...a, photos: apply(a.photos) } : a));
    if ("reactions" in change) void refreshScores();
  }, [refreshScores]);
  const hearts = useHearts(event.slug, patchPhoto, t);

  const merge = (list: PhotoDto[], more: PhotoDto[]) => [...list, ...more.filter((p) => !list.some((q) => q.id === p.id))];
  const loadingRef = useRef(false);
  async function loadMore() {
    // The viewer asks for more as the guest nears the end: once at a time.
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    if (view === "all" && album?.cursor != null) {
      const data = await fetchPage("all", album.cursor);
      if (data) setAlbum({ photos: merge(album.photos, data.photos), cursor: data.nextCursor });
    } else if (view === "mine" && cursor !== null) {
      const data = await fetchPage("mine", cursor);
      if (data) {
        setPhotos((list) => merge(list, data.photos));
        setCursor(data.nextCursor);
      }
    }
    loadingRef.current = false;
    setLoading(false);
  }

  if (askName) {
    return (
      <>
        <WeddingHeader data={header} welcome />
        <NameCard
          slug={event.slug}
          initial={name ?? ""}
          teams={teamsOn ? teamName : null}
          initialTeam={team ?? suggestedTeam ?? null}
          onDone={(value, picked) => {
            if (picked && picked !== team) {
              setTeam(picked);
              // Their photos moved with them: the lists and the score follow.
              const mark = (list: PhotoDto[]) => list.map((p) => (p.mine ? { ...p, team: picked } : p));
              setPhotos(mark);
              setAlbum((a) => (a ? { ...a, photos: mark(a.photos) } : a));
              void refreshScores();
            }
            if (value) setName(value);
            else
              try {
                localStorage.setItem(skipKey(event.slug), "1");
              } catch {}
            setAskName(false);
          }}
        />
      </>
    );
  }

  const shown = view === "all" ? (album?.photos ?? []) : photos;
  const shownCursor = view === "all" ? (album?.cursor ?? null) : cursor;
  const tab = (v: View) =>
    cn("h-11 rounded-full text-[15px] font-semibold transition-colors", view === v ? "bg-white text-[#A3185A] shadow-[0_2px_10px_rgb(163_24_90/0.15)]" : "text-ink-muted");

  return (
    <>
      <WeddingHeader data={header} />
      <div className="flex flex-col gap-4 pb-28">
        {teamsOn && event.reactions && <Scoreboard names={teamName} scores={scores} />}

        {event.albumShared && (
          <div role="tablist" aria-label={t("guest.wedding.album")} className="wedding-glass sticky top-2 z-20 grid grid-cols-2 gap-1 rounded-full p-1">
            <button type="button" role="tab" aria-selected={view === "all"} onClick={() => setView("all")} className={tab("all")}>
              {t("guest.wedding.album")}
            </button>
            <button type="button" role="tab" aria-selected={view === "mine"} onClick={() => setView("mine")} className={tab("mine")}>
              {t("guest.wedding.mine")}
              {photos.length > 0 && <span className="font-medium"> · {photos.length}</span>}
            </button>
          </div>
        )}

        {view === "mine" && ((event.askGuestName && name) || (teamsOn && team)) && (
          <p className="mx-1 text-[13px] text-ink-muted">
            {t("guest.wedding.sharingAs")} {name && <strong className="text-ink">{name}</strong>}
            {teamsOn && team && (
              <>
                {name && " · "}
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden className={cn("size-2 rounded-full", TEAM_DOT[team])} />
                  {t("guest.wedding.side", { name: teamName[team] })}
                </span>
              </>
            )}{" "}
            ·{" "}
            <button type="button" onClick={() => setAskName(true)} className="font-medium text-[#A3185A] underline underline-offset-2">
              {t("guest.changeName")}
            </button>
          </p>
        )}

        <WeddingCapture event={event} spotId={spot?.id ?? null} closedReason={closedReason} remaining={remaining} onUploaded={onUploaded} />

        {shown.length === 0 ? (
          <p className="wedding-glass rounded-3xl px-6 py-10 text-center font-[family-name:var(--font-cormorant)] text-lg text-ink-soft italic">
            {view === "all" ? (album === null ? t("common.loading") : t("guest.wedding.emptyAlbum")) : t("guest.wedding.emptyMine")}
          </p>
        ) : (
          <ul role="list" className="grid grid-cols-3 gap-1 overflow-hidden rounded-[22px]">
            {shown.map((photo, index) => (
              <li key={photo.id} className="relative aspect-square bg-[#f6e9e6]">
                {photo.team && <span aria-hidden className={cn("pointer-events-none absolute inset-0 z-[1]", TEAM_RING[photo.team])} />}
                <button type="button" onClick={() => setOpen(index)} aria-label={photo.guestName ?? t("admin.anonymous")} className="block size-full focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-[#A3185A]">
                  <img src={mediaUrl(photo.id, "thumb")} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                </button>
                {photo.video && (
                  <span className="wedding-chip pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                    <Play className="size-3 fill-current" aria-label={t("guest.video")} />
                    {formatDuration(photo.video.durationMs)}
                  </span>
                )}
                {photo.status === "pending" ? (
                  <span className="wedding-chip pointer-events-none absolute bottom-1.5 left-1.5 rounded-full px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-ink">{t("guest.wedding.awaiting")}</span>
                ) : (
                  event.reactions &&
                  photo.reactions !== undefined && (
                    <button
                      type="button"
                      onClick={() => hearts.react(photo)}
                      aria-pressed={photo.reacted ?? false}
                      aria-label={t(`guest.reactions.toggle${pluralSuffix(locale, photo.reactions)}`, { n: formatNumber(photo.reactions, locale) })}
                      className="wedding-chip absolute right-1.5 bottom-1.5 flex h-[30px] min-w-11 items-center justify-center gap-1 rounded-full px-2 text-xs font-semibold text-ink"
                    >
                      <Heart className={cn("size-3.5", photo.reacted && "fill-[#E2457E] text-[#E2457E]")} strokeWidth={2.2} aria-hidden />
                      <span aria-hidden>{formatNumber(photo.reactions, locale)}</span>
                    </button>
                  )
                )}
              </li>
            ))}
          </ul>
        )}

        <p role="status" className="sr-only">
          {hearts.said}
        </p>
        {hearts.error && open === null && (
          <p role="alert" className="text-sm font-medium text-danger">
            {hearts.error}
          </p>
        )}

        {shownCursor !== null && (
          <button type="button" onClick={loadMore} disabled={loading} className="wedding-glass mx-auto h-11 rounded-full px-6 text-[15px] font-semibold text-[#A3185A] disabled:opacity-60">
            {loading ? t("common.loading") : t("common.loadMore")}
          </button>
        )}
      </div>

      {open !== null && (
        <WeddingViewer
          photos={shown}
          index={open}
          onIndex={setOpen}
          teams={teamsOn ? teamName : null}
          hasMore={shownCursor !== null}
          onLoadMore={() => void loadMore()}
          onReact={event.reactions ? hearts.react : undefined}
          reactError={hearts.error}
          onDelete={async (photo) => {
            const res = await fetch(`/api/e/${event.slug}/photos/${photo.id}`, { method: "DELETE" }).catch(() => null);
            if (!res?.ok) return;
            setPhotos((list) => list.filter((p) => p.id !== photo.id));
            setAlbum((a) => (a ? { ...a, photos: a.photos.filter((p) => p.id !== photo.id) } : a));
            setRemaining((n) => (n === null ? null : n + 1));
            setOpen(shown.length > 1 ? Math.min(open, shown.length - 2) : null);
          }}
        />
      )}
    </>
  );
}

const TEAM_RING: Record<Team, string> = {
  bride: "ring-[3px] ring-inset ring-[#A3185A]",
  groom: "ring-[3px] ring-inset ring-[#C8A25A]",
};
const TEAM_DOT: Record<Team, string> = { bride: "bg-[#A3185A]", groom: "bg-[#C8A25A]" };

/**
 * Fork addition: hearts each side's photos received, as one hairline thread:
 * magenta from the bride's end, gold from the groom's, a heart where they meet.
 */
function Scoreboard({ names, scores }: { names: Record<Team, string>; scores: TeamScores }) {
  const t = useT();
  const total = scores.bride + scores.groom;
  // Kept off the very ends so the heart never sits on a name.
  const share = total === 0 ? 50 : Math.min(94, Math.max(6, (scores.bride / total) * 100));
  return (
    <div className="flex flex-col gap-1.5 px-1.5">
      <div
        role="img"
        aria-label={t("guest.wedding.scoreLabel", { bride: names.bride, brideHearts: scores.bride, groom: names.groom, groomHearts: scores.groom })}
        className="relative h-1 rounded-full bg-[#C8A25A]"
      >
        <span className="absolute inset-y-0 left-0 rounded-l-full bg-[#A3185A] transition-[width] duration-700 ease-out" style={{ width: `${share}%` }} />
        <span
          className="absolute top-1/2 flex size-[22px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgb(163_24_90/0.25)] transition-[left] duration-700 ease-out"
          style={{ left: `${share}%` }}
        >
          <Heart className="size-3 fill-[#E2457E] text-[#E2457E]" aria-hidden />
        </span>
      </div>
      <div aria-hidden className="flex justify-between font-[family-name:var(--font-cormorant)] text-[14px] text-ink-muted italic">
        <span>{names.bride}</span>
        <span>{names.groom}</span>
      </div>
    </div>
  );
}

function NameCard({
  slug,
  initial,
  teams,
  initialTeam,
  onDone,
}: {
  slug: string;
  initial: string;
  teams: Record<Team, string> | null;
  initialTeam: Team | null;
  onDone: (name: string | null, team: Team | null) => void;
}) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const [team, setTeam] = useState<Team | null>(initialTeam);
  const [missingTeam, setMissingTeam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // No skipping: a name that couldn't be saved keeps the guest here to try again.
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (teams && !team) return setMissingTeam(true);
    setBusy(true);
    setFailed(false);
    const res = await fetch(`/api/e/${slug}/guest`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: value, team }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      const saved = (await res.json()) as { name: string; team: Team | null };
      onDone(saved.name, saved.team);
    } else setFailed(true);
  }
  return (
    <form onSubmit={submit} className="wedding-glass mt-auto flex flex-col gap-3 rounded-[32px] px-5 pt-6 pb-4">
      <label htmlFor="guest-name" className="text-center font-[family-name:var(--font-cormorant)] text-[25px] font-medium text-ink">
        {t("guest.wedding.nameTitle")}
      </label>
      <input
        id="guest-name"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t("guest.wedding.namePlaceholder")}
        maxLength={40}
        autoComplete="given-name"
        required
        className="h-[54px] rounded-2xl border border-[#A3185A]/20 bg-white/75 px-[18px] text-[17px] text-ink outline-[#A3185A] placeholder:text-ink-faint"
      />
      {teams && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 w-full text-center text-[15px] font-medium text-ink-soft">{t("guest.wedding.pickSide")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["bride", "groom"] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={team === side}
                onClick={() => {
                  setTeam(side);
                  setMissingTeam(false);
                }}
                className={cn(
                  "flex h-[54px] items-center justify-center gap-2 rounded-2xl border px-2 text-[15px] font-semibold transition-colors",
                  team === side ? (side === "bride" ? "border-[#A3185A] bg-[#A3185A] text-white" : "border-[#B08A3E] bg-[#C8A25A] text-[#3B1F2B]") : "border-[#A3185A]/20 bg-white/75 text-ink",
                )}
              >
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", team === side ? "bg-white" : TEAM_DOT[side])} />
                <span className="truncate">{t("guest.wedding.side", { name: teams[side] })}</span>
              </button>
            ))}
          </div>
          {missingTeam && (
            <p role="alert" className="text-center text-sm font-medium text-danger">
              {t("guest.wedding.pickSideFirst")}
            </p>
          )}
        </fieldset>
      )}
      <button type="submit" disabled={busy} className="h-[54px] rounded-2xl bg-[#A3185A] text-[17px] font-semibold text-white shadow-[0_10px_24px_rgb(163_24_90/0.28)] disabled:opacity-70">
        {busy ? t("common.loading") : t("guest.nameSubmit")}
      </button>
      {failed && (
        <p role="alert" className="text-center text-sm font-medium text-danger">
          {errorText(t, undefined)}
        </p>
      )}
      <p className="text-center text-[12.5px] leading-[1.45] text-ink-muted">{t("guest.wedding.nameHint")}</p>
    </form>
  );
}

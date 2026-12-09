import "server-only";
import { and, asc, count, desc, eq, inArray, max, min, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { photos, trustedGuests } from "@/lib/db/schema";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Whether the hosts trusted this guest: their uploads then skip pre-moderation. */
export function isTrustedGuest(eventId: string, guestId: string): boolean {
  return (
    getDb()
      .select({ guestId: trustedGuests.guestId })
      .from(trustedGuests)
      .where(and(eq(trustedGuests.eventId, eventId), eq(trustedGuests.guestId, guestId)))
      .get() !== undefined
  );
}

/** The status a new upload starts with: pending under pre-moderation, unless its guest is trusted. */
export function uploadStatus(event: { id: string; moderation: "post" | "pre" }, guestId: string): "visible" | "pending" {
  return event.moderation === "pre" && !isTrustedGuest(event.id, guestId) ? "pending" : "visible";
}

/** Trusts the guests and publishes everything of theirs still waiting (hidden photos stay hidden). */
function trustIn(tx: Tx, eventId: string, guestIds: string[]): number {
  if (guestIds.length === 0) return 0;
  tx.insert(trustedGuests)
    .values(guestIds.map((guestId) => ({ eventId, guestId })))
    .onConflictDoNothing()
    .run();
  return tx
    .update(photos)
    .set({ status: "visible" })
    .where(and(eq(photos.eventId, eventId), inArray(photos.guestId, guestIds), eq(photos.status, "pending")))
    .run().changes;
}

/**
 * Trusts the guests who took the given photos and publishes everything of
 * theirs still waiting. Hidden photos stay hidden: that was the hosts' call.
 */
export function trustGuestsOfPhotos(photoIds: string[], eventId: string): { changed: number; guests: number } {
  if (photoIds.length === 0) return { changed: 0, guests: 0 };
  return getDb().transaction((tx) => {
    const guestIds = [
      ...new Set(
        tx
          .select({ guestId: photos.guestId })
          .from(photos)
          .where(and(eq(photos.eventId, eventId), inArray(photos.id, photoIds)))
          .all()
          .map((r) => r.guestId),
      ),
    ];
    return { changed: trustIn(tx, eventId, guestIds), guests: guestIds.length };
  });
}

export type GuestAction = "trust" | "untrust" | "approve" | "hide";

/**
 * One guest, from the Guests tab. `trust` also publishes their waiting photos;
 * `untrust` only affects later uploads; `approve` publishes the waiting ones;
 * `hide` hides everything of theirs. Returns how many photos changed.
 */
export function applyGuestAction(eventId: string, guestId: string, action: GuestAction): { changed: number } {
  return getDb().transaction((tx) => {
    const mine = and(eq(photos.eventId, eventId), eq(photos.guestId, guestId));
    switch (action) {
      case "trust":
        return { changed: trustIn(tx, eventId, [guestId]) };
      case "untrust":
        tx.delete(trustedGuests)
          .where(and(eq(trustedGuests.eventId, eventId), eq(trustedGuests.guestId, guestId)))
          .run();
        return { changed: 0 };
      case "approve":
        return { changed: tx.update(photos).set({ status: "visible" }).where(and(mine, eq(photos.status, "pending"))).run().changes };
      case "hide":
        return { changed: tx.update(photos).set({ status: "hidden" }).where(and(mine, ne(photos.status, "hidden"))).run().changes };
    }
  });
}

export interface GuestSummary {
  guestId: string;
  /** The name they gave, if the event asks for one. */
  name: string | null;
  /** Fork addition: the side they picked for the challenge, if any. */
  team: "bride" | "groom" | null;
  /** 1 for the first guest who uploaded, and so on: a label for guests without a name. */
  number: number;
  trusted: boolean;
  photos: number;
  pending: number;
  visible: number;
  hidden: number;
  /** Epoch ms of their latest upload, null for a trusted guest whose photos are all deleted. */
  lastAt: number | null;
  /** Their latest few photos, newest first. */
  recent: { id: string; status: "visible" | "pending" | "hidden"; video: boolean }[];
}

const RECENT = 8;

/** Everyone who uploaded to the event (and trusted guests left without photos): waiting photos first, then latest upload. */
export function listGuests(eventId: string): GuestSummary[] {
  const db = getDb();
  const rows = db
    .select({
      guestId: photos.guestId,
      name: max(photos.guestName),
      team: max(photos.team),
      photos: count(),
      pending: sql<number>`sum(${photos.status} = 'pending')`,
      visible: sql<number>`sum(${photos.status} = 'visible')`,
      hidden: sql<number>`sum(${photos.status} = 'hidden')`,
      firstAt: min(photos.createdAt),
      lastAt: max(photos.createdAt),
    })
    .from(photos)
    .where(eq(photos.eventId, eventId))
    .groupBy(photos.guestId)
    .all();
  const trusted = new Set(
    db
      .select({ guestId: trustedGuests.guestId })
      .from(trustedGuests)
      .where(eq(trustedGuests.eventId, eventId))
      .orderBy(asc(trustedGuests.createdAt))
      .all()
      .map((r) => r.guestId),
  );
  const numbered = [...rows].sort((a, b) => (a.firstAt ?? 0) - (b.firstAt ?? 0) || a.guestId.localeCompare(b.guestId));
  const numberOf = new Map(numbered.map((r, i) => [r.guestId, i + 1]));
  const seen = new Set(rows.map((r) => r.guestId));
  let next = rows.length;

  const guests: GuestSummary[] = rows.map((r) => ({
    guestId: r.guestId,
    name: r.name?.trim() || null,
    team: r.team ?? null,
    number: numberOf.get(r.guestId)!,
    trusted: trusted.has(r.guestId),
    photos: r.photos,
    pending: Number(r.pending ?? 0),
    visible: Number(r.visible ?? 0),
    hidden: Number(r.hidden ?? 0),
    lastAt: r.lastAt ?? null,
    recent: db
      .select({ id: photos.id, status: photos.status, mediaType: photos.mediaType })
      .from(photos)
      .where(and(eq(photos.eventId, eventId), eq(photos.guestId, r.guestId)))
      .orderBy(desc(photos.createdAt), desc(photos.id))
      .limit(RECENT)
      .all()
      .map((p) => ({ id: p.id, status: p.status, video: p.mediaType !== null })),
  }));
  for (const guestId of trusted) {
    if (seen.has(guestId)) continue;
    guests.push({ guestId, name: null, team: null, number: ++next, trusted: true, photos: 0, pending: 0, visible: 0, hidden: 0, lastAt: null, recent: [] });
  }
  return guests.sort((a, b) => b.pending - a.pending || (b.lastAt ?? 0) - (a.lastAt ?? 0));
}

import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { photos, trustedGuests } from "@/lib/db/schema";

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
    if (guestIds.length === 0) return { changed: 0, guests: 0 };
    tx.insert(trustedGuests)
      .values(guestIds.map((guestId) => ({ eventId, guestId })))
      .onConflictDoNothing()
      .run();
    const changed = tx
      .update(photos)
      .set({ status: "visible" })
      .where(and(eq(photos.eventId, eventId), inArray(photos.guestId, guestIds), eq(photos.status, "pending")))
      .run().changes;
    return { changed, guests: guestIds.length };
  });
}

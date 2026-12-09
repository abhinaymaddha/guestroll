import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { photoReactions, photos } from "@/lib/db/schema";

/** Fork addition: the #ShivaNay side challenge. */
export type Team = "bride" | "groom";
export interface TeamScores {
  bride: number;
  groom: number;
}

/** Retags a guest's photos when they pick (or switch) a side. */
export function setGuestTeam(eventId: string, guestId: string, team: Team): number {
  return getDb()
    .update(photos)
    .set({ team })
    .where(and(eq(photos.eventId, eventId), eq(photos.guestId, guestId)))
    .run().changes;
}

/** Hearts on each side's visible photos. */
export function teamScores(eventId: string): TeamScores {
  const rows = getDb()
    .select({ team: photos.team, hearts: sql<number>`count(${photoReactions.photoId})` })
    .from(photos)
    .innerJoin(photoReactions, eq(photoReactions.photoId, photos.id))
    .where(and(eq(photos.eventId, eventId), eq(photos.status, "visible"), isNotNull(photos.team)))
    .groupBy(photos.team)
    .all();
  const scores: TeamScores = { bride: 0, groom: 0 };
  for (const r of rows) if (r.team) scores[r.team] = Number(r.hearts);
  return scores;
}

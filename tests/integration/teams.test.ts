import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freshEnv } from "../helpers/env";

let env: Awaited<ReturnType<typeof freshEnv>>;
beforeEach(async () => (env = await freshEnv()));
afterEach(() => env.cleanup());

async function setup() {
  const events = await import("@/lib/events");
  const photos = await import("@/lib/photos");
  const teams = await import("@/lib/teams");
  const { setReaction } = await import("@/lib/reactions");
  const event = events.createEvent({ name: "Shivani & Abhinay" });
  const other = events.createEvent({ name: "Another party" });
  const add = (eventId: string, guestId: string, status: "visible" | "pending", team: "bride" | "groom" | null) =>
    photos.insertPhotoOnce({ id: crypto.randomUUID(), eventId, guestId, guestName: null, width: 1, height: 1, bytes: 1, status, team }).photo;
  return { event, other, add, teams, setReaction, photos };
}

describe("side challenge", () => {
  it("counts hearts on each side's visible photos only", async () => {
    const { event, other, add, teams, setReaction } = await setup();
    const b1 = add(event.id, "priya", "visible", "bride");
    const b2 = add(event.id, "priya", "pending", "bride");
    const g1 = add(event.id, "rahul", "visible", "groom");
    const none = add(event.id, "anon", "visible", null);
    const elsewhere = add(other.id, "x", "visible", "bride");
    for (const fan of ["a", "b", "c"]) setReaction(b1, fan, true);
    setReaction(b2, "a", true);
    setReaction(g1, "a", true);
    setReaction(none, "a", true);
    setReaction(elsewhere, "a", true);
    expect(teams.teamScores(event.id)).toEqual({ bride: 3, groom: 1 });
  });

  it("moves a guest's photos when they switch sides", async () => {
    const { event, add, teams, photos } = await setup();
    const p = add(event.id, "priya", "visible", "bride");
    add(event.id, "rahul", "visible", "groom");
    expect(teams.setGuestTeam(event.id, "priya", "groom")).toBe(1);
    expect(photos.getPhoto(p.id)?.team).toBe("groom");
  });

  it("scores zero for both sides with no hearts", async () => {
    const { event, teams } = await setup();
    expect(teams.teamScores(event.id)).toEqual({ bride: 0, groom: 0 });
  });
});

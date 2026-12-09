import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freshEnv } from "../helpers/env";

let env: Awaited<ReturnType<typeof freshEnv>>;
beforeEach(async () => (env = await freshEnv()));
afterEach(() => env.cleanup());

async function setup() {
  const events = await import("@/lib/events");
  const photos = await import("@/lib/photos");
  const trusted = await import("@/lib/trustedGuests");
  const { getDb } = await import("@/lib/db/client");
  const schema = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  const event = events.createEvent({ name: "Wedding" });
  const other = events.createEvent({ name: "Another party" });
  const pre = { id: event.id, moderation: "pre" as const };
  const add = (eventId: string, guestId: string, status: "visible" | "pending" | "hidden") =>
    photos.insertPhotoOnce({ id: crypto.randomUUID(), eventId, guestId, guestName: null, width: 1, height: 1, bytes: 1, status }).photo;
  const statusOf = (id: string) => getDb().select().from(schema.photos).where(eq(schema.photos.id, id)).get()?.status;
  return { event, other, pre, add, statusOf, trusted };
}

describe("trusted guests", () => {
  it("start pending under pre-moderation until trusted, then go live", async () => {
    const { pre, trusted } = await setup();
    expect(trusted.uploadStatus(pre, "alice")).toBe("pending");
    expect(trusted.uploadStatus({ ...pre, moderation: "post" }, "alice")).toBe("visible");
  });

  it("trusting a photo's guest publishes their waiting photos, keeps hidden ones, and covers future uploads", async () => {
    const { event, other, pre, add, statusOf, trusted } = await setup();
    const a1 = add(event.id, "alice", "pending");
    const a2 = add(event.id, "alice", "pending");
    const aHidden = add(event.id, "alice", "hidden");
    const b1 = add(event.id, "bob", "pending");
    const elsewhere = add(other.id, "alice", "pending");

    expect(trusted.trustGuestsOfPhotos([a1.id], event.id)).toEqual({ changed: 2, guests: 1 });
    expect(statusOf(a1.id)).toBe("visible");
    expect(statusOf(a2.id)).toBe("visible");
    expect(statusOf(aHidden.id)).toBe("hidden");
    expect(statusOf(b1.id)).toBe("pending");
    expect(statusOf(elsewhere.id)).toBe("pending");

    expect(trusted.uploadStatus(pre, "alice")).toBe("visible");
    expect(trusted.uploadStatus(pre, "bob")).toBe("pending");
    expect(trusted.uploadStatus({ id: other.id, moderation: "pre" }, "alice")).toBe("pending");
    // Trusting again is harmless.
    expect(trusted.trustGuestsOfPhotos([a1.id], event.id)).toEqual({ changed: 0, guests: 1 });
  });

  it("ignores photos of another event", async () => {
    const { event, other, add, trusted } = await setup();
    const elsewhere = add(other.id, "carol", "pending");
    expect(trusted.trustGuestsOfPhotos([elsewhere.id], event.id)).toEqual({ changed: 0, guests: 0 });
  });

  it("lists guests with counts, trust, a number for the unnamed, and the waiting ones first", async () => {
    const { event, add, trusted } = await setup();
    add(event.id, "alice", "visible");
    add(event.id, "bob", "pending");
    add(event.id, "bob", "hidden");
    trusted.applyGuestAction(event.id, "alice", "trust");
    const guests = trusted.listGuests(event.id);
    expect(guests.map((g) => g.guestId)).toEqual(["bob", "alice"]);
    const [bob, alice] = guests;
    expect(bob).toMatchObject({ number: 2, trusted: false, photos: 2, pending: 1, visible: 0, hidden: 1 });
    expect(bob.recent).toHaveLength(2);
    expect(alice).toMatchObject({ number: 1, trusted: true, photos: 1, pending: 0, visible: 1 });
  });

  it("untrust, approve and hide act on one guest only", async () => {
    const { event, pre, add, statusOf, trusted } = await setup();
    const a = add(event.id, "alice", "pending");
    const aLive = add(event.id, "alice", "visible");
    const b = add(event.id, "bob", "pending");

    expect(trusted.applyGuestAction(event.id, "alice", "trust")).toEqual({ changed: 1 });
    expect(trusted.applyGuestAction(event.id, "alice", "untrust")).toEqual({ changed: 0 });
    expect(trusted.uploadStatus(pre, "alice")).toBe("pending");
    // Untrusting leaves what is live alone.
    expect(statusOf(a.id)).toBe("visible");

    expect(trusted.applyGuestAction(event.id, "bob", "approve")).toEqual({ changed: 1 });
    expect(statusOf(b.id)).toBe("visible");

    expect(trusted.applyGuestAction(event.id, "alice", "hide")).toEqual({ changed: 2 });
    expect(statusOf(a.id)).toBe("hidden");
    expect(statusOf(aLive.id)).toBe("hidden");
    expect(statusOf(b.id)).toBe("visible");
  });

  it("keeps a trusted guest whose photos were all deleted, so they can be untrusted", async () => {
    const { event, trusted } = await setup();
    trusted.applyGuestAction(event.id, "ghost", "trust");
    expect(trusted.listGuests(event.id)).toEqual([expect.objectContaining({ guestId: "ghost", trusted: true, photos: 0, lastAt: null })]);
  });
});

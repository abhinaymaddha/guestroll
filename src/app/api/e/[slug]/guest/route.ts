import { NextResponse } from "next/server";
import { ensureGuestId, getGuestSession } from "@/lib/auth/session";
import { getEventBySlug } from "@/lib/events";
import { apiError, readJson } from "@/lib/http";
import { isSameOrigin } from "@/lib/security/request";
import { parseGuestName } from "@/lib/validation";
import { setGuestTeam } from "@/lib/teams";

/** Stores the name a guest signs their photos with. Kept in the cookie, not the database. */
export async function POST(request: Request, { params }: RouteContext<"/api/e/[slug]/guest">) {
  if (!isSameOrigin(request)) return apiError("forbidden");
  const event = getEventBySlug((await params).slug);
  if (!event) return apiError("not_found");

  const body = (await readJson(request)) as { name?: unknown; team?: unknown } | undefined;
  const name = parseGuestName(body?.name);
  if (!name) return apiError("bad_request", { name: "required" });
  // Fork addition: the side picked for the #ShivaNay challenge, optional.
  const team = body?.team === "bride" || body?.team === "groom" ? body.team : undefined;

  const session = await getGuestSession();
  const guestId = ensureGuestId(session);
  session.name = name;
  if (team) {
    session.teams = { ...(session.teams ?? {}), [event.id]: team };
    // A guest who switches sides takes their photos along.
    setGuestTeam(event.id, guestId, team);
  }
  await session.save();
  return NextResponse.json({ name, team: session.teams?.[event.id] ?? null });
}

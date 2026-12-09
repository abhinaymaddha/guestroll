import { NextResponse } from "next/server";
import { apiError, readJson, requireEventAdmin } from "@/lib/http";
import { applyGuestAction, listGuests, type GuestAction } from "@/lib/trustedGuests";

type Context = RouteContext<"/api/admin/events/[id]/guests">;
const ACTIONS = new Set<GuestAction>(["trust", "untrust", "approve", "hide"]);

/** Fork addition: the event's guests, for the Guests tab. */
export async function GET(request: Request, { params }: Context) {
  const { event, denied } = await requireEventAdmin(request, (await params).id);
  if (denied) return denied;
  return NextResponse.json({ guests: listGuests(event.id) });
}

/** `{ action: "trust" | "untrust" | "approve" | "hide", guestId }`; answers with the change and the fresh list. */
export async function POST(request: Request, { params }: Context) {
  const { event, denied } = await requireEventAdmin(request, (await params).id);
  if (denied) return denied;
  const body = (await readJson(request)) as { action?: unknown; guestId?: unknown } | undefined;
  const action = body?.action as GuestAction;
  if (!ACTIONS.has(action)) return apiError("bad_request", { action: "trust | untrust | approve | hide" });
  if (typeof body?.guestId !== "string" || body.guestId.length === 0 || body.guestId.length > 100) return apiError("bad_request", { guestId: "required" });
  const { changed } = applyGuestAction(event.id, body.guestId, action);
  return NextResponse.json({ changed, guests: listGuests(event.id) });
}

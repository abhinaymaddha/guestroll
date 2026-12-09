import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth/viewer";
import { getEventBySlug } from "@/lib/events";
import { apiError } from "@/lib/http";
import { canEnterEvent } from "@/lib/policy";
import { teamScores } from "@/lib/teams";

/** Fork addition: the live score of the side challenge, for guests who may enter the event. */
export async function GET(_request: Request, { params }: RouteContext<"/api/e/[slug]/teams">) {
  const event = getEventBySlug((await params).slug);
  if (!event) return apiError("not_found");
  if (!canEnterEvent(event, await getViewer())) return apiError("forbidden");
  return NextResponse.json({ scores: teamScores(event.id) }, { headers: { "Cache-Control": "no-store" } });
}

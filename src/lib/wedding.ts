/**
 * Fork addition: the #ShivaNay guest skin. On unless WEDDING_SKIN=off. The
 * header's lines come from the environment, so they change with a redeploy and
 * no code; the names come from the event's name ("Shivani & Abhinay").
 */
export interface WeddingHeaderData {
  names: string[];
  blessing: string;
  script: string;
  welcomeScript: string;
  tagline: string;
  details: string;
  invite: string;
}

export const weddingSkin = () => process.env.WEDDING_SKIN !== "off";

const env = (key: string, fallback: string) => process.env[key]?.trim() || fallback;

export function weddingHeader(event: { name: string; description: string }): WeddingHeaderData {
  const names = event.name
    .split("&")
    .map((n) => n.trim())
    .filter(Boolean);
  return {
    names: names.length > 0 ? names : [event.name],
    blessing: env("WEDDING_BLESSING", ""),
    script: env("WEDDING_SCRIPT", ""),
    welcomeScript: env("WEDDING_WELCOME_SCRIPT", "Welcome to the celebration of"),
    tagline: env("WEDDING_TAGLINE", ""),
    details: env("WEDDING_DETAILS", ""),
    invite: event.description.trim() || env("WEDDING_INVITE", "Share the moments you capture with us"),
  };
}

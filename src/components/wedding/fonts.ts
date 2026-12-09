import { Cinzel, Cormorant_Garamond, Great_Vibes } from "next/font/google";

/** Fork addition: the invitation's lettering, self-hosted at build time (no request to Google from guests' phones). */
export const cinzel = Cinzel({ subsets: ["latin"], weight: ["600"], variable: "--font-cinzel" });
export const greatVibes = Great_Vibes({ subsets: ["latin"], weight: ["400"], variable: "--font-script" });
export const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["500"], style: ["normal", "italic"], variable: "--font-cormorant" });

export const weddingFontVars = `${cinzel.variable} ${greatVibes.variable} ${cormorant.variable}`;

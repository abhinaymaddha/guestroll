import type { WeddingHeaderData } from "@/lib/wedding";

/** The gold scalloped arch of the invitation, traced as two hairlines. */
function Arch() {
  return (
    <svg aria-hidden viewBox="0 0 354 120" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[120px] w-full" fill="none" stroke="#C8A25A" strokeWidth="1.1">
      <path d="M14 120 V78 Q14 60 34 56 Q48 32 82 30 Q100 12 136 14 Q150 2 177 2 Q204 2 218 14 Q254 12 272 30 Q306 32 320 56 Q340 60 340 78 V120" />
      <path d="M22 120 V80 Q22 66 39 62 Q52 40 85 38 Q103 21 138 22 Q152 10 177 10 Q202 10 216 22 Q251 21 269 38 Q302 40 315 62 Q332 66 332 80 V120" strokeOpacity="0.5" />
    </svg>
  );
}

/**
 * Fork addition: the names and the day, straight on the background (no card),
 * with a soft glow behind the text. `welcome` swaps the script line for the
 * name step's greeting.
 */
export function WeddingHeader({ data, welcome = false }: { data: WeddingHeaderData; welcome?: boolean }) {
  const script = welcome ? data.welcomeScript : data.script;
  const [first, second] = data.names;
  const name = "font-[family-name:var(--font-cinzel)] text-[34px] leading-none font-semibold tracking-[0.06em] text-[#A3185A] uppercase";
  return (
    <header
      className="relative mx-auto w-full max-w-[400px] px-5 pb-2 text-center"
      style={{ paddingTop: welcome ? 74 : 46, background: "radial-gradient(ellipse 70% 60% at 50% 55%, rgb(255 255 255 / 0.7), rgb(255 255 255 / 0) 75%)" }}
    >
      <Arch />
      {data.blessing && !welcome && <p className="relative font-[family-name:var(--font-cormorant)] text-[15px] tracking-[0.04em] text-[#A3185A]">{data.blessing}</p>}
      {script && (
        <p className={`relative mx-auto font-[family-name:var(--font-script)] text-[#2F4A3A] ${welcome ? "max-w-[230px] text-[29px] leading-[1.15]" : "mt-2.5 text-[34px] leading-[1.1]"}`}>{script}</p>
      )}
      {second ? (
        <>
          <h1 className={`relative mt-3.5 ${name}`}>{first}</h1>
          <div aria-hidden className="my-2 flex items-center justify-center gap-2.5">
            <span className="h-px w-7 bg-[#C8A25A]" />
            <span className="font-[family-name:var(--font-cormorant)] text-[22px] text-[#A3185A]">&amp;</span>
            <span className="h-px w-7 bg-[#C8A25A]" />
          </div>
          <p className={name}>
            <span className="sr-only">and </span>
            {second}
          </p>
        </>
      ) : (
        <h1 className={`relative mt-3.5 ${name}`}>{first}</h1>
      )}
      {data.tagline && <p className="mt-3 font-[family-name:var(--font-cormorant)] text-[19px] font-medium text-[#A3185A]">{data.tagline}</p>}
      {data.details && !welcome && <p className="mt-2.5 text-[13px] leading-[1.45] text-[#6E4D59]">{data.details}</p>}
      {data.invite && !welcome && <p className="mt-3.5 font-[family-name:var(--font-cormorant)] text-[18px] text-[#3B1F2B] italic">{data.invite}</p>}
    </header>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/components/I18nProvider";
import { errorText } from "@/lib/i18n/errors";

/** Fork addition: the access-code step in the #ShivaNay style (same endpoint as the stock UnlockScreen). */
export function WeddingUnlock({ slug }: { slug: string }) {
  const t = useT();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const res = await fetch(`/api/e/${slug}/unlock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code.trim() }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) return router.refresh();
    setError(errorText(t, res ? ((await res.json().catch(() => ({}))) as { error?: string }).error : "offline"));
  }

  return (
    <form onSubmit={submit} className="wedding-glass mt-auto flex flex-col gap-3 rounded-[32px] px-5 pt-6 pb-4">
      <label htmlFor="access-code" className="text-center font-[family-name:var(--font-cormorant)] text-[25px] leading-tight font-medium text-ink">
        {t("guest.wedding.codeTitle")}
      </label>
      <input
        id="access-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder={t("guest.wedding.codePlaceholder")}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "access-code-error" : undefined}
        className="h-[54px] rounded-2xl border border-[#A3185A]/20 bg-white/75 px-[18px] text-center text-[19px] tracking-[0.12em] text-ink outline-[#A3185A] placeholder:tracking-normal placeholder:text-ink-faint"
      />
      {error && (
        <p id="access-code-error" role="alert" className="text-center text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="h-[54px] rounded-2xl bg-[#A3185A] text-[17px] font-semibold text-white shadow-[0_10px_24px_rgb(163_24_90/0.28)] disabled:opacity-70">
        {busy ? t("common.loading") : t("guest.nameSubmit")}
      </button>
      <p className="text-center text-[12.5px] leading-[1.45] text-ink-muted">{t("guest.wedding.codeHint")}</p>
    </form>
  );
}

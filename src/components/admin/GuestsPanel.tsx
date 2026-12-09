"use client";

/* eslint-disable @next/next/no-img-element -- thumbnails come from an auth-checked route, not a static asset */
import { Check, EyeOff, Play, ShieldCheck, ShieldOff, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mediaUrl } from "@/components/guest/PhotoGrid";
import { useLocale, useT } from "@/components/I18nProvider";
import { Badge, Button, cn, useConfirm, useNotice } from "@/components/ui";
import { api, ApiError } from "@/lib/client/api";
import { errorText } from "@/lib/i18n/errors";
import { pluralSuffix } from "@/lib/i18n/plural";
import type { GuestAction, GuestSummary } from "@/lib/trustedGuests";
import { EmptyPanel } from "./EmptyPanel";

const STATUS_RING = {
  pending: "ring-2 ring-amber-500",
  visible: "",
  hidden: "opacity-40",
} as const;

/**
 * Fork addition: everyone who uploaded, with their latest photos and the
 * hosts' hand on each of them: trust (their uploads skip pre-moderation),
 * untrust, approve what waits, hide everything.
 */
export function GuestsPanel({ eventId, initial, preModeration }: { eventId: string; initial: GuestSummary[]; preModeration: boolean }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const notice = useNotice();
  const confirm = useConfirm();
  const [guests, setGuests] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);

  const label = (g: GuestSummary) => g.name ?? t("admin.guestsPanel.unnamed", { n: g.number });
  const time = new Intl.DateTimeFormat(locale, { weekday: "short", hour: "numeric", minute: "2-digit" });

  async function act(guest: GuestSummary, action: GuestAction) {
    const name = label(guest);
    if (
      action === "hide" &&
      !(await confirm({ title: t("admin.guestsPanel.hideConfirm", { name }), body: t("admin.guestsPanel.hideBody"), confirmLabel: t("admin.guestsPanel.hideButton"), tone: "danger" }))
    )
      return;
    setBusy(guest.guestId);
    try {
      const result = await api<{ changed: number; guests: GuestSummary[] }>(`/api/admin/events/${eventId}/guests`, { body: { action, guestId: guest.guestId } });
      setGuests(result.guests);
      notice.success(t(`admin.guestsPanel.done.${action}`, { name, n: result.changed }));
      // The pending badge of the Photos tab is rendered by the server.
      router.refresh();
    } catch (error) {
      notice.error(errorText(t, error instanceof ApiError ? error.code : undefined));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4">
      <p className="max-w-3xl text-sm text-ink-soft">{t("admin.guestsPanel.intro")}</p>
      {!preModeration && <p className="max-w-3xl rounded-lg bg-sunken px-3 py-2 text-sm text-ink-soft">{t("admin.guestsPanel.moderationOff")}</p>}
      {guests.length === 0 ? (
        <EmptyPanel icon={Users}>{t("admin.guestsPanel.empty")}</EmptyPanel>
      ) : (
        <ul className="grid gap-3" data-testid="guest-list">
          {guests.map((g) => {
            const disabled = busy !== null;
            return (
              <li key={g.guestId} data-testid="guest-row" className="rounded-xl bg-surface p-3 ring-1 ring-line sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      <span className="truncate">{label(g)}</span>
                      {g.trusted && (
                        <Badge tone="ok">
                          <ShieldCheck className="size-3.5" aria-hidden />
                          {t("admin.guestsPanel.trusted")}
                        </Badge>
                      )}
                      {g.team && <Badge>{t(g.team === "bride" ? "admin.guestsPanel.bride" : "admin.guestsPanel.groom")}</Badge>}
                      {g.pending > 0 && <Badge tone="accent">{t("admin.guestsPanel.pending", { n: g.pending })}</Badge>}
                    </p>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      {t(`admin.guestsPanel.photos${pluralSuffix(locale, g.photos)}`, { n: g.photos })}
                      {g.hidden > 0 && <> · {t("admin.guestsPanel.hidden", { n: g.hidden })}</>}
                      {g.lastAt !== null && <> · {t("admin.guestsPanel.lastUpload", { when: time.format(g.lastAt) })}</>}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {g.trusted ? (
                      <Button size="sm" variant="secondary" disabled={disabled} onClick={() => void act(g, "untrust")} title={t("admin.guestsPanel.untrustNote")}>
                        <ShieldOff className="size-4" aria-hidden />
                        {t("admin.guestsPanel.untrust")}
                      </Button>
                    ) : (
                      <Button size="sm" disabled={disabled} onClick={() => void act(g, "trust")}>
                        <ShieldCheck className="size-4" aria-hidden />
                        {t("admin.guestsPanel.trust")}
                      </Button>
                    )}
                    {g.pending > 0 && (
                      <Button size="sm" variant="secondary" disabled={disabled} onClick={() => void act(g, "approve")}>
                        <Check className="size-4" aria-hidden />
                        {t("admin.guestsPanel.approve")}
                      </Button>
                    )}
                    {g.photos > g.hidden && (
                      <Button size="sm" variant="danger" disabled={disabled} onClick={() => void act(g, "hide")}>
                        <EyeOff className="size-4" aria-hidden />
                        {t("admin.guestsPanel.hide")}
                      </Button>
                    )}
                  </div>
                </div>
                {g.recent.length > 0 && (
                  <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {g.recent.map((p) => (
                      <li key={p.id} className="shrink-0">
                        <a
                          href={mediaUrl(p.id, "display")}
                          target="_blank"
                          rel="noreferrer"
                          title={`${t("admin.guestsPanel.open")} (${t(`admin.guestsPanel.status${p.status === "pending" ? "Pending" : p.status === "visible" ? "Visible" : "Hidden"}`)})`}
                          className={cn("relative block size-16 overflow-hidden rounded-lg bg-sunken sm:size-20", STATUS_RING[p.status])}
                        >
                          <img src={mediaUrl(p.id, "thumb")} alt="" loading="lazy" className="size-full object-cover" />
                          {p.video && <Play className="absolute inset-0 m-auto size-5 text-white drop-shadow" aria-hidden />}
                          {p.status !== "visible" && (
                            <span className="absolute inset-x-0 bottom-0 bg-black/60 text-center text-[10px] font-semibold text-white">
                              {t(p.status === "pending" ? "admin.guestsPanel.statusPending" : "admin.guestsPanel.statusHidden")}
                            </span>
                          )}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { Showcase } from "@/components/home/Showcase";
import { buttonClass } from "@/components/ui";
import { config } from "@/lib/config";
import { getLocale, getT } from "@/lib/i18n/server";
import { supportLinks } from "@/lib/support";
import { getTheme } from "@/lib/theme/server";

/**
 * Guests land on /e/<slug> from a QR code; this page is for whoever opens the
 * instance's root. HOME_PAGE=showcase (default) presents Guestroll,
 * HOME_PAGE=minimal keeps only the name and the way in. Neither reads the database.
 */
export default async function HomePage() {
  // Fork addition: HOME_REDIRECT=/e/<slug> sends the root straight to one event
  // (a temporary redirect, so pointing it elsewhere later isn't cached by browsers).
  const target = process.env.HOME_REDIRECT?.trim();
  if (target && target.startsWith("/") && !target.startsWith("//")) redirect(target);
  const t = await getT();
  if (config.homePage === "showcase") {
    const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
    return <Showcase t={t} appName={config.appName} locale={locale} theme={theme} support={supportLinks(config.support)} />;
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-5 py-16">
      <Brand name={config.appName} />
      <h1 className="text-[clamp(2.5rem,8vw,4.25rem)] leading-[0.95] font-display text-balance">{t("home.title")}</h1>
      <p className="max-w-lg text-lg text-pretty text-ink-soft">{t("home.lead")}</p>
      <div>
        <Link href="/admin" className={buttonClass("primary", "lg")}>
          {t("home.admin")}
        </Link>
      </div>
    </main>
  );
}

import { Nav } from "@/components/nav";
import { MarketingFooter, MarketingNav } from "@/components/site-chrome";
import { initialen } from "@/lib/format";
import { getCurrentUser, isSuperAdmin, kannKuratieren } from "@/lib/session";

/*
  Hilfe-Layout. Die Anleitung (/help) ist ÖFFENTLICH — hier steht bewusst KEIN
  requireUser(). Die Unterseiten /help/admin, /help/techstack und /help/setup
  bringen ihre eigenen Rollen-Guards mit (requireUser + Rollen-Redirect), die
  bleiben also gated.

  Die Kopfzeile passt sich an: Eingeloggte behalten ihre gewohnte App-Navigation,
  Gäste sehen die öffentliche Marketing-Leiste (mit Anmelden-Button). Das
  Profil für den Avatar kommt mit der Session, wie im App-Layout.
*/
export default async function HelpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="min-h-screen">
        <MarketingNav />
        <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
        <MarketingFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Nav
        userName={user.name ?? user.email}
        avatar={user.imageKlein ?? user.image ?? null}
        kuerzel={initialen(user)}
        isSuperAdmin={isSuperAdmin(user)}
        istKurator={kannKuratieren(user)}
      />
      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  );
}

import { Nav } from "@/components/nav";
import { BottomNav } from "@/components/bottom-nav";
import { SessionCache } from "@/components/session-cache";
import { initialen } from "@/lib/format";
import { isSuperAdmin, kannKuratieren, requireUser } from "@/lib/session";

/*
  Layout aller angemeldeten Bereiche. requireUser() ist hier die ECHTE Auth-Grenze
  (die Middleware ist nur ein optimistischer Cookie-Check). Nicht angemeldet → /login.
  Das Profil für den Avatar (Bild/Initialen) kommt mit der Session.
*/
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  return (
    <div className="min-h-screen">
      <Nav
        userName={user.name ?? user.email}
        avatar={user.imageKlein ?? user.image ?? null}
        kuerzel={initialen(user)}
        isSuperAdmin={isSuperAdmin(user)}
        istKurator={kannKuratieren(user)}
      />
      {/* pb: mobil Platz für die Bottom-Tab-Bar, damit Inhalt nicht darunter liegt. */}
      <main className="mx-auto max-w-5xl px-6 pt-8 pb-28 sm:pb-8">
        {children}
      </main>
      <BottomNav />
      <SessionCache />
    </div>
  );
}

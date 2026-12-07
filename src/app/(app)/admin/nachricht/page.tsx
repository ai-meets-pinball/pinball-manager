import { asc, eq } from "drizzle-orm";
import { Card } from "@/components/ui/card";
import { NachrichtBlock } from "@/components/umfrage-nachricht";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { nutzerNachrichtSenden, nutzerNachrichtTestmail } from "@/db/actions/nachricht";

/*
  Nachricht an alle Nutzer (Super-Admin; Guard im admin/layout.tsx) — z. B.
  „das ist neu". Alle Konten mit bestätigter Adresse sind vorausgewählt und
  lassen sich abwählen. Erst Testmail an sich selbst, dann Versand per Knopf
  mit Rückfrage; nichts geht automatisch. Der Text wird nicht gespeichert —
  das Mail-Protokoll ist der Beleg.
*/
export default async function NachrichtPage() {
  const personen = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.emailVerified, true))
    .orderBy(asc(user.name));

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Nachricht an alle</h2>
      <p className="text-sm text-[var(--color-muted)]">
        Eine Mail an alle Nutzer mit bestätigter Adresse — jede Person bekommt sie einzeln, mit ihrem Vornamen. Alle sind
        vorausgewählt; wer sie nicht bekommen soll, einfach abwählen. Erst „Testmail an mich“, dann verschicken.
      </p>
      <Card>
        <NachrichtBlock titel="Alle Nutzer" senden={nutzerNachrichtSenden} testmail={nutzerNachrichtTestmail} personen={personen} />
      </Card>
    </div>
  );
}

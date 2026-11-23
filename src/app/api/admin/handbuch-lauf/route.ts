import { NextResponse } from "next/server";
import { runner } from "@/lib/handbuch-lauf-server";
import { getCurrentUser, isSuperAdmin } from "@/lib/session";

/*
  Stand des Handbuch-Laufs für die Admin-Seite (Polling alle ~2 s). Nur im
  Dev-Betrieb und nur für Super-Admins — auf Vercel gibt es den Lauf nicht.
  Ein Route-Handler statt einer Server Action: Actions laufen je Client
  nacheinander, das Polling würde sonst die Befehle (Anhalten!) aufstauen.
*/
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  }
  const me = await getCurrentUser();
  if (!me || !isSuperAdmin(me)) {
    return NextResponse.json({ error: "Kein Zugriff (nur Super-Admin)." }, { status: 403 });
  }
  return NextResponse.json(runner().stand());
}

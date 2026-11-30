"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { authClient } from "@/lib/auth-client";
import { cacheAuffrischen } from "@/lib/session-cache";

/*
  Hält den Session-Cache (lib/session-cache.ts) frisch: beim Laden der Seite
  und danach bei einem Seitenwechsel, sobald er vier Minuten alt ist. Die
  Anfrage läuft im Hintergrund und liest die Sitzung aus der Datenbank
  (`disableCookieCache`) — nur so stellt Better Auth ein neues Cookie aus.
  Schlägt sie fehl, fragt die nächste Seite eben wieder die Datenbank.
*/
export function SessionCache() {
  const pfad = usePathname();
  const zuletzt = useRef<number | null>(null);
  useEffect(() => {
    const jetzt = Date.now();
    if (!cacheAuffrischen(zuletzt.current, jetzt)) return;
    zuletzt.current = jetzt;
    void authClient.getSession({ query: { disableCookieCache: true } });
  }, [pfad]);
  return null;
}

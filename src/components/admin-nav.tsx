"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Boxes,
  Building2,
  ClipboardList,
  FileStack,
  Images,
  Layers,
  Mail,
  Mails,
  Megaphone,
  MessageCircle,
  Send,
  Users,
  Wand2,
} from "lucide-react";

/*
  Unter-Navigation des Admin-Bereichs (gerendert vom admin/layout.tsx). Trennt die
  vormals eine lange Seite in geordnete Bereiche. Aktiv-Zustand aus dem Pfad.
*/
/* Reihenfolge = Gruppen: Menschen (Nutzer, Clubs) · Katalog (Modelle,
   Generationen) · KI (Prompts) · Kommunikation (Vorlagen, Protokolle). */
const TABS = [
  { href: "/admin", label: "Nutzer & Rollen", icon: Users, exact: true },
  { href: "/admin/clubs", label: "Clubs", icon: Building2, exact: false },
  { href: "/admin/modelle", label: "Modelle", icon: Boxes, exact: false },
  {
    href: "/admin/generationen",
    label: "Generationen",
    icon: Layers,
    exact: false,
  },
  { href: "/admin/prompts", label: "Prompts", icon: Wand2, exact: false },
  {
    href: "/admin/vorlagen",
    label: "E-Mail-Vorlagen",
    icon: Mail,
    exact: false,
  },
  {
    href: "/admin/rundmail",
    label: "Einladungs-Rundmail",
    icon: Megaphone,
    exact: false,
  },
  { href: "/admin/nachricht", label: "Nachricht an alle", icon: Mails, exact: false },
  { href: "/admin/umfragen", label: "Umfragen", icon: ClipboardList, exact: false },
  { href: "/admin/mails", label: "Mail-Protokoll", icon: Send, exact: false },
  {
    href: "/admin/whatsapp",
    label: "WhatsApp-Protokoll",
    icon: MessageCircle,
    exact: false,
  },
  { href: "/admin/nutzung", label: "Nutzung", icon: Activity, exact: false },
  { href: "/admin/fotos", label: "Fotos", icon: Images, exact: false },
  // Nur im Dev-Betrieb: der Handbuch-Lauf liest die PDFs von Franks Mac.
  ...(process.env.NODE_ENV === "development"
    ? [{ href: "/admin/handbuch-lauf", label: "Handbuch-Lauf", icon: FileStack, exact: false }]
    : []),
] as const;

export function AdminNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Administrationsbereiche"
      className="flex flex-wrap gap-1 border-b border-[var(--color-border)]"
    >
      {TABS.map((t) => {
        const aktiv = t.exact ? path === t.href : path.startsWith(t.href);
        const Icon = t.icon;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm ${
              aktiv
                ? "border-[var(--color-primary)] text-[var(--color-primary)]"
                : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-fg)]"
            }`}
          >
            <Icon size={15} /> {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

/*
  „Nach oben"-Knopf für lange Seiten (Maschinenliste, Handbuch-Lauf, Hilfe …).
  Erscheint erst nach gut einer Bildschirmhöhe Scrollen. Er sitzt 5rem über
  dem unteren Rand: mobil über der Bottom-Tab-Bar (56px + Safe-Area), im
  Dev-Betrieb über dem Redlining-Stift unten rechts. Das sanfte
  Scrollen kommt aus `scroll-behavior: smooth` in globals.css — dort ist auch
  prefers-reduced-motion schon berücksichtigt.
*/
const AB_PX = 600;

export function BackToTop() {
  const [sichtbar, setSichtbar] = useState(false);

  useEffect(() => {
    const pruefe = () => setSichtbar(window.scrollY > AB_PX);
    pruefe();
    window.addEventListener("scroll", pruefe, { passive: true });
    return () => window.removeEventListener("scroll", pruefe);
  }, []);

  if (!sichtbar) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0 })}
      aria-label="Nach oben"
      title="Nach oben"
      className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] shadow-md transition-colors hover:text-[var(--color-fg)] print:hidden"
    >
      <ArrowUp size={20} />
    </button>
  );
}

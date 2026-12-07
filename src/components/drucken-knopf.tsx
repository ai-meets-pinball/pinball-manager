"use client";

import { Printer } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";

/* Öffnet den Druckdialog des Browsers — dort lässt sich die Seite auch als
   PDF sichern. */
export function DruckenKnopf() {
  return (
    <button type="button" className={buttonStyles({ size: "sm" })} onClick={() => window.print()}>
      <Printer size={14} /> Drucken
    </button>
  );
}

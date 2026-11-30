import { FotosNachtragen } from "@/components/fotos-nachtragen";
import { List, ListRow } from "@/components/ui/list";
import { getFotosOhneFassungen } from "@/db/queries/dateien";
import { storeHost } from "@/lib/storage";

/*
  Fotos ohne verkleinerte Fassung (nur Super-Admins — Guard im admin/layout).
  Neue Uploads bekommen ihre Fassungen gleich beim Hochladen (lib/foto.ts);
  hier stehen die Fotos von davor und jene, bei denen der Browser nicht
  verkleinern konnte. Der Knopf erzeugt die Fassungen in DIESEM Browser und
  trägt sie ein — die Originale bleiben, wie sie sind.
*/
const ZWECK_LABEL = {
  fehlerfoto: "Fehlerfoto",
  maschinenfoto: "Maschinenfoto",
  avatar: "Profilbild",
} as const;

export default async function FotosPage() {
  const host = storeHost();
  const fotos = (await getFotosOhneFassungen()).filter((f) => new URL(f.url).host === host);

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-[var(--color-muted)]">
        Listen und Kacheln zeigen von einem hochgeladenen Foto eine kleine Fassung (512 px), beim Antippen öffnet
        sich die mittlere (1600 px). Diese Fotos haben noch keine — sie werden überall in voller Größe geladen.
      </p>
      <FotosNachtragen fotos={fotos} />
      <List empty="Alle hochgeladenen Fotos haben ihre Fassungen.">
        {fotos.map((f) => (
          <ListRow
            key={`${f.zweck}-${f.id}`}
            title={ZWECK_LABEL[f.zweck]}
            href={f.url}
            subtitle={new URL(f.url).pathname.slice(1)}
            subtitleWrap
          />
        ))}
      </List>
    </div>
  );
}

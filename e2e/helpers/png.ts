import { deflateSync } from "node:zlib";

/** Ein einfarbiges PNG in beliebiger Größe — groß genug, dass der Browser
    verkleinerte Fassungen erzeugt (lib/foto.ts), aber nur wenige KB schwer. */
export function png(breite: number, hoehe: number): Buffer {
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const stueck = (typ: string, daten: Buffer) => {
    const kopf = Buffer.alloc(4);
    kopf.writeUInt32BE(daten.length);
    const rumpf = Buffer.concat([Buffer.from(typ), daten]);
    const pruef = Buffer.alloc(4);
    pruef.writeUInt32BE(crc(rumpf));
    return Buffer.concat([kopf, rumpf, pruef]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(breite, 0);
  ihdr.writeUInt32BE(hoehe, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8 Bit, RGB
  const zeile = Buffer.alloc(1 + breite * 3, 0x80);
  zeile[0] = 0; // Filter „none"
  const pixel = Buffer.concat(Array.from({ length: hoehe }, () => zeile));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    stueck("IHDR", ihdr),
    stueck("IDAT", deflateSync(pixel)),
    stueck("IEND", Buffer.alloc(0)),
  ]);
}

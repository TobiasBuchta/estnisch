// Karteikarten-PDF im Browser (und zum Testen in Node). Maße wie skizzen/karteikarten.py im Buchprojekt:
// A4, 3 × 6 Karten à 70 × 49,5 mm, Seite 1 Estnisch, Seite 2 Deutsch mit gespiegelten Spalten (Duplex lange Kante).
(function (g) {
  const MM = 72 / 25.4, SPALTEN = 3, REIHEN = 6, KB = 70, KH = 49.5, W = 210, H = 297;
  const ARTIKEL = /(^|[^A-Za-zÄÖÜäöüß])(der|die|das|den|dem|des|ein|eine|einen|einem|einer) (?=\S)/gi;

  async function bauen(daten, liste, mitFormen, lib, fontkit, schriften) {
    const { PDFDocument, rgb } = lib;
    const hex = h => rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
    const C = { tinte: hex('#22303C'), grau: hex('#5F6B74'), seiten: hex('#77828B'), hell: hex('#AAB2B9'), wz: hex('#B4BBC1'), schnitt: hex('#C9CED3') };
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle('Karteikarten');
    const F = {};
    for (const gew of [500, 600, 700]) F[gew] = await doc.embedFont(schriften[gew], { features: { liga: false, calt: false } });
    const breite = (t, f, pt) => f.widthOfTextAtSize(t, pt);

    // Umbruch an Leerzeichen; null, wenn ein einzelnes Wort nicht passt
    function umbruch(text, f, pt, max) {
      const zeilen = [];
      let z = '';
      for (const w of text.split(' ')) {
        if (breite(w.replace(/\u00a0/g, ' '), f, pt) > max) return null;
        const probe = z ? z + ' ' + w : w;
        if (z && breite(probe.replace(/\u00a0/g, ' '), f, pt) > max) { zeilen.push(z); z = w; } else z = probe;
      }
      zeilen.push(z);
      return zeilen;
    }
    // größte Schrift, die passt (höchstens 3 Zeilen), dann Zeilen ausgleichen
    function einpassen(text, f, start, max, hoch) {
      for (let pt = start; pt >= 6; pt -= .5) {
        let z = umbruch(text, f, pt, max);
        if (!z || z.length > 3 || z.length * pt * 1.18 > hoch) continue;
        for (let m = max - 2; m > max * .5; m -= 2) {
          const n = umbruch(text, f, pt, m);
          if (!n || n.length > z.length) break;
          z = n;
        }
        return { pt, zeilen: z };
      }
      return { pt: 6, zeilen: [text] };
    }
    const schreibe = (s, t, x, yOben, f, pt, farbe) =>   // x, yOben in pt, von oben gemessen
      s.drawText(t.replace(/\u00a0/g, ' '), { x, y: H * MM - yOben, size: pt, font: f, color: farbe });

    function kopf(s, x, y, ecke, rechts, nr) {
      schreibe(s, ecke, (x + 6) * MM, (y + 5) * MM + 7, F[700], 8, C.hell);
      if (rechts) schreibe(s, rechts, (x + KB - 6) * MM - breite(rechts, F[500], 7), (y + 5) * MM + 6, F[500], 7, C.seiten);
      if (nr % 50 === 0) daten.wz.forEach((t, i) => {
        let pt = 5;
        while (breite(t, F[500], pt) > (KB - 12) * MM) pt -= .25;
        schreibe(s, t, (x + KB / 2) * MM - breite(t, F[500], pt) / 2, (y + KH - 4.2) * MM - (daten.wz.length - 1 - i) * 6.5, F[500], pt, C.wz);
      });
    }
    const feldB = (KB - 12) * MM, feldH = (KH - 20) * MM;

    function formenZeilen(teile) {   // eine Zeile mit „·“, sonst je Form eine Zeile; notfalls kleiner
      const stueck = ([l, w, vor]) => [{ t: l + ' ', f: vor ? F[500] : F[600], k: vor ? 1 : .9 }, { t: w, f: F[500], k: 1 }];
      const lang = (z, pt) => z.reduce((a, p) => a + breite(p.t, p.f, pt * p.k), 0);
      const eine = [].concat(...teile.map((t, i) => (i ? [{ t: ' · ', f: F[500], k: 1 }] : []).concat(stueck(t))));
      if (lang(eine, 9.5) <= feldB) return { pt: 9.5, zeilen: [eine] };
      const zeilen = teile.map(stueck);
      let pt = 9.5;
      while (pt > 6.5 && zeilen.some(z => lang(z, pt) > feldB)) pt -= .5;
      return { pt, zeilen };
    }

    function mitte(s, x, y, gross, fett, farbe, formen) {
      const hf = formen ? formen.zeilen.length * formen.pt * 1.25 + 1.6 * MM : 0;
      const e = einpassen(gross.text, fett, gross.start, feldB, feldH - hf);
      const hw = e.zeilen.length * e.pt * 1.18;
      let oben = (y + 10) * MM + (feldH - hw - hf) / 2;
      const cx = (x + KB / 2) * MM;
      for (const z of e.zeilen) {
        schreibe(s, z, cx - breite(z.replace(/\u00a0/g, ' '), fett, e.pt) / 2, oben + e.pt * .95, fett, e.pt, farbe);
        oben += e.pt * 1.18;
      }
      if (!formen) return;
      oben += 1.6 * MM;
      for (const z of formen.zeilen) {
        let px = cx - z.reduce((a, p) => a + breite(p.t, p.f, formen.pt * p.k), 0) / 2;
        for (const p of z) { schreibe(s, p.t, px, oben + formen.pt * .98, p.f, formen.pt * p.k, C.grau); px += breite(p.t, p.f, formen.pt * p.k); }
        oben += formen.pt * 1.25;
      }
    }
    const anfang = (t, de) => {
      let s = de ? t.replace(/^(der|die|das) /i, '').replace(/^[Ää]/, 'A').replace(/^[Öö]/, 'O').replace(/^[Üü]/, 'U') : t;
      const m = s.match(/\p{L}/u);
      return m ? m[0].toUpperCase() : '#';
    };

    for (let b = 0; b < liste.length; b += SPALTEN * REIHEN) {
      const vorn = doc.addPage([W * MM, H * MM]), hinten = doc.addPage([W * MM, H * MM]);
      for (let c = 1; c < SPALTEN; c++) vorn.drawRectangle({ x: (c * KB - .1) * MM, y: 0, width: .2 * MM, height: H * MM, color: C.schnitt });
      for (let r = 1; r < REIHEN; r++) vorn.drawRectangle({ x: 0, y: (H - r * KH - .1) * MM, width: W * MM, height: .2 * MM, color: C.schnitt });
      liste.slice(b, b + SPALTEN * REIHEN).forEach((e, k) => {
        const r = Math.floor(k / SPALTEN), c = k % SPALTEN, y = r * KH, nr = b + k + 1;
        const formen = mitFormen && e.f.length ? formenZeilen(e.f) : null;
        kopf(vorn, c * KB, y, anfang(e.et), '', nr);
        mitte(vorn, c * KB, y, { text: e.et, start: 22 }, F[700], C.tinte, formen);
        const xh = (SPALTEN - 1 - c) * KB;
        kopf(hinten, xh, y, anfang(e.de, true), 'S. ' + e.s.join(', '), nr);
        mitte(hinten, xh, y, { text: e.de.replace(ARTIKEL, '$1$2\u00a0'), start: 17 }, F[600], C.grau, null);
      });
    }
    return doc.save();
  }
  g.Karteikarten = { bauen };
  if (typeof module !== 'undefined') module.exports = { bauen };
})(typeof window !== 'undefined' ? window : globalThis);

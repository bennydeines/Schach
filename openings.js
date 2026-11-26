/* ============================================================
   Eröffnungsdatenbank (Namen + Buchzüge für die Bots)
   Format: [Name, "Züge in SAN"]
   ============================================================ */
const OPENING_LINES = [
  ['Königsbauer-Eröffnung', 'e4'],
  ['Damenbauer-Eröffnung', 'd4'],
  ['Englische Eröffnung', 'c4'],
  ['Réti-Eröffnung', 'Nf3'],
  ['Bird-Eröffnung', 'f4'],
  ['Larsen-Eröffnung', 'b3'],
  ['Königsfianchetto', 'g3'],
  ['Offene Spiele', 'e4 e5'],
  ['Königsspringerspiel', 'e4 e5 Nf3'],
  ['Königsspringerspiel', 'e4 e5 Nf3 Nc6'],
  ['Spanische Partie (Ruy López)', 'e4 e5 Nf3 Nc6 Bb5'],
  ['Spanisch, Morphy-Verteidigung', 'e4 e5 Nf3 Nc6 Bb5 a6'],
  ['Spanisch, Abtauschvariante', 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6'],
  ['Spanisch, Morphy-Verteidigung', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6'],
  ['Spanisch, Offene Variante', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4'],
  ['Spanisch, Geschlossene Variante', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'],
  ['Spanisch, Geschlossen', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O'],
  ['Spanisch, Marshall-Angriff', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5'],
  ['Spanisch, Berliner Verteidigung', 'e4 e5 Nf3 Nc6 Bb5 Nf6'],
  ['Spanisch, Berliner Mauer', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8'],
  ['Italienische Partie', 'e4 e5 Nf3 Nc6 Bc4'],
  ['Italienisch, Giuoco Piano', 'e4 e5 Nf3 Nc6 Bc4 Bc5'],
  ['Giuoco Piano, Hauptvariante', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4'],
  ['Giuoco Pianissimo', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3'],
  ['Evans-Gambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4'],
  ['Zweispringerspiel im Nachzuge', 'e4 e5 Nf3 Nc6 Bc4 Nf6'],
  ['Zweispringerspiel, Ng5-Angriff', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5'],
  ['Zweispringerspiel, Fegatello (Fried Liver)', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7'],
  ['Zweispringerspiel, Hauptvariante', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5'],
  ['Ungarische Verteidigung', 'e4 e5 Nf3 Nc6 Bc4 Be7'],
  ['Schottische Partie', 'e4 e5 Nf3 Nc6 d4'],
  ['Schottisch, Hauptvariante', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4'],
  ['Schottisches Gambit', 'e4 e5 Nf3 Nc6 d4 exd4 Bc4'],
  ['Göring-Gambit', 'e4 e5 Nf3 Nc6 d4 exd4 c3'],
  ['Dreispringerspiel', 'e4 e5 Nf3 Nc6 Nc3'],
  ['Vierspringerspiel', 'e4 e5 Nf3 Nc6 Nc3 Nf6'],
  ['Ponziani-Eröffnung', 'e4 e5 Nf3 Nc6 c3'],
  ['Russische Verteidigung (Petrow)', 'e4 e5 Nf3 Nf6'],
  ['Petrow, Hauptvariante', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4'],
  ['Philidor-Verteidigung', 'e4 e5 Nf3 d6'],
  ['Lettisches Gambit', 'e4 e5 Nf3 f5'],
  ['Königsgambit', 'e4 e5 f4'],
  ['Angenommenes Königsgambit', 'e4 e5 f4 exf4'],
  ['Abgelehntes Königsgambit', 'e4 e5 f4 Bc5'],
  ['Wiener Partie', 'e4 e5 Nc3'],
  ['Läuferspiel', 'e4 e5 Bc4'],
  ['Mittelgambit', 'e4 e5 d4 exd4 Qxd4'],
  ['Nordisches Gambit', 'e4 e5 d4 exd4 c3'],
  ['Parham-Angriff (Bongcloud-Cousin)', 'e4 e5 Qh5'],
  ['Bongcloud-Angriff', 'e4 e5 Ke2'],
  ['Sizilianische Verteidigung', 'e4 c5'],
  ['Sizilianisch, Offen', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3'],
  ['Sizilianisch, Najdorf-Variante', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['Najdorf, Englischer Angriff', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5'],
  ['Najdorf, 6.Lg5', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6'],
  ['Najdorf, 6.Le2', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5'],
  ['Sizilianisch, Drachenvariante', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'],
  ['Drache, Jugoslawischer Angriff', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3'],
  ['Sizilianisch, Klassische Variante', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6'],
  ['Sizilianisch, Scheveninger Variante', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6'],
  ['Sizilianisch, Sweschnikow-Variante', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5'],
  ['Sizilianisch, Sweschnikow', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6'],
  ['Sizilianisch, Beschleunigter Drache', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6'],
  ['Sizilianisch, Kan-Variante', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6'],
  ['Sizilianisch, Taimanow-Variante', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6'],
  ['Sizilianisch, Alapin-Variante', 'e4 c5 c3'],
  ['Sizilianisch, Geschlossene Variante', 'e4 c5 Nc3'],
  ['Smith-Morra-Gambit', 'e4 c5 d4 cxd4 c3'],
  ['Sizilianisch, Moskauer Variante', 'e4 c5 Nf3 d6 Bb5+'],
  ['Sizilianisch, Rossolimo-Variante', 'e4 c5 Nf3 Nc6 Bb5'],
  ['Französische Verteidigung', 'e4 e6'],
  ['Französisch', 'e4 e6 d4 d5'],
  ['Französisch, Winawer-Variante', 'e4 e6 d4 d5 Nc3 Bb4'],
  ['Französisch, Klassische Variante', 'e4 e6 d4 d5 Nc3 Nf6'],
  ['Französisch, Rubinstein-Variante', 'e4 e6 d4 d5 Nc3 dxe4'],
  ['Französisch, Tarrasch-Variante', 'e4 e6 d4 d5 Nd2'],
  ['Französisch, Vorstoßvariante', 'e4 e6 d4 d5 e5'],
  ['Französisch, Abtauschvariante', 'e4 e6 d4 d5 exd5 exd5'],
  ['Caro-Kann-Verteidigung', 'e4 c6'],
  ['Caro-Kann', 'e4 c6 d4 d5'],
  ['Caro-Kann, Vorstoßvariante', 'e4 c6 d4 d5 e5 Bf5'],
  ['Caro-Kann, Klassische Variante', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5'],
  ['Caro-Kann, Abtauschvariante', 'e4 c6 d4 d5 exd5 cxd5'],
  ['Caro-Kann, Panow-Angriff', 'e4 c6 d4 d5 exd5 cxd5 c4'],
  ['Skandinavische Verteidigung', 'e4 d5'],
  ['Skandinavisch, Hauptvariante', 'e4 d5 exd5 Qxd5 Nc3 Qa5'],
  ['Aljechin-Verteidigung', 'e4 Nf6'],
  ['Pirc-Verteidigung', 'e4 d6 d4 Nf6 Nc3 g6'],
  ['Moderne Verteidigung', 'e4 g6'],
  ['Nimzowitsch-Verteidigung', 'e4 Nc6'],
  ['Owen-Verteidigung', 'e4 b6'],
  ['Damengambit', 'd4 d5 c4'],
  ['Angenommenes Damengambit', 'd4 d5 c4 dxc4'],
  ['Abgelehntes Damengambit', 'd4 d5 c4 e6'],
  ['Abgelehntes Damengambit, Orthodox', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7'],
  ['Abgelehntes Damengambit, Abtausch', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5'],
  ['Tarrasch-Verteidigung', 'd4 d5 c4 e6 Nc3 c5'],
  ['Slawische Verteidigung', 'd4 d5 c4 c6'],
  ['Slawisch, Hauptvariante', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4'],
  ['Halbslawisch', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6'],
  ['Albins Gegengambit', 'd4 d5 c4 e5'],
  ['Tschigorin-Verteidigung', 'd4 d5 c4 Nc6'],
  ['Londoner System', 'd4 d5 Bf4'],
  ['Londoner System', 'd4 Nf6 Bf4'],
  ['Londoner System', 'd4 d5 Nf3 Nf6 Bf4'],
  ['Blackmar-Diemer-Gambit', 'd4 d5 e4'],
  ['Veresov-Angriff', 'd4 d5 Nc3 Nf6 Bg5'],
  ['Indische Verteidigung', 'd4 Nf6'],
  ['Indisch', 'd4 Nf6 c4'],
  ['Nimzowitsch-Indische Verteidigung', 'd4 Nf6 c4 e6 Nc3 Bb4'],
  ['Nimzo-Indisch, Rubinstein', 'd4 Nf6 c4 e6 Nc3 Bb4 e3'],
  ['Nimzo-Indisch, Klassisch', 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2'],
  ['Damenindische Verteidigung', 'd4 Nf6 c4 e6 Nf3 b6'],
  ['Bogoljubow-Indisch', 'd4 Nf6 c4 e6 Nf3 Bb4+'],
  ['Katalanische Eröffnung', 'd4 Nf6 c4 e6 g3'],
  ['Katalanisch', 'd4 Nf6 c4 e6 g3 d5 Bg2'],
  ['Königsindische Verteidigung', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'],
  ['Königsindisch, Klassische Variante', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'],
  ['Königsindisch, Sämisch', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3'],
  ['Grünfeld-Indische Verteidigung', 'd4 Nf6 c4 g6 Nc3 d5'],
  ['Grünfeld, Abtauschvariante', 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7'],
  ['Moderne Benoni', 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6'],
  ['Wolga-Gambit (Benkö)', 'd4 Nf6 c4 c5 d5 b5'],
  ['Budapester Gambit', 'd4 Nf6 c4 e5'],
  ['Trompowsky-Angriff', 'd4 Nf6 Bg5'],
  ['Holländische Verteidigung', 'd4 f5'],
  ['Holländisch, Leningrader System', 'd4 f5 g3 Nf6 Bg2 g6'],
  ['Englisch, Umgekehrtes Sizilianisch', 'c4 e5'],
  ['Englisch, Symmetrievariante', 'c4 c5'],
  ['Englisch, Anglo-Indisch', 'c4 Nf6'],
  ['Englisch, Vierspringer', 'c4 e5 Nc3 Nf6 Nf3 Nc6'],
  ['Réti, Hauptlinie', 'Nf3 d5 c4'],
  ['Réti, Königsindischer Angriff', 'Nf3 d5 g3'],
];

const LEGEND_REPERTOIRE = {
  carlsen: { white: ['e4', 'd4', 'Nf3', 'c4'], prefer: ['Spanisch, Berliner Verteidigung', 'Sizilianisch, Sweschnikow', 'Abgelehntes Damengambit, Orthodox', 'Nimzowitsch-Indische Verteidigung', 'Katalanisch', 'Giuoco Pianissimo', 'Londoner System'] },
  kasparov: { white: ['e4', 'd4'], prefer: ['Sizilianisch, Najdorf-Variante', 'Najdorf, Englischer Angriff', 'Königsindisch, Klassische Variante', 'Grünfeld, Abtauschvariante', 'Spanisch, Geschlossen', 'Evans-Gambit', 'Nimzo-Indisch, Rubinstein'] },
  fischer: { white: ['e4'], prefer: ['Spanisch, Geschlossen', 'Spanisch, Abtauschvariante', 'Sizilianisch, Najdorf-Variante', 'Königsindisch, Klassische Variante', 'Grünfeld-Indische Verteidigung', 'Najdorf, 6.Lg5'] },
  nakamura: { white: ['e4', 'd4', 'Nf3', 'c4'], prefer: ['Königsindisch, Klassische Variante', 'Spanisch, Berliner Verteidigung', 'Sizilianisch, Najdorf-Variante', 'Londoner System', 'Holländisch, Leningrader System', 'Giuoco Pianissimo'] },
  karpov: { white: ['e4', 'd4'], prefer: ['Spanisch, Geschlossen', 'Caro-Kann, Klassische Variante', 'Damenindische Verteidigung', 'Abgelehntes Damengambit, Orthodox', 'Nimzo-Indisch, Rubinstein'] },
};

function OpeningBook(Core) {
  const names = new Map();
  const next = new Map();
  for (const [name, sanLine] of OPENING_LINES) {
    const pos = Core.Position.fromFen(Core.START_FEN);
    const ucis = [];
    for (const san of sanLine.split(' ')) {
      const m = pos.moveFromSan(san);
      if (!m) { console.warn('Eröffnung fehlerhaft:', name, san); break; }
      const key = ucis.join(' ');
      const u = Core.moveToUci(m);
      if (!next.has(key)) next.set(key, new Map());
      const nm = next.get(key);
      if (!nm.has(u)) nm.set(u, new Set());
      nm.get(u).add(name);
      pos.make(m); ucis.push(u);
    }
    names.set(ucis.join(' '), name);
  }

  function nameFor(ucis) {
    for (let n = ucis.length; n > 0; n--) {
      const k = ucis.slice(0, n).join(' ');
      if (names.has(k)) return names.get(k);
    }
    return null;
  }
  function bookMove(ucis, repertoireKey) {
    const key = ucis.join(' ');
    const nm = next.get(key);
    if (!nm) return null;
    const rep = repertoireKey ? LEGEND_REPERTOIRE[repertoireKey] : null;
    const cands = [];
    for (const [u, lineNames] of nm) {
      let w = 1 + lineNames.size;
      if (rep) {
        for (const ln of lineNames) if (rep.prefer.includes(ln)) w += 12;
        if (ucis.length === 0) {
          const pos = Core.Position.fromFen(Core.START_FEN);
          const san = pos.toSan(pos.moveFromUci(u));
          w = rep.white.includes(san) ? 10 : 0;
        }
      }
      if (w > 0) cands.push([u, w]);
    }
    if (!cands.length) return null;
    let sum = cands.reduce((a, c) => a + c[1], 0), r = Math.random() * sum;
    for (const [u, w] of cands) { r -= w; if (r <= 0) return u; }
    return cands[0][0];
  }
  function isBook(prefixUcis, uci) {
    const nm = next.get(prefixUcis.join(' '));
    return !!(nm && nm.has(uci));
  }
  return { nameFor, bookMove, isBook };
}

/* ============================================================
   Sprüche & Sticheleien – Kommentator ist Benny.
   Platzhalter: {P} = Spieler, der gerade gezogen hat / betroffen ist
                {O} = Gegner, {B} = Bot-Name, {T} = Restzeit
   Eigene Sprüche einfach ergänzen!
   ============================================================ */
const COMMENTS = {
  startBot: [
    'Benny meint: {P}, heute gewinnst du. Vielleicht. Eher nicht. Aber vielleicht!',
    'Benny hat {B} extra für dich eingestellt, {P}. Kein Druck.',
    'Los geht\'s! Benny wettet einen Döner auf {B}.',
    'Tipp von Benny: Die Figuren dürfen auch nach vorne.',
    '{P} vs. {B}. Benny hat Popcorn geholt.',
  ],
  start2p: [
    'Brüderduell! Der Verlierer räumt die Spülmaschine aus.',
    'Benny vs. Maxi – das Rückspiel, auf das die Welt gewartet hat.',
    'Fair bleiben, Jungs. Keine Figuren verstecken.',
    'Benny sagt: Ich gewinne. Maxi sagt: Nein. Gleich wissen wir mehr.',
  ],
  startLegend: [
    '{P} gegen {B}. Benny hält das für mutig. Sehr mutig.',
    'Benny meint: Gegen {B} ist ein Remis schon ein Sieg, {P}.',
    'Legenden-Modus! {P}, bitte nicht weinen, wenn es schnell geht.',
  ],
  corrYourTurn: [
    '{O} hat gezogen. Du hast {T}, {P}. Benny würde sich beeilen.',
    'Post von {O}! {P}, du bist dran.',
    '{O} hat lange nachgedacht. Ob\'s was gebracht hat? Schau selbst, {P}.',
    'Neuer Zug von {O}. Benny hat schon eine Meinung, sagt aber nichts.',
  ],
  corrWaiting: [
    'Warten auf {O}. Benny vermutet: {O} fragt gerade heimlich eine Engine.',
    'Der Ball liegt bei {O}. Zeit für einen Snack.',
    '{O} ist dran. Benny tippt nervös mit dem Fuß.',
  ],
  blunder: [
    'Benny meint, der Zug war schlecht … aber naja.',
    '{P}, war das Absicht? Sag einfach ja.',
    'Benny hätte das nicht gespielt. Benny hätte gewonnen.',
    'Autsch. Benny schaut kurz weg.',
    '{O} bedankt sich herzlich für das Geschenk.',
    'Das war ein Patzer, {P}. Benny hat das gesehen. Benny sieht alles.',
    'Kurze Schweigeminute für {P}s Stellung.',
    'Hmm. Mutig. Falsch, aber mutig.',
  ],
  blunderBenny: [
    'Selbst Benny patzt mal. Selten. Sehr selten. Also jetzt halt.',
    'Benny hat das absichtlich gemacht. Um Maxi eine Chance zu geben. Ehrlich.',
    'Maxi, das ist dein Moment! Benny hat gerade gepatzt.',
  ],
  mistake: [
    'Nicht ganz optimal, {P}. Benny hätte was Besseres gefunden.',
    'Ungenau, {P}. Aber Benny hat schon Schlimmeres gesehen – meistens bei dir.',
    'Benny runzelt die Stirn.',
    'Da gab\'s was Besseres, {P}. Die Analyse wird es zeigen.',
  ],
  great: [
    'Okay {P}, das war stark. Benny ist kurz sprachlos. Kurz.',
    'Starker Zug! Hat dir das Benny beigebracht? Ja. Ja, hat er.',
    'Engine-Zug, {P}! Benny überprüft gleich, ob du schummelst.',
    'Sauber gespielt, {P}. Benny ist stolz. Ein bisschen.',
  ],
  botBlunder: [
    '{B} hat gerade gepatzt! {P}, zuschlagen!',
    'Da ist was für dich drin, {P}. Such mal genau!',
    '{B} schwächelt. Jetzt nicht nervös werden, {P}.',
  ],
  missedWin: [
    '{P}, da war gerade ein Gewinn drin. Benny hätte ihn gesehen.',
    'Chance verpasst, {P}. Benny sagt nichts. Benny denkt sich seinen Teil.',
  ],
  queenLost: [
    'Die Dame ist weg. Benny schweigt respektvoll.',
    'Ohne Dame, {P}? Tapfer.',
    'RIP Dame. Sie wurde nur {N} Züge alt.',
  ],
  check: [
    'Schach! {O}, das wird ungemütlich.',
    'Schach. Benny sitzt jetzt auf der Stuhlkante.',
  ],
  mateSoon: [
    'Benny riecht Matt. {O}, pass auf!',
    'Ich sag mal so: {O} hat Probleme.',
  ],
  promotion: [
    'Neue Dame! {P} geht shoppen.',
    'Umwandlung! Benny ist beeindruckt.',
  ],
  castle: [
    'Rochade – {P} bringt den König in Sicherheit. Vernünftig. Ungewohnt, aber vernünftig.',
  ],
  timeLow: [
    'Tick, tack, {P}. Die Uhr ist nicht dein Freund.',
    '{P}, Zeitnot! Benny wird nervös für dich.',
  ],
  longThink: [
    '{P} denkt nach … Benny holt sich solange einen Kaffee.',
    'Benny ist zwischendurch eingeschlafen. {P}, alles gut?',
    'Nimm dir Zeit, {P}. Nicht so viel, aber nimm sie dir.',
  ],
  winHuman: [
    '{P} gewinnt! Benny behauptet trotzdem, er hätte schneller gewonnen.',
    'Sieg für {P}! Benny ist stolz. Er gibt es nur nicht zu.',
    'Gewonnen! {P}, das wird beim nächsten Familienessen erwähnt.',
  ],
  winBot: [
    'Verloren. Benny hätte gewonnen. Wahrscheinlich. Vielleicht.',
    '{B} gewinnt. {P}, Revanche? Benny sagt: Revanche!',
    'Das war wohl nix, {P}. Ab in die Analyse!',
  ],
  win2pBenny: [
    'Benny gewinnt. Wie erwartet. Maxi, Revanche?',
    'Benny siegt! Die Spülmaschine wartet, Maxi.',
  ],
  win2pMaxi: [
    'Maxi schlägt Benny! Das wird beim nächsten Familienessen erwähnt.',
    'Maxi gewinnt! Benny prüft gerade, ob das Brett kaputt ist.',
  ],
  win2p: [
    '{P} gewinnt! Glückwunsch!',
  ],
  draw: [
    'Remis. Benny nennt das „taktischen Frieden“.',
    'Unentschieden. Keiner muss die Spülmaschine ausräumen. Schade.',
  ],
};

function Commentator() {
  let lastAt = 0;
  const used = {};
  function pick(kind) {
    const arr = COMMENTS[kind];
    if (!arr || !arr.length) return null;
    used[kind] = used[kind] || [];
    let choices = arr.map((_, i) => i).filter(i => !used[kind].includes(i));
    if (!choices.length) { used[kind] = []; choices = arr.map((_, i) => i); }
    const i = choices[Math.floor(Math.random() * choices.length)];
    used[kind].push(i);
    return arr[i];
  }
  function format(t, vars) {
    return t.replace(/\{(\w)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));
  }
  function say(kind, vars, opts) {
    opts = opts || {};
    const nowT = Date.now();
    if (!opts.force) {
      if (nowT - lastAt < 6000) return null;
      if (Math.random() > (opts.chance ?? 1)) return null;
    }
    const t = pick(kind);
    if (!t) return null;
    lastAt = nowT;
    return format(t, vars || {});
  }
  return { say };
}

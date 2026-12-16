/* Alle Waren und Rohstoffe. „ab“ = Forum-Stufe, ab der die Ware im Spiel vorkommt (für die Anzeige).
   art: rohstoff | zwischen | essen | bau | armee | luxus */

export const WAREN = {
  /* Essen */
  weizen:   { name: 'Weizen',      art: 'rohstoff', ab: 1 },
  mehl:     { name: 'Mehl',        art: 'zwischen', ab: 1 },
  brot:     { name: 'Brot',        art: 'essen',    ab: 1 },
  trauben:  { name: 'Trauben', einzahl: 'Traube',     art: 'rohstoff', ab: 3 },
  most:     { name: 'Most',        art: 'zwischen', ab: 3 },
  wein:     { name: 'Wein',        art: 'essen',    ab: 3 },
  oliven:   { name: 'Oliven', einzahl: 'Olive',      art: 'rohstoff', ab: 6 },
  oel:      { name: 'Olivenöl',    art: 'essen',    ab: 6 },
  /* Bauen */
  holz:     { name: 'Holz',        art: 'rohstoff', ab: 1 },
  bretter:  { name: 'Bretter', einzahl: 'Brett',     art: 'bau',      ab: 1 },
  stein:    { name: 'Stein',       art: 'rohstoff', ab: 1 },
  quader:   { name: 'Steinquader', art: 'bau',      ab: 3 },
  ton:      { name: 'Ton',         art: 'rohstoff', ab: 2 },
  ziegel:   { name: 'Ziegel',      art: 'bau',      ab: 2 },
  /* Armee */
  eisenerz: { name: 'Eisenerz',    art: 'rohstoff', ab: 4 },
  eisen:    { name: 'Eisen',       art: 'zwischen', ab: 4 },
  waffen:   { name: 'Waffen', einzahl: 'Waffe',      art: 'armee',    ab: 4 },
  bogen:    { name: 'Bogen',       art: 'armee',    ab: 4 },
  /* Geld (Belohnung für Aufträge, später Münzprägerei) */
  muenzen:  { name: 'Münzen', einzahl: 'Münze',      art: 'luxus',    ab: 1 },
  /* ab Forum 4 und später (Meilenstein 2+), hier schon angelegt */
  rinder:   { name: 'Rinder', einzahl: 'Rind',      art: 'rohstoff', ab: 5 },
  leder:    { name: 'Leder',       art: 'zwischen', ab: 5 },
  schilde:  { name: 'Schilde', einzahl: 'Schild',     art: 'armee',    ab: 5 },
  schafe:   { name: 'Schafe', einzahl: 'Schaf',      art: 'rohstoff', ab: 5 },
  wolle:    { name: 'Wolle',       art: 'zwischen', ab: 5 },
  stoff:    { name: 'Stoff',       art: 'zwischen', ab: 5 },
  toga:     { name: 'Toga',        art: 'luxus',    ab: 5 },
  pferde:   { name: 'Pferde', einzahl: 'Pferd',      art: 'armee',    ab: 6 },
  golderz:  { name: 'Golderz',     art: 'rohstoff', ab: 6 },
  gold:     { name: 'Gold',        art: 'zwischen', ab: 6 },
  /* Abschnitt 13 des Konzepts (15.12.2026): Werkzeug, Hafen, Luxus */
  werkzeug: { name: 'Werkzeug',    art: 'zwischen', ab: 4 },
  milch:    { name: 'Milch',       art: 'rohstoff', ab: 7 },
  kaese:    { name: 'Käse',        art: 'luxus',    ab: 7 },
  fisch:    { name: 'Fisch',       art: 'essen',    ab: 5 },
  garum:    { name: 'Garum',       art: 'luxus',    ab: 7 },
  duftoel:  { name: 'Duftöl',      art: 'luxus',    ab: 7 }
};

export const WAREN_IDS = Object.keys(WAREN);

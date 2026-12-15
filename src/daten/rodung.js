/* Land roden (KONZEPT 14.3): Zahlen. Die Regeln stehen in dorf/rodung.js, die Schnittstellen in doku/rodung.md.

   Je Rodung wird an einer Seite des Baufelds ein Streifen von RODUNG.streifen Kacheln Wald gerodet. Jede weitere
   Rodung (über alle Seiten gezählt) kostet mehr: Münzen = muenzenJe × Nummer, Werkzeug = werkzeugGrund +
   werkzeugJe × Nummer, höchstens werkzeugHoechstens. Die Arbeit dauert dauerTage Spieltage, das Holz kommt
   nach und nach ins Lager: holzJeKachel je gerodete Kachel (gerundet). */

export const RODUNG = {
  abForum: 4,
  streifen: 2,               // Kacheln je Rodung (der letzte Streifen an einer Seite kann schmaler sein)
  muenzenJe: 150,            // 150, 300, 450 …
  werkzeugGrund: 2,
  werkzeugJe: 2,             // 4, 6, 8, 10, 12, 12 …
  werkzeugHoechstens: 12,
  dauerTage: 1,
  holzJeKachel: 0.5          // Streifen 2 × 32 Kacheln → 32 Holz
};

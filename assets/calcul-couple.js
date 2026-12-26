// Projet : Aurya — Version V01-057
// Calcul du simulateur de couple. Tout est en centimes entiers, sans arrondi caché :
// part A + part B = total, et versements A + B = dépenses restant à payer en commun.
export function lireMontant(texte) {
  let t = String(texte ?? '').replace(/[\s\u00a0\u202f€]/g, '');
  if (t === '') return 0;
  if (t.includes(',')) t = t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 1.500 = mille cinq cents
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}

// revenus en centimes par mois ; depenses : { montant, annuel, payeur: 'commun' | 'a' | 'b' }
export function repartir(revenuA, revenuB, depenses) {
  const annee = qui => depenses.filter(d => !qui || d.payeur === qui).reduce((s, d) => s + d.montant * (d.annuel ? 1 : 12), 0);
  const total = Math.round(annee() / 12), payeA = Math.round(annee('a') / 12), payeB = Math.round(annee('b') / 12);
  const revenus = revenuA + revenuB;
  if (!(revenus > 0)) return null;
  const partA = Math.round(total * revenuA / revenus), partB = total - partA;
  return {
    total, pourcentA: revenuA / revenus * 100, pourcentB: revenuB / revenus * 100, partA, partB,
    resteA: revenuA - partA, resteB: revenuB - partB,
    moitieA: Math.round(total / 2), moitieB: total - Math.round(total / 2),
    versementA: partA - payeA, versementB: partB - payeB, commun: total - payeA - payeB
  };
}

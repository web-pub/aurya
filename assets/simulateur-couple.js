// Projet : Aurya — Version V01-054
// Simulateur de répartition des dépenses du couple. Rien n'est envoyé ni enregistré.
import { lireMontant, repartir } from './calcul-couple.js';
import { esc } from './blog-rendu.js';

const $ = id => document.getElementById(id);
const euros = c => (c / 100).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\u00a0€';
const pct = n => n.toLocaleString('fr-BE', { maximumFractionDigits: 1 }) + '\u00a0%';
const prenom = (id, defaut) => $(id).value.trim() || defaut;
let n = 0, dernierTexte = '';

function ajouter(nom = '', annuel = false) {
  n += 1;
  const l = document.createElement('div');
  l.className = 'sim-ligne';
  l.innerHTML = `<div class="field"><label for="d-nom-${n}">Dépense</label><input id="d-nom-${n}" data-nom maxlength="60" value="${esc(nom)}"></div>
    <div class="field"><label for="d-mt-${n}">Montant (€)</label><input id="d-mt-${n}" data-montant inputmode="decimal" autocomplete="off" placeholder="0"></div>
    <div class="field"><label for="d-fr-${n}">Fréquence</label><select id="d-fr-${n}" data-frequence><option value="m">Par mois</option><option value="a"${annuel ? ' selected' : ''}>Par an</option></select></div>
    <div class="field"><label for="d-qui-${n}">Payée par</label><select id="d-qui-${n}" data-payeur><option value="commun">Commun</option><option value="a"></option><option value="b"></option></select></div>
    <button type="button" class="icon-btn" data-retirer aria-label="Retirer cette dépense"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  $('sim-lignes').append(l);
  return l;
}

function calculer() {
  const A = prenom('prenom-a', 'Personne 1'), B = prenom('prenom-b', 'Personne 2');
  document.querySelectorAll('[data-payeur] option[value="a"]').forEach(o => { o.textContent = A; });
  document.querySelectorAll('[data-payeur] option[value="b"]').forEach(o => { o.textContent = B; });
  let faux = false;
  const lire = el => { const m = lireMontant(el.value); const ko = Number.isNaN(m); el.setAttribute('aria-invalid', ko); faux ||= ko; return m; };
  const ra = lire($('revenu-a')), rb = lire($('revenu-b'));
  const dep = [...document.querySelectorAll('.sim-ligne')].map(l => ({ montant: lire(l.querySelector('[data-montant]')), annuel: l.querySelector('[data-frequence]').value === 'a', payeur: l.querySelector('[data-payeur]').value }));
  const r = faux ? null : repartir(ra, rb, dep);
  const pret = r && r.total > 0;
  $('sim-attente').hidden = pret; $('sim-resultat').hidden = !pret;
  if (!pret) {
    $('sim-attente').textContent = faux ? 'Un montant n\'est pas lisible. Écrivez par exemple 1500 ou 1500,50.' : 'Indiquez au moins un revenu et une dépense : le résultat apparaît ici.';
    return;
  }
  const versement = v => v > 0 ? `verse ${euros(v)} sur le compte commun` : v < 0 ? `a déjà payé ${euros(-v)} de trop, à récupérer` : 'n\'a rien à verser';
  const colonne = (nom, p, part, moitie, reste, v) => `<div class="card sim-part"><h3 class="display">${esc(nom)}</h3><p class="sim-montant">${euros(part)}</p><p class="muted">par mois, soit ${pct(p)} des dépenses</p>
    <dl><div><dt>Il lui reste</dt><dd>${euros(reste)}</dd></div><div><dt>Avec un partage 50/50</dt><dd>${euros(moitie)}</dd></div></dl><p class="sim-versement">${esc(nom)} ${versement(v)}.</p></div>`;
  $('sim-resultat').innerHTML = `<p>Dépenses communes : <strong>${euros(r.total)} par mois</strong>. Chacun y consacre <strong>${pct(r.total / (ra + rb) * 100)}</strong> de son revenu.</p>
    <div class="sim-barre" role="img" aria-label="${esc(A)} ${pct(r.pourcentA)}, ${esc(B)} ${pct(r.pourcentB)}"><span></span></div>
    <div class="sim-parts">${colonne(A, r.pourcentA, r.partA, r.moitieA, r.resteA, r.versementA)}${colonne(B, r.pourcentB, r.partB, r.moitieB, r.resteB, r.versementB)}</div>
    ${r.total > ra + rb ? '<p class="compte-info erreur">Vos dépenses communes dépassent vos revenus.</p>' : ''}
    <button type="button" class="btn btn-ghost" id="sim-copier">Copier le résultat</button>`;
  $('sim-resultat').querySelector('.sim-barre span').style.width = r.pourcentA + '%';
  dernierTexte = `Dépenses communes : ${euros(r.total)} par mois\n${A} : ${euros(r.partA)} (${pct(r.pourcentA)}), ${versement(r.versementA)}\n${B} : ${euros(r.partB)} (${pct(r.pourcentB)}), ${versement(r.versementB)}`;
}

['Loyer ou crédit', 'Énergie et eau', 'Courses'].forEach(x => ajouter(x));
ajouter('Assurance habitation', true);
calculer();
const form = $('simulateur');
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('input', calculer);
form.addEventListener('change', calculer);
$('sim-ajouter').addEventListener('click', () => { const l = ajouter(); calculer(); l.querySelector('[data-nom]').focus(); });
form.addEventListener('click', e => { const b = e.target.closest('[data-retirer]'); if (b) { b.closest('.sim-ligne').remove(); calculer(); } });
$('sim-resultat').addEventListener('click', async e => {
  if (e.target.id !== 'sim-copier') return;
  try { await navigator.clipboard.writeText(dernierTexte); e.target.textContent = 'Résultat copié'; } catch { e.target.textContent = 'Copie impossible sur cet appareil'; }
});

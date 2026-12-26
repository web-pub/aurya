// ===================================================================
// Projet : Aurya — Version V01-058
// Onglet « Blog » de l'administration (règle fixe d'Hélène, ne pas retirer).
// Deux sous-onglets : « Blog public » (visible sans connexion) et « Infos
// membres » (réservé aux membres connectés). Les pages publiques sont refaites
// par la tâche GitHub « Publication du blog » (dimanche 18 h 05, mercredi 17 h 35 et chaque matin).
// ===================================================================
import { esc, slugValide, THEMES, TITRE_MAX, META_MAX, imageSure, texteGoogleBusiness } from './blog-rendu.js';
import { ARTICLES_DEPART } from './nouveaux-articles.js';

let db, racine, zone, articles = null, infos = null, onglet = 'public', message = '';
const JOUR = 86400000;

// Dates affichées et saisies en heure de Bruxelles, quel que soit l'appareil.
function versChamp(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
function depuisChamp(v) {
  const cible = Date.parse(v + ':00Z');
  let t = cible;
  for (let i = 0; i < 2; i++) t -= Date.parse(versChamp(new Date(t)) + ':00Z') - cible;
  return new Date(t);
}
const dateLisible = d => new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
const jourSemaine = d => new Intl.DateTimeFormat('en', { timeZone: 'Europe/Brussels', weekday: 'short' }).format(d);
const enLigne = a => !a.brouillon && a.date <= new Date();
const echec = (quoi, e) => alert(`${quoi} (${e.code || 'erreur'}).`);
const q = s => zone.querySelector(s);

window.auryaBlogAdmin = async (el, base) => {
  db = base; racine = el;
  try {
    if (!articles) {
      const s = await db.collection('articles_blog').get();
      const l = []; s.forEach(d => { const a = d.data(); l.push({ ...a, id: d.id, date: a.datePublication?.toDate?.() || new Date(0) }); });
      articles = l;
    }
    if (!infos) {
      const s = await db.collection('infos_membres').get();
      const l = []; s.forEach(d => { const x = d.data(); l.push({ ...x, id: d.id, date: x.date?.toDate?.() || new Date(0) }); });
      infos = l;
    }
    cadre();
  } catch (e) { racine.innerHTML = '<div class="card"><p class="muted">Lecture impossible. Rechargez la page.</p></div>'; console.error(e); }
};

function cadre() {
  racine.innerHTML = `<div class="blog-sous-onglets">
    <button class="btn ${onglet === 'public' ? 'btn-primary' : 'btn-ghost'} blog-petit" data-sous="public">Blog public</button>
    <button class="btn ${onglet === 'infos' ? 'btn-primary' : 'btn-ghost'} blog-petit" data-sous="infos">Infos membres</button></div><div data-zone></div>`;
  zone = racine.querySelector('[data-zone]');
  racine.querySelectorAll('[data-sous]').forEach(b => b.addEventListener('click', () => { onglet = b.dataset.sous; message = ''; cadre(); }));
  onglet === 'public' ? listeArticles() : listeInfos();
}

// ---------------------------------------------------------------- Blog public
function alerteStock() {
  const alerte = (nom, jours, f) => {
    const dernier = Math.max(0, ...articles.filter(a => !a.brouillon && f(a)).map(a => +a.date));
    if (dernier > Date.now() + jours * JOUR) return '';
    return `<p style="margin:0 0 4px;"><strong>${nom} :</strong> <span class="muted">${dernier > Date.now() ? 'le dernier article programmé paraît le ' + dateLisible(new Date(dernier)) + '.' : 'aucun article n\'est programmé.'}</span></p>`;
  };
  const t = alerte('Articles généraux', 28, a => a.theme !== 'enfants') + alerte('Rubrique Enfants', 28, a => a.theme === 'enfants');
  return t && `<div class="card dashed"><p style="margin:0 0 6px;"><strong>Bientôt plus d'articles.</strong> Pensez à en programmer.</p>${t}</div>`;
}

function listeArticles() {
  const tries = [...articles].sort((x, y) => y.date - x.date);
  const paru = tries.find(enLigne);
  const manquants = ARTICLES_DEPART.filter(d => !articles.some(a => a.id === d.id));
  zone.innerHTML = `${message ? `<p class="compte-info ok" role="status">${esc(message)}</p>` : ''}${alerteStock()}
  <div class="between" style="margin-bottom:12px;"><p class="muted" style="font-size:14px;margin:0;flex:1;">Articles généraux : dimanche à 18 h. Enfants : premier mercredi du mois à 17 h 30. La mise en ligne est automatique, dans l'heure qui suit. Pour un autre jour, elle se fait le lendemain matin.</p>
    <div class="blog-actions">${manquants.length ? `<button class="btn btn-ghost" id="b-depart">Ajouter les ${manquants.length} articles préparés</button>` : ''}<button class="btn btn-primary" id="b-nouveau">Nouvel article</button></div></div>
  <div class="card">${tries.length ? `<table class="blog-table"><thead><tr><th>Titre</th><th>Statut</th><th>Mise en ligne</th><th></th></tr></thead><tbody>${tries.map(a => `<tr>
    <td><strong>${esc(a.titre)}</strong><br><span class="muted" style="font-size:12px;">${esc(THEMES[a.theme] || '')}</span></td>
    <td><span class="blog-etat ${a.brouillon ? 'brouillon' : enLigne(a) ? 'enligne' : 'programme'}">${a.brouillon ? 'Brouillon' : enLigne(a) ? 'En ligne' : 'Programmé'}</span></td>
    <td>${dateLisible(a.date)}</td>
    <td><div class="blog-actions"><button class="btn btn-ghost" data-modifier="${esc(a.id)}">Modifier</button>
      <button class="btn btn-ghost" data-bascule="${esc(a.id)}">${a.brouillon ? 'Programmer' : 'Repasser en brouillon'}</button>
      ${enLigne(a) ? `<a class="btn btn-ghost" href="blog/${esc(a.id)}.html" target="_blank" rel="noopener">Voir</a>` : ''}
      <button class="btn btn-ghost" data-supprimer="${esc(a.id)}">Supprimer</button></div></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="margin:0;">Aucun article pour le moment.</p>'}</div>
  ${paru ? `<div class="card"><h3 class="display" style="font-size:16px;margin-bottom:8px;">Publication Google Business</h3>
    <textarea class="blog-champ" id="gb-texte" rows="6" readonly>${esc(texteGoogleBusiness(paru))}</textarea>
    <div class="blog-actions" style="margin-top:8px;"><button class="btn btn-ghost" id="gb-copier">Copier le texte</button><a class="btn btn-ghost" href="https://business.google.com/locations" target="_blank" rel="noopener">Ouvrir Google Business</a></div></div>` : ''}`;
  message = '';
  q('#b-nouveau').onclick = () => editer(null);
  if (q('#b-depart')) q('#b-depart').onclick = () => ajouterDepart(manquants);
  if (q('#gb-copier')) q('#gb-copier').onclick = async ev => { q('#gb-texte').select(); try { await navigator.clipboard.writeText(q('#gb-texte').value); ev.target.textContent = 'Texte copié'; } catch { /* texte sélectionné, à copier à la main */ } };
  const surClic = (attr, f) => zone.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => f(articles.find(a => a.id === b.dataset[attr]))));
  surClic('modifier', editer); surClic('bascule', basculer); surClic('supprimer', supprimer);
}

// L'index et l'article partent ensemble : la publication ne peut pas en oublier un.
async function ecrire(id, donnees) {
  const lot = db.batch();
  if (donnees) lot.set(db.collection('articles_blog').doc(id), donnees); else lot.delete(db.collection('articles_blog').doc(id));
  const ids = articles.map(a => a.id).filter(x => x !== id); if (donnees) ids.push(id);
  lot.set(db.collection('articles_blog_index').doc('ids'), { ids, maj: new Date() });
  await lot.commit();
  articles = articles.filter(a => a.id !== id);
  if (donnees) articles.push({ ...donnees, id, date: donnees.datePublication });
}
const versDonnees = a => ({ titre: a.titre, titreSeo: a.titreSeo || '', description: a.description || '', enBref: a.enBref, theme: a.theme, contenu: a.contenu, image: a.image || '', imageAlt: a.imageAlt || '', motsCles: a.motsCles || '', datePublication: a.date, brouillon: !!a.brouillon });

async function ajouterDepart(liste) {
  try { for (const a of liste) await ecrire(a.id, versDonnees({ ...a, date: depuisChamp(a.date), brouillon: !a.enLigne && depuisChamp(a.date) <= new Date() })); message = 'Articles ajoutés et programmés à leur date. Ils paraîtront seuls. Pour en retenir un, touchez « Repasser en brouillon ».'; }
  catch (e) { echec('Ajout refusé', e); }
  listeArticles();
}
async function basculer(a) {
  if (!a.brouillon && !confirm('Repasser cet article en brouillon ? S\'il est en ligne, sa page sera retirée au prochain passage.')) return;
  if (a.brouillon && a.date <= new Date() && !confirm('La date de cet article est déjà passée : il sera en ligne au prochain passage. Continuer ?')) return;
  try { await ecrire(a.id, versDonnees({ ...a, brouillon: !a.brouillon })); } catch (e) { echec('Modification refusée', e); }
  listeArticles();
}
async function supprimer(a) {
  if (!confirm(`Supprimer définitivement l'article « ${a.titre} » ?`)) return;
  try { await ecrire(a.id, null); } catch (e) { echec('Suppression refusée', e); }
  listeArticles();
}

// Horaires fixés par Hélène (24/12/2026), heure belge :
// articles généraux chaque dimanche à 18 h (premier dimanche libre) ; rubrique Enfants
// le 1er mercredi du mois à 17 h 30.
function prochaineDate(theme) {
  const enfants = theme === 'enfants', jour = d => versChamp(d).slice(0, 10);
  const pris = new Set(articles.filter(a => (a.theme === 'enfants') === enfants).map(a => jour(a.date)));
  const convient = x => !pris.has(jour(x)) && (enfants ? jourSemaine(x) === 'Wed' && +jour(x).slice(8) <= 7 : jourSemaine(x) === 'Sun');
  let d = new Date(Date.now() + JOUR);
  while (!convient(d)) d = new Date(+d + JOUR);
  return depuisChamp(jour(d) + (enfants ? 'T17:30' : 'T18:00'));
}
function identifiant(titre) {
  const s = titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-').slice(0, 65).replace(/^-+|-+$/g, '') || 'article';
  let id = s, n = 2; while (articles.some(a => a.id === id)) id = `${s}-${n++}`;
  return id;
}

function editer(art) {
  const a = art || { titre: '', theme: 'budget', enBref: '', contenu: '', brouillon: true, date: prochaineDate('budget') };
  const champ = (id, nom, v, max) => `<div class="field"><label for="ba-${id}">${nom}${max ? ` (${max} caractères maximum) <span class="blog-compteur" data-compte="${id}" data-max="${max}"></span>` : ''}</label>`;
  zone.innerHTML = `<button class="btn btn-ghost blog-petit" id="b-retour">Retour à la liste</button>
  <div class="card" style="margin-top:12px;display:grid;gap:12px;">
    <h3 class="display" style="font-size:17px;">${art ? 'Modifier l\'article' : 'Nouvel article'}</h3>
    ${champ('titre', 'Titre')}<input class="blog-champ" id="ba-titre" value="${esc(a.titre)}"></div>
    ${champ('titreSeo', 'Titre pour Google', 0, TITRE_MAX)}<input class="blog-champ" id="ba-titreSeo" value="${esc(a.titreSeo)}"></div>
    ${champ('description', 'Description pour Google', 0, META_MAX)}<textarea class="blog-champ" id="ba-description" rows="2">${esc(a.description)}</textarea></div>
    ${champ('enBref', 'Introduction')}<textarea class="blog-champ" id="ba-enBref" rows="3">${esc(a.enBref)}</textarea></div>
    ${champ('date', 'Mise en ligne (heure belge)')}<input class="blog-champ" id="ba-date" type="datetime-local" value="${versChamp(a.date)}"></div>
    ${champ('theme', 'Thème')}<select class="blog-champ" id="ba-theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}"${k === a.theme ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
    ${art ? '' : `${champ('adresse', 'Adresse de la page (facultatif, ex. budget-mensuel-2027)')}<input class="blog-champ" id="ba-adresse" autocapitalize="none"></div>`}
    ${champ('motsCles', 'Mots-clés, séparés par des virgules')}<input class="blog-champ" id="ba-motsCles" value="${esc(a.motsCles)}"></div>
    ${champ('image', 'Photo (ex. assets/blog/budget-mensuel-2027-aurya.webp)')}<input class="blog-champ" id="ba-image" autocapitalize="none" value="${esc(a.image)}"></div>
    ${champ('imageAlt', 'Description de la photo, pour les personnes malvoyantes')}<input class="blog-champ" id="ba-imageAlt" value="${esc(a.imageAlt)}"></div>
    ${champ('contenu', 'Texte. Une ligne vide sépare deux paragraphes, « ## » fait un intertitre, « - » une liste, **deux étoiles** du gras, « | a | b | » un tableau')}<textarea class="blog-champ" id="ba-contenu" rows="20">${esc(a.contenu)}</textarea></div>
    <p class="compte-info erreur" id="ba-info" role="status" hidden></p>
    <div class="blog-actions"><button class="btn btn-primary" data-enregistrer="non">${art && !art.brouillon ? 'Enregistrer' : 'Programmer'}</button><button class="btn btn-ghost" data-enregistrer="oui">Garder en brouillon</button></div>
  </div>`;
  zone.querySelectorAll('[data-compte]').forEach(c => { const el = q('#ba-' + c.dataset.compte), max = +c.dataset.max; const maj = () => { c.textContent = `${el.value.length} / ${max}`; c.classList.toggle('trop', el.value.length > max); }; el.addEventListener('input', maj); maj(); });
  if (!art) q('#ba-theme').addEventListener('change', e => { q('#ba-date').value = versChamp(prochaineDate(e.target.value)); });
  q('#b-retour').onclick = listeArticles;
  zone.querySelectorAll('[data-enregistrer]').forEach(b => b.addEventListener('click', () => enregistrer(art, b.dataset.enregistrer === 'oui')));
}

async function enregistrer(art, brouillon) {
  const v = k => q('#ba-' + k).value.trim();
  const manque = [];
  if (!v('titre')) manque.push('le titre est vide');
  if (!v('enBref')) manque.push('l\'introduction est vide');
  if (!v('contenu')) manque.push('le texte est vide');
  if (!v('date')) manque.push('la date est vide');
  if (v('titreSeo').length > TITRE_MAX) manque.push('le titre pour Google est trop long');
  if (v('description').length > META_MAX) manque.push('la description est trop longue');
  if (v('image') && !imageSure(v('image'))) manque.push('la photo doit être du type assets/blog/nom.webp');
  if (v('image') && !v('imageAlt')) manque.push('la description de la photo est vide');
  const info = t => { q('#ba-info').textContent = t; q('#ba-info').hidden = false; };
  if (manque.length) return info('À corriger : ' + manque.join(', ') + '.');
  const id = art ? art.id : identifiant(v('adresse') || v('titre'));
  if (!slugValide(id)) return info('Ce titre ne donne pas une adresse de page valable.');
  const d = { brouillon, date: depuisChamp(v('date')) };
  for (const k of ['titre', 'titreSeo', 'description', 'enBref', 'theme', 'contenu', 'image', 'imageAlt', 'motsCles']) d[k] = v(k);
  try { await ecrire(id, versDonnees(d)); message = brouillon ? 'Brouillon enregistré.' : 'Article enregistré.'; listeArticles(); }
  catch (e) { info('Enregistrement refusé (' + (e.code || 'erreur') + ').'); }
}

// ---------------------------------------------------------------- Infos membres
function listeInfos() {
  const l = [...infos].sort((x, y) => y.date - x.date);
  zone.innerHTML = `<div class="between" style="margin-bottom:12px;"><p class="muted" style="font-size:14px;margin:0;flex:1;">Visible par les membres connectés seulement.</p><button class="btn btn-primary blog-petit" id="i-nouveau">Nouvelle info</button></div>
  ${l.length ? l.map(x => `<div class="card"><p class="article-serie">${dateLisible(x.date)}</p><h3 class="display" style="font-size:16px;margin:6px 0;">${esc(x.titre)}</h3><p class="muted" style="font-size:14px;white-space:pre-line;">${esc(x.texte)}</p>
    <div class="blog-actions"><button class="btn btn-ghost" data-imod="${esc(x.id)}">Modifier</button><button class="btn btn-ghost" data-isup="${esc(x.id)}">Supprimer</button></div></div>`).join('') : '<div class="card"><p class="muted" style="margin:0;">Aucune info pour le moment.</p></div>'}`;
  q('#i-nouveau').onclick = () => editerInfo(null);
  zone.querySelectorAll('[data-imod]').forEach(b => b.addEventListener('click', () => editerInfo(infos.find(x => x.id === b.dataset.imod))));
  zone.querySelectorAll('[data-isup]').forEach(b => b.addEventListener('click', async () => {
    const x = infos.find(i => i.id === b.dataset.isup);
    if (!confirm(`Supprimer définitivement l'info « ${x.titre} » ?`)) return;
    try { await db.collection('infos_membres').doc(x.id).delete(); infos = infos.filter(i => i !== x); listeInfos(); } catch (e) { echec('Suppression refusée', e); }
  }));
}
function editerInfo(x) {
  zone.innerHTML = `<button class="btn btn-ghost blog-petit" id="i-retour">Retour à la liste</button><div class="card" style="margin-top:12px;display:grid;gap:12px;">
    <div class="field"><label for="in-titre">Titre</label><input class="blog-champ" id="in-titre" maxlength="200" value="${esc(x?.titre)}"></div>
    <div class="field"><label for="in-texte">Texte</label><textarea class="blog-champ" id="in-texte" rows="10" maxlength="20000">${esc(x?.texte)}</textarea></div>
    <p class="compte-info erreur" id="in-info" role="status" hidden></p><div><button class="btn btn-primary" id="i-ok">Publier</button></div></div>`;
  q('#i-retour').onclick = listeInfos;
  q('#i-ok').onclick = async () => {
    const titre = q('#in-titre').value.trim(), texte = q('#in-texte').value.trim(), info = t => { q('#in-info').textContent = t; q('#in-info').hidden = false; };
    if (!titre || !texte) return info('Complétez le titre et le texte.');
    const d = { titre, texte, date: x ? x.date : new Date() };
    const ref = x ? db.collection('infos_membres').doc(x.id) : db.collection('infos_membres').doc();
    try { await ref.set(d); infos = infos.filter(i => i !== x); infos.push({ ...d, id: ref.id }); listeInfos(); } catch (e) { info('Enregistrement refusé (' + (e.code || 'erreur') + ').'); }
  };
}

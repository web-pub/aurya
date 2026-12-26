// ==========================================================================
// Projet : Aurya — Version V01-058
// Mise en forme des articles du blog. Module partagé : navigateur (onglet Blog
// de l'administration) et script GitHub qui fabrique les pages (scripts/).
// Tout texte venant de la base est échappé. Seuls les liens internes écrits
// [texte](page.html) ou [texte](blog/slug.html) deviennent des liens.
// Pour changer de domaine : modifier SITE ici, puis relancer la publication.
// ==========================================================================
export const SITE = 'https://web-pub.github.io/aurya/';

export const THEMES = {
  budget: 'Mon budget',
  premiers: 'Mes premiers budgets',
  famille: 'L\'argent en famille',
  achat: 'Pouvoir d\'achat',
  monde: 'Le budget dans le monde',
  conseils: 'Conseils pratiques',
  epargne: 'Épargne et projets',
  plaisir: 'Profiter de la vie',
  mobilite: 'Mobilité et quotidien',
  logement: 'Logement et énergie',
  dettes: 'Crédits et dettes',
  revenus: 'Salaires et revenus en Belgique',
  fiscalite: 'Impôts et papiers en Belgique',
  aurya: 'Utiliser Aurya',
  enfants: 'Mes premiers euros'
};

export function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Identifiant d'article = nom de la page : minuscules, chiffres, tirets.
export function slugValide(s) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(s || '')) && String(s).length <= 80;
}

// Photo : un fichier WebP du site, dans assets/blog/
export function imageSure(u) { return /^assets\/blog\/[a-z0-9-]+\.webp$/.test(String(u || '')) ? String(u) : ''; }

export function dateFr(d) {
  if (!(d instanceof Date) || isNaN(d)) return '';
  return new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

function liens(t) {
  return t.replace(/ ([:?!»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;').replace(/\*\*([^*\n]{1,200})\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]\n]{1,120})\]\(((?:blog\/)?[a-z0-9-]+\.html(?:#[a-z0-9-]+)?)\)/g, '<a href="$2">$1</a>')
    .replace(/\[([^\]\n]{1,200})\]\((https:\/\/[a-z0-9.-]+\/(?:[A-Za-z0-9\/._-]|%[0-9A-F]{2})*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(\d) (\d{3})(?!\d)/g, '$1&#8239;$2').replace(/(\d) ([€%])/g, '$1&nbsp;$2');
}
const ligne = t => liens(esc(t));

// RÈGLES FIXES D'HÉLÈNE (en dur) : titre de page de 60 caractères au plus,
// méta-description de 155 au plus. Au-delà, coupure au dernier mot entier.
export const META_MAX = 155;
export const TITRE_MAX = 60;
function couper(t, max) {
  if (t.length <= max) return t;
  const c = t.slice(0, max - 1), d = c.lastIndexOf(' ');
  return (d > max / 2 ? c.slice(0, d) : c).replace(/[\s,;:.!?…-]+$/, '') + '…';
}
const net = t => String(t || '').replace(/\s+/g, ' ').trim();
export const metaDescription = t => couper(net(t), META_MAX);
export function titrePage(a) {
  const t = net(a.titreSeo || a.titre);
  return t.length + 8 <= TITRE_MAX ? t + ' | Aurya' : couper(t, TITRE_MAX);
}

// Texte : paragraphes séparés par une ligne vide. « ## » intertitre, « - » liste,
// « 1. » liste numérotée, **gras**.
export function corpsHtml(contenu) {
  return String(contenu || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    if (b.startsWith('## ')) return `<h2>${ligne(b.slice(3).trim())}</h2>`;
    const l = b.split('\n').map(x => x.trim());
    if (l.every(x => x.startsWith('- '))) return `<ul>${l.map(x => `<li>${ligne(x.slice(2))}</li>`).join('')}</ul>`;
    if (l.every(x => /^\d+\. /.test(x))) return `<ol>${l.map(x => `<li>${ligne(x.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
    // Tableau « | a | b | » : 1re ligne = titres, 2e ligne = alignement (---: à droite)
    if (l.length > 2 && l.every(x => x.startsWith('|') && x.endsWith('|')) && /^\|[\s:|-]+\|$/.test(l[1])) {
      const cel = x => x.slice(1, -1).split('|').map(c => c.trim()), al = cel(l[1]).map(c => c.endsWith(':') ? ' class="droite"' : '');
      return `<div class="table-article"><table><thead><tr>${cel(l[0]).map((c, i) => `<th scope="col"${al[i]}>${ligne(c)}</th>`).join('')}</tr></thead><tbody>${l.slice(2).map(r => `<tr>${cel(r).map((c, i) => `<td${al[i]}>${ligne(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    return `<p>${l.map(ligne).join('<br>')}</p>`;
  }).join('\n');
}

export function nbMots(c) { return String(c || '').split(/\s+/).filter(Boolean).length; }

export function voisins(a, tous) {
  return tous.filter(o => o.id !== a.id)
    .sort((x, y) => (y.theme === a.theme) - (x.theme === a.theme) || Math.abs(x.date - a.date) - Math.abs(y.date - a.date)).slice(0, 3);
}

export function articleHtml(a, autres = []) {
  const minutes = Math.max(2, Math.round(nbMots(a.contenu) / 220));
  return `<article class="card article">
  <p class="article-serie">${esc(THEMES[a.theme] || 'Blog')}</p>
  <h1 class="display">${ligne(a.titre)}</h1>
  <p class="article-meta">Par <a href="histoire.html">Hélène Laruelle</a> · <time datetime="${a.date.toISOString()}">${esc(dateFr(a.date))}</time> · ${minutes} min de lecture</p>
  ${imageSure(a.image) ? `<figure class="article-photo"><img src="${imageSure(a.image)}" width="1200" height="630" alt="${esc(a.imageAlt)}"></figure>` : ''}<p class="article-chapo">${ligne(a.enBref)}</p>
${corpsHtml(a.contenu)}
  <p class="article-avert">Les informations et conseils proposés par Aurya ont un caractère informatif et pédagogique. Ils ne constituent pas une consultation financière, comptable, fiscale ou juridique réglementée et ne garantissent aucun résultat. Chaque situation étant différente, il appartient au lecteur d'apprécier la pertinence des conseils au regard de sa situation personnelle et, si nécessaire, de consulter un professionnel compétent. La responsabilité de l'auteure ne peut être engagée du seul fait de l'application de ces conseils, dans les limites prévues par la législation applicable.${a.theme === 'enfants' ? ' Si tu es mineur, parle de tes décisions financières avec un parent, un représentant légal ou un adulte de confiance.' : ''}</p>
</article>
<div class="card article-appel">
  <p>${a.theme === 'enfants' ? 'Envie de suivre ton budget ? Ton compte Aurya est possible dès 16 ans, avec l\'accord d\'un parent.' : 'Envie de faire le point sur votre budget ?'}</p>
  <a href="connexion.html#creer-compte" class="btn btn-primary">Créer mon compte</a>
  <a href="simulateur-couple.html" class="btn btn-ghost">Simulateur couple</a>
  <a href="reservation.html" class="btn btn-ghost">Réserver un rendez-vous</a>
</div>${autres.length ? `
<section aria-labelledby="titre-suite"><h2 class="display article-suite-titre" id="titre-suite">À lire aussi</h2>
${autres.map(o => `<a class="card article-carte" href="blog/${o.id}.html"><h3 class="display">${ligne(o.titre)}</h3></a>`).join('\n')}
</section>` : ''}`;
}

export function carteHtml(a) {
  return `<a class="card relief article-carte${imageSure(a.image) ? ' avec-photo' : ''}" href="blog/${a.id}.html">
  ${imageSure(a.image) ? `<img src="${imageSure(a.image)}" width="1200" height="630" alt="" loading="lazy"><div>` : '<div>'}
  <p class="article-serie">${esc(THEMES[a.theme] || 'Blog')} · <time datetime="${a.date.toISOString()}">${esc(dateFr(a.date))}</time></p>
  <h2 class="display">${ligne(a.titre)}</h2>
  <p>${ligne(a.enBref)}</p>
</div></a>`;
}

export function ldArticle(a) {
  const url = SITE + 'blog/' + a.id + '.html';
  return {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.titre,
    description: metaDescription(a.description || a.enBref),
    datePublished: a.date.toISOString(), dateModified: a.date.toISOString(), inLanguage: 'fr-BE',
    mainEntityOfPage: url, url, image: SITE + (imageSure(a.image) || 'assets/og-aurya.png'),
    keywords: a.motsCles || undefined,
    author: { '@type': 'Person', name: 'Hélène Laruelle', url: SITE + 'histoire.html' },
    publisher: { '@type': 'Organization', name: 'Aurya', logo: { '@type': 'ImageObject', url: SITE + 'assets/logo-wordmark.png' } }
  };
}

export function texteGoogleBusiness(a) {
  return `${a.titre}\n\n${a.enBref || a.description || ''}\n\nÀ lire sur le blog d'Aurya : ${SITE}blog/${a.id}.html`.slice(0, 1500);
}

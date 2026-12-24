// ===================================================================
// Projet : Aurya — Version V01-039
// Publication du blog, lancée par .github/workflows/blog-publier.yml.
// 1. Lit dans Firestore les articles parus (lecture publique, sans clé secrète :
//    la règle refuse un brouillon ou un article à venir).
// 2. Fabrique blog/<id>.html, la liste de blog.html, blog/articles.json,
//    blog/flux.xml (RSS) et sitemap.xml.
// 3. Signale les nouvelles pages à IndexNow (Bing et autres).
// Tests : BLOG_SOURCE_JSON = fichier local au lieu de Firestore, sans envoi.
// ===================================================================
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { SITE, esc, slugValide, titrePage, metaDescription, articleHtml, carteHtml, imageSure, ldArticle, voisins } from '../assets/blog-rendu.js';

const BASE = 'https://firestore.googleapis.com/v1/projects/aurya-hla/databases/(default)/documents/';
const SOURCE = process.env.BLOG_SOURCE_JSON;

const lire = async (f, defaut = '') => { try { return await readFile(f, 'utf8'); } catch { return defaut; } };
async function ecrire(f, contenu) { if (contenu !== await lire(f, null)) { await writeFile(f, contenu); console.log('Mis à jour : ' + f); } }
const champ = c => !c ? undefined : 'arrayValue' in c ? (c.arrayValue.values || []).map(champ) : (c.stringValue ?? c.timestampValue ?? c.booleanValue);

async function articlesParus() {
  if (SOURCE) return JSON.parse(await readFile(SOURCE, 'utf8')).filter(a => !a.brouillon).map(a => ({ ...a, date: new Date(a.datePublication) })).filter(a => a.date <= new Date());
  const ri = await fetch(BASE + 'articles_blog_index/ids');
  if (ri.status === 404) return [];
  if (!ri.ok) throw new Error('Liste des articles illisible : HTTP ' + ri.status);
  const ids = champ((await ri.json()).fields?.ids) || [];
  const out = [];
  for (const id of new Set(ids.filter(slugValide))) {
    const r = await fetch(BASE + 'articles_blog/' + id);
    if (r.status === 403 || r.status === 404) continue; // brouillon, à venir ou supprimé
    if (!r.ok) throw new Error(`Article ${id} illisible : HTTP ${r.status}`);
    const f = (await r.json()).fields || {}, a = { id };
    for (const k of ['titre', 'titreSeo', 'description', 'enBref', 'theme', 'contenu', 'image', 'imageAlt', 'motsCles']) a[k] = champ(f[k]);
    a.date = new Date(champ(f.datePublication));
    out.push(a);
  }
  return out;
}

const articles = (await articlesParus()).filter(a => slugValide(a.id) && a.titre && a.enBref && a.contenu && !isNaN(a.date)).sort((x, y) => y.date - x.date);
console.log(articles.length + ' article(s) en ligne.');
await mkdir('blog', { recursive: true });

// Pages des articles
const modele = await readFile('scripts/modele-article.html', 'utf8');
const attendus = new Set();
// Image de l'article, dans l'ordre : photo choisie dans l'administration, photo libre
// de droits de scripts/photos-blog.json, illustration de l'article, illustration de la rubrique.
const photos = JSON.parse(await lire('scripts/photos-blog.json', '{"photos":[]}')).photos;
for (const a of articles) {
  const p = photos.find(x => x.article === a.id);
  const choix = [
    [a.image, p && p.fichier === a.image ? p.alt : a.imageAlt], [p?.fichier, p?.alt],
    [`assets/blog/illus-${a.id}.webp`, ''], [`assets/blog/defaut-${a.theme}.webp`, ''], ['assets/blog/defaut-budget.webp', '']
  ].find(([f]) => imageSure(f) && existsSync(f));
  [a.image, a.imageAlt] = choix || ['', ''];
}
const enLigne = new Set(articles.map(a => a.id));
// Un lien vers un article pas encore paru reste du simple texte ; il devient un lien à sa sortie.
const liensSurs = h => h.replace(/<a href="blog\/([a-z0-9-]+)\.html">(.*?)<\/a>/g, (m, id, t) => enLigne.has(id) ? m : t);
for (const a of articles) {
  const url = `${SITE}blog/${a.id}.html`;
  const ld = [ldArticle(a), { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Accueil', SITE], ['Blog', SITE + 'blog.html'], [a.titre, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }]
    .map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n');
  const valeurs = { TITRE: esc(titrePage(a)), DESCRIPTION: esc(metaDescription(a.description || a.enBref)), URL: url, IMAGE: SITE + (imageSure(a.image) || 'assets/og-aurya.png'), DATE: a.date.toISOString(), LD: ld, ARTICLE: liensSurs(articleHtml(a, voisins(a, articles))) };
  await ecrire(`blog/${a.id}.html`, modele.replace(/\{\{([A-Z]+)\}\}/g, (m, k) => valeurs[k] ?? m));
  attendus.add(a.id + '.html');
}
for (const f of await readdir('blog')) if (f.endsWith('.html') && !attendus.has(f)) { await unlink('blog/' + f); console.log('Retiré : blog/' + f); }

// Liste du blog, écrite dans la page (lisible par Google sans JavaScript)
const page = await readFile('blog.html', 'utf8');
const liste = articles.length ? '<div class="blog-grille blog-liste">\n' + articles.map(carteHtml).join('\n') + '\n</div>' : '<div class="card"><p class="muted">Le premier article paraît bientôt.</p></div>';
const motif = /<!--LISTE-->[\s\S]*<!--\/LISTE-->/;
if (!motif.test(page)) throw new Error('blog.html : repères LISTE introuvables');
await ecrire('blog.html', page.replace(motif, () => `<!--LISTE-->\n${liste}\n<!--/LISTE-->`));
// Les 3 derniers articles sur l'accueil (rien du tout tant que le blog est vide)
const accueil = await readFile('index.html', 'utf8'), motifAccueil = /<!--ACCUEIL-BLOG-->[\s\S]*<!--\/ACCUEIL-BLOG-->/;
if (!motifAccueil.test(accueil)) throw new Error('index.html : repères ACCUEIL-BLOG introuvables');
const derniers = articles.length ? `<section class="accueil-section">
    <div class="between"><h2>Les derniers articles</h2><a href="blog.html">Tout le blog</a></div>
    <div class="blog-grille">
${articles.slice(0, 3).map(carteHtml).join('\n')}
    </div>
  </section>` : '';
await ecrire('index.html', accueil.replace(motifAccueil, () => `<!--ACCUEIL-BLOG-->\n  ${derniers}\n  <!--/ACCUEIL-BLOG-->`));
await ecrire('blog/articles.json', JSON.stringify(articles.map(a => ({ id: a.id, titre: a.titre, enBref: a.enBref, date: a.date.toISOString() })), null, 1) + '\n');

// Flux RSS
await ecrire('blog/flux.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Blog d'Aurya</title><link>${SITE}blog.html</link>
<atom:link href="${SITE}blog/flux.xml" rel="self" type="application/rss+xml"/>
<description>Budget et épargne au quotidien, en Belgique et dans le monde.</description><language>fr-BE</language>
${articles.slice(0, 30).map(a => `<item><title>${esc(a.titre)}</title><link>${SITE}blog/${a.id}.html</link><guid>${SITE}blog/${a.id}.html</guid><pubDate>${a.date.toUTCString()}</pubDate><description>${esc(metaDescription(a.description || a.enBref))}</description></item>`).join('\n')}
</channel></rss>
`);

// Sitemap : les pages fixes restent, les articles sont refaits
const xml = await readFile('sitemap.xml', 'utf8');
const fixes = (xml.match(/<url>[\s\S]*?<\/url>/g) || []).filter(b => !b.includes('/blog/'));
await ecrire('sitemap.xml', ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...fixes, ...articles.map(a => `<url><loc>${SITE}blog/${a.id}.html</loc><lastmod>${a.date.toISOString().slice(0, 10)}</lastmod></url>`), '</urlset>', ''].join('\n'));

// IndexNow, une seule fois par article
const etat = JSON.parse(await lire('scripts/articles-signales.json', '[]'));
const nouveaux = articles.filter(a => !etat.includes(a.id));
const cle = (await readdir('.')).find(n => /^[0-9a-f]{32}\.txt$/.test(n))?.slice(0, 32);
if (!SOURCE && nouveaux.length && cle) {
  try {
    const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(SITE).host, key: cle, keyLocation: SITE + cle + '.txt', urlList: [...nouveaux.map(a => `${SITE}blog/${a.id}.html`), SITE + 'blog.html'] }) });
    console.log('IndexNow : HTTP ' + r.status);
    if (r.ok) await ecrire('scripts/articles-signales.json', JSON.stringify([...etat, ...nouveaux.map(a => a.id)], null, 1) + '\n');
  } catch (e) { console.log('IndexNow : échec, nouvel essai au prochain passage (' + e.message + ').'); }
}

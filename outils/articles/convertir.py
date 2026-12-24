#!/usr/bin/env python3
"""Aurya : convertit les lots d'articles d'Hélène (fichiers .txt) en articles du blog.
Passe le texte au vouvoiement (sauf la série jeunesse, au « tu »), reprend fiche SEO, tableaux, sources et maillage.
Usage : python3 convertir.py <dossier des lots> [numéros...]  -> JSON sur la sortie
Les passages douteux sont signalés sur la sortie d'erreur : toujours relire."""
import re, sys, glob, json

TU = dict(aies='ayez', es='êtes', paies='payez', possèdes='possédez', suis='suivez', vas='allez', vis='vivez', pars='partez',
  parviens='parvenez', peux='pouvez', prends='prenez', prévois='prévoyez', prévoies='prévoyiez', reçois='recevez', reçoives='receviez',
  sais='savez', dois='devez', construis='construisez', apprends='apprenez', comprends='comprenez', fais='faites', veux='voulez', mets='mettez',
  viens='venez', deviens='devenez', lis='lisez', choisis='choisissez', crois='croyez', perds='perdez', vends='vendez', attends='attendez',
  determines='déterminez', gères='gérez', achètes='achetez', considères='considérez', préfères='préférez', espères='espérez', acceptes='acceptez', sors='sortez', ouvres='ouvrez', établis='établissez')
TU['as'] = 'avez'
TU.update(découvres='découvrez', veux='voulez', saches='sachiez', sois='soyez', connais='connaissez', souscris='souscrivez')
IMP = dict(Apprends='Apprenez', Construis='Construisez', Prends='Prenez', Prévois='Prévoyez', Fais='Faites', Lis='Lisez', Choisis='Choisissez',
  Comprends='Comprenez', Répartis='Répartissez', Reproduis='Reproduisez', Attends='Attendez', Confonds='Confondez', Mets='Mettez', Réduis='Réduisez',
  Définis='Définissez', Suis='Suivez', Établis='Établissez', Gère='Gérez', Intègre='Intégrez', Sépare='Séparez', Considère='Considérez', Préserve='Préservez', Découvre='Découvrez', Déduis='Déduisez', Recherche='Recherchez', Reconnais='Reconnaissez', Reconstruis='Reconstruisez', Inscris='Inscrivez')
for v in ('Accepte Adapte Additionne Ajoute Ajuste Calcule Cherche Commence Compare Connecte Consulte Distingue Divise Donne Détermine Examine Identifie '
          'Installe Note Organise Prépare Rassemble Recense Renseigne Teste Transforme Utilise Vérifie Évite Essaye Essaie Recommence Oublie Valide Suppose Regarde Indique '
          'Active Désactive Retiens Signale Ajuste Rassure Réutilise Confirme Procède Réévalue Évalue Redécouvre Équipe Mesure Fixe Vide Réalise Échelonne Constitue Arrête Consacre Respecte Emporte Privilégie Réexamine Limite Pose Paie Conserve Ouvre Discute Explique Laisse Bloque Propose Contacte Demande Repars Anticipe Profite Méfie Garde Conserve Commence Revois Reporte Classe Crée Imagine Relève Fixe Mesure').split():
    IMP.setdefault(v, v + 'z')
IMP.update(Réfléchis='Réfléchissez', Retiens='Retenez', Rends='Rendez', Préviens='Prévenez', Tiens='Tenez', Suis='Suivez', Méfie='Méfiez', Retrouve='Retrouvez', Repars='Repartez', Revois='Revoyez')
NOMS = 'Réserve Liste Estime Contrôle Analyse Compte Mesure Note Classe Demande Garde'.split()   # aussi des noms communs
DET = r"(?= (?:tes|ton|ta|les|la|le|l'|une|un|cinq|trois|chaque|plusieurs|ensuite|d'abord|également|aussi|vos|votre|ces|cette|ce|auprès|tout))"
MID = [(a, b) for a, b in (('prends', 'prenez'), ('compare', 'comparez'), ('divise', 'divisez'), ('multiplie', 'multipliez'), ('détermine', 'déterminez'), ('ajoute', 'ajoutez'),
  ('identifie', 'identifiez'), ('vérifie', 'vérifiez'), ('évite', 'évitez'), ('utilise', 'utilisez'), ('consulte', 'consultez'), ('contacte', 'contactez'), ('indique', 'indiquez'),
  ('intègre', 'intégrez'), ('réalise', 'réalisez'), ('commence', 'commencez'), ('examine', 'examinez'), ('regarde', 'regardez'), ('demande', 'demandez'), ('note', 'notez'), ('essaye', 'essayez'),
  ('choisis', 'choisissez'), ('calcule', 'calculez'), ('fixe', 'fixez'), ('adapte', 'adaptez'), ('organise', 'organisez'), ('veille', 'veillez'), ('estime', 'estimez'), ('avance', 'avancez'), ('garde', 'gardez'), ('anticipe', 'anticipez'), ('prépare', 'préparez'), ('répartis', 'répartissez'), ('prévois', 'prévoyez'), ('reprends', 'reprenez'), ('déjoue', 'déjouez'))]

def verbe(v):
    if v in TU: return TU[v]
    if v.endswith('rais'): return v[:-3] + 'iez'
    if v.endswith('ras'): return v[:-2] + 'ez'
    if v.endswith('ais'): return v[:-3] + 'iez'
    if v.endswith('es'): return v[:-1] + 'z' if False else v[:-2] + 'ez'
    return None

doutes = []
def vous(t, ou=''):
    if isinstance(ou, int) and ou > 60: return t   # série jeunesse « Mes premiers euros » : tutoiement (choix d'Hélène, 24/12/2026)
    def sujet(m):
        v = verbe(m[3])
        if v is None: doutes.append((ou, 'tu ' + m[3], t[max(0, m.start()-40):m.end()+40])); v = m[3]
        pron = re.sub(r"\bte |\bt'", 'vous ', m[2] or '')
        return ('Vous ' if m[1] == 'T' else 'vous ') + pron + v
    # subjonctif après « imaginons que », « supposons que », « pour que »
    t = re.sub(r"((?:maginons|upposons|our|vant|ien)[^.\n]{0,40}? que )tu (\w+)es\b", lambda m: m[1] + 'vous ' + m[2] + 'iez' if m[2] not in ('ai', 'reçoiv', 'prévoi') else m[0], t)
    t = re.sub(r"\b([Tt])u ((?:ne |n'|te |t'|en |y |l'|les |le |la |lui |leur )*)([\wéèêàçûîôœ]+)", sujet, t)
    t = re.sub(r"\bAs-tu\b", 'Avez-vous', t); t = re.sub(r"\bas-tu\b", 'avez-vous', t)
    t = re.sub(r"\bEs-tu\b", 'Êtes-vous', t); t = re.sub(r"\b(\w+)x-tu\b", lambda m: {'peu': 'pouvez', 'veu': 'voulez', 'Peu': 'Pouvez', 'Veu': 'Voulez'}.get(m[1], m[1] + 'x') + '-vous', t)
    t = re.sub(r"\b(\w+)es-tu\b", r"\1ez-vous", t)
    t = re.sub(r"\b([Tt])oi-même\b", lambda m: 'Vous-même' if m[1] == 'T' else 'vous-même', t)
    t = re.sub(r"-toi\b", '-vous', t); t = re.sub(r"\btoi\b", 'vous', t)
    t = re.sub(r"\bTes\b", 'Vos', t); t = re.sub(r"\btes\b", 'vos', t)
    t = re.sub(r"\bT(?:on|a)\b", 'Votre', t); t = re.sub(r"\bt(?:on|a)\b", 'votre', t)
    t = re.sub(r"\bte ", 'vous ', t); t = re.sub(r"\bt'(?=[aeiouyhéèêâîôû])", 'vous ', t)
    # impératifs en début de phrase, de ligne, d'élément de liste ou de titre
    deb = r"(^|(?<=[.!?:] )|(?<=\n)|(?<=\n- )|(?<=\n\d\. )|(?<=\n## )|(?<=\n## \d\. ))"
    t = re.sub(r"(\*\*Conseil budget :\*\* )(\w+)", lambda m: m[1] + next((b[0].lower() + b[1:] for a, b in IMP.items() if a.lower() == m[2]), m[2]), t)
    for a, b in IMP.items():
        if a in NOMS: t = re.sub(deb + a + DET, lambda m: b, t)
        else: t = re.sub(deb + a + r"\b(?!-t-)", lambda m: b, t)
        t = re.sub(r"(\bNe |\bN'|(?<=, )ne |(?<=, )n'|(?<=ez et )ne )((?:te |t'|vous )?)" + a[0].lower() + a[1:] + r"\b(?= (?:pas|jamais|plus|donc pas|toutefois))", lambda m: m[1] + m[2] + b[0].lower() + b[1:], t)
    for a, b in (('Réserve', 'Réservez'), ('Liste', 'Listez'), ('Estime', 'Estimez'), ('Contrôle', 'Contrôlez'), ('Analyse', 'Analysez')): t = re.sub(deb + a + DET, lambda m: b, t)
    # impératifs dans une phrase qui en contient déjà un, ou après « si vous », « lorsque vous »
    def phrase(m):
        p = m[0]
        if re.search(r"\b\w{3,}ez\b|\bFaites\b", p) and not re.search(r"\b(?:il|elle|on|qui|[Uu]ne? \w+|[Aa]urya|personne|couple|famille)\b", p) or re.search(r"\b(?:[Ss]i|[Ll]orsque|[Aa]vant|[Pp]our|[Uu]ne fois|[Pp]uis|[Ee]nsuite)\b[^,]*, (?:%s)(?:-vous)?\b" % '|'.join(a for a, _ in MID), p):
            for a, b in MID: p = re.sub(r"(, (?:puis |et |donc |également )?| et | puis |^)" + a + r"(-vous)?(?= (?:pas |bien |également |ensuite |aussi |plutôt |d'abord |donc |uniquement )?(?:votre|vos|les?|la|l'|une?|des?|du|d'|ces?|cette|si|chaque|à|toujours|avant|auprès|ton|quel|combien|que|ce|sur|plusieurs|par)|-)", lambda k: k[1] + b + (k[2] or ''), p)
        return p
    t = re.sub(r"[^.!?\n]+[.!?]?", phrase, t)
    t = t.replace('assure-vous', 'assurez-vous').replace('réfère-vous', 'référez-vous').replace('renseigne-vous', 'renseignez-vous').replace('Méfie-vous', 'Méfiez-vous')
    t = re.sub(r"\b([a-zA-Zéè]+)ezz\b", r"\1ez", t)
    return t

THEMES = [('enfants : ', 'enfants'), ('premiers', 'premiers'), ('famille', 'famille'), ('profiter', 'plaisir'), ('suivi', 'budget'), ('crédits', 'dettes'), ('difficultés financières et', 'dettes'), ('jeunes', 'premiers'), ('logement', 'logement'), ('budget individuel', 'premiers'), ('vie quotidienne', 'budget'), ('consommation', 'achat'), ('fêtes', 'famille'), ('revenus et', 'revenus'), ('vacances et', 'plaisir'), ('loisirs', 'plaisir'), ('optimisation', 'achat'), ('éducation financière', 'famille'), ('épargne', 'epargne'), ('mobilité', 'mobilite'), ('salaires et', 'revenus'), ('fiscalité', 'fiscalite'), ("pouvoir d'achat", 'achat'), ('enfant', 'enfants')]
MOIS = dict(janvier=1, février=2, mars=3, avril=4, mai=5, juin=6, juillet=7, août=8, septembre=9, octobre=10, novembre=11, décembre=12)

def lire(dossier):
    A = {}
    for f in sorted(glob.glob(dossier + '/*.txt')):
        for p in re.split(r'\n# ARTICLE ', open(f, encoding='utf-8').read())[1:]: A[int(p[:2])] = p
    return A

def article(n, p, A, slugs, titres):
    ch = lambda *noms: next((m[1].strip() for k in noms for m in [re.search(r"\*\*" + k + r"[^:*]*:\*\* *([^\n]+)", p)] if m), '')
    m = re.search(r"(\d\d)/(\d\d)/(\d{4})", p.split('\n')[0]) or None
    if m: date = f"{m[3]}-{m[2]}-{m[1]}"
    else:
        d = re.search(r"(\d{1,2})(?:er)? (\w+) (\d{4})", ch('Publication')); date = f"{d[3]}-{MOIS[d[2]]:02d}-{int(d[1]):02d}"
    i = re.search(r"\n\*{1,2}Par Hélène Laruelle\*{1,2}\n", p).end(); t = p[i:]
    fin = re.search(r"\n(?:\*\*Sources :\*\*|### Sources|### Maillage|\*\*Hélène — Aurya)", t); c = t[:fin.start()]
    c = re.sub(r"^\s*(?:---\s*\n)?\s*# [^\n]*\n", '', c); c = re.sub(r"(?m)^### ", '## ', c).strip()
    c = c.replace('Tu determines', 'Tu détermines')
    src = re.search(r"\n(?:\*\*Sources :\*\*|### Sources[^\n]*)\n(.*?)(?=\n\*\*Maillage|\n### |\n\*\*Contrôle|$)", p, re.S)
    liens = re.findall(r"(?m)^- ([^\n]+?)(?: : |\s*\n)(https?://\S+)", src[1]) if src else []
    corps = vous(c, n)
    voir = [k for k in map(int, re.findall(r"(?:Articles? |, | et )(\d\d)(?=[ ,.]|$)", (re.search(r"(?:\*\*Maillage interne :\*\*|### Maillage interne)(.*?)(?=\n\*\*|\n### |$)", p, re.S) or [0, ''])[1])) if k in slugs and k != n and not re.search(rf'Article {k:02d} : (?!{re.escape(titres[k])})', p.replace('’', "'"))]
    if voir: corps += "\n\n## Pour aller plus loin\n\n" + "\n".join(f"- [{titres[k]}](blog/{slugs[k]}.html)" for k in dict.fromkeys(voir))
    if liens: corps += "\n\n## Sources\n\n" + "\n".join(f"- [{re.sub(r' — ', ', ', l.strip())}]({u})" for l, u in liens) + "\n\nSources consultées le 24/12/2026."
    rub = ('enfants : ' if 'premiers euros' in ch('Série') else '') + ch('Rubrique').lower()
    a = dict(id=slugs[n], date=date + ('T17:30' if '17 h 30' in ch('Publication') else 'T18:00'), theme=next((v for k, v in THEMES if k in rub), 'budget'), titre=titres[n], titreSeo=titres[n],
      description=vous(ch('M[ée]ta-description'), n), enBref=vous(ch('En bref'), n), motsCles=ch('Mot-clé principal') + ', ' + ch('Mots-clés secondaires').rstrip('.'),
      image='assets/blog/' + ch('Nom du fichier'), contenu=corps)
    return {k: v.replace('’', "'") if isinstance(v, str) else v for k, v in a.items()}

if __name__ == '__main__':
    A = lire(sys.argv[1]); garder = [int(x) for x in sys.argv[2:]] or sorted(A)
    g = lambda p, k: re.search(r"\*\*" + k + r"[^:*]*:\*\* *([^\n]+)", p)[1].strip()
    slugs = {n: g(p, 'Slug') for n, p in A.items()}; titres = {n: re.search(r"\*\*Titre (?:éditorial et )?SEO[^:*]*:\*\* *([^\n]+)", p)[1].strip().replace('’', "'") for n, p in A.items()}
    R = [article(n, A[n], A, slugs, titres) for n in garder]
    print(json.dumps(R, ensure_ascii=False, indent=1))
    for d in doutes: print('DOUTE', d, file=sys.stderr)

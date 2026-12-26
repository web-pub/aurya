/* Projet : Aurya — Version V01-058. Script de la page admin.html */
/* ---------------------------------- STATE ---------------------------------- */
let fbAuth = null, fbDb = null, currentUser = null, isAdmin = false, isSuper = false;
let appStage = "loading"; // loading | denied | app
let adminTab = "membres"; // membres | demandes | motsdepasse | ajouter

let membersList = null;       // [{uid, profile, items, projects, actuals, archived}]
let selectedMember = null;    // membre sélectionné pour le détail
let editingProfile = false;
let showArchivedMembers = false;

let demandesList = null;
let creatingFrom = null;      // demande en cours de traitement -> {id, nom, prenom, email, gsm}
let demandeExpandedId = null; // demande traitée actuellement dépliée pour revoir ses infos

let reservationsList = null;
let messagesList = null;
let livreOrList = null;
let conseilsList = null;
let editingConseilId = null; // null = pas d'édition en cours, "new" = formulaire d'ajout ouvert

let chatMessages = null;      // conversation du membre sélectionné

function goToLogin(){ window.location.href = "connexion.html"; }

/* ---------------------------------- INIT / AUTH GUARD ---------------------------------- */
async function loadAll(){
  if(!initFirebaseApp()){
    document.getElementById("app").innerHTML = `<div class="center-screen"><p class="muted">Configuration Firebase manquante (assets/aurya-shared.js).</p></div>`;
    return;
  }
  fbAuth = firebase.auth();
  fbDb = firebase.firestore();
  fbAuth.onAuthStateChanged(async (user)=>{
    if(!user){ goToLogin(); return; }
    currentUser = user;
    try{
      const snap = await fbDb.collection("admins").doc(user.uid).get();
      isAdmin = snap.exists;
      // Deux rôles : « admin » pour le travail courant, super admin (HeleneL) pour le coffre et les comptes admin
      isSuper = isAdmin && estRoleSuper(snap.data());
      if(isAdmin){
        const jeton = await user.getIdTokenResult(), dateMdp = await dateMdpFirebase(user), defaut = snap.data().mdpDefaut;
        const resteParDefaut = defaut && dateMdp && new Date(dateMdp) - new Date(defaut) < 60000;
        if(jeton.signInProvider !== "google.com" && dateMdp && (resteParDefaut || motDePasseExpire({ pwdChangedAt:dateMdp }))){ appStage = "mdp"; render(); return; }
      }
    }catch(e){ console.error(e); isAdmin = isSuper = false; }
    appStage = isAdmin ? "app" : "denied";
    if(isAdmin) purgerFormulaires();
    // V01-058 : trace publique (date seule) pour la veille GitHub des 6 mois sans connexion admin.
    if(isAdmin) fbDb.collection("public").doc("activite_admin").set({ derniere: firebase.firestore.FieldValue.serverTimestamp() }).catch(()=>{});
    render();
  });
}
function logout(){ fbAuth.signOut().then(goToLogin); }

/* ---------------------------------- RENDER ROOT ---------------------------------- */
function render(){
  const app = document.getElementById("app");
  if(appStage === "loading"){
    app.innerHTML = "";
    return;
  }
  if(appStage === "denied"){
    app.innerHTML = `
    <div class="center-screen">
      <div class="card" style="max-width:420px;text-align:center;">
        <div style="font-size:32px;margin-bottom:10px;"></div>
        <h2 class="display" style="font-size:18px;margin-bottom:10px;">Accès réservé</h2>
        <p class="muted" style="font-size:14px;">Cette page est réservée à l'administratrice d'Aurya.</p>
        <div style="height:14px;"></div>
        <a href="app.html" class="btn btn-primary">← Retour à mon espace</a>
      </div>
    </div>`;
    return;
  }
  if(appStage === "mdp"){ renderMdpAdmin(app); return; }
  app.innerHTML = renderShell();
  attachShellListeners();
}

function renderMdpAdmin(app){
  app.innerHTML = `<div class="center-screen"><div class="card" style="max-width:420px;width:100%;">
    <h2 class="display" style="font-size:18px;margin-bottom:8px;">Mot de passe à changer</h2>
    <p class="muted" style="font-size:14px;line-height:1.6;">À la première connexion, puis chaque trimestre (1er janvier, 1er avril, 1er juillet, 1er octobre). Le super admin garde une copie de ce mot de passe dans le coffre.</p>
    <div class="field"><label for="am-ancien">Mot de passe actuel</label><input id="am-ancien" type="password" autocomplete="current-password" /></div><div style="height:10px;"></div>
    <div class="field"><label for="am-nouveau">Nouveau mot de passe (10 caractères minimum)</label><input id="am-nouveau" type="password" autocomplete="new-password" /></div>
    <p class="compte-info" id="am-info" role="status" hidden></p><div style="height:14px;"></div>
    <button class="btn btn-primary" id="am-ok" style="width:100%;">Changer et continuer</button>
    <button class="btn btn-ghost" id="am-sortir" style="width:100%;margin-top:8px;">Se déconnecter</button></div></div>`;
  const info = t=>{ const el = document.getElementById("am-info"); el.textContent = t; el.className = "compte-info erreur"; el.hidden = false; };
  document.getElementById("am-sortir").addEventListener("click", logout);
  document.getElementById("am-ok").addEventListener("click", async ()=>{
    const ancien = document.getElementById("am-ancien").value, nouveau = document.getElementById("am-nouveau").value;
    if(nouveau.length < PWD_MIN || nouveau === ancien){ info("Choisissez un nouveau mot de passe d'au moins 10 caractères, différent de l'actuel."); return; }
    try{
      await currentUser.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(currentUser.email, ancien));
      await currentUser.updatePassword(nouveau);
      await copieCoffre(fbDb, currentUser, nouveau);
      appStage = "app"; purgerFormulaires(); render();
    }catch(e){ info(translateAuthError(e.code)); }
  });
}

/* ---------------------------------- SHELL ---------------------------------- */
function renderShell(){
  const tabs = [
    {id:"membres", label:"Membres"},
    {id:"demandes", label:"Demandes"},
    {id:"reservations", label:"Réservations"},
    {id:"messages", label:"Messages"},
    {id:"livreor", label:"Livre d'or"},
    {id:"blog", label:"Blog"},
    {id:"conseils", label:"Conseils"},
    ...(isSuper ? [{id:"motsdepasse", label:"Mots de passe"}, {id:"admins", label:"Comptes admin"}, {id:"stats", label:"Statistiques"}] : []),
    {id:"ajouter", label:"Ajouter un membre"},
    {id:"contenu", label:"Contenu du site"},
  ];
  let content = "";
  if(adminTab==="membres") content = renderMembres();
  else if(adminTab==="demandes") content = renderDemandes();
  else if(adminTab==="reservations") content = renderReservations();
  else if(adminTab==="messages") content = renderMessages();
  else if(adminTab==="livreor") content = renderLivreOr();
  else if(adminTab==="blog") content = `<div id="blog-admin"></div>`;
  else if(adminTab==="conseils") content = renderConseilsAdmin();
  else if(adminTab==="motsdepasse" && isSuper) content = renderMotsDePasse();
  else if(adminTab==="admins" && isSuper) content = renderAdmins();
  else if(adminTab==="stats" && isSuper) content = renderStats();
  else if(adminTab==="ajouter") content = renderAjouterMembre();
  else if(adminTab==="contenu") content = renderContenuSite();

  return `
  <div class="wrap">
    <div class="app-header">
      <div class="brand">
        <img src="${LOGO_WORDMARK}" alt="Aurya" />
        <span class="brand-slogan">Chaque euro trouve sa place.</span>
        <div class="status-row">
          <span class="status-badge">${isSuper? "Super Admin" : "Admin"}</span>
          <span class="version-tag">V01-058</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <a href="app.html" class="home-icon-btn" title="Mon espace membre">${ICONS.user}</a>
        <button class="home-icon-btn" id="btn-logout" title="Se déconnecter">${ICONS.logout}</button>
        <a href="index.html" class="home-icon-btn" title="Accueil du site">${ICONS.home}</a>
      </div>
    </div>

    <div class="admin-tabs">
      ${tabs.map(t=>`<button class="admin-tab-btn ${adminTab===t.id?'active':''}" data-admintab="${t.id}">${t.label}</button>`).join("")}
    </div>

    ${content}

    <footer class="legal-footer">
      <div class="legal-links">${renderLegalLinks()}</div>
      <div class="copyright-block">
        <p>© ${new Date().getFullYear()} Hélène Laruelle — Tous droits réservés. Toute copie du site ou de son code est interdite.</p>
        <p>Site développé par Hélène Laruelle.</p>
        <p>Contenu sous la responsabilité de Hélène Laruelle</p>
      </div>
    </footer>
  </div>`;
}
function attachShellListeners(){
  document.getElementById("btn-logout").addEventListener("click", logout);
  document.querySelectorAll("[data-admintab]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      adminTab = btn.dataset.admintab;
      selectedMember = null; chatMessages = null;
      render();
    });
  });
  if(adminTab==="membres") attachMembresListeners();
  if(adminTab==="demandes") attachDemandesListeners();
  if(adminTab==="reservations") attachReservationsListeners();
  if(adminTab==="messages") attachMessagesListeners();
  if(adminTab==="livreor") attachLivreOrListeners();
  if(adminTab==="blog") window.auryaBlogAdmin(document.getElementById("blog-admin"), fbDb);
  if(adminTab==="conseils") attachConseilsAdminListeners();
  if(adminTab==="motsdepasse" && isSuper) attachMotsDePasseListeners();
  if(adminTab==="admins" && isSuper) attachAdminsListeners();
  if(adminTab==="stats" && isSuper) document.getElementById("stats-periode")?.addEventListener("change", e=>{ statsJours = Number(e.target.value); statsVues = null; render(); });
  if(adminTab==="ajouter") attachAjouterMembreListeners();
  if(adminTab==="contenu") attachContenuSiteListeners();
}

/* ---------------------------------- MEMBRES ---------------------------------- */
/* Passage unique de l'ancien rangement au nouveau : fiches sans montant et coffre séparé.
   Une fois les règles définitives en place, cette lecture est refusée et ne fait plus rien. */
async function migrerFiches(){
  let snap; try{ snap = await fbDb.collection("auryaUsers").get(); }catch(e){ return; }
  const docs = []; snap.forEach(d=> docs.push({ id:d.id, ...d.data() }));
  for(const d of docs){
    const p = d.profile || {}, ref = fbDb.collection("membres_fiches").doc(d.id);
    try{
      if(!(await ref.get()).exists) await ref.set({ prenom:String(p.prenom||""), email:String(p.email||""), consentementAdmin:!!p.consentementAdmin, suppressionDemandee:!!p.suppressionDemandee, derniereConnexion:String(p.derniereConnexion||""), vuLe: isNaN(new Date(p.derniereConnexion||NaN)) ? new Date() : new Date(p.derniereConnexion), archived:!!d.archived });
      if(p._pwdPlain){
        await fbDb.collection("mots_de_passe").doc(d.id).set({ identifiant:String(p.email||p.prenom||""), mdp:String(p._pwdPlain), majLe:String(p.pwdChangedAt||"") });
        await fbDb.collection("auryaUsers").doc(d.id).update({ "profile._pwdPlain": firebase.firestore.FieldValue.delete() });
      }
    }catch(e){ console.error("Migration", d.id, e.code || e); }
  }
}
let charteCourante = null;
const ligneCharte = m => !charteCourante ? "" : m.charteLe ? `Charte V${Number(charteCourante.version)} acceptée le ${dateHeureFr(m.charteLe)}` : `Charte V${Number(charteCourante.version)} pas encore acceptée`;
async function loadMembers(){
  membersList = "loading"; render();
  try{
    await migrerFiches();
    // Les fiches n'ont aucun montant ; le budget n'est lu que pour les membres qui l'autorisent.
    const [fiches, partages, accords, ch] = await Promise.all([
      fbDb.collection("membres_fiches").get(),
      fbDb.collection("auryaUsers").where("profile.consentementAdmin","==",true).get(),
      fbDb.collection("chartes_acceptees").get(),
      chargerCharte(fbDb),
    ]);
    charteCourante = ch;
    const signe = {}; accords.forEach(d=>{ const a = d.data(); if(ch && a.version === ch.version && a.accepteLe){ const le = a.accepteLe.toDate(); if(!signe[a.uid] || le > signe[a.uid]) signe[a.uid] = le; } });
    const objets = x => Array.isArray(x) ? x.filter(o=> o && typeof o==="object") : []; // écrit par le membre : jamais de confiance
    const budgets = {};
    partages.forEach(doc=>{ const d = doc.data(); if(d.profile && d.profile.consentementAdmin === true) budgets[doc.id] = d; });
    const list = [];
    fiches.forEach(doc=>{
      const f = doc.data(), d = budgets[doc.id];
      list.push({ uid: doc.id, partage: !!d, charteLe: signe[doc.id] || null, etat: d ? etatDuBudget(objets(d.items), objets(d.projects)) : f.etatBudget, archived: !!f.archived, vuLe: f.vuLe && f.vuLe.toDate ? +f.vuLe.toDate() : 0,
        profile: { ...(d ? d.profile : {}), prenom:f.prenom, email:f.email, derniereConnexion:f.derniereConnexion, suppressionDemandee:f.suppressionDemandee, consentementAdmin: !!d },
        items: d ? objets(d.items) : [], projects: d ? objets(d.projects) : [] });
    });
    // RÈGLE FIXE D'HÉLÈNE (V01-058, tous ses sites) : un membre sans connexion depuis 3 mois
    // est archivé automatiquement (jamais un admin ni le super admin, qui n'ont pas de fiche ici).
    // Archivage seulement, jamais de suppression. Sans aucune date connue : on ne touche à rien.
    const limite = new Date(); limite.setMonth(limite.getMonth() - 3);
    const versMs = v => !v ? 0 : (v.toDate ? +v.toDate() : (isNaN(Date.parse(v)) ? 0 : Date.parse(v)));
    fiches.forEach(doc=>{
      const f = doc.data(), m = list.find(x=> x.uid === doc.id);
      if(!m || m.archived || String(f.prenom||"") === "Hexelya") return;
      const trace = Math.max(versMs(f.vuLe), versMs(f.derniereConnexion), versMs(f.dateReactivation));
      if(trace > 0 && trace < +limite){
        const champs = { archived:true, archiveAuto:true, dateArchivage:new Date().toISOString(), motifArchivage:"Aucune connexion depuis 3 mois (archivage automatique)" };
        Object.assign(m, { archived:true, archiveAuto:true });
        fbDb.collection("membres_fiches").doc(doc.id).update(champs).catch(e=>console.error("Archivage automatique impossible :", e));
      }
    });
    membersList = list;
  }catch(e){ console.error(e); membersList = []; }
  render();
}

function formatDerniereConnexion(iso){
  if(!iso) return "Jamais connecté(e)";
  const d = new Date(iso);
  if(isNaN(d)) return "Jamais connecté(e)";
  return "Dernière connexion : " + d.toLocaleString('fr-BE', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}

function renderAnniversairesBlock(){
  const upcoming = [];
  membersList.forEach(m=>{
    const bi = birthdayInfo(m.profile.naissance);
    if(bi && bi.daysUntil<=30) upcoming.push({ nom:m.profile.prenom||"(sans prénom)", type:"membre", daysUntil:bi.daysUntil, age:bi.nextAge });
  });
  if(upcoming.length===0) return "";
  upcoming.sort((a,b)=>a.daysUntil-b.daysUntil);
  return `
  <div class="card dashed" style="margin-bottom:16px;">
    <h3 class="display" style="font-size:15px;margin-bottom:10px;">Anniversaires à venir (30 jours)</h3>
    ${upcoming.map(u=>`
      <div class="row" style="justify-content:space-between;margin-bottom:6px;">
        <span style="font-size:13px;">${esc(u.nom)}</span>
        <span class="muted-dark" style="font-size:12px;">${u.daysUntil===0? "aujourd'hui" : `dans ${u.daysUntil} jour${u.daysUntil>1?'s':''}`} — ${u.age} ans</span>
      </div>`).join("")}
  </div>`;
}

function renderSuppressionsBlock(){
  const demandeurs = membersList.filter(m=>m.profile.suppressionDemandee);
  if(demandeurs.length===0) return "";
  return `
  <div class="card dashed" style="margin-bottom:16px;border-color:var(--coral-soft);">
    <h3 class="display" style="font-size:15px;margin-bottom:10px;">Demandes de suppression de compte (${demandeurs.length})</h3>
    ${demandeurs.map(m=>`
      <div class="row" style="justify-content:space-between;margin-bottom:8px;">
        <span style="font-size:13px;">${esc(m.profile.prenom||"(sans prénom)")} <span class="muted-dark">— ${esc(m.profile.email||"")}</span></span>
        <button class="btn btn-ghost" data-valider-suppression="${m.uid}" style="color:var(--coral-soft);">Valider la suppression</button>
      </div>`).join("")}
  </div>`;
}

/* Budget prévu en plus ou en moins : visible pour tous les membres, sans montant */
const ETATS = { negatif:["− En négatif","pill-coral"], positif:["+ En positif","pill-green"], vide:["Budget vide","pill-neutre"], masque:["Masqué par le membre","pill-neutre"] };
const etatMembre = m => ETATS.hasOwnProperty(m.etat) ? ETATS[m.etat] : ["Connu à sa prochaine connexion","pill-neutre"];
const pillEtat = m => `<span class="pill ${etatMembre(m)[1]}">${etatMembre(m)[0]}</span>`;
function renderAAiderBlock(actifs){
  const n = e => actifs.filter(m=>m.etat===e).length, l = actifs.filter(m=>m.etat==="negatif"), reste = actifs.length - l.length - n("positif");
  return `<div class="card" id="a-aider" style="margin-bottom:16px;${l.length?'border-color:var(--coral);':''}">
    <h3 class="display" style="font-size:15px;margin-bottom:6px;">Membres à aider (${l.length})</h3>
    <p class="muted" style="font-size:14px;margin:0 0 ${l.length?10:0}px;">Budget prévu : ${l.length} en négatif, ${n("positif")} en positif, ${reste} sans information.</p>
    ${l.map(m=>`<div class="between" style="margin-bottom:8px;"><span style="font-size:14px;">${esc(m.profile.prenom||"(sans prénom)")}</span><button class="btn btn-ghost" data-select-member="${esc(m.uid)}">Ouvrir et écrire</button></div>`).join("")}</div>`;
}
function renderMembres(){
  if(selectedMember) return renderMemberDetail(selectedMember);
  if(membersList === null || membersList === "loading"){
    return "";
  }
  if(membersList.length === 0){
    return `<div class="card"><p class="muted-dark" style="text-align:center;">Aucun membre pour l'instant. Allez dans « Ajouter un membre ».</p></div>`;
  }
  const archives = membersList.filter(m=>m.archived);
  const actifs = membersList.filter(m=>!m.archived);
  const rang = m => m.etat==="negatif" ? 0 : 1;
  const visibles = [...(showArchivedMembers ? membersList : actifs)].sort((a,b)=> rang(a)-rang(b)); // les budgets en négatif d'abord

  const toggleRow = `
    <div class="row" style="justify-content:flex-end;margin-bottom:12px;">
      <button class="btn btn-ghost" id="btn-toggle-archived" style="font-size:12px;padding:6px 12px;">${showArchivedMembers? 'Masquer les archivés' : `Voir aussi les membres archivés (${archives.length})`}</button>
    </div>`;

  return renderInactifsBlock() + renderAnniversairesBlock() + renderSuppressionsBlock() + renderAAiderBlock(actifs) + (archives.length>0? toggleRow : "") + visibles.map(m=>{
    const t = computeTotalsFor(m.items, m.projects);
    const consent = m.profile.consentementAdmin;
    return `
    <div class="member-row" data-select-member="${m.uid}" style="${m.archived?'opacity:.55;':''}">
      <div>
        <strong>${esc(m.profile.prenom||"(sans prénom)")}</strong>${m.archived? ' <span class="muted-dark">(archivé)</span>' : ''}${m.profile.suppressionDemandee? ' <span style="color:var(--coral-soft);">(suppression demandée)</span>' : ''}
        <span class="muted-dark" style="font-size:12px;margin-left:8px;">${esc(m.profile.email||"")}</span>
        <p class="muted-dark" style="font-size:11px;margin:2px 0 0;">${formatDerniereConnexion(m.profile.derniereConnexion)}</p>
        <p class="muted-dark" style="font-size:11px;margin:2px 0 0;">${ligneCharte(m)}</p>
      </div>
      <div class="member-etat">
        ${pillEtat(m)}
        ${!m.partage? "" : `<span style="font-size:13px;font-weight:700;color:${t.prevSolde>=0?'var(--green)':'var(--coral)'};">${t.prevSolde>=0?'+':''}${fmt(t.prevSolde)}/mois</span>`}
        <span class="${consent?'consent-yes':'consent-no'}" style="font-size:12px;">${consent? 'Conseil autorisé' : 'Budget privé'}</span>
      </div>
    </div>`;
  }).join("");
}

function computeTotalsFor(srcItems, srcProjects){
  const prevRevenu = srcItems.filter(i=>i.type==="revenu" && itemEstActif(i)).reduce((s,i)=>s+monthlyEquivalent(i),0);
  const prevDepenseItems = srcItems.filter(i=>i.type==="depense" && itemEstActif(i)).reduce((s,i)=>s+monthlyEquivalent(i),0);
  const prevEpargneProjets = srcProjects.reduce((s,p)=> p.termine? s : s+(Number(p.suggestionMensuelle)||0), 0);
  const prevDepenseTotal = prevDepenseItems + prevEpargneProjets;
  return { prevRevenu, prevDepenseTotal, prevSolde: prevRevenu-prevDepenseTotal };
}

function renderMemberDetail(m){
  const t = computeTotalsFor(m.items, m.projects);
  const canEdit = !!m.profile.consentementAdmin;
  return `
    <button class="btn btn-ghost" id="btn-back-members" style="margin-bottom:16px;">← Retour à la liste</button>
    <button class="btn btn-ghost" id="btn-toggle-archive-member" style="margin-bottom:16px;margin-left:8px;">${m.archived? 'Désarchiver ce membre' : 'Archiver ce membre'}</button>

    <div class="card" style="background:linear-gradient(135deg, var(--card-light), var(--card));margin-bottom:16px;">
      <h2 class="display" style="font-size:20px;">${esc(m.profile.prenom||"(sans prénom)")}</h2>
      <p class="muted-dark" style="font-size:13px;">${esc(m.profile.email||"")}</p>
      <p style="margin-top:8px;">${pillEtat(m)}</p>
      <p class="muted-dark" style="font-size:12px;margin-top:6px;">${ligneCharte(m)}</p>
      <p class="muted" style="font-size:13px;margin-top:6px;">
        ${m.profile.situation==="couple"? `En couple · ${Number(m.profile.nombreRevenus)||1} revenu${(Number(m.profile.nombreRevenus)||1)>1?'s':''}` : "Célibataire"}
        ${m.profile.aEnfants? ` · ${(Array.isArray(m.profile.enfants)?m.profile.enfants.length:0)} enfant${((Array.isArray(m.profile.enfants)?m.profile.enfants.length:0))>1?'s':''}` : ""}
      </p>
      ${m.profile.aEnfants && Array.isArray(m.profile.enfants) && m.profile.enfants.length>0 ? `
      <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">
        ${m.profile.enfants.map(e=>{
          const an = Number(e.annee || String(e.naissance||'').slice(0,4));
          return `<span class="pill" style="background:var(--bg-deep);color:var(--muted);border:1px solid var(--card-lighter);">${an? (new Date().getFullYear()-an)+' ans environ · ' : ''}${esc(e.niveauEtude||'')}</span>`;
        }).join("")}
      </div>` : ""}
      <p style="margin-top:10px;">
        <span class="${canEdit?'consent-yes':'consent-no'}" style="font-size:13px;font-weight:600;">
          ${canEdit? "Ce membre autorise la modification de ses informations" : "Budget privé : ce membre n'a pas autorisé la consultation"}
        </span>
      </p>
    </div>

    ${!m.partage? "" : `<div class="grid3" style="margin-bottom:16px;">
      <div class="card"><div class="muted" style="font-size:12px;font-weight:700;">REVENUS / MOIS</div><p class="stat-value">${fmt(t.prevRevenu)}</p></div>
      <div class="card"><div class="muted" style="font-size:12px;font-weight:700;">DÉPENSES / MOIS</div><p class="stat-value">${fmt(t.prevDepenseTotal)}</p></div>
      <div class="card" style="background:${t.prevSolde>=0?'rgba(111,207,151,0.12)':'rgba(233,106,86,0.12)'};border:1px solid ${t.prevSolde>=0?'var(--green)':'var(--coral)'};">
        <div class="muted" style="font-size:12px;font-weight:700;">SOLDE / MOIS</div><p class="stat-value">${t.prevSolde>=0?'+':''}${fmt(t.prevSolde)}</p>
      </div>
    </div>

    ${canEdit ? `
    <div class="card" style="margin-bottom:16px;">
      <h3 class="display" style="font-size:16px;margin-bottom:10px;">Modifier le profil</h3>
      <div class="field"><span>Prénom</span><input id="edit-prenom" value="${esc(m.profile.prenom||'')}" /></div>
      <div style="height:10px;"></div>
      <div class="field"><span>Date de naissance</span><input id="edit-naissance" type="date" value="${esc(m.profile.naissance||'')}" /></div>
      <div style="height:12px;"></div>
      <button class="btn btn-primary" id="btn-save-member">Enregistrer les modifications</button>
      <p id="edit-feedback" class="muted-dark" style="font-size:12px;margin-top:8px;"></p>
    </div>` : ""}

    <div class="card" style="margin-bottom:16px;">
      <div class="between" style="margin-bottom:10px;"><h3 class="display" style="font-size:16px;">Postes (${m.items.length})</h3>${canEdit? `<span class="muted-dark" style="font-size:11px;">Cliquez sur la corbeille pour supprimer un poste</span>`:''}</div>
      ${m.items.length===0? `<p class="muted-dark" style="font-size:13px;">Aucun poste encodé.</p>` :
        m.items.map(i=>`
        <div class="list-row">
          <div><p style="margin:0;font-weight:500;">${esc(i.nom)} <span class="muted-dark" style="font-weight:400;">· ${esc(i.categorie)}</span></p></div>
          <div class="row">
            <span style="color:${i.type==='revenu'?'var(--green)':'var(--coral-soft)'};font-weight:600;">${fmtPrecise(monthlyEquivalent(i))}/mois</span>
            ${canEdit? `<button class="icon-btn" data-delete-item="${esc(i.id)}">${ICONS.trash}</button>` : ""}
          </div>
        </div>`).join("")}
    </div>

    <div class="card" style="margin-bottom:16px;">
      <h3 class="display" style="font-size:16px;margin-bottom:10px;">Projets (${m.projects.length})</h3>
      ${m.projects.length===0? `<p class="muted-dark" style="font-size:13px;">Aucun projet en cours.</p>` :
        m.projects.map(p=>{
          const total = Object.values(p.historique||{}).reduce((s,v)=>s+Number(v),0);
          const pct = Math.min(100, Math.round((total/p.objectif)*100));
          return `<div class="list-row" style="display:block;">
            <div class="between"><span style="font-weight:500;">${esc(p.nom)}</span><span class="muted-dark" style="font-size:12px;">${fmt(total)} / ${fmt(p.objectif)}</span></div>
            <div class="progress-track" style="margin:8px 0 0;height:8px;"><div class="progress-fill" style="width:${pct}%;"></div></div>
          </div>`;
        }).join("")}
    </div>

    `}
    <div class="card">
      <h3 class="display" style="font-size:16px;margin-bottom:10px;">Conversation</h3>
      <div class="chat-thread" id="chat-thread">
        ${chatMessages===null? "" :
          (chatMessages.length===0? `<p class="muted-dark" style="text-align:center;margin:0;">Aucun message pour l'instant.</p>` :
          chatMessages.map(msg=>{
            const isMine = msg.senderId === currentUser.uid;
            return `
            <div class="chat-msg ${isMine? 'from-admin':'from-user'}">
              <div>${esc(msg.text)}</div>
              <div class="meta">${isMine?'Vous':'Membre'} · ${msg.ts? new Date(msg.ts).toLocaleString('fr-BE'):''}</div>
            </div>`;
          }).join(""))}
      </div>
      <div class="chat-input-row">
        <input id="chat-input" placeholder="Répondre au membre..." maxlength="2000" />
        <button class="btn btn-primary" id="chat-send">Envoyer</button>
      </div>
    </div>
  `;
}

async function loadMemberChat(uid){
  // Pas de render() ici : il rappelait cette fonction sans fin
  try{
    const snap = await fbDb.collection("chats").doc(uid).collection("messages").orderBy("ts","asc").get();
    chatMessages = [];
    snap.forEach(doc=> chatMessages.push(doc.data()));
  }catch(e){ chatMessages = []; }
  render();
}

function attachMembresListeners(){
  if(selectedMember){
    document.getElementById("btn-back-members").addEventListener("click", ()=>{ selectedMember=null; chatMessages=null; render(); });
    document.getElementById("btn-toggle-archive-member").addEventListener("click", async ()=>{
      const nouveauStatut = !selectedMember.archived;
      await fbDb.collection("membres_fiches").doc(selectedMember.uid).update(nouveauStatut ? { archived: true } : { archived: false, archiveAuto: false, dateReactivation: new Date().toISOString() }).catch(e=>console.error(e));
      selectedMember = { ...selectedMember, archived: nouveauStatut };
      membersList = membersList.map(m=> m.uid===selectedMember.uid? {...m, archived: nouveauStatut} : m);
      render();
    });

    if(chatMessages === null) loadMemberChat(selectedMember.uid);
    const threadEl = document.getElementById("chat-thread");
    if(threadEl) threadEl.scrollTop = threadEl.scrollHeight;
    const chatInput = document.getElementById("chat-input");
    const chatSend = document.getElementById("chat-send");
    function sendReply(){
      const text = chatInput.value.trim();
      if(!text) return;
      const msg = { senderId: currentUser.uid, text, ts:new Date().toISOString() };
      chatMessages = [...(chatMessages||[]), msg];
      fbDb.collection("chats").doc(selectedMember.uid).collection("messages").add(msg)
        .catch(e=>console.error(e));
      chatInput.value = "";
      render();
    }
    if(chatSend){
      chatSend.addEventListener("click", sendReply);
      chatInput.addEventListener("keydown", (e)=>{ if(e.key==="Enter") sendReply(); });
    }

    const saveBtn = document.getElementById("btn-save-member");
    if(saveBtn){
      saveBtn.addEventListener("click", async ()=>{
        const feedback = document.getElementById("edit-feedback");
        const newProfile = { ...selectedMember.profile,
          prenom: document.getElementById("edit-prenom").value.trim() || selectedMember.profile.prenom,
          naissance: document.getElementById("edit-naissance").value,
        };
        try{
          await fbDb.collection("auryaUsers").doc(selectedMember.uid).set({ profile:newProfile }, { merge:true });
          selectedMember.profile = newProfile;
          feedback.textContent = "Modifications enregistrées.";
          feedback.style.color = "var(--green)";
        }catch(e){
          feedback.textContent = "Impossible d'enregistrer (vérifiez que le membre a bien autorisé la modification).";
          feedback.style.color = "var(--coral-soft)";
        }
      });
    }

    document.querySelectorAll("[data-delete-item]").forEach(btn=>{
      btn.addEventListener("click", async ()=>{
        const newItems = selectedMember.items.filter(i=>i.id!==btn.dataset.deleteItem);
        try{
          await fbDb.collection("auryaUsers").doc(selectedMember.uid).set({ items:newItems }, { merge:true });
          selectedMember.items = newItems;
          render();
        }catch(e){ console.error(e); }
      });
    });
    return;
  }

  if(membersList === null){ loadMembers(); return; }
  document.querySelectorAll("[data-valider-suppression]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const uid = btn.dataset.validerSuppression;
      const m = membersList.find(x=>x.uid===uid);
      if(!m) return;
      if(!confirm(`Supprimer définitivement le compte de ${m.profile.prenom||"ce membre"} ? Cette action est irréversible.`)) return;
      btn.disabled = true; btn.textContent = "Suppression...";
      let accesSupprime = false;
      try{ // possible seulement si le coffre connaît encore le mot de passe
        const c = await fbDb.collection("mots_de_passe").doc(uid).get();
        if(c.exists){
          const secondaryAuth = getSecondaryFirebaseApp().auth();
          const cred = await secondaryAuth.signInWithEmailAndPassword(loginToEmail(c.data().identifiant), c.data().mdp);
          if(cred.user.uid === uid){ await cred.user.delete(); accesSupprime = true; }
          await secondaryAuth.signOut();
        }
      }catch(e){ console.error(e); }
      try{
        const msgs = await fbDb.collection("chats").doc(uid).collection("messages").get(), refs = [];
        msgs.forEach(d=> refs.push(d.ref));
        for(const r of refs) await r.delete();
        await fbDb.collection("mots_de_passe").doc(uid).delete();
        await fbDb.collection("auryaUsers").doc(uid).delete();
        for(const a of await accordsCharte(fbDb, uid)) await a.ref.delete();
        await fbDb.collection("membres_fiches").doc(uid).delete();
        if(!accesSupprime) alert("Données supprimées. L'accès (e-mail et mot de passe) reste à supprimer dans la console Firebase, onglet Authentication.");
        membersList = membersList.filter(x=>x.uid!==uid);
        render();
      }catch(e){
        console.error(e);
        alert("Erreur lors de la suppression. Réessayez ou vérifiez les règles Firestore.");
        btn.disabled = false; btn.textContent = "Supprimer";
      }
    });
  });

  document.querySelectorAll("[data-select-member]").forEach(row=>{
    row.addEventListener("click", ()=>{
      selectedMember = membersList.find(m=>m.uid===row.dataset.selectMember) || null;
      chatMessages = null;
      render();
    });
  });
  const toggleArchived = document.getElementById("btn-toggle-archived");
  if(toggleArchived) toggleArchived.addEventListener("click", ()=>{ showArchivedMembers = !showArchivedMembers; render(); });
}

/* ---------------------------------- CONSERVATION : 1 an (décision d'Hélène, 24/12/2026) ----------------------------------
   Formulaires : effacés 1 an après réception. Comptes : proposés à la suppression après 1 an
   sans connexion ; un membre qui se connecte garde toutes ses données. */
const UN_AN = 365 * 86400000;
async function purgerFormulaires(){
  const limite = new Date(Date.now() - UN_AN).toISOString();
  for(const col of ["demandes","reservations","contacts"]){
    try{
      const vieux = []; (await fbDb.collection(col).where("creeLe","<",limite).get()).forEach(d=> vieux.push(d.ref));
      for(const r of vieux) await r.delete();
    }catch(e){ console.error("Conservation", col, e.code || e); }
  }
}
const estInactif = m => m.vuLe && Date.now() - m.vuLe > UN_AN;
function renderInactifsBlock(){
  const l = membersList.filter(estInactif);
  if(!l.length) return "";
  return `<div class="card dashed" style="margin-bottom:16px;"><h3 class="display" style="font-size:15px;margin-bottom:6px;">Sans connexion depuis plus d'un an (${l.length})</h3>
    <p class="muted" style="font-size:14px;margin:0 0 10px;">Durée de conservation dépassée : ces comptes sont à supprimer.</p>
    ${l.map(m=>`<div class="between" style="margin-bottom:8px;"><span style="font-size:14px;">${esc(m.profile.prenom||"(sans prénom)")} <span class="muted">${esc(m.profile.email||"")}</span></span><button class="btn btn-ghost" data-valider-suppression="${esc(m.uid)}">Supprimer</button></div>`).join("")}</div>`;
}

/* ---------------------------------- STATISTIQUES : compteur sans cookie (assets/compteur.js) ---------------------------------- */
let statsJours = 30, statsVues = null;
const STATS_NOMS = { "p-index":"Accueil", "p-404":"Page introuvable (404)", "s-google":"Google", "s-autre-moteur":"Autre moteur de recherche", "s-facebook":"Facebook", "s-instagram":"Instagram", "s-autre-site":"Autre site", "s-direct":"Accès direct (lien, favori)" };
async function loadStats(){
  statsVues = "loading";
  const debut = new Date(Date.now() - (statsJours-1)*86400000).toLocaleDateString('sv-SE', { timeZone:'Europe/Brussels' });
  try{
    const l = []; (await fbDb.collection("stats_vues").where("jour",">=",debut).get()).forEach(d=> l.push(d.data()));
    statsVues = l;
  }catch(e){ console.error(e); statsVues = "erreur"; }
  render();
}
function statsTableau(titre, lignes){
  const total = lignes.reduce((s,x)=> s+x[1], 0);
  return `<div class="card" style="margin-bottom:16px;"><h3 class="display" style="font-size:15px;margin-bottom:10px;">${titre} (${total})</h3>
    ${lignes.map(([nom,n])=>`<div class="between" style="font-size:14px;margin-bottom:6px;"><span>${esc(nom)}</span><span class="muted">${n} · ${Math.round(n/total*100)} %</span></div>`).join("") || `<p class="muted" style="font-size:14px;margin:0;">Pas encore de chiffres.</p>`}</div>`;
}
function renderStats(){
  if(statsVues === null) loadStats();
  if(statsVues === "loading") return "";
  if(statsVues === "erreur") return `<p class="compte-info erreur">Statistiques indisponibles pour le moment.</p>`;
  const somme = (debut, champ)=>{
    const o = {}; statsVues.filter(v=> String(v.cle).startsWith(debut)).forEach(v=> o[v[champ]] = (o[v[champ]]||0) + Number(v.n||0));
    return Object.entries(o);
  };
  const nom = c => STATS_NOMS[c] || (c.startsWith("p-blog-") ? "Article : " + c.slice(7) : c.slice(2)).replace(/-/g," ");
  const parVues = debut => somme(debut,"cle").sort((a,b)=> b[1]-a[1]).map(([c,n])=> [nom(c), n]);
  return `<div class="field" style="max-width:260px;margin-bottom:16px;"><span>Période</span><select id="stats-periode">${[7,30,90].map(j=>`<option value="${j}" ${j===statsJours?"selected":""}>${j} derniers jours</option>`).join("")}</select></div>
    ${statsTableau("Pages vues", parVues("p-"))}
    ${statsTableau("Arrivées sur le site", parVues("s-"))}
    ${statsTableau("Vues par jour", somme("p-","jour").sort((a,b)=> a[0]<b[0]?1:-1).map(([j,n])=> [j.split("-").reverse().join("/"), n]))}`;
}

/* ---------------------------------- DEMANDES ---------------------------------- */
async function loadDemandes(){
  demandesList = "loading"; render();
  try{
    const snap = await fbDb.collection("demandes").orderBy("creeLe","desc").get();
    const list = [];
    snap.forEach(doc=> list.push({ id: doc.id, ...doc.data() }));
    demandesList = list;
    // Nettoyage sécurité : un mot de passe souhaité ne doit pas rester en clair une fois la demande traitée
    list.filter(d=>d.statut==="traitee" && d.mdpSouhaite).forEach(d=>{
      fbDb.collection("demandes").doc(d.id).update({ mdpSouhaite: firebase.firestore.FieldValue.delete() }).catch(()=>{});
      delete d.mdpSouhaite;
    });
  }catch(e){ console.error(e); demandesList = []; }
  render();
}

function renderDemandes(){
  if(creatingFrom) return renderCreationDepuisDemande(creatingFrom);
  if(demandesList === null || demandesList === "loading"){
    return "";
  }
  const nouvelles = demandesList.filter(d=>d.statut!=="traitee");
  const traitees = demandesList.filter(d=>d.statut==="traitee");
  return `
    <h3 class="display" style="font-size:16px;margin-bottom:10px;">Nouvelles demandes (${nouvelles.length})</h3>
    ${nouvelles.length===0? `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Aucune nouvelle demande.</p></div>` :
      nouvelles.map(d=>`
      <div class="card" style="margin-bottom:10px;">
        <div class="between">
          <div>
            <strong>${esc(d.prenom)} ${esc(d.nom)}</strong>
            <p class="muted-dark" style="font-size:12px;margin:2px 0 0;"><a href="mailto:${esc(d.email)}">${esc(d.email)}</a> · <a href="tel:${esc(d.gsm)}">${esc(d.gsm)}</a>${d.naissance? ` · né(e) le ${esc(d.naissance)}` : ""}</p>
            ${d.motivation? `<p style="font-size:13px;margin:8px 0 0;color:var(--muted);"><span class="muted-dark">Pourquoi :</span> ${esc(d.motivation)}</p>` : ""}
            ${d.identifiantSouhaite || d.mdpSouhaite? `<p class="muted-dark" style="font-size:12px;margin:8px 0 0;">Souhaite : ${d.identifiantSouhaite? `identifiant "${esc(d.identifiantSouhaite)}"` : ""}${d.identifiantSouhaite && d.mdpSouhaite? " · " : ""}${d.mdpSouhaite? `mot de passe "${esc(d.mdpSouhaite)}"` : ""}</p>` : ""}
          </div>
          <button class="btn btn-primary" data-create-from="${d.id}">Créer le compte</button>
        </div>
      </div>`).join("")}

    ${traitees.length>0? `
    <h3 class="display" style="font-size:16px;margin:20px 0 10px;">Demandes traitées (${traitees.length})</h3>
    ${traitees.map(d=>`
      <div class="card" style="margin-bottom:8px;">
        <div class="between" data-toggle-demande="${d.id}" style="cursor:pointer;">
          <div>
            <strong>${esc(d.prenom)} ${esc(d.nom)}</strong>
            <span class="muted-dark" style="font-size:12px;margin-left:8px;">Identifiant créé : ${esc(d.identifiantCree||'')}</span>
          </div>
          <span class="muted-dark" style="font-size:12px;">${demandeExpandedId===d.id? '▾ masquer' : '▸ voir les infos'}</span>
        </div>
        ${demandeExpandedId===d.id? `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--card-lighter);">
          <p class="muted-dark" style="font-size:12px;margin:2px 0;"><a href="mailto:${esc(d.email)}">${esc(d.email)}</a> · <a href="tel:${esc(d.gsm)}">${esc(d.gsm)}</a>${d.naissance? ` · né(e) le ${esc(d.naissance)}` : ""}</p>
          ${d.motivation? `<p style="font-size:13px;margin:8px 0 0;color:var(--muted);"><span class="muted-dark">Pourquoi :</span> ${esc(d.motivation)}</p>` : ""}
          <p class="muted-dark" style="font-size:11px;margin:8px 0 0;">Demande reçue le ${d.creeLe? new Date(d.creeLe).toLocaleDateString('fr-BE') : '?'}</p>
        </div>` : ""}
      </div>`).join("")}` : ""}
  `;
}

function renderCreationDepuisDemande(d){
  return `
    <button class="btn btn-ghost" id="btn-cancel-creation" style="margin-bottom:16px;">← Annuler</button>
    <div class="card">
      <h3 class="display" style="font-size:16px;margin-bottom:10px;">Créer le compte de ${esc(d.prenom)} ${esc(d.nom)}</h3>
      <div class="field"><span>Identifiant</span><input id="create-identifiant" value="${esc(d.identifiantSouhaite || genererIdentifiant(d.prenom, d.nom))}" /></div>
      <div style="height:10px;"></div>
      <div class="field">
        <span>Mot de passe</span>
        <div class="pwd-field">
          <input id="create-password" type="password" value="${esc(d.mdpSouhaite || genererMotDePasse())}" />
          <button type="button" class="pwd-toggle" id="toggle-create-pwd">${ICONS.eye}</button>
        </div>
      </div>
      <p class="muted-dark" style="font-size:12px;margin-top:8px;">${d.identifiantSouhaite || d.mdpSouhaite? "Pré-rempli avec ce que le membre a demandé, modifiable avant validation." : "Identifiant et mot de passe pré-remplis selon la règle habituelle, modifiables avant validation."}</p>
      <p id="create-feedback" style="display:none;font-size:13px;margin-top:8px;"></p>
      <div style="height:14px;"></div>
      <button class="btn btn-primary" id="btn-confirm-create">Créer le compte</button>
    </div>
  `;
}

function attachDemandesListeners(){
  if(creatingFrom){
    document.getElementById("btn-cancel-creation").addEventListener("click", ()=>{ creatingFrom=null; render(); });
    const pwdInput = document.getElementById("create-password");
    const toggleBtn = document.getElementById("toggle-create-pwd");
    toggleBtn.addEventListener("click", ()=>{
      pwdInput.type = pwdInput.type==="password" ? "text" : "password";
    });
    document.getElementById("btn-confirm-create").addEventListener("click", async ()=>{
      const identifiant = document.getElementById("create-identifiant").value.trim();
      const password = pwdInput.value;
      const feedback = document.getElementById("create-feedback");
      feedback.style.display = "none";
      if(!identifiant || password.length < PWD_MIN){
        feedback.textContent = "Identifiant requis, mot de passe de 10 caractères minimum.";
        feedback.style.color = "var(--coral)"; feedback.style.display = "block";
        return;
      }
      const email = loginToEmail(identifiant);
      try{
        const secondaryAuth = getSecondaryFirebaseApp().auth();
        const cred = await secondaryAuth.createUserWithEmailAndPassword(email, password);
        const newUid = cred.user.uid;
        await secondaryAuth.signOut();

        const newProfile = {
          prenom: creatingFrom.prenom,
          naissance: "",
          situation: "celibataire",
          nombreRevenus: 1,
          aEnfants: false,
          enfants: [],
          consentementAdmin: false,
          email: creatingFrom.email,
          mdpDefaut: new Date().toISOString(), // à changer à la première connexion
        };
        await enregistrerNouveauMembre(newUid, newProfile, identifiant, password);
        await fbDb.collection("demandes").doc(creatingFrom.id).set({ statut:"traitee", identifiantCree:identifiant, mdpSouhaite:firebase.firestore.FieldValue.delete() }, { merge:true });

        demandesList = demandesList.map(x=> x.id===creatingFrom.id? {...x, statut:"traitee", identifiantCree:identifiant} : x);
        creatingFrom = null;
        membersList = null; // pour recharger la liste des membres si on y retourne
        render();
      }catch(e){
        feedback.textContent = translateAuthError(e.code);
        feedback.style.color = "var(--coral)"; feedback.style.display = "block";
      }
    });
    return;
  }
  if(demandesList === null){ loadDemandes(); return; }
  document.querySelectorAll("[data-create-from]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      creatingFrom = demandesList.find(d=>d.id===btn.dataset.createFrom) || null;
      render();
    });
  });
  document.querySelectorAll("[data-toggle-demande]").forEach(el=>{
    el.addEventListener("click", ()=>{
      const id = el.dataset.toggleDemande;
      demandeExpandedId = demandeExpandedId===id ? null : id;
      render();
    });
  });
}

/* ---------------------------------- RÉSERVATIONS ---------------------------------- */
async function loadReservations(){
  reservationsList = "loading"; render();
  try{
    const snap = await fbDb.collection("reservations").orderBy("creeLe","desc").get();
    const list = [];
    snap.forEach(doc=> list.push({ id: doc.id, ...doc.data() }));
    reservationsList = list;
  }catch(e){ console.error(e); reservationsList = []; }
  render();
}

function renderReservations(){
  if(reservationsList === null || reservationsList === "loading"){
    return "";
  }
  const nouvelles = reservationsList.filter(r=>r.statut!=="traitee");
  const traitees = reservationsList.filter(r=>r.statut==="traitee");
  return `
    <h3 class="display" style="font-size:16px;margin-bottom:10px;">Demandes de rendez-vous (${nouvelles.length})</h3>
    ${nouvelles.length===0? `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Aucune demande pour l'instant.</p></div>` :
      nouvelles.map(r=>`
      <div class="card" style="margin-bottom:10px;">
        <div class="between">
          <div>
            <strong>${esc(r.prenom)} ${esc(r.nom)}</strong>
            <p class="muted-dark" style="font-size:12px;margin:2px 0 0;"><a href="mailto:${esc(r.email)}">${esc(r.email)}</a> · <a href="tel:${esc(r.gsm)}">${esc(r.gsm)}</a></p>
            <p class="muted" style="font-size:13px;margin:6px 0 0;">Souhaité : ${esc(r.dateSouhaitee)}</p>
            ${r.message? `<p class="muted-dark" style="font-size:13px;margin:4px 0 0;">${esc(r.message)}</p>` : ""}
          </div>
          <button class="btn btn-ghost" data-mark-reservation="${r.id}">Marquer traité</button>
        </div>
      </div>`).join("")}
    ${traitees.length>0? `
    <h3 class="display" style="font-size:16px;margin:20px 0 10px;">Traitées (${traitees.length})</h3>
    ${traitees.map(r=>`
      <div class="card" style="margin-bottom:8px;opacity:.7;">
        <strong>${esc(r.prenom)} ${esc(r.nom)}</strong>
        <span class="muted-dark" style="font-size:12px;margin-left:8px;">${esc(r.dateSouhaitee)}</span>
      </div>`).join("")}` : ""}
  `;
}
function attachReservationsListeners(){
  if(reservationsList === null){ loadReservations(); return; }
  document.querySelectorAll("[data-mark-reservation]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.markReservation;
      await fbDb.collection("reservations").doc(id).update({ statut:"traitee" }).catch(()=>{});
      reservationsList = reservationsList.map(r=> r.id===id? {...r, statut:"traitee"} : r);
      render();
    });
  });
}

/* ---------------------------------- MESSAGES (page Contact) ---------------------------------- */
async function loadMessages(){
  messagesList = "loading"; render();
  try{
    const snap = await fbDb.collection("contacts").orderBy("creeLe","desc").get();
    const list = [];
    snap.forEach(doc=> list.push({ id: doc.id, ...doc.data() }));
    messagesList = list;
  }catch(e){ console.error(e); messagesList = []; }
  render();
}

function renderMessages(){
  if(messagesList === null || messagesList === "loading"){
    return "";
  }
  const nouveaux = messagesList.filter(m=>m.statut!=="traite");
  const traites = messagesList.filter(m=>m.statut==="traite");
  return `
    <h3 class="display" style="font-size:16px;margin-bottom:10px;">Nouveaux messages (${nouveaux.length})</h3>
    ${nouveaux.length===0? `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Aucun message pour l'instant.</p></div>` :
      nouveaux.map(m=>`
      <div class="card" style="margin-bottom:10px;">
        <div class="between">
          <div>
            <strong>${esc(m.prenom)} ${esc(m.nom)}</strong>
            <p class="muted-dark" style="font-size:12px;margin:2px 0 0;"><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></p>
            <p class="muted" style="font-size:13px;margin:6px 0 0;">${esc(m.message)}</p>
          </div>
          <button class="btn btn-ghost" data-mark-message="${m.id}">Marquer traité</button>
        </div>
      </div>`).join("")}
    ${traites.length>0? `
    <h3 class="display" style="font-size:16px;margin:20px 0 10px;">Traités (${traites.length})</h3>
    ${traites.map(m=>`
      <div class="card" style="margin-bottom:8px;opacity:.7;">
        <strong>${esc(m.prenom)} ${esc(m.nom)}</strong>
      </div>`).join("")}` : ""}
  `;
}
function attachMessagesListeners(){
  if(messagesList === null){ loadMessages(); return; }
  document.querySelectorAll("[data-mark-message]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.markMessage;
      await fbDb.collection("contacts").doc(id).update({ statut:"traite" }).catch(()=>{});
      messagesList = messagesList.map(m=> m.id===id? {...m, statut:"traite"} : m);
      render();
    });
  });
}

/* ---------------------------------- LIVRE D'OR ---------------------------------- */
async function loadLivreOr(){
  livreOrList = "loading"; render();
  try{
    const snap = await fbDb.collection("livreOr").orderBy("creeLe","desc").get();
    const list = [];
    snap.forEach(doc=> list.push({ id: doc.id, ...doc.data() }));
    livreOrList = list;
  }catch(e){ console.error(e); livreOrList = []; }
  render();
}

function renderLivreOr(){
  if(livreOrList === null || livreOrList === "loading"){
    return "";
  }
  const nouveaux = livreOrList.filter(e=>e.statut==="nouveau");
  const valides = livreOrList.filter(e=>e.statut==="valide");
  return `
    <h3 class="display" style="font-size:16px;margin-bottom:10px;">À valider (${nouveaux.length})</h3>
    ${nouveaux.length===0? `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Rien en attente.</p></div>` :
      nouveaux.map(e=>`
      <div class="card" style="margin-bottom:10px;">
        <p style="font-size:14px;margin:0 0 6px;">${esc(e.message)}</p>
        <p class="muted-dark" style="font-size:12px;margin:0 0 10px;">— ${esc(e.prenom)}</p>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-primary" data-valider-lo="${e.id}">Valider</button>
          <button class="btn btn-ghost" data-refuser-lo="${e.id}">Refuser</button>
        </div>
      </div>`).join("")}

    <h3 class="display" style="font-size:16px;margin:20px 0 10px;">Publiés (${valides.length})</h3>
    ${valides.length===0? `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Aucun message publié pour l'instant.</p></div>` :
      valides.map(e=>`
      <div class="card" style="margin-bottom:8px;">
        <div class="between">
          <div>
            <p style="font-size:13px;margin:0 0 4px;">${esc(e.message)}</p>
            <p class="muted-dark" style="font-size:12px;margin:0;">— ${esc(e.prenom)}</p>
          </div>
          <button class="icon-btn" data-retirer-lo="${e.id}" title="Retirer de la publication">${ICONS.trash}</button>
        </div>
      </div>`).join("")}
  `;
}
function attachLivreOrListeners(){
  if(livreOrList === null){ loadLivreOr(); return; }
  document.querySelectorAll("[data-valider-lo]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.validerLo;
      await fbDb.collection("livreOr").doc(id).update({ statut:"valide" }).catch(()=>{});
      livreOrList = livreOrList.map(e=> e.id===id? {...e, statut:"valide"} : e);
      render();
    });
  });
  document.querySelectorAll("[data-refuser-lo]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.refuserLo;
      await fbDb.collection("livreOr").doc(id).delete().catch(()=>{});
      livreOrList = livreOrList.filter(e=> e.id!==id);
      render();
    });
  });
  document.querySelectorAll("[data-retirer-lo]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.retirerLo;
      if(!confirm("Retirer définitivement ce message publié ?")) return;
      await fbDb.collection("livreOr").doc(id).delete().catch(()=>{});
      livreOrList = livreOrList.filter(e=> e.id!==id);
      render();
    });
  });
}

/* ---------------------------------- CONSEILS (page publique) ---------------------------------- */
const CONSEILS_SEED = [
  {titre:"1. Épargnez dès que le salaire arrive", texte:"Si vous attendez la fin du mois pour mettre de côté ce qu'il reste, il ne reste souvent rien. Programmez un ordre permanent vers votre compte d'épargne le jour du salaire, même pour un petit montant. Vous vous habituez à vivre avec le reste."},
  {titre:"2. Établissez un budget mensuel réaliste", texte:"Listez vos revenus fixes et toutes vos charges : loyer ou crédit, énergie, assurances, alimentation, transport. Vous saurez combien il vous reste vraiment à dépenser chaque mois."},
  {titre:"3. Prévoyez un fonds d'urgence", texte:"Visez 3 à 6 mois de dépenses, sur un compte séparé de votre épargne « projets ». Une panne de voiture ou une chaudière à remplacer se paie alors sans crédit."},
  {titre:"4. Mensualisez vos charges annuelles", texte:"Assurances, taxes, entretien de la chaudière : divisez chaque facture annuelle par 12 et mettez ce montant de côté tous les mois. Aurya fait ce calcul pour vous."},
  {titre:"5. Distinguez besoins et envies", texte:"Avant un achat, demandez-vous s'il s'agit d'un besoin ou d'une envie. Les deux ont leur place, pas dans les mêmes proportions. Faites aussi le tri dans vos abonnements une à deux fois par an : certains sont oubliés et continuent d'être prélevés."},
  {titre:"6. La règle des 24 heures", texte:"Un achat non prévu et non urgent vous tente ? Laissez-le dans le panier et attendez demain. Si vous le voulez toujours et que vous pouvez vous le permettre, achetez-le. Sinon, vous venez d'éviter une dépense."},
];

/* Un conseil par mois, le 1er, mis en ligne tout seul à sa date (demande d'Hélène, 24/12/2026) */
const CONSEILS_MENSUELS = [
  {date:"2027-01-01", titre:"7. Faites le bilan de l'année passée", texte:"Reprenez vos extraits de compte de 2026. Notez vos trois plus grosses dépenses, logement mis à part. Vous saurez où regarder en premier si vous voulez alléger votre budget cette année."},
  {date:"2027-02-01", titre:"8. Relisez un contrat par semaine", texte:"Énergie, assurances, téléphone, internet : prenez un contrat par semaine ce mois-ci. Vérifiez le prix payé, comparez avec une autre offre et lisez les conditions de sortie avant de changer."},
  {date:"2027-03-01", titre:"9. Commencez à payer vos vacances maintenant", texte:"Des vacances à 900 € en juillet, c'est 225 € par mois si vous commencez en mars. En juin, il faudrait tout sortir d'un coup. Ouvrez une enveloppe « vacances » et versez-y un montant fixe chaque mois."},
  {date:"2027-04-01", titre:"10. Gardez vos preuves d'achat", texte:"Un ticket de caisse s'efface avec le temps. Prenez-le en photo le jour de l'achat et rangez l'image dans un dossier « garanties ». En cas de panne, vous retrouverez la date et le prix en quelques secondes."},
  {date:"2027-05-01", titre:"11. Prévoyez les repas de la semaine", texte:"Avant les courses, regardez ce qu'il reste dans le frigo et les armoires. Notez les repas de la semaine, puis faites votre liste. Vous achetez ce qui manque et vous jetez moins."},
  {date:"2027-06-01", titre:"12. Décidez avant de recevoir une prime", texte:"Pécule de vacances, prime ou remboursement : décidez de son usage avant qu'il arrive sur votre compte. Par exemple, la moitié pour un projet, 30 % pour la réserve et 20 % pour vous faire plaisir."},
  {date:"2027-07-01", titre:"13. Fixez un montant par jour en vacances", texte:"Vous avez 560 € pour 7 jours sur place ? Cela fait 80 € par jour. Si vous dépensez 60 € aujourd'hui, il vous reste 100 € pour demain. Notez le solde chaque soir."},
  {date:"2027-08-01", titre:"14. Faites l'inventaire avant la rentrée", texte:"Videz les cartables et les tiroirs avant d'aller au magasin. Cochez sur la liste de l'école ce que vous avez déjà. Achetez ensuite seulement ce qui manque."},
  {date:"2027-09-01", titre:"15. Additionnez vos petites dépenses", texte:"Une boisson à 3,50 € chaque jour de travail, c'est 70 € sur quatre semaines. Notez vos petits achats pendant un mois, puis choisissez ceux qui valent vraiment leur prix pour vous."},
  {date:"2027-10-01", titre:"16. Relevez vos compteurs chaque mois", texte:"Choisissez une date fixe et notez vos compteurs d'eau, de gaz et d'électricité. Une hausse inhabituelle se repère tôt : une fuite, un appareil en panne ou un chauffage mal réglé."},
  {date:"2027-11-01", titre:"17. Écrivez votre liste avant les promotions", texte:"Notez ce dont vous avez besoin et le prix habituel, avant l'arrivée des promotions. Le jour venu, comparez avec votre liste. Un article qui n'y figure pas reste une dépense en plus, même à moitié prix."},
  {date:"2027-12-01", titre:"18. Donnez un plafond aux fêtes", texte:"Fixez un montant total pour décembre, puis partagez-le : cadeaux, repas, déplacements, sorties. Quand vous dépassez dans une case, diminuez une autre. Janvier commencera plus légèrement."},
];
const dateConseilFr = d => new Date(d+"T12:00:00Z").toLocaleDateString('fr-BE', {day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Brussels'}).replace(/^1 /, "1er ");
/* Premier 1er du mois sans conseil prévu */
function prochainMoisLibre(){
  const pris = new Set(conseilsList.map(c=> String(c.dateParution||"").slice(0,7)));
  let [a,m] = jourBruxelles().split("-").map(Number);
  do { m++; if(m>12){ m = 1; a++; } } while(pris.has(`${a}-${String(m).padStart(2,"0")}`));
  return `${a}-${String(m).padStart(2,"0")}-01`;
}

async function loadConseilsAdmin(){
  conseilsList = "loading"; render();
  try{
    const snap = await fbDb.collection("conseils").get();
    const list = [];
    snap.forEach(doc=> list.push({ id: doc.id, ...doc.data() }));
    list.sort((a,b)=> (a.ordre||0)-(b.ordre||0));
    conseilsList = list;
  }catch(e){ console.error(e); conseilsList = []; }
  render();
}

function renderConseilsAdmin(){
  if(conseilsList === null || conseilsList === "loading"){
    return "";
  }
  const formCard = (c, idPrefix) => `
    <div class="card" style="margin-bottom:16px;">
      <div class="field"><span>Titre</span><input id="${idPrefix}-titre" value="${esc(c.titre||'')}" /></div>
      <div style="height:10px;"></div>
      <div class="field"><span>Texte</span><textarea id="${idPrefix}-texte" rows="4" style="width:100%;background:var(--bg-deep);border:1px solid var(--card-lighter);color:var(--cream);border-radius:12px;padding:10px 12px;font-family:'Inter';font-size:14px;">${esc(c.texte||'')}</textarea></div>
      <div style="height:10px;"></div>
      <div class="field"><span>Mise en ligne le (vide : tout de suite)</span><input id="${idPrefix}-date" type="date" value="${esc(c.dateParution||'')}" /></div>
      <div style="height:12px;"></div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-primary" data-save-conseil="${idPrefix}">Enregistrer</button>
        <button class="btn btn-ghost" data-cancel-conseil>Annuler</button>
      </div>
    </div>`;

  const addBtn = editingConseilId==="new" ? formCard({titre:"",texte:"",dateParution:prochainMoisLibre()}, "new") :
    `<button class="btn btn-primary" id="btn-nouveau-conseil" style="margin-bottom:16px;">Ajouter un conseil</button>`;

  const seedBtn = conseilsList.length===0 ? `<button class="btn btn-ghost" id="btn-seed-conseils" style="margin-bottom:16px;margin-left:8px;">Charger les 6 conseils de base</button>` : "";

  const aCorriger = conseilsList.filter(c=> /^[1-6]\. /.test(c.titre||"") && !CONSEILS_SEED.some(x=> x.titre===c.titre));
  const majBtn = aCorriger.length ? `<button class="btn btn-ghost" id="btn-maj-conseils" style="margin-bottom:16px;margin-left:8px;">Installer les ${aCorriger.length} conseils corrigés (vouvoiement)</button>` : "";

  const mensuels = CONSEILS_MENSUELS.filter(x=> !conseilsList.some(c=> c.id===x.date));
  const mensBtn = conseilsList.length && mensuels.length ? `<button class="btn btn-ghost" id="btn-conseils-mensuels" style="margin-bottom:16px;margin-left:8px;">Programmer les ${mensuels.length} conseils du mois</button>` : "";
  // Prévenir quand il ne reste plus de conseil programmé d'ici deux mois
  const dernier = conseilsList.filter(c=> c.statut==="publie" && !conseilParu(c)).map(c=> c.dateParution).sort().pop();
  const bientotVide = !dernier || (new Date(dernier) - Date.now()) < 60*86400000;
  const info = `<p class="${bientotVide?'compte-info erreur':'muted'}" id="info-conseils" style="font-size:14px;margin:0 0 14px;">${dernier ? `Un conseil paraît tout seul chaque 1er du mois. Dernier conseil programmé : ${dateConseilFr(dernier)}.` : "Aucun conseil n'est programmé pour les prochains mois."}${bientotVide ? " Pensez à en ajouter." : ""}</p>`;

  const items = conseilsList.map(c=>{
    if(editingConseilId===c.id) return formCard(c, c.id);
    const publie = c.statut === "publie", prevu = publie && !conseilParu(c);
    return `
    <div class="card" style="margin-bottom:10px;">
      <div class="between">
        <div>
          <strong style="font-size:14px;">${esc(c.titre||'')}</strong>
          <span class="${publie?'consent-yes':'consent-no'}" style="font-size:11px;margin-left:8px;">${prevu? 'Programmé le '+esc(dateConseilFr(c.dateParution)) : publie? 'Publié'+(c.dateParution? ' le '+esc(dateConseilFr(c.dateParution)) : '') : 'Masqué'}</span>
          <p class="muted-dark" style="font-size:12px;margin:6px 0 0;max-width:520px;">${esc((c.texte||'').slice(0,140))}${(c.texte||'').length>140?'…':''}</p>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <button class="btn btn-ghost" data-edit-conseil="${c.id}">Modifier</button>
        <button class="btn btn-ghost" data-toggle-conseil="${c.id}">${publie? 'Masquer':'Publier'}</button>
        <button class="btn btn-ghost" data-delete-conseil="${c.id}">Supprimer</button>
      </div>
    </div>`;
  }).join("");

  return `${info}${addBtn}${seedBtn}${majBtn}${mensBtn}${items || `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Aucun conseil pour l'instant.</p></div>`}`;
}

function attachConseilsAdminListeners(){
  if(conseilsList === null){ loadConseilsAdmin(); return; }

  const seedBtn = document.getElementById("btn-seed-conseils");
  if(seedBtn) seedBtn.addEventListener("click", async ()=>{
    seedBtn.disabled = true; seedBtn.textContent = "Un instant...";
    const batch = fbDb.batch();
    CONSEILS_SEED.forEach((c, i)=>{
      const ref = fbDb.collection("conseils").doc();
      batch.set(ref, { titre:c.titre, texte:c.texte, statut:"publie", ordre:i, creeLe:new Date().toISOString() });
    });
    await batch.commit().catch(()=>{});
    conseilsList = null;
    loadConseilsAdmin();
  });

  const maj = document.getElementById("btn-maj-conseils");
  if(maj) maj.addEventListener("click", async ()=>{
    if(!confirm("Remplacer le texte des conseils 1 à 6 par la version corrigée ?")) return;
    maj.disabled = true;
    try{
      for(const c of conseilsList){
        const x = /^[1-6]\. /.test(c.titre||"") && CONSEILS_SEED.find(k=> k.titre[0]===c.titre[0]);
        if(x) await fbDb.collection("conseils").doc(c.id).update({ titre:x.titre, texte:x.texte });
      }
    }catch(e){ console.error(e); alert("Mise à jour incomplète. Réessayez."); }
    conseilsList = null; loadConseilsAdmin();
  });

  const mens = document.getElementById("btn-conseils-mensuels");
  if(mens) mens.addEventListener("click", async ()=>{
    mens.disabled = true;
    const lot = fbDb.batch();
    CONSEILS_MENSUELS.forEach((x,i)=>{
      if(conseilsList.some(c=> c.id===x.date)) return;
      lot.set(fbDb.collection("conseils").doc(x.date), { titre:x.titre, texte:x.texte, statut:"publie", ordre:6+i, dateParution:x.date, creeLe:new Date().toISOString() });
    });
    try{ await lot.commit(); }catch(e){ console.error(e); alert("Ajout refusé. Réessayez."); }
    conseilsList = null; loadConseilsAdmin();
  });

  const newBtn = document.getElementById("btn-nouveau-conseil");
  if(newBtn) newBtn.addEventListener("click", ()=>{ editingConseilId = "new"; render(); });

  document.querySelectorAll("[data-edit-conseil]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ editingConseilId = btn.dataset.editConseil; render(); });
  });
  document.querySelectorAll("[data-cancel-conseil]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ editingConseilId = null; render(); });
  });
  document.querySelectorAll("[data-save-conseil]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const prefix = btn.dataset.saveConseil;
      const titre = document.getElementById(`${prefix}-titre`).value.trim();
      const texte = document.getElementById(`${prefix}-texte`).value.trim();
      if(!titre || !texte) return;
      const dateParution = document.getElementById(`${prefix}-date`).value;
      if(prefix === "new"){
        const ordre = conseilsList.length;
        await fbDb.collection("conseils").add({ titre, texte, dateParution, statut:"publie", ordre, creeLe:new Date().toISOString() }).catch(()=>{});
      } else {
        await fbDb.collection("conseils").doc(prefix).update({ titre, texte, dateParution }).catch(()=>{});
      }
      editingConseilId = null;
      conseilsList = null;
      loadConseilsAdmin();
    });
  });
  document.querySelectorAll("[data-toggle-conseil]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.toggleConseil;
      const c = conseilsList.find(x=>x.id===id);
      const nouveauStatut = c.statut==="publie" ? "masque" : "publie";
      await fbDb.collection("conseils").doc(id).update({ statut: nouveauStatut }).catch(()=>{});
      conseilsList = conseilsList.map(x=> x.id===id? {...x, statut:nouveauStatut} : x);
      render();
    });
  });
  document.querySelectorAll("[data-delete-conseil]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id = btn.dataset.deleteConseil;
      if(!confirm("Supprimer définitivement ce conseil ?")) return;
      await fbDb.collection("conseils").doc(id).delete().catch(()=>{});
      conseilsList = conseilsList.filter(x=> x.id!==id);
      render();
    });
  });
}

async function enregistrerNouveauMembre(uid, profil, identifiant, mdp){
  await fbDb.collection("auryaUsers").doc(uid).set({ profile:profil, items:[], projects:[], actuals:{} });
  await fbDb.collection("membres_fiches").doc(uid).set({ prenom:profil.prenom, email:profil.email||"", consentementAdmin:false, suppressionDemandee:false, derniereConnexion:"", vuLe:new Date(), archived:false });
  await fbDb.collection("mots_de_passe").doc(uid).set({ identifiant, mdp, majLe:new Date().toISOString() });
  coffre = null;
}

/* ---------------------------------- COMPTES ADMIN (super admin seul) ---------------------------------- */
let adminsList = null, adminCree = null;
function renderAdmins(){
  if(adminsList === null) return "";
  return `
    ${adminsList.map(a=>`<div class="card between"><strong>${esc(a.identifiant || (a.id===currentUser.uid? "HeleneL" : "Compte admin"))}</strong><span class="status-badge">${estRoleSuper(a)? "Super Admin" : "Admin"}</span></div>`).join("")}
    ${adminCree? `<div class="card dashed"><p style="margin:0 0 6px;"><strong>Compte créé.</strong> À noter maintenant :</p><p style="margin:0;">Identifiant : <strong>${esc(adminCree.identifiant)}</strong><br>Mot de passe par défaut : <strong>${esc(adminCree.mdp)}</strong></p><p class="muted" style="font-size:13px;margin:8px 0 0;">Il est à changer à la première connexion. L'onglet « Mots de passe » garde toujours l'actuel.</p></div>` : ""}
    <div class="card"><h3 class="display" style="font-size:16px;margin-bottom:8px;">Créer un compte admin</h3>
      <p class="muted" style="font-size:14px;">Pour le travail courant : membres, messages, blog, conseils. Ce compte ne voit ni les mots de passe ni les comptes admin.</p>
      <div class="field"><label for="adm-id">Identifiant</label><input id="adm-id" value="${adminsList.some(a=>a.identifiant==="Admin")? "" : "Admin"}" /></div>
      <p class="compte-info" id="adm-info" role="status" hidden></p><div style="height:12px;"></div>
      <button class="btn btn-primary" id="adm-creer">Créer le compte</button></div>`;
}
function attachAdminsListeners(){
  if(adminsList === null){
    fbDb.collection("admins").get().then(s=>{ const l = []; s.forEach(d=> l.push({ id:d.id, ...d.data() })); adminsList = l; }).catch(e=>{ console.error(e); adminsList = []; }).then(render);
    return;
  }
  document.getElementById("adm-creer").addEventListener("click", async (ev)=>{
    const identifiant = document.getElementById("adm-id").value.trim(), btn = ev.currentTarget;
    const info = t=>{ const el = document.getElementById("adm-info"); el.textContent = t; el.className = "compte-info erreur"; el.hidden = false; };
    if(!slugifyId(identifiant)){ info("Indiquez un identifiant."); return; }
    btn.disabled = true;
    try{
      const mdp = genererMotDePasse(), auth2 = getSecondaryFirebaseApp().auth();
      const cred = await auth2.createUserWithEmailAndPassword(loginToEmail(identifiant), mdp), uid = cred.user.uid;
      await auth2.signOut();
      const maintenant = new Date().toISOString();
      await fbDb.collection("admins").doc(uid).set({ role:"admin", identifiant, mdpDefaut:maintenant });
      await fbDb.collection("mots_de_passe").doc(uid).set({ identifiant, mdp, majLe:maintenant });
      adminCree = { identifiant, mdp }; adminsList = null; coffre = null; render();
    }catch(e){ info(translateAuthError(e.code)); btn.disabled = false; }
  });
}

/* ---------------------------------- MOTS DE PASSE (coffre, super admin seul) ---------------------------------- */
let coffre = null;
async function chargerCoffre(){
  try{ const s = await fbDb.collection("mots_de_passe").get(); const l = []; s.forEach(d=> l.push({ uid:d.id, ...d.data() })); coffre = l; }
  catch(e){ console.error(e); coffre = []; }
  render();
}
function renderMotsDePasse(){
  if(coffre === null || !Array.isArray(membersList)) return "";
  if(coffre.length===0){
    return `<div class="card"><p class="muted" style="text-align:center;margin:0;">Le coffre est vide. Il garde le mot de passe actuel des comptes à identifiant. Les comptes créés avec une adresse e-mail n'y sont pas : ils se dépannent par e-mail.</p></div>`;
  }
  const withPwd = coffre.map(c=>({ ...c, profile:(membersList.find(m=>m.uid===c.uid)||{profile:{ prenom:c.identifiant }}).profile }));
  return `
    ${withPwd.map(m=>`
    <div class="card" style="margin-bottom:10px;">
      <p style="margin:0 0 8px;font-weight:600;font-size:14px;">${esc(m.profile.prenom||'(sans prénom)')}</p>
      <div style="display:flex;flex-wrap:wrap;gap:16px;">
        <div>
          <p class="muted-dark" style="font-size:11px;margin:0 0 2px;">Identifiant</p>
          <p style="font-size:13px;margin:0;word-break:break-all;">${esc(m.identifiant||'')}</p>
        </div>
        <div>
          <p class="muted-dark" style="font-size:11px;margin:0 0 2px;">Mot de passe</p>
          <p style="font-size:13px;margin:0;display:flex;align-items:center;gap:6px;">
            <span class="pwd-masked" data-pwd="${esc(m.mdp)}">••••••••</span>
            <button class="icon-btn" data-toggle-pwd style="padding:2px;">${ICONS.eye}</button>
          </p>
        </div>
        <div>
          <p class="muted-dark" style="font-size:11px;margin:0 0 2px;">Dernière connexion</p>
          <p style="font-size:12px;color:var(--muted-dark);margin:0;">${formatDerniereConnexion(m.profile.derniereConnexion)}</p>
        </div>
      </div>
    </div>`).join("")}
  `;
}
function attachMotsDePasseListeners(){
  if(membersList === null){ loadMembers(); return; }
  if(!Array.isArray(membersList)) return;
  if(coffre === null){ chargerCoffre(); return; }
  document.querySelectorAll("[data-toggle-pwd]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const span = btn.previousElementSibling;
      span.textContent = span.textContent.includes("•") ? span.dataset.pwd : "••••••••";
    });
  });
}

/* ---------------------------------- AJOUTER UN MEMBRE ---------------------------------- */
function renderAjouterMembre(){
  return `
    <div class="card">
      <h3 class="display" style="font-size:16px;margin-bottom:10px;">Créer un nouveau membre</h3>
      <div class="field"><span>Prénom</span><input id="add-prenom" /></div>
      <div style="height:10px;"></div>
      <div class="field"><span>Nom</span><input id="add-nom" /></div>
      <div style="height:10px;"></div>
      <div class="field"><span>E-mail de contact</span><input id="add-email" type="email" /></div>
      <div style="height:14px;"></div>
      <button class="btn btn-primary" id="btn-generate-creds">Générer identifiant &amp; mot de passe →</button>
    </div>
    <div id="add-creds-zone"></div>
  `;
}
function attachAjouterMembreListeners(){
  document.getElementById("btn-generate-creds").addEventListener("click", ()=>{
    const prenom = document.getElementById("add-prenom").value.trim();
    const nom = document.getElementById("add-nom").value.trim();
    const email = document.getElementById("add-email").value.trim();
    if(!prenom){ alert("Indiquez au moins le prénom."); return; }
    const identifiant = email.includes("@") ? email : genererIdentifiant(prenom, nom);
    const password = genererMotDePasse();
    const zone = document.getElementById("add-creds-zone");
    zone.innerHTML = `
      <div class="card" style="margin-top:16px;">
        <div class="field"><span>Identifiant</span><input id="add-identifiant" value="${esc(identifiant)}" /></div>
        <div style="height:10px;"></div>
        <div class="field">
          <span>Mot de passe</span>
          <div class="pwd-field">
            <input id="add-password" type="password" value="${esc(password)}" />
            <button type="button" class="pwd-toggle" id="toggle-add-pwd">${ICONS.eye}</button>
          </div>
        </div>
        <p id="add-feedback" style="display:none;font-size:13px;margin-top:8px;"></p>
        <div style="height:14px;"></div>
        <button class="btn btn-primary" id="btn-confirm-add">Créer le compte</button>
      </div>`;
    document.getElementById("toggle-add-pwd").addEventListener("click", ()=>{
      const pwdInput = document.getElementById("add-password");
      pwdInput.type = pwdInput.type==="password" ? "text" : "password";
    });
    document.getElementById("btn-confirm-add").addEventListener("click", async ()=>{
      const idVal = document.getElementById("add-identifiant").value.trim();
      const pwdVal = document.getElementById("add-password").value;
      const feedback = document.getElementById("add-feedback");
      if(!idVal || pwdVal.length < PWD_MIN){
        feedback.textContent = "Identifiant requis, mot de passe de 10 caractères minimum.";
        feedback.style.color = "var(--coral)"; feedback.style.display="block";
        return;
      }
      try{
        const secondaryAuth = getSecondaryFirebaseApp().auth();
        const cred = await secondaryAuth.createUserWithEmailAndPassword(loginToEmail(idVal), pwdVal);
        const newUid = cred.user.uid;
        await secondaryAuth.signOut();
        const newProfile = {
          prenom, naissance:"", situation:"celibataire", nombreRevenus:1,
          aEnfants:false, enfants:[], consentementAdmin:false,
          email, mdpDefaut: new Date().toISOString(),
        };
        await enregistrerNouveauMembre(newUid, newProfile, idVal, pwdVal);
        membersList = null;
        feedback.textContent = "Compte créé avec succès !";
        feedback.style.color = "var(--green)"; feedback.style.display="block";
      }catch(e){
        feedback.textContent = translateAuthError(e.code);
        feedback.style.color = "var(--coral)"; feedback.style.display="block";
      }
    });
  });
}

/* ---------------------------------- CONTENU DU SITE (page d'accueil) ---------------------------------- */
let siteContent = null;

let extraTexts = null; // { histoire, apropos, conseils, roi }

async function loadSiteContent(){
  siteContent = "loading"; render();
  try{
    const [histSnap, aproposSnap, roiSnap, ch] = await Promise.all([
      fbDb.collection("siteContent").doc("histoire").get(),
      fbDb.collection("siteContent").doc("apropos").get(),
      fbDb.collection("siteContent").doc("roi").get(),
      chargerCharte(fbDb),
    ]);
    charteCourante = ch;
    siteContent = "pret";
    extraTexts = {
      histoire: (histSnap.exists && histSnap.data().texte) ? histSnap.data().texte : DEFAULT_HISTOIRE,
      apropos: (aproposSnap.exists && aproposSnap.data().texte) ? aproposSnap.data().texte : DEFAULT_APROPOS,
      roi: (roiSnap.exists && roiSnap.data().texte) ? roiSnap.data().texte : DEFAULT_ROI,
    };
  }catch(e){ console.error(e); siteContent = "pret"; extraTexts = { histoire: DEFAULT_HISTOIRE, apropos: DEFAULT_APROPOS, roi: DEFAULT_ROI }; }
  render();
}

function renderContenuSite(){
  if(siteContent === null || siteContent === "loading"){
    return "";
  }
  return `
    <p class="muted" style="font-size:14px;margin-bottom:16px;">Textes de la page « Notre histoire » et règlement. L'accueil est écrit dans la page elle-même, pour s'afficher d'un coup et être lu par Google.</p>

    <div class="card" style="margin-bottom:16px;">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Page "Notre histoire"</h3>
      <p class="muted-dark" style="font-size:12px;margin-bottom:10px;">Séparez les paragraphes par une ligne vide.</p>
      <textarea id="c-histoire" rows="8" style="width:100%;background:var(--bg-deep);border:1px solid var(--card-lighter);color:var(--cream);border-radius:12px;padding:10px 12px;font-family:'Inter';font-size:14px;">${esc(extraTexts.histoire)}</textarea>
    </div>

    <div class="card" style="margin-bottom:16px;">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Page "À propos"</h3>
      <textarea id="c-apropos" rows="6" style="width:100%;background:var(--bg-deep);border:1px solid var(--card-lighter);color:var(--cream);border-radius:12px;padding:10px 12px;font-family:'Inter';font-size:14px;">${esc(extraTexts.apropos)}</textarea>
    </div>

    <p class="muted-dark" style="font-size:12px;margin-bottom:16px;">La page "Conseils" se gère maintenant depuis son propre onglet, conseil par conseil.</p>

    <div class="card" style="margin-bottom:16px;">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Règlement d'ordre intérieur (ROI)</h3>
      <p class="muted-dark" style="font-size:12px;margin-bottom:10px;">Ce texte doit être lu et accepté par chaque membre avant son premier accès à l'application.</p>
      <textarea id="c-roi" rows="10" style="width:100%;background:var(--bg-deep);border:1px solid var(--card-lighter);color:var(--cream);border-radius:12px;padding:10px 12px;font-family:'Inter';font-size:14px;">${esc(extraTexts.roi)}</textarea>
    </div>

    <p id="content-feedback" style="display:none;font-size:13px;margin-bottom:10px;"></p>
    <button class="btn btn-primary" id="btn-save-content">Enregistrer et publier</button>

    <div class="card" style="margin-top:28px;">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Charte du membre</h3>
      <p class="muted" style="font-size:14px;margin-bottom:10px;">${charteCourante ? `Version ${Number(charteCourante.version)} en vigueur${charteCourante.creeLe && charteCourante.creeLe.toDate ? `, publiée le ${dateHeureFr(charteCourante.creeLe.toDate())}` : ""}. Chaque membre la valide à chaque changement de mot de passe, donc au moins une fois par trimestre. Une nouvelle version est à valider dès la prochaine connexion. Les anciennes versions restent gardées.` : "Aucune charte publiée. Dès la publication, chaque membre la valide à sa prochaine connexion."}</p>
      <p class="muted" style="font-size:12px;margin-bottom:8px;">Séparez les points par une ligne vide. La première ligne de chaque point sert de titre.</p>
      <textarea id="c-charte" rows="16" style="width:100%;background:var(--bg-deep);border:1px solid var(--card-lighter);color:var(--cream);border-radius:12px;padding:10px 12px;font-family:'Inter';font-size:14px;">${esc(charteCourante ? charteCourante.texte : DEFAULT_CHARTE)}</textarea>
      <p class="compte-info erreur" id="charte-feedback" role="status" hidden></p>
      <button class="btn btn-primary" id="btn-charte-publier" style="margin-top:12px;">Publier la version ${charteCourante ? Number(charteCourante.version)+1 : 1}</button>
    </div>
  `;
}

function attachContenuSiteListeners(){
  if(siteContent === null){ loadSiteContent(); return; }
  const saveBtn = document.getElementById("btn-save-content");
  if(!saveBtn) return;
  document.getElementById("btn-charte-publier").addEventListener("click", async (ev)=>{
    const btn = ev.currentTarget, info = t=>{ const el = document.getElementById("charte-feedback"); el.textContent = t; el.hidden = false; };
    const texte = document.getElementById("c-charte").value.trim();
    if(!texte) return info("Le texte est vide.");
    if(charteCourante && texte === charteCourante.texte) return info("Le texte n'a pas changé.");
    const version = charteCourante ? charteCourante.version+1 : 1;
    if(btn.dataset.sur !== texte){ // confirmation dans la page : un second clic, sur le même texte
      btn.dataset.sur = texte; btn.textContent = `Confirmer la version ${version}`;
      return info(`Chaque membre devra valider la version ${version}. Elle ne pourra plus être modifiée. Cliquez encore une fois pour confirmer.`);
    }
    btn.disabled = true;
    try{
      await fbDb.collection("charte_versions").doc(String(version)).set({ version, texte, creeLe: firebase.firestore.FieldValue.serverTimestamp() });
      membersList = null; siteContent = null; loadSiteContent();
    }catch(e){ console.error(e); info("Publication refusée. Rechargez la page, puis réessayez."); btn.disabled = false; }
  });
  saveBtn.addEventListener("click", async ()=>{
    const feedback = document.getElementById("content-feedback");
    try{
      const histoire = document.getElementById("c-histoire").value.trim() || DEFAULT_HISTOIRE;
      const apropos = document.getElementById("c-apropos").value.trim() || DEFAULT_APROPOS;
      const roi = document.getElementById("c-roi").value.trim() || DEFAULT_ROI;
      await Promise.all([
        fbDb.collection("siteContent").doc("histoire").set({ texte: histoire }, { merge:true }),
        fbDb.collection("siteContent").doc("apropos").set({ texte: apropos }, { merge:true }),
        fbDb.collection("siteContent").doc("roi").set({ texte: roi }, { merge:true }),
      ]);
      extraTexts = { ...extraTexts, histoire, apropos, roi };
      feedback.textContent = "Contenu publié sur le site.";
      feedback.style.color = "var(--green)"; feedback.style.display = "block";
    }catch(e){
      feedback.textContent = "Impossible d'enregistrer, réessayez.";
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
    }
  });
}

/* ---------------------------------- INIT ---------------------------------- */
document.getElementById("favicon-link").href = LOGO_MARK;
loadAll();

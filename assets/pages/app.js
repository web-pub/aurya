/* Projet : Aurya — Version V01-058. Script de la page app.html */
/* ---------------------------------- STATE ---------------------------------- */
let profile = null;
let items = [];
let projects = [];
let actuals = {};
let activeTab = "accueil";
let prefillProject = null;

let postesFormOpen = false;
let editingItemId = null;
let posteFormType = "revenu";
let posteFormCat = CATEGORIES_REVENU[0];

let projectsFormOpen = false;
let suggestionsOpen = true;
let selectionModeOn = false;
let selectedSuggestions = new Set(); // clés "type:idx"

let comparatifYear = new Date().getFullYear();
let comparatifChart = null;
let reelMonth = new Date().getMonth();
let reelExpandedCat = null;

/* appStage: "loading" | "onboarding" | "app" */
let appStage = "loading";

let fbAuth = null, fbDb = null, currentUser = null;
let isUserAlsoAdmin = false;
function userDocRef(){ return fbDb.collection("auryaUsers").doc(currentUser.uid); }

/* ---------------------------------- STORAGE (Firestore) ---------------------------------- */
async function loadUserDoc(){
  // Une erreur de lecture remonte : elle ne doit jamais passer pour « nouveau membre »
  const snap = await userDocRef().get({ source:"server" });
  return snap.exists ? snap.data() : null;
}
/* Le règlement a changé (point 3 : Hélène voit si le budget est en plus ou en moins).
   Chaque membre le relit et l'accepte ; rien n'est transmis avant. */
const ROI_VERSION = 4;
const roiAJour = p => !!p.roiAccepteLe && p.roiVersion === ROI_VERSION;
/* État du budget prévu, sans aucun montant : positif, negatif, vide, ou masque au choix du membre */
let etatEnvoye = null;
function etatBudget(){
  if(!roiAJour(profile)) return "";
  if(profile.masquerEtat) return "masque";
  return etatDuBudget(items, projects);
}
/* Fiche visible par l'admin : jamais de montant. Le budget reste dans auryaUsers. */
function majEtat(){ if(currentUser && profile && etatBudget() !== etatEnvoye) majFiche(); }
function majFiche(){
  if(!currentUser || !profile) return;
  const etat = etatBudget(); etatEnvoye = etat;
  fbDb.collection("membres_fiches").doc(currentUser.uid).set({
    prenom: String(profile.prenom||"").slice(0,100), email: String(profile.email||currentUser.email||"").slice(0,200),
    consentementAdmin: !!profile.consentementAdmin, suppressionDemandee: !!profile.suppressionDemandee,
    etatBudget: etat, derniereConnexion: new Date().toISOString(), vuLe: firebase.firestore.FieldValue.serverTimestamp(),
  }, { merge:true }).catch(e=>console.error(e));
}
function saveProfile(){ if(currentUser) userDocRef().set({ profile }, { merge:true }).then(majFiche).catch(e=>console.error(e)); }
function saveItems(){ if(currentUser) userDocRef().set({ items }, { merge:true }).then(majEtat).catch(e=>console.error(e)); }
function saveProjects(){ if(currentUser) userDocRef().set({ projects }, { merge:true }).then(majEtat).catch(e=>console.error(e)); }
function saveActuals(){ if(currentUser) userDocRef().set({ actuals }, { merge:true }).catch(e=>console.error(e)); }

/* ---------------------------------- INIT / SESSION ---------------------------------- */
function goToLogin(){ window.location.href = "connexion.html"; }

/* Détermine la prochaine étape obligatoire après chargement du profil :
   1) validation du ROI (toujours en premier, avant toute autre chose)
   2) renouvellement du mot de passe si expiré
   3) application normale */
/* Charte du membre : version en cours et date à laquelle ce membre l'a acceptée */
let charte = null, charteAccepteeLe = null;
async function lireCharte(){
  charte = await chargerCharte(fbDb); charteAccepteeLe = null;
  if(!charte) return;
  const l = (await accordsCharte(fbDb, currentUser.uid)).filter(a=> a.version === charte.version).map(a=> +a.le);
  if(l.length) charteAccepteeLe = new Date(Math.max(...l));
}
/* La charte se valide à chaque changement de mot de passe, donc au moins chaque trimestre (règle d'Hélène).
   Dix minutes de marge : l'accord est écrit juste avant le nouveau mot de passe. */
const charteAJour = p => !charte || (!!charteAccepteeLe && !(+charteAccepteeLe < new Date(p.pwdChangedAt||0) - 600000));
const accordRecent = ()=> !!charteAccepteeLe && Date.now() - charteAccepteeLe < 600000;

function nextStageAfterProfile(p){
  if(!roiAJour(p)) return "roi";
  if(p.mdpDefaut || motDePasseExpire(p)) return "pwdexpired"; // la charte est affichée sur ce même écran
  if(!charteAJour(p)) return "charte"; // nouvelle version, ou mot de passe changé ailleurs (profil, e-mail)
  return "app";
}

async function loadAll(){
  if(!initFirebaseApp()){
    document.getElementById("app").innerHTML = `<div class="center-screen"><p class="muted">Configuration Firebase manquante (assets/aurya-shared.js).</p></div>`;
    return;
  }
  fbAuth = firebase.auth();
  fbDb = firebase.firestore();
  fbAuth.onAuthStateChanged(async (user) => {
    if(!user){ goToLogin(); return; }
    currentUser = user;
    fbDb.collection("admins").doc(user.uid).get()
      .then(snap => { isUserAlsoAdmin = snap.exists; if(appStage==="app") render(); })
      .catch(()=>{});
    let data;
    try{ data = await loadUserDoc(); await lireCharte(); }
    catch(e){ console.error("Lecture impossible", e); appStage = "erreur"; render(); return; }
    if(data && data.profile){
      profile = data.profile; items = data.items||[]; projects = data.projects||[]; actuals = data.actuals||{};
      // Une réinitialisation par e-mail compte comme un changement de mot de passe
      const dateMdp = await dateMdpFirebase(user);
      if(dateMdp && (!profile.pwdChangedAt || new Date(dateMdp) - new Date(profile.pwdChangedAt) > 60000)){
        profile.pwdChangedAt = dateMdp; delete profile._pwdPlain;
        userDocRef().update({ "profile.pwdChangedAt": dateMdp, "profile._pwdPlain": firebase.firestore.FieldValue.delete() }).catch(()=>{});
      }
      if(profile.mdpDefaut && dateMdp && new Date(dateMdp) - new Date(profile.mdpDefaut) > 60000){
        delete profile.mdpDefaut; userDocRef().update({ "profile.mdpDefaut": firebase.firestore.FieldValue.delete() }).catch(()=>{});
      }
      majFiche();
      chargerNouveautes();
      appStage = nextStageAfterProfile(profile);
    } else {
      appStage = (compteAvecEmail(user) && !user.emailVerified) ? "verifemail" : "onboarding";
    }
    render();
  });
}

/* ---------------------------------- Adresse e-mail à confirmer (compte créé par le membre) ---------------------------------- */
function renderVerifEmail(){
  return `
  <div class="center-screen" style="background:radial-gradient(circle at 30% 20%, var(--card-light), var(--bg-deep) 70%);">
    <div class="onboard-box">
      <div style="text-align:center;margin-bottom:20px;"><img src="${LOGO_WORDMARK}" alt="Aurya" style="height:56px;" /></div>
      <div class="card">
        <h2 class="display" style="font-size:18px;margin-bottom:8px;">Confirmez votre adresse e-mail</h2>
        <p class="muted" style="font-size:14px;line-height:1.6;">Un lien vient d'être envoyé à <strong>${esc(currentUser.email)}</strong>. Ouvrez-le, puis revenez ici. Pensez à regarder dans les indésirables.</p>
        <p class="compte-info" id="verif-info" role="status" hidden></p>
        <div style="height:12px;"></div>
        <button class="btn btn-primary" id="verif-ok" style="width:100%;">J'ai confirmé mon adresse</button>
        <button class="btn btn-ghost" id="verif-renvoi" style="width:100%;margin-top:8px;">Renvoyer l'e-mail</button>
        <button class="btn btn-ghost" id="verif-sortir" style="width:100%;margin-top:8px;">Se déconnecter</button>
      </div>
    </div>
  </div>`;
}
function attachVerifEmailListeners(){
  const info = (t, ok)=>{ const el = document.getElementById("verif-info"); el.textContent = t; el.className = "compte-info " + (ok?"ok":"erreur"); el.hidden = false; };
  document.getElementById("verif-sortir").addEventListener("click", logout);
  document.getElementById("verif-ok").addEventListener("click", async ()=>{
    try{
      await currentUser.reload(); currentUser = fbAuth.currentUser;
      if(!currentUser.emailVerified){ info("Votre adresse n'est pas encore confirmée. Ouvrez le lien reçu par e-mail."); return; }
      await currentUser.getIdToken(true); // le nouveau jeton porte l'adresse confirmée
      appStage = "onboarding"; render();
    }catch(e){ info(translateAuthError(e.code)); }
  });
  document.getElementById("verif-renvoi").addEventListener("click", async ()=>{
    fbAuth.languageCode = "fr";
    try{ await currentUser.sendEmailVerification(); info("E-mail renvoyé.", true); }catch(e){ info(translateAuthError(e.code)); }
  });
}

/* ---------------------------------- Blog et infos membres (point rouge si du neuf) ---------------------------------- */
let nouveautes = { articles: [], infos: [] };
async function chargerNouveautes(){
  const [a, i] = await Promise.all([
    fetch("blog/articles.json", { cache:"no-cache" }).then(r=> r.ok ? r.json() : []).catch(()=>[]),
    fbDb.collection("infos_membres").where("date","<=",new Date()).orderBy("date","desc").limit(30).get()
      .then(s=>{ const l=[]; s.forEach(d=>{ const x=d.data(); l.push({ titre:x.titre, texte:x.texte, date:x.date.toDate().toISOString() }); }); return l; }).catch(()=>[]),
  ]);
  nouveautes = { articles:a, infos:i };
  // Ne redessine que l'onglet : une saisie en cours n'est jamais effacée
  const btn = document.querySelector('[data-tab="blog"]');
  if(btn && blogNonLu() && !btn.querySelector(".point-rouge")) btn.insertAdjacentHTML("beforeend", POINT_ROUGE);
}
const POINT_ROUGE = '<span class="point-rouge" role="img" aria-label="À lire"></span>';
function blogNonLu(){
  const vu = profile && profile.blogVuLe || "";
  return [...nouveautes.articles, ...nouveautes.infos].some(x=> x.date > vu);
}
function renderBlogMembre(){
  const jour = d => new Date(d).toLocaleDateString("fr-BE", { day:"numeric", month:"long", year:"numeric" });
  return `
    <h2 class="display" style="font-size:20px;margin-bottom:12px;">Infos membres</h2>
    ${nouveautes.infos.length ? nouveautes.infos.map(x=>`
      <div class="card"><p class="article-serie">${jour(x.date)}</p><h3 class="display" style="font-size:16px;margin:6px 0;">${esc(x.titre)}</h3>
      <p class="muted" style="font-size:14px;line-height:1.7;white-space:pre-line;margin:0;">${esc(x.texte)}</p></div>`).join("")
      : `<div class="card"><p class="muted" style="margin:0;">Aucune info pour le moment.</p></div>`}
    <h2 class="display" style="font-size:20px;margin:24px 0 12px;">Blog</h2>
    ${nouveautes.articles.length ? nouveautes.articles.map(x=>`
      <a class="card article-carte" href="blog/${esc(x.id)}.html"><p class="article-serie">${jour(x.date)}</p><h3 class="display">${esc(x.titre)}</h3></a>`).join("")
      : `<div class="card"><p class="muted" style="margin:0;">Le premier article paraît bientôt.</p></div>`}`;
}
function marquerBlogLu(){
  if(!blogNonLu()) return;
  const vu = new Date().toISOString();
  profile = { ...profile, blogVuLe: vu };
  userDocRef().update({ "profile.blogVuLe": vu }).catch(()=>{});
}

function logout(){
  fbAuth.signOut().then(()=>{ goToLogin(); });
}

/* ---------------------------------- Changement de mot de passe (partagé) ---------------------------------- */
async function doChangePassword(oldPwd, newPwd){
  const cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, oldPwd);
  await currentUser.reauthenticateWithCredential(cred);
  await currentUser.updatePassword(newPwd);
  profile = { ...profile, pwdChangedAt: new Date().toISOString() };
  delete profile.mdpDefaut;
  delete profile._pwdPlain; // la copie en clair gardée par l'admin devient obsolète dès que le membre change lui-même son mot de passe
  saveProfile();
  // Retire aussi le champ côté Firestore (saveProfile ne fait que fusionner, il n'efface pas les champs absents)
  if(currentUser) userDocRef().update({ "profile._pwdPlain": firebase.firestore.FieldValue.delete(), "profile.mdpDefaut": firebase.firestore.FieldValue.delete() }).catch(()=>{});
  await copieCoffre(fbDb, currentUser, newPwd);
}

/* ---------------------------------- ROI (Règlement d'Ordre Intérieur) — validation obligatoire ---------------------------------- */

let roiText = null;
async function loadRoiText(){
  try{
    const snap = await fbDb.collection("siteContent").doc("roi").get();
    roiText = (snap.exists && snap.data().texte) ? snap.data().texte : DEFAULT_ROI;
  }catch(e){ roiText = DEFAULT_ROI; }
  render();
}

function renderRoi(){
  if(roiText === null){ loadRoiText(); return ""; }
  const paragraphs = roiText.split("\n\n").map(p=>`<p style="font-size:13px;line-height:1.7;color:var(--muted);margin-bottom:12px;">${esc(p)}</p>`).join("");
  return `
  <div class="center-screen" style="background:radial-gradient(circle at 30% 20%, var(--card-light), var(--bg-deep) 70%);">
    <div class="onboard-box">
      <div style="text-align:center;margin-bottom:20px;">
        <img src="${LOGO_WORDMARK}" alt="Aurya" style="height:56px;margin-bottom:14px;" />
      </div>
      <div class="card">
        <h2 class="display" style="font-size:18px;margin-bottom:10px;">Règlement d'ordre intérieur</h2>
        ${profile && profile.roiAccepteLe ? `<p class="compte-info ok">Les points 3, 4, 5 et 7 ont changé. Hélène voit maintenant si votre budget prévu est en plus ou en moins, sans aucun montant, pour pouvoir vous proposer son aide. Vous pouvez masquer cette information dans votre profil. Les conseils suivent désormais la charte du membre, présentée juste après. Un compte sans connexion est archivé après 3 mois, puis supprimé après 1 an.</p>` : ""}
        <div style="max-height:280px;overflow-y:auto;padding-right:6px;margin-bottom:14px;border-bottom:1px solid var(--card-lighter);">
          ${paragraphs}
        </div>
        <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;">
          <input type="checkbox" id="roi-accepte" style="margin-top:3px;width:16px;height:16px;" />
          <span style="font-size:13px;color:var(--muted);">J'ai lu et j'accepte le règlement d'ordre intérieur d'Aurya.</span>
        </label>
        <div style="height:14px;"></div>
        <button class="btn btn-primary" id="btn-roi-continuer" style="width:100%;" disabled>Continuer →</button>
      </div>
    </div>
  </div>`;
}
function attachRoiListeners(){
  const checkbox = document.getElementById("roi-accepte");
  const btn = document.getElementById("btn-roi-continuer");
  if(!checkbox) return;
  checkbox.addEventListener("change", ()=>{ btn.disabled = !checkbox.checked; });
  btn.addEventListener("click", ()=>{
    profile = { ...profile, roiAccepteLe: new Date().toISOString(), roiVersion: ROI_VERSION };
    saveProfile();
    appStage = nextStageAfterProfile(profile);
    render();
  });
}

/* Texte de la charte et les deux cases à cocher */
function blocCharte(){
  return `
        <div tabindex="0" role="region" aria-label="Texte de la charte" style="max-height:340px;overflow-y:auto;padding-right:6px;margin-bottom:14px;border-bottom:1px solid var(--card-lighter);">${renderCharte(charte.texte)}</div>
        ${charteAccepteeLe ? `<p class="muted" id="charte-deja" style="font-size:13px;margin:0 0 12px;">Dernière validation : le ${dateHeureFr(charteAccepteeLe)}. Merci de la relire et de la valider à nouveau.</p>` : ""}
        <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;">
          <input type="checkbox" id="charte-lu" style="margin-top:3px;width:16px;height:16px;flex-shrink:0;" />
          <span style="font-size:14px;color:var(--muted);">J'ai lu la charte et je comprends qu'un conseil est un avis, pas une vérité absolue.</span>
        </label>
        <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;margin-top:10px;">
          <input type="checkbox" id="charte-decide" style="margin-top:3px;width:16px;height:16px;flex-shrink:0;" />
          <span style="font-size:14px;color:var(--muted);">Je prends mes décisions moi-même et j'en suis responsable.</span>
        </label>
        <p class="muted" style="font-size:12px;margin:12px 0;">La charte se valide à chaque changement de mot de passe. Aurya garde la date de vos accords et la version acceptée, tant que votre compte existe.</p>`;
}
const charteCochee = ()=> !charte || (document.getElementById("charte-lu").checked && document.getElementById("charte-decide").checked);
async function accepterCharte(){
  if(!charte || accordRecent()) return; // second essai après une erreur : un seul accord suffit
  await fbDb.collection("chartes_acceptees").doc(`${currentUser.uid}_${charte.version}_${Date.now()}`).set({ uid: currentUser.uid, version: charte.version, luEtCompris:true, decideSeul:true, accepteLe: firebase.firestore.FieldValue.serverTimestamp() });
  charteAccepteeLe = new Date();
}
function renderCharteStage(){
  return `
  <div class="center-screen" style="background:radial-gradient(circle at 30% 20%, var(--card-light), var(--bg-deep) 70%);">
    <div class="onboard-box">
      <div style="text-align:center;margin-bottom:20px;"><img src="${LOGO_WORDMARK}" alt="Aurya" style="height:56px;" /></div>
      <div class="card">
        <h2 class="display" style="font-size:18px;margin-bottom:10px;">Charte du membre</h2>
        ${blocCharte()}
        <p class="compte-info erreur" id="charte-info" role="status" hidden></p>
        <button class="btn btn-primary" id="btn-charte" style="width:100%;" disabled>Valider la charte</button>
        <button class="btn btn-ghost" id="charte-sortir" style="width:100%;margin-top:8px;">Se déconnecter</button>
      </div>
    </div>
  </div>`;
}
function attachCharteListeners(){
  const lu = document.getElementById("charte-lu"), decide = document.getElementById("charte-decide"), btn = document.getElementById("btn-charte");
  const maj = ()=>{ btn.disabled = !charteCochee(); };
  lu.addEventListener("change", maj); decide.addEventListener("change", maj);
  document.getElementById("charte-sortir").addEventListener("click", logout);
  btn.addEventListener("click", async ()=>{
    btn.disabled = true;
    try{
      await accepterCharte();
      appStage = nextStageAfterProfile(profile); render();
    }catch(e){
      console.error(e);
      const el = document.getElementById("charte-info"); el.textContent = "Votre accord n'a pas pu être enregistré. Réessayez."; el.hidden = false; maj();
    }
  });
}

function renderPwdExpired(){
  return `
  <div class="center-screen" style="background:radial-gradient(circle at 30% 20%, var(--card-light), var(--bg-deep) 70%);">
    <div class="onboard-box">
      <div style="text-align:center;margin-bottom:24px;">
        <img src="${LOGO_WORDMARK}" alt="Aurya" style="height:56px;margin-bottom:14px;" />
      </div>
      <div class="card">
        <h2 class="display" style="font-size:18px;margin-bottom:8px;">Mot de passe à renouveler</h2>
        <p class="muted" style="font-size:14px;margin-bottom:16px;">Pour la sécurité de vos données, le mot de passe change chaque trimestre (1er janvier, 1er avril, 1er juillet, 1er octobre). Choisissez-en un nouveau pour continuer.</p>
        <p class="muted" style="font-size:14px;margin-bottom:16px;">${avisMotDePasse(currentUser)}</p>
        <div class="field"><span>Mot de passe actuel</span>
          <div class="pwd-field"><input id="pwd-current" type="password" autocomplete="current-password" /><button type="button" class="pwd-toggle" data-toggle-target="pwd-current"></button></div>
        </div>
        <div style="height:10px;"></div>
        <div class="field"><span>Nouveau mot de passe (10 caractères minimum)</span>
          <div class="pwd-field"><input id="pwd-new" type="password" autocomplete="new-password" /><button type="button" class="pwd-toggle" data-toggle-target="pwd-new"></button></div>
        </div>
        ${charte ? `<h2 class="display" style="font-size:18px;margin:24px 0 10px;">Charte du membre</h2>${blocCharte()}` : ""}
        <p id="pwd-feedback" role="status" style="display:none;font-size:13px;margin-top:8px;"></p>
        <div style="height:14px;"></div>
        <button class="btn btn-primary" id="btn-change-pwd" style="width:100%;">Mettre à jour et continuer →</button>
        <button class="btn btn-ghost" id="btn-switch-profile" style="width:100%;margin-top:8px;">Se déconnecter</button>
      </div>
    </div>
  </div>`;
}
function attachPwdExpiredListeners(){
  document.querySelectorAll(".pwd-toggle[data-toggle-target]").forEach(btn=>{
    btn.innerHTML = ICONS.eye;
    btn.addEventListener("click", ()=>{
      const input = document.getElementById(btn.dataset.toggleTarget);
      input.type = input.type === "password" ? "text" : "password";
    });
  });
  document.getElementById("btn-switch-profile").addEventListener("click", logout);
  document.getElementById("btn-change-pwd").addEventListener("click", async ()=>{
    const oldPwd = document.getElementById("pwd-current").value;
    const newPwd = document.getElementById("pwd-new").value;
    const feedback = document.getElementById("pwd-feedback");
    feedback.style.display = "none";
    if(!oldPwd || newPwd.length < PWD_MIN){
      feedback.textContent = "Indiquez votre mot de passe actuel et un nouveau mot de passe d'au moins 10 caractères.";
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
      return;
    }
    if(!charteCochee()){
      feedback.textContent = "Cochez les deux cases de la charte pour continuer.";
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
      return;
    }
    try{ await accepterCharte(); }
    catch(e){
      console.error(e);
      feedback.textContent = "Votre accord n'a pas pu être enregistré. Votre mot de passe n'a pas changé. Réessayez.";
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
      return;
    }
    try{
      await doChangePassword(oldPwd, newPwd);
      appStage = "app";
      render();
    }catch(e){
      feedback.textContent = translateAuthError(e.code);
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
    }
  });
}

/* ---------------------------------- RENDER ROOT ---------------------------------- */
function render(){
  const app = document.getElementById("app");
  if(appStage === "loading"){
    app.innerHTML = "";
    return;
  }
  if(appStage === "erreur"){
    app.innerHTML = `<div class="center-screen"><div class="card" style="max-width:420px;text-align:center;">
      <h2 class="display" style="font-size:18px;margin-bottom:8px;">Connexion impossible</h2>
      <p class="muted" style="font-size:14px;line-height:1.6;">Vos données n'ont pas pu être lues. Elles sont intactes. Vérifiez votre connexion internet.</p>
      <button class="btn btn-primary" id="btn-reessayer" style="margin-top:12px;">Réessayer</button></div></div>`;
    document.getElementById("btn-reessayer").addEventListener("click", ()=> window.location.reload());
    return;
  }
  if(appStage === "verifemail"){
    app.innerHTML = renderVerifEmail();
    attachVerifEmailListeners();
    return;
  }
  if(appStage === "onboarding"){
    app.innerHTML = renderOnboarding();
    attachOnboardingListeners();
    return;
  }
  if(appStage === "roi"){
    app.innerHTML = renderRoi();
    attachRoiListeners();
    return;
  }
  if(appStage === "charte"){
    app.innerHTML = renderCharteStage();
    attachCharteListeners();
    return;
  }
  if(appStage === "pwdexpired"){
    app.innerHTML = renderPwdExpired();
    attachPwdExpiredListeners();
    return;
  }
  app.innerHTML = renderShell();
  attachShellListeners();
}

function renderOnboarding(){
  return `
  <div class="center-screen" style="background:radial-gradient(circle at 30% 20%, var(--card-light), var(--bg-deep) 70%);">
    <div class="onboard-box">
      <div style="text-align:center;margin-bottom:28px;">
        <img src="${LOGO_WORDMARK}" alt="Aurya" style="height:64px;margin-bottom:14px;" />
        <p class="display" style="color:var(--royal);font-weight:600;font-size:16px;margin-bottom:10px;">« Chaque euro trouve sa place. »</p>
        <p class="muted" style="font-size:14px;line-height:1.5;">Aurya transforme le budget en un espace doux et clair, où chaque décision devient plus simple. Une lumière dans le quotidien.</p>
      </div>
      <div class="card">
        <h2 class="display" style="font-size:18px;margin-bottom:16px;">Avant de commencer, dites-nous qui vous êtes</h2>

        <div class="field"><span>Votre prénom</span><input id="ob-prenom" placeholder="Ex : Camille" /></div>
        <div style="height:12px;"></div>
        <div class="field"><span>Votre date de naissance (facultatif)</span><input id="ob-naissance" type="date" /></div>
        <div style="height:16px;"></div>

        <div class="field"><span>Votre situation</span></div>
        <div class="type-toggle" style="margin-top:6px;">
          <button type="button" id="ob-celibataire" style="background:var(--royal);color:var(--card);">Célibataire</button>
          <button type="button" id="ob-couple" style="background:var(--bg-deep);color:var(--muted);">En couple</button>
        </div>

        <div id="ob-revenus-block" style="display:none;margin-top:14px;">
          <div class="field"><span>Combien de revenus dans le foyer ?</span></div>
          <div class="type-toggle" style="margin-top:6px;">
            <button type="button" id="ob-rev-1" style="background:var(--bg-deep);color:var(--muted);">1 revenu</button>
            <button type="button" id="ob-rev-2" style="background:var(--royal);color:var(--card);">2 revenus</button>
          </div>
        </div>

        <div style="margin-top:14px;">
          <div class="field"><span>Avez-vous des enfants ?</span></div>
          <div class="type-toggle" style="margin-top:6px;">
            <button type="button" id="ob-enfants-non" style="background:var(--royal);color:var(--card);">Non</button>
            <button type="button" id="ob-enfants-oui" style="background:var(--bg-deep);color:var(--muted);">Oui</button>
          </div>
        </div>
        <div id="ob-nombre-enfants-block" style="display:none;margin-top:12px;">
          <div id="ob-enfants-list"></div>
          <button type="button" class="btn btn-ghost" id="ob-add-enfant" style="margin-top:4px;">${ICONS.plus} Ajouter un enfant</button>
        </div>

        <div style="height:16px;"></div>
        <button id="ob-submit" class="btn btn-primary" disabled style="width:100%;">C'est parti →</button>
        <p class="muted-dark" style="font-size:12px;text-align:center;margin-top:12px;">Ces informations servent seulement à personnaliser votre budget</p>
      </div>
    </div>
  </div>`;
}
let obState = { situation:"celibataire", nombreRevenus:1, aEnfants:false, enfants:[] };
function attachOnboardingListeners(){
  obState = { situation:"celibataire", nombreRevenus:1, aEnfants:false, enfants:[] };
  const prenomInput = document.getElementById("ob-prenom");
  const submitBtn = document.getElementById("ob-submit");
  const revenusBlock = document.getElementById("ob-revenus-block");
  const enfantsBlock = document.getElementById("ob-nombre-enfants-block");
  const enfantsListEl = document.getElementById("ob-enfants-list");
  const btnCeli = document.getElementById("ob-celibataire");
  const btnCouple = document.getElementById("ob-couple");
  const btnRev1 = document.getElementById("ob-rev-1");
  const btnRev2 = document.getElementById("ob-rev-2");
  const btnEnfantsNon = document.getElementById("ob-enfants-non");
  const btnEnfantsOui = document.getElementById("ob-enfants-oui");
  const btnAddEnfant = document.getElementById("ob-add-enfant");

  function syncEnfantsFromInputs(){ obState.enfants = readEnfantsRows(obState.enfants.length, "ob"); }
  function renderEnfantsList(){
    enfantsListEl.innerHTML = renderEnfantsRows(obState.enfants, "ob");
    enfantsListEl.querySelectorAll("[data-remove-enfant]").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        syncEnfantsFromInputs();
        obState.enfants.splice(Number(btn.dataset.removeEnfant), 1);
        renderEnfantsList();
      });
    });
  }

  function styleToggle(activeBtn, inactiveBtn){
    activeBtn.style.background = "var(--royal)"; activeBtn.style.color = "var(--card)";
    inactiveBtn.style.background = "var(--bg-deep)"; inactiveBtn.style.color = "var(--muted)";
  }

  function checkValid(){ submitBtn.disabled = !prenomInput.value.trim(); }
  prenomInput.addEventListener("input", checkValid);
  checkValid();

  btnCeli.addEventListener("click", ()=>{ obState.situation="celibataire"; obState.nombreRevenus=1; styleToggle(btnCeli, btnCouple); revenusBlock.style.display="none"; });
  btnCouple.addEventListener("click", ()=>{ obState.situation="couple"; styleToggle(btnCouple, btnCeli); revenusBlock.style.display="block"; });
  btnRev1.addEventListener("click", ()=>{ obState.nombreRevenus=1; styleToggle(btnRev1, btnRev2); });
  btnRev2.addEventListener("click", ()=>{ obState.nombreRevenus=2; styleToggle(btnRev2, btnRev1); });
  btnEnfantsNon.addEventListener("click", ()=>{ obState.aEnfants=false; styleToggle(btnEnfantsNon, btnEnfantsOui); enfantsBlock.style.display="none"; });
  btnEnfantsOui.addEventListener("click", ()=>{
    obState.aEnfants=true; styleToggle(btnEnfantsOui, btnEnfantsNon); enfantsBlock.style.display="block";
    if(obState.enfants.length===0){ obState.enfants.push({annee:"", niveauEtude:NIVEAUX_ETUDE[0]}); renderEnfantsList(); }
  });
  btnAddEnfant.addEventListener("click", ()=>{
    syncEnfantsFromInputs();
    obState.enfants.push({annee:"", niveauEtude:NIVEAUX_ETUDE[0]});
    renderEnfantsList();
  });

  submitBtn.addEventListener("click", async () => {
    if(obState.aEnfants) syncEnfantsFromInputs();
    submitBtn.disabled = true; submitBtn.textContent = "Un instant...";
    profile = {
      prenom: prenomInput.value.trim(),
      naissance: document.getElementById("ob-naissance").value,
      situation: obState.situation,
      nombreRevenus: obState.situation==="couple" ? obState.nombreRevenus : 1,
      aEnfants: obState.aEnfants,
      enfants: obState.aEnfants ? obState.enfants : [],
      email: currentUser? currentUser.email : "",
      pwdChangedAt: (await dateMdpFirebase(currentUser)) || new Date().toISOString(),
    };
    items = []; projects = []; actuals = {};
    saveProfile();
    appStage = nextStageAfterProfile(profile);
    render();
  });
}

/* ---------------------------------- SHELL ---------------------------------- */
function computeTotals(srcItems, srcProjects){
  const it = srcItems || items;
  const pr = srcProjects || projects;
  const prevRevenu = it.filter(i=>i.type==="revenu" && itemEstActif(i)).reduce((s,i)=>s+monthlyEquivalent(i),0);
  const prevDepenseItems = it.filter(i=>i.type==="depense" && itemEstActif(i)).reduce((s,i)=>s+monthlyEquivalent(i),0);
  const prevEpargneProjets = pr.reduce((s,p)=> p.termine? s : s+(Number(p.suggestionMensuelle)||0), 0);
  const prevDepenseTotal = prevDepenseItems + prevEpargneProjets;
  return { prevRevenu, prevDepenseItems, prevEpargneProjets, prevDepenseTotal, prevSolde: prevRevenu-prevDepenseTotal };
}

/* Repères indicatifs (informationnels, pas un conseil personnalisé) pour l'analyse
   revenus/dépenses : seuils au-delà desquels une catégorie mérite attention. */
const RATIO_RULES = {
  "Logement": { orange: 0.33, rouge: 0.40 },
  "Crédits / dettes": { orange: 0.30, rouge: 0.40 },
  "Transport (voiture)": { orange: 0.10, rouge: 0.20 },
  "Alimentation": { orange: 0.25, rouge: 0.40 },
  "Énergie & eau": { orange: 0.10, rouge: 0.15 },
  "Abonnements & télécom": { orange: 0.05, rouge: 0.10 },
  "Loisirs": { orange: 0.05, rouge: 0.10 },
};
// Mots-clés utilisés pour regrouper tout ce qui concerne la voiture (crédit, assurance,
// carburant, entretien...) même si ces postes sont classés dans d'autres catégories.
const MOTS_CLES_VOITURE = /voiture|auto\b|carburant|essence|diesel|v[ée]hicule/i;
function ratioStatus(pct, rule){
  if(!rule) return null;
  if(pct > rule.rouge) return "rouge";
  if(pct > rule.orange) return "orange";
  return "vert";
}
/* Une dépense qui existe (même minime) ne doit jamais s'afficher "0%" — trompeur.
   En dessous de 1%, on affiche "<1%" plutôt qu'un arrondi qui donnerait 0%. */
function formatPct(fraction){
  const pct = fraction*100;
  if(pct > 0 && pct < 1) return "<1%";
  return Math.round(pct) + "%";
}
const RATIO_ADVICE = {
  "Logement": {
    orange: "À garder à l'œil : renégociation ou colocation possibles ?",
    rouge: "Ça met le budget sous tension — à revoir avec Hélène si besoin.",
  },
  "Crédits / dettes": {
    orange: "Évite un nouvel emprunt, priorise le crédit au taux le plus élevé.",
    rouge: "Regrouper vos crédits peut alléger la mensualité. À discuter avec votre banque.",
  },
  "Transport (voiture)": {
    orange: "Élevé mais correct : vérifiez vos réductions (assurance, entretien).",
    rouge: "Compare les assurances ou envisage une alternative plus économique.",
  },
  "Alimentation": {
    orange: "Pas forcément un problème (famille, qualité...) — à garder à l'œil.",
    rouge: "Souvent le signe d'un déséquilibre ailleurs, pas de la nourriture.",
  },
  "Énergie & eau": {
    orange: "Un contrôle de consommation peut alléger la facture peu à peu.",
    rouge: "Compare les fournisseurs d'énergie — souvent le levier le plus efficace.",
  },
  "Abonnements & télécom": {
    orange: "Vérifiez les abonnements en double ou peu utilisés.",
    rouge: "Regroupez vos abonnements et comparez les opérateurs.",
  },
  "Loisirs": {
    orange: "Les loisirs comptent aussi — à garder à l'œil, pas à culpabiliser.",
    rouge: "Fixez-vous une enveloppe mensuelle pour sorties/restos.",
  },
};
const RATIO_ADVICE_TOTAL = {
  orange: "Peu de marge ce mois-ci — repère 1 ou 2 postes à ajuster.",
  rouge: "Dépenses proches ou au-dessus des revenus — à revoir avec Hélène.",
};
const EPARGNE_ADVICE = {
  rouge: "En dessous de la cible de 10 % : ajustez un poste pour vous en rapprocher.",
  orange: "Presque à la cible de 10% — encore un petit effort.",
  vert: "Cible atteinte, bravo. Un gros surplus ? Pensez à le faire fructifier.",
};

function computeCategoryRows(){
  const { prevRevenu } = computeTotals();
  if(prevRevenu <= 0) return { prevRevenu, rows: [], epargneTotal: 0 };
  const depenseItems = items.filter(i=>i.type==="depense" && itemEstActif(i));
  const parCategorie = {};
  let epargneTotal = 0;
  depenseItems.forEach(i=>{
    if(i.categorie==="Épargne"){ epargneTotal += monthlyEquivalent(i); return; }
    let cat;
    if(i.categorie==="Transport" || (["Crédits","Banque & dettes","Assurances","Entretien & maison"].includes(i.categorie) && MOTS_CLES_VOITURE.test(i.nom))){
      cat = "Transport (voiture)";
    } else if(i.categorie==="Crédits" || i.categorie==="Banque & dettes"){
      cat = "Crédits / dettes";
    } else {
      cat = i.categorie;
    }
    parCategorie[cat] = (parCategorie[cat]||0) + monthlyEquivalent(i);
  });
  const rows = Object.keys(parCategorie).map(cat=>{
    const montant = parCategorie[cat];
    const pct = montant / prevRevenu;
    const status = ratioStatus(pct, RATIO_RULES[cat]);
    return { cat, montant, pct, status };
  }).sort((a,b)=>b.montant-a.montant);
  return { prevRevenu, rows, epargneTotal };
}
const RATIO_STATUS_COLOR = { vert:"var(--green)", orange:"var(--gold)", rouge:"var(--coral)" };
const RATIO_STATUS_LABEL = { vert:"OK", orange:"À surveiller", rouge:"À corriger" };
function ratioPill(status){
  return status? `<span class="pill" style="background:${RATIO_STATUS_COLOR[status]}26;color:${RATIO_STATUS_COLOR[status]};margin-left:8px;">${RATIO_STATUS_LABEL[status]}</span>` : "";
}

function renderAnalyseRatios(){
  const { prevRevenu, prevDepenseTotal } = computeTotals();
  if(prevRevenu <= 0) return "";
  const { rows, epargneTotal } = computeCategoryRows();
  if(rows.length===0 && epargneTotal===0) return "";

  // L'épargne réelle (catégorie "Épargne" — un livret, un compte de secours ou de projet)
  // n'est pas une dépense : on la sort du calcul "combien je dépense vraiment".
  const pctTotal = (prevDepenseTotal - epargneTotal) / prevRevenu;
  const totalStatus = pctTotal>0.9? "rouge" : pctTotal>0.7? "orange" : "vert";
  // Le taux d'épargne affiché est exactement ce même montant d'épargne réelle — jamais
  // un autre calcul, pour ne jamais afficher deux chiffres différents pour la même chose.
  const pctEpargne = epargneTotal / prevRevenu;
  const epargneStatus = pctEpargne>=0.10? "vert" : pctEpargne>=0.05? "orange" : "rouge";
  const statusColor = RATIO_STATUS_COLOR;
  const pill = ratioPill;
  const advice = (html) => `<div style="grid-column:1 / -1;font-size:12px;color:var(--muted);background:${html.bg}14;border-radius:10px;padding:8px 10px;margin:-2px 0 2px;">${html.text}</div>`;

  return `
  <div class="card">
    <h3 class="display" style="font-size:16px;margin-bottom:6px;">Analyse : revenus vs dépenses</h3>
    <p class="muted" style="font-size:13px;margin-bottom:16px;">Répartition théorique de votre budget prévisionnel, par catégorie. L'épargne réelle (livret, secours, projets) n'est pas comptée comme une dépense.</p>

    <div style="display:grid;grid-template-columns:1fr auto auto auto auto;column-gap:8px;row-gap:10px;align-items:center;">
      ${renderRatioGridRow(`<strong>Dépenses totales / revenus</strong>`, prevDepenseTotal-epargneTotal, formatPct(pctTotal), pill(totalStatus))}
      <div class="progress-track" style="grid-column:1 / -1;margin:-2px 0 0;"><div class="progress-fill" style="width:${Math.min(Math.max(pctTotal*100,0),100)}%;background:${statusColor[totalStatus]};"></div></div>
      ${totalStatus!=='vert'? advice({bg:statusColor[totalStatus], text:RATIO_ADVICE_TOTAL[totalStatus]}) : ""}

      ${renderRatioGridRow(`<strong>Taux d'épargne réelle</strong> <span class="muted-dark">(cible 10%)</span>`, epargneTotal, formatPct(pctEpargne), pill(epargneStatus), {color: statusColor[epargneStatus]})}
      <div class="progress-track" style="grid-column:1 / -1;margin:-2px 0 0;"><div class="progress-fill" style="width:${Math.min(Math.max(pctEpargne*100,0),100)}%;background:${statusColor[epargneStatus]};"></div></div>
      ${advice({bg:statusColor[epargneStatus], text:EPARGNE_ADVICE[epargneStatus]})}

      <div style="grid-column:1 / -1;border-top:1px solid var(--card-lighter);margin:2px 0;"></div>

      ${rows.map(r=>`
        ${renderRatioGridRow(esc(r.cat), r.montant, formatPct(r.pct), pill(r.status))}
        ${r.status && r.status!=='vert' && RATIO_ADVICE[r.cat] ? advice({bg:statusColor[r.status], text:RATIO_ADVICE[r.cat][r.status]}) : ""}`).join("")}
    </div>

    <p class="muted-dark" style="font-size:11px;margin-top:14px;border-top:1px solid var(--card-lighter);padding-top:10px;">Repères indicatifs et généraux, pas un conseil personnalisé : logement au-delà de 33% des revenus, ou crédits &amp; dettes au-delà de 20-30%, sont des seuils souvent cités comme méritant attention.</p>
  </div>`;
}

/* Alertes de postes probablement manquants — jamais des reproches, juste une question :
   "tu confirmes que ce n'est pas un oubli ?". Le membre peut balayer chaque alerte,
   elle ne revient plus (stockée dans profile.alertesIgnorees). */
const ALERTES_MANQUANTES = [
  {
    id: "enfants-sans-frais",
    condition: (p, its) => p.aEnfants && !its.some(i=>i.type==="depense" && i.categorie==="Enfants"),
    message: "Vous avez indiqué avoir des enfants, mais aucun poste \"Enfants\" (frais scolaires, activités...) n'est encodé. Un oubli ?",
  },
  {
    id: "pas-assurance",
    condition: (p, its) => !its.some(i=>i.type==="depense" && i.categorie==="Assurances"),
    message: "Aucune assurance encodée pour l'instant. Ce serait dommage de ne pas être couvert(e) : vérifiez que ce n'est pas un oubli.",
  },
  {
    id: "voiture-sans-carburant",
    condition: (p, its) => {
      const transport = its.filter(i=>i.type==="depense" && i.categorie==="Transport");
      if(transport.length===0) return false;
      const aVoiture = its.some(i=>/voiture|auto|véhicule/i.test(i.nom));
      const aCarburant = transport.some(i=>/carburant|essence|diesel/i.test(i.nom));
      return aVoiture && !aCarburant;
    },
    message: "Vous semblez avoir une voiture, mais pas de poste \"carburant\" dans vos dépenses. Une simple omission ?",
  },
];
function renderAlertesManquantes(){
  const ignorees = Array.isArray(profile.alertesIgnorees) ? profile.alertesIgnorees : [];
  const actives = ALERTES_MANQUANTES.filter(a => !ignorees.includes(a.id) && a.condition(profile, items));
  if(actives.length===0) return "";
  return actives.map(a => `
    <div class="card dashed" style="margin-bottom:12px;">
      <div class="row" style="align-items:flex-start;justify-content:space-between;gap:12px;">
        <p style="font-size:13px;color:var(--muted);margin:0;flex:1;">${a.message}</p>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button class="btn btn-ghost" data-goto-postes="1">Ajouter le poste</button>
        <button class="btn btn-ghost" data-dismiss-alerte="${esc(a.id)}">C'est normal, pas d'oubli</button>
      </div>
    </div>`).join("");
}

function renderDashboard(){
  const bday = birthdayInfo(profile.naissance);
  const { prevRevenu, prevDepenseTotal, prevEpargneProjets, prevSolde } = computeTotals();
  const encouragement = ENCOURAGEMENTS[new Date().getDate() % ENCOURAGEMENTS.length];
  const annualItems = items.filter(i=>i.frequence==="annuel" && i.type==="depense" && itemEstActif(i));

  const situationLabel = profile.situation==="couple"
    ? `En couple · ${Number(profile.nombreRevenus)||1} revenu${(Number(profile.nombreRevenus)||1)>1?'s':''}`
    : `Célibataire`;
  const nbEnfants = Array.isArray(profile.enfants) ? profile.enfants.length : 0;
  const enfantsLabel = profile.aEnfants ? ` · ${nbEnfants} enfant${nbEnfants>1?'s':''}` : "";
  const situationBadge = `<div class="row" style="margin-top:10px;flex-wrap:wrap;"><span class="pill" style="background:rgba(184,154,106,0.15);color:var(--gold-dim);">${situationLabel}${enfantsLabel}</span></div>`;

  const joursAvantMdp = joursAvantExpirationMdp(profile);
  let pwdReminderBlock = "";
  if(joursAvantMdp <= 14){
    pwdReminderBlock = `
    <div class="card dashed">
      <div class="row">
        <div>
          <p style="font-weight:600;margin:0;">Votre mot de passe est à changer dans ${joursAvantMdp} jour${joursAvantMdp>1?'s':''}</p>
          <p class="muted" style="font-size:13px;margin:4px 0 0;">Vous pouvez déjà le faire dans l'onglet Profil.</p>
        </div>
      </div>
    </div>`;
  }

  let birthdayBlock = "";
  if(bday && bday.isToday){
    birthdayBlock = `
    <div class="card banner-purple">
      <div class="row">
        <div>
          <p class="display" style="font-weight:600;font-size:18px;margin:0;">Joyeux anniversaire ${esc(profile.prenom)} ! ${bday.nextAge} ans aujourd'hui</p>
          <p style="color:#EAE0F7;font-size:14px;margin:4px 0 0;">Et n'oublie pas : aujourd'hui, c'est permis de se faire plaisir aussi. Vous le méritez !</p>
        </div>
      </div>
    </div>`;
  } else if(bday && bday.daysUntil<=60){
    birthdayBlock = `
    <div class="card dashed">
      <div class="between">
        <div class="row">
          <div>
            <p style="font-weight:600;margin:0;">Votre anniversaire approche dans ${bday.daysUntil} jour${bday.daysUntil>1?'s':''}</p>
            <p class="muted" style="font-size:13px;margin:4px 0 0;">Envie de vous prévoir un petit cadeau ? Créez un projet et mettez un peu de côté chaque mois.</p>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-create-gift-project">Créer un projet</button>
      </div>
    </div>`;
  }

  let annualBlock = "";
  if(annualItems.length>0){
    const totalAProvisionner = annualItems.reduce((s,i)=>s+monthlyEquivalent(i),0);
    annualBlock = `
    <div class="card">
      <div class="row" style="margin-bottom:6px;"><h3 class="display" style="font-size:16px;">À mettre de côté chaque mois</h3></div>
      <p class="muted" style="font-size:13px;margin-bottom:10px;">Pour payer vos factures annuelles sans mauvaise surprise (détail poste par poste dans l'onglet Postes)</p>
      <p style="font-size:26px;font-weight:700;color:var(--gold);margin:0;">${fmtPrecise(totalAProvisionner)} / mois</p>
    </div>`;
  }

  return `
    <div class="card" style="background:linear-gradient(135deg, var(--card-light), var(--card));">
      <div class="between">
        <div>
          <h1 class="display" style="font-size:24px;">${getGreeting(profile.prenom)}</h1>
          <p class="muted" style="font-size:14px;margin-top:4px;">${encouragement}</p>
          ${situationBadge}
        </div>
      </div>
    </div>
    ${birthdayBlock}
    ${pwdReminderBlock}
    ${renderAlertesManquantes()}
    <div class="grid3">
      <div class="card">
        <div class="row" style="color:var(--green);margin-bottom:4px;font-size:12px;font-weight:700;">REVENUS PRÉVUS / MOIS</div>
        <p class="stat-value">${fmt(prevRevenu)}</p>
      </div>
      <div class="card">
        <div class="row" style="color:var(--coral-soft);margin-bottom:4px;font-size:12px;font-weight:700;">DÉPENSES PRÉVUES / MOIS</div>
        <p class="stat-value">${fmt(prevDepenseTotal)}</p>
        ${prevEpargneProjets>0 ? `<p class="muted-dark" style="font-size:12px;margin-top:2px;">dont ${fmt(prevEpargneProjets)} pour vos projets</p>` : ""}
      </div>
      <div class="card" style="background:${prevSolde>=0?'rgba(111,207,151,0.12)':'rgba(233,106,86,0.12)'};border:1px solid ${prevSolde>=0?'var(--green)':'var(--coral)'};">
        <div class="row" style="color:${prevSolde>=0?'var(--green)':'var(--coral-soft)'};margin-bottom:4px;font-size:12px;font-weight:700;">SOLDE PRÉVU / MOIS</div>
        <p class="stat-value">${prevSolde>=0?'+':''}${fmt(prevSolde)}</p>
        <p class="muted-dark" style="font-size:12px;margin-top:2px;">${prevSolde>=0? "Votre budget tient, bravo" : "Votre budget prévu est serré, regardez vos postes"}</p>
      </div>
    </div>
    ${annualBlock}
    ${renderAnalyseRatios()}
  `;
}

/* ---------------------------------- RÉEL VS BUDGET ---------------------------------- */
function getReelMontant(itemId, mk){
  const a = actuals[mk];
  const v = a && a.items ? a.items[itemId] : undefined;
  return v===undefined? null : Number(v);
}
function setReelMontant(itemId, mk, valeur){
  if(!actuals[mk]) actuals[mk] = {};
  if(!actuals[mk].items) actuals[mk].items = {};
  if(valeur===""){ delete actuals[mk].items[itemId]; }
  else { actuals[mk].items[itemId] = Number(valeur); }
  saveActuals();
}

function renderReelTab(){
  const mk = monthKey(comparatifYear, reelMonth);
  const depenses = items.filter(i=>i.type==="depense" && itemEstActif(i));
  const parCategorie = {};
  depenses.forEach(i=>{ (parCategorie[i.categorie] = parCategorie[i.categorie]||[]).push(i); });
  const categories = Object.keys(parCategorie).sort((a,b)=>{
    const budgetA = parCategorie[a].reduce((s,i)=>s+monthlyEquivalent(i),0);
    const budgetB = parCategorie[b].reduce((s,i)=>s+monthlyEquivalent(i),0);
    return budgetB-budgetA;
  });

  let totalBudget = 0, totalReel = 0, totalReelConnu = 0;
  const catSummaries = categories.map(cat=>{
    const catItems = parCategorie[cat];
    let budget = 0, reel = 0, tousConnus = true;
    catItems.forEach(i=>{
      budget += monthlyEquivalent(i);
      const v = getReelMontant(i.id, mk);
      if(v===null) tousConnus = false; else reel += v;
    });
    totalBudget += budget;
    if(tousConnus){ totalReel += reel; totalReelConnu += reel; }
    else { totalReel += reel; }
    return { cat, catItems, budget, reel, tousConnus };
  });

  return `
    <h2 class="display" style="font-size:20px;margin-bottom:4px;">Réel vs Budget</h2>
    <p class="muted" style="font-size:14px;margin-bottom:20px;">Encodez ce que vous avez réellement payé, poste par poste, et comparez au budget prévu.</p>

    <div class="card" style="margin-bottom:20px;">
      <div class="between" style="margin-bottom:16px;">
        <div class="row"><h3 class="display" style="font-size:16px;">Vue d'ensemble ${comparatifYear}</h3></div>
        <div class="row">
          <button class="btn btn-ghost" id="year-prev" style="padding:6px 10px;">◀</button>
          <span style="font-weight:600;padding:0 4px;">${comparatifYear}</span>
          <button class="btn btn-ghost" id="year-next" style="padding:6px 10px;">▶</button>
        </div>
      </div>
      <div class="chart-wrap"><canvas id="comparatif-canvas"></canvas></div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="row" style="gap:16px;flex-wrap:wrap;align-items:flex-end;margin-bottom:16px;">
        <div class="field" style="max-width:220px;"><span>Mois à encoder</span>
          <select id="reel-month">${MONTHS_FR.map((m,idx)=>`<option value="${idx}" ${idx===reelMonth?'selected':''}>${m}</option>`).join("")}</select>
        </div>
        <div class="field" style="max-width:180px;"><span>Revenus réels du mois</span><input id="reel-revenu-mois" type="number" value="${(actuals[mk] && actuals[mk].revenu!==undefined)? actuals[mk].revenu : ''}" placeholder="€" /></div>
      </div>
      <div class="between" style="padding-top:4px;border-top:1px solid var(--card-lighter);padding-top:12px;">
        <span style="font-size:14px;font-weight:600;">Total dépenses du mois</span>
        <span style="font-size:14px;">
          <span class="muted-dark">Budget :</span> <strong>${fmtPrecise(totalBudget)}</strong>
          <span class="muted-dark" style="margin-left:10px;">Réel :</span> <strong style="color:${totalReel>totalBudget?'var(--coral-soft)':'var(--green)'};">${fmtPrecise(totalReel)}</strong>
        </span>
      </div>
      <p class="muted-dark" style="font-size:11px;margin-top:6px;">Les charges annuelles (crédits, taxes...) sont comparées différemment ci-dessous : ce n'est pas parce qu'une grosse facture tombe ce mois-ci que votre budget dérape.</p>
    </div>

    ${categories.length===0? `<div class="card"><p class="muted-dark" style="text-align:center;">Ajoutez d'abord des postes de dépenses dans l'onglet Postes.</p></div>` :
      catSummaries.map(cs=>{
        const ouvert = reelExpandedCat===cs.cat;
        const ecart = cs.reel - cs.budget;
        return `
        <div class="card" style="margin-bottom:10px;padding:0;overflow:hidden;">
          <div class="between" data-toggle-cat-reel="${esc(cs.cat)}" style="cursor:pointer;padding:16px;">
            <div>
              <strong style="font-size:14px;">${esc(cs.cat)}</strong>
              <p class="muted-dark" style="font-size:12px;margin:2px 0 0;">${cs.catItems.length} poste${cs.catItems.length>1?'s':''}</p>
            </div>
            <div style="text-align:right;">
              <div style="font-size:13px;"><span class="muted-dark">Budget</span> ${fmtPrecise(cs.budget)}</div>
              <div style="font-size:13px;">${cs.tousConnus? `<span class="muted-dark">Réel</span> <strong style="color:${ecart>0?'var(--coral-soft)':'var(--green)'};">${fmtPrecise(cs.reel)}</strong>` : `<span class="muted-dark">Réel partiel : ${fmtPrecise(cs.reel)}</span>`}</div>
            </div>
          </div>
          ${ouvert? `
          <div style="padding:0 16px 16px;border-top:1px solid var(--card-lighter);">
            ${cs.catItems.map(i=>{
              const v = getReelMontant(i.id, mk);
              if(i.frequence==='annuel'){
                let provisionne=0, paye=0;
                for(let m=0; m<=reelMonth; m++){ provisionne += monthlyEquivalent(i); const vv=getReelMontant(i.id, monthKey(comparatifYear,m)); if(vv!==null) paye += vv; }
                return `
                <div style="border-left:2px solid var(--card-lighter);padding:12px 0 12px 14px;margin-top:12px;">
                  <p style="margin:0 0 4px;font-size:13px;font-weight:500;">${esc(i.nom)} <span class="muted-dark">(annuel — ${fmt(i.montant)}/an)</span></p>
                  <p class="muted-dark" style="font-size:12px;margin:0 0 8px;">Provisionné depuis janvier : ${fmtPrecise(provisionne)} · Payé réellement cette année : ${fmtPrecise(paye)}</p>
                  <div class="field" style="max-width:180px;"><span>Payé en ${MONTHS_FR[reelMonth]} (0 si rien payé ce mois)</span><input type="number" data-reel-input="${esc(i.id)}" value="${v!==null? v : ''}" placeholder="€" /></div>
                </div>`;
              }
              return `
                <div style="border-left:2px solid var(--card-lighter);padding:10px 0 10px 14px;margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                  <span style="font-size:13px;">${esc(i.nom)} <span class="muted-dark">(budget ${fmtPrecise(monthlyEquivalent(i))})</span></span>
                  <input type="number" data-reel-input="${esc(i.id)}" value="${v!==null? v : ''}" placeholder="€" style="max-width:120px;" />
                </div>`;
            }).join("")}
          </div>` : ""}
        </div>`;
      }).join("")}
  `;
}

function attachReelListeners(){
  const yearPrev = document.getElementById("year-prev");
  const yearNext = document.getElementById("year-next");
  if(yearPrev) yearPrev.addEventListener("click", ()=>{ comparatifYear--; render(); });
  if(yearNext) yearNext.addEventListener("click", ()=>{ comparatifYear++; render(); });
  try{ drawComparatifChart(); }catch(e){ console.error("Erreur graphique comparatif :", e); }

  const monthSelect = document.getElementById("reel-month");
  if(monthSelect) monthSelect.addEventListener("change", ()=>{ reelMonth = Number(monthSelect.value); render(); });

  const revenuMoisInput = document.getElementById("reel-revenu-mois");
  if(revenuMoisInput) revenuMoisInput.addEventListener("change", ()=>{
    const mk = monthKey(comparatifYear, reelMonth);
    if(!actuals[mk]) actuals[mk] = {};
    actuals[mk].revenu = revenuMoisInput.value===""? undefined : Number(revenuMoisInput.value);
    saveActuals();
  });

  document.querySelectorAll("[data-toggle-cat-reel]").forEach(el=>{
    el.addEventListener("click", ()=>{
      const cat = el.dataset.toggleCatReel;
      reelExpandedCat = reelExpandedCat===cat ? null : cat;
      render();
    });
  });

  document.querySelectorAll("[data-reel-input]").forEach(input=>{
    input.addEventListener("change", ()=>{
      const mk = monthKey(comparatifYear, reelMonth);
      setReelMontant(input.dataset.reelInput, mk, input.value);
      render();
    });
  });
}

function computeReelDepenseTotal(mk){
  const a = actuals[mk];
  if(!a || !a.items) return null;
  const depenseIds = new Set(items.filter(i=>i.type==="depense").map(i=>i.id));
  let sum=0, found=false;
  Object.keys(a.items).forEach(id=>{ if(depenseIds.has(id)){ sum += Number(a.items[id])||0; found=true; } });
  return found? sum : null;
}
function drawComparatifChart(){
  const canvas = document.getElementById("comparatif-canvas");
  if(!canvas) return;
  const { prevRevenu, prevDepenseTotal } = computeTotals();
  const data = MONTHS_SHORT.map((label, idx)=>{
    const mk = monthKey(comparatifYear, idx);
    const a = actuals[mk] || {};
    const depReelCalc = computeReelDepenseTotal(mk);
    return {
      mois:label,
      revPrev: Math.round(prevRevenu),
      revReel: a.revenu!==undefined? Math.round(Number(a.revenu)) : null,
      depPrev: Math.round(prevDepenseTotal),
      depReel: depReelCalc!==null? Math.round(depReelCalc) : (a.depense!==undefined? Math.round(Number(a.depense)) : null),
    };
  });
  if(comparatifChart) comparatifChart.destroy();
  comparatifChart = new Chart(canvas, {
    type:'bar',
    data:{
      labels: data.map(d=>d.mois),
      datasets:[
        {label:'Revenus prévus', data:data.map(d=>d.revPrev), backgroundColor:'#8A7238', borderRadius:4},
        {label:'Revenus réels', data:data.map(d=>d.revReel), backgroundColor:'#E8B94B', borderRadius:4},
        {label:'Dépenses prévues', data:data.map(d=>d.depPrev), backgroundColor:'#7A4238', borderRadius:4},
        {label:'Dépenses réelles', data:data.map(d=>d.depReel), backgroundColor:'#E96A56', borderRadius:4},
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      scales:{
        x:{ ticks:{color:'#A9C7C0', font:{family:'Inter', size:11}}, grid:{color:'#256259'} },
        y:{ ticks:{color:'#A9C7C0', font:{family:'Inter', size:11}}, grid:{color:'#256259'} },
      },
      plugins:{ legend:{ labels:{ color:'#F6F1E4', font:{family:'Inter', size:11} } } }
    }
  });
}

function attachDashboardListeners(){
  // Ces deux listeners sont attachés en premier, avant tout code pouvant potentiellement
  // échouer (graphique...), pour qu'ils fonctionnent quoi qu'il arrive ensuite.
  document.querySelectorAll("[data-dismiss-alerte]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const ignorees = Array.isArray(profile.alertesIgnorees) ? [...profile.alertesIgnorees] : [];
      ignorees.push(btn.dataset.dismissAlerte);
      profile = { ...profile, alertesIgnorees: ignorees };
      saveProfile();
      render();
    });
  });
  document.querySelectorAll("[data-goto-postes]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ activeTab="postes"; postesFormOpen=true; editingItemId=null; posteFormType="depense"; posteFormCat=CATEGORIES_DEPENSE[0]; posteFieldStash={nom:"",montant:"",frequence:"mensuel",dateFin:""}; render(); });
  });

  const giftBtn = document.getElementById("btn-create-gift-project");
  if(giftBtn) giftBtn.addEventListener("click", ()=>{ prefillProject = {nom:"Mon cadeau d'anniversaire"}; activeTab="projets"; projectsFormOpen=true; render(); });
}

/* ---------------------------------- POSTES ---------------------------------- */
/* Ligne de résumé catégorie, en grille CSS partagée avec les lignes sœurs : le nombre,
   le "€/mois" et le % démarrent toujours à la même position, quelle que soit la largeur
   du nom de catégorie ou du nombre de chiffres du montant. */
function renderRatioGridRow(label, montant, pct, pillHtml, opts){
  opts = opts || {};
  const color = opts.color || "inherit";
  const leader = `<span style="flex:1;border-bottom:1px dotted var(--card-lighter);margin:0 8px;min-width:10px;height:1px;align-self:center;"></span>`;
  return `
    <div style="display:flex;align-items:center;overflow:hidden;min-width:0;">
      <span style="font-size:13px;white-space:nowrap;color:${color};">${label}</span>
      ${leader}
    </div>
    <span style="font-size:13px;white-space:nowrap;text-align:right;color:var(--muted-dark);">${fmtNumberOnly(montant)}</span>
    <span style="font-size:13px;white-space:nowrap;color:var(--muted-dark);">€/mois</span>
    <span style="font-size:13px;white-space:nowrap;text-align:right;color:${color};">${pct}</span>
    <span style="white-space:nowrap;">${pillHtml||""}</span>`;
}

function renderResumeCategoriesPostes(){
  const { rows, epargneTotal, prevRevenu } = computeCategoryRows();
  if(rows.length===0 && !epargneTotal) return "";
  const pctEpargne = prevRevenu>0? epargneTotal/prevRevenu : 0;
  return `
    <div class="card" style="margin-bottom:20px;">
      <h3 class="display" style="font-size:15px;margin-bottom:14px;">Résumé par catégorie — % des revenus</h3>
      <div style="display:grid;grid-template-columns:1fr auto auto auto auto;column-gap:8px;row-gap:10px;align-items:center;">
        ${rows.map(r=> renderRatioGridRow(esc(r.cat), r.montant, formatPct(r.pct), ratioPill(r.status))).join("")}
        ${epargneTotal>0? `
        <div style="grid-column:1 / -1;border-top:1px solid var(--card-lighter);margin-top:4px;"></div>
        ${renderRatioGridRow("Épargne réelle", epargneTotal, formatPct(pctEpargne), "", {color:"var(--green)"})}` : ""}
      </div>
    </div>`;
}

function renderPostes(){
  const revenus = items.filter(i=>i.type==="revenu");
  const depenses = items.filter(i=>i.type==="depense");
  const totalRev = revenus.filter(itemEstActif).reduce((s,i)=>s+monthlyEquivalent(i),0);
  const totalDep = depenses.filter(itemEstActif).reduce((s,i)=>s+monthlyEquivalent(i),0);
  const cats = posteFormType==="revenu"? CATEGORIES_REVENU : CATEGORIES_DEPENSE;

  return `
    <div class="between" style="margin-bottom:20px;">
      <div>
        <h2 class="display" style="font-size:20px;">Vos postes</h2>
        <p class="muted" style="font-size:14px;">Revenus et dépenses, mensuels ou annuels — on s'occupe de tout convertir.</p>
      </div>
      ${!postesFormOpen? `<button class="btn btn-primary" id="btn-open-poste">${ICONS.plus} Ajouter</button>` : ""}
    </div>

    ${renderResumeCategoriesPostes()}

    <button class="suggestions-toggle" id="toggle-suggestions">${suggestionsOpen? "▾" : "▸"} Postes courants — ajoute-les en un clic</button>
    ${suggestionsOpen? renderSuggestions() : ""}

    ${postesFormOpen? `
    <div class="card">
      <div class="type-toggle" style="margin-bottom:16px;">
        <button id="type-revenu" style="background:${posteFormType==='revenu'?'var(--royal)':'var(--bg-deep)'};color:${posteFormType==='revenu'?'var(--card)':'var(--muted)'};">Revenu</button>
        <button id="type-depense" style="background:${posteFormType==='depense'?'var(--coral)':'var(--bg-deep)'};color:${posteFormType==='depense'?'var(--cream)':'var(--muted)'};">Dépense</button>
      </div>
      <div class="field"><span>Nom du poste</span><input id="poste-nom" value="${esc(posteFieldStash.nom)}" placeholder="${posteFormType==='revenu'? 'Ex : Salaire, Freelance...' : 'Ex : Loyer, Assurance auto...'}" /></div>
      <div style="height:12px;"></div>
      <div class="grid2">
        <div class="field"><span>Catégorie</span><select id="poste-cat">${cats.map(c=>`<option value="${c}" ${c===posteFormCat?'selected':''}>${c}</option>`).join("")}</select></div>
        <div class="field"><span>Fréquence</span><select id="poste-freq"><option value="mensuel" ${posteFieldStash.frequence==='mensuel'?'selected':''}>Mensuel</option><option value="annuel" ${posteFieldStash.frequence==='annuel'?'selected':''}>Annuel</option></select></div>
      </div>
      <div style="height:12px;"></div>
      <div class="field"><span id="poste-montant-label">Montant (par mois)</span><input id="poste-montant" type="number" value="${esc(posteFieldStash.montant)}" placeholder="€" /></div>
      <p id="poste-annual-preview" style="display:none;color:var(--gold);font-size:12px;margin-top:8px;"></p>
      <div style="height:12px;"></div>
      <div class="field"><span>Date de fin (optionnel — ex : fin de crédit)</span><input id="poste-date-fin" type="date" value="${esc(posteFieldStash.dateFin||'')}" /></div>
      <p class="muted-dark" style="font-size:12px;margin-top:6px;">Laissez vide si ce poste est permanent. Une fois cette date passée, il ne comptera plus dans vos totaux.</p>
      ${!editingItemId? `<p class="muted-dark" style="font-size:12px;margin-top:4px;">Le formulaire reste ouvert après chaque ajout, pour enchaîner plusieurs postes sans redescendre.</p>` : ""}
      <div class="form-actions">
        <button class="btn btn-primary" id="poste-save">${editingItemId? "Enregistrer les modifications" : "Ajouter ce poste"}</button>
        <button class="btn btn-ghost" id="poste-cancel">${editingItemId? "Annuler" : "Terminer"}</button>
      </div>
    </div>` : ""}

    <div class="card">
      <div class="between" style="margin-bottom:10px;"><div class="row"><span style="color:var(--green);"></span><h3 class="display" style="font-size:16px;">Revenus</h3></div><span style="color:var(--green);font-weight:700;">${fmt(totalRev)}/mois</span></div>
      ${revenus.length===0? `<p class="muted-dark" style="font-size:14px;">Rien ici pour l'instant. Ajoutez votre premier poste !</p>` :
        revenus.map(i=>{
          const actif = itemEstActif(i);
          return `
        <div class="list-row" style="${actif?'':'opacity:.55;'}">
          <div>
            <p style="margin:0;font-weight:500;">${esc(i.nom)}${!actif? ' <span class="muted-dark">(terminé)</span>' : ''}</p>
            <p class="muted-dark" style="font-size:12px;margin:2px 0 0;">${esc(i.categorie)} · ${i.frequence==='annuel'? `${fmt(i.montant)}/an` : `${fmt(i.montant)}/mois`}${i.frequence==='annuel'? ` · soit ${fmtPrecise(monthlyEquivalent(i))}/mois en moyenne` : ""}${(actif && totalRev>0)? ` · ${formatPct(monthlyEquivalent(i)/totalRev)} des revenus` : ""}${i.dateFin? ` · ${actif? `jusqu'au` : 'terminé le'} ${esc(i.dateFin)}` : ""}</p>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="icon-btn" data-edit="${esc(i.id)}">${ICONS.edit}</button>
            <button class="icon-btn" data-remove="${esc(i.id)}">${ICONS.trash}</button>
          </div>
        </div>`;}).join("")}
    </div>

    <div class="card">
      <div class="between" style="margin-bottom:10px;"><div class="row"><span style="color:var(--coral-soft);"></span><h3 class="display" style="font-size:16px;">Dépenses</h3></div><span style="color:var(--coral-soft);font-weight:700;">${fmt(totalDep)}/mois</span></div>
      ${depenses.length===0? `<p class="muted-dark" style="font-size:14px;">Rien ici pour l'instant. Ajoutez votre premier poste !</p>` :
        depenses.map(i=>{
          const actif = itemEstActif(i);
          return `
        <div class="list-row" style="${actif?'':'opacity:.55;'}">
          <div>
            <p style="margin:0;font-weight:500;">${esc(i.nom)}${!actif? ' <span class="muted-dark">(terminé)</span>' : ''}</p>
            <p class="muted-dark" style="font-size:12px;margin:2px 0 0;">${esc(i.categorie)} · ${i.frequence==='annuel'? `${fmt(i.montant)}/an` : `${fmt(i.montant)}/mois`}${i.frequence==='annuel'? ` · ${fmtPrecise(monthlyEquivalent(i))}/mois à provisionner` : ""}${(actif && totalRev>0)? ` · ${formatPct(monthlyEquivalent(i)/totalRev)} des revenus` : ""}${i.dateFin? ` · ${actif? `jusqu'au` : 'terminé le'} ${esc(i.dateFin)}` : ""}</p>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="icon-btn" data-edit="${esc(i.id)}">${ICONS.edit}</button>
            <button class="icon-btn" data-remove="${esc(i.id)}">${ICONS.trash}</button>
          </div>
        </div>`;}).join("")}
    </div>

    ${renderPostesACompleter()}
  `;
}

function renderPostesACompleter(){
  const aCompleter = items.filter(i=>Number(i.montant)===0);
  if(aCompleter.length===0) return "";
  return `
    <div class="card dashed" id="postes-a-completer" style="margin-top:20px;">
      <h3 class="display" style="font-size:15px;margin-bottom:4px;">Montants à compléter (${aCompleter.length})</h3>
      <p class="muted-dark" style="font-size:12px;margin-bottom:14px;">Postes ajoutés en sélection groupée — indique un montant pour chacun.</p>
      ${aCompleter.map(i=>`
        <div class="row" style="justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap;">
          <span style="font-size:13px;">${esc(i.nom)} <span class="muted-dark">(${esc(i.categorie)} · ${i.frequence==='annuel'?'par an':'par mois'})</span></span>
          <input type="number" data-complete-montant="${esc(i.id)}" placeholder="€" style="max-width:120px;" />
        </div>`).join("")}
      <button class="btn btn-primary" id="btn-save-completer" style="margin-top:6px;">Enregistrer ces montants</button>
    </div>`;
}

function groupByCategorie(list){
  const groups = {};
  list.forEach(s=>{ (groups[s.categorie] = groups[s.categorie]||[]).push(s); });
  return groups;
}

function renderChipGroup(list, type){
  const groups = groupByCategorie(list);
  return Object.keys(groups).map(cat=>`
    <div class="chip-group">
      <div class="chip-group-title">${esc(cat)}</div>
      <div class="chips">
        ${groups[cat].map(s=>{
          const idx = (type==='revenu'? SUGGESTIONS_REVENUS : SUGGESTIONS_DEPENSES).indexOf(s);
          const key = `${type}:${idx}`;
          const selected = selectedSuggestions.has(key);
          return selectionModeOn
            ? `<button class="chip ${selected?'chip-selected':''}" data-select-suggest="${key}">${selected? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:14px;height:14px;"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ICONS.smallplus} ${esc(s.nom)} <span class="muted-dark">${s.frequence==='annuel'? '/an':'/mois'}</span></button>`
            : `<button class="chip" data-suggest="${key}">${ICONS.smallplus} ${esc(s.nom)} <span class="muted-dark">${s.frequence==='annuel'? '/an':'/mois'}</span></button>`;
        }).join("")}
      </div>
    </div>`).join("");
}

function renderSuggestions(){
  return `
  <div class="card">
    <div class="between" style="margin-bottom:10px;">
      <h3 class="display" style="font-size:15px;">Postes courants</h3>
      <button class="btn btn-ghost" id="toggle-selection-mode" style="font-size:12px;padding:6px 12px;">${selectionModeOn? 'Terminer la sélection' : 'Sélection multiple'}</button>
    </div>
    ${selectionModeOn? `<p class="muted-dark" style="font-size:12px;margin-bottom:10px;">Cochez tous les postes dont vous avez besoin, vous encoderez tous les montants d'un coup en bas de page.</p>` : ""}
    <div class="row" style="margin-bottom:4px;"><h3 class="display" style="font-size:15px;color:var(--green);">Revenus courants</h3></div>
    ${renderChipGroup(SUGGESTIONS_REVENUS, 'revenu')}
    <div class="divider" style="margin:14px 0;"></div>
    <div class="row" style="margin-bottom:4px;"><h3 class="display" style="font-size:15px;color:var(--coral-soft);">Dépenses courantes</h3></div>
    ${renderChipGroup(SUGGESTIONS_DEPENSES, 'depense')}
    ${!selectionModeOn? `<p class="muted-dark" style="font-size:12px;margin-top:6px;margin-bottom:0;">Cliquez sur un poste pour l'ajouter, vous n'aurez plus qu'à indiquer le montant</p>` : ""}
  </div>
  ${selectionModeOn && selectedSuggestions.size>0? `
  <div class="card dashed" style="margin-top:12px;position:sticky;bottom:12px;z-index:10;">
    <div class="between">
      <span style="font-size:13px;">${selectedSuggestions.size} poste${selectedSuggestions.size>1?'s':''} sélectionné${selectedSuggestions.size>1?'s':''}</span>
      <button class="btn btn-primary" id="btn-add-selection">Ajouter cette sélection</button>
    </div>
  </div>` : ""}`;
}

function attachPostesListeners(){
  const openBtn = document.getElementById("btn-open-poste");
  if(openBtn) openBtn.addEventListener("click", ()=>{ postesFormOpen=true; editingItemId=null; posteFormType="revenu"; posteFormCat=CATEGORIES_REVENU[0]; posteFieldStash={nom:"",montant:"",frequence:"mensuel",dateFin:""}; render(); });

  const toggleSugg = document.getElementById("toggle-suggestions");
  if(toggleSugg) toggleSugg.addEventListener("click", ()=>{ suggestionsOpen=!suggestionsOpen; render(); });

  const toggleSelMode = document.getElementById("toggle-selection-mode");
  if(toggleSelMode) toggleSelMode.addEventListener("click", ()=>{
    selectionModeOn = !selectionModeOn;
    selectedSuggestions = new Set();
    render();
  });
  document.querySelectorAll("[data-select-suggest]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const key = btn.dataset.selectSuggest;
      if(selectedSuggestions.has(key)) selectedSuggestions.delete(key); else selectedSuggestions.add(key);
      render();
    });
  });
  const addSelectionBtn = document.getElementById("btn-add-selection");
  if(addSelectionBtn) addSelectionBtn.addEventListener("click", ()=>{
    selectedSuggestions.forEach(key=>{
      const [type, idxStr] = key.split(":");
      const sugg = (type==='revenu'? SUGGESTIONS_REVENUS : SUGGESTIONS_DEPENSES)[Number(idxStr)];
      items.push({ id: uid(), type, nom: sugg.nom, categorie: sugg.categorie, frequence: sugg.frequence, montant: 0, dateFin: "" });
    });
    saveItems();
    selectionModeOn = false;
    selectedSuggestions = new Set();
    render();
    const completerEl = document.getElementById("postes-a-completer");
    if(completerEl) completerEl.scrollIntoView({behavior:"smooth", block:"start"});
  });

  const saveCompleterBtn = document.getElementById("btn-save-completer");
  if(saveCompleterBtn) saveCompleterBtn.addEventListener("click", ()=>{
    document.querySelectorAll("[data-complete-montant]").forEach(input=>{
      if(input.value!==""){
        items = items.map(i => i.id===input.dataset.completeMontant ? { ...i, montant: Number(input.value) } : i);
      }
    });
    saveItems();
    render();
  });

  document.querySelectorAll("[data-suggest]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const [type, idxStr] = btn.dataset.suggest.split(":");
      const sugg = (type==='revenu'? SUGGESTIONS_REVENUS : SUGGESTIONS_DEPENSES)[Number(idxStr)];
      postesFormOpen = true;
      editingItemId = null;
      posteFormType = type;
      posteFormCat = sugg.categorie;
      posteFieldStash = { nom: sugg.nom, montant: "", frequence: sugg.frequence, dateFin: "" };
      render();
      const montantEl = document.getElementById("poste-montant");
      if(montantEl) montantEl.focus();
    });
  });

  if(postesFormOpen){
    const freqSelect = document.getElementById("poste-freq");
    const montantInput = document.getElementById("poste-montant");
    const label = document.getElementById("poste-montant-label");
    const preview = document.getElementById("poste-annual-preview");

    function updatePreview(){
      label.textContent = `Montant (${freqSelect.value==='mensuel'? 'par mois' : 'par an'})`;
      if(freqSelect.value==='annuel' && montantInput.value){
        preview.style.display='block';
        preview.textContent = `Aurya vous proposera de mettre ${fmtPrecise(Number(montantInput.value)/12)} de côté chaque mois pour cette facture.`;
      } else { preview.style.display='none'; }
    }
    freqSelect.addEventListener("change", updatePreview);
    montantInput.addEventListener("input", updatePreview);
    updatePreview();

    document.getElementById("type-revenu").addEventListener("click", ()=>{
      posteFormType="revenu"; posteFormCat=CATEGORIES_REVENU[0];
      stashPosteFields(); render();
    });
    document.getElementById("type-depense").addEventListener("click", ()=>{
      posteFormType="depense"; posteFormCat=CATEGORIES_DEPENSE[0];
      stashPosteFields(); render();
    });

    document.getElementById("poste-save").addEventListener("click", ()=>{
      const nom = document.getElementById("poste-nom").value.trim();
      const montant = document.getElementById("poste-montant").value;
      if(!nom || !montant) return;
      const dateFin = document.getElementById("poste-date-fin").value;
      const wasEditing = !!editingItemId;
      if(editingItemId){
        items = items.map(i => i.id===editingItemId ? {
          ...i, type: posteFormType, nom,
          categorie: document.getElementById("poste-cat").value,
          frequence: document.getElementById("poste-freq").value,
          montant: Number(montant),
          dateFin,
        } : i);
      } else {
        items.push({
          id: uid(), type: posteFormType, nom,
          categorie: document.getElementById("poste-cat").value,
          frequence: document.getElementById("poste-freq").value,
          montant: Number(montant),
          dateFin,
        });
      }
      saveItems();
      if(wasEditing){
        // Une modification se referme : c'était une correction ponctuelle.
        postesFormOpen=false;
        editingItemId=null;
      } else {
        // Un ajout laisse le formulaire ouvert, vidé, pour enchaîner sans redescendre.
        posteFieldStash = { nom:"", montant:"", frequence: document.getElementById("poste-freq").value, dateFin:"" };
      }
      render();
      if(!wasEditing){
        const nomEl = document.getElementById("poste-nom");
        if(nomEl) nomEl.focus();
      }
    });
    document.getElementById("poste-cancel").addEventListener("click", ()=>{ postesFormOpen=false; editingItemId=null; render(); });
  }

  document.querySelectorAll("[data-edit]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const item = items.find(i=>i.id===btn.dataset.edit);
      if(!item) return;
      postesFormOpen = true;
      editingItemId = item.id;
      posteFormType = item.type;
      posteFormCat = item.categorie;
      posteFieldStash = { nom: item.nom, montant: String(item.montant), frequence: item.frequence, dateFin: item.dateFin||"" };
      render();
    });
  });

  document.querySelectorAll("[data-remove]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      items = items.filter(i=>i.id!==btn.dataset.remove);
      saveItems();
      render();
    });
  });
}
let posteFieldStash = {nom:"", montant:"", frequence:"mensuel", dateFin:""};
function stashPosteFields(){
  const nomEl = document.getElementById("poste-nom");
  const montantEl = document.getElementById("poste-montant");
  const freqEl = document.getElementById("poste-freq");
  const dateFinEl = document.getElementById("poste-date-fin");
  if(nomEl) posteFieldStash.nom = nomEl.value;
  if(montantEl) posteFieldStash.montant = montantEl.value;
  if(freqEl) posteFieldStash.frequence = freqEl.value;
  if(dateFinEl) posteFieldStash.dateFin = dateFinEl.value;
}

/* ---------------------------------- PROJETS ---------------------------------- */
function monthsRemaining(dateStr){
  if(!dateStr) return null;
  const now = new Date();
  const target = new Date(dateStr+"T00:00:00");
  const months = (target.getFullYear()-now.getFullYear())*12 + (target.getMonth()-now.getMonth());
  return Math.max(1, months);
}

function renderProjets(){
  const { prevRevenu, prevDepenseTotal } = computeTotals();
  const secoursProjet = projects.find(p=>p.typeEpargne==="secours");
  const annuellesProjet = projects.find(p=>p.typeEpargne==="annuelles");
  const voitureProjet = projects.find(p=>p.typeEpargne==="voiture");

  const objectifSecours = Math.round(prevRevenu*6);
  const annualDepItems = items.filter(i=>i.frequence==="annuel" && i.type==="depense" && itemEstActif(i));
  const objectifAnnuelles = Math.round(annualDepItems.reduce((s,i)=>s+Number(i.montant),0));
  const suggestionAnnuelles = Math.round(annualDepItems.reduce((s,i)=>s+monthlyEquivalent(i),0));

  const aVoiture = items.some(i=>i.type==="depense" && itemEstActif(i) && (i.categorie==="Transport" || MOTS_CLES_VOITURE.test(i.nom)));
  const aCreditVoiture = items.some(i=>i.type==="depense" && itemEstActif(i) && (i.categorie==="Crédits"||i.categorie==="Banque & dettes") && MOTS_CLES_VOITURE.test(i.nom));
  const suggereVoiture = aVoiture && !aCreditVoiture;

  const epargneEssentielle = `
    <div class="card" style="margin-bottom:20px;">
      <h3 class="display" style="font-size:16px;margin-bottom:8px;">Vos 3 épargnes</h3>
      <p class="muted" style="font-size:13px;margin-bottom:16px;">Trois tiroirs séparés, trois objectifs différents : vous évitez de piocher dans l'épargne « projets » pour payer une facture annuelle, ou dans l'épargne de secours pour les vacances.</p>

      <div class="row" style="align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid var(--card-lighter);">
        <div style="flex:1;">
          <strong style="font-size:13px;">1. Épargne de secours</strong>
          <p class="muted-dark" style="font-size:12px;margin:4px 0 0;">L'objectif : atteindre 6 mois de revenus nets de côté, pour absorber un imprévu (perte de revenu, gros pépin) sans stress ni dette. Sur base de vos revenus actuels : ${fmt(objectifSecours)}.</p>
        </div>
        ${secoursProjet? `<span class="pill pill-green" style="white-space:nowrap;">Créé</span>` : `<button class="btn btn-ghost" data-create-epargne="secours" style="white-space:nowrap;">Créer ce compte</button>`}
      </div>

      <div class="row" style="align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:${suggereVoiture?'14px':'0'};${suggereVoiture?'padding-bottom:14px;border-bottom:1px solid var(--card-lighter);':''}">
        <div style="flex:1;">
          <strong style="font-size:13px;">2. Épargne charges annuelles</strong>
          <p class="muted-dark" style="font-size:12px;margin:4px 0 0;">${annualDepItems.length>0? `Pour couvrir vos ${annualDepItems.length} charge${annualDepItems.length>1?'s':''} annuelle${annualDepItems.length>1?'s':''} (${fmt(objectifAnnuelles)}/an) sans mauvaise surprise : ${fmt(suggestionAnnuelles)}/mois suffisent.` : `Ajoutez d'abord une charge annuelle dans l'onglet Postes (assurance, taxe...) pour que ce compte se calcule automatiquement.`}</p>
        </div>
        ${annualDepItems.length===0? "" : annuellesProjet? `<span class="pill pill-green" style="white-space:nowrap;">Créé</span>` : `<button class="btn btn-ghost" data-create-epargne="annuelles" style="white-space:nowrap;">Créer ce compte</button>`}
      </div>

      ${suggereVoiture? `
      <div class="row" style="align-items:flex-start;justify-content:space-between;gap:12px;">
        <div style="flex:1;">
          <strong style="font-size:13px;">Vous avez une voiture sans crédit en cours</strong>
          <p class="muted-dark" style="font-size:12px;margin:4px 0 0;">Tant mieux ! Mais elle finira par devoir être remplacée. Se constituer une épargne dédiée aujourd'hui évite un crédit surprise demain.</p>
        </div>
        ${voitureProjet? `<span class="pill pill-green" style="white-space:nowrap;">Créé</span>` : `<button class="btn btn-ghost" data-create-epargne="voiture" style="white-space:nowrap;">Créer ce compte</button>`}
      </div>` : ""}

      <p class="muted-dark" style="font-size:12px;margin-top:14px;padding-top:14px;border-top:1px solid var(--card-lighter);">3. Épargne long terme et projets : vos envies, à votre rythme, juste en dessous.</p>
    </div>`;

  return `
    <div class="between" style="margin-bottom:20px;">
      <div>
        <h2 class="display" style="font-size:20px;">Vos projets</h2>
        <p class="muted" style="font-size:14px;">Un week-end à la mer, un cadeau, un nouveau vélo... Aurya vous aide à y arriver petit à petit.</p>
      </div>
      ${!projectsFormOpen? `<button class="btn btn-primary" id="btn-open-projet">${ICONS.plus} Nouveau projet</button>` : ""}
    </div>

    ${epargneEssentielle}

    ${[secoursProjet, annuellesProjet, voitureProjet].filter(Boolean).length>0? `
    <div class="grid2" style="margin-bottom:20px;">
      ${[secoursProjet, annuellesProjet, voitureProjet].filter(Boolean).map(p=>renderProjectCard(p)).join("")}
    </div>` : ""}

    ${projectsFormOpen? `
    <div class="card">
      <div class="field"><span>Nom du projet</span><input id="projet-nom" placeholder="Ex : Week-end à la mer" value="${esc(prefillProject?.nom||'')}" /></div>
      <div style="height:12px;"></div>
      <div class="grid2">
        <div class="field"><span>Budget prévu</span><input id="projet-objectif" type="number" placeholder="Ex : 500 €" value="${esc(prefillProject?.objectif||'')}" /></div>
        <div class="field"><span>Date visée (optionnel)</span><input id="projet-date" type="date" /></div>
      </div>
      <div style="height:12px;"></div>
      <div class="field"><span id="projet-suggestion-label">Combien mettre de côté chaque mois (conseil : commence petit, ex 50 €)</span><input id="projet-suggestion" type="number" placeholder="50" value="${esc(prefillProject?.suggestionMensuelle||'')}" /></div>
      <div class="form-actions">
        <button class="btn btn-primary" id="projet-save">Créer le projet</button>
        <button class="btn btn-ghost" id="projet-cancel">Annuler</button>
      </div>
    </div>` : ""}

    ${projects.length===0 && !projectsFormOpen? `<div class="card"><p class="muted-dark" style="text-align:center;">Pas encore de projet libre. Et si vous vous prévoyiez une petite escapade ?</p></div>` : ""}

    <div class="grid2">
      ${projects.filter(p=>!p.typeEpargne).map(p=>renderProjectCard(p)).join("")}
    </div>
  `;
}

function renderProjectCard(p){
  const now = new Date();
  const total = Object.values(p.historique||{}).reduce((s,v)=>s+Number(v),0);
  const pct = Math.min(100, Math.round((total/p.objectif)*100));
  const reste = Math.max(0, p.objectif-total);
  const moisPourFinir = p.suggestionMensuelle>0? Math.ceil(reste/p.suggestionMensuelle) : null;
  const EPARGNE_LABELS = { secours:"Épargne de secours", annuelles:"Épargne charges annuelles", voiture:"Épargne remplacement voiture" };

  return `
  <div class="card" style="border:1px solid ${p.termine? 'var(--green)':'var(--card-lighter)'};">
    <div class="between" style="align-items:flex-start;margin-bottom:6px;">
      <div>
        ${p.typeEpargne? `<span class="pill" style="background:rgba(184,154,106,0.15);color:var(--gold-dim);margin-bottom:6px;display:inline-block;">${EPARGNE_LABELS[p.typeEpargne]}</span><br/>` : ""}
        <h3 class="display" style="font-size:17px;">${esc(p.nom)}</h3>
        <p class="muted-dark" style="font-size:12px;margin:2px 0 0;">Objectif : ${fmt(p.objectif)}${p.dateCible? ` · pour le ${new Date(p.dateCible+"T00:00:00").toLocaleDateString("fr-BE")}` : ""}</p>
      </div>
      <button class="icon-btn" data-remove-projet="${esc(p.id)}">${ICONS.trash}</button>
    </div>
    ${p.termine? `<p style="color:var(--green);font-weight:600;font-size:14px;margin:12px 0;">Objectif atteint, bravo !</p>` : `
    <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
    <div class="between muted" style="font-size:12px;margin-bottom:10px;">
      <span>${fmt(total)} épargnés (${pct}%)</span><span>Reste ${fmt(reste)}</span>
    </div>
    <p style="color:var(--gold);font-size:12px;margin-bottom:10px;">Conseil : ${fmt(p.suggestionMensuelle)}/mois${moisPourFinir? ` : à ce rythme, vous y êtes dans ${moisPourFinir} mois` : ""}</p>
    `}
    <div style="display:flex;gap:8px;align-items:flex-end;">
      <div class="field" style="flex:1;"><span>Ce mois, j'ai mis de côté</span><input type="number" placeholder="€" id="log-input-${esc(p.id)}" /></div>
      <button class="btn btn-primary" data-log-projet="${esc(p.id)}">Ajouter</button>
    </div>
  </div>`;
}

function attachProjetsListeners(){
  const openBtn = document.getElementById("btn-open-projet");
  if(openBtn) openBtn.addEventListener("click", ()=>{ projectsFormOpen=true; render(); });

  document.querySelectorAll("[data-create-epargne]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const { prevRevenu } = computeTotals();
      const type = btn.dataset.createEpargne;
      let nom, objectif, suggestionMensuelle;
      if(type==="secours"){
        nom = "Épargne de secours"; objectif = Math.round(prevRevenu*6); suggestionMensuelle = Math.max(1, Math.round(prevRevenu*0.05));
      } else if(type==="annuelles"){
        const annualDepItems = items.filter(i=>i.frequence==="annuel" && i.type==="depense" && itemEstActif(i));
        nom = "Épargne charges annuelles"; objectif = Math.round(annualDepItems.reduce((s,i)=>s+Number(i.montant),0)); suggestionMensuelle = Math.round(annualDepItems.reduce((s,i)=>s+monthlyEquivalent(i),0));
      } else {
        nom = "Épargne remplacement voiture"; objectif = 8000; suggestionMensuelle = 50;
      }
      projects.push({ id: uid(), nom, objectif, dateCible:"", suggestionMensuelle, historique:{}, termine:false, typeEpargne: type });
      saveProjects();
      render();
    });
  });

  if(projectsFormOpen){
    const objectifEl = document.getElementById("projet-objectif");
    const dateEl = document.getElementById("projet-date");
    const suggEl = document.getElementById("projet-suggestion");
    const label = document.getElementById("projet-suggestion-label");

    function updateSuggestion(){
      if(!objectifEl.value){ label.textContent = "Combien mettre de côté chaque mois (conseil : commence petit, ex 50 €)"; return; }
      const mr = monthsRemaining(dateEl.value);
      if(mr){
        const auto = Math.ceil(Number(objectifEl.value)/mr);
        label.textContent = `Combien mettre de côté chaque mois (suggestion : ${auto} €)`;
        suggEl.placeholder = String(auto);
      } else {
        label.textContent = "Combien mettre de côté chaque mois (conseil : commence petit, ex 50 €)";
        suggEl.placeholder = "50";
      }
    }
    objectifEl.addEventListener("input", updateSuggestion);
    dateEl.addEventListener("change", updateSuggestion);

    document.getElementById("projet-save").addEventListener("click", ()=>{
      const nom = document.getElementById("projet-nom").value.trim();
      const objectif = objectifEl.value;
      if(!nom || !objectif) return;
      const mr = monthsRemaining(dateEl.value);
      const autoSugg = mr? Math.ceil(Number(objectif)/mr) : 50;
      projects.push({
        id: uid(), nom, objectif: Number(objectif),
        dateCible: dateEl.value || null,
        suggestionMensuelle: Number(suggEl.value || autoSugg),
        historique: {}, termine: false,
      });
      saveProjects();
      projectsFormOpen=false; prefillProject=null;
      render();
    });
    document.getElementById("projet-cancel").addEventListener("click", ()=>{ projectsFormOpen=false; prefillProject=null; render(); });
  }

  document.querySelectorAll("[data-remove-projet]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      projects = projects.filter(p=>p.id!==btn.dataset.removeProjet);
      saveProjects(); render();
    });
  });
  document.querySelectorAll("[data-log-projet]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const id = btn.dataset.logProjet;
      const input = document.getElementById(`log-input-${id}`);
      const montant = input.value;
      if(!montant) return;
      const now = new Date();
      const mk = monthKey(now.getFullYear(), now.getMonth());
      projects = projects.map(p=>{
        if(p.id!==id) return p;
        const historique = {...p.historique, [mk]: (Number(p.historique[mk])||0)+Number(montant)};
        const total = Object.values(historique).reduce((s,v)=>s+Number(v),0);
        return {...p, historique, termine: total>=p.objectif};
      });
      saveProjects(); render();
    });
  });
}

/* ---------------------------------- PROFIL ---------------------------------- */
function renderProfil(){
  const bday = birthdayInfo(profile.naissance);
  const situation = profile.situation || "celibataire";
  const nombreRevenus = Number(profile.nombreRevenus) || 1;
  const aEnfants = !!profile.aEnfants;
  const enfants = Array.isArray(profile.enfants) ? profile.enfants : [];
  return `
    <h2 class="display" style="font-size:20px;margin-bottom:16px;">Votre profil</h2>
    <div class="card card-narrow">
      <div class="field"><span>Prénom</span><input id="profil-prenom" value="${esc(profile.prenom)}" /></div>
      <div style="height:12px;"></div>
      <div class="field"><span>Date de naissance</span><input id="profil-naissance" type="date" value="${esc(profile.naissance||'')}" /></div>
      ${bday? `<p class="muted" style="font-size:12px;margin-top:10px;">Vous avez ${bday.age} ans. Prochain anniversaire dans ${bday.daysUntil} jour${bday.daysUntil>1?'s':''}</p>` : ""}

      <div style="height:16px;"></div>
      <div class="field"><span>Votre situation</span></div>
      <div class="type-toggle" style="margin-top:6px;">
        <button type="button" id="profil-celibataire" style="background:${situation==='celibataire'?'var(--royal)':'var(--bg-deep)'};color:${situation==='celibataire'?'var(--card)':'var(--muted)'};">Célibataire</button>
        <button type="button" id="profil-couple" style="background:${situation==='couple'?'var(--royal)':'var(--bg-deep)'};color:${situation==='couple'?'var(--card)':'var(--muted)'};">En couple</button>
      </div>
      <div id="profil-revenus-block" style="display:${situation==='couple'?'block':'none'};margin-top:12px;">
        <div class="field"><span>Combien de revenus dans le foyer ?</span></div>
        <div class="type-toggle" style="margin-top:6px;">
          <button type="button" id="profil-rev-1" style="background:${nombreRevenus===1?'var(--royal)':'var(--bg-deep)'};color:${nombreRevenus===1?'var(--card)':'var(--muted)'};">1 revenu</button>
          <button type="button" id="profil-rev-2" style="background:${nombreRevenus===2?'var(--royal)':'var(--bg-deep)'};color:${nombreRevenus===2?'var(--card)':'var(--muted)'};">2 revenus</button>
        </div>
      </div>

      <div style="margin-top:16px;">
        <div class="field"><span>Avez-vous des enfants ?</span></div>
        <div class="type-toggle" style="margin-top:6px;">
          <button type="button" id="profil-enfants-non" style="background:${!aEnfants?'var(--royal)':'var(--bg-deep)'};color:${!aEnfants?'var(--card)':'var(--muted)'};">Non</button>
          <button type="button" id="profil-enfants-oui" style="background:${aEnfants?'var(--royal)':'var(--bg-deep)'};color:${aEnfants?'var(--card)':'var(--muted)'};">Oui</button>
        </div>
      </div>
      <div id="profil-nombre-enfants-block" style="display:${aEnfants?'block':'none'};margin-top:12px;">
        <div id="profil-enfants-list">${renderEnfantsRows(enfants, "profil")}</div>
        <button type="button" class="btn btn-ghost" id="profil-add-enfant" style="margin-top:4px;">${ICONS.plus} Ajouter un enfant</button>
      </div>

      <div style="border-top:1px solid var(--card-lighter);margin-top:16px;padding-top:16px;">
        <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;">
          <input type="checkbox" id="profil-consentement" ${profile.consentementAdmin? 'checked':''} style="margin-top:3px;width:16px;height:16px;flex-shrink:0;" />
          <span style="font-size:13px;color:var(--muted);">Autoriser Hélène à consulter et, si besoin, modifier mes informations pour me conseiller sur mon budget. Sans cette autorisation, elle ne voit aucun de mes montants.</span>
        </label>
        <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;margin-top:12px;">
          <input type="checkbox" id="profil-masquer-etat" ${profile.masquerEtat? 'checked':''} style="margin-top:3px;width:16px;height:16px;flex-shrink:0;" />
          <span style="font-size:13px;color:var(--muted);">Ne pas montrer à Hélène si mon budget prévu est en plus ou en moins. Elle ne pourra pas voir que j'ai besoin d'aide.</span>
        </label>
      </div>

      <div style="height:14px;"></div>
      <button class="btn btn-primary" id="profil-save">Enregistrer</button>
    </div>

    <div class="card card-narrow">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Votre compte</h3>
      <p class="muted" style="font-size:13px;margin-bottom:4px;">Identifiant : <strong style="color:var(--royal);">${esc(currentUser? (compteAvecEmail(currentUser) ? currentUser.email : currentUser.email.split('@')[0]) : "")}</strong></p>
      <p class="muted-dark" style="font-size:12px;margin-bottom:14px;">Vos données sont privées, protégées par votre mot de passe, et vous suivent sur tous vos appareils.</p>
      <button class="btn btn-ghost" id="btn-switch-profile">Se déconnecter</button>
      <a class="btn btn-ghost" href="livre-or.html" style="text-decoration:none;">Laisser un avis</a>
    </div>
    ${compteAvecEmail(currentUser)? "" : `
    <div class="card card-narrow">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Me connecter avec mon e-mail</h3>
      <p class="muted" style="font-size:13px;margin-bottom:14px;">Avec votre adresse e-mail, vous pourrez réinitialiser vous-même votre mot de passe. Elle remplacera votre identifiant dès que vous aurez ouvert le lien reçu.</p>
      <div class="field"><label for="lier-email">Adresse e-mail</label><input id="lier-email" type="email" autocomplete="email" /></div>
      <div style="height:10px;"></div>
      <div class="field"><label for="lier-mdp">Mot de passe actuel</label><input id="lier-mdp" type="password" autocomplete="current-password" /></div>
      <p class="compte-info" id="lier-info" role="status" hidden></p>
      <div style="height:12px;"></div>
      <button class="btn btn-ghost" id="lier-envoyer">Recevoir le lien</button>
    </div>`}

    <div class="card card-narrow">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Changer mon mot de passe</h3>
      <p class="muted-dark" style="font-size:12px;margin-bottom:14px;">${avisMotDePasse(currentUser)}</p>
      <div class="field"><span>Mot de passe actuel</span>
        <div class="pwd-field"><input id="pwd-current" type="password" autocomplete="current-password" /><button type="button" class="pwd-toggle" data-toggle-target="pwd-current"></button></div>
      </div>
      <div style="height:10px;"></div>
      <div class="field"><span>Nouveau mot de passe (10 caractères minimum)</span>
        <div class="pwd-field"><input id="pwd-new" type="password" autocomplete="new-password" /><button type="button" class="pwd-toggle" data-toggle-target="pwd-new"></button></div>
      </div>
      <p id="pwd-feedback" style="display:none;font-size:13px;margin-top:8px;"></p>
      <div style="height:12px;"></div>
      <button class="btn btn-ghost" id="btn-change-pwd">Mettre à jour le mot de passe</button>
    </div>

    <div class="card card-narrow">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Garder une copie de vos données</h3>
      <p class="muted" style="font-size:13px;margin-bottom:14px;">Tout ce que vous encodez est sauvegardé automatiquement sur votre compte. Vous pouvez aussi garder une copie sur votre appareil :</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-ghost" id="btn-export">Télécharger une sauvegarde</button>
        <label class="btn btn-ghost" style="cursor:pointer;margin:0;">
          Restaurer une sauvegarde
          <input type="file" id="btn-import" accept="application/json" style="display:none;" />
        </label>
      </div>
      <p id="import-feedback" class="muted-dark" style="font-size:12px;margin-top:10px;"></p>
    </div>

    <div class="card card-narrow" style="border-color:var(--coral-soft);">
      <h3 class="display" style="font-size:16px;margin-bottom:6px;">Supprimer mon compte</h3>
      <p class="muted" style="font-size:13px;margin-bottom:14px;">Votre budget, vos projets, vos messages et votre accès sont effacés tout de suite, sans retour possible. Téléchargez d'abord une sauvegarde si vous voulez garder vos chiffres.</p>
      <div class="field"><label for="suppr-mdp">Mot de passe actuel</label><input id="suppr-mdp" type="password" autocomplete="current-password" /></div>
      <p class="compte-info" id="suppr-info" role="status" hidden></p>
      <div style="height:12px;"></div>
      <button class="btn btn-ghost" id="btn-supprimer-compte" style="color:var(--coral);">Supprimer mon compte et mes données</button>
    </div>
  `;
}
let profilState = null;
function attachProfilListeners(){
  profilState = {
    situation: profile.situation || "celibataire",
    nombreRevenus: profile.nombreRevenus || 1,
    aEnfants: !!profile.aEnfants,
    enfants: Array.isArray(profile.enfants) ? [...profile.enfants] : [],
  };
  const revenusBlock = document.getElementById("profil-revenus-block");
  const enfantsBlock = document.getElementById("profil-nombre-enfants-block");
  const enfantsListEl = document.getElementById("profil-enfants-list");
  const btnCeli = document.getElementById("profil-celibataire");
  const btnCouple = document.getElementById("profil-couple");
  const btnRev1 = document.getElementById("profil-rev-1");
  const btnRev2 = document.getElementById("profil-rev-2");
  const btnEnfantsNon = document.getElementById("profil-enfants-non");
  const btnEnfantsOui = document.getElementById("profil-enfants-oui");
  const btnAddEnfant = document.getElementById("profil-add-enfant");

  function styleToggle(activeBtn, inactiveBtn){
    activeBtn.style.background = "var(--royal)"; activeBtn.style.color = "var(--card)";
    inactiveBtn.style.background = "var(--bg-deep)"; inactiveBtn.style.color = "var(--muted)";
  }
  function syncEnfantsFromInputs(){ profilState.enfants = readEnfantsRows(profilState.enfants.length, "profil"); }
  function renderEnfantsList(){
    enfantsListEl.innerHTML = renderEnfantsRows(profilState.enfants, "profil");
    enfantsListEl.querySelectorAll("[data-remove-enfant]").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        syncEnfantsFromInputs();
        profilState.enfants.splice(Number(btn.dataset.removeEnfant), 1);
        renderEnfantsList();
      });
    });
  }

  btnCeli.addEventListener("click", ()=>{ profilState.situation="celibataire"; profilState.nombreRevenus=1; styleToggle(btnCeli, btnCouple); revenusBlock.style.display="none"; });
  btnCouple.addEventListener("click", ()=>{ profilState.situation="couple"; styleToggle(btnCouple, btnCeli); revenusBlock.style.display="block"; });
  btnRev1.addEventListener("click", ()=>{ profilState.nombreRevenus=1; styleToggle(btnRev1, btnRev2); });
  btnRev2.addEventListener("click", ()=>{ profilState.nombreRevenus=2; styleToggle(btnRev2, btnRev1); });
  btnEnfantsNon.addEventListener("click", ()=>{ profilState.aEnfants=false; styleToggle(btnEnfantsNon, btnEnfantsOui); enfantsBlock.style.display="none"; });
  btnEnfantsOui.addEventListener("click", ()=>{
    profilState.aEnfants=true; styleToggle(btnEnfantsOui, btnEnfantsNon); enfantsBlock.style.display="block";
    if(profilState.enfants.length===0){ profilState.enfants.push({annee:"", niveauEtude:NIVEAUX_ETUDE[0]}); renderEnfantsList(); }
  });
  btnAddEnfant.addEventListener("click", ()=>{
    syncEnfantsFromInputs();
    profilState.enfants.push({annee:"", niveauEtude:NIVEAUX_ETUDE[0]});
    renderEnfantsList();
  });

  document.getElementById("profil-save").addEventListener("click", ()=>{
    const prenom = document.getElementById("profil-prenom").value.trim();
    if(profilState.aEnfants) syncEnfantsFromInputs();
    profile = {
      ...profile, // garde les autres champs (règlement accepté, date du mot de passe...)
      prenom: prenom || profile.prenom,
      naissance: document.getElementById("profil-naissance").value,
      situation: profilState.situation,
      nombreRevenus: profilState.situation==="couple" ? profilState.nombreRevenus : 1,
      aEnfants: profilState.aEnfants,
      enfants: profilState.aEnfants ? profilState.enfants : [],
      consentementAdmin: document.getElementById("profil-consentement").checked,
      masquerEtat: document.getElementById("profil-masquer-etat").checked,
    };
    saveProfile();
    render();
  });

  document.getElementById("btn-switch-profile").addEventListener("click", ()=>{
    logout();
  });

  const btnLier = document.getElementById("lier-envoyer");
  if(btnLier) btnLier.addEventListener("click", async ()=>{
    const info = (t, ok)=>{ const el = document.getElementById("lier-info"); el.textContent = t; el.className = "compte-info " + (ok?"ok":"erreur"); el.hidden = false; };
    const email = document.getElementById("lier-email").value.trim().toLowerCase(), mdp = document.getElementById("lier-mdp").value;
    if(!email.includes("@") || !mdp){ info("Indiquez votre adresse e-mail et votre mot de passe actuel."); return; }
    btnLier.disabled = true;
    try{
      fbAuth.languageCode = "fr";
      await currentUser.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(currentUser.email, mdp));
      await currentUser.verifyBeforeUpdateEmail(email);
      info("Un lien vient d'être envoyé à " + email + ". Une fois ouvert, reconnectez-vous avec cette adresse.", true);
    }catch(e){ info(translateAuthError(e.code)); }
    btnLier.disabled = false;
  });

  document.getElementById("btn-supprimer-compte").addEventListener("click", async (ev)=>{
    const info = t=>{ const el = document.getElementById("suppr-info"); el.textContent = t; el.className = "compte-info erreur"; el.hidden = false; };
    const mdp = document.getElementById("suppr-mdp").value;
    if(!mdp){ info("Indiquez votre mot de passe actuel."); return; }
    if(!confirm("Supprimer définitivement votre compte et toutes vos données ? Cette action ne peut pas être annulée.")) return;
    const btn = ev.currentTarget; btn.disabled = true;
    try{
      await currentUser.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(currentUser.email, mdp));
      const id = currentUser.uid, msgs = await fbDb.collection("chats").doc(id).collection("messages").get(), aEffacer = [];
      msgs.forEach(d=> aEffacer.push(d.ref));
      for(const ref of aEffacer) await ref.delete();
      const accords = await accordsCharte(fbDb, id);
      for(const c of ["mots_de_passe","membres_fiches","auryaUsers"]) await fbDb.collection(c).doc(id).delete();
      for(const a of accords) await a.ref.delete(); // preuves : effaçables seulement après le compte
      await currentUser.delete();
      goToLogin();
    }catch(e){ info(e.code ? translateAuthError(e.code) : "La suppression n'est pas terminée. Réessayez."); btn.disabled = false; }
  });

  document.querySelectorAll(".pwd-toggle[data-toggle-target]").forEach(btn=>{
    btn.innerHTML = ICONS.eye;
    btn.addEventListener("click", ()=>{
      const input = document.getElementById(btn.dataset.toggleTarget);
      input.type = input.type === "password" ? "text" : "password";
    });
  });
  document.getElementById("btn-change-pwd").addEventListener("click", async ()=>{
    const oldPwd = document.getElementById("pwd-current").value;
    const newPwd = document.getElementById("pwd-new").value;
    const feedback = document.getElementById("pwd-feedback");
    feedback.style.display = "none";
    if(!oldPwd || newPwd.length < PWD_MIN){
      feedback.textContent = "Indiquez votre mot de passe actuel et un nouveau mot de passe d'au moins 10 caractères.";
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
      return;
    }
    try{
      await doChangePassword(oldPwd, newPwd);
      if(!charteAJour(profile)){ appStage = "charte"; render(); return; } // nouveau mot de passe : charte à valider
      document.getElementById("pwd-current").value = "";
      document.getElementById("pwd-new").value = "";
      feedback.textContent = "Mot de passe mis à jour. Prochain renouvellement dans 3 mois.";
      feedback.style.color = "var(--green)"; feedback.style.display = "block";
    }catch(e){
      feedback.textContent = translateAuthError(e.code);
      feedback.style.color = "var(--coral)"; feedback.style.display = "block";
    }
  });

  document.getElementById("btn-export").addEventListener("click", ()=>{
    const backup = { email: currentUser? currentUser.email : "", profile, items, projects, actuals, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aurya-sauvegarde-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  document.getElementById("btn-import").addEventListener("change", (e)=>{
    const file = e.target.files[0];
    const feedback = document.getElementById("import-feedback");
    if(!file) return;
    const reader = new FileReader();
    reader.onload = (ev)=>{
      try{
        const data = JSON.parse(ev.target.result);
        if(!data.profile || !Array.isArray(data.items) || !Array.isArray(data.projects)){
          throw new Error("Format invalide");
        }
        profile = data.profile;
        items = data.items;
        projects = data.projects;
        actuals = data.actuals || {};
        saveProfile(); saveItems(); saveProjects(); saveActuals();
        feedback.textContent = "Sauvegarde restaurée avec succès dans votre espace !";
        feedback.style.color = "var(--green)";
        render();
      }catch(err){
        feedback.textContent = "Ce fichier ne semble pas être une sauvegarde Aurya valide.";
        feedback.style.color = "var(--coral-soft)";
      }
    };
    reader.readAsText(file);
  });
}

/* ---------------------------------- ADMIN (vue conseil, lecture seule) ---------------------------------- */

/* ---------------------------------- CHAT (avec Hélène) ---------------------------------- */
let chatMessages = null; // null = pas encore chargé
let chatLoading = false;

async function loadChat(){
  chatLoading = true; render();
  try{
    const snap = await fbDb.collection("chats").doc(currentUser.uid).collection("messages").orderBy("ts","asc").get();
    chatMessages = [];
    snap.forEach(doc=> chatMessages.push(doc.data()));
  }catch(e){ console.error("Erreur chargement chat", e); chatMessages = []; }
  chatLoading = false; render();
}

function renderChat(){
  if(chatMessages === null){
    return `
    <h2 class="display" style="font-size:20px;margin-bottom:8px;">Discuter avec Hélène</h2>`;
  }
  // Le style (bulle "toi" / "Hélène") est déduit d'une comparaison booléenne, jamais du contenu stocké
  const thread = chatMessages.map(m => {
    const isMine = m.senderId === currentUser.uid;
    return `
    <div class="chat-msg ${isMine? 'from-user':'from-admin'}">
      <div>${esc(m.text)}</div>
      <div class="meta">${isMine? 'Vous':'Hélène'} · ${m.ts? new Date(m.ts).toLocaleString('fr-BE'):''}</div>
    </div>`;
  }).join("");
  return `
    <h2 class="display" style="font-size:20px;margin-bottom:8px;">Discuter avec Hélène</h2>
    <p class="muted" style="font-size:14px;margin-bottom:16px;">Une question sur votre budget ? Écrivez ici, Hélène vous répond directement.</p>
    <div class="card">
      <div class="chat-thread" id="chat-thread">
        ${thread || `<p class="muted-dark" style="text-align:center;margin:0;">Aucun message pour l'instant. Dis bonjour !</p>`}
      </div>
      <div class="chat-input-row">
        <input id="chat-input" placeholder="Écrivez votre message..." maxlength="2000" />
        <button class="btn btn-primary" id="chat-send">Envoyer</button>
      </div>
    </div>
  `;
}

function attachChatListeners(){
  if(chatMessages === null){ if(!chatLoading) loadChat(); return; }
  const threadEl = document.getElementById("chat-thread");
  if(threadEl) threadEl.scrollTop = threadEl.scrollHeight;

  const input = document.getElementById("chat-input");
  const sendBtn = document.getElementById("chat-send");
  function send(){
    const text = input.value.trim();
    if(!text) return;
    const msg = { senderId: currentUser.uid, text, ts:new Date().toISOString() };
    chatMessages = [...chatMessages, msg];
    fbDb.collection("chats").doc(currentUser.uid).collection("messages").add(msg)
      .catch(e=>console.error(e));
    input.value = "";
    render();
  }
  sendBtn.addEventListener("click", send);
  input.addEventListener("keydown", (e)=>{ if(e.key==="Enter") send(); });
}

/* ---------------------------------- SHELL ---------------------------------- */
function renderShell(){
  const tabs = [
    {id:"accueil", label:"Accueil", icon:ICONS.home},
    {id:"postes", label:"Postes", icon:ICONS.list},
    {id:"reel", label:"Réel vs Budget", icon:ICONS.chart},
    {id:"projets", label:"Projets", icon:ICONS.target},
    {id:"chat", label:"Discuter", icon:ICONS.chat},
    {id:"blog", label:"Blog", icon:ICONS.edit},
    {id:"profil", label:"Profil", icon:ICONS.user},
    {id:"reglement", label:"Règlement", icon:ICONS.shield},
  ];
  let content = "";
  if(activeTab==="accueil") content = renderDashboard();
  else if(activeTab==="postes") content = (profile.situation==="couple" ? `<a class="card article-carte" href="simulateur-couple.html"><h3 class="display">Répartir les dépenses du couple</h3><p class="muted" style="font-size:14px;">Calculez la part de chacun selon les revenus.</p></a>` : "") + renderPostes();
  else if(activeTab==="reel") content = renderReelTab();
  else if(activeTab==="projets") content = renderProjets();
  else if(activeTab==="chat") content = renderChat();
  else if(activeTab==="blog"){ content = renderBlogMembre(); marquerBlogLu(); }
  else if(activeTab==="profil") content = renderProfil();
  else if(activeTab==="reglement") content = renderReglementTab();

  const situation = profile.situation==="couple" ? "Membre · En couple" : "Membre";

  return `
  <div class="wrap" style="padding-bottom:60px;">
    <div class="app-header">
      <div class="brand">
        <img src="${LOGO_WORDMARK}" alt="Aurya" />
        <span class="brand-slogan">Chaque euro trouve sa place.</span>
        <div class="status-row">
          <span class="status-badge">${situation}</span>
          <span class="version-tag">V01-058</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        ${isUserAlsoAdmin? `<a href="admin.html" class="home-icon-btn" title="Espace conseil (admin)">${ICONS.shield}</a>` : ""}
        <a href="index.html" class="home-icon-btn" title="Accueil du site">${ICONS.home}</a>
      </div>
    </div>

    <div class="admin-tabs" style="margin-top:16px;">
      ${tabs.map(t=>`<button class="admin-tab-btn ${activeTab===t.id?'active':''}" data-tab="${t.id}">${t.icon}<span style="margin-left:6px;">${t.label}</span>${t.id==="blog" && blogNonLu()? POINT_ROUGE : ""}</button>`).join("")}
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
  document.querySelectorAll("[data-tab]").forEach(btn=>{
    btn.addEventListener("click", ()=>{ activeTab = btn.dataset.tab; render(); });
  });
  if(activeTab==="accueil") attachDashboardListeners();
  if(activeTab==="postes") attachPostesListeners();
  if(activeTab==="reel") attachReelListeners();
  if(activeTab==="projets") attachProjetsListeners();
  if(activeTab==="chat") attachChatListeners();
  if(activeTab==="profil") attachProfilListeners();
}

function renderReglementTab(){
  if(roiText === null){ loadRoiText(); return ""; }
  const paragraphs = roiText.split("\n\n").map(p=>`<p style="font-size:13px;line-height:1.7;color:var(--muted);margin-bottom:12px;">${esc(p)}</p>`).join("");
  const accepteLe = profile.roiAccepteLe ? new Date(profile.roiAccepteLe).toLocaleString('fr-BE', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : null;
  return `
    <h2 class="display" style="font-size:20px;margin-bottom:16px;">Règlement d'ordre intérieur</h2>
    <div class="card">
      ${paragraphs}
      ${accepteLe? `<p class="muted-dark" style="font-size:12px;margin-top:16px;border-top:1px solid var(--card-lighter);padding-top:12px;">Accepté le ${accepteLe}.</p>` : ""}
    </div>
    ${charte ? `<h2 class="display" style="font-size:20px;margin:24px 0 16px;">Charte du membre</h2>
    <div class="card">${renderCharte(charte.texte)}
      <p class="muted" id="charte-acceptee" style="font-size:12px;margin-top:16px;border-top:1px solid var(--card-lighter);padding-top:12px;">Version ${Number(charte.version)}${charteAccepteeLe ? `, acceptée le ${dateHeureFr(charteAccepteeLe)}` : ""}.</p>
    </div>` : ""}
  `;
}

/* ---------------------------------- INIT ---------------------------------- */
document.getElementById("favicon-link").href = LOGO_MARK;
loadAll();

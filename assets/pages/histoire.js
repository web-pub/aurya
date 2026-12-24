/* Projet : Aurya — Version V01-038. Script de la page histoire.html */
document.getElementById("site-topbar-mount").innerHTML = renderSiteTopbar("histoire");
document.getElementById("story-logo").src = LOGO_WORDMARK;
document.getElementById("hl-badge").innerHTML = LOGO_HL_BADGE;
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();



function renderBloc(elId, texte){
  document.getElementById(elId).innerHTML =
    texte.split("\n\n").map(p => `<p style="font-size:13px;line-height:1.75;color:var(--muted);margin-bottom:13px;">${p.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}</p>`).join("");
}

/* Un seul affichage, avec le texte définitif (jamais l'ancien puis le nouveau) */
const db = initFirebaseApp() ? firebase.firestore() : null;
[["histoire", DEFAULT_HISTOIRE], ["apropos", DEFAULT_APROPOS]].forEach(async ([id, defaut])=>{
  let texte = "";
  try{ if(db) texte = ((await db.collection("siteContent").doc(id).get()).data()||{}).texte || ""; }catch(e){ /* texte par défaut */ }
  renderBloc(id + "-content", texte || defaut);
});

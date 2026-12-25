/* Projet : Aurya — Version V01-056. Script de la page livre-or.html */
document.getElementById("site-topbar-mount").innerHTML = renderSiteTopbar("livre-or");
document.getElementById("hl-badge").innerHTML = LOGO_HL_BADGE;
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();
protegerFormulaire("lo-submit");

let db = null;
if(initFirebaseApp()){
  db = firebase.firestore();

  document.getElementById("lo-submit").addEventListener("click", async ()=>{
    const prenom = document.getElementById("lo-prenom").value.trim();
    const message = document.getElementById("lo-message").value.trim();
    const errEl = document.getElementById("lo-error");
    const okEl = document.getElementById("lo-success");
    errEl.style.display = "none"; okEl.style.display = "none";
    if(!prenom || !message){
      errEl.textContent = "Merci de remplir votre prénom et votre message.";
      errEl.style.display = "block";
      return;
    }
    const btn = document.getElementById("lo-submit");
    btn.disabled = true; btn.textContent = "Envoi...";
    try{
      await db.collection("livreOr").add({
        prenom, message,
        statut: "nouveau",
        creeLe: new Date().toISOString(),
      });
      okEl.textContent = "Merci ! Votre message sera visible ici dès qu'Hélène l'aura validé.";
      okEl.style.display = "block";
      document.getElementById("lo-prenom").value = "";
      document.getElementById("lo-message").value = "";
    }catch(e){
      errEl.textContent = "Une erreur est survenue. Réessayez dans un instant.";
      errEl.style.display = "block";
    }
    btn.disabled = false; btn.textContent = "Laisser mon message";
  });

  db.collection("livreOr").where("statut","==","valide").get()
    .then(snap => {
      const listEl = document.getElementById("lo-list");
      if(snap.empty){
        return;
      }
      const entries = [];
      snap.forEach(doc=> entries.push(doc.data()));
      entries.sort((a,b) => (b.creeLe||"").localeCompare(a.creeLe||""));
      listEl.innerHTML = "";
      document.getElementById("lo-titre").hidden = false;
      entries.forEach(d=>{
        const div = document.createElement("div");
        div.className = "card";
        div.style.marginBottom = "12px";
        const p1 = document.createElement("p");
        p1.style.cssText = "font-size:14px;line-height:1.6;color:var(--cream);margin:0 0 6px;";
        p1.textContent = d.message;
        const p2 = document.createElement("p");
        p2.className = "muted-dark";
        p2.style.cssText = "font-size:12px;margin:0;";
        p2.textContent = "— " + d.prenom;
        div.appendChild(p1); div.appendChild(p2);
        listEl.appendChild(div);
      });
    })
    .catch(()=>{ document.getElementById("lo-list").innerHTML = `<p class="muted-dark" style="text-align:center;">Impossible de charger les messages pour l'instant.</p>`; });
}

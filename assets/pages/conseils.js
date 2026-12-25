/* Projet : Aurya — Version V01-055. Script de la page conseils.html */
document.getElementById("site-topbar-mount").innerHTML = renderSiteTopbar("conseils");
document.getElementById("hl-badge").innerHTML = LOGO_HL_BADGE;
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();

if(initFirebaseApp()){
  firebase.firestore().collection("conseils").where("statut","==","publie").get()
    .then(snap => {
      const el = document.getElementById("conseils-content");
      const items = [];
      snap.forEach(doc => items.push(doc.data()));
      const parus = items.filter(conseilParu); // un conseil daté reste caché jusqu'à son jour
      if(!parus.length){
        el.innerHTML = `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Aucun conseil publié pour l'instant.</p></div>`;
        return;
      }
      // Le conseil du mois d'abord, ouvert ; les autres suivent dans l'ordre
      const mois = parus.filter(c => c.dateParution).sort((a,b) => a.dateParution < b.dateParution ? 1 : -1)[0];
      parus.sort((a,b) => (b===mois) - (a===mois) || (a.ordre||0) - (b.ordre||0));
      el.innerHTML = parus.map((c, idx) => `
        <div class="card" style="margin-bottom:14px;${c===mois?'border-color:var(--gold);':''}">
          ${c===mois ? `<p class="muted" style="font-size:12px;font-weight:700;margin:0 0 6px;">Le conseil du mois</p>` : ""}
          <div class="between" data-toggle-conseil="${idx}" style="cursor:pointer;">
            <h3 class="display" style="font-size:16px;margin:0;">${esc(c.titre||"")}</h3>
            <span class="muted-dark" style="font-size:12px;white-space:nowrap;margin-left:10px;" id="conseil-label-${idx}">${c===mois?"Réduire":"Développer"}</span>
          </div>
          <p style="font-size:14px;line-height:1.7;color:var(--muted);margin:10px 0 0;white-space:pre-line;display:${c===mois?"block":"none"};" id="conseil-texte-${idx}">${esc(c.texte||"")}</p>
        </div>`).join("");
      document.querySelectorAll("[data-toggle-conseil]").forEach(el=>{
        el.addEventListener("click", ()=>{
          const idx = el.dataset.toggleConseil;
          const texteEl = document.getElementById(`conseil-texte-${idx}`);
          const labelEl = document.getElementById(`conseil-label-${idx}`);
          const ouvert = texteEl.style.display !== "none";
          texteEl.style.display = ouvert? "none" : "block";
          labelEl.textContent = ouvert? "Développer" : "Réduire";
        });
      });
    })
    .catch(()=>{ document.getElementById("conseils-content").innerHTML = `<div class="card"><p class="muted-dark" style="text-align:center;margin:0;">Impossible de charger les conseils pour l'instant.</p></div>`; });
}

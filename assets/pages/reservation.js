/* Projet : Aurya — Version V01-038. Script de la page reservation.html */
document.getElementById("site-topbar-mount").innerHTML = renderSiteTopbar("reservation");
document.getElementById("hl-badge").innerHTML = LOGO_HL_BADGE;
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();
protegerFormulaire("r-submit");

if(initFirebaseApp()){
  const db = firebase.firestore();
  document.getElementById("r-submit").addEventListener("click", async ()=>{
    const nom = document.getElementById("r-nom").value.trim();
    const prenom = document.getElementById("r-prenom").value.trim();
    const gsm = document.getElementById("r-gsm").value.trim();
    const email = document.getElementById("r-email").value.trim();
    const dateSouhaitee = document.getElementById("r-date").value.trim();
    const message = document.getElementById("r-message").value.trim();
    const errEl = document.getElementById("r-error");
    const okEl = document.getElementById("r-success");
    errEl.style.display = "none"; okEl.style.display = "none";
    if(!nom || !prenom || !gsm || !email || !dateSouhaitee){
      errEl.textContent = "Merci de remplir tous les champs obligatoires (*).";
      errEl.style.display = "block";
      return;
    }
    const btn = document.getElementById("r-submit");
    btn.disabled = true; btn.textContent = "Envoi...";
    try{
      await db.collection("reservations").add({
        nom, prenom, gsm, email, dateSouhaitee, message,
        statut: "nouvelle",
        creeLe: new Date().toISOString(),
      });
      okEl.textContent = "Merci ! Votre demande est envoyée, Hélène vous recontacte pour confirmer.";
      okEl.style.display = "block";
      document.getElementById("reservation-form").querySelectorAll("input, textarea").forEach(el=> el.value = "");
    }catch(e){
      errEl.textContent = "Une erreur est survenue. Réessayez dans un instant.";
      errEl.style.display = "block";
    }
    btn.disabled = false; btn.textContent = "Envoyer ma demande de rendez-vous";
  });
}

/* Projet : Aurya — Version V01-039. Script de la page contact.html */
document.getElementById("site-topbar-mount").innerHTML = renderSiteTopbar("contact");
document.getElementById("hl-badge").innerHTML = LOGO_HL_BADGE;
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();
protegerFormulaire("c-submit");

if(initFirebaseApp()){
  const db = firebase.firestore();
  document.getElementById("c-submit").addEventListener("click", async ()=>{
    const nom = document.getElementById("c-nom").value.trim();
    const prenom = document.getElementById("c-prenom").value.trim();
    const email = document.getElementById("c-email").value.trim();
    const message = document.getElementById("c-message").value.trim();
    const errEl = document.getElementById("c-error");
    const okEl = document.getElementById("c-success");
    errEl.style.display = "none"; okEl.style.display = "none";
    if(!nom || !prenom || !email || !message){
      errEl.textContent = "Merci de remplir tous les champs obligatoires (*).";
      errEl.style.display = "block";
      return;
    }
    const btn = document.getElementById("c-submit");
    btn.disabled = true; btn.textContent = "Envoi...";
    try{
      await db.collection("contacts").add({
        nom, prenom, email, message,
        statut: "nouveau",
        creeLe: new Date().toISOString(),
      });
      okEl.textContent = "Message envoyé, merci ! Hélène vous répond dès que possible.";
      okEl.style.display = "block";
      document.getElementById("contact-form").querySelectorAll("input, textarea").forEach(el=> el.value = "");
    }catch(e){
      errEl.textContent = "Une erreur est survenue. Réessayez dans un instant.";
      errEl.style.display = "block";
    }
    btn.disabled = false; btn.textContent = "Envoyer le message";
  });
}

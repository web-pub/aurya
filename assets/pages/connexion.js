/* Projet : Aurya — Version V01-040. Script de la page connexion.html */
document.getElementById("logo").src = LOGO_WORDMARK;
document.getElementById("hl-badge").innerHTML = LOGO_HL_BADGE;
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();

const EYE_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_CLOSED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.6 10.6 0 0 1 12 5c7 0 11 7 11 7a13.2 13.2 0 0 1-2.6 3.4M6.6 6.6A13.4 13.4 0 0 0 1 12s4 7 11 7c1.3 0 2.5-.2 3.6-.6"/></svg>';
const toggleBtn = document.getElementById("toggle-login-pwd");
toggleBtn.innerHTML = EYE_CLOSED;
const pwdInput = document.getElementById("login-pwd");
toggleBtn.addEventListener("click", ()=>{
  const show = pwdInput.type === "password";
  pwdInput.type = show ? "text" : "password";
  toggleBtn.innerHTML = show ? EYE_OPEN : EYE_CLOSED;
});

document.querySelectorAll(".pwd-toggle[data-toggle-target]").forEach(btn=>{
  btn.innerHTML = EYE_CLOSED;
  btn.addEventListener("click", ()=>{
    const input = document.getElementById(btn.dataset.toggleTarget);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.innerHTML = show ? EYE_OPEN : EYE_CLOSED;
  });
});

if(!initFirebaseApp()){
  document.getElementById("login-error").textContent = "Configuration Firebase manquante (assets/aurya-shared.js).";
  document.getElementById("login-error").style.display = "block";
} else {
  const auth = firebase.auth();
  const db = firebase.firestore();
  auth.languageCode = "fr";
  let redirecting = false;
  let googleEnCours = false;
  async function redirectAfterLogin(user){
    if(redirecting || googleEnCours) return; redirecting = true;
    try{
      const adminSnap = await db.collection("admins").doc(user.uid).get();
      window.location.href = adminSnap.exists ? "admin.html" : "app.html";
    }catch(e){
      window.location.href = "app.html";
    }
  }
  auth.onAuthStateChanged((user)=>{
    if(user){ redirectAfterLogin(user); }
  });

  document.getElementById("login-submit").addEventListener("click", async ()=>{
    const idVal = document.getElementById("login-id").value.trim();
    const pwdVal = pwdInput.value;
    const errEl = document.getElementById("login-error");
    if(!idVal || !pwdVal){ errEl.textContent = "Indiquez votre e-mail (ou identifiant) et votre mot de passe."; errEl.style.display="block"; return; }
    const btn = document.getElementById("login-submit");
    btn.disabled = true; btn.textContent = "Connexion...";
    try{
      const cred = await auth.signInWithEmailAndPassword(loginToEmail(idVal), pwdVal);
      await redirectAfterLogin(cred.user);
    }catch(e){
      errEl.textContent = translateAuthError(e.code);
      errEl.style.display = "block";
      btn.disabled = false; btn.textContent = "Me connecter →";
    }
  });

  // Accès Hexelya : connexion Google réservée au super admin.
  // Champs remplis : connexion habituelle puis liaison du compte Google (une seule fois).
  // Champs vides : connexion Google directe, refusée si le compte n'est pas lié au super admin.
  document.getElementById("login-google").addEventListener("click", async ()=>{
    const idVal = document.getElementById("login-id").value.trim();
    const pwdVal = pwdInput.value;
    const errEl = document.getElementById("login-error");
    errEl.style.display = "none";
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const estAdmin = async (u)=>{ try{ const d = await db.collection("admins").doc(u.uid).get(); return d.exists && (d.data().role || "superadmin") === "superadmin"; }catch(e){ return false; } };
    googleEnCours = true;
    try{
      if(idVal && pwdVal){
        const cred = await auth.signInWithEmailAndPassword(loginToEmail(idVal), pwdVal);
        if(!(await estAdmin(cred.user))){
          await auth.signOut();
          throw { code: "hexelya/refuse" };
        }
        try{ await cred.user.linkWithPopup(provider); }
        catch(e){ if(e.code !== "auth/provider-already-linked") throw e; }
        window.location.href = "admin.html";
        return;
      }
      const res = await auth.signInWithPopup(provider);
      if(!(await estAdmin(res.user))){
        try{ await res.user.delete(); }catch(e){ await auth.signOut(); }
        throw { code: "hexelya/non-lie" };
      }
      window.location.href = "admin.html";
    }catch(e){
      googleEnCours = false;
      if(e && e.code === "auth/popup-closed-by-user") return;
      errEl.textContent = (e && e.code === "hexelya/non-lie")
        ? "Compte Google pas encore lié. Saisissez une fois votre identifiant et votre mot de passe, puis touchez « Accès Hexelya »."
        : (e && e.code === "hexelya/refuse") ? "Cet accès est réservé au super admin."
        : (e && e.code === "auth/credential-already-in-use") ? "Ce compte Google est déjà lié à un autre compte."
        : translateAuthError(e && e.code);
      errEl.style.display = "block";
    }
  });

  const info = (id, texte, ok)=>{
    const el = document.getElementById(id);
    el.textContent = texte; el.className = "compte-info " + (ok ? "ok" : "erreur"); el.hidden = false;
  };

  // Mot de passe oublié : le message est le même, que le compte existe ou non.
  document.getElementById("mdp-oublie").addEventListener("click", ()=>{
    const zone = document.getElementById("zone-oubli"), champ = document.getElementById("oubli-email");
    zone.hidden = !zone.hidden;
    const saisi = document.getElementById("login-id").value.trim();
    if(!zone.hidden){ if(saisi.includes("@")) champ.value = saisi; champ.focus(); }
  });
  document.getElementById("oubli-envoyer").addEventListener("click", async (ev)=>{
    const email = document.getElementById("oubli-email").value.trim().toLowerCase();
    if(!email.includes("@")){ info("oubli-info", "Indiquez votre adresse e-mail complète. Si vous vous connectez avec un identifiant du type prenom.n, contactez Hélène."); return; }
    const btn = ev.currentTarget; btn.disabled = true;
    const envoye = "Si un compte existe avec cette adresse, un e-mail vient de partir. Pensez à regarder dans les indésirables.";
    try{ await auth.sendPasswordResetEmail(email); info("oubli-info", envoye, true); }
    catch(e){
      if(e.code === "auth/user-not-found") info("oubli-info", envoye, true);
      else info("oubli-info", translateAuthError(e.code));
    }
    btn.disabled = false;
  });

  // Création du compte par le membre
  document.getElementById("ins-envoyer").addEventListener("click", async (ev)=>{
    const email = document.getElementById("ins-email").value.trim().toLowerCase();
    const mdp = document.getElementById("ins-mdp").value;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith("@"+AURYA_AUTH_DOMAIN)){ info("ins-info", "Indiquez une adresse e-mail valide."); return; }
    if(mdp.length < PWD_MIN){ info("ins-info", "Le mot de passe doit faire au moins " + PWD_MIN + " caractères."); return; }
    if(mdp !== document.getElementById("ins-mdp2").value){ info("ins-info", "Les deux mots de passe sont différents."); return; }
    if(!document.getElementById("ins-accord").checked){ info("ins-info", "Cochez la case pour confirmer votre âge et votre lecture de la déclaration de confidentialité."); return; }
    const btn = ev.currentTarget; btn.disabled = true;
    googleEnCours = true; // la redirection attend l'envoi de l'e-mail
    try{
      const cred = await auth.createUserWithEmailAndPassword(email, mdp);
      try{ await cred.user.sendEmailVerification(); }catch(e){ console.error(e); } // renvoi possible à l'écran suivant
      window.location.href = "app.html";
    }catch(e){
      googleEnCours = false;
      info("ins-info", translateAuthError(e.code));
      btn.disabled = false;
    }
  });
}

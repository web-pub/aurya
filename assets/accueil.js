/* Projet : Aurya — Version V01-057. Accueil : factures annuelles divisées par 12, calculées sur l'appareil. */
(function(){
  const f = document.getElementById("douzieme"), total = document.getElementById("douzieme-total");
  const champs = [...f.querySelectorAll("input")];
  const lire = v => { const n = parseFloat(String(v).replace(/[^\d,.]/g, "").replace(",", ".")); return n > 0 ? n : 0; };
  function calculer(){
    const m = Math.round(champs.reduce((t, c) => t + lire(c.value), 0) / 12 * 100) / 100;
    total.textContent = new Intl.NumberFormat("fr-BE", { minimumFractionDigits: Number.isInteger(m) ? 0 : 2, maximumFractionDigits: 2 }).format(m) + " €";
  }
  f.addEventListener("input", calculer);
  f.addEventListener("submit", e => e.preventDefault());
  calculer();
})();

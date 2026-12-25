/* Projet : Aurya — Version V01-055. Habillage commun du blog et de la page 404 (sans script dans la page). */
document.getElementById("site-topbar-mount").innerHTML = renderSiteTopbar(document.body.dataset.page);
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("legal-links-mount").innerHTML = renderLegalLinks();

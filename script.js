
// OBJECTIFS PAR DÉFAUT

const objectifsDefaut = {
    calories: 2600,
    proteines: 105,
    glucides: 365,
    lipides: 80
};

const macros = Object.keys(objectifsDefaut);

// RÉCUPÉRATION DES ÉLÉMENTS HTML

const formulaire = document.getElementById("meal-form");
const listeRepas = document.getElementById("meal-list");

const boutonReglages = document.getElementById("settings-button");
const panneauReglages = document.getElementById("settings-panel");
const formulaireReglages = document.getElementById("settings-form");

const statutSauvegarde = document.getElementById("save-status");

// CHARGER LES DONNÉES SAUVEGARDÉES

function charger(cle, valeurDefaut) {

    try {
        const donnees = localStorage.getItem(cle);

        return donnees
            ? JSON.parse(donnees)
            : valeurDefaut;

    } catch (erreur) {

        console.error(erreur);
        return valeurDefaut;

    }

}

let objectifs = {
    ...objectifsDefaut,
    ...charger("mesMacros-objectifs", {})
};

let historique = charger("mesMacros-historique", {});

// DATE DU JOUR

function obtenirDate() {

    const maintenant = new Date();

    const annee = maintenant.getFullYear();

    const mois = String(
        maintenant.getMonth() + 1
    ).padStart(2, "0");

    const jour = String(
        maintenant.getDate()
    ).padStart(2, "0");

    return `${annee}-${mois}-${jour}`;

}

let dateActuelle = obtenirDate();

let repas = historique[dateActuelle] || [];

// SAUVEGARDE AUTOMATIQUE

function sauvegarder() {

    historique[dateActuelle] = repas;

    try {

        localStorage.setItem(
            "mesMacros-historique",
            JSON.stringify(historique)
        );

        localStorage.setItem(
            "mesMacros-objectifs",
            JSON.stringify(objectifs)
        );

        statutSauvegarde.textContent =
            "✓ Données sauvegardées sur cet appareil";

    } catch (erreur) {

        statutSauvegarde.textContent =
            "Impossible de sauvegarder les données.";

        console.error(erreur);

    }

}

// VÉRIFIER LE CHANGEMENT DE JOURNÉE

function verifierJournee() {

    const nouvelleDate = obtenirDate();

    if (nouvelleDate !== dateActuelle) {

        sauvegarder();

        dateActuelle = nouvelleDate;

        repas = historique[dateActuelle] || [];

        actualiser();

    }

}

// AJOUTER UN REPAS

formulaire.addEventListener("submit", function(event) {

    event.preventDefault();

    verifierJournee();

    const nouveauRepas = {

        nom: document.getElementById("nom").value.trim()
            || "Repas " + (repas.length + 1),

        calories: Number(
            document.getElementById("calories").value
        ),

        proteines: Number(
            document.getElementById("proteines").value
        ),

        glucides: Number(
            document.getElementById("glucides").value
        ),

        lipides: Number(
            document.getElementById("lipides").value
        )

    };

    const valeurs = macros.map(m => nouveauRepas[m]);

    if (valeurs.some(v => !Number.isFinite(v) || v < 0)) {

        alert("Entre des valeurs positives.");
        return;

    }

    if (valeurs.every(v => v === 0)) {

        alert("Renseigne au moins une valeur.");
        return;

    }

    repas.push(nouveauRepas);
    nouveauRepas.heure = new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});

    sauvegarder();

    actualiser();

    formulaire.reset();
    reinitialiserImport();
    fermerFeuilles();
    celebrer();

});

// CALCULER LES TOTAUX

function calculerTotaux() {

    const totaux = {
        calories: 0,
        proteines: 0,
        glucides: 0,
        lipides: 0
    };

    repas.forEach(function(r) {

        macros.forEach(function(macro) {

            totaux[macro] += r[macro];

        });

    });

    return totaux;

}

// ACTUALISER LES COMPTEURS

function actualiserCompteurs() {

    const totaux = calculerTotaux();

    macros.forEach(function(macro) {

        const total = totaux[macro];

        const compteur = document.getElementById(
            "total-" + macro
        );

        compteur.textContent =
            Math.round(total * 10) / 10;

        const pourcentage = Math.min(
            (total / objectifs[macro]) * 100,
            100
        );

        const cercle = document.querySelector(
            "." + macro + " .circle"
        );

        cercle.querySelector(".arc").style.strokeDashoffset = 100-pourcentage;
        cercle.closest(".macro").classList.toggle("reached",total>=objectifs[macro]);
        cercle.style.setProperty(
            "--progression",
            pourcentage + "%"
        );

        const unite = macro === "calories"
            ? "kcal"
            : "g";

        document.getElementById(
            "objectif-" + macro
        ).textContent =
            "/ " + objectifs[macro] + " " + unite;

    });

}

// AFFICHER LES REPAS

function afficherRepas() {

    listeRepas.replaceChildren();

    if (repas.length === 0) {

        const message = document.createElement("p");

        message.className = "empty";
        message.textContent = "Aucun repas enregistré";

        listeRepas.appendChild(message);

        return;

    }

    repas.forEach(function(r, index) {

        const carte = document.createElement("div");
        carte.className = "meal-card";

        const informations = document.createElement("div");

        const titre = document.createElement("h3");
        titre.textContent = r.nom;

        const calories = document.createElement("p");
        calories.className = "meal-calories";
        calories.textContent = r.calories + " kcal";

        const details = document.createElement("small");

        details.textContent =
            "P : " + r.proteines + " g | " +
            "G : " + r.glucides + " g | " +
            "L : " + r.lipides + " g";

        informations.append(titre, calories, details);

        const bouton = document.createElement("button");

        bouton.className = "delete-button";
        bouton.textContent = "✕";

        bouton.setAttribute(
            "aria-label",
            "Supprimer " + r.nom
        );

        bouton.addEventListener("click", function() {

            supprimerRepas(index);

        });

        carte.append(informations, bouton);

        listeRepas.appendChild(carte);

    });

}

// SUPPRIMER UN REPAS

function supprimerRepas(index) {

    if (obtenirDate() !== dateActuelle) {

        verifierJournee();
        return;

    }

    repas.splice(index, 1);

    sauvegarder();

    actualiser();

}

// OUVRIR ET FERMER LES RÉGLAGES

boutonReglages.addEventListener("click", function() {

    panneauReglages.hidden = !panneauReglages.hidden;

    boutonReglages.setAttribute(
        "aria-expanded",
        String(!panneauReglages.hidden)
    );

    if (!panneauReglages.hidden) {

        macros.forEach(function(macro) {

            document.getElementById(
                "goal-" + macro
            ).value = objectifs[macro];

        });

    }

});

// ENREGISTRER LES NOUVEAUX OBJECTIFS

formulaireReglages.addEventListener(
    "submit",
    function(event) {

        event.preventDefault();

        verifierJournee();

        const nouveauxObjectifs = {};

        macros.forEach(function(macro) {

            nouveauxObjectifs[macro] = Number(
                document.getElementById(
                    "goal-" + macro
                ).value
            );

        });

        const valeurs = Object.values(nouveauxObjectifs);

        if (valeurs.some(v => !Number.isFinite(v) || v <= 0)) {

            alert("Les objectifs doivent être supérieurs à zéro.");
            return;

        }

        objectifs = nouveauxObjectifs;

        sauvegarder();

        actualiser();

        panneauReglages.hidden = true;

        boutonReglages.setAttribute(
            "aria-expanded",
            "false"
        );

    }
);

// AFFICHER LA DATE

function afficherDate() {

    document.getElementById("date-jour").textContent =
        new Date().toLocaleDateString("fr-FR", {

            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"

        });

}

// ACTUALISER L'APPLICATION

function actualiser() {

    afficherDate();
    actualiserCompteurs();
    afficherRepas();

}

// VÉRIFIER LA DATE TOUTES LES MINUTES

setInterval(verifierJournee, 60000);

// VÉRIFIER LA DATE AU RETOUR DANS L'APPLICATION

document.addEventListener(
    "visibilitychange",
    function() {

        if (!document.hidden) {
            verifierJournee();
        }

    }
);

// DÉMARRAGE

actualiser();
sauvegarder();

// =================================
// ÉTAPE 5 : FAVORIS ET HISTORIQUE
// =================================

// CHARGER LES FAVORIS

let favoris = charger("mesMacros-favoris", []);

const listeFavoris = document.getElementById(
    "favorites-list"
);

const boutonFavori = document.getElementById(
    "save-favorite"
);

// SAUVEGARDER LES FAVORIS

function sauvegarderFavoris() {

    try {

        localStorage.setItem(
            "mesMacros-favoris",
            JSON.stringify(favoris)
        );

        return true;

    } catch (erreur) {

        alert("Impossible de sauvegarder les favoris.");
        console.error(erreur);

        return false;

    }

}

// CRÉER UN FAVORI

boutonFavori.addEventListener("click", function() {

    const nom = document.getElementById(
        "nom"
    ).value.trim();

    if (!nom) {

        alert("Donne un nom à ton favori.");
        return;

    }

    const nouveauFavori = { nom: nom };

    macros.forEach(function(macro) {

        nouveauFavori[macro] = Number(
            document.getElementById(macro).value
        );

    });

    const valeurs = macros.map(
        m => nouveauFavori[m]
    );

    if (valeurs.some(
        v => !Number.isFinite(v) || v < 0
    )) {

        alert("Vérifie les valeurs saisies.");
        return;

    }

    if (valeurs.every(v => v === 0)) {

        alert("Renseigne au moins une valeur.");
        return;

    }

    favoris.push(nouveauFavori);

    if (sauvegarderFavoris()) {

        afficherFavoris();

        alert("Favori enregistré !");

    } else {

        favoris.pop();

    }

});

// AFFICHER LES FAVORIS

function afficherFavoris() {

    listeFavoris.replaceChildren();

    if (favoris.length === 0) {

        const message = document.createElement("p");

        message.className = "empty";

        message.textContent =
            "Aucun favori enregistré.";

        listeFavoris.appendChild(message);

        return;

    }

    favoris.forEach(function(favori, index) {
        if (!favori.nom.toLocaleLowerCase("fr").includes(document.getElementById("favorite-search").value.toLocaleLowerCase("fr"))) return;

        const carte = document.createElement("div");
        carte.className = "favorite-card";

        const entete = document.createElement("div");
        entete.className = "favorite-header";

        const titre = document.createElement("h3");
        titre.textContent = "☆ " + favori.nom;

        const supprimer = document.createElement("button");

        supprimer.className = "delete-button";
        supprimer.textContent = "✕";

        supprimer.setAttribute(
            "aria-label",
            "Supprimer " + favori.nom
        );

        supprimer.addEventListener("click", function() {

            if (confirm("Supprimer ce favori ?")) {

                const ancien = favoris.splice(index, 1)[0];

                if (sauvegarderFavoris()) {

                    afficherFavoris();

                } else {

                    favoris.splice(index, 0, ancien);

                }

            }

        });

        entete.append(titre, supprimer);

        const calories = document.createElement("p");

        calories.className = "meal-calories";
        calories.textContent = favori.calories + " kcal";

        const details = document.createElement("small");

        details.textContent =
            "P : " + favori.proteines + " g | " +
            "G : " + favori.glucides + " g | " +
            "L : " + favori.lipides + " g";

        const ajouter = document.createElement("button");

        ajouter.textContent = "+ Ajouter aujourd'hui";

        ajouter.addEventListener("click", function() {

            verifierJournee();

            repas.push({ ...favori });

            sauvegarder();

            actualiser();

            changerPage("today");
            celebrer();

        });

        carte.append(
            entete,
            calories,
            details,
            ajouter
        );

        listeFavoris.appendChild(carte);

    });

}

// =================================
// NAVIGATION ENTRE LES PAGES
// =================================

const pageFavoris = document.getElementById(
    "favorites-page"
);

const pageHistorique = document.getElementById(
    "history-page"
);

const elementsAccueil = document.querySelectorAll(
    "body > h2, #date-jour, .dashboard, " +
    "#quick-add, .history"
);

const boutonsNavigation = document.querySelectorAll(
    ".nav-button[data-page]"
);

function changerPage(page) {
    fermerFeuilles();

    verifierJournee();

    elementsAccueil.forEach(function(element) {

        element.hidden = page !== "today";

    });

    pageFavoris.hidden = page !== "favorites";

    pageHistorique.hidden = page !== "history";

    panneauReglages.hidden = true;

    boutonReglages.hidden = false;

    boutonReglages.setAttribute(
        "aria-expanded",
        "false"
    );

    boutonsNavigation.forEach(function(bouton) {

        bouton.classList.toggle(
            "active",
            bouton.dataset.page === page
        );

    });

    if (page === "favorites") {

        afficherFavoris();

    }

    if (page === "history") {

        champDate.max = obtenirDate();

        afficherHistorique();

    }

    window.scrollTo(0, 0);

}

boutonsNavigation.forEach(function(bouton) {

    bouton.addEventListener("click", function() {

        changerPage(bouton.dataset.page);

    });

});

// =================================
// HISTORIQUE
// =================================

const champDate = document.getElementById(
    "history-date"
);

champDate.value = obtenirDate();
champDate.max = obtenirDate();

champDate.addEventListener(
    "change",
    afficherHistorique
);

// CALCULER LES TOTAUX D'UNE JOURNÉE

function totauxJour(liste) {

    const totaux = {
        calories: 0,
        proteines: 0,
        glucides: 0,
        lipides: 0
    };

    liste.forEach(function(r) {

        macros.forEach(function(macro) {

            totaux[macro] += r[macro];

        });

    });

    return totaux;

}

// CRÉER LES CARTES DE STATISTIQUES

function afficherStatistiques(
    conteneur,
    valeurs
) {

    conteneur.replaceChildren();

    const noms = {
        calories: "Calories",
        proteines: "Protéines",
        glucides: "Glucides",
        lipides: "Lipides"
    };

    macros.forEach(function(macro) {

        const carte = document.createElement("div");

        carte.className =
            "history-stat " + macro;

        const titre = document.createElement("small");
        titre.textContent = noms[macro];

        const valeur = document.createElement("strong");

        const nombre = Math.round(
            valeurs[macro] * 10
        ) / 10;

        valeur.textContent = nombre +
            (macro === "calories" ? " kcal" : " g");

        carte.append(titre, valeur);

        conteneur.appendChild(carte);

    });

}

// AFFICHER UNE JOURNÉE PASSÉE

function afficherHistorique() {

    const date = champDate.value;

    const repasJour = historique[date] || [];

    const conteneurTotaux = document.getElementById(
        "history-totals"
    );

    const conteneurRepas = document.getElementById(
        "history-meals"
    );

    conteneurRepas.replaceChildren();

    if (repasJour.length === 0) {

        conteneurTotaux.replaceChildren();

        const message = document.createElement("p");

        message.className = "empty";

        message.textContent =
            "Aucun repas enregistré pour cette date.";

        conteneurRepas.appendChild(message);

    } else {

        afficherStatistiques(
            conteneurTotaux,
            totauxJour(repasJour)
        );

        repasJour.forEach(function(r) {

            const carte = document.createElement("div");
            carte.className = "meal-card";

            const infos = document.createElement("div");

            const titre = document.createElement("h3");
            titre.textContent = r.nom;

            const calories = document.createElement("p");

            calories.className = "meal-calories";
            calories.textContent = r.calories + " kcal";

            const details = document.createElement("small");

            details.textContent =
                "P : " + r.proteines + " g | " +
                "G : " + r.glucides + " g | " +
                "L : " + r.lipides + " g";

            infos.append(titre, calories, details);

            carte.appendChild(infos);

            conteneurRepas.appendChild(carte);

        });

    }

    afficherMoyennes();
    afficherCalendrier();

}

// =================================
// STATISTIQUES HEBDOMADAIRES
// =================================

function obtenirSeptJours() {

    const jours = [];

    for (let i = Number(document.getElementById("period").value)-1; i >= 0; i--) {

        const date = new Date();

        date.setDate(date.getDate() - i);

        const annee = date.getFullYear();

        const mois = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const jour = String(
            date.getDate()
        ).padStart(2, "0");

        const cle = `${annee}-${mois}-${jour}`;

        const liste = historique[cle] || [];

        jours.push({

            date: cle,

            nom: date.toLocaleDateString(
                "fr-FR",
                { weekday: "short" }
            ),

            enregistre: liste.length > 0,

            totaux: totauxJour(liste)

        });

    }

    return jours;

}

// CALCULER LES MOYENNES

function afficherMoyennes() {

    const jours = obtenirSeptJours();

    // Exclure aujourd'hui, car la journée
    // n'est pas forcément terminée.

    const joursEnregistres = jours.filter(
        j => j.enregistre && j.date !== obtenirDate()
    );

    const conteneur = document.getElementById(
        "weekly-average"
    );

    const description = document.getElementById(
        "average-description"
    );

    if (joursEnregistres.length === 0) {

        conteneur.replaceChildren();

        description.textContent =
            "Pas encore de journée passée enregistrée.";

    } else {

        const moyennes = {};

        macros.forEach(function(macro) {

            const somme = joursEnregistres.reduce(
                (total, jour) =>
                    total + jour.totaux[macro],
                0
            );

            moyennes[macro] =
                somme / joursEnregistres.length;

        });

        description.textContent =
            "Moyennes sur " +
            joursEnregistres.length +
            " journée(s) passée(s) enregistrée(s). " +
            "Aujourd'hui est exclu.";

        afficherStatistiques(
            conteneur,
            moyennes
        );

    }

    afficherGraphique(jours);

}

// CRÉER LE GRAPHIQUE

function afficherGraphique(jours) {

    const graphique = document.getElementById(
        "weekly-chart"
    );

    graphique.replaceChildren();
    graphique.classList.toggle("long",jours.length>7);

    const maximum = Math.max(
        1,
        ...jours.map(j => j.totaux.calories)
    );

    jours.forEach(function(jour) {

        const colonne = document.createElement("div");

        colonne.className = "chart-column";

        const valeur = document.createElement("span");

        valeur.className = "chart-value";

        valeur.textContent = jour.enregistre
            ? Math.round(jour.totaux.calories)
            : "—";

        const barre = document.createElement("div");

        barre.className = "chart-bar";

        const hauteur =
            jour.totaux.calories / maximum * 110;

        barre.style.height = hauteur + "px";

        const nom = document.createElement("span");

        nom.className = "chart-day";
        nom.textContent = jours.length>7 ? jour.date.slice(8) : jour.nom;

        colonne.append(valeur, barre, nom);

        graphique.appendChild(colonne);

    });

}

// DÉMARRAGE DES NOUVELLES FONCTIONS

afficherFavoris();

changerPage("today");

// =================================
// ÉTAPE 6 : INSTALLATION PWA
// =================================

if ("serviceWorker" in navigator) {

    window.addEventListener("load", function() {

        navigator.serviceWorker
            .register("./service-worker.js")

            .then(function(registration) {

                console.log(
                    "Service Worker enregistré !",
                    registration.scope
                );

            })

            .catch(function(erreur) {

                console.error(
                    "Erreur Service Worker :",
                    erreur
                );

            });

    });

}

function fermerFeuilles(){
 document.querySelector(".meal-form").hidden=true;
 panneauReglages.hidden=true;
 boutonReglages.setAttribute("aria-expanded","false");
 document.getElementById("backdrop").hidden=true;
}
const backdrop=document.getElementById("backdrop");
document.getElementById("quick-add").onclick=()=>{fermerFeuilles();document.querySelector(".meal-form").hidden=false;backdrop.hidden=false;};
document.getElementById("close-meal").onclick=fermerFeuilles;
document.getElementById("close-settings").onclick=fermerFeuilles;
backdrop.onclick=fermerFeuilles;
boutonReglages.addEventListener("click",()=>{document.querySelector(".meal-form").hidden=true;backdrop.hidden=panneauReglages.hidden;});
formulaireReglages.addEventListener("submit",()=>{if(panneauReglages.hidden)fermerFeuilles();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")fermerFeuilles();});
document.getElementById("favorite-search").addEventListener("input",afficherFavoris);
const animations=document.getElementById("animations");
animations.checked=charger("mesMacros-animations",true);
function appliquerAnimations(){document.body.classList.toggle("no-motion",!animations.checked);}
appliquerAnimations();
animations.onchange=()=>{localStorage.setItem("mesMacros-animations",JSON.stringify(animations.checked));appliquerAnimations();};
function afficherCalendrier(){
 const strip=document.getElementById("calendar-strip");strip.replaceChildren();
 const selected=new Date((champDate.value||obtenirDate())+"T12:00:00");
 selected.setDate(selected.getDate()-((selected.getDay()+6)%7));
 for(let i=0;i<7;i++){
  const d=new Date(selected);d.setDate(d.getDate()+i);
  const key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  const b=document.createElement("button");b.type="button";b.disabled=key>obtenirDate();b.classList.toggle("selected",key===champDate.value);
  const s=document.createElement("small");s.textContent=d.toLocaleDateString("fr-FR",{weekday:"short"});b.append(s,document.createTextNode(d.getDate()));
  if(historique[key]?.length)b.append(document.createElement("i"));
  b.onclick=()=>{champDate.value=key;afficherHistorique();};strip.append(b);
 }
}
document.getElementById("period").onchange=()=>{
 const n=document.getElementById("period").value;
 document.getElementById("average-title").textContent="Moyennes sur "+n+" jours";
 document.getElementById("chart-title").textContent="Calories des "+n+" derniers jours";
 afficherMoyennes();
};
function celebrer(){
 const t=calculerTotaux(), date=obtenirDate();
 let seen=charger("mesMacros-celebrations",{});
 if(seen.date!==date)seen={date,macros:[],all:false};
 const motion=animations.checked&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
 for(const m of macros){
  if(t[m]>=objectifs[m]&&!seen.macros.includes(m)){
   seen.macros.push(m);
   if(motion){const card=document.querySelector(".macro."+m);card.classList.add("pulse");setTimeout(()=>card.classList.remove("pulse"),850);}
  }
 }
 if(macros.every(m=>t[m]>=objectifs[m])&&!seen.all){
  seen.all=true;
  if(motion){
   document.getElementById("celebration").showModal();
   const layer=document.getElementById("confetti");
   for(let i=0;i<65;i++){const bit=document.createElement("i");bit.style.left=Math.random()*100+"%";bit.style.background=["#b49aff","#ff9f70","#82b5ff","#efd17c","#75d6aa"][i%5];bit.style.setProperty("--drift",(Math.random()*180-90)+"px");bit.style.animationDelay=Math.random()*.5+"s";layer.append(bit);}
   setTimeout(()=>layer.replaceChildren(),2400);
  }
 }
 localStorage.setItem("mesMacros-celebrations",JSON.stringify(seen));
}
document.getElementById("close-celebration").onclick=()=>document.getElementById("celebration").close();

// Import Mes Macros 2.1 : une ligne par aliment.
function parserImport(raw){
 const lines=raw.trim().split(/\r?\n/).filter(x=>x.trim());
 if(!lines.length || lines.length>100) throw Error("Colle entre 1 et 100 aliments.");
 return lines.map((line,i)=>{
  const a=line.split(";").map(x=>x.trim());
  if(a.length!==5 || !a[0] || a[0].length>300 || a.slice(1).some(x=>!/^\d+(?:[.,]\d+)?$/.test(x)||!Number.isFinite(Number(x.replace(",","."))))) throw Error("Ligne "+(i+1)+" : format incorrect.");
  const r={nom:a[0]};macros.forEach((m,k)=>r[m]=Number(a[k+1].replace(",",".")));
  if(macros.every(m=>r[m]===0))throw Error("Ligne "+(i+1)+" : toutes les valeurs sont nulles.");
  return r;
 });
}
const importRaw=document.getElementById("macro-import"), importStatus=document.getElementById("import-status"), preview=document.getElementById("import-preview"), saveImport=document.getElementById("save-import"), cancelImport=document.getElementById("cancel-import");
function reinitialiserImport(){importRaw.value="";importStatus.textContent="";preview.replaceChildren();preview.hidden=true;saveImport.hidden=true;cancelImport.hidden=true;formulaire.hidden=false;}
function annulerPreview(){preview.replaceChildren();preview.hidden=true;saveImport.hidden=true;cancelImport.hidden=true;formulaire.hidden=false;}
importRaw.addEventListener("input",()=>{annulerPreview();importStatus.textContent="";});
cancelImport.onclick=reinitialiserImport;
document.getElementById("parse-import").onclick=()=>{
 annulerPreview();
 try{
 const rows=parserImport(importRaw.value);
 if(rows.length===1){document.getElementById("nom").value=rows[0].nom;macros.forEach(m=>document.getElementById(m).value=rows[0][m]);importStatus.textContent="Valeurs remplies. Vérifie puis ajoute le repas.";return;}
 rows.forEach((r,i)=>{
 const card=document.createElement("div");card.className="import-item";
 const title=document.createElement("strong");title.textContent="Aliment "+(i+1);card.append(title);
 for(const m of ["nom",...macros]){const label=document.createElement("label");label.textContent=({nom:"Nom",calories:"Calories (kcal)",proteines:"Protéines (g)",glucides:"Glucides (g)",lipides:"Lipides (g)"})[m];const input=document.createElement("input");input.dataset.field=m;input.value=r[m];if(m!=="nom"){input.type="number";input.min="0";input.step="any";input.inputMode="decimal";}label.append(input);card.append(label);}preview.append(card);
 });
 preview.hidden=false;saveImport.hidden=false;cancelImport.hidden=false;formulaire.hidden=true;saveImport.textContent="Ajouter les "+rows.length+" aliments";importStatus.textContent="Vérifie ou modifie les valeurs avant de confirmer.";
 }catch(e){importStatus.textContent=e.message;}
};
saveImport.onclick=()=>{
 try{const rows=parserImport(Array.from(preview.children,card=>Array.from(card.querySelectorAll("input"),x=>x.value).join(";")).join("\n"));verifierJournee();repas.push(...rows);sauvegarder();actualiser();formulaire.reset();reinitialiserImport();fermerFeuilles();celebrer();}catch(e){importStatus.textContent=e.message;}
};

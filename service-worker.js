
// VERSION DU CACHE

const CACHE_NAME = "mes-macros-v1";

// FICHIERS À CONSERVER HORS CONNEXION

const FICHIERS = [
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./manifest.json",
    "./icon-192.png",
    "./icon-512.png"
];

// INSTALLATION

self.addEventListener("install", function(event) {

    event.waitUntil(

        caches.open(CACHE_NAME)
            .then(function(cache) {

                return cache.addAll(FICHIERS);

            })
            .then(function() {

                return self.skipWaiting();

            })

    );

});

// SUPPRESSION DES ANCIENS CACHES

self.addEventListener("activate", function(event) {

    event.waitUntil(

        caches.keys().then(function(cles) {

            return Promise.all(

                cles.filter(function(cle) {

                    return cle.startsWith("mes-macros-")
                        && cle !== CACHE_NAME;

                }).map(function(cle) {

                    return caches.delete(cle);

                })

            );

        }).then(function() {

            return self.clients.claim();

        })

    );

});

// FONCTIONNEMENT HORS CONNEXION

self.addEventListener("fetch", function(event) {

    if (event.request.method !== "GET") {
        return;
    }

    if (new URL(event.request.url).origin
        !== self.location.origin) {
        return;
    }

    event.respondWith(

        fetch(event.request).catch(async function() {

            const cache = await caches.open(CACHE_NAME);

            const reponse = await cache.match(event.request);

            if (reponse) {
                return reponse;
            }

            if (event.request.mode === "navigate") {

                const accueil = await cache.match("./index.html");

                if (accueil) {
                    return accueil;
                }

            }

            return new Response("Hors connexion", {
                status: 503
            });

        })

    );

});

// ==UserScript==
// @name         HFR — titre du prochain lancement
// @namespace    local
// @version      1.1
// @description  Préremplit automatiquement le titre HFR avec le prochain lancement spatial
// @match        https://forum.hardware.fr/message.php*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      www.forum-conquete-spatiale.fr
// ==/UserScript==

(function () {
    'use strict';

    const SOURCE = 'https://www.forum-conquete-spatiale.fr/h3-planning-des-lancements';
    const POST_CIBLE = '38009';
    const LONGUEUR_MAX = 70;
    const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet',
        'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

    if (new URLSearchParams(location.search).get('post') !== POST_CIBLE) return;
    // Champ caché = réponse ou citation : ne rien toucher.
    const champ = document.querySelector('input[name="sujet"]:not([type="hidden"])');
    if (!champ) return;

    const propre = s => s.replace(/\s+/g, ' ').trim();
    const p2 = n => String(n).padStart(2, '0');
    const echec = raison => alert(`Titre du prochain lancement : ${raison}`);

    const raccourcirSite = site => site
        .replace(/^(?:S?LC-\w+|Pad \w+|ELV),\s*/i, '')
        .split(',')[0]
        .replace(/ Space Force (?:Station|Base)$/i, '')
        .replace(/^(?:Centre spatial(?: commercial)?|Cosmodrome) de /i, '');

    function prochainTitre(doc, maintenant = Date.now()) {
        let annee, mois;
        for (const el of doc.querySelectorAll('h3, p.lancement')) {
            if (el.matches('h3')) {
                const [nom, an] = propre(el.textContent).toLowerCase()
                    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' ');
                mois = MOIS.indexOf(nom) + 1;
                annee = Number(an);
                continue;
            }
            // Ignorer les lancements déjà terminés.
            if (/succ[eè]s|[eé]chec/.test(el.className) || !mois || !annee) continue;

            el.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
            const [quand, vol, site] = el.textContent.split('\n').map(propre).filter(Boolean);
            // « Le 7 à 23h49 UTC », « Le 1er à … » ou « 23.12.2026 05h16 UTC »
            const d = quand?.match(/^(?:Le )?(\d{1,2})(?:er)?(?:\.\d{2}\.\d{4})?(?: à)? (\d{1,2})h(\d{2}) UTC$/i);
            if (!d || !vol || !site) {
                console.warn('[HFR lancement] Bloc ignoré :', quand);
                continue;
            }
            const [, jour, h, min] = d;
            // Ignorer les lancements dont l'heure est déjà passée.
            if (Date.UTC(annee, mois - 1, jour, h, min) < maintenant) continue;

            const [fusee, ...mission] = vol.split('•').map(propre);
            return [
                `[Fusées] ${annee}.${p2(mois)}.${p2(jour)} ${p2(h)}h${min} UTC`,
                fusee.replace(/^Falcon 9$/i, 'F9'), ...mission, raccourcirSite(site)
            ].join(' • ').slice(0, LONGUEUR_MAX);
        }
        return null;
    }

    GM_xmlhttpRequest({
        method: 'GET',
        url: SOURCE,
        timeout: 20000,
        onload(r) {
            if (r.status !== 200) return echec(`HTTP ${r.status}`);
            const titre = prochainTitre(new DOMParser().parseFromString(r.responseText, 'text/html'));
            if (titre) champ.value = titre;
            else echec('aucun lancement trouvé');
        },
        onerror: () => echec('erreur réseau'),
        ontimeout: () => echec('délai dépassé')
    });
})();

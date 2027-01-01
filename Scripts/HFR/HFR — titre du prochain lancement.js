// ==UserScript==
// @name         HFR — titre du prochain lancement
// @namespace    local
// @version      1.0
// @description  Préremplit automatiquement le titre HFR avec le prochain lancement spatial
// @match        https://forum.hardware.fr/message.php*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      www.forum-conquete-spatiale.fr
// ==/UserScript==

(function () {
    'use strict';

    const URL_PLANNING =
        'https://www.forum-conquete-spatiale.fr/h3-planning-des-lancements';

    const POST_CIBLE = '38009';
    const LONGUEUR_MAX = 70;

    const MOIS = {
        janvier: '01',
        fevrier: '02',
        mars: '03',
        avril: '04',
        mai: '05',
        juin: '06',
        juillet: '07',
        aout: '08',
        septembre: '09',
        octobre: '10',
        novembre: '11',
        decembre: '12'
    };

    function sansAccents(texte) {
        return texte
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function lignesDuBloc(element) {
        const copie = element.cloneNode(true);

        copie.querySelectorAll('br').forEach(br => {
            br.replaceWith('\n');
        });

        return copie.textContent
            .replace(/\u00a0/g, ' ')
            .split(/\n+/)
            .map(ligne => ligne.replace(/\s+/g, ' ').trim())
            .filter(ligne =>
                ligne &&
                !ligne.toLowerCase().includes('accéder au sujet de discussion')
            );
    }

    function normaliserBloc(type, texte) {
        const valeur = texte.replace(/\s+/g, ' ').trim();

        switch (type) {
            case 'fusee':
                return valeur.replace(/^Falcon 9$/i, 'F9');

            case 'mission':
                return valeur;

            case 'site':
                if (/Cape Canaveral Space Force Station/i.test(valeur)) {
                    return 'Cape Canaveral';
                }
                return valeur;

            default:
                return valeur;
        }
    }

    function lireProchainLancement(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');

        let moisCourant = null;
        let anneeCourante = null;

        const elements = doc.querySelectorAll('h3, p.lancement');

        for (const element of elements) {
            if (element.matches('h3')) {
                const texteMois = sansAccents(
                    element.textContent.trim().toLowerCase()
                );

                const resultat = texteMois.match(
                    /^(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(\d{4})$/
                );

                if (resultat) {
                    moisCourant = MOIS[resultat[1]];
                    anneeCourante = resultat[2];

                    console.log(
                        `[HFR lancement] Mois identifié : ${resultat[1]} ${anneeCourante}`
                    );
                }
                continue;
            }

            // Ignorer les lancements déjà terminés.
            if (
                element.classList.contains('succès') ||
                element.classList.contains('échec') ||
                element.classList.contains('succes') ||
                element.classList.contains('echec')
            ) {
                continue;
            }

            if (!moisCourant || !anneeCourante) {
                continue;
            }

            const lignes = lignesDuBloc(element);
            console.log('[HFR lancement] Lignes extraites :', lignes);

            const date = lignes[0]?.match(
                /^Le\s+(\d{1,2})\s+à\s+(\d{1,2})h(\d{2})\s+UTC$/i
            );

            if (!date || !lignes[1] || !lignes[2]) {
                console.warn(
                    '[HFR lancement] Bloc ignoré : format de date ou informations manquantes.',
                    lignes
                );
                continue;
            }

            const jour = date[1].padStart(2, '0');
            const heure = `${date[2].padStart(2, '0')}h${date[3]}`;

            const parties = lignes[1].split('•');
            const fusee = parties.shift().trim();
            const mission = parties.join('•').trim();
            const site = lignes[2].trim();

            console.log('[HFR lancement] Bloc identifié :', {
                date: `${anneeCourante}.${moisCourant}.${jour} ${heure} UTC`,
                fusee,
                mission,
                site
            });

            const prefixeIncompressible =
                `[Fusées] ${anneeCourante}.${moisCourant}.${jour} ` +
                `${heure} UTC •`;

            // Titre candidat avant les règles de normalisation.
            const titreAvantNormalisation =
                `${prefixeIncompressible} ${fusee} • ${mission} • ${site}`;

            console.log(
                '[HFR lancement] Titre cible avant normalisation :',
                titreAvantNormalisation
            );

            const fuseeNormalisee = normaliserBloc('fusee', fusee);
            const missionNormalisee = normaliserBloc('mission', mission);
            const siteNormalise = normaliserBloc('site', site);

            const titreNormalise =
                `${prefixeIncompressible} ${fuseeNormalisee} • ` +
                `${missionNormalisee} • ${siteNormalise}`;

            const titreFinal = titreNormalise.slice(0, LONGUEUR_MAX);

            console.log(
                '[HFR lancement] Titre après normalisation :',
                titreNormalise
            );
            console.log(
                `[HFR lancement] Titre final (${titreFinal.length}/${LONGUEUR_MAX}) :`,
                titreFinal
            );

            if (titreFinal.length < titreNormalise.length) {
                console.warn(
                    `[HFR lancement] Titre tronqué à ${LONGUEUR_MAX} caractères.`
                );
            }

            return titreFinal;
        }

        return null;
    }

    function genererTitre() {
        console.log('[HFR lancement] Début de la récupération du planning.');
        console.log('[HFR lancement] URL source :', URL_PLANNING);

        GM_xmlhttpRequest({
            method: 'GET',
            url: URL_PLANNING,
            timeout: 20000,

            onload(reponse) {
                console.log(
                    '[HFR lancement] Réponse reçue : HTTP',
                    reponse.status
                );

                if (reponse.status < 200 || reponse.status >= 300) {
                    console.error(
                        '[HFR lancement] Réponse HTTP inattendue.',
                        reponse.status
                    );
                    return;
                }

                const titre = lireProchainLancement(reponse.responseText);

                if (!titre) {
                    console.error(
                        '[HFR lancement] Aucun prochain lancement exploitable trouvé.'
                    );
                    return;
                }

                const champSujet = document.querySelector('input[name="sujet"]');

                if (!champSujet) {
                    console.error(
                        '[HFR lancement] Champ input[name="sujet"] introuvable.'
                    );
                    return;
                }

                const limiteChamp = Number(champSujet.maxLength);
                const limite = limiteChamp > 0
                    ? Math.min(LONGUEUR_MAX, limiteChamp)
                    : LONGUEUR_MAX;

                const titrePourChamp = titre.slice(0, limite);

                champSujet.value = titrePourChamp;
                champSujet.dispatchEvent(
                    new Event('input', { bubbles: true })
                );
                champSujet.dispatchEvent(
                    new Event('change', { bubbles: true })
                );

                console.log(
                    `[HFR lancement] Champ titre prérempli (${titrePourChamp.length}/${limite}) :`,
                    titrePourChamp
                );
                console.log(
                    '[HFR lancement] Aucune soumission du formulaire effectuée.'
                );
            },

            onerror(erreur) {
                console.error(
                    '[HFR lancement] Erreur réseau pendant la récupération du planning :',
                    erreur
                );
            },

            ontimeout() {
                console.error(
                    '[HFR lancement] Délai dépassé pendant la récupération du planning.'
                );
            }
        });
    }

    // Limiter l’exécution à la page d’édition du sujet voulu.
    const url = new URL(window.location.href);

    if (
        url.pathname === '/message.php' &&
        url.searchParams.get('post') === POST_CIBLE
    ) {
        console.log('[HFR lancement] Page d’édition du sujet cible détectée.');
        genererTitre();
    }
})();

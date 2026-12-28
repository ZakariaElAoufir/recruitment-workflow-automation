# Automatisation du suivi des candidatures

<p align="center">
  <a href="https://github.com/ZakariaElAoufir/recruitment-intake"><img src="https://img.shields.io/badge/Skill_Claude_Code-recruitment--intake-D97757?style=for-the-badge&amp;logo=claude&amp;logoColor=white&amp;labelColor=1F1E1D" alt="Skill Claude Code : recruitment-intake"></a>
  <br>
  <sub>Un skill dédié à Claude installe, adapte et dépanne ce projet pour vous.</sub>
</p>

Un Google Sheet reçoit les candidatures envoyées par un formulaire Google Forms. Un script Google Apps Script les traite une à une : il vérifie chaque candidature, détecte les doublons, la qualifie selon l'expérience demandée pour le poste, puis transmet le résultat à **Make**, qui écrit au candidat dans sa langue. Les erreurs sont journalisées, et **Zapier** envoie une alerte pour chacune.

## Le flux

```
Google Sheet ──► Apps Script ──(POST JSON)──► Make ──► Gmail : réponse au candidat (FR ou EN), avis au recruteur
   │                 │
   │                 └──► onglet Journal ──(nouvelle ligne)──► Zapier ──► Gmail : alerte
   │
   └── onglet Exécutions : une ligne de métriques par exécution
```

### Le scénario Make

Un *Custom webhook* reçoit la candidature, puis un routeur l'envoie vers cinq branches filtrées, chacune terminée par un module Gmail :

| Branche | E-mail envoyé |
|---|---|
| FR | réponse au candidat, en français |
| EN | réponse au candidat, en anglais |
| Fermé FR | le poste est fermé, en français |
| Fermé EN | le poste est fermé, en anglais |
| Recruteur | avis au recruteur du poste |

### Le Zap Zapier

*Google Sheets : New Spreadsheet Row* sur l'onglet `Journal`, puis *Gmail : Send Email* : chaque erreur de traitement déclenche une alerte.

## Ce que fait le script

Pour chaque candidature sans statut, ou restée `En attente d'envoi` :

1. **Vérification** : l'e-mail doit être rempli et contenir un `@`, et le poste doit exister dans l'onglet `Postes` (sans tenir compte des majuscules ni des espaces). Une candidature refusée reçoit son motif comme statut (`Email manquant`, `Email invalide`, `Poste inconnu`) et part au Journal. L'adresse fautive y est masquée (`j***@domaine` ou `j***`) pour ne pas recopier de donnée personnelle.
2. **Doublons** : une candidature est un doublon si une ligne plus haute porte le même e-mail et le même poste, sans tenir compte des majuscules ni des espaces. La première reste traitée normalement. Une ligne `Envoi Make…`, laissée par l'ancienne version du script, ne compte pas : personne n'avait reçu de réponse.
3. **Qualification** :

   | Statut | Condition |
   |---|---|
   | `Poste fermé` | le poste a le statut « Fermé » |
   | `Qualifié` | l'expérience du candidat atteint le minimum du poste |
   | `À examiner` | l'expérience est en dessous du minimum, ou illisible |
   | `Doublon` | la même personne a déjà postulé au même poste |

   `3`, `3 ans` et `2,5 années` sont compris. Une autre valeur (`6 mois`, `beaucoup`, case vide) passe `À examiner` et est signalée au Journal, sauf si le poste ne demande aucun minimum.

4. **Envoi à Make** pour les statuts `Qualifié`, `À examiner` et `Poste fermé`, avec l'identifiant, le nom, l'e-mail, le poste, la langue, la décision, l'expérience et le recruteur du poste.
5. **Écriture** du statut et de la date de traitement, juste après chaque envoi. Si l'envoi échoue, la candidature passe `En attente d'envoi` et repart au passage suivant ; l'échec n'est signalé au Journal que la première fois.
6. **Journal** des candidatures en erreur, puis une ligne de **métriques** dans `Exécutions` : durée, nombre de candidatures traitées, qualifiées, à examiner, sur poste fermé, en doublon, en erreur. Une candidature en attente compte comme une erreur à chaque passage qui échoue.

## Points techniques

- **Pas d'exécution en double** : `LockService` empêche deux traitements simultanés, par exemple un clic sur le menu pendant le passage automatique.
- **Réessais avec attente croissante** : si Make répond 429 ou 5xx, le script réessaie jusqu'à 3 fois (1 s, puis 2 s). Une autre erreur HTTP n'est pas réessayée dans la même exécution. Dans tous les cas, la candidature reste en attente et repart au passage suivant.
- **Aucun secret dans le code** : l'URL du webhook Make est lue dans les propriétés du script (`MAKE_WEBHOOK_URL`).
- **Textes des candidats nettoyés** : le formulaire est public et ses réponses partent dans des e-mails HTML. Les caractères `<` et `>` et les retours à la ligne sont retirés du nom, de la langue et de l'expérience, limités à 100 caractères.
- **Colonnes trouvées par leur en-tête**, et non par leur position : on peut réorganiser la feuille sans casser le script.
- **Écriture ligne par ligne** : chaque statut est enregistré avant l'envoi suivant. C'est plus lent qu'une écriture groupée, mais une exécution interrompue ne renvoie pas tout. Un e-mail en double reste possible si le script est coupé entre un envoi et l'écriture de son statut, ou si la réponse de Make se perd.
- **Limite de 6 minutes d'Apps Script** : le script s'arrête de lui-même à 4 min 30 et reprend au passage suivant.
- **Réglage manquant** : sans `MAKE_WEBHOOK_URL`, le script s'arrête avec un message clair et ne modifie aucune candidature.
- **Déclenchement** : un menu « Automatisation » dans la feuille, et un déclencheur horaire installé par `installTrigger()`.

## Structure du Google Sheet

| Onglet | Colonnes attendues |
|---|---|
| `Candidatures` | Horodateur (Google Forms), Nom complet, Email, Poste, Langue / Language, Années d'expérience, Statut, Traité le |
| `Postes` | Poste, Statut, Expérience min, Recruteur |
| `Journal` | Date, ID, Erreur |
| `Exécutions` | Date, Durée (s), Traitées, Qualifié, À examiner, Poste fermé, Doublon, Erreurs |
| `Tableau de bord` | Indicateurs calculés par formules à partir d'`Exécutions` : exécutions, candidatures traitées, taux de qualification, taux d'erreur, durée moyenne, répartition des décisions |

Les colonnes `Statut` et `Traité le` de l'onglet `Candidatures` doivent être côte à côte.

## Fichiers

| Fichier | Rôle |
|---|---|
| `Config.js` | Noms des onglets et des colonnes, réglages (réessais, verrou) |
| `Main.js` | Menu, traitement des candidatures, métriques, déclencheur horaire |
| `Sheets.js` | Lecture des onglets, qualification, écriture des métriques |
| `Validate.js` | Vérification des candidatures, détection des doublons, masquage des e-mails, nettoyage des textes |
| `Make.js` | Envoi au webhook Make avec réessais |
| `Tests.js` | Fonctions de test à lancer depuis l'éditeur Apps Script |
| `tests/simulation.test.js` | Tests locaux avec un faux Google Sheet et un faux Make |
| `.claspignore` | Empêche `clasp push` d'envoyer les tests locaux à Google |

## Tests locaux

Avec Node.js 20 ou plus, sans rien installer ni toucher à un compte Google ou Make :

```
node --test
```

## Installation

1. Créez un Google Sheet relié à un formulaire Google Forms, avec les onglets ci-dessus et leurs en-têtes.
2. Ouvrez *Extensions > Apps Script* et ajoutez les fichiers du dépôt, ou envoyez-les avec [clasp](https://github.com/google/clasp) (`clasp push`).
3. Dans *Paramètres du projet > Propriétés du script*, ajoutez `MAKE_WEBHOOK_URL` avec l'URL du webhook de votre scénario Make.
4. Exécutez une fois `installTrigger()` pour le passage automatique toutes les heures, et autorisez le script.
5. **Make** : un scénario *Custom webhook*, puis un routeur à cinq branches filtrées sur la langue (`language`), la décision (`decision`) et le recruteur, chacune reliée à Gmail.
6. **Zapier** : un Zap *New Spreadsheet Row* sur l'onglet `Journal`, relié à Gmail, pour être alerté de chaque erreur.

## Évolutions

### Décembre 2026 : fiabilité des envois

| Problème de la première version | Correction |
|---|---|
| Si Make était en panne, l'erreur devenait le statut et la candidature n'était jamais renvoyée | Elle reste `En attente d'envoi` et repart au passage suivant |
| Un candidat qui postulait de nouveau après cette panne était classé `Doublon`, sans réponse | La première candidature est renvoyée, et les anciens envois ratés ne comptent plus comme doublons |
| Sans `MAKE_WEBHOOK_URL`, les candidatures passaient en erreur | Le script s'arrête avant de modifier la feuille |
| « 3 ans » était classé `À examiner` | La valeur est lue comme 3, et une valeur illisible est signalée au Journal |
| Les statuts étaient écrits à la fin : une coupure pouvait renvoyer tous les e-mails | Chaque statut est écrit juste après son envoi, et le script s'arrête avant la limite de 6 minutes |
| Quatre fonctions de test ne correspondaient plus au code | Elles sont réparées, et des tests locaux couvrent ces cas |
| Un candidat pouvait glisser du HTML, comme un faux lien, dans un e-mail envoyé par le recruteur | Les textes saisis sont nettoyés avant l'envoi à Make |

**Pour mettre à jour une installation existante** : remplacez les fichiers du script, puis videz le statut des lignes `Envoi Make échoué…` ou `Envoi Make refusé…` que vous voulez renvoyer.

## Skill pour Claude

Le skill [recruitment-intake](https://github.com/ZakariaElAoufir/recruitment-intake) permet à Claude Code de partir de ce projet pour créer un nouveau suivi de candidatures. Il adapte le code aux postes et aux règles demandés, lance les tests, guide les étapes dans Google et Make, et aide au dépannage. Il ajoute la création automatique des onglets et du formulaire, et une alerte par e-mail sans Zapier.

## Technologies

Google Apps Script (JavaScript), Google Sheets, Make, Zapier, Gmail.

## Auteur

Zakaria El Aoufir · [Portfolio](https://zakariaelaoufir.github.io/) · [GitHub](https://github.com/ZakariaElAoufir) · [LinkedIn](https://www.linkedin.com/in/zakaria-el-aoufir-329627282)

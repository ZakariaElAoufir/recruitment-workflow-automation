# Automatisation du suivi des candidatures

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

Pour chaque candidature qui n'a pas encore de statut :

1. **Vérification** : l'e-mail doit être rempli et contenir un `@`, et le poste doit exister dans l'onglet `Postes` (sans tenir compte des majuscules ni des espaces). Une candidature refusée reçoit son motif comme statut (`Email manquant`, `Email invalide`, `Poste inconnu`) et part au Journal. L'adresse fautive y est masquée (`j***@domaine` ou `j***`) pour ne pas recopier de donnée personnelle.
2. **Doublons** : une candidature est un doublon si une ligne plus haute porte le même e-mail et le même poste, sans tenir compte des majuscules ni des espaces. La première reste traitée normalement.
3. **Qualification** :

   | Statut | Condition |
   |---|---|
   | `Poste fermé` | le poste a le statut « Fermé » |
   | `Qualifié` | l'expérience du candidat atteint le minimum du poste |
   | `À examiner` | l'expérience est en dessous du minimum |
   | `Doublon` | la même personne a déjà postulé au même poste |

4. **Envoi à Make** pour les statuts `Qualifié`, `À examiner` et `Poste fermé`, avec l'identifiant, le nom, l'e-mail, le poste, la langue, la décision, l'expérience et le recruteur du poste.
5. **Écriture** du statut et de la date de traitement dans la feuille, en une seule opération.
6. **Journal** des candidatures en erreur, et une ligne de **métriques** dans `Exécutions` : durée, nombre de candidatures traitées, qualifiées, à examiner, sur poste fermé, en doublon, en erreur.

## Points techniques

- **Pas d'exécution en double** : `LockService` empêche deux traitements simultanés, par exemple un clic sur le menu pendant le passage automatique.
- **Réessais avec attente croissante** : si Make répond 429 ou 5xx, le script réessaie jusqu'à 3 fois (1 s, puis 2 s). Une autre erreur HTTP est consignée tout de suite au Journal.
- **Aucun secret dans le code** : l'URL du webhook Make est lue dans les propriétés du script (`MAKE_WEBHOOK_URL`).
- **Colonnes trouvées par leur en-tête**, et non par leur position : on peut réorganiser la feuille sans casser le script.
- **Écriture groupée** : statuts et dates sont écrits en un seul appel, bien plus rapide qu'une écriture par ligne.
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
| `Validate.js` | Vérification des candidatures, détection des doublons, masquage des e-mails |
| `Make.js` | Envoi au webhook Make avec réessais |
| `Tests.js` | Fonctions de test à lancer depuis l'éditeur Apps Script |

## Installation

1. Créez un Google Sheet relié à un formulaire Google Forms, avec les onglets ci-dessus et leurs en-têtes.
2. Ouvrez *Extensions > Apps Script* et ajoutez les fichiers du dépôt, ou envoyez-les avec [clasp](https://github.com/google/clasp) (`clasp push`).
3. Dans *Paramètres du projet > Propriétés du script*, ajoutez `MAKE_WEBHOOK_URL` avec l'URL du webhook de votre scénario Make.
4. Exécutez une fois `installTrigger()` pour le passage automatique toutes les heures, et autorisez le script.
5. **Make** : un scénario *Custom webhook*, puis un routeur à cinq branches filtrées sur la langue (`language`), la décision (`decision`) et le recruteur, chacune reliée à Gmail.
6. **Zapier** : un Zap *New Spreadsheet Row* sur l'onglet `Journal`, relié à Gmail, pour être alerté de chaque erreur.

## Technologies

Google Apps Script (JavaScript), Google Sheets, Make, Zapier, Gmail.

## Auteur

Zakaria El Aoufir · [Portfolio](https://zakariaelaoufir.github.io/) · [GitHub](https://github.com/ZakariaElAoufir) · [LinkedIn](https://www.linkedin.com/in/zakaria-el-aoufir-329627282)

const APPLICATION_HEADERS = {
  name: "Nom complet",
  email: "Email",
  position: "Poste",
  language: "Langue / Language",
  experience: "Années d'expérience",
  status: "Statut",
  processedAt: "Traité le"
};

const POSITION_HEADERS = {
  name: "Poste",
  status: "Statut",
  minExperience: "Expérience min",
  recruiter: "Recruteur"
}


const SHEET_APPLICATIONS = "Candidatures";
const SHEET_POSITIONS = "Postes";
const SHEET_LOG = "Journal";

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 1000;

const LOCK_TIMEOUT_MS = 5000;
const SHEET_RUNS = "Exécutions";

// Apps Script kills a run after 6 minutes: stop before, the next run takes the rest.
const MAX_RUN_MS = 4.5 * 60 * 1000;

// Decided but not delivered to Make yet: picked up again by the next run.
const STATUS_PENDING = "En attente d'envoi";

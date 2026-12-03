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
const SHEET_RUNS = "Exécutions"
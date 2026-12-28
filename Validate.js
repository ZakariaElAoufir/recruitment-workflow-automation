/**
 * Function that checks if the mail is correct or existant, and if the position applied to exist
 */
function validateApplication(candidate, positions){
  if(!candidate.email?.trim()){
    throw new Error("Email manquant");
  }
  if(!candidate.email.includes("@")){
    throw new Error("Email invalide ("+ maskEmail(candidate.email)+")");
  }
  const matchedPosition = positions.find(position => (position.name.toLowerCase().trim() === candidate.position.toLowerCase().trim()));
  if(!matchedPosition){
    throw new Error(`Poste inconnu (${candidate.position})`);
  }
  return matchedPosition;
}


/**
 * An earlier row with the same email and position makes this one a duplicate,
 * except the "Envoi Make ..." rows: the previous version gave up on them, so nobody was answered
 */
function isDuplicate(candidate, index, candidates){
  return candidates.some((element , currentIndex) => (
          (currentIndex < index) && 
          !element.status?.startsWith("Envoi Make") &&
          (element.email.toLowerCase().trim() === candidate.email.toLowerCase().trim()) && 
          (element.position.toLowerCase().trim() === candidate.position.toLowerCase().trim())
  ));
}



/**
 * Function that masks a email given
 * john.doe@email.test -> j***@email.test
 * john.doe.email.test -> j***
 */

function maskEmail(email){
  const firstLetter = email[0]
  const [,domain] = email.split("@");
  if(!domain){
    return `${firstLetter}***`;
  }
  return `${firstLetter}***@${domain}`;
}

/**
 * The form is public and Make puts these values in HTML emails sent from the recruiter's account:
 * without this, a "name" could carry a link or a fake message to any address.
 */
function cleanText(value){
  return typeof value === "string" ? value.replace(/[<>\r\n]/g, " ").trim().slice(0, 100) : value;
}

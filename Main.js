function onOpen(){
  SpreadsheetApp.getUi()
    .createMenu("Automatisation")
    .addItem("Traiter les candidatures", "processApplications")
    .addToUi();
}


function verifierLiaison() {
  console.log(SpreadsheetApp.getActiveSpreadsheet().getName());
}



/**
 * Processes every application without a status, or still waiting to be sent to Make.
 * Each status is saved right after its send, so an interrupted run does not send everything again.
 * Errors go to the "Journal" sheet.
 */
function processApplications(){
  const lock = LockService.getScriptLock();
  const ok = lock.tryLock(LOCK_TIMEOUT_MS);
  if(!ok){
    console.log("Already running, skipped");
    return;
  }
  try{
    const startedAt = Date.now();
    // Checked first: a missing setting must not mark the applications as failed.
    const webhookUrl = getWebhookUrl();
    const positions = readPositions();
    const {columns, rows} = readApplications();
    const candidates = rows.map((row, index) => toCandidate(row, columns, index));
    const applicationsSheet = getSheet(SHEET_APPLICATIONS);
    const logSheet = getSheet(SHEET_LOG);
    const outcomes = [];

    for(const [index, candidate] of candidates.entries()){
      const previousStatus = candidate.status;
      if(previousStatus && previousStatus !== STATUS_PENDING){
        continue;
      }
      if(Date.now() - startedAt > MAX_RUN_MS){
        console.log("Time limit reached, the next run will continue");
        break;
      }
      const outcome = processCandidate(candidate, index, candidates, positions, webhookUrl);
      const now = new Date();
      // Row 2 skips the header; +1 because Sheets columns start at 1, not 0.
      // Width 2 works because Status and ProcessedAt are side by side.
      applicationsSheet.getRange(index + 2, columns.status + 1, 1, 2).setValues([[outcome.status, now]]);
      // A waiting application is retried every hour: report it only the first time.
      if(outcome.logMessage && previousStatus !== STATUS_PENDING){
        logSheet.appendRow([now, candidate.id, outcome.logMessage]);
      }
      SpreadsheetApp.flush();
      outcomes.push(outcome);
    }

    if(outcomes.length === 0){
      console.log("Nothing to process");
      return;
    }
    // for metrics
    writeRunMetrics(countOutcomes(outcomes), startedAt);

  }finally{
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/**
 * Decides for one application and sends it to Make when the candidate must get an answer.
 * logMessage is what goes to the Journal, if anything.
 */
function processCandidate(candidate, index, candidates, positions, webhookUrl){
  let position;
  try{
    position = validateApplication(candidate, positions);
  }catch(error){
    return {status: error.message, isError: true, logMessage: error.message};
  }
  if(isDuplicate(candidate, index, candidates)){
    return {status: "Doublon", isError: false};
  }
  const decision = qualifyCandidate(candidate, position);
  const {id, email} = candidate;
  const [name, language, experience] = [candidate.name, candidate.language, candidate.experience].map(cleanText);
  try{
    sendToMake({id, name, email, position: candidate.position, language, decision, recruiter: position.recruiter, experience}, webhookUrl);
  }catch(error){
    return {status: STATUS_PENDING, isError: true, logMessage: error.message};
  }
  const unreadable = decision === "À examiner" && parseExperience(experience) === null;
  return {status: decision, isError: false, logMessage: unreadable ? `Expérience illisible (${experience})` : undefined};
}

function countOutcomes(outcomes){
  const processed = outcomes.length;
  const qualified = outcomes.filter(outcome => outcome.status === "Qualifié").length;
  const toReview = outcomes.filter(outcome => outcome.status === "À examiner").length;
  const closed = outcomes.filter(outcome => outcome.status === "Poste fermé").length;
  const duplicate = outcomes.filter(outcome => outcome.status === "Doublon").length;
  const errors = outcomes.filter(outcome => outcome.isError).length;
  return {processed, qualified, toReview, closed, duplicate, errors};
}



function installTrigger(){
  const triggers = ScriptApp.getProjectTriggers();
  if(!triggers.some(trigger => trigger.getHandlerFunction() === "processApplications")){
    ScriptApp.newTrigger("processApplications").timeBased().everyHours(1).create();
  }
}

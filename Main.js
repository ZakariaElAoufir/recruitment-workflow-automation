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
 * Function that will process each application and right if its valid or not with date
 * send the error to the "Journal" sheet for error logs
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
    // get all the position in object.
    const positions = readPositions();
    // get column positions (from headers) and data rows.
    const {columns, rows} = readApplications();
    const candidates = rows.map((row, index)=>toCandidate(row, columns, index));
    const now = new Date();
    // start from the applications and map each one of them
    const outcomes = candidates.map((candidate, index) => ({index, candidate}))// collect each application and its position
                                // get only the application that has no Status
                                .filter(({candidate}) => !candidate.status?.toString().trim())
                                .map(({candidate, index}) =>{
                                  const { id, name, email, position, language } = candidate;
                                  try{
                                    const validPosition = validateApplication(candidate, positions);
                                    let decision;
                                    if(isDuplicate(candidate, index, candidates)){
                                      decision = "Doublon";
                                    }else{
                                      decision = qualifyCandidate(candidate, validPosition);
                                    }
                                    if(["Qualifié", "À examiner","Poste fermé"].includes(decision)){
                                      sendToMake({id, name,email,position,language, decision, recruiter: validPosition.recruiter, experience: candidate.experience});
                                    }
                                    return {index,id, status:decision, isError: false};
                                  }catch(error){
                                    return {index, id, status:error.message, isError: true};
                                  }
                                });

    if(outcomes.length === 0){
      console.log("Nothing to process");
      return;
    }
    // Start from the current Status and ProcessedAt values of every row,
    // so rows we did not touch keep their old values when we write back.
    const statusRows = rows.map(row => [row[columns.status],row[columns.processedAt]]);
    // Replace only the rows we just processed with their new status and timestamp.
    outcomes.forEach(outcome => {
      statusRows[outcome.index] = [outcome.status, now]
    });
    // Write both columns back in a single call (much faster than one call per row).
    // Row 2 skips the header; +1 because Sheets columns start at 1, not 0.
    // Width 2 works because Status and ProcessedAt are side by side.
    const applicationsSheet = getSheet(SHEET_APPLICATIONS);
    applicationsSheet.getRange(2, columns.status + 1, statusRows.length, 2).setValues(statusRows);
    
    const logRows = outcomes.filter(outcome => outcome.isError ).map( outcome => [now, outcome.id, outcome.status] );
    if (logRows.length > 0) {
      const logSheet = getSheet(SHEET_LOG);
      logSheet.getRange(logSheet.getLastRow() + 1, 1, logRows.length, 3).setValues(logRows);
    }

    // for metrics
    writeRunMetrics(countOutcomes(outcomes), startedAt);

  }finally{
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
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









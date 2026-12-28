function getSheet(name){
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if(!sheet){
    throw new Error(`Sheet not found: ${name}`);
  }
  return sheet;
}

/**
 * Function that reads all the applications from the spreadsheet `Candidature` and slice the header
 */
function readApplications() {
  const data = getSheet(SHEET_APPLICATIONS).getDataRange().getValues();
  // returns column positions (from headers) and data rows
  const columns = getColumns(data[0], APPLICATION_HEADERS);
  const rows = data.slice(1);
  return {columns, rows};
}

/**
 * Function that reads all the Positions from the spreadsheet `Postes`
 */
function readPositions(){
  const data =  getSheet(SHEET_POSITIONS).getDataRange().getValues();
  const columns = getColumns(data[0], POSITION_HEADERS);
  const rows = data.slice(1); 
  return rows.map(row => ({name: row[columns.name], status: row[columns.status], minExperience: row[columns.minExperience], recruiter: row[columns.recruiter] }));
}

function qualifyCandidate(candidate, position){
  if(position.status.toLowerCase().trim() === "fermé"){
    return "Poste fermé";
  }
  if(!position.minExperience){
    return "Qualifié";
  }
  const experience = parseExperience(candidate.experience);
  const minExperience = parseExperience(position.minExperience);
  if(experience !== null && minExperience !== null && experience >= minExperience){
    return "Qualifié";
  }
  return "À examiner";
}

/**
 * Years of experience as a number: 3, "3", "3 ans", "2,5 années"
 * Anything else ("6 mois", "beaucoup", empty) returns null: a person must read it
 */
function parseExperience(value){
  if(typeof value === "number"){
    return value;
  }
  const match = String(value ?? "").trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:ans?|années?|years?)?$/i);
  return match ? Number(match[1].replace(",", ".")) : null;
}

/**
 * Gets all collumns from a given header, it positions
 */

function getColumns(headers, expectedHeaders){
  const columns = {};
  Object.entries(expectedHeaders).forEach(([key, headerName]) => {
    const index = headers.indexOf(headerName);
    if(index === -1){
      throw new Error(`Colonne introuvable : ${headerName}`)
    }
    columns[key] = index;
  });
  return columns;
}

/**
 * Function that maps from a given row (typeof arr) to an Object
 */
function toCandidate(row, columns, index){
  const id = "CAND-"+String(index + 2).padStart(3, "0");
  return {
      id, 
      name: row[columns.name], 
      email: String(row[columns.email]).trim(), 
      position: String(row[columns.position]).trim(), 
      language: row[columns.language], 
      experience: row[columns.experience], 
      status: String(row[columns.status]).trim() };
}

function writeRunMetrics(stats, startedAt){
  const endedAt = Date.now();
  const durationSec =  (endedAt - startedAt)/1000;
  const row = [new Date(), durationSec, stats.processed, stats.qualified, stats.toReview, stats.closed, stats.duplicate, stats.errors];
  const executionSheet = getSheet(SHEET_RUNS);
  executionSheet.appendRow(row);
}

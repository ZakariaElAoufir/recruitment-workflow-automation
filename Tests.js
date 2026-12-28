function testMask(){
  console.log(maskEmail("candidat@example.com"));
  console.log(maskEmail("don.draper@example.com"));
  console.log(maskEmail("sterling.cooper.example.com"));
}

/**
 * Function that test the readApplications
 */
function testReading() {
  const {rows} = readApplications();
  console.log(`Number of applications: ${rows.length}`);
  console.log(`First: ${rows[0]}`);
}

function sendTestToMake() {
  const body = {
    id: "CAND-TEST",
    name: "John Doe",
    email: "candidat@example.com",
    position: "Technicien CVC",
    language: "FR",
    recruiter: "recruteur.cvc@example.com",
    decision: "Qualifié",
    experience: 3
  };
  sendToMake(body);
}

function testColumns(){
  const data = getSheet(SHEET_APPLICATIONS).getDataRange().getValues();
  const headers = data[0];
  console.log(headers);
  console.log(getColumns(headers, APPLICATION_HEADERS));
}

/**
 * Function that test the readPositions
 */
function testPositions(){
  console.log(readPositions());
}
// B)

/**
 * Test if the candidate Profile is Valid, else, it shows an error message
 */
function testValidation(){
  const openPositions = readPositions();
  const {columns, rows} = readApplications();
  rows.forEach((row, index) => {
    const candidate = toCandidate(row, columns, index);
    try{
      validateApplication(candidate, openPositions);
      console.log(`${candidate.id} : OK`);
    }catch(error){
      console.log(`${candidate.id} : ${error.message}`)
    }
  })
}


function testCandidates(){
  const {columns, rows} = readApplications();
  rows.forEach((row,index) => {
    console.log(toCandidate(row, columns, index));
  })
}

function testQualify() {
  const cases = [
    { candidate: { experience: 5 }, position: { status: "Fermé", minExperience: 0 } },  // Poste fermé
    { candidate: { experience: 3 }, position: { status: "Ouvert", minExperience: 2 } }, // Qualifié
    { candidate: { experience: 0 }, position: { status: "Ouvert", minExperience: 2 } }  // À examiner
  ];

  cases.forEach(({ candidate, position }) => {
    console.log(qualifyCandidate(candidate, position));
  });
}

function testDuplicate() {
  const candidates = [
    { email: "jean@example.com", position: "Technicien CVC" },          // 0
    { email: "marie@example.com", position: "Technicien CVC" },         // 1
    { email: "JEAN@example.com ", position: "technicien cvc" },         // 2 → doublon de 0
    { email: "jean@example.com", position: "Agent service client" }     // 3 → autre poste, pas doublon
  ];
  candidates.forEach((candidate, index) => {
    console.log(index, isDuplicate(candidate, index, candidates));
  });
}

function testRetry(){
  try{
    sendToMake({ id: "CAND-TEST" }, "https://httpbin.org/status/503");
  }catch(error){
    console.log(error.message);
  }
  try{
    sendToMake({ id: "CAND-TEST" }, "https://httpbin.org/status/404");
  }catch(error){
    console.log(error.message);
  }
}

function testLock(){
  const lock = LockService.getScriptLock();
  const ok = lock.tryLock(LOCK_TIMEOUT_MS);
  if(!ok){
    console.log("Already running, skipped");
    return;
  }
  try{
    console.log("Lock held");
    Utilities.sleep(20000);
  }finally{
    lock.releaseLock();
  }
}

function testCountOutcomes(){
  const outcomes = [
    { index: 0, id: "CAND-002", status: "Qualifié", isError: false },
    { index: 1, id: "CAND-003", status: "Qualifié", isError: false },
    { index: 2, id: "CAND-004", status: "À examiner", isError: false },
    { index: 3, id: "CAND-005", status: "Poste fermé", isError: false },
    { index: 4, id: "CAND-006", status: "Email manquant", isError: true }
  ];
  console.log(countOutcomes(outcomes));
}

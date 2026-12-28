function getWebhookUrl(){
  const url = PropertiesService.getScriptProperties().getProperty("MAKE_WEBHOOK_URL");
  if(!url){
    throw new Error("MAKE_WEBHOOK_URL manquante : ajoutez-la dans Paramètres du projet > Propriétés du script");
  }
  return url;
}

function sendToMake(candidate, apiUrl = getWebhookUrl()){
  for(let i = 0; i < MAX_ATTEMPTS; i++){
      const response = UrlFetchApp.fetch(apiUrl, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(candidate),
      muteHttpExceptions: true
    });
    const code = response.getResponseCode();
    if(code >= 200 && code <= 299){
      return;
    }
    if(code !== 429 && code < 500){
      throw new Error(`Envoi Make refusé ( HTTP ${code} )`);
    }
    if(i === MAX_ATTEMPTS -1){
        throw new Error(`Envoi Make échoué après ${MAX_ATTEMPTS} tentatives ( HTTP ${code} )`);
    }
    console.log(`Retry ${i + 1}/${MAX_ATTEMPTS} for ${candidate.id} (HTTP ${code})`);
    Utilities.sleep(BASE_DELAY_MS * 2 ** i);
  }
}

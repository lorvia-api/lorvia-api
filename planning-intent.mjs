export function isTravelPlanningRequest(text) {
  const normalized = String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const destinationRequest = '(?:itinerarios?|viajes?|vacaciones|recorridos?|rutas?|escapadas?|plan(?: de)? viaje|plan de vacaciones)';
  const action = new RegExp(
    '\\b(?:dame|proponme|proponer|sugiereme|sugiere|sugerir|haz(?:me)?|hacer(?:me)?|prepara(?:me|r|rme)?|arma(?:me|r|rme)?|crea(?:me|r|rme)?|elabora(?:me|r|rme)?|organiza(?:r|rme|me|s|n)?|organices|organice|organicen|planifica(?:r|rme|me|s|n)?|planifiques|planifique|planifiquen|planear|planificar|ayuda(?:me|s|rme)?|diseña(?:me|r|rme)?)\\b[\\s\\S]{0,100}\\b' + destinationRequest + '\\b'
  ).test(normalized);
  const specificRequest = /\b(?:quiero|necesito|me gustaria)\s+(?:(?:un|una|mi|mis|nuestro|nuestros)\s+)?(?:itinerarios?|plan(?: de)? viaje|plan de vacaciones|recorridos?|rutas?|escapadas?|viajes?|vacaciones)\b/.test(normalized);
  return action || specificRequest || /^(?:por favor )?(?:un |mi )?(?:itinerario|plan de viaje|recorrido|ruta)\b/.test(normalized) || /\b(?:itinerario|plan de viaje)\s+(?:completo|para|en|de)\b/.test(normalized);
}

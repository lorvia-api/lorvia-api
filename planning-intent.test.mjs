import assert from 'node:assert/strict';
import test from 'node:test';
import { isTravelPlanningRequest } from './planning-intent.mjs';

test('detects direct travel planning requests in Spanish', () => {
  const requests = [
    'Hazme un itinerario',
    'Planifica mi viaje',
    'Organiza mis vacaciones',
    'Quiero viajar, ayúdame a organizar el recorrido',
    'Hazme un plan de viaje completo',
    '¿Puedes organizarme el viaje?',
    'Dame un itinerario de tres días en Pucón',
    'Necesito organizar mis vacaciones',
    'Quiero que me organices el viaje'
  ];
  for (const request of requests) assert.equal(isTravelPlanningRequest(request), true, request);
});

test('does not redirect informational travel questions', () => {
  const questions = [
    '¿Qué es un itinerario?',
    'Quiero información sobre itinerarios',
    '¿Qué atractivos puedo visitar en Pucón?',
    '¿Cómo funciona el planificador?'
  ];
  for (const question of questions) assert.equal(isTravelPlanningRequest(question), false, question);
});

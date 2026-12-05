import test from 'node:test';
import assert from 'node:assert/strict';
import { handleDeepLink, formatError, isCreateMode, isMissingGame } from '../app.js';

test('отсутствующая игра отличается от существующей', () => {
  assert.equal(isMissingGame({ game: null, players: [], assignments: [] }), true);
  assert.equal(isMissingGame({ game: { drawn: false }, players: [], assignments: [] }), false);
});

test('без ссылки на игру включается режим создания', () => {
  assert.equal(isCreateMode(''), true);
  assert.equal(isCreateMode('?other=1'), true);
  assert.equal(isCreateMode('?game=ABC123'), false);
});

test('handleDeepLink достаёт gameId из строки запроса', () => {
  assert.deepEqual(handleDeepLink('?game=ABC123'), { gameId: 'ABC123', error: null });
});

test('handleDeepLink объясняет отсутствие ссылки на игру', () => {
  for (const search of ['', '?game=', '?other=1']) {
    const result = handleDeepLink(search);
    assert.equal(result.gameId, null);
    assert.match(result.error, /ссыл/i);
  }
});

test('formatError превращает отказ доступа в русское сообщение без кода', () => {
  const error = Object.assign(new Error('x'), { code: 'permission-denied' });
  const message = formatError(error);
  assert.doesNotMatch(message, /permission-denied|code/i);
  assert.match(message, /доступ/i);
});

test('formatError превращает офлайн в сообщение о сети', () => {
  const error = Object.assign(new Error('x'), { code: 'offline' });
  assert.match(formatError(error), /сет|интернет/i);
});

test('formatError превращает неверный пароль в понятное сообщение', () => {
  const error = Object.assign(new Error('x'), { code: 'auth/wrong-password' });
  assert.match(formatError(error), /парол/i);
});

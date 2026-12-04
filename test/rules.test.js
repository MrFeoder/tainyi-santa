import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = readFileSync('firestore.rules', 'utf8');

test('правила требуют аутентификацию', () => {
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /request\.auth != null/);
  assert.doesNotMatch(rules, /allow read,\s*write:\s*if true/);
});

test('игру меняет только её организатор', () => {
  assert.match(rules, /allow update, delete: if signedIn\(\) && request\.auth\.uid == resource\.data\.organizerUid/);
  assert.match(rules, /request\.auth\.uid == get\(\/databases\/\$\(database\)\/documents\/games\/\$\(gameId\)\)\.data\.organizerUid/);
});

test('анкету игрок меняет только себе, организатор — любую', () => {
  assert.match(rules, /match \/players\/\{uid\}/);
  assert.match(rules, /uid == request\.auth\.uid \|\| isOrganizer\(gameId\)/);
  assert.match(rules, /allow delete: if isOrganizer\(gameId\)/);
});

test('пару читает владелец или организатор, пишет только организатор', () => {
  assert.match(rules, /match \/assignments\/\{uid\}/);
  assert.match(rules, /allow read: if signedIn\(\) && \(uid == request\.auth\.uid \|\| isOrganizer\(gameId\)\)/);
  assert.match(rules, /allow create, update, delete: if isOrganizer\(gameId\)/);
});

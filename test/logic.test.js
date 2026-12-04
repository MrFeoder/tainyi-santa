import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, derange, generateGameId } from '../logic.js';

test('esc экранирует все пять опасных символов', () => {
  assert.equal(
    esc(`<img src=x onerror="alert('x')">&`),
    '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;'
  );
});

test('derange не назначает участнику его самого при 2 и 5 участниках', () => {
  for (const ids of [['a', 'b'], ['a', 'b', 'c', 'd', 'e']]) {
    for (let seed = 1; seed <= 100; seed++) {
      let state = seed;
      const random = () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
      };
      const result = derange(ids, random);
      assert.ok(result);
      result.forEach((target, i) => assert.notEqual(target, ids[i]));
    }
  }
});

test('derange возвращает null для менее чем двух участников', () => {
  assert.equal(derange([]), null);
  assert.equal(derange(['a']), null);
});

test('derange детерминирован при подставном random', () => {
  assert.deepEqual(
    derange(['a', 'b', 'c', 'd', 'e'], () => 0),
    ['b', 'c', 'd', 'e', 'a']
  );
});

test('generateGameId даёт 12 символов из разрешённого алфавита', () => {
  const id = generateGameId();
  assert.equal(id.length, 12);
  assert.match(id, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/);
});

test('generateGameId детерминирован при переданных байтах', () => {
  assert.equal(generateGameId(new Uint8Array(12)), 'AAAAAAAAAAAA');
});

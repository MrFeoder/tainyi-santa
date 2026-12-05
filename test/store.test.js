import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../store.js';

function createFake(uid = 'player-uid') {
  const docs = new Map();
  const subscriptions = [];
  const auth = {
    currentUser: { uid },
    async signInAnonymously() {
      auth.currentUser = { uid: 'player-uid' };
      return { user: auth.currentUser };
    },
    async signInWithEmailAndPassword() {
      auth.currentUser = { uid: 'org-uid' };
      return { user: auth.currentUser };
    },
    async signOut() {
      auth.currentUser = null;
    },
  };
  const fs = {
    collection: (db, path) => ({ kind: 'collection', path }),
    doc: (db, path, id) => ({ kind: 'doc', path: `${path}/${id}`, id }),
    setDoc: async (ref, data) => { docs.set(ref.path, { ...data }); },
    getDoc: async (ref) => ({
      exists: () => docs.has(ref.path),
      data: () => docs.get(ref.path),
    }),
    updateDoc: async (ref, data) => {
      docs.set(ref.path, { ...docs.get(ref.path), ...data });
    },
    deleteDoc: async (ref) => { docs.delete(ref.path); },
    getDocs: async (ref) => ({
      docs: [...docs.entries()]
        .filter(([path]) => path.startsWith(`${ref.path}/`))
        .map(([path, data]) => ({ id: path.slice(ref.path.length + 1), data: () => ({ ...data }) })),
    }),
    onSnapshot: (ref, callback) => {
      subscriptions.push({ ref, callback });
      return () => {};
    },
    writeBatch: () => {
      const ops = [];
      return {
        set: (ref, data) => ops.push(['set', ref, { ...data }]),
        delete: (ref) => ops.push(['delete', ref]),
        commit: async () => {
          for (const [kind, ref, data] of ops) {
            if (kind === 'set') docs.set(ref.path, data);
            else docs.delete(ref.path);
          }
        },
      };
    },
    serverTimestamp: () => 'NOW',
  };
  return { docs, fs, auth, subscriptions };
}

const GAME = 'GAME00000001';

test('createGame пишет organizerUid создателя и возвращает gameId', async () => {
  const { docs, fs, auth } = createFake('org-uid');
  const store = createStore(fs, {}, auth, () => GAME);
  const id = await store.createGame({ title: 'Тайный 5м', giftAmount: '1 000 ₽' });
  assert.equal(id, GAME);
  assert.equal(docs.get(`games/${GAME}`).organizerUid, 'org-uid');
  assert.equal(docs.get(`games/${GAME}`).drawn, false);
});

test('joinGame сохраняет только имя, вишлист и технические поля', async () => {
  const { docs, fs, auth } = createFake();
  const store = createStore(fs, {}, auth, () => GAME);
  await store.joinGame(GAME, { name: 'Маша', wish: 'кружка', phone: '+7999' });
  const player = docs.get(`games/${GAME}/players/player-uid`);
  assert.deepEqual(Object.keys(player).sort(), [
    'addedByOrganizer', 'joinedAt', 'name', 'wish',
  ].sort());
  assert.equal('phone' in player, false);
  assert.equal('contact' in player, false);
  assert.equal('address' in player, false);
});

test('runDraw записывает перестановку без самоприсвоения', async () => {
  const { docs, fs, auth } = createFake('org-uid');
  const store = createStore(fs, {}, auth, () => GAME);
  const ids = ['u1', 'u2', 'u3', 'u4', 'u5'];
  for (const id of ids) {
    docs.set(`games/${GAME}/players/${id}`, { name: id, wish: '', joinedAt: 'NOW', addedByOrganizer: false });
  }
  await store.runDraw(GAME);
  for (const id of ids) {
    const target = docs.get(`games/${GAME}/assignments/${id}`).targetUid;
    assert.notEqual(target, id);
    assert.ok(ids.includes(target));
  }
  assert.equal(docs.get(`games/${GAME}`).drawn, true);
});

test('resetGame очищает участников и пары и сбрасывает drawn', async () => {
  const { docs, fs, auth } = createFake('org-uid');
  const store = createStore(fs, {}, auth, () => GAME);
  docs.set(`games/${GAME}/players/u1`, { name: 'u1' });
  docs.set(`games/${GAME}/assignments/u1`, { targetUid: 'u2' });
  docs.set(`games/${GAME}`, { organizerUid: 'org-uid', drawn: true });
  await store.resetGame(GAME);
  assert.equal([...docs.keys()].some((k) => k.includes('/players/')), false);
  assert.equal([...docs.keys()].some((k) => k.includes('/assignments/')), false);
  assert.equal(docs.get(`games/${GAME}`).drawn, false);
});

test('игрок слушает только свою пару, организатор — всю коллекцию', () => {
  const { fs, auth, subscriptions } = createFake();
  const store = createStore(fs, {}, auth, () => GAME);

  store.watchGame(GAME, () => {}, false);
  assert.equal(subscriptions.some((s) =>
    s.ref.kind === 'collection' && s.ref.path === `games/${GAME}/assignments`), false);
  assert.equal(subscriptions.some((s) =>
    s.ref.path === `games/${GAME}/assignments/player-uid`), true);

  subscriptions.length = 0;
  store.watchGame(GAME, () => {}, true);
  assert.equal(subscriptions.some((s) =>
    s.ref.kind === 'collection' && s.ref.path === `games/${GAME}/assignments`), true);
});

test('signInOrganizer возвращает UID и не сохраняет пароль', async () => {
  const { fs, auth } = createFake();
  const store = createStore(fs, {}, auth, () => GAME);
  const uid = await store.signInOrganizer('org@example.com', 'super-secret-password');
  assert.equal(uid, 'org-uid');
  assert.equal(JSON.stringify(auth).includes('super-secret-password'), false);
});

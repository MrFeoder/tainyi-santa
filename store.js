import { derange, generateGameId } from './logic.js';

function snapshotToArray(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.docs)) return [];
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export function createStore(fs, db, auth, makeId = generateGameId) {
  const gameRef = (gameId) => fs.doc(db, 'games', gameId);
  const playerRef = (gameId, uid) => fs.doc(db, `games/${gameId}/players`, uid);
  const assignmentRef = (gameId, uid) => fs.doc(db, `games/${gameId}/assignments`, uid);
  const playersCol = (gameId) => fs.collection(db, `games/${gameId}/players`);
  const assignmentsCol = (gameId) => fs.collection(db, `games/${gameId}/assignments`);

  function getCurrentUid() {
    return auth.currentUser ? auth.currentUser.uid : null;
  }

  async function ensurePlayerSession() {
    if (getCurrentUid()) return getCurrentUid();
    const { user } = await auth.signInAnonymously();
    return user.uid;
  }

  async function signInOrganizer(email, password) {
    const { user } = await auth.signInWithEmailAndPassword(email, password);
    return user.uid;
  }

  async function signOut() {
    await auth.signOut();
  }

  async function createGame({ title, giftAmount }) {
    const gameId = makeId();
    await fs.setDoc(gameRef(gameId), {
      organizerUid: getCurrentUid(),
      title,
      giftAmount,
      drawn: false,
      createdAt: fs.serverTimestamp(),
    });
    return gameId;
  }

  function watchGame(gameId, onSnapshot, asOrganizer = false, onError = null) {
    let game = null;
    let players = [];
    let assignments = [];
    let closed = false;
    const emit = () => {
      if (!closed) onSnapshot({ game, players, assignments });
    };
    const unsubscribers = [
      fs.onSnapshot(gameRef(gameId), (snapshot) => {
        game = snapshot.exists() ? snapshot.data() : null;
        emit();
      }, onError),
      fs.onSnapshot(playersCol(gameId), (snapshot) => {
        players = snapshotToArray(snapshot);
        emit();
      }, onError),
      asOrganizer
        ? fs.onSnapshot(assignmentsCol(gameId), (snapshot) => {
          assignments = snapshotToArray(snapshot);
          emit();
        }, onError)
        : (getCurrentUid()
          ? fs.onSnapshot(assignmentRef(gameId, getCurrentUid()), (snapshot) => {
            assignments = snapshot.exists()
              ? [{ id: getCurrentUid(), ...snapshot.data() }]
              : [];
            emit();
          }, onError)
          : () => {}),
    ];
    return () => {
      closed = true;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }

  async function getGame(gameId) {
    const snapshot = await fs.getDoc(gameRef(gameId));
    return snapshot.exists() ? snapshot.data() : null;
  }

  async function joinGame(gameId, { name, wish }) {
    const uid = await ensurePlayerSession();
    await fs.setDoc(playerRef(gameId, uid), {
      name,
      wish,
      joinedAt: fs.serverTimestamp(),
      addedByOrganizer: false,
    });
  }

  async function updateMyPlayer(gameId, { name, wish }) {
    await fs.updateDoc(playerRef(gameId, getCurrentUid()), { name, wish });
  }

  async function addPlayerByOrganizer(gameId, { name, wish }) {
    const uid = `m_${makeId()}`;
    await fs.setDoc(playerRef(gameId, uid), {
      name,
      wish,
      joinedAt: fs.serverTimestamp(),
      addedByOrganizer: true,
    });
    const game = await getGame(gameId);
    if (game && game.drawn) await fs.updateDoc(gameRef(gameId), { drawn: false });
  }

  async function listPlayers(gameId) {
    return snapshotToArray(await fs.getDocs(playersCol(gameId)));
  }

  async function runDraw(gameId) {
    const players = await listPlayers(gameId);
    const ids = players.map((player) => player.id);
    const pairs = derange(ids);
    if (!pairs) return;
    const batch = fs.writeBatch(db);
    players.forEach((player, i) => {
      batch.set(assignmentRef(gameId, player.id), { targetUid: pairs[i] });
    });
    await batch.commit();
    await fs.updateDoc(gameRef(gameId), { drawn: true });
  }

  async function getMyAssignment(gameId) {
    const snapshot = await fs.getDoc(assignmentRef(gameId, getCurrentUid()));
    return snapshot.exists() ? snapshot.data() : null;
  }

  async function resetGame(gameId) {
    const batch = fs.writeBatch(db);
    for (const list of [playersCol(gameId), assignmentsCol(gameId)]) {
      const snapshot = await fs.getDocs(list);
      snapshot.docs.forEach((item) => batch.delete(fs.doc(db, list.path, item.id)));
    }
    await batch.commit();
    await fs.updateDoc(gameRef(gameId), { drawn: false });
  }

  return {
    getCurrentUid,
    ensurePlayerSession,
    signInOrganizer,
    signOut,
    createGame,
    watchGame,
    getGame,
    joinGame,
    updateMyPlayer,
    addPlayerByOrganizer,
    listPlayers,
    runDraw,
    getMyAssignment,
    resetGame,
  };
}

import { generateGameId } from './logic.js';
import { createStore } from './store.js';

export function handleDeepLink(search) {
  const gameId = new URLSearchParams(search).get('game');
  if (!gameId || !/^[A-Za-z0-9]{4,24}$/.test(gameId)) {
    return { gameId: null, error: 'Откройте ссылку-приглашение, которую пришлёт организатор.' };
  }
  return { gameId, error: null };
}

export function isCreateMode(search) {
  return !new URLSearchParams(search).get('game');
}

export function isMissingGame(state) {
  return state.game === null;
}

export function formatError(error) {
  const code = String((error && (error.code || error.message)) || '').toLowerCase();
  if (/permission-denied|unauthenticated/.test(code)) {
    return 'Недостаточно прав доступа для этого действия.';
  }
  if (/offline|network|unavailable/.test(code)) {
    return 'Нет соединения с интернетом. Проверьте сеть и попробуйте снова.';
  }
  if (/wrong-password|invalid-credential/.test(code)) {
    return 'Неверный пароль. Попробуйте ещё раз.';
  }
  if (/user-not-found/.test(code)) {
    return 'Организатор с таким email не найден.';
  }
  return 'Не удалось выполнить действие. Попробуйте ещё раз.';
}

function byId(id) {
  return document.getElementById(id);
}

function open(id) {
  byId(id).classList.add('open');
}

function closeAll() {
  document.querySelectorAll('.overlay').forEach((overlay) => overlay.classList.remove('open'));
}

async function start() {
  const { db, auth, fs, authReady } = await import('./firebase.js');
  await authReady;
  const store = createStore(fs, db, auth, generateGameId);
  const search = window.location.search;
  const createMode = isCreateMode(search);
  const link = handleDeepLink(search);
  const statusChip = byId('statusChip');
  const joinBtn = byId('joinBtn');

  if (createMode) {
    statusChip.textContent = 'Организатор: войдите, чтобы создать игру. Игрок: откройте ссылку-приглашение.';
    joinBtn.textContent = 'Создать игру';
    byId('organizerBtn').hidden = true;
  } else if (link.error) {
    statusChip.textContent = link.error;
    joinBtn.disabled = true;
    return;
  }

  const gameId = link.gameId;
  let state = { game: null, players: [], assignments: [] };
  if (!createMode) {
    try {
      await store.ensurePlayerSession();
    } catch (error) {
      statusChip.textContent = formatError(error);
      return;
    }
  }

  const isOrganizer = () => Boolean(state.game && store.getCurrentUid() === state.game.organizerUid);

  function myPlayer() {
    return state.players.find((player) => player.id === store.getCurrentUid()) || null;
  }

  function render(next) {
    state = next;
    if (isMissingGame(state)) {
      statusChip.textContent = 'Игра не найдена. Проверьте ссылку-приглашение.';
      joinBtn.disabled = true;
      byId('organizerBtn').hidden = true;
      return;
    }
    statusChip.textContent = state.game && state.game.drawn
      ? 'Жеребьёвка прошла'
      : 'Ожидается жеребьёвка';
    joinBtn.textContent = myPlayer()
      ? (state.game && state.game.drawn ? 'Узнать своего Санту' : 'Моя анкета')
      : 'Присоединиться к игре';
    byId('organizerBtn').hidden = !isOrganizer();

    const list = byId('participantList');
    list.innerHTML = state.players.length
      ? ''
      : '<li>Пока нет участников</li>';
    state.players.forEach((player) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = player.name + (state.game && state.game.drawn && state.assignments.find((a) => a.id === player.id)
        ? ' → ' + ((state.players.find((p) => p.id === state.assignments.find((a) => a.id === player.id).targetUid) || {}).name || '?')
        : '');
      const wish = document.createElement('span');
      wish.className = 'muted';
      wish.textContent = player.wish || 'без вишлиста';
      li.append(name, wish);
      list.appendChild(li);
    });

    const box = byId('cabinetContent');
    box.innerHTML = '';
    const me = myPlayer();
    if (!me) {
      const p = document.createElement('p');
      p.textContent = 'Ты ещё не присоединился к игре. Нажми «Присоединиться к игре» и заполни анкету.';
      box.appendChild(p);
      return;
    }
    const hello = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = me.name;
    hello.append(strong, document.createTextNode(' — ты в игре «Тайный 5м».'));
    box.appendChild(hello);

    const mine = document.createElement('p');
    mine.textContent = 'Твоя анкета: ' + (me.wish || 'без пожеланий');
    box.appendChild(mine);

    const assignment = state.assignments.find((a) => a.id === store.getCurrentUid());
    if (state.game && state.game.drawn && assignment) {
      const target = state.players.find((p) => p.id === assignment.targetUid);
      if (target) {
        const card = document.createElement('div');
        card.className = 'gift-card';
        const label = document.createElement('div');
        label.className = 'label';
        label.textContent = 'Твой тайный подопечный';
        const name = document.createElement('div');
        name.className = 'name';
        name.textContent = target.name;
        const wish = document.createElement('div');
        wish.className = 'wish';
        wish.textContent = target.wish ? 'Пожелания: ' + target.wish : 'Пожеланий пока нет';
        card.append(label, name, wish);
        box.appendChild(card);
      }
    } else {
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = 'Жеребьёвка ещё не проводилась. Организатор запустит её, когда все участники будут в игре.';
      box.appendChild(hint);
    }
  }

  let unsubscribeWatch = null;
  function subscribe() {
    if (unsubscribeWatch) unsubscribeWatch();
    unsubscribeWatch = store.watchGame(gameId, render, isOrganizer(), (error) => {
      statusChip.textContent = formatError(error);
    });
  }
  if (!createMode) subscribe();

  joinBtn.addEventListener('click', () => {
    if (createMode) {
      open('loginOverlay');
      return;
    }
    if (myPlayer()) {
      open('cabinetOverlay');
    } else {
      byId('joinName').value = '';
      byId('joinWish').value = '';
      byId('joinError').textContent = '';
      open('joinOverlay');
      byId('joinName').focus();
    }
  });

  byId('joinForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = byId('joinName').value.trim();
    if (!name) return;
    try {
      await store.joinGame(gameId, { name, wish: byId('joinWish').value.trim() });
      closeAll();
      open('cabinetOverlay');
    } catch (error) {
      byId('joinError').textContent = formatError(error);
    }
  });

  byId('changeFormBtn').addEventListener('click', () => {
    const me = myPlayer();
    byId('joinName').value = me ? me.name : '';
    byId('joinWish').value = me ? me.wish || '' : '';
    byId('joinError').textContent = '';
    closeAll();
    open('joinOverlay');
  });

  byId('loginBtn').addEventListener('click', () => open('loginOverlay'));
  byId('cabinetBtn').addEventListener('click', () => open('cabinetOverlay'));
  byId('organizerBtn').addEventListener('click', () => {
    if (isOrganizer()) open('organizerOverlay');
    else open('loginOverlay');
  });

  byId('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorBox = byId('loginError');
    errorBox.textContent = '';
    try {
      const uid = await store.signInOrganizer(byId('loginEmail').value, byId('loginPassword').value);
      if (createMode) {
        const newGameId = await store.createGame({ title: 'Тайный 5м', giftAmount: '1 000 ₽' });
        window.location.href = `${window.location.pathname}?game=${newGameId}`;
        return;
      }
      if (!state.game || uid !== state.game.organizerUid) {
        await store.signOut();
        errorBox.textContent = 'Это не аккаунт организатора этой игры.';
        return;
      }
      render(state);
      subscribe();
      closeAll();
      open('organizerOverlay');
    } catch (error) {
      errorBox.textContent = formatError(error);
    }
  });

  byId('addPlayerBtn').addEventListener('click', async () => {
    const name = byId('orgName').value.trim();
    if (!name) return;
    try {
      await store.addPlayerByOrganizer(gameId, { name, wish: byId('orgWish').value.trim() });
      byId('orgName').value = '';
      byId('orgWish').value = '';
      byId('organizerHint').textContent = 'Участник добавлен.';
    } catch (error) {
      byId('organizerHint').textContent = formatError(error);
    }
  });

  byId('drawBtn').addEventListener('click', async () => {
    try {
      await store.runDraw(gameId);
      byId('organizerHint').textContent = 'Готово! Каждый участник дарит другому.';
    } catch (error) {
      byId('organizerHint').textContent = formatError(error);
    }
  });

  byId('resetBtn').addEventListener('click', async () => {
    if (!window.confirm('Сбросить всех участников и результаты жеребьёвки?')) return;
    try {
      await store.resetGame(gameId);
      byId('organizerHint').textContent = 'Игра сброшена.';
    } catch (error) {
      byId('organizerHint').textContent = formatError(error);
    }
  });

  byId('copyLinkBtn').addEventListener('click', async () => {
    const link = `${window.location.origin}${window.location.pathname}?game=${gameId}`;
    try {
      await navigator.clipboard.writeText(link);
      byId('organizerHint').textContent = 'Ссылка скопирована.';
    } catch {
      byId('organizerHint').textContent = link;
    }
  });

  document.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      open(`${button.dataset.open}Overlay`);
    });
  });
  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', closeAll);
  });
  document.querySelectorAll('.overlay').forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeAll();
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAll();
  });
  byId('helpBtn').addEventListener('click', () => {
    byId('helpBubble').classList.toggle('open');
  });
}

if (typeof document !== 'undefined') {
  start().catch((error) => {
    byId('statusChip').textContent = formatError(error);
  });
}

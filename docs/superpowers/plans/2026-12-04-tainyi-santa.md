# Тайный Санта «Тайный 5м» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Превратить статический `index.html` «Тайного Санты» в рабочую игру с общим состоянием в Firebase, паролем на панели организатора и без персональных данных в базе, затем опубликовать её на GitHub Pages.

**Architecture:** Статический фронтенд на GitHub Pages (`mrfeoder.github.io/tainyi-santa/`) без своего сервера. Firebase Auth даёт анонимный вход игрокам и email/пароль организатору; Firestore хранит игры, анкеты и пары, а Security Rules — единственный авторизационный барьер. Контакты не сохраняются, `gameId` служит ссылкой-приглашением.

**Tech Stack:** ES modules, Firebase Web SDK 13.4.0 через `https://www.gstatic.com/firebasejs/13.4.0/...`, Node 24 (`node --test`), GitHub CLI 2.93.0, GitHub Pages, SVG, Inter (woff2).

**Spec:** `docs/superpowers/specs/2026-12-04-tainyi-santa-design.md`

## Global Constraints

- Рабочая папка: `C:\Users\Фёдор\tainyi-santa`. Файл `C:\Users\Фёдор\Downloads\index\index.html` не изменять.
- Репозиторий: `MrFeoder/tainyi-santa`, публичный, ветка `master`, GitHub Pages из корня.
- Firebase SDK версия ровно `13.4.0`, подключается через gstatic CDN ESM (без npm-зависимостей рантайма).
- Игроки входят анонимно; организатор — email/паролем Firebase Auth. Пароля и хеша в репозитории нет.
- Поля телефона/адреса удалены из интерфейса и не записываются в Firestore.
- `gameId`: 12 символов алфавита `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, генерируется через `crypto.getRandomValues`.
- Имена полей в Firestore ровно: `organizerUid`, `title`, `giftAmount`, `drawn`, `createdAt`, `name`, `wish`, `joinedAt`, `addedByOrganizer`, `targetUid`.
- Все тексты интерфейса — русские, сохранённые из исходного файла.
- Firebase config публичен по дизайну; секретом его не считать.

## Review Focus

1. Обычный игрок пытается провести жеребьёвку/сброс — должны запретить правила Firestore, а не только скрытые кнопки → тест правил в Task 4 + живая проверка в Task 6.
2. Игрок пытается изменить чужую анкету или прочитать чужую пару → правила Firestore должны запретить → тест правил в Task 4 + живая проверка в Task 6.
3. Строка `<img src=x onerror=...>` в имени или вишлисте → должна быть экранирована → тест `esc()` в Task 1.
4. Открытие сайта без `?game=` или с несуществующим `gameId` → понятное сообщение, не необработанное исключение → тест в Task 5.
5. Нет сети или неверный пароль организатора → понятное сообщение, без «тихого» перехода в чужую роль → тест в Task 5 и живая проверка в Task 6.

---

## File Structure

| Файл | Ответственность |
|---|---|
| `index.html` | Разметка и подключение модулей; без бизнес-логики |
| `styles.css` | Стили, перенесённые из исходного `<style>` |
| `logic.js` | Чистые функции без Firebase и DOM |
| `firebase-config.js` | Публичный конфиг Firebase |
| `firebase.js` | Инициализация SDK, экспорт `db`, `auth`, `fs` |
| `store.js` | Все операции с Firestore через фабрику `createStore` |
| `app.js` | DOM, события, роли, рендер окон |
| `firestore.rules` | Правила доступа |
| `images/*.svg`, `fonts/*.woff2` | Локальные ассеты |
| `package.json`, `test/*.test.js`, `README.md` | Тесты, зависимости, инструкция |

---

### Task 1: каркас проекта и чистая логика

**Files:**
- Create: `package.json`, `logic.js`, `test/logic.test.js`

**Interfaces:**
- Produces:
  - `esc(value) -> string` — экранирует `& < > " '`.
  - `derange(ids: string[], random?: () => number) -> string[] | null` — перестановка без неподвижных точек; `null` при `ids.length < 2`; 2000 попыток, затем поворот `ids.slice(1).concat(ids[0])`.
  - `generateGameId(bytes?: Uint8Array) -> string` — 12 символов алфавита `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.

- [ ] **Step 1: написать падающие тесты** в `test/logic.test.js` на `node:test`: `esc` заменяет все пять символов; `derange` для 2 и 5 участников не содержит `result[i] === ids[i]`; `derange([])` и `derange(['a'])` возвращают `null`; `derange` с подставным `random` детерминирован; `generateGameId` возвращает 12 символов из заданного алфавита.
- [ ] **Step 2: запустить** `npm test` — ожидаем FAIL с «не найден модуль/функция».
- [ ] **Step 3: реализовать** `package.json` (`"type":"module"`, `"test":"node --test"`) и `logic.js` с тремя экспортами выше; `derange` принимает инъекцию `random` для тестов.
- [ ] **Step 4: запустить** `npm test` — ожидаем PASS, 0 failures.
- [ ] **Step 5: коммит** `git add package.json logic.js test/logic.test.js && git commit -m "feat: add pure game logic and tests"`.

### Task 2: статическая оболочка и локальные ассеты

**Files:**
- Create: `index.html`, `styles.css`, `images/hero.svg`, `images/santa.svg`, `images/step1.svg`, `images/step2.svg`, `images/step3.svg`, `fonts/inter-cyrillic.woff2`, `fonts/inter-latin-ext.woff2`, `fonts/inter-latin.woff2`, `test/assets.test.js`
- Modify: нет (оригинал в Downloads не трогаем)

**Interfaces:**
- Consumes: из Task 1 — `logic.js` (пока не подключается).
- Produces: разметка с id `joinForm`, `joinName`, `joinWish`, `joinBtn`, `loginBtn`, `loginOverlay`, `loginEmail`, `loginPassword`, `organizerBtn`, `participantList`, `cabinetContent`, `statusChip`, `overlays`; ассеты по точным путям из spec.

- [ ] **Step 1: написать падающий тест** `test/assets.test.js`: читает `index.html`, находит все локальные `src="..."` и `url('...')`, проверяет, что каждый файл существует на диске; отдельно проверяет отсутствие подстрок `Телефон или адрес` и `formsubmit` в HTML.
- [ ] **Step 2: запустить** `npm test` — ожидаем FAIL (файлов нет).
- [ ] **Step 3: создать** `index.html` и `styles.css` на основе исходного файла, сохранив стиль, русские тексты, шапку, три карточки, нижнюю навигацию и оверлеи; добавить пятый оверлей `loginOverlay` с полями `loginEmail` и `loginPassword`; удалить поле контакта; подключить `<link rel="stylesheet" href="styles.css">` и `<script type="module" src="app.js"></script>`. Нарисовать пять SVG в палитре `#49BAF9`/`#F0F9FF`/`#1D1D1D` (Санта, олени, три шага). Скачать три woff2 Inter с Google Fonts, прописать `@font-face` с теми же `unicode-range`, что в исходнике.
- [ ] **Step 4: запустить** `npm test` — ожидаем PASS.
- [ ] **Step 5: коммит** `git add index.html styles.css images fonts test/assets.test.js && git commit -m "feat: add static shell and local assets"`.

### Task 3: Firebase config и слой данных

**Files:**
- Create: `firebase-config.js`, `firebase.js`, `store.js`, `test/store.test.js`

**Interfaces:**
- Consumes: из Task 1 — `generateGameId`, `derange`.
- Produces: `createStore(fs, db, auth, makeId)` с методами:
  - `getCurrentUid() -> string | null`
  - `ensurePlayerSession() -> Promise<string>` (анонимный вход)
  - `signInOrganizer(email, password) -> Promise<string>`
  - `signOut() -> Promise<void>`
  - `createGame({title, giftAmount}) -> Promise<string>` (gameId)
  - `watchGame(gameId, onSnapshot) -> () => void`
  - `getGame(gameId) -> Promise<object|null>`
  - `joinGame(gameId, {name, wish}) -> Promise<void>`
  - `updateMyPlayer(gameId, {name, wish}) -> Promise<void>`
  - `addPlayerByOrganizer(gameId, {name, wish}) -> Promise<void>`
  - `runDraw(gameId) -> Promise<void>`
  - `getMyAssignment(gameId) -> Promise<object|null>`
  - `resetGame(gameId) -> Promise<void>`
  - `listPlayers(gameId) -> Promise<object[]>`; `watchGame` отдаёт `{game, players, assignments}`.
  - `fs` — объект с реальными функциями modular SDK (`collection`, `doc`, `setDoc`, `getDoc`, `updateDoc`, `deleteDoc`, `onSnapshot`, `writeBatch`), подменяемый в тестах; `store.js` импортирует `derange` из `logic.js` напрямую, а `makeId` принимает как аргумент (по умолчанию `generateGameId`).

- [ ] **Step 1: написать падающие тесты** `test/store.test.js` с in-memory fake `fs`/`auth`/`makeId`: `createGame` пишет `organizerUid` равным UID создателя и возвращает фиксированный `gameId`; `joinGame` пишет документ `games/{id}/players/{uid}` только с `name`, `wish`, `joinedAt`, `addedByOrganizer` (и проверяет отсутствие ключей `phone`, `contact`, `address`); `runDraw` записывает в `assignments/{uid}` перестановку без самоприсвоения; `resetGame` очищает `players` и `assignments` и ставит `drawn=false`; `signInOrganizer` возвращает UID и не сохраняет пароль.
- [ ] **Step 2: запустить** `npm test` — ожидаем FAIL (модуль `store.js` отсутствует).
- [ ] **Step 3: реализовать** `firebase-config.js` (экспорт `firebaseConfig` с плейсхолдерами `YOUR_*` и комментарием, что значения публичны), `firebase.js` (импорт SDK 13.4.0, `initializeApp`, `getAuth`, `getFirestore`, экспорт `db`, `auth`, `fs`) и `store.js` с фабрикой `createStore` по интерфейсу выше. Все записи идут только через `fs`; логики авторизации внутри `store.js` нет — права проверяет Firestore.
- [ ] **Step 4: запустить** `npm test` — ожидаем PASS.
- [ ] **Step 5: коммит** `git add firebase-config.js firebase.js store.js test/store.test.js && git commit -m "feat: add Firebase store layer"`.

### Task 4: правила Firestore

**Files:**
- Create: `firestore.rules`, `test/rules.test.js`

**Interfaces:**
- Consumes: схема из Task 3 (`games/{gameId}/players/{uid}`, `assignments/{uid}`).
- Produces: файл правил, готовый к публикации в Firebase.

- [ ] **Step 1: написать падающий тест** `test/rules.test.js`: читает `firestore.rules` и проверяет наличие ключевых выражений — `request.auth != null`, сравнение `request.auth.uid == resource.data.organizerUid` для `games`, ограничение `players` на `uid == request.auth.uid` или организатора, чтение `assignments` только владельцем или организатором, запись `assignments` только организатором, `rules_version = '2'`. Тест также проверяет отсутствие `allow read, write: if true`.
- [ ] **Step 2: запустить** `npm test` — ожидаем FAIL (файла правил нет).
- [ ] **Step 3: написать** `firestore.rules` с функцией `isOrganizer(gameId)` через `get(/databases/$(database)/documents/games/$(gameId))`, прямым сравнением с `resource.data.organizerUid` для документа игры и правилами из Interfaces выше.
- [ ] **Step 4: запустить** `npm test` — ожидаем PASS. При наличии Java ≥11 и firebase-tools дополнительно выполнить `firebase emulators:exec --only firestore "npm test"`; при Java 1.8 (текущая машина) эмулятор пропустить и полагаться на живую проверку в Task 6.
- [ ] **Step 5: коммит** `git add firestore.rules test/rules.test.js && git commit -m "feat: add Firestore security rules"`.

### Task 5: интерфейс и роли

**Files:**
- Create: `app.js`, `test/app.test.js`

**Interfaces:**
- Consumes: из Task 1 — `esc`, `derange`, `generateGameId`; из Task 3 — `createStore`, `db`, `auth`, `fs`, `firebaseConfig`.
- Produces: `handleDeepLink(search: string) -> {gameId: string|null, error: string|null}` и `formatError(error: unknown) -> string` — чистые функции, экспортируемые из `app.js` для тестов; остальной код работы с DOM лежит в том же модуле.

- [ ] **Step 1: написать падающие тесты** `test/app.test.js`: `handleDeepLink('?game=ABC123')` возвращает `{gameId:'ABC123', error:null}`; `handleDeepLink('')` и `handleDeepLink('?game=')` возвращают `error` с понятным русским текстом; `formatError(new Error('permission-denied'))` возвращает русское сообщение безcallback-кода; `formatError(new Error('offline'))` возвращает сообщение о network.
- [ ] **Step 2: запустить** `npm test` — ожидаем FAIL (модуль `app.js` отсутствует).
- [ ] **Step 3: реализовать** `app.js`: инициализация store (с `makeId = generateGameId`), deep-link, анонимный вход игрока, вход организатора через оверлей `loginOverlay` из Task 2, скрытие `organizerBtn` для не-организатора, рендер кабинета и списка участников через `esc`/`textContent`, кнопки «Провести жеребьёвку», «Скопировать ссылку», «Сбросить» с `confirm()`, подписка `watchGame` на обновления, понятные ошибки через `formatError`.
- [ ] **Step 4: запустить** `npm test` — ожидаем PASS; дополнительно `node --check app.js` — ожидаем exit 0.
- [ ] **Step 5: коммит** `git add app.js index.html test/app.test.js && git commit -m "feat: wire UI to Firebase with organizer auth"`.

### Task 6: Firebase-проект, публикация и финальная проверка

**Files:**
- Modify: `firebase-config.js`, `README.md`

**Interfaces:**
- Consumes: всё из Tasks 1–5.

- [ ] **Step 1: создать Firebase-проект** через браузер с участием пользователя (Google-логин). Включить Authentication → Anonymous и Email/Password, создать Firestore в режиме production, скопировать config. Создать пользователя-организатора с email/паролем, которые вводит пользователь. Агент не обходит логин, 2FA и капчу.
- [ ] **Step 2: записать конфиг** в `firebase-config.js`, опубликовать `firestore.rules` через Firebase CLI или консоль, добавить в `README.md` точные шаги восстановления и адрес сайта. Закоммитить: `git commit -m "chore: configure Firebase project"`.
- [ ] **Step 3: проверить вживую** два разных браузера/профиля: присоединение к одной игре, одинаковый список участников, жеребьёвка organizer'ом, видимость своей пары, недоступность панели организатора игроку, отказ при попытке изменить чужую анкету (через консоль), сброс только организатором, отсутствие полей контакта в Firestore.
- [ ] **Step 4: опубликовать** `gh repo create MrFeoder/tainyi-santa --public --source=. --push`, включить Pages через `gh api repos/MrFeoder/tainyi-santa/pages -X POST -f 'source[branch]=master' -f 'source[path]=/'`, дождаться деплоя.
- [ ] **Step 5: финальная верификация**: `npm test` (0 failures), `git status` чист, `Invoke-WebRequest https://mrfeoder.github.io/tainyi-santa/` → HTTP 200 и заголовок `Strict-Transport-Security`. Только после этого объявить об успехе.

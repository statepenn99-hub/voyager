(function (global) {
  'use strict';

  const DEFAULT_STATES = {
    START: 'START',
    PLAYING: 'PLAYING',
    FAIL: 'FAIL',
    WIN: 'WIN',
    LEADERBOARD: 'LEADERBOARD'
  };

  const FIREBASE_SDK_URLS = [
    '/__/firebase/12.8.0/firebase-app-compat.js',
    '/__/firebase/12.8.0/firebase-auth-compat.js',
    '/__/firebase/12.8.0/firebase-firestore-compat.js',
    '/__/firebase/init.js'
  ];

  const SCORES_COLLECTION = 'scores';
  const TOP_LIMIT = 10;
  const OPEN_ENTER_GUARD_MS = 250;

  let firebaseInitPromise = null;
  let authPromise = null;
  let emulatorsConfigured = false;

  let currentScore = null;
  let canSubmitScore = false;
  let hasSubmitted = false;
  let isSubmitting = false;
  let submittedDocId = null;
  let openedAt = 0;

  let uiRefs = null;
  let keyListenerAttached = false;

  /**
   * Ensures window.Voyager exists and exposes showLeaderboard without
   * clobbering engine properties owned by game.js.
   */
  function attachGlobalBridge() {
    global.Voyager = global.Voyager || {};
    if (!global.Voyager.STATES) {
      global.Voyager.STATES = Object.assign({}, DEFAULT_STATES);
    }
    global.Voyager.showLeaderboard = showLeaderboard;
  }

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      const existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded === 'true') {
          resolve();
          return;
        }
        existing.addEventListener('load', function () {
          existing.dataset.loaded = 'true';
          resolve();
        }, { once: true });
        existing.addEventListener('error', function () {
          reject(new Error('Failed to load ' + src));
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.addEventListener('load', function () {
        script.dataset.loaded = 'true';
        resolve();
      }, { once: true });
      script.addEventListener('error', function () {
        reject(new Error('Failed to load ' + src));
      }, { once: true });
      document.head.appendChild(script);
    });
  }

  function configureEmulatorsIfLocal(app) {
    if (emulatorsConfigured) {
      return;
    }
    emulatorsConfigured = true;

    const host = global.location && global.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return;
    }

    try {
      const auth = app.auth();
      if (typeof auth.useEmulator === 'function') {
        auth.useEmulator('http://' + host + ':9099');
      }
      const db = app.firestore();
      if (typeof db.useEmulator === 'function') {
        db.useEmulator(host, 8080);
      }
    } catch (err) {
      console.warn('[Voyager Leaderboard] Emulator configuration notice:', err);
    }
  }

  /**
   * Ensures Firebase App, Auth, and Firestore are loaded and initialized via
   * Firebase Hosting's reserved URLs.
   */
  function ensureFirebaseReady() {
    if (
      typeof global.firebase !== 'undefined' &&
      Array.isArray(global.firebase.apps) &&
      global.firebase.apps.length > 0 &&
      typeof global.firebase.app().firestore === 'function' &&
      typeof global.firebase.app().auth === 'function'
    ) {
      const app = global.firebase.app();
      configureEmulatorsIfLocal(app);
      return Promise.resolve(app);
    }

    if (firebaseInitPromise) {
      return firebaseInitPromise;
    }

    firebaseInitPromise = (async function () {
      if (typeof global.firebase === 'undefined') {
        for (let i = 0; i < FIREBASE_SDK_URLS.length; i += 1) {
          await loadScriptOnce(FIREBASE_SDK_URLS[i]);
        }
      } else if (!global.firebase.apps || global.firebase.apps.length === 0) {
        await loadScriptOnce('/__/firebase/init.js');
      }

      if (
        typeof global.firebase === 'undefined' ||
        !global.firebase.apps ||
        global.firebase.apps.length === 0
      ) {
        throw new Error('Firebase Hosting auto-initialization unavailable.');
      }

      const app = global.firebase.app();
      configureEmulatorsIfLocal(app);
      return app;
    })().catch(function (err) {
      firebaseInitPromise = null;
      throw err;
    });

    return firebaseInitPromise;
  }

  /**
   * Signs the player in anonymously if no currentUser exists.
   */
  async function ensureAuthenticated() {
    const app = await ensureFirebaseReady();
    const auth = app.auth();
    if (auth.currentUser) {
      return auth.currentUser;
    }

    if (!authPromise) {
      authPromise = auth.signInAnonymously()
        .then(function (credential) {
          return credential.user || auth.currentUser;
        })
        .catch(function (err) {
          authPromise = null;
          throw err;
        });
    }

    return authPromise;
  }

  function getDb() {
    return global.firebase.app().firestore();
  }

  function injectStyles() {
    if (document.getElementById('voyager-leaderboard-styles')) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'voyager-leaderboard-styles';
    style.textContent = [
      '#leaderboard-screen.voyager-lb-fallback-overlay {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: 1000;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  padding: 20px;',
      '  background: rgba(4, 7, 20, 0.88);',
      '  backdrop-filter: blur(6px);',
      '}',
      '#leaderboard-screen .lb-panel {',
      '  width: 100%;',
      '  max-width: 560px;',
      '  max-height: 90vh;',
      '  overflow-y: auto;',
      '  margin: 0 auto;',
      '  padding: 24px 22px;',
      '  background: linear-gradient(180deg, rgba(12, 18, 42, 0.96), rgba(6, 10, 26, 0.98));',
      '  border: 2px solid #00f3ff;',
      '  border-radius: 12px;',
      '  box-shadow: 0 0 28px rgba(0, 243, 255, 0.25), inset 0 0 18px rgba(0, 243, 255, 0.08);',
      '  color: #e8f4ff;',
      '  text-align: center;',
      '  box-sizing: border-box;',
      '}',
      '#leaderboard-screen .lb-title {',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: clamp(1rem, 3vw, 1.35rem);',
      '  line-height: 1.4;',
      '  color: #00f3ff;',
      '  text-shadow: 0 0 10px rgba(0, 243, 255, 0.6);',
      '  margin: 0 0 8px;',
      '}',
      '#leaderboard-screen .lb-subtitle {',
      '  font-family: "Courier New", monospace;',
      '  font-size: 0.92rem;',
      '  color: #9dc2e6;',
      '  letter-spacing: 0.08em;',
      '  margin: 0 0 16px;',
      '}',
      '#leaderboard-screen .lb-score-banner {',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: clamp(0.8rem, 2.5vw, 1rem);',
      '  color: #ffd700;',
      '  background: rgba(255, 215, 0, 0.08);',
      '  border: 1px solid rgba(255, 215, 0, 0.4);',
      '  border-radius: 8px;',
      '  padding: 10px 14px;',
      '  margin: 0 0 16px;',
      '}',
      '#leaderboard-screen .lb-form {',
      '  display: flex;',
      '  flex-wrap: wrap;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 10px;',
      '  margin: 0 0 14px;',
      '}',
      '#leaderboard-screen .lb-label {',
      '  width: 100%;',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: 0.68rem;',
      '  color: #b7dcff;',
      '  letter-spacing: 0.08em;',
      '}',
      '#leaderboard-screen .lb-input {',
      '  width: 132px;',
      '  padding: 10px 12px;',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: 1.1rem;',
      '  letter-spacing: 0.25em;',
      '  text-align: center;',
      '  text-transform: uppercase;',
      '  color: #ffffff;',
      '  background: rgba(3, 6, 18, 0.95);',
      '  border: 2px solid #00f3ff;',
      '  border-radius: 6px;',
      '  outline: none;',
      '}',
      '#leaderboard-screen .lb-input:focus {',
      '  border-color: #ffd700;',
      '  box-shadow: 0 0 12px rgba(255, 215, 0, 0.45);',
      '}',
      '#leaderboard-screen .lb-btn {',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: 0.72rem;',
      '  padding: 12px 16px;',
      '  border-radius: 6px;',
      '  border: 2px solid #00f3ff;',
      '  background: rgba(0, 243, 255, 0.16);',
      '  color: #00f3ff;',
      '  cursor: pointer;',
      '  transition: background-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;',
      '}',
      '#leaderboard-screen .lb-btn:hover:not(:disabled) {',
      '  background: #00f3ff;',
      '  color: #040714;',
      '  box-shadow: 0 0 14px rgba(0, 243, 255, 0.65);',
      '  transform: translateY(-1px);',
      '}',
      '#leaderboard-screen .lb-btn:disabled {',
      '  opacity: 0.5;',
      '  cursor: not-allowed;',
      '}',
      '#leaderboard-screen .lb-btn-restart {',
      '  border-color: #ffd700;',
      '  background: rgba(255, 215, 0, 0.14);',
      '  color: #ffd700;',
      '}',
      '#leaderboard-screen .lb-btn-restart:hover:not(:disabled) {',
      '  background: #ffd700;',
      '  color: #040714;',
      '  box-shadow: 0 0 14px rgba(255, 215, 0, 0.65);',
      '}',
      '#leaderboard-screen .lb-status {',
      '  min-height: 1.3em;',
      '  font-family: "Courier New", monospace;',
      '  font-size: 0.9rem;',
      '  font-weight: bold;',
      '  color: #7ee8fa;',
      '  margin: 0 0 14px;',
      '}',
      '#leaderboard-screen .lb-status.is-error {',
      '  color: #ff6b8b;',
      '}',
      '#leaderboard-screen .lb-status.is-success {',
      '  color: #5cff9d;',
      '}',
      '#leaderboard-screen .lb-table-wrap {',
      '  width: 100%;',
      '  margin: 0 0 18px;',
      '  border: 1px solid rgba(0, 243, 255, 0.28);',
      '  border-radius: 8px;',
      '  background: rgba(2, 5, 16, 0.72);',
      '  overflow: hidden;',
      '}',
      '#leaderboard-screen .lb-table {',
      '  width: 100%;',
      '  border-collapse: collapse;',
      '  font-family: "Courier New", monospace;',
      '  font-size: 0.95rem;',
      '}',
      '#leaderboard-screen .lb-table th {',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: 0.62rem;',
      '  color: #8ab4d8;',
      '  padding: 10px 12px;',
      '  border-bottom: 1px solid rgba(0, 243, 255, 0.25);',
      '  text-align: center;',
      '}',
      '#leaderboard-screen .lb-table td {',
      '  padding: 8px 12px;',
      '  border-bottom: 1px solid rgba(255, 255, 255, 0.06);',
      '  text-align: center;',
      '}',
      '#leaderboard-screen .lb-table tr:last-child td {',
      '  border-bottom: none;',
      '}',
      '#leaderboard-screen .lb-table tr.rank-1 td { color: #ffd700; font-weight: bold; }',
      '#leaderboard-screen .lb-table tr.rank-2 td { color: #e2e8f0; font-weight: bold; }',
      '#leaderboard-screen .lb-table tr.rank-3 td { color: #f0a868; font-weight: bold; }',
      '#leaderboard-screen .lb-table tr.is-current-entry {',
      '  background: rgba(0, 243, 255, 0.16);',
      '}',
      '#leaderboard-screen .lb-empty {',
      '  padding: 18px 12px;',
      '  font-family: "Courier New", monospace;',
      '  color: #9dc2e6;',
      '  font-size: 0.92rem;',
      '}',
      '#leaderboard-screen .lb-footer {',
      '  display: flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '  gap: 10px;',
      '}',
      '#leaderboard-screen .lb-restart-hint {',
      '  font-family: "Press Start 2P", "Courier New", monospace;',
      '  font-size: 0.64rem;',
      '  line-height: 1.5;',
      '  color: #b7dcff;',
      '  margin: 0;',
      '}',
      '#leaderboard-screen .lb-hidden {',
      '  display: none !important;',
      '}'
    ].join('\n');

    document.head.appendChild(style);
  }

  function showOverlay(el) {
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.add('active');
    el.hidden = false;
    el.removeAttribute('aria-hidden');
    el.style.display = '';
    if (global.getComputedStyle(el).position === 'static') {
      el.classList.add('voyager-lb-fallback-overlay');
    }
    if (global.getComputedStyle(el).display === 'none') {
      el.style.display = 'flex';
    }
  }

  function hideOverlay(el) {
    if (!el) return;
    el.classList.add('hidden');
    el.classList.remove('active');
    el.style.display = '';
    if (global.getComputedStyle(el).display !== 'none') {
      el.style.display = 'none';
    }
    el.setAttribute('aria-hidden', 'true');
  }

  function hideNonLeaderboardOverlays() {
    ['start-screen', 'fail-screen', 'win-screen'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) {
        hideOverlay(el);
      }
    });
  }

  function ensureLeaderboardUI() {
    injectStyles();

    let screen = document.getElementById('leaderboard-screen');
    if (!screen) {
      screen = document.createElement('div');
      screen.id = 'leaderboard-screen';
      screen.className = 'overlay hidden';
      document.body.appendChild(screen);
    }

    if (uiRefs && uiRefs.screen === screen && screen.contains(uiRefs.panel)) {
      return uiRefs;
    }

    screen.innerHTML = '';

    const panel = document.createElement('div');
    panel.className = 'lb-panel';

    const title = document.createElement('h2');
    title.className = 'lb-title';
    title.textContent = 'GALACTIC LEADERBOARD';

    const subtitle = document.createElement('p');
    subtitle.className = 'lb-subtitle';
    subtitle.textContent = 'ZARGABORG HALL OF EXPLORERS';

    const scoreBanner = document.createElement('div');
    scoreBanner.className = 'lb-score-banner lb-hidden';

    const form = document.createElement('form');
    form.className = 'lb-form lb-hidden';
    form.setAttribute('novalidate', 'novalidate');

    const label = document.createElement('label');
    label.className = 'lb-label';
    label.setAttribute('for', 'lb-initials-input');
    label.textContent = 'ENTER 3-LETTER INITIALS';

    const input = document.createElement('input');
    input.id = 'lb-initials-input';
    input.className = 'lb-input';
    input.type = 'text';
    input.maxLength = 3;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = 'AAA';
    input.setAttribute('aria-label', '3-letter initials');

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'lb-btn';
    submitBtn.textContent = 'SAVE SCORE';

    form.appendChild(label);
    form.appendChild(input);
    form.appendChild(submitBtn);

    const status = document.createElement('p');
    status.className = 'lb-status';
    status.setAttribute('aria-live', 'polite');

    const tableWrap = document.createElement('div');
    tableWrap.className = 'lb-table-wrap';

    const table = document.createElement('table');
    table.className = 'lb-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['RANK', 'PILOT', 'SCORE'].forEach(function (heading) {
      const th = document.createElement('th');
      th.textContent = heading;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement('tbody');
    table.appendChild(thead);
    table.appendChild(tbody);
    tableWrap.appendChild(table);

    const footer = document.createElement('div');
    footer.className = 'lb-footer';

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'lb-btn lb-btn-restart';
    restartBtn.textContent = 'PLAY AGAIN';

    const restartHint = document.createElement('p');
    restartHint.className = 'lb-restart-hint';
    restartHint.textContent = 'PRESS [ENTER] TO RESTART MISSION';

    footer.appendChild(restartBtn);
    footer.appendChild(restartHint);

    panel.appendChild(title);
    panel.appendChild(subtitle);
    panel.appendChild(scoreBanner);
    panel.appendChild(form);
    panel.appendChild(status);
    panel.appendChild(tableWrap);
    panel.appendChild(footer);
    screen.appendChild(panel);

    input.addEventListener('input', function () {
      const sanitized = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
      if (input.value !== sanitized) {
        input.value = sanitized;
      }
      if (status.classList.contains('is-error') && sanitized.length === 3) {
        setStatus('', '');
      }
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      handleScoreSubmit();
    });

    restartBtn.addEventListener('click', function () {
      restartGame();
    });

    uiRefs = {
      screen: screen,
      panel: panel,
      scoreBanner: scoreBanner,
      form: form,
      input: input,
      submitBtn: submitBtn,
      status: status,
      tbody: tbody,
      restartBtn: restartBtn
    };

    attachKeyListener();
    return uiRefs;
  }

  function setStatus(message, tone) {
    if (!uiRefs) return;
    uiRefs.status.textContent = message || '';
    uiRefs.status.classList.remove('is-error', 'is-success');
    if (tone === 'error') {
      uiRefs.status.classList.add('is-error');
    } else if (tone === 'success') {
      uiRefs.status.classList.add('is-success');
    }
  }

  function renderScores(entries) {
    if (!uiRefs) return;
    const tbody = uiRefs.tbody;
    tbody.innerHTML = '';

    if (!entries || entries.length === 0) {
      const emptyRow = document.createElement('tr');
      const emptyCell = document.createElement('td');
      emptyCell.colSpan = 3;
      emptyCell.className = 'lb-empty';
      emptyCell.textContent = 'NO RECORDS YET. BE THE FIRST EXPLORER!';
      emptyRow.appendChild(emptyCell);
      tbody.appendChild(emptyRow);
      return;
    }

    entries.forEach(function (entry, index) {
      const rank = index + 1;
      const tr = document.createElement('tr');
      if (rank <= 3) {
        tr.classList.add('rank-' + rank);
      }
      if (submittedDocId && entry.id === submittedDocId) {
        tr.classList.add('is-current-entry');
      }

      const rankTd = document.createElement('td');
      rankTd.textContent = '#' + rank;

      const nameTd = document.createElement('td');
      const rawName = typeof entry.name === 'string' ? entry.name.toUpperCase().slice(0, 3) : '---';
      nameTd.textContent = rawName || '---';

      const scoreTd = document.createElement('td');
      const numericScore = Number.isFinite(Number(entry.score)) ? Math.round(Number(entry.score)) : 0;
      scoreTd.textContent = String(numericScore);

      tr.appendChild(rankTd);
      tr.appendChild(nameTd);
      tr.appendChild(scoreTd);
      tbody.appendChild(tr);
    });
  }

  async function fetchTopScores() {
    if (!hasSubmitted) {
      setStatus('SYNCING GALACTIC RECORDS...', '');
    }
    try {
      await ensureAuthenticated();
      const db = getDb();
      const snapshot = await db
        .collection(SCORES_COLLECTION)
        .orderBy('score', 'desc')
        .limit(TOP_LIMIT)
        .get();

      const entries = [];
      snapshot.forEach(function (doc) {
        const data = doc.data() || {};
        entries.push({
          id: doc.id,
          name: data.name,
          score: data.score
        });
      });

      renderScores(entries);
      if (!hasSubmitted) {
        setStatus('', '');
      }
    } catch (err) {
      console.error('[Voyager Leaderboard] Failed to fetch scores:', err);
      if (uiRefs) {
        uiRefs.tbody.innerHTML = '';
      }
      setStatus('COMMS OFFLINE: UNABLE TO LOAD SCORES.', 'error');
    }
  }

  async function handleScoreSubmit() {
    if (!uiRefs || !canSubmitScore || hasSubmitted || isSubmitting) {
      return;
    }

    const cleanName = uiRefs.input.value.trim().toUpperCase().replace(/[^A-Z]/g, '');
    uiRefs.input.value = cleanName;

    if (!/^[A-Z]{3}$/.test(cleanName)) {
      setStatus('ENTER EXACTLY 3 LETTERS (A-Z).', 'error');
      uiRefs.input.focus();
      return;
    }

    isSubmitting = true;
    uiRefs.input.disabled = true;
    uiRefs.submitBtn.disabled = true;
    setStatus('TRANSMITTING SCORE...', '');

    try {
      const user = await ensureAuthenticated();
      const db = getDb();
      const payload = {
        name: cleanName,
        score: currentScore,
        timestamp: global.firebase.firestore.FieldValue.serverTimestamp(),
        uid: user ? user.uid : ''
      };

      const docRef = await db.collection(SCORES_COLLECTION).add(payload);
      submittedDocId = docRef.id;
      hasSubmitted = true;

      uiRefs.form.classList.add('lb-hidden');
      setStatus('MISSION RECORD LOGGED!', 'success');
      await fetchTopScores();
    } catch (err) {
      console.error('[Voyager Leaderboard] Failed to save score:', err);
      uiRefs.input.disabled = false;
      uiRefs.submitBtn.disabled = false;
      setStatus('TRANSMISSION FAILED. TRY AGAIN.', 'error');
    } finally {
      isSubmitting = false;
    }
  }

  function isLeaderboardVisible() {
    if (!uiRefs || !uiRefs.screen) return false;
    const screen = uiRefs.screen;
    if (screen.classList.contains('hidden')) return false;
    return global.getComputedStyle(screen).display !== 'none';
  }

  function restartGame() {
    if (uiRefs && uiRefs.screen) {
      hideOverlay(uiRefs.screen);
    }
    if (global.Voyager && typeof global.Voyager.resetGame === 'function') {
      global.Voyager.resetGame();
    } else {
      console.warn('[Voyager Leaderboard] window.Voyager.resetGame() is not defined.');
    }
  }

  function attachKeyListener() {
    if (keyListenerAttached) return;
    keyListenerAttached = true;

    global.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' || event.repeat) {
        return;
      }
      if (!isLeaderboardVisible()) {
        return;
      }
      if (performance.now() - openedAt < OPEN_ENTER_GUARD_MS) {
        return;
      }

      const active = document.activeElement;
      if (uiRefs) {
        if (active === uiRefs.restartBtn) {
          return;
        }
        if (
          !hasSubmitted &&
          canSubmitScore &&
          (active === uiRefs.input || active === uiRefs.submitBtn)
        ) {
          return;
        }
      }

      event.preventDefault();
      restartGame();
    });
  }

  /**
   * Public Global Bridge entry point invoked by game.js after mission completion.
   * @param {number} score - Player's integer score.
   */
  function showLeaderboard(score) {
    attachGlobalBridge();
    const refs = ensureLeaderboardUI();

    openedAt = performance.now();
    hasSubmitted = false;
    isSubmitting = false;
    submittedDocId = null;

    const numeric = Number(score);
    if (score !== undefined && score !== null && Number.isFinite(numeric)) {
      currentScore = Math.max(0, Math.round(numeric));
      canSubmitScore = true;
      refs.scoreBanner.textContent = 'FINAL SCORE: ' + currentScore;
      refs.scoreBanner.classList.remove('lb-hidden');
      refs.form.classList.remove('lb-hidden');
      refs.input.disabled = false;
      refs.submitBtn.disabled = false;
      refs.input.value = '';
    } else {
      currentScore = null;
      canSubmitScore = false;
      refs.scoreBanner.classList.add('lb-hidden');
      refs.form.classList.add('lb-hidden');
    }

    if (global.Voyager.STATES && global.Voyager.STATES.LEADERBOARD) {
      global.Voyager.state = global.Voyager.STATES.LEADERBOARD;
    } else {
      global.Voyager.state = 'LEADERBOARD';
    }

    hideNonLeaderboardOverlays();
    showOverlay(refs.screen);
    refs.tbody.innerHTML = '';
    fetchTopScores();

    if (canSubmitScore) {
      global.setTimeout(function () {
        if (isLeaderboardVisible() && !hasSubmitted && !refs.input.disabled) {
          refs.input.focus();
        }
      }, 60);
    }
  }

  attachGlobalBridge();

  document.addEventListener('DOMContentLoaded', function () {
    attachGlobalBridge();
    ensureAuthenticated().catch(function (err) {
      console.warn('[Voyager Leaderboard] Deferred anonymous auth notice:', err);
    });
  });
})(window);

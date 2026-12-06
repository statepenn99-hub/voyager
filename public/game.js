(() => {
  'use strict';

  const STATES = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    FAIL: 'FAIL',
    WIN: 'WIN',
    LEADERBOARD: 'LEADERBOARD',
  });

  // Gameplay constants ("8-Way Direct" physics)
  const BASE_SPEED = 2.5;
  const BOOST_MULTIPLIER = 2;
  const BRAKE_MULTIPLIER = 0.5;
  const STAR_CONNECT_RADIUS = 24;
  const MOBILE_SPEED_MULTIPLIER = 0.5;
  const MOBILE_TARGET_SCALE = 1.15;
  const MOBILE_MEDIA_QUERY =
    '(max-width: 900px), (hover: none) and (pointer: coarse), (max-width: 1024px) and (max-height: 520px) and (orientation: landscape)';
  const SHIP_MARGIN_X = 24;
  const SHIP_TOP_MARGIN = 92;
  const SHIP_BOTTOM_MARGIN = 24;
  const LEVEL_TRANSITION_MS = 850;

  // 12 Zodiac Constellations (Aries through Pisces)
  // Time limits scale smoothly from 37s (Aries) down to 15s (Pisces).
  const CONSTELLATIONS = [
    {
      name: 'Aries',
      timeLimit: 37,
      stars: [
        { x: 210, y: 275 },
        { x: 420, y: 250 },
        { x: 560, y: 310 },
        { x: 605, y: 395 },
      ],
    },
    {
      name: 'Taurus',
      timeLimit: 35,
      stars: [
        { x: 185, y: 195 },
        { x: 345, y: 285 },
        { x: 445, y: 340 },
        { x: 370, y: 405 },
        { x: 195, y: 455 },
        { x: 560, y: 335 },
        { x: 660, y: 255 },
      ],
    },
    {
      name: 'Gemini',
      timeLimit: 33,
      stars: [
        { x: 260, y: 165 },
        { x: 315, y: 265 },
        { x: 295, y: 385 },
        { x: 245, y: 505 },
        { x: 465, y: 510 },
        { x: 525, y: 390 },
        { x: 545, y: 270 },
        { x: 505, y: 170 },
      ],
    },
    {
      name: 'Cancer',
      timeLimit: 31,
      stars: [
        { x: 230, y: 465 },
        { x: 385, y: 350 },
        { x: 425, y: 165 },
        { x: 460, y: 345 },
        { x: 615, y: 460 },
      ],
    },
    {
      name: 'Leo',
      timeLimit: 29,
      stars: [
        { x: 275, y: 205 },
        { x: 350, y: 155 },
        { x: 405, y: 205 },
        { x: 370, y: 280 },
        { x: 290, y: 345 },
        { x: 345, y: 425 },
        { x: 565, y: 415 },
        { x: 645, y: 325 },
      ],
    },
    {
      name: 'Virgo',
      timeLimit: 27,
      stars: [
        { x: 170, y: 245 },
        { x: 295, y: 295 },
        { x: 415, y: 275 },
        { x: 525, y: 195 },
        { x: 645, y: 250 },
        { x: 545, y: 380 },
        { x: 415, y: 455 },
        { x: 265, y: 475 },
      ],
    },
    {
      name: 'Libra',
      timeLimit: 25,
      stars: [
        { x: 235, y: 445 },
        { x: 300, y: 315 },
        { x: 430, y: 175 },
        { x: 565, y: 285 },
        { x: 430, y: 380 },
        { x: 575, y: 485 },
      ],
    },
    {
      name: 'Scorpio',
      timeLimit: 23,
      stars: [
        { x: 215, y: 185 },
        { x: 265, y: 245 },
        { x: 235, y: 320 },
        { x: 350, y: 265 },
        { x: 455, y: 305 },
        { x: 510, y: 395 },
        { x: 500, y: 490 },
        { x: 590, y: 515 },
        { x: 640, y: 455 },
      ],
    },
    {
      name: 'Sagittarius',
      timeLimit: 21,
      stars: [
        { x: 245, y: 355 },
        { x: 335, y: 275 },
        { x: 425, y: 185 },
        { x: 505, y: 275 },
        { x: 595, y: 335 },
        { x: 545, y: 445 },
        { x: 355, y: 455 },
        { x: 315, y: 365 },
      ],
    },
    {
      name: 'Capricorn',
      timeLimit: 19,
      stars: [
        { x: 180, y: 235 },
        { x: 325, y: 265 },
        { x: 485, y: 255 },
        { x: 650, y: 205 },
        { x: 580, y: 375 },
        { x: 440, y: 475 },
        { x: 275, y: 395 },
      ],
    },
    {
      name: 'Aquarius',
      timeLimit: 17,
      stars: [
        { x: 195, y: 235 },
        { x: 310, y: 195 },
        { x: 395, y: 265 },
        { x: 505, y: 225 },
        { x: 455, y: 335 },
        { x: 565, y: 375 },
        { x: 505, y: 465 },
        { x: 615, y: 505 },
      ],
    },
    {
      name: 'Pisces',
      timeLimit: 15,
      stars: [
        { x: 205, y: 205 },
        { x: 260, y: 285 },
        { x: 330, y: 375 },
        { x: 420, y: 485 },
        { x: 515, y: 425 },
        { x: 615, y: 375 },
        { x: 675, y: 315 },
        { x: 625, y: 240 },
        { x: 565, y: 300 },
      ],
    },
  ];

  // DOM References
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const startScreen = document.getElementById('start-screen');
  const failScreen = document.getElementById('fail-screen');
  const winScreen = document.getElementById('win-screen');
  const leaderboardScreen = document.getElementById('leaderboard-screen');
  const winScoreDisplay = document.getElementById('win-score-display');
  const startBtn = document.getElementById('start-btn');
  const retryBtn = document.getElementById('retry-btn');
  const continueBtn = document.getElementById('continue-btn');
  const touchDpad = document.getElementById('touch-dpad');
  const touchBoostBtn = document.getElementById('touch-boost-btn');
  const touchBrakeBtn = document.getElementById('touch-brake-btn');
  const dpadButtons = {
    up: touchDpad ? touchDpad.querySelector('[data-dir="up"]') : null,
    down: touchDpad ? touchDpad.querySelector('[data-dir="down"]') : null,
    left: touchDpad ? touchDpad.querySelector('[data-dir="left"]') : null,
    right: touchDpad ? touchDpad.querySelector('[data-dir="right"]') : null,
  };

  // Game State
  let gameState = STATES.START;
  let currentLevelIndex = 0;
  let nextStarIndex = 0;
  let timeRemaining = CONSTELLATIONS[0].timeLimit;
  let score = 0;
  let animationFrameId = null;
  let lastTimestamp = 0;
  let levelBannerTimerMs = 0;
  let lastLevelBonus = 0;

  const ship = {
    x: 420,
    y: 360,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
  };

  const keysDown = new Set();
  let shiftHeld = false;
  const touchInput = {
    up: false,
    down: false,
    left: false,
    right: false,
    boost: false,
    brake: false,
  };
  let dpadPointerId = null;
  const boostPointers = new Set();
  const brakePointers = new Set();
  let particles = [];
  const bgStars = createBackgroundStars(130);

  // Initialize shared global bridge window.Voyager
  window.Voyager = window.Voyager || {};
  window.Voyager.STATES = STATES;
  window.Voyager.state = gameState;
  window.Voyager.resetGame = resetGame;

  if (typeof window.Voyager.showLeaderboard !== 'function') {
    window.Voyager.showLeaderboard = function defaultShowLeaderboard() {
      setGameState(STATES.LEADERBOARD);
    };
  }

  function createBackgroundStars(count) {
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        radius: Math.random() * 1.6 + 0.5,
        alpha: Math.random() * 0.65 + 0.25,
        twinkleSpeed: Math.random() * 2.2 + 0.8,
        phase: Math.random() * Math.PI * 2,
        tint: i % 7 === 0 ? '#9be8ff' : i % 11 === 0 ? '#ffd9a8' : '#ffffff',
      });
    }
    return stars;
  }

  function setGameState(nextState) {
    gameState = nextState;
    window.Voyager.state = nextState;
    document.body.dataset.gameState = nextState;

    if (nextState !== STATES.PLAYING) {
      clearTouchInputs();
    }

    const screens = [
      [startScreen, nextState === STATES.START],
      [failScreen, nextState === STATES.FAIL],
      [winScreen, nextState === STATES.WIN],
      [leaderboardScreen, nextState === STATES.LEADERBOARD],
    ];
    screens.forEach(([el, visible]) => {
      if (!el) return;
      el.classList.toggle('hidden', !visible);
      el.style.display = '';
      if (visible) {
        el.removeAttribute('aria-hidden');
      } else {
        el.setAttribute('aria-hidden', 'true');
      }
    });

    if (nextState === STATES.WIN) {
      winScoreDisplay.textContent = `FINAL SCORE: ${score}`;
    }
  }

  function spawnShipForLevel(constellation) {
    const firstStar = constellation.stars[0];
    const secondStar = constellation.stars[1] || firstStar;

    // Position the ship a short flight away from Star 0 so Star 0 must be flown to
    const angleAway = Math.atan2(firstStar.y - secondStar.y, firstStar.x - secondStar.x);
    const spawnDist = 72;
    let sx = firstStar.x + Math.cos(angleAway) * spawnDist;
    let sy = firstStar.y + Math.sin(angleAway) * spawnDist;

    sx = clamp(sx, SHIP_MARGIN_X + 12, canvas.width - SHIP_MARGIN_X - 12);
    sy = clamp(sy, SHIP_TOP_MARGIN + 12, canvas.height - SHIP_BOTTOM_MARGIN - 12);

    // Ensure spawn isn't accidentally inside the star's collect radius
    if (Math.hypot(sx - firstStar.x, sy - firstStar.y) < getStarConnectRadius() + 20) {
      sx = clamp(firstStar.x - 75, SHIP_MARGIN_X + 12, canvas.width - SHIP_MARGIN_X - 12);
      sy = clamp(firstStar.y + 65, SHIP_TOP_MARGIN + 12, canvas.height - SHIP_BOTTOM_MARGIN - 12);
    }

    ship.x = sx;
    ship.y = sy;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = Math.atan2(firstStar.y - sy, firstStar.x - sx);
    ship.thrusting = false;
  }

  function loadLevel(index) {
    currentLevelIndex = index;
    const constellation = CONSTELLATIONS[currentLevelIndex];
    nextStarIndex = 0;
    timeRemaining = constellation.timeLimit;
    levelBannerTimerMs = 0;
    lastLevelBonus = 0;
    spawnShipForLevel(constellation);
  }

  function startNewRun() {
    score = 0;
    particles = [];
    keysDown.clear();
    shiftHeld = false;
    loadLevel(0);
    setGameState(STATES.PLAYING);
    startGameLoop();
  }

  function resetGame() {
    score = 0;
    particles = [];
    keysDown.clear();
    shiftHeld = false;
    currentLevelIndex = 0;
    loadLevel(0);
    setGameState(STATES.START);
    startGameLoop();
  }

  function triggerDeveloperWin() {
    const remainingLevels = CONSTELLATIONS.length - currentLevelIndex;
    const devBonus = remainingLevels * 1000 + 2500;
    score = Math.round(score + devBonus);
    levelBannerTimerMs = 0;
    keysDown.clear();
    shiftHeld = false;
    setGameState(STATES.WIN);
  }

  function stopGameLoop() {
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
  }

  function startGameLoop() {
    stopGameLoop();
    lastTimestamp = performance.now();
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function isMobileMode() {
    if (document.body.classList.contains('has-touch')) {
      return true;
    }
    return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_MEDIA_QUERY).matches;
  }

  function getTargetScale() {
    return isMobileMode() ? MOBILE_TARGET_SCALE : 1;
  }

  function getStarConnectRadius() {
    return STAR_CONNECT_RADIUS * getTargetScale();
  }

  function isBoostActive() {
    return shiftHeld || keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') || touchInput.boost;
  }

  function isBrakeActive() {
    return keysDown.has('KeyZ') || touchInput.brake;
  }

  function syncTouchButtonsUI() {
    Object.keys(dpadButtons).forEach((dir) => {
      const btn = dpadButtons[dir];
      if (btn) {
        btn.classList.toggle('is-active', Boolean(touchInput[dir]));
      }
    });
    if (touchBoostBtn) {
      touchBoostBtn.classList.toggle('is-active', touchInput.boost);
    }
    if (touchBrakeBtn) {
      touchBrakeBtn.classList.toggle('is-active', touchInput.brake);
    }
  }

  function clearTouchInputs() {
    dpadPointerId = null;
    boostPointers.clear();
    brakePointers.clear();
    touchInput.up = false;
    touchInput.down = false;
    touchInput.left = false;
    touchInput.right = false;
    touchInput.boost = false;
    touchInput.brake = false;
    syncTouchButtonsUI();
  }

  function updateDpadFromPoint(clientX, clientY) {
    if (!touchDpad) return;
    const rect = touchDpad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    touchInput.up = false;
    touchInput.down = false;
    touchInput.left = false;
    touchInput.right = false;

    if (dist >= 10) {
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg >= -22.5 && deg < 22.5) {
        touchInput.right = true;
      } else if (deg >= 22.5 && deg < 67.5) {
        touchInput.down = true;
        touchInput.right = true;
      } else if (deg >= 67.5 && deg < 112.5) {
        touchInput.down = true;
      } else if (deg >= 112.5 && deg < 157.5) {
        touchInput.down = true;
        touchInput.left = true;
      } else if (deg >= 157.5 || deg < -157.5) {
        touchInput.left = true;
      } else if (deg >= -157.5 && deg < -112.5) {
        touchInput.up = true;
        touchInput.left = true;
      } else if (deg >= -112.5 && deg < -67.5) {
        touchInput.up = true;
      } else if (deg >= -67.5 && deg < -22.5) {
        touchInput.up = true;
        touchInput.right = true;
      }
    }

    syncTouchButtonsUI();
  }

  function emitParticles(x, y, color, count, speedScale = 2.2) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (Math.random() * 0.8 + 0.35) * speedScale;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 1,
        decay: Math.random() * 0.025 + 0.02,
        size: Math.random() * 2.6 + 1.4,
        color,
      });
    }
  }

  function emitThrusterExhaust() {
    const boost = isBoostActive();
    const brake = isBrakeActive();
    const tailX = ship.x - Math.cos(ship.angle) * 14;
    const tailY = ship.y - Math.sin(ship.angle) * 14;
    const spread = (Math.random() - 0.5) * 0.45;
    const exhaustAngle = ship.angle + Math.PI + spread;
    const exhaustSpeed = boost ? 2.6 : brake ? 0.9 : 1.6;
    const color = boost ? '#ffd447' : brake ? '#6ec6ff' : '#00f0ff';

    particles.push({
      x: tailX,
      y: tailY,
      vx: Math.cos(exhaustAngle) * exhaustSpeed,
      vy: Math.sin(exhaustAngle) * exhaustSpeed,
      life: 0.85,
      decay: boost ? 0.045 : 0.055,
      size: boost ? 3.2 : 2.1,
      color,
    });
  }

  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function updatePlaying(dtSeconds) {
    const constellation = CONSTELLATIONS[currentLevelIndex];

    // During brief celebration after completing a constellation (levels 1-11)
    if (levelBannerTimerMs > 0) {
      levelBannerTimerMs -= dtSeconds * 1000;
      updateParticles();
      if (levelBannerTimerMs <= 0) {
        loadLevel(currentLevelIndex + 1);
      }
      return;
    }

    // Countdown timer
    timeRemaining -= dtSeconds;
    if (timeRemaining <= 0) {
      timeRemaining = 0;
      keysDown.clear();
      shiftHeld = false;
      setGameState(STATES.FAIL);
      return;
    }

    // 8-Way Direct ship physics (keyboard arrows + touch D-pad)
    let dx = 0;
    let dy = 0;
    if (keysDown.has('ArrowLeft') || touchInput.left) dx -= 1;
    if (keysDown.has('ArrowRight') || touchInput.right) dx += 1;
    if (keysDown.has('ArrowUp') || touchInput.up) dy -= 1;
    if (keysDown.has('ArrowDown') || touchInput.down) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const length = Math.hypot(dx, dy);
      const nx = dx / length;
      const ny = dy / length;

      let speed = BASE_SPEED;
      if (isMobileMode()) {
        speed *= MOBILE_SPEED_MULTIPLIER;
      }
      if (isBoostActive()) {
        speed *= BOOST_MULTIPLIER;
      }
      if (isBrakeActive()) {
        speed *= BRAKE_MULTIPLIER;
      }

      ship.vx = nx * speed;
      ship.vy = ny * speed;
      ship.x = clamp(ship.x + ship.vx, SHIP_MARGIN_X, canvas.width - SHIP_MARGIN_X);
      ship.y = clamp(ship.y + ship.vy, SHIP_TOP_MARGIN, canvas.height - SHIP_BOTTOM_MARGIN);
      ship.angle = Math.atan2(ny, nx);
      ship.thrusting = true;

      emitThrusterExhaust();
    } else {
      ship.vx = 0;
      ship.vy = 0;
      ship.thrusting = false;
    }

    // Check target star connection
    const targetStar = constellation.stars[nextStarIndex];
    if (targetStar) {
      const dist = Math.hypot(ship.x - targetStar.x, ship.y - targetStar.y);
      if (dist <= getStarConnectRadius()) {
        emitParticles(targetStar.x, targetStar.y, '#00f0ff', 16, 2.8);
        emitParticles(targetStar.x, targetStar.y, '#ffd447', 8, 2.0);
        score += 100;
        nextStarIndex += 1;

        if (nextStarIndex >= constellation.stars.length) {
          const timeBonus = Math.round(timeRemaining * 50) + 500;
          lastLevelBonus = timeBonus;
          score += timeBonus;

          if (currentLevelIndex >= CONSTELLATIONS.length - 1) {
            setGameState(STATES.WIN);
          } else {
            levelBannerTimerMs = LEVEL_TRANSITION_MS;
          }
        }
      }
    }

    updateParticles();
  }

  function renderBackground(nowSec) {
    // Deep space gradient
    const bgGrad = ctx.createRadialGradient(
      canvas.width * 0.5,
      canvas.height * 0.48,
      40,
      canvas.width * 0.5,
      canvas.height * 0.5,
      canvas.width * 0.72
    );
    bgGrad.addColorStop(0, '#0b1430');
    bgGrad.addColorStop(0.55, '#060a1b');
    bgGrad.addColorStop(1, '#02040b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle nebula accents
    ctx.save();
    const neb1 = ctx.createRadialGradient(180, 190, 10, 180, 190, 210);
    neb1.addColorStop(0, 'rgba(0, 240, 255, 0.06)');
    neb1.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const neb2 = ctx.createRadialGradient(670, 440, 10, 670, 440, 230);
    neb2.addColorStop(0, 'rgba(255, 46, 189, 0.06)');
    neb2.addColorStop(1, 'rgba(255, 46, 189, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    // Twinkling background starfield
    for (let i = 0; i < bgStars.length; i += 1) {
      const s = bgStars[i];
      const twinkle = 0.65 + 0.35 * Math.sin(nowSec * s.twinkleSpeed + s.phase);
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function renderConstellation(constellation, nowSec) {
    const stars = constellation.stars;

    // 1. Dotted guide lines for segments not yet fully connected
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 185, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    for (let i = 0; i < stars.length - 1; i += 1) {
      const connectedSegment = i < nextStarIndex - 1;
      if (!connectedSegment) {
        ctx.beginPath();
        ctx.moveTo(stars[i].x, stars[i].y);
        ctx.lineTo(stars[i + 1].x, stars[i + 1].y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Subtle guide tether from ship to the next star so navigation is effortless
    if (nextStarIndex < stars.length && levelBannerTimerMs <= 0) {
      const target = stars[nextStarIndex];
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 212, 71, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Solid neon lines between connected stars
    if (nextStarIndex >= 2) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(stars[0].x, stars[0].y);
      for (let i = 1; i < nextStarIndex; i += 1) {
        ctx.lineTo(stars[i].x, stars[i].y);
      }
      ctx.stroke();

      // Inner bright core
      ctx.strokeStyle = '#e0ffff';
      ctx.lineWidth = 1.4;
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Draw each star node
    for (let i = 0; i < stars.length; i += 1) {
      const star = stars[i];
      const isConnected = i < nextStarIndex;
      const isTarget = i === nextStarIndex && levelBannerTimerMs <= 0;

      ctx.save();
      if (isTarget) {
        const targetScale = getTargetScale();
        const pulse = 1 + 0.22 * Math.sin(nowSec * 6.5);
        const outerRadius = 18 * targetScale * pulse;

        // Pulsing beacon rings
        ctx.strokeStyle = '#ffd447';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#ffd447';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(star.x, star.y, outerRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating reticle brackets
        ctx.save();
        ctx.translate(star.x, star.y);
        ctx.rotate(nowSec * 1.8);
        ctx.strokeStyle = '#ff2ebd';
        ctx.lineWidth = 2;
        const r = 24 * targetScale;
        for (let q = 0; q < 4; q += 1) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.arc(0, 0, r, -0.35, 0.35);
          ctx.stroke();
        }
        ctx.restore();

        // Target star core
        ctx.fillStyle = '#fff3b0';
        ctx.shadowColor = '#ffd447';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(star.x, star.y, 7.5 * targetScale, 0, Math.PI * 2);
        ctx.fill();

        // Clear NEXT label
        ctx.shadowBlur = 0;
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.fillStyle = '#ffd447';
        ctx.textAlign = 'center';
        ctx.fillText('NEXT', star.x, star.y - Math.round(28 * targetScale));
      } else if (isConnected) {
        ctx.fillStyle = '#00f0ff';
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(star.x, star.y, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(star.x, star.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(210, 228, 255, 0.72)';
        ctx.shadowColor = 'rgba(150, 200, 255, 0.6)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(star.x, star.y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.font = '10px "Courier New", monospace';
        ctx.fillStyle = 'rgba(180, 205, 245, 0.7)';
        ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), star.x, star.y - 11);
      }
      ctx.restore();
    }
  }

  function renderParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderShip() {
    const boost = isBoostActive();
    const brake = isBrakeActive();

    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    // Thruster flame when moving
    if (ship.thrusting) {
      const flameLen = boost ? 20 + Math.random() * 7 : brake ? 8 + Math.random() * 3 : 13 + Math.random() * 5;
      ctx.fillStyle = boost ? '#ffd447' : brake ? '#6ec6ff' : '#00f0ff';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(-11, -4.5);
      ctx.lineTo(-11 - flameLen, 0);
      ctx.lineTo(-11, 4.5);
      ctx.closePath();
      ctx.fill();
    }

    // Spacecraft hull (facing +X at angle 0)
    ctx.shadowColor = boost ? '#ffd447' : '#00f0ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#e8f4ff';
    ctx.strokeStyle = boost ? '#ffd447' : '#00f0ff';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-11, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neon wing stripes
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ff2ebd';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(4, -2.5);
    ctx.moveTo(-8, 7);
    ctx.lineTo(4, 2.5);
    ctx.stroke();

    // Cockpit visor
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.ellipse(3, 0, 4.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderHud(constellation) {
    // Top translucent HUD bar
    ctx.save();
    ctx.fillStyle = 'rgba(5, 10, 26, 0.84)';
    ctx.fillRect(0, 0, canvas.width, 64);

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(canvas.width, 64);
    ctx.stroke();

    // Left: Level & Constellation Name
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = 'bold 12px "Press Start 2P", monospace';
    ctx.fillStyle = '#00f0ff';
    ctx.shadowColor = 'rgba(0, 240, 255, 0.55)';
    ctx.shadowBlur = 8;
    ctx.fillText(
      `LVL ${currentLevelIndex + 1}/12: ${constellation.name.toUpperCase()}`,
      20,
      24
    );

    ctx.shadowBlur = 0;
    ctx.font = '13px "Courier New", monospace';
    ctx.fillStyle = '#9eb0d6';
    const connectedDisplay = Math.min(nextStarIndex, constellation.stars.length);
    ctx.fillText(
      `STARS: ${connectedDisplay}/${constellation.stars.length}   SCORE: ${score}`,
      20,
      47
    );

    // Center-right: Speed modifier badge
    const boost = isBoostActive();
    const brake = isBrakeActive();
    if (boost || brake) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px "Press Start 2P", monospace';
      if (boost && !brake) {
        ctx.fillStyle = '#ffd447';
        ctx.fillText('BOOST 2X', canvas.width * 0.64, 33);
      } else if (brake && !boost) {
        ctx.fillStyle = '#6ec6ff';
        ctx.fillText('BRAKE 0.5X', canvas.width * 0.64, 33);
      }
    }

    // Right: Countdown Timer
    ctx.textAlign = 'right';
    ctx.font = 'bold 15px "Press Start 2P", monospace';
    if (timeRemaining <= 5) {
      ctx.fillStyle = '#ff4769';
      ctx.shadowColor = 'rgba(255, 71, 105, 0.7)';
      ctx.shadowBlur = 10;
    } else if (timeRemaining <= 10) {
      ctx.fillStyle = '#ffd447';
      ctx.shadowColor = 'rgba(255, 212, 71, 0.45)';
      ctx.shadowBlur = 8;
    } else {
      ctx.fillStyle = '#39ff88';
      ctx.shadowColor = 'rgba(57, 255, 136, 0.4)';
      ctx.shadowBlur = 8;
    }
    ctx.fillText(`${timeRemaining.toFixed(1)}s`, canvas.width - 20, 33);
    ctx.restore();

    // Brief celebration banner between levels
    if (levelBannerTimerMs > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 9, 24, 0.72)';
      ctx.fillRect(canvas.width / 2 - 220, canvas.height / 2 - 44, 440, 88);
      ctx.strokeStyle = '#39ff88';
      ctx.lineWidth = 2;
      ctx.strokeRect(canvas.width / 2 - 220, canvas.height / 2 - 44, 440, 88);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 15px "Press Start 2P", monospace';
      ctx.fillStyle = '#39ff88';
      ctx.shadowColor = '#39ff88';
      ctx.shadowBlur = 12;
      ctx.fillText(`${constellation.name.toUpperCase()} LINKED!`, canvas.width / 2, canvas.height / 2 - 12);

      ctx.shadowBlur = 0;
      ctx.font = '14px "Courier New", monospace';
      ctx.fillStyle = '#ffd447';
      ctx.fillText(`TIME BONUS +${lastLevelBonus}`, canvas.width / 2, canvas.height / 2 + 18);
      ctx.restore();
    }
  }

  function render(nowMs) {
    const nowSec = nowMs / 1000;
    renderBackground(nowSec);

    if (gameState === STATES.PLAYING) {
      const constellation = CONSTELLATIONS[currentLevelIndex];
      renderConstellation(constellation, nowSec);
      renderParticles();
      renderShip();
      renderHud(constellation);
    }
  }

  function gameLoop(timestamp) {
    const dtSeconds = Math.min((timestamp - lastTimestamp) / 1000, 0.1);
    lastTimestamp = timestamp;

    if (gameState === STATES.PLAYING) {
      updatePlaying(dtSeconds);
    }

    render(timestamp);

    if (gameState !== STATES.LEADERBOARD) {
      animationFrameId = requestAnimationFrame(gameLoop);
    } else {
      animationFrameId = null;
    }
  }

  function handleContinueToLeaderboard() {
    stopGameLoop();
    setGameState(STATES.LEADERBOARD);
    if (window.Voyager && typeof window.Voyager.showLeaderboard === 'function') {
      window.Voyager.showLeaderboard(score);
    }
  }

  // Event Listeners
  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    shiftHeld = e.shiftKey;
    keysDown.add(e.code);

    if (e.key === 'Enter' && !e.repeat) {
      const targetTag = e.target && e.target.tagName;
      if (targetTag !== 'BUTTON' && targetTag !== 'INPUT') {
        if (gameState === STATES.START || gameState === STATES.FAIL) {
          e.preventDefault();
          startNewRun();
          return;
        }
        if (gameState === STATES.WIN) {
          e.preventDefault();
          handleContinueToLeaderboard();
          return;
        }
      }
    }

    // Developer shortcut: Shift + D skips all levels and triggers WIN with a score
    if (
      gameState === STATES.PLAYING &&
      e.shiftKey &&
      (e.code === 'KeyD' || e.key === 'D' || e.key === 'd')
    ) {
      e.preventDefault();
      triggerDeveloperWin();
    }
  });

  window.addEventListener('keyup', (e) => {
    shiftHeld = e.shiftKey;
    keysDown.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keysDown.clear();
    shiftHeld = false;
    clearTouchInputs();
  });

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      document.body.classList.add('has-touch');
    }
  }, { passive: true });

  if (touchDpad) {
    touchDpad.addEventListener('pointerdown', (e) => {
      if (gameState !== STATES.PLAYING) return;
      e.preventDefault();
      dpadPointerId = e.pointerId;
      try {
        touchDpad.setPointerCapture(e.pointerId);
      } catch (_) {
        // Ignore if pointer capture isn't supported
      }
      updateDpadFromPoint(e.clientX, e.clientY);
    });

    touchDpad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== dpadPointerId || gameState !== STATES.PLAYING) return;
      e.preventDefault();
      updateDpadFromPoint(e.clientX, e.clientY);
    });

    const releaseDpadPointer = (e) => {
      if (e.pointerId !== dpadPointerId) return;
      dpadPointerId = null;
      touchInput.up = false;
      touchInput.down = false;
      touchInput.left = false;
      touchInput.right = false;
      syncTouchButtonsUI();
    };

    touchDpad.addEventListener('pointerup', releaseDpadPointer);
    touchDpad.addEventListener('pointercancel', releaseDpadPointer);
    touchDpad.addEventListener('lostpointercapture', releaseDpadPointer);
  }

  function bindHoldButton(btn, pointerSet, key) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      if (gameState !== STATES.PLAYING) return;
      e.preventDefault();
      pointerSet.add(e.pointerId);
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (_) {
        // Ignore if pointer capture isn't supported
      }
      touchInput[key] = true;
      syncTouchButtonsUI();
    });

    const release = (e) => {
      if (!pointerSet.has(e.pointerId)) return;
      pointerSet.delete(e.pointerId);
      touchInput[key] = pointerSet.size > 0;
      syncTouchButtonsUI();
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  bindHoldButton(touchBoostBtn, boostPointers, 'boost');
  bindHoldButton(touchBrakeBtn, brakePointers, 'brake');

  startBtn.addEventListener('click', startNewRun);
  retryBtn.addEventListener('click', startNewRun);
  continueBtn.addEventListener('click', handleContinueToLeaderboard);

  // Initialize Start Screen and Background Loop
  setGameState(STATES.START);
  startGameLoop();
})();

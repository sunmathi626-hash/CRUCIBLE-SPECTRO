const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const GAME_TITLE = "CRUCIBLE SPECTROSCOE G1298";

let lastTime = 0;
let elapsedTime = 0;
let gameScreen = "menu"; // "menu" | "howto" | "levels" | "playing" | "paused"

const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;

  if (e.code === "KeyM") {
    toggleMute();
    return;
  }

  if (e.code === "KeyH" && gameScreen === "playing") {
    useHint();
    return;
  }

  if (e.code === "Escape") {
    if (gameScreen === "playing") {
      gameScreen = "paused";
    } else if (gameScreen === "paused") {
      gameScreen = "playing";
    } else if (gameScreen === "howto" || gameScreen === "levels") {
      gameScreen = "menu";
    }
    return;
  }

  if (gameScreen !== "playing") return;
  if (e.code === "Digit1") rotateSpectroscopeRing(0);
  if (e.code === "Digit2") rotateSpectroscopeRing(1);
  if (e.code === "Digit3") rotateSpectroscopeRing(2);
  if (e.code === "Digit4") rotateSpectroscopeRing(3);
  if (e.code === "KeyQ") rotateCoupledGear(0);
  if (e.code === "KeyR") rotateCoupledGear(2);
  if (e.code === "KeyE") {
    if (isNearSpectroscope()) {
      spectroscope.active = !spectroscope.active;
      setPuzzleFeedback(
        spectroscope.active
          ? "Spectroscope active! Click rings/gears or press 1-3, then [Enter] to unlock."
          : "Stepped back from spectroscope.",
        "#38bdf8",
        2.2
      );
    } else {
      setPuzzleFeedback("Move closer to the central crucible and press [E] to interact.", "#facc15", 1.8);
    }
  }
  if (e.code === "Tab") {
    e.preventDefault();
    cycleElementPattern();
  }
  if (e.code === "Enter" || e.code === "Space") {
    e.preventDefault();
    if (puzzleState.gameOver) {
      resetAndStartLevel(puzzleState.level);
    } else if (puzzleState.completed && puzzleState.level === 1) {
      resetAndStartLevel(2);
    } else if (puzzleState.completed && puzzleState.level === 2) {
      puzzleState.score = 0;
      resetAndStartLevel(1);
    } else {
      attemptUnlockElement();
    }
  }
  // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
  // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

const elementPatterns = [
  {
    symbol: "Fe",
    name: "Iron",
    accent: "#f97316",
    lines: [
      { pos: 0.12, width: 2.5 },
      { pos: 0.24, width: 1.5 },
      { pos: 0.48, width: 3.0 },
      { pos: 0.67, width: 2.0 },
      { pos: 0.82, width: 2.5 },
    ],
  },
  {
    symbol: "Cu",
    name: "Copper",
    accent: "#22c55e",
    lines: [
      { pos: 0.18, width: 2.0 },
      { pos: 0.52, width: 3.5 },
      { pos: 0.58, width: 2.5 },
      { pos: 0.89, width: 2.0 },
    ],
  },
  {
    symbol: "Na",
    name: "Sodium",
    accent: "#eab308",
    lines: [
      { pos: 0.32, width: 3.0 },
      { pos: 0.35, width: 3.0 },
      { pos: 0.74, width: 1.5 },
    ],
  },
  {
    symbol: "Ti",
    name: "Titanium",
    accent: "#38bdf8",
    lines: [
      { pos: 0.09, width: 2.0 },
      { pos: 0.29, width: 2.5 },
      { pos: 0.43, width: 1.5 },
      { pos: 0.61, width: 2.0 },
      { pos: 0.76, width: 3.0 },
      { pos: 0.93, width: 2.0 },
    ],
  },
];

let activeElementIndex = 0;

const elementLocks = elementPatterns.map((el) => ({
  symbol: el.symbol,
  unlocked: false,
  feedback: null, // "correct" | "incorrect" | null
  feedbackTimer: 0,
}));

const puzzleState = {
  level: 1,
  score: 0,
  timer: 90,
  unlockedCount: 0,
  totalLocks: 2,
  completed: false,
  gameOver: false,
  feedbackMessage: "",
  feedbackColor: "#e2e8f0",
  feedbackTimer: 0,
};

function setPuzzleFeedback(message, color, duration = 2.0) {
  puzzleState.feedbackMessage = message;
  puzzleState.feedbackColor = color;
  puzzleState.feedbackTimer = duration;
}

// Web Audio API Sound Engine (Foundry Ambience & SFX)
let audioCtx = null;
let isMuted = false;
let ambienceStarted = false;
let ambienceGain = null;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (audioCtx && !ambienceStarted) {
    startFoundryAmbience();
  }
}

function startFoundryAmbience() {
  if (!audioCtx || ambienceStarted) return;
  ambienceStarted = true;
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  ambienceGain = audioCtx.createGain();
  osc.type = "sawtooth";
  osc.frequency.value = 55;
  filter.type = "lowpass";
  filter.frequency.value = 140;
  ambienceGain.gain.value = isMuted ? 0 : 0.04;
  osc.connect(filter);
  filter.connect(ambienceGain);
  ambienceGain.connect(audioCtx.destination);
  osc.start();
}

function toggleMute() {
  isMuted = !isMuted;
  if (ambienceGain && audioCtx) {
    ambienceGain.gain.setValueAtTime(isMuted ? 0 : 0.04, audioCtx.currentTime);
  }
}

function playTone(freq, duration, type = "sine", vol = 0.08) {
  if (isMuted) return;
  ensureAudio();
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playGearSound() {
  playTone(180, 0.08, "triangle", 0.09);
}

function playMatchSound() {
  playTone(523.25, 0.14, "sine", 0.1);
  setTimeout(() => playTone(659.25, 0.18, "sine", 0.1), 80);
}

function playErrorSound() {
  playTone(140, 0.18, "sawtooth", 0.07);
}

function playVictorySound() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    setTimeout(() => playTone(f, 0.22, "triangle", 0.1), i * 90);
  });
}

// Rising molten ember particles
const emberParticles = Array.from({ length: 28 }, () => ({
  x: Math.random() * GAME_WIDTH,
  y: 340 + Math.random() * 180,
  vy: 18 + Math.random() * 28,
  size: 1.5 + Math.random() * 2,
  alpha: 0.4 + Math.random() * 0.6,
}));

function updateEmbers(deltaTime) {
  emberParticles.forEach((p) => {
    p.y -= p.vy * deltaTime;
    p.x += Math.sin(elapsedTime * 2 + p.y * 0.05) * 12 * deltaTime;
    if (p.y < 140) {
      p.y = 350 + Math.random() * 160;
      p.x = Math.random() * GAME_WIDTH;
    }
  });
}

function drawEmberParticles() {
  ctx.save();
  emberParticles.forEach((p) => {
    ctx.fillStyle = `rgba(255, 165, 40, ${p.alpha})`;
    ctx.shadowColor = "#ff7b00";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function useHint() {
  if (puzzleState.completed || puzzleState.gameOver) return;
  const anyUnaligned = spectroscope.rings.some(
    (r) => Math.abs(Math.sin((r.angle - r.targetAngle) / 2)) >= 0.05
  );
  if (anyUnaligned) {
    spectroscope.rings.forEach((r) => {
      r.angle = r.targetAngle;
    });
    playGearSound();
    checkSpectroscopeSolved();
    setPuzzleFeedback("HINT: All rings aligned! Click 'CLICK TO UNLOCK!' or press [Enter].", "#4ade80", 3.0);
  } else {
    attemptUnlockElement();
  }
}

function resetAndStartLevel(levelNum) {
  player.x = GAME_WIDTH / 2;
  player.y = 385;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;

  slagCrustZones[0].state = "clear";
  slagCrustZones[0].timer = 2.0;
  slagCrustZones[1].state = "clear";
  slagCrustZones[1].timer = 5.5;

  spectroscope.active = false;
  if (levelNum === 1) {
    puzzleState.score = 0;
  }
  loadLevel(levelNum);
  gameScreen = "playing";
}

function loadLevel(levelNum) {
  puzzleState.level = levelNum;
  puzzleState.timer = levelNum === 1 ? 180 : 240;
  puzzleState.unlockedCount = 0;
  puzzleState.completed = false;
  puzzleState.gameOver = false;

  if (levelNum === 1) {
    // Level 1: Calm guided foundry stage with 2 easy elemental locks (Fe, Cu)
    elementLocks.forEach((lock, idx) => {
      lock.unlocked = idx >= 2; // Only Fe and Cu active for Level 1
      lock.feedback = null;
      lock.feedbackTimer = 0;
    });
    puzzleState.totalLocks = 2;
    activeElementIndex = 0;

    // Easy starting ring offsets (1-2 clicks from alignment)
    spectroscope.rings = [
      { radius: 56, angle: Math.PI * 0.25, displayAngle: Math.PI * 0.25, targetAngle: 0, color: "#ff7b00" },
      { radius: 40, angle: Math.PI * 1.75, displayAngle: Math.PI * 1.75, targetAngle: 0, color: "#38bdf8" },
      { radius: 24, angle: Math.PI * 0.25, displayAngle: Math.PI * 0.25, targetAngle: 0, color: "#a855f7" },
    ];
    spectroscope.gears = [
      { x: GAME_WIDTH / 2 - 96, y: 235, radius: 22, teeth: 10, angle: 0, displayAngle: 0, coupledRings: [0, 1], label: "Q" },
      { x: GAME_WIDTH / 2 + 96, y: 235, radius: 22, teeth: 10, angle: 0, displayAngle: 0, coupledRings: [1, 2], label: "E" },
    ];
    spectroscope.solved = false;

    setPuzzleFeedback(
      "Level 1: Align the 3 rings (click or 1/2/3) & press [Enter] to match Fe & Cu.",
      "#38bdf8",
      4.5
    );
  } else if (levelNum === 2) {
    // Level 2: 4 spectroscope rings & all 4 elemental locks (Fe, Cu, Na, Ti)
    elementLocks.forEach((lock) => {
      lock.unlocked = false;
      lock.feedback = null;
      lock.feedbackTimer = 0;
    });
    puzzleState.totalLocks = 4;
    activeElementIndex = 0;

    spectroscope.rings = [
      { radius: 66, angle: Math.PI * 0.5, displayAngle: Math.PI * 0.5, targetAngle: 0, color: "#ec4899" },
      { radius: 52, angle: Math.PI * 1.5, displayAngle: Math.PI * 1.5, targetAngle: 0, color: "#ff7b00" },
      { radius: 38, angle: Math.PI * 0.25, displayAngle: Math.PI * 0.25, targetAngle: 0, color: "#38bdf8" },
      { radius: 24, angle: Math.PI * 1.75, displayAngle: Math.PI * 1.75, targetAngle: 0, color: "#a855f7" },
    ];
    spectroscope.gears = [
      { x: GAME_WIDTH / 2 - 96, y: 235, radius: 22, teeth: 10, angle: 0, displayAngle: 0, coupledRings: [0, 1], label: "Q" },
      { x: GAME_WIDTH / 2 + 96, y: 235, radius: 22, teeth: 10, angle: 0, displayAngle: 0, coupledRings: [1, 2, 3], label: "E" },
      { x: GAME_WIDTH / 2, y: 142, radius: 18, teeth: 8, angle: 0, displayAngle: 0, coupledRings: [0, 3], label: "R" },
    ];
    spectroscope.solved = false;

    setPuzzleFeedback("Level 2: Align all 4 rings (1-4 or click) to unlock Fe, Cu, Na & Ti!", "#facc15", 4.5);
  }
}
function cycleElementPattern() {
  activeElementIndex = (activeElementIndex + 1) % puzzleState.totalLocks;
}

function attemptUnlockElement() {
  if (puzzleState.completed) return;

  const lock = elementLocks[activeElementIndex];
  const element = elementPatterns[activeElementIndex];
  if (lock.unlocked) {
    setPuzzleFeedback(`${element.symbol} is already unlocked! Press [Tab] for next.`, "#38bdf8", 1.6);
    return;
  }

  if (spectroscope.solved) {
    lock.unlocked = true;
    lock.feedback = "correct";
    lock.feedbackTimer = 1.5;
    puzzleState.unlockedCount += 1;
    puzzleState.score += 250;

    const nextIdx = elementLocks.findIndex((l) => !l.unlocked);
    if (nextIdx !== -1) {
      activeElementIndex = nextIdx;
      spectroscope.rings.forEach((r, i) => {
        r.angle = i % 2 === 0 ? -Math.PI / 4 : Math.PI / 4;
        r.displayAngle = r.angle;
      });
      spectroscope.solved = false;
      setPuzzleFeedback(`Matched ${element.name} (${element.symbol})! +250 pts`, "#4ade80", 2.2);
      playMatchSound();
    } else {
      puzzleState.completed = true;
      puzzleState.score += 500;
      setPuzzleFeedback("ALL ELEMENT LOCKS UNLOCKED! +500 BONUS!", "#facc15", 5.0);
      playVictorySound();
    }
  } else {
    lock.feedback = "incorrect";
    lock.feedbackTimer = 1.0;
    setPuzzleFeedback(`Misaligned! Align all 3 rings for ${element.symbol}.`, "#f87171", 1.8);
    playErrorSound();
  }
}

function updateElementLocks(deltaTime) {
  if (!puzzleState.completed && !puzzleState.gameOver) {
    puzzleState.timer = Math.max(0, puzzleState.timer - deltaTime);
    if (puzzleState.timer <= 0) {
      puzzleState.gameOver = true;
      setPuzzleFeedback("TIME'S UP! The crucible cooled before all locks were solved.", "#ef4444", 5.0);
    }
  }
  elementLocks.forEach((lock) => {
    if (lock.feedbackTimer > 0) {
      lock.feedbackTimer -= deltaTime;
      if (lock.feedbackTimer <= 0) {
        lock.feedback = null;
      }
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
  if (puzzleState.feedbackTimer > 0) {
    puzzleState.feedbackTimer -= deltaTime;
    if (puzzleState.feedbackTimer <= 0) {
      puzzleState.feedbackMessage = "";
    }
  }
}

const spectroscope = {
  x: GAME_WIDTH / 2,
  y: 235,
  active: false,
  hoverRing: -1,
  hoverGear: -1,
  solved: false,
  rings: [
    { radius: 56, angle: Math.PI * 0.5, displayAngle: Math.PI * 0.5, targetAngle: 0, color: "#ff7b00" },
    { radius: 40, angle: Math.PI * 1.25, displayAngle: Math.PI * 1.25, targetAngle: 0, color: "#38bdf8" },
    { radius: 24, angle: Math.PI * 0.75, displayAngle: Math.PI * 0.75, targetAngle: 0, color: "#a855f7" },
  ],
  gears: [
    { x: GAME_WIDTH / 2 - 96, y: 235, radius: 22, teeth: 10, angle: 0, displayAngle: 0, coupledRings: [0, 1], label: "Q" },
    { x: GAME_WIDTH / 2 + 96, y: 235, radius: 22, teeth: 10, angle: 0, displayAngle: 0, coupledRings: [1, 2], label: "E" },
  ],
};

function isNearSpectroscope() {
  return Math.hypot(player.x - spectroscope.x, player.y - 348) < 95;
}

function checkSpectroscopeSolved() {
  spectroscope.solved = spectroscope.rings.every(
    (r) => Math.abs(Math.sin((r.angle - r.targetAngle) / 2)) < 0.05
  );
}

function rotateSpectroscopeRing(index, dir = 1) {
  const ring = spectroscope.rings[index];
  if (!ring) return;
  playGearSound();

  const step = (Math.PI / 4) * dir;
  ring.angle += step;

  // Momentum transfer to neighboring rings via coupled gears
  spectroscope.gears.forEach((gear) => {
    if (gear.coupledRings.includes(index)) {
      gear.angle += step;
      gear.coupledRings.forEach((neighborIdx) => {
        if (neighborIdx !== index && spectroscope.rings[neighborIdx]) {
          spectroscope.rings[neighborIdx].angle -= step * 0.5;
        }
        // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  checkSpectroscopeSolved();
}

function rotateCoupledGear(gearIndex) {
  const gear = spectroscope.gears[gearIndex];
  if (!gear) return;
  playGearSound();
  gear.angle += Math.PI / 4;
  // Transfer opposite-direction meshing movement to connected rings
  gear.coupledRings.forEach((ringIdx, i) => {
    const ring = spectroscope.rings[ringIdx];
    if (ring) {
      ring.angle += (i % 2 === 0 ? -1 : 1) * (Math.PI / 4);
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
  checkSpectroscopeSolved();
}

function updateSpectroscope(deltaTime) {
  const lerpSpeed = Math.min(1, deltaTime * 12);
  spectroscope.rings.forEach((ring) => {
    ring.displayAngle += (ring.angle - ring.displayAngle) * lerpSpeed;
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
  spectroscope.gears.forEach((gear) => {
    gear.displayAngle += (gear.angle - gear.displayAngle) * lerpSpeed;
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
}

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = GAME_WIDTH / rect.width;
  const scaleY = GAME_HEIGHT / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

canvas.addEventListener("mousemove", (e) => {
  const pos = getCanvasCoords(e);
  // Clickable "HINT [H]" button
  if (!puzzleState.completed && !puzzleState.gameOver && hitBtn(pos, 16, 224, 120, 28)) {
    useHint();
    return;
  }

  // Clickable "UNLOCK!" button when rings are aligned
  if (spectroscope.solved && !puzzleState.completed && !puzzleState.gameOver) {
    const uBtnX = spectroscope.x - 75;
    const uBtnY = spectroscope.y + 92;
    const uBtnW = 150;
    const uBtnH = 30;
    if (pos.x >= uBtnX && pos.x <= uBtnX + uBtnW && pos.y >= uBtnY && pos.y <= uBtnY + uBtnH) {
      attemptUnlockElement();
      return;
    }
  }

  const dist = Math.hypot(pos.x - spectroscope.x, pos.y - spectroscope.y);
  spectroscope.hoverRing = -1;
  spectroscope.rings.forEach((ring, idx) => {
    if (Math.abs(dist - ring.radius) < 8) {
      spectroscope.hoverRing = idx;
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  spectroscope.hoverGear = -1;
  spectroscope.gears.forEach((gear, idx) => {
    if (Math.hypot(pos.x - gear.x, pos.y - gear.y) <= gear.radius + 6) {
      spectroscope.hoverGear = idx;
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  canvas.style.cursor =
    spectroscope.hoverRing !== -1 || spectroscope.hoverGear !== -1 ? "pointer" : "default";
  // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

canvas.addEventListener("click", (e) => {
  const pos = getCanvasCoords(e);

  if (gameScreen === "menu") {
    if (hitBtn(pos, GAME_WIDTH / 2 - 100, 220, 200, 40)) {
      resetAndStartLevel(1);
    } else if (hitBtn(pos, GAME_WIDTH / 2 - 100, 274, 200, 40)) {
      gameScreen = "levels";
    } else if (hitBtn(pos, GAME_WIDTH / 2 - 100, 328, 200, 40)) {
      gameScreen = "howto";
    }
    return;
  }

  if (gameScreen === "levels") {
    if (hitBtn(pos, GAME_WIDTH / 2 - 120, 220, 240, 40)) {
      resetAndStartLevel(1);
    } else if (hitBtn(pos, GAME_WIDTH / 2 - 120, 274, 240, 40)) {
      puzzleState.score = 0;
      resetAndStartLevel(2);
    } else if (hitBtn(pos, GAME_WIDTH / 2 - 90, 340, 180, 36)) {
      gameScreen = "menu";
    }
    return;
  }

  if (gameScreen === "howto") {
    if (hitBtn(pos, GAME_WIDTH / 2 - 90, 380, 180, 36)) {
      gameScreen = "menu";
    }
    return;
  }

  if (gameScreen === "paused") {
    if (hitBtn(pos, GAME_WIDTH / 2 - 95, 220, 190, 38)) {
      gameScreen = "playing";
    } else if (hitBtn(pos, GAME_WIDTH / 2 - 95, 270, 190, 38)) {
      resetAndStartLevel(puzzleState.level);
    } else if (hitBtn(pos, GAME_WIDTH / 2 - 95, 320, 190, 38)) {
      gameScreen = "menu";
    }
    return;
  }

  // Clickable "HINT [H]" button
  if (!puzzleState.completed && !puzzleState.gameOver && hitBtn(pos, 16, 224, 120, 28)) {
    useHint();
    return;
  }

  // Clickable "UNLOCK!" button when rings are aligned
  if (spectroscope.solved && !puzzleState.completed && !puzzleState.gameOver) {
    const uBtnX = spectroscope.x - 75;
    const uBtnY = spectroscope.y + 92;
    const uBtnW = 150;
    const uBtnH = 30;
    if (pos.x >= uBtnX && pos.x <= uBtnX + uBtnW && pos.y >= uBtnY && pos.y <= uBtnY + uBtnH) {
      attemptUnlockElement();
      return;
    }
  }

  const dist = Math.hypot(pos.x - spectroscope.x, pos.y - spectroscope.y);
  spectroscope.rings.forEach((ring, idx) => {
    if (Math.abs(dist - ring.radius) < 8) {
      rotateSpectroscopeRing(idx);
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
  spectroscope.gears.forEach((gear, idx) => {
    if (Math.hypot(pos.x - gear.x, pos.y - gear.y) <= gear.radius + 6) {
      rotateCoupledGear(idx);
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  // Allow clicking element locks directly to select them
  const startX = GAME_WIDTH / 2 - 110;
  const lockY = 30;
  const boxW = 48;
  const boxH = 34;
  const gap = 10;
  elementLocks.forEach((lock, idx) => {
    const bx = startX + idx * (boxW + gap);
    if (pos.x >= bx && pos.x <= bx + boxW && pos.y >= lockY && pos.y <= lockY + boxH) {
      activeElementIndex = idx;
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
  // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

const player = {
  x: GAME_WIDTH / 2,
  y: 385,
  vx: 0,
  vy: 0,
  width: 20,
  height: 14,
  maxSpeed: 210,
  accel: 1400,
  friction: 1100,
  facing: 1, // 1 = right, -1 = left
  isMoving: false,
  animTime: 0,
};

// Solid environment obstacles (wall base, furnaces, pillars, central crucible)
const solidObstacles = [
  { x: 0, y: 0, w: GAME_WIDTH, h: 348 },           // Back wall
  { x: 40, y: 330, w: 30, h: 26 },                 // Left support pillar base
  { x: 890, y: 330, w: 30, h: 26 },                // Right support pillar base
  { x: 180, y: 330, w: 160, h: 26 },               // Left furnace base
  { x: 620, y: 330, w: 160, h: 26 },               // Right furnace base
  { x: 425, y: 335, w: 110, h: 22 },               // Central crucible vat
];

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function getPlayerHitbox(x, y) {
  return {
    x: x - player.width / 2,
    y: y + 4,
    w: player.width,
    h: player.height,
  };
}

function collidesWithObstacles(x, y) {
  const hitbox = getPlayerHitbox(x, y);
  for (const obs of solidObstacles) {
    if (rectsOverlap(hitbox, obs)) {
      return true;
    }
  }
  for (const zone of slagCrustZones) {
    if (zone.state === "blocked" && rectsOverlap(hitbox, zone)) {
      return true;
    }
  }
  return false;
}

function updatePlayer(deltaTime) {
  let inputX = 0;
  let inputY = 0;

  if (keys["ArrowLeft"] || keys["KeyA"]) inputX -= 1;
  if (keys["ArrowRight"] || keys["KeyD"]) inputX += 1;
  if (keys["ArrowUp"] || keys["KeyW"]) inputY -= 1;
  if (keys["ArrowDown"] || keys["KeyS"]) inputY += 1;

  if (inputX !== 0 && inputY !== 0) {
    const inv = 1 / Math.SQRT2;
    inputX *= inv;
    inputY *= inv;
  }

  if (inputX !== 0) {
    player.facing = inputX > 0 ? 1 : -1;
    player.vx += inputX * player.accel * deltaTime;
  } else {
    const decel = player.friction * deltaTime;
    if (Math.abs(player.vx) <= decel) player.vx = 0;
    else player.vx -= Math.sign(player.vx) * decel;
  }

  if (inputY !== 0) {
    player.vy += inputY * player.accel * deltaTime;
  } else {
    const decel = player.friction * deltaTime;
    if (Math.abs(player.vy) <= decel) player.vy = 0;
    else player.vy -= Math.sign(player.vy) * decel;
  }

  // Clamp velocity magnitude to maxSpeed
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > player.maxSpeed) {
    const scale = player.maxSpeed / speed;
    player.vx *= scale;
    player.vy *= scale;
  }

  player.isMoving = speed > 8;

  // Axis-separated collision resolution for smooth sliding
  const nextX = player.x + player.vx * deltaTime;
  if (!collidesWithObstacles(nextX, player.y)) {
    player.x = nextX;
  } else {
    player.vx = 0;
  }

  const nextY = player.y + player.vy * deltaTime;
  if (!collidesWithObstacles(player.x, nextY)) {
    player.y = nextY;
  } else {
    player.vy = 0;
  }

  // Restrict movement within the outer canvas bounds
  const minX = 28;
  const maxX = GAME_WIDTH - 28;
  const minY = 348;
  const maxY = GAME_HEIGHT - 22;

  if (player.x < minX) {
    player.x = minX;
    player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    player.vx = 0;
  }

  if (player.y < minY) {
    player.y = minY;
    player.vy = 0;
  } else if (player.y > maxY) {
    player.y = maxY;
    player.vy = 0;
  }

  player.animTime += deltaTime * (player.isMoving ? 0.6 + (speed / player.maxSpeed) * 0.6 : 1);
}

const safeZones = [
  { x: 100, y: 370, w: 80, h: 44, label: "SAFE" },
  { x: 430, y: 356, w: 100, h: 52, label: "SAFE" },
  { x: 780, y: 370, w: 80, h: 44, label: "SAFE" },
];

const slagCrustZones = [
  { x: 210, y: 370, w: 96, h: 44, state: "clear", timer: 2.0 },
  { x: 654, y: 370, w: 96, h: 44, state: "clear", timer: 5.5 },
];

function updateSlagCrust(deltaTime) {
  const speedMult = puzzleState.level === 2 ? 1.25 : 1.0;
  slagCrustZones.forEach((zone) => {
    zone.timer -= deltaTime * speedMult;
    if (zone.timer <= 0) {
      if (zone.state === "clear") {
        zone.state = "warning";
        zone.timer = 4.0;
      } else if (zone.state === "warning") {
        zone.state = "blocked";
        zone.timer = 6.0;
        // Gently push player out if standing inside when crust hardens
        if (rectsOverlap(getPlayerHitbox(player.x, player.y), zone)) {
          player.y = zone.y + zone.h + 12;
        }
      } else {
        zone.state = "clear";
        zone.timer = 5.0;
      }
    }
  });
}

function update(deltaTime) {
  elapsedTime += deltaTime;
  if (gameScreen !== "playing") return;
  updatePlayer(deltaTime);
  updateSpectroscope(deltaTime);
  updateElementLocks(deltaTime);
  updateSlagCrust(deltaTime);
  updateEmbers(deltaTime);
}

function drawBackgroundDetails() {
  // Dark industrial back wall
  const wallGrad = ctx.createLinearGradient(0, 0, 0, 340);
  wallGrad.addColorStop(0, "#12151e");
  wallGrad.addColorStop(1, "#1e222d");
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, GAME_WIDTH, 340);

  // Subtle vertical steel wall panels
  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 2;
  for (let x = 40; x < GAME_WIDTH; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 340);
    ctx.stroke();
  }

  // Overhead gantry beam & chains
  ctx.fillStyle = "#262b38";
  ctx.fillRect(0, 28, GAME_WIDTH, 22);
  ctx.fillStyle = "#343b4d";
  ctx.fillRect(0, 28, GAME_WIDTH, 4);

  // Rivets on gantry beam
  ctx.fillStyle = "#4b556b";
  for (let x = 20; x < GAME_WIDTH; x += 40) {
    ctx.beginPath();
    ctx.arc(x, 39, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hanging chains / hooks
  ctx.strokeStyle = "#3a4152";
  ctx.lineWidth = 3;
  [180, 780].forEach((cx) => {
    ctx.beginPath();
    ctx.moveTo(cx, 50);
    ctx.lineTo(cx, 125);
    ctx.stroke();
    ctx.fillStyle = "#4a5266";
    ctx.fillRect(cx - 8, 125, 16, 10);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
}

function drawPipes() {
  // Horizontal overhead & mid-wall pipes
  const pipeConfigs = [
    { x: 0, y: 82, w: GAME_WIDTH, h: 14, color: "#3d4557", highlight: "#58637a" },
    { x: 0, y: 112, w: 310, h: 10, color: "#4a3b36", highlight: "#6e5850" },
    { x: 650, y: 112, w: 310, h: 10, color: "#4a3b36", highlight: "#6e5850" },
  ];

  pipeConfigs.forEach((p) => {
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = p.highlight;
    ctx.fillRect(p.x, p.y + 2, p.w, 3);

    // Pipe flanges
    ctx.fillStyle = "#2b313f";
    for (let fx = p.x + 60; fx < p.x + p.w - 20; fx += 120) {
      ctx.fillRect(fx, p.y - 3, 8, p.h + 6);
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  // Vertical exhaust pipes
  [110, 850].forEach((px) => {
    ctx.fillStyle = "#343b4a";
    ctx.fillRect(px, 50, 24, 290);
    ctx.fillStyle = "#4b556b";
    ctx.fillRect(px + 4, 50, 5, 290);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
}

function drawFurnace(x, y, w, h, pulse) {
  // Furnace outer stone/iron casing
  ctx.fillStyle = "#252934";
  ctx.fillRect(x, y, w, h);

  // Side buttresses
  ctx.fillStyle = "#1b1e26";
  ctx.fillRect(x - 10, y + 20, 10, h - 20);
  ctx.fillRect(x + w, y + 20, 10, h - 20);

  // Top chimney hood
  ctx.fillStyle = "#2f3542";
  ctx.beginPath();
  ctx.moveTo(x + 12, y);
  ctx.lineTo(x + w - 12, y);
  ctx.lineTo(x + w - 28, y - 45);
  ctx.lineTo(x + 28, y - 45);
  ctx.closePath();
  ctx.fill();

  // Glowing furnace mouth (arch)
  const mouthW = w * 0.56;
  const mouthH = h * 0.42;
  const mouthX = x + (w - mouthW) / 2;
  const mouthY = y + h - mouthH - 12;

  ctx.save();
  ctx.shadowColor = `rgba(255, 115, 29, ${0.65 + pulse * 0.25})`;
  ctx.shadowBlur = 24 + pulse * 10;
  const fireGrad = ctx.createRadialGradient(
    mouthX + mouthW / 2,
    mouthY + mouthH * 0.7,
    6,
    mouthX + mouthW / 2,
    mouthY + mouthH * 0.5,
    mouthW * 0.65
  );
  fireGrad.addColorStop(0, "#fff3b0");
  fireGrad.addColorStop(0.45, "#ff8c1a");
  fireGrad.addColorStop(1, "#a8201a");

  ctx.fillStyle = fireGrad;
  ctx.beginPath();
  ctx.arc(mouthX + mouthW / 2, mouthY + mouthH * 0.35, mouthW / 2, Math.PI, 0);
  ctx.lineTo(mouthX + mouthW, mouthY + mouthH);
  ctx.lineTo(mouthX, mouthY + mouthH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Iron grate bars across furnace mouth
  ctx.fillStyle = "#181a20";
  for (let i = 1; i <= 3; i++) {
    const gx = mouthX + (mouthW / 4) * i - 2;
    ctx.fillRect(gx, mouthY + 6, 4, mouthH - 6);
  }
}

function drawSandFloorAndLavaChannels(pulse) {
  const floorY = 340;
  const floorH = GAME_HEIGHT - floorY;

  // Sand-colored foundry floor
  const sandGrad = ctx.createLinearGradient(0, floorY, 0, GAME_HEIGHT);
  sandGrad.addColorStop(0, "#c2a378");
  sandGrad.addColorStop(0.5, "#b39164");
  sandGrad.addColorStop(1, "#96764c");
  ctx.fillStyle = sandGrad;
  ctx.fillRect(0, floorY, GAME_WIDTH, floorH);

  // Subtle sand texture / stone border at wall base
  ctx.fillStyle = "#3a3632";
  ctx.fillRect(0, floorY, GAME_WIDTH, 8);

  // Glowing lava channels carved into the sand floor
  ctx.save();
  ctx.shadowColor = `rgba(255, 94, 0, ${0.7 + pulse * 0.25})`;
  ctx.shadowBlur = 18 + pulse * 8;

  // Main horizontal lava channel
  const channelY = 420;
  const channelH = 26;

  // Channel stone rim
  ctx.fillStyle = "#2c2826";
  ctx.fillRect(0, channelY - 5, GAME_WIDTH, channelH + 10);

  // Molten lava inside channel
  const lavaGrad = ctx.createLinearGradient(0, channelY, 0, channelY + channelH);
  lavaGrad.addColorStop(0, "#ff5400");
  lavaGrad.addColorStop(0.5, "#ffbd00");
  lavaGrad.addColorStop(1, "#ff4800");
  ctx.fillStyle = lavaGrad;
  ctx.fillRect(0, channelY, GAME_WIDTH, channelH);

  // Feeder channels from the two furnaces into the main channel
  [260, 700].forEach((fx) => {
    ctx.fillStyle = "#2c2826";
    ctx.fillRect(fx - 16, floorY + 8, 32, channelY - floorY - 8);
    ctx.fillStyle = lavaGrad;
    ctx.fillRect(fx - 11, floorY + 8, 22, channelY - floorY - 4);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
  ctx.restore();
}

function drawIndustrialStructures() {
  // Left & right support pillars
  [40, 890].forEach((px) => {
    ctx.fillStyle = "#222733";
    ctx.fillRect(px, 50, 30, 298);
    ctx.fillStyle = "#353d4f";
    ctx.fillRect(px + 4, 50, 6, 298);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  // Central crucible vat / anvil platform
  ctx.fillStyle = "#2b303c";
  ctx.fillRect(435, 310, 90, 38);
  ctx.fillStyle = "#3e4556";
  ctx.fillRect(425, 304, 110, 8);
}

function drawFoundryEnvironment() {
  const pulse = (Math.sin(elapsedTime * 3) + 1) * 0.5;

  drawBackgroundDetails();
  drawPipes();
  drawFurnace(190, 175, 140, 165, pulse);
  drawFurnace(630, 175, 140, 165, pulse);
  drawIndustrialStructures();
  drawSandFloorAndLavaChannels(pulse);
}

function drawPlayer() {
  const { x, y, facing, isMoving, animTime } = player;

  // Idle breathing vs walking bounce & limb swing
  const walkCycle = isMoving ? animTime * 12 : 0;
  const idleBob = isMoving ? Math.abs(Math.sin(walkCycle)) * -3 : Math.sin(animTime * 3.2) * 1.5;
  const legSwing = isMoving ? Math.sin(walkCycle) * 5 : 0;
  const armSwing = isMoving ? Math.cos(walkCycle) * 4 : Math.sin(animTime * 3.2) * 1;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Ground shadow for clear visibility
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 16, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facing, 1);
  ctx.translate(0, idleBob);

  // Back leg
  ctx.fillStyle = "#2b211a";
  ctx.strokeStyle = "#0e0b09";
  ctx.lineWidth = 1.5;
  ctx.fillRect(-6 - legSwing * 0.6, 5, 5, 11);
  ctx.strokeRect(-6 - legSwing * 0.6, 5, 5, 11);

  // Front leg
  ctx.fillStyle = "#3d2e24";
  ctx.fillRect(1 + legSwing * 0.6, 5, 5, 11);
  ctx.strokeRect(1 + legSwing * 0.6, 5, 5, 11);

  // Torso (leather foundry apron over slate tunic)
  ctx.fillStyle = "#48566a";
  ctx.fillRect(-8, -10, 16, 16);
  ctx.strokeRect(-8, -10, 16, 16);

  ctx.fillStyle = "#8c5332";
  ctx.fillRect(-6, -8, 12, 14);

  // Head
  ctx.fillStyle = "#e8c39e";
  ctx.beginPath();
  ctx.arc(0, -17, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Brass foundry helmet
  ctx.fillStyle = "#d49b35";
  ctx.beginPath();
  ctx.arc(0, -19, 8.5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Helmet brim
  ctx.fillRect(-9, -20, 18, 3);
  ctx.strokeRect(-9, -20, 18, 3);

  // Glowing spectroscope goggles
  ctx.fillStyle = "#38bdf8";
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 6;
  ctx.fillRect(1, -18, 6, 3.5);
  ctx.shadowBlur = 0;

  // Front arm
  ctx.fillStyle = "#a6633c";
  ctx.fillRect(-2 + armSwing, -7, 5, 10);
  ctx.strokeRect(-2 + armSwing, -7, 5, 10);

  ctx.restore();
}

function drawCoupledGears() {
  spectroscope.gears.forEach((gear, idx) => {
    const isHovered = spectroscope.hoverGear === idx;

    // Mechanical linkage bar connecting gear to spectroscope housing
    ctx.save();
    ctx.strokeStyle = "#4b556b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(gear.x, gear.y);
    ctx.lineTo(spectroscope.x + (gear.x < spectroscope.x ? -64 : 64), spectroscope.y);
    ctx.stroke();

    ctx.translate(gear.x, gear.y);
    ctx.rotate(gear.displayAngle);

    // Gear teeth
    ctx.fillStyle = isHovered ? "#cbd5e1" : "#64748b";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1.5;
    for (let t = 0; t < gear.teeth; t++) {
      const a = (t / gear.teeth) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(-3.5, -gear.radius - 5, 7, 7);
      ctx.strokeRect(-3.5, -gear.radius - 5, 7, 7);
      ctx.restore();
    }

    // Gear body
    ctx.fillStyle = isHovered ? "#475569" : "#334155";
    ctx.beginPath();
    ctx.arc(0, 0, gear.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner spokes
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    for (let s = 0; s < 4; s++) {
      const sa = (s / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sa) * (gear.radius - 4), Math.sin(sa) * (gear.radius - 4));
      ctx.stroke();
    }

    // Center axle
    ctx.fillStyle = "#d49b35";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Keybind label below gear
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = isHovered ? "#ffffff" : "#94a3b8";
    ctx.fillText(`[${gear.label}]`, gear.x, gear.y + gear.radius + 16);
    ctx.restore();
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});
}

function drawSpectroscope() {
  drawCoupledGears();
  const { x, y, rings, hoverRing, solved } = spectroscope;
  const pulse = (Math.sin(elapsedTime * 4) + 1) * 0.5;

  ctx.save();

  // Glowing molten slag light source from central crucible vat
  const beamGrad = ctx.createLinearGradient(x, 312, x, y);
  beamGrad.addColorStop(0, "rgba(255, 140, 26, 0.85)");
  beamGrad.addColorStop(1, "rgba(255, 210, 90, 0.15)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(x - 16, 312);
  ctx.lineTo(x + 16, 312);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x - 8, y);
  ctx.closePath();
  ctx.fill();

  // Outer housing frame
  ctx.fillStyle = "#1b202b";
  ctx.strokeStyle = "#4b556b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top target alignment indicator
  ctx.fillStyle = solved ? "#22c55e" : "#facc15";
  ctx.beginPath();
  ctx.moveTo(x, y - 64);
  ctx.lineTo(x - 6, y - 74);
  ctx.lineTo(x + 6, y - 74);
  ctx.closePath();
  ctx.fill();

  // Interactive puzzle rings & travelling coloured light bands
  rings.forEach((ring, idx) => {
    const isAligned = Math.abs(Math.sin((ring.angle - ring.targetAngle) / 2)) < 0.05;
    const isHovered = hoverRing === idx;

    // Draw coloured light band travelling from center through the ring's notch
    const beamAngle = ring.displayAngle - Math.PI / 2;
    const beamLength = isAligned ? 115 : 88;
    const endX = x + Math.cos(beamAngle) * beamLength;
    const endY = y + Math.sin(beamAngle) * beamLength;

    ctx.save();
    const bandGrad = ctx.createLinearGradient(x, y, endX, endY);
    bandGrad.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    bandGrad.addColorStop(0.25, ring.color);
    bandGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.strokeStyle = bandGrad;
    ctx.lineWidth = isAligned ? 6 : 4;
    ctx.shadowColor = ring.color;
    ctx.shadowBlur = isAligned ? 16 : 8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Animated light pulse travelling outward along the band
    const pulseT = (elapsedTime * 1.4 + idx * 0.33) % 1;
    const px = x + Math.cos(beamAngle) * (16 + pulseT * (beamLength - 16));
    const py = y + Math.sin(beamAngle) * (16 + pulseT * (beamLength - 16));
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ring.displayAngle);

    ctx.strokeStyle = isHovered ? "#ffffff" : isAligned ? "#22c55e" : ring.color;
    ctx.lineWidth = isHovered ? 6 : 4.5;
    ctx.shadowColor = isAligned ? "#22c55e" : ring.color;
    ctx.shadowBlur = isHovered || isAligned ? 12 : 4;

    ctx.beginPath();
    ctx.arc(0, 0, ring.radius, 0.18, Math.PI * 2 - 0.18);
    ctx.stroke();

    // Alignment notch marker at top of ring (angle -PI/2)
    ctx.fillStyle = isAligned ? "#22c55e" : "#e6edf3";
    ctx.beginPath();
    ctx.arc(0, -ring.radius, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  // Central spectral display
  ctx.fillStyle = "#0d1117";
  ctx.strokeStyle = solved ? "#22c55e" : "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Spectral wavelength bars inside central display
  const barColors = ["#ff5400", "#ffbd00", "#38bdf8", "#a855f7"];
  barColors.forEach((col, i) => {
    const bx = x - 9 + i * 5;
    const bh = solved ? 12 : 5 + Math.sin(elapsedTime * 6 + i) * 4 + pulse * 2;
    ctx.fillStyle = col;
    ctx.fillRect(bx, y + 6 - bh, 3, bh);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  // Interactive prompt — ultra-clear what to do next
  ctx.textAlign = "center";
  ctx.font = "bold 13px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = solved ? "#4ade80" : "#facc15";
  ctx.fillText(
    solved
      ? "READY! PRESS [ENTER] OR [SPACE] TO UNLOCK!"
      : "CLICK EACH COLORED RING (OR PRESS 1-4) TO LINE UP DOTS AT TOP",
    x,
    y + 84
  );

  // Big clickable UNLOCK button when rings are aligned
  if (solved && !puzzleState.completed && !puzzleState.gameOver) {
    const uBtnX = x - 75;
    const uBtnY = y + 92;
    const uBtnW = 150;
    const uBtnH = 30;
    ctx.fillStyle = "#16a34a";
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2;
    ctx.fillRect(uBtnX, uBtnY, uBtnW, uBtnH);
    ctx.strokeRect(uBtnX, uBtnY, uBtnW, uBtnH);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillText("CLICK TO UNLOCK!", x, uBtnY + 19);
  }

  ctx.restore();

  drawSpectralDispersionDisplay(x, y + 136, solved);
}

function drawSpectralDispersionDisplay(cx, cy, solved) {
  const dispW = 240;
  const dispH = 22;
  const left = cx - dispW / 2;
  const top = cy - dispH / 2;
  const element = elementPatterns[activeElementIndex];

  ctx.save();

  // Outer spectral matching interface panel
  ctx.fillStyle = "rgba(13, 17, 23, 0.92)";
  ctx.strokeStyle = solved ? "#22c55e" : "#4b556b";
  ctx.lineWidth = 2;
  ctx.fillRect(left - 8, top - 18, dispW + 16, dispH * 2 + 42);
  ctx.strokeRect(left - 8, top - 18, dispW + 16, dispH * 2 + 42);

  // Header label
  ctx.textAlign = "left";
  ctx.font = "bold 11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("LIVE SLAG SPECTRUM", left, top - 5);

  ctx.textAlign = "right";
  ctx.fillStyle = element.accent;
  ctx.fillText(`[Tab] ${element.symbol} (${element.name})`, left + dispW, top - 5);

  // Dispersed visible spectrum gradient (red -> violet)
  const specGrad = ctx.createLinearGradient(left, top, left + dispW, top);
  specGrad.addColorStop(0.0, "#ef4444");
  specGrad.addColorStop(0.18, "#f97316");
  specGrad.addColorStop(0.35, "#eab308");
  specGrad.addColorStop(0.52, "#22c55e");
  specGrad.addColorStop(0.68, "#06b6d4");
  specGrad.addColorStop(0.84, "#3b82f6");
  specGrad.addColorStop(1.0, "#a855f7");

  // 1. Live spectrum bar
  ctx.globalAlpha = solved ? 1.0 : 0.72;
  ctx.fillStyle = specGrad;
  ctx.fillRect(left, top, dispW, dispH);
  ctx.globalAlpha = 1.0;

  const jitter = solved ? 0 : Math.sin(elapsedTime * 5) * 3;
  ctx.fillStyle = "rgba(10, 12, 16, 0.92)";
  element.lines.forEach((line) => {
    const lx = left + line.pos * dispW + jitter;
    ctx.fillRect(lx - line.width / 2, top, line.width, dispH);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  // 2. Reference element pattern bar
  const refTop = top + dispH + 14;
  ctx.textAlign = "left";
  ctx.font = "10px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText(`REFERENCE PATTERN: ${element.name.toUpperCase()}`, left, refTop - 3);

  ctx.globalAlpha = 0.88;
  ctx.fillStyle = specGrad;
  ctx.fillRect(left, refTop, dispW, dispH - 6);
  ctx.globalAlpha = 1.0;

  ctx.fillStyle = "rgba(10, 12, 16, 0.95)";
  element.lines.forEach((line) => {
    const lx = left + line.pos * dispW;
    ctx.fillRect(lx - line.width / 2, refTop, line.width, dispH - 6);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  ctx.restore();
}

function drawElementLocks() {
  const visibleLocks = elementLocks.slice(0, puzzleState.totalLocks);
  const boxW = 48;
  const boxH = 34;
  const gap = 10;
  const totalW = visibleLocks.length * boxW + (visibleLocks.length - 1) * gap;
  const startX = GAME_WIDTH / 2 - totalW / 2;
  const y = 30;

  ctx.save();
  visibleLocks.forEach((lock, idx) => {
    const isActive = idx === activeElementIndex;
    const isIncorrect = lock.feedback === "incorrect";
    const isCorrect = lock.feedback === "correct";

    // Small shake animation on wrong match, gentle pulse on completed nodes
    const shakeX = isIncorrect ? Math.sin(lock.feedbackTimer * 45) * 4 : 0;
    const bx = startX + idx * (boxW + gap) + shakeX;
    const pulse = lock.unlocked ? (Math.sin(elapsedTime * 4 + idx) + 1) * 0.5 : 0;

    ctx.save();
    if (lock.unlocked || isCorrect) {
      ctx.shadowColor = "#22c55e";
      ctx.shadowBlur = 10 + pulse * 8;
    } else if (isIncorrect) {
      ctx.shadowColor = "#ef4444";
      ctx.shadowBlur = 14;
    }

    ctx.fillStyle = lock.unlocked
      ? "rgba(34, 197, 94, 0.24)"
      : isIncorrect
      ? "rgba(239, 68, 68, 0.30)"
      : "rgba(15, 23, 42, 0.85)";

    ctx.strokeStyle = lock.unlocked
      ? "#22c55e"
      : isIncorrect
      ? "#ef4444"
      : isActive
      ? "#38bdf8"
      : "#475569";

    ctx.lineWidth = isActive ? 2.5 : 1.5;
    ctx.fillRect(bx, y, boxW, boxH);
    ctx.strokeRect(bx, y, boxW, boxH);
    ctx.restore();

    // Element symbol
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = lock.unlocked ? "#4ade80" : isIncorrect ? "#f87171" : "#e2e8f0";
    ctx.fillText(lock.symbol, bx + boxW / 2 - 6, y + boxH / 2);

    // Match status indicator
    ctx.font = "bold 13px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    if (lock.unlocked) {
      ctx.fillStyle = "#22c55e";
      ctx.fillText("✓", bx + boxW - 11, y + boxH / 2);
    } else if (isIncorrect) {
      ctx.fillStyle = "#ef4444";
      ctx.fillText("✗", bx + boxW - 11, y + boxH / 2);
    } else {
      ctx.fillStyle = "#64748b";
      ctx.fillText("•", bx + boxW - 11, y + boxH / 2);
    }
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  ctx.textAlign = "center";
  ctx.font = "11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Align rings & press [Enter] / [Space] to unlock element", GAME_WIDTH / 2, y + boxH + 14);
  ctx.restore();
}

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function drawHUD() {
  const activeEl = elementPatterns[activeElementIndex];
  const collected = elementLocks.filter((l) => l.unlocked).map((l) => l.symbol);

  ctx.save();

  // Top-left HUD panel: Level, Score, Timer, Progress
  ctx.fillStyle = "rgba(13, 17, 23, 0.86)";
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 210, 74);
  ctx.strokeRect(16, 16, 210, 74);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = "bold 12px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#38bdf8";
  ctx.fillText(`LEVEL ${puzzleState.level}`, 26, 24);

  const isLowTime = puzzleState.timer <= 20 && !puzzleState.completed;
  const timeFlash = isLowTime ? (Math.sin(elapsedTime * 10) + 1) * 0.5 : 0;

  ctx.textAlign = "right";
  ctx.fillStyle = isLowTime ? (timeFlash > 0.5 ? "#ef4444" : "#facc15") : "#e2e8f0";
  ctx.fillText(
    `${isLowTime ? "! " : ""}TIME ${formatTimer(puzzleState.timer)}`,
    216,
    24
  );

  ctx.textAlign = "left";
  ctx.fillStyle = "#facc15";
  ctx.fillText(`SCORE: ${puzzleState.score}`, 26, 46);

  ctx.textAlign = "right";
  ctx.fillStyle = "#4ade80";
  ctx.fillText(`LOCKS: ${puzzleState.unlockedCount}/${puzzleState.totalLocks}`, 216, 46);

  ctx.textAlign = "left";
  ctx.font = "11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(`COLLECTED: ${collected.length ? collected.join(", ") : "None"}`, 26, 68);

  // Mute / Unmute indicator
  ctx.textAlign = "right";
  ctx.fillStyle = isMuted ? "#f87171" : "#4ade80";
  ctx.fillText(`[M] Sound: ${isMuted ? "OFF" : "ON"}`, 216, 68);

  // Top-right HUD panel: Current Elemental Lock & Multi-Objective Progress
  ctx.fillStyle = "rgba(13, 17, 23, 0.86)";
  ctx.strokeStyle = puzzleState.completed ? "#22c55e" : "#334155";
  ctx.fillRect(GAME_WIDTH - 246, 16, 230, 88);
  ctx.strokeRect(GAME_WIDTH - 246, 16, 230, 88);

  ctx.textAlign = "left";
  ctx.font = "bold 11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("OBJECTIVES PROGRESS", GAME_WIDTH - 236, 24);

  ctx.font = "bold 12px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  if (puzzleState.completed) {
    ctx.fillStyle = "#4ade80";
    ctx.fillText("✓ All Element Locks Unlocked!", GAME_WIDTH - 236, 42);
  } else {
    ctx.fillStyle = activeEl.accent;
    ctx.fillText(`○ Match ${activeEl.symbol} (${activeEl.name}) Spectrum`, GAME_WIDTH - 236, 42);
  }

  ctx.font = "11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = spectroscope.solved ? "#4ade80" : "#cbd5e1";
  ctx.fillText(
    `${spectroscope.solved ? "✓" : "○"} Gear Sync: ${spectroscope.solved ? "ALIGNED" : "IN PROGRESS"}`,
    GAME_WIDTH - 236,
    62
  );

  const anyHazard = slagCrustZones.some((z) => z.state !== "clear");
  ctx.fillStyle = anyHazard ? "#facc15" : "#4ade80";
  ctx.fillText(
    `• Slag Hazards: ${anyHazard ? "ACTIVE (Use Safe Zones)" : "CLEAR"}`,
    GAME_WIDTH - 236,
    80
  );

  // Clickable HINT [H] button
  if (!puzzleState.completed && !puzzleState.gameOver) {
    ctx.fillStyle = "#0284c7";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.fillRect(16, 224, 120, 28);
    ctx.strokeRect(16, 224, 120, 28);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 12px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("HINT [H]", 76, 238);
  }

  // Clear feedback banner with pill background
  if (puzzleState.feedbackMessage) {
    ctx.font = "bold 14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    const textW = ctx.measureText(puzzleState.feedbackMessage).width;
    const padX = 16;
    const pillW = textW + padX * 2;
    const pillH = 28;
    const pillX = GAME_WIDTH / 2 - pillW / 2;
    const pillY = GAME_HEIGHT - 36;

    ctx.fillStyle = "rgba(13, 17, 23, 0.88)";
    ctx.strokeStyle = puzzleState.feedbackColor;
    ctx.lineWidth = 1.5;
    ctx.shadowColor = puzzleState.feedbackColor;
    ctx.shadowBlur = 10;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeRect(pillX, pillY, pillW, pillH);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = puzzleState.feedbackColor;
    ctx.shadowBlur = 0;
    ctx.fillText(puzzleState.feedbackMessage, GAME_WIDTH / 2, pillY + pillH / 2);
  }
  ctx.restore();
}

function drawGuidedTutorial() {
  if (puzzleState.level !== 1) return;

  const panelX = 16;
  const panelY = 100;
  const panelW = 248;
  const panelH = 132;

  ctx.save();
  ctx.fillStyle = "rgba(13, 17, 23, 0.86)";
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1.5;
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = "bold 11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#38bdf8";
  ctx.fillText("GUIDE: DISPERSION & ABSORPTION", panelX + 10, panelY + 8);

  ctx.font = "11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("• Light splits into a rainbow spectrum.", panelX + 10, panelY + 26);
  ctx.fillText("• Dark lines reveal the element inside.", panelX + 10, panelY + 41);

  ctx.font = "bold 11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#facc15";
  ctx.fillText("STEP-BY-STEP OBJECTIVES:", panelX + 10, panelY + 62);

  const step1Done = spectroscope.active || spectroscope.solved || puzzleState.unlockedCount > 0;
  const step2Done = spectroscope.solved || puzzleState.unlockedCount > 0;
  const step3Done = puzzleState.completed;

  const steps = [
    { done: step1Done, text: "1. Walk to crucible & press [E]" },
    { done: step2Done, text: "2. Align 3 rings to top marker" },
    { done: step3Done, text: "3. Press [Enter] to unlock Fe & Cu" },
  ];

  ctx.font = "11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  steps.forEach((s, i) => {
    ctx.fillStyle = s.done ? "#4ade80" : "#e2e8f0";
    ctx.fillText(`${s.done ? "✓" : "○"} ${s.text}`, panelX + 10, panelY + 80 + i * 16);
    // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

  ctx.restore();
}

function drawCompletionOverlay() {
  if (!puzzleState.completed && !puzzleState.gameOver) return;

  const isGameOver = puzzleState.gameOver;
  const isVictory = puzzleState.completed && puzzleState.level === 2;
  const accentColor = isGameOver ? "#ef4444" : isVictory ? "#facc15" : "#22c55e";
  const pulse = (Math.sin(elapsedTime * 5) + 1) * 0.5;
  const boxW = 360;
  const boxH = 180;
  const boxX = GAME_WIDTH / 2 - boxW / 2;
  const boxY = GAME_HEIGHT / 2 - boxH / 2 - 6;
  const remaining = puzzleState.totalLocks - puzzleState.unlockedCount;

  ctx.save();
  ctx.fillStyle = "rgba(11, 15, 23, 0.94)";
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 18 + pulse * 10;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.shadowBlur = 0;

  // Celebratory animated sparks on completion/victory
  if (!isGameOver) {
    for (let i = 0; i < 6; i++) {
      const angle = elapsedTime * 2 + (i * Math.PI) / 3;
      const sx = GAME_WIDTH / 2 + Math.cos(angle) * (155 + pulse * 12);
      const sy = GAME_HEIGHT / 2 - 6 + Math.sin(angle) * (70 + pulse * 8);
      ctx.fillStyle = i % 2 === 0 ? "#facc15" : "#4ade80";
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 21px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = accentColor;
  ctx.fillText(
    isGameOver ? "GAME OVER — TIME EXPIRED" : isVictory ? "VICTORY! CRUCIBLE MASTERED" : "LEVEL 1 COMPLETE!",
    GAME_WIDTH / 2,
    boxY + 32
  );

  ctx.font = "13px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(`Final Score: ${puzzleState.score}`, GAME_WIDTH / 2, boxY + 64);
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(
    `Solved Locks: ${puzzleState.unlockedCount}/${puzzleState.totalLocks}   |   Remaining Objectives: ${remaining}`,
    GAME_WIDTH / 2,
    boxY + 88
  );

  const btnX = GAME_WIDTH / 2 - 95;
  const btnY = GAME_HEIGHT / 2 + 34;
  const btnW = 190;
  const btnH = 38;

  ctx.fillStyle = isGameOver ? "#dc2626" : isVictory ? "#ca8a04" : "#16a34a";
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.5;
  ctx.fillRect(btnX, btnY, btnW, btnH);
  ctx.strokeRect(btnX, btnY, btnW, btnH);

  ctx.font = "bold 14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(
    isGameOver ? "Retry Level [Enter]" : isVictory ? "Play Again [Enter]" : "Continue to Level 2 [Enter]",
    GAME_WIDTH / 2,
    btnY + btnH / 2
  );

  ctx.restore();
}

function drawSafeZones() {
  safeZones.forEach((sz) => {
    ctx.save();
    ctx.fillStyle = "rgba(34, 197, 94, 0.14)";
    ctx.strokeStyle = "rgba(74, 222, 128, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(sz.x, sz.y, sz.w, sz.h);
    ctx.strokeRect(sz.x, sz.y, sz.w, sz.h);

    ctx.textAlign = "center";
    ctx.font = "bold 10px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "rgba(74, 222, 128, 0.85)";
    ctx.fillText(sz.label, sz.x + sz.w / 2, sz.y + sz.h - 6);
    ctx.restore();
  });
}

function drawSlagCrustZones() {
  slagCrustZones.forEach((zone) => {
    if (zone.state === "clear") return;

    ctx.save();
    if (zone.state === "warning") {
      const flash = (Math.sin(elapsedTime * 10) + 1) * 0.5;
      ctx.fillStyle = `rgba(245, 158, 11, ${0.15 + flash * 0.25})`;
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + flash * 0.45})`;
      ctx.lineWidth = 2;
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
      ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

      ctx.textAlign = "center";
      ctx.font = "bold 11px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
      ctx.fillStyle = "#fde047";
      ctx.fillText("! COOLING SLAG !", zone.x + zone.w / 2, zone.y + zone.h / 2 + 4);
    } else if (zone.state === "blocked") {
      // Hardened dark slag crust with glowing magma cracks
      ctx.fillStyle = "#292524";
      ctx.strokeStyle = "#57534e";
      ctx.lineWidth = 2;
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
      ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);

      ctx.strokeStyle = "#ea580c";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(zone.x + 12, zone.y + 8);
      ctx.lineTo(zone.x + zone.w * 0.5, zone.y + zone.h * 0.55);
      ctx.lineTo(zone.x + zone.w - 14, zone.y + zone.h - 10);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = "bold 10px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
      ctx.fillStyle = "#a8a29e";
      ctx.fillText("BLOCKED", zone.x + zone.w / 2, zone.y + zone.h / 2 + 4);
    }
    ctx.restore();
  });
}

function hitBtn(pos, x, y, w, h) {
  return pos.x >= x && pos.x <= x + w && pos.y >= y && pos.y <= y + h;
}

function drawMenuButton(x, y, w, h, label, bg = "#1e293b", border = "#38bdf8") {
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(label, x + w / 2, y + h / 2);
}

function drawMenuScreens() {
  if (gameScreen === "playing") return;

  ctx.save();
  ctx.fillStyle = "rgba(11, 15, 23, 0.86)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (gameScreen === "menu") {
    ctx.font = "bold 36px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#e6edf3";
    ctx.fillText(GAME_TITLE, GAME_WIDTH / 2, 130);
    ctx.font = "14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("Foundry Spectral Puzzle Adventure", GAME_WIDTH / 2, 166);

    drawMenuButton(GAME_WIDTH / 2 - 100, 220, 200, 40, "Start Game", "#16a34a", "#4ade80");
    drawMenuButton(GAME_WIDTH / 2 - 100, 274, 200, 40, "Level Selection");
    drawMenuButton(GAME_WIDTH / 2 - 100, 328, 200, 40, "How to Play");
  } else if (gameScreen === "levels") {
    ctx.font = "bold 26px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#e6edf3";
    ctx.fillText("SELECT LEVEL", GAME_WIDTH / 2, 160);

    drawMenuButton(GAME_WIDTH / 2 - 120, 220, 240, 40, "Level 1: Guided Foundry", "#1e293b", "#4ade80");
    drawMenuButton(GAME_WIDTH / 2 - 120, 274, 240, 40, "Level 2: Cross-Coupled Gears", "#1e293b", "#facc15");
    drawMenuButton(GAME_WIDTH / 2 - 90, 340, 180, 36, "Back to Menu", "#334155", "#64748b");
  } else if (gameScreen === "howto") {
    ctx.font = "bold 26px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#38bdf8";
    ctx.fillText("HOW TO PLAY", GAME_WIDTH / 2, 120);

    const lines = [
      "• Move: WASD or Arrow Keys (stay on SAFE pads when slag cools)",
      "• Interact: Press [E] near the central crucible spectroscope",
      "• Rotate Rings: Click rings or press 1, 2, 3, 4",
      "• Coupled Gears: Click gears or press Q, E, R",
      "• Match & Unlock: Press [Tab] to switch element, [Enter] to unlock",
      "• Pause / Restart: Press [ESC] anytime",
    ];
    ctx.textAlign = "left";
    ctx.font = "14px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#e2e8f0";
    lines.forEach((line, i) => {
      ctx.fillText(line, GAME_WIDTH / 2 - 230, 175 + i * 30);
    });
    drawMenuButton(GAME_WIDTH / 2 - 90, 380, 180, 36, "Back to Menu", "#334155", "#64748b");
  } else if (gameScreen === "paused") {
    ctx.font = "bold 28px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    ctx.fillStyle = "#facc15";
    ctx.fillText("PAUSED", GAME_WIDTH / 2, 165);

    drawMenuButton(GAME_WIDTH / 2 - 95, 220, 190, 38, "Resume [ESC]", "#16a34a", "#4ade80");
    drawMenuButton(GAME_WIDTH / 2 - 95, 270, 190, 38, "Instant Restart", "#1e293b", "#facc15");
    drawMenuButton(GAME_WIDTH / 2 - 95, 320, 190, 38, "Main Menu", "#334155", "#64748b");
  }

  ctx.restore();
}

function render() {
  // Clear canvas
  ctx.fillStyle = "#111622";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  drawFoundryEnvironment();
  drawEmberParticles();
  drawSafeZones();
  drawSlagCrustZones();
  drawSpectroscope();
  drawPlayer();
  drawElementLocks();
  drawHUD();
  drawGuidedTutorial();
  drawCompletionOverlay();
  drawMenuScreens();

  // Proximity interaction prompt above player when near spectroscope station
  if (isNearSpectroscope()) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 12px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
    const promptText = spectroscope.active ? "[E] Close Station" : "[E] Interact with Spectroscope";
    const pw = ctx.measureText(promptText).width + 16;
    const px = player.x - pw / 2;
    const py = player.y - 46;

    ctx.fillStyle = "rgba(13, 17, 23, 0.88)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.fillRect(px, py, pw, 22);
    ctx.strokeRect(px, py, pw, 22);

    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(promptText, player.x, py + 15);
    ctx.restore();
  }

  // Title text
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#e6edf3";
  ctx.font = "bold 42px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
  ctx.shadowBlur = 14;
  ctx.fillText(GAME_TITLE, GAME_WIDTH / 2, 110);

  // Subtitle
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#d0d7de";
  ctx.font = "16px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillText("2D Adventure — Super Easy Guided Mode", GAME_WIDTH / 2, 148);
  ctx.restore();
}

function gameLoop(timestamp) {
  const deltaTime = Math.min(0.05, Math.max(0, (timestamp - lastTime) / 1000));
  lastTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

loadLevel(1);

requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  gameLoop(timestamp);
  // Click Retry / Continue / Play Again buttons on end-of-level screens
  if (puzzleState.completed || puzzleState.gameOver) {
    const btnX = GAME_WIDTH / 2 - 95;
    const btnY = GAME_HEIGHT / 2 + 34;
    const btnW = 190;
    const btnH = 38;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      if (puzzleState.gameOver) {
        resetAndStartLevel(puzzleState.level);
      } else if (puzzleState.level === 1) {
        resetAndStartLevel(2);
      } else {
        puzzleState.score = 0;
        resetAndStartLevel(1);
      }
    }
  }
});

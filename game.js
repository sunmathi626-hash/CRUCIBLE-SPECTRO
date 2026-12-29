const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;

let lastTime = 0;
let elapsedTime = 0;
let gameStarted = false;
let levelComplete = false;
let starsCollected = 0;

// Cheerful Web Audio API sounds (no external files needed)
let audioCtx = null;
let isMuted = false;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playChime(freq, duration = 0.2, type = "sine", vol = 0.12) {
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

function playHappyMatchSound() {
  playChime(523.25, 0.15, "sine", 0.14);
  setTimeout(() => playChime(659.25, 0.18, "sine", 0.14), 90);
  setTimeout(() => playChime(783.99, 0.25, "triangle", 0.14), 180);
}

function playGentleBoing() {
  playChime(280, 0.15, "sine", 0.08);
}

function playCelebrationSound() {
  [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) => {
    setTimeout(() => playChime(f, 0.25, "triangle", 0.14), i * 100);
  });
}

// Cute shapes & colors for kids to drag & drop
const shapeItems = [
  {
    id: "circle",
    color: "#ff595e",
    homeX: 160,
    homeY: 430,
    x: 160,
    y: 430,
    targetX: 250,
    targetY: 220,
    matched: false,
    bounce: 0,
  },
  {
    id: "star",
    color: "#ffca3a",
    homeX: 370,
    homeY: 430,
    x: 370,
    y: 430,
    targetX: 405,
    targetY: 220,
    matched: false,
    bounce: 0,
  },
  {
    id: "square",
    color: "#1982c4",
    homeX: 590,
    homeY: 430,
    x: 590,
    y: 430,
    targetX: 555,
    targetY: 220,
    matched: false,
    bounce: 0,
  },
  {
    id: "triangle",
    color: "#8ac926",
    homeX: 800,
    homeY: 430,
    x: 800,
    y: 430,
    targetX: 710,
    targetY: 220,
    matched: false,
    bounce: 0,
  },
];

let draggingItem = null;
let dragOffsetX = 0;
let dragOffsetY = 0;

// Floating celebration stars
const celebrationStars = Array.from({ length: 18 }, (_, i) => ({
  x: (i * 57) % GAME_WIDTH,
  y: Math.random() * GAME_HEIGHT,
  speed: 35 + Math.random() * 40,
  size: 10 + Math.random() * 10,
  color: ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93"][i % 5],
}));

function resetGame() {
  starsCollected = 0;
  levelComplete = false;
  draggingItem = null;
  shapeItems.forEach((item) => {
    item.x = item.homeX;
    item.y = item.homeY;
    item.matched = false;
    item.bounce = 0;
  });
}

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) * GAME_WIDTH) / rect.width,
    y: ((e.clientY - rect.top) * GAME_HEIGHT) / rect.height,
  };
}

canvas.addEventListener("pointerdown", (e) => {
  const pos = getCanvasCoords(e);
  ensureAudio();

  // Mute button (top-right)
  if (Math.hypot(pos.x - 915, pos.y - 42) <= 28) {
    isMuted = !isMuted;
    return;
  }

  if (!gameStarted) {
    // Big Play button
    if (Math.hypot(pos.x - GAME_WIDTH / 2, pos.y - 340) <= 70) {
      gameStarted = true;
      playHappyMatchSound();
    }
    return;
  }

  if (levelComplete) {
    // Big Play Again button
    if (Math.hypot(pos.x - GAME_WIDTH / 2, pos.y - 360) <= 65) {
      resetGame();
      playHappyMatchSound();
    }
    return;
  }

  // Pick up any unmatched shape
  for (let i = shapeItems.length - 1; i >= 0; i--) {
    const item = shapeItems[i];
    if (!item.matched && Math.hypot(pos.x - item.x, pos.y - item.y) <= 48) {
      draggingItem = item;
      dragOffsetX = item.x - pos.x;
      dragOffsetY = item.y - pos.y;
      playChime(440, 0.08, "sine", 0.08);
      break;
    }
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (!draggingItem) return;
  const pos = getCanvasCoords(e);
  draggingItem.x = Math.max(45, Math.min(GAME_WIDTH - 45, pos.x + dragOffsetX));
  draggingItem.y = Math.max(45, Math.min(GAME_HEIGHT - 45, pos.y + dragOffsetY));
});

canvas.addEventListener("pointerup", () => {
  if (!draggingItem) return;

  const dist = Math.hypot(
    draggingItem.x - draggingItem.targetX,
    draggingItem.y - draggingItem.targetY
  );

  if (dist < 75) {
    draggingItem.x = draggingItem.targetX;
    draggingItem.y = draggingItem.targetY;
    draggingItem.matched = true;
    draggingItem.bounce = 1.0;
    starsCollected += 1;
    playHappyMatchSound();

    if (starsCollected === shapeItems.length) {
      levelComplete = true;
      playCelebrationSound();
    }
  } else {
    // Gently return home
    draggingItem.x = draggingItem.homeX;
    draggingItem.y = draggingItem.homeY;
    playGentleBoing();
  }

  draggingItem = null;
});

function drawShape(type, x, y, size, fillColor, strokeColor = "#ffffff", isOutline = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = isOutline ? 4 : 3.5;
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = fillColor;

  ctx.beginPath();
  if (type === "circle") {
    ctx.arc(0, 0, size, 0, Math.PI * 2);
  } else if (type === "square") {
    const r = 10;
    const s = size * 0.9;
    ctx.roundRect(-s, -s, s * 2, s * 2, r);
  } else if (type === "triangle") {
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.95, size * 0.8);
    ctx.lineTo(-size * 0.95, size * 0.8);
    ctx.closePath();
  } else if (type === "star") {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size : size * 0.45;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }

  if (isOutline) {
    ctx.setLineDash([7, 6]);
    ctx.stroke();
  } else {
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawCuteCharacter(x, y, happy = false) {
  const bob = Math.sin(elapsedTime * (happy ? 8 : 3.5)) * (happy ? 10 : 4);
  ctx.save();
  ctx.translate(x, y + bob);

  // Friendly round body
  ctx.fillStyle = "#ff9f1c";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute eyes
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(-11, -6, 4.5, 0, Math.PI * 2);
  ctx.arc(11, -6, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Eye sparkles
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-12.5, -7.5, 1.5, 0, Math.PI * 2);
  ctx.arc(9.5, -7.5, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = "rgba(255, 89, 94, 0.55)";
  ctx.beginPath();
  ctx.arc(-19, 3, 5, 0, Math.PI * 2);
  ctx.arc(19, 3, 5, 0, Math.PI * 2);
  ctx.fill();

  // Big happy smile
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 2, 11, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

function drawBackground() {
  // Bright, cheerful sky-to-meadow gradient
  const bg = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  bg.addColorStop(0, "#7dd3fc");
  bg.addColorStop(0.62, "#bae6fd");
  bg.addColorStop(0.63, "#fde68a");
  bg.addColorStop(1, "#fcd34d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Soft fluffy clouds
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  [
    { x: 140, y: 75 },
    { x: 480, y: 55 },
    { x: 800, y: 85 },
  ].forEach((c) => {
    const cx = c.x + Math.sin(elapsedTime * 0.4 + c.x) * 12;
    ctx.beginPath();
    ctx.arc(cx, c.y, 24, 0, Math.PI * 2);
    ctx.arc(cx + 22, c.y - 6, 28, 0, Math.PI * 2);
    ctx.arc(cx + 46, c.y, 22, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawTopStarsAndMute() {
  // Star counter (no reading needed!)
  for (let i = 0; i < shapeItems.length; i++) {
    const sx = 44 + i * 48;
    const sy = 42;
    const earned = i < starsCollected;
    drawShape("star", sx, sy, 18, earned ? "#ffca3a" : "rgba(255,255,255,0.45)", "#ffffff", false);
  }

  // Big Mute / Unmute icon button
  ctx.save();
  ctx.fillStyle = isMuted ? "#ff595e" : "#8ac926";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(915, 42, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isMuted ? "🔇" : "🔊", 915, 43);
  ctx.restore();
}

function update(deltaTime) {
  elapsedTime += deltaTime;
  shapeItems.forEach((item) => {
    if (item.bounce > 0) {
      item.bounce = Math.max(0, item.bounce - deltaTime * 2.5);
    }
  });
  if (levelComplete) {
    celebrationStars.forEach((s) => {
      s.y += s.speed * deltaTime;
      if (s.y > GAME_HEIGHT + 20) s.y = -20;
    });
  }
}

function render() {
  drawBackground();
  drawTopStarsAndMute();

  if (!gameStarted) {
    drawCuteCharacter(GAME_WIDTH / 2, 185, true);

    // Big friendly green Play button (▶)
    const pulse = 1 + Math.sin(elapsedTime * 4) * 0.05;
    ctx.save();
    ctx.translate(GAME_WIDTH / 2, 340);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "#8ac926";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Play triangle icon
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(-16, -26);
    ctx.lineTo(28, 0);
    ctx.lineTo(-16, 26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // Friendly Rainbow Spectroscope Board
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(140, 125, 680, 190, 32);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Cute character cheering on the side
  drawCuteCharacter(76, 220, levelComplete);

  // Target shape slots
  shapeItems.forEach((item) => {
    drawShape(item.id, item.targetX, item.targetY, 40, "transparent", item.color, true);
  });

  // Draggable shapes
  shapeItems.forEach((item) => {
    if (item === draggingItem) return;
    const scale = 1 + item.bounce * 0.25;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(scale, scale);
    drawShape(item.id, 0, 0, 36, item.color, "#ffffff", false);
    ctx.restore();
  });

  // Draw currently dragged shape on top
  if (draggingItem) {
    ctx.save();
    ctx.translate(draggingItem.x, draggingItem.y);
    ctx.scale(1.15, 1.15);
    drawShape(draggingItem.id, 0, 0, 36, draggingItem.color, "#ffffff", false);
    ctx.restore();
  }

  // Cheerful celebration overlay when all 4 shapes are matched
  if (levelComplete) {
    celebrationStars.forEach((s) => {
      drawShape("star", s.x, s.y, s.size, s.color, "#ffffff", false);
    });

    // Big Replay button (↻)
    const pulse = 1 + Math.sin(elapsedTime * 5) * 0.05;
    ctx.save();
    ctx.translate(GAME_WIDTH / 2, 370);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "#ffca3a";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("↻", 0, 2);
    ctx.restore();
  }
}

function gameLoop(timestamp) {
  const deltaTime = Math.min(0.05, Math.max(0, (timestamp - lastTime) / 1000));
  lastTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  gameLoop(timestamp);
});

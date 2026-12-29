const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = 960;
const GAME_HEIGHT = 540;
const GAME_TITLE = "CRUCIBLE SPECTROSCOE G1298";

let lastTime = 0;
let elapsedTime = 0;

function update(deltaTime) {
  elapsedTime += deltaTime;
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
  });

  // Vertical exhaust pipes
  [110, 850].forEach((px) => {
    ctx.fillStyle = "#343b4a";
    ctx.fillRect(px, 50, 24, 290);
    ctx.fillStyle = "#4b556b";
    ctx.fillRect(px + 4, 50, 5, 290);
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

function render() {
  // Clear canvas
  ctx.fillStyle = "#111622";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  drawFoundryEnvironment();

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
  ctx.fillText("2D Adventure — Phase 02: Foundry Smelting Hall", GAME_WIDTH / 2, 148);
  ctx.restore();
}

function gameLoop(timestamp) {
  const deltaTime = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  gameLoop(timestamp);
});

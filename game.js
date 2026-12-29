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

function render() {
  // Clear canvas
  ctx.fillStyle = "#111622";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Subtle background grid
  ctx.strokeStyle = "rgba(88, 166, 255, 0.06)";
  ctx.lineWidth = 1;
  const gridSize = 40;
  for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, GAME_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= GAME_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }

  // Title text
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#e6edf3";
  ctx.font = "bold 42px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.shadowColor = "rgba(88, 166, 255, 0.45)";
  ctx.shadowBlur = 16;
  ctx.fillText(GAME_TITLE, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 16);

  // Subtitle
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#8b949e";
  ctx.font = "16px 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  ctx.fillText("2D Adventure — Phase 1 Initialized", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 28);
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

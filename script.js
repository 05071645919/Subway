const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");

let dpr = window.devicePixelRatio || 1;

function resize() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener("resize", resize);

// Basit 3D benzeri değerler
const LANES = [-1, 0, 1];
let player = {
  laneIndex: 1,
  y: 0.0,          // dikey eksen (zıplama)
  vy: 0.0,
  isGrounded: true,
  z: 4.0,          // oyuncunun ileri konumu (kamera arkada)
};

let worldZ = 0;     // dünya ofseti
let speed = 10;     // saniyede kaç birim ileri gidiyor
let score = 0;
let highScore = parseInt(localStorage.getItem("lowpolyRunnerHighScore") || "0");
highScoreEl.textContent = highScore;

let obstacles = [];
let lastSpawn = 0;
let running = true;

function spawnObstacle() {
  const laneIndex = Math.floor(Math.random() * LANES.length);
  const kind = Math.random() < 0.5 ? "box" : "train";
  obstacles.push({
    laneIndex,
    z: player.z + 25 + Math.random() * 15,
    kind,
  });
}

function projectPoint(x, y, z) {
  // Kamera 0,0,0; ileri +z
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const fov = 70 * Math.PI / 180;
  const scale = 1 / Math.tan(fov / 2);
  const depth = z - worldZ;

  if (depth <= 0.1) return { x: width / 2, y: height, visible: false };

  const px = (x * scale) / depth;
  const py = (y * scale) / depth;

  const screenX = width / 2 + px * width * 0.4;
  const screenY = height * 0.25 + py * height * 0.7;

  return { x: screenX, y: screenY, depth, visible: true };
}

function drawBackground() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  // Gökyüzü / tünel
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#11172d");
  g.addColorStop(0.4, "#060919");
  g.addColorStop(1, "#000000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Binalar
  ctx.fillStyle = "#151b30";
  for (let i = 0; i < 10; i++) {
    const bw = 50 + Math.random() * 40;
    const bh = 120 + Math.random() * 80;
    const bx = (i % 2 === 0) ? 10 + i * 20 : w - bw - 10 - i * 10;
    const by = h - bh - 60;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(bx, by, bw, bh);
  }
  ctx.globalAlpha = 1;
}

function drawTracks() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  const trackZStart = player.z;
  const trackZEnd = player.z + 60;
  const step = 2;

  for (let z = trackZStart; z < trackZEnd; z += step) {
    for (let laneX of LANES) {
      const xLeft = laneX - 0.45;
      const xRight = laneX + 0.45;

      const p1 = projectPoint(xLeft, 0, z);
      const p2 = projectPoint(xRight, 0, z);
      const p3 = projectPoint(xLeft, 0, z + step);
      const p4 = projectPoint(xRight, 0, z + step);

      ctx.fillStyle = "#1c252f";
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Raylar
  ctx.strokeStyle = "#b0bec5";
  ctx.lineWidth = 2;
  for (let laneX of LANES) {
    const offset = 0.2;
    const xLeft = laneX - offset;
    const xRight = laneX + offset;

    const pTopL = projectPoint(xLeft, 0, player.z);
    const pBotL = projectPoint(xLeft, 0, player.z + 60);
    const pTopR = projectPoint(xRight, 0, player.z);
    const pBotR = projectPoint(xRight, 0, player.z + 60);

    ctx.beginPath();
    ctx.moveTo(pTopL.x, pTopL.y);
    ctx.lineTo(pBotL.x, pBotL.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pTopR.x, pTopR.y);
    ctx.lineTo(pBotR.x, pBotR.y);
    ctx.stroke();
  }
}

function drawObstacle(o) {
  const laneX = LANES[o.laneIndex];
  const baseWidth = o.kind === "train" ? 1.2 : 0.7;
  const baseHeight = o.kind === "train" ? 1.0 : 0.6;
  const topHeight = baseHeight + 1.2;

  const pBase = projectPoint(laneX, 0, o.z);
  const pTopFront = projectPoint(laneX, baseHeight, o.z);
  const pTopBack = projectPoint(laneX, topHeight, o.z);

  if (!pBase.visible) return;

  const size = Math.max(30, 160 / pBase.depth);

  ctx.save();
  ctx.translate(pBase.x, pBase.y);

  // Gölge
  ctx.beginPath();
  ctx.ellipse(0, 10, size * 0.7, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fill();

  // Gövde
  const grad = ctx.createLinearGradient(-size / 2, -size, size / 2, size);
  if (o.kind === "train") {
    grad.addColorStop(0, "#4fc3f7");
    grad.addColorStop(0.5, "#0288d1");
    grad.addColorStop(1, "#01579b");
  } else {
    grad.addColorStop(0, "#ffab91");
    grad.addColorStop(0.5, "#ff7043");
    grad.addColorStop(1, "#e64a19");
  }
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size, size, size * 1.1, 12);
  ctx.fill();

  // Ön parlama
  const g2 = ctx.createLinearGradient(0, -size, 0, 0);
  g2.addColorStop(0, "rgba(255,255,255,0.8)");
  g2.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g2;
  roundRect(ctx, -size / 2 + 4, -size + 4, size - 8, size * 0.5, 10);
  ctx.fill();

  ctx.restore();
}

function drawPlayer(time) {
  const laneX = LANES[player.laneIndex];
  const baseZ = player.z;
  const bodyHeight = 1.4;
  const headSize = 0.45;

  const bodyP = projectPoint(laneX, bodyHeight, baseZ);
  if (!bodyP.visible) return;

  const w = Math.max(30, 160 / bodyP.depth);
  const h = w * 1.4;

  const yOffset = -player.y * 15;

  ctx.save();
  ctx.translate(bodyP.x, bodyP.y + yOffset);

  // Gölge
  ctx.beginPath();
  ctx.ellipse(0, h * 0.55, w * 0.7, h * 0.25, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fill();

  // Bacak animasyonu
  const t = time / 120;
  const legSwing = Math.sin(t) * 6;

  ctx.strokeStyle = "#ffcc80";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-w * 0.15, h * 0.2);
  ctx.lineTo(-w * 0.15 + legSwing, h * 0.45);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(w * 0.15, h * 0.2);
  ctx.lineTo(w * 0.15 - legSwing, h * 0.45);
  ctx.stroke();

  // Gövde
  const gBody = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  gBody.addColorStop(0, "#fff59d");
  gBody.addColorStop(0.4, "#ffeb3b");
  gBody.addColorStop(1, "#fbc02d");
  ctx.fillStyle = gBody;
  roundRect(ctx, -w / 2, -h / 2, w, h * 0.75, 14);
  ctx.fill();

  // Baş
  const headR = w * 0.3;
  ctx.beginPath();
  ctx.arc(0, -h * 0.45, headR, 0, Math.PI * 2);
  const gHead = ctx.createRadialGradient(-headR * 0.25, -h * 0.5, headR * 0.1, 0, -h * 0.45, headR);
  gHead.addColorStop(0, "#ffe0b2");
  gHead.addColorStop(1, "#ffb74d");
  ctx.fillStyle = gHead;
  ctx.fill();

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const min = Math.min(w, h);
  if (r > min / 2) r = min / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// Fizik ve oyun güncelleme
let lastTime = 0;
function update(dt) {
  if (!running) return;

  const dtSec = dt / 1000;
  worldZ += speed * dtSec;
  player.z += speed * dtSec; // oyuncu ileri gidiyor

  // Yerçekimi
  const gravity = 30;
  if (!player.isGrounded) {
    player.vy -= gravity * dtSec;
    player.y += player.vy * dtSec;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.isGrounded = true;
    }
  }

  // Engeller
  obstacles = obstacles.filter(o => o.z > player.z - 5);
  if (performance.now() - lastSpawn > 900) {
    spawnObstacle();
    lastSpawn = performance.now();
  }

  // Çarpışma
  for (let o of obstacles) {
    const dz = o.z - player.z;
    if (Math.abs(dz) < 1.2 && o.laneIndex === player.laneIndex && player.y < 0.8) {
      running = false;
      const finalScore = Math.floor(score);
      if (finalScore > highScore) {
        highScore = finalScore;
        localStorage.setItem("lowpolyRunnerHighScore", highScore);
        highScoreEl.textContent = highScore;
        alert("Yeni rekor! Skor: " + finalScore);
      } else {
        alert("Çarpıldın! Skor: " + finalScore + "\nSayfayı yenileyerek tekrar oyna.");
      }
      break;
    }
  }

  // Skor
  score += dtSec * 20;
  scoreEl.textContent = Math.floor(score);
}

function loop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = timestamp - lastTime;
  lastTime = timestamp;

  update(dt);
  draw(timestamp);

  requestAnimationFrame(loop);
}

function draw(time) {
  drawBackground();
  drawTracks();

  // Engelleri uzaklığa göre sırala
  obstacles.sort((a, b) => b.z - a.z);
  for (let o of obstacles) drawObstacle(o);

  drawPlayer(time);
}

// Kontroller
let touchStartX = null;
let touchStartY = null;
canvas.addEventListener("touchstart", (e) => {
  const t = e.touches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
});

canvas.addEventListener("touchend", (e) => {
  if (touchStartX === null || touchStartY === null) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (Math.max(absX, absY) < 40) {
    touchStartX = touchStartY = null;
    return;
  }

  if (absX > absY) {
    // yatay swipe
    if (dx < 0 && player.laneIndex > 0) player.laneIndex--;
    else if (dx > 0 && player.laneIndex < LANES.length - 1) player.laneIndex++;
  } else {
    // dikey swipe
    if (dy < 0 && player.isGrounded) {
      // zıpla
      player.isGrounded = false;
      player.vy = 12;
    }
  }

  touchStartX = touchStartY = null;
});

// Klavye
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    if (player.laneIndex > 0) player.laneIndex--;
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    if (player.laneIndex < LANES.length - 1) player.laneIndex++;
  } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
    if (player.isGrounded) {
      player.isGrounded = false;
      player.vy = 12;
    }
  }
});

requestAnimationFrame(loop);

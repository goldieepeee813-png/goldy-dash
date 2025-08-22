// Goldy Dash - Endless Runner (Web v1)
// Controls:
//  - Jump: Space / W / ArrowUp (tap upper half on mobile)
//  - Slide (hold): Shift / S / ArrowDown (tap & hold lower half on mobile)
//  - Pause: P
//  - Restart: R
// Features: fullscreen scaling, parallax background, coins, obstacles, speed-up, score & high score

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Game state
let state = 'title'; // 'title', 'playing', 'paused', 'gameover'
let score = 0;
let high = Number(localStorage.getItem('goldyDashHighScore') || 0);
let time = 0;

// World
let speed = 8;             // base ground scroll speed
let speedIncrease = 0.002; // difficulty ramp per frame
let gravity = 0.9;
let groundHeight = 0.22;   // % of screen height
let groundY = () => canvas.height * (1 - groundHeight);

// Parallax layers (simple colored bands / stars)
const layers = [
  { speed: 0.2, color: '#0e1430', x: 0, h: 1.0 }, // deep sky
  { speed: 0.6, color: '#101a44', x: 0, h: 0.85 }, // horizon
  { speed: 1.0, color: '#132055', x: 0, h: 0.7 },  // near bg
];

// Player
const player = {
  x: () => canvas.width * 0.18,
  y: 0,
  w: () => Math.max(40, canvas.width * 0.04),
  hStand: () => Math.max(50, canvas.height * 0.09),
  hSlide: () => Math.max(30, canvas.height * 0.06),
  vy: 0,
  sliding: false,
  onGround: false,
  color: '#ffd84d' // gold
};

// Obstacles & coins
let obstacles = [];
let coins = [];
let lastObsAt = 0;
let lastCoinAt = 0;

// Input
const keys = {};
let touchSliding = false;
let touchJumping = false;

window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (state === 'title' && (e.key === ' ' || e.key.toLowerCase() === 'w' || e.key === 'ArrowUp')) startGame();
  if (state === 'gameover' && (e.key.toLowerCase() === 'r')) startGame();
  if (e.key.toLowerCase() === 'p') togglePause();
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

// Touch: upper half jump, lower half slide (hold)
canvas.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  if (!t) return;
  const y = t.clientY;
  if (state === 'title') { startGame(); return; }
  if (state === 'gameover') { startGame(); return; }
  if (y < canvas.height / 2) { touchJumping = true; playerJump(); }
  else { touchSliding = true; }
}, {passive: true});

canvas.addEventListener('touchend', () => {
  touchJumping = false;
  touchSliding = false;
}, {passive: true});

function startGame() {
  state = 'playing';
  score = 0;
  time = 0;
  speed = 8;
  obstacles = [];
  coins = [];
  lastObsAt = 0;
  lastCoinAt = 0;
  player.vy = 0;
  player.sliding = false;
  player.y = groundY() - player.hStand();
}

function togglePause() {
  if (state === 'playing') state = 'paused';
  else if (state === 'paused') state = 'playing';
}

// Spawning helpers
function rand(min, max) { return Math.random() * (max - min) + min; }

function spawnObstacle() {
  const baseH = Math.max(30, canvas.height * rand(0.06, 0.1));
  const isTall = Math.random() < 0.5;
  const w = Math.max(30, canvas.width * rand(0.03, 0.05));
  const h = isTall ? baseH * 1.15 : baseH;
  const type = isTall ? 'box' : 'cone';
  obstacles.push({
    x: canvas.width + w,
    y: groundY() - h,
    w, h, type, color: isTall ? '#ff5c5c' : '#ff914d'
  });
}

function spawnCoinRow() {
  const n = Math.floor(rand(3, 6));
  const spacing = Math.max(24, canvas.width * 0.025);
  const baseY = groundY() - Math.max(50, canvas.height * rand(0.15, 0.35));
  let startX = canvas.width + Math.max(40, canvas.width * 0.05);
  for (let i = 0; i < n; i++) {
    coins.push({
      x: startX + i * spacing,
      y: baseY + Math.sin(i * 0.7) * Math.max(10, canvas.height * 0.02),
      r: Math.max(10, canvas.width * 0.012),
      grabbed: false
    });
  }
}

// Physics
function playerJump() {
  if (player.onGround && !player.sliding) {
    player.vy = -Math.max(12, canvas.height * 0.035);
    player.onGround = false;
  }
}

function updatePlayer() {
  // Input for keyboard
  if (state === 'playing') {
    if (keys[' '] || keys['arrowup'] || keys['w']) playerJump();
    const wantSlide = keys['shift'] || keys['arrowdown'] || keys['s'] || touchSliding;
    player.sliding = wantSlide && player.onGround;
  }

  // Apply gravity
  player.vy += gravity;
  player.y += player.vy;

  // Ground collision
  const targetH = player.sliding ? player.hSlide() : player.hStand();
  let ground = groundY() - targetH;
  if (player.y >= ground) {
    player.y = ground;
    player.vy = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
  }
}

// Movement of world objects
function updateWorld() {
  // Parallax
  layers.forEach(l => {
    l.x -= (speed * l.speed) * 0.4;
    if (l.x <= -canvas.width) l.x += canvas.width;
  });

  // Obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speed;
    if (o.x + o.w < 0) obstacles.splice(i, 1);
  }

  // Coins
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.x -= speed * 0.95;
    if (c.x + c.r < 0) coins.splice(i, 1);
  }

  // Spawns based on distance
  const dist = time; // use time as distance proxy
  if (dist - lastObsAt > Math.max(300, 900 - speed * 30)) {
    spawnObstacle();
    lastObsAt = dist;
  }
  if (dist - lastCoinAt > Math.max(250, 800 - speed * 25)) {
    spawnCoinRow();
    lastCoinAt = dist;
  }
}

// Collisions
function rectRect(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function circleRect(cx, cy, r, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return (dx*dx + dy*dy) <= r*r;
}

function handleCollisions() {
  const pw = player.w();
  const ph = player.sliding ? player.hSlide() : player.hStand();
  const pRect = { x: player.x(), y: player.y, w: pw, h: ph };

  // Obstacles => game over
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (rectRect(pRect, o)) {
      state = 'gameover';
      if (score > high) {
        high = score;
        localStorage.setItem('goldyDashHighScore', high);
      }
      return;
    }
  }

  // Coins => +1
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    if (circleRect(c.x, c.y, c.r, pRect.x, pRect.y, pRect.w, pRect.h)) {
      score += 1;
      coins.splice(i, 1);
    }
  }
}

// Drawing
function drawBackground() {
  // sky gradient
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#0a0f1f');
  g.addColorStop(1, '#0b1a2d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // parallax bands
  layers.forEach(l => {
    const h = canvas.height * l.h;
    ctx.fillStyle = l.color;
    ctx.fillRect(l.x, canvas.height - h, canvas.width, h);
    ctx.fillRect(l.x + canvas.width, canvas.height - h, canvas.width, h);
  });

  // ground
  ctx.fillStyle = '#1d2b3f';
  ctx.fillRect(0, groundY(), canvas.width, canvas.height - groundY());
  // ground stripe
  ctx.fillStyle = '#2a3c59';
  ctx.fillRect(0, groundY() - 6, canvas.width, 6);
}

function drawPlayer() {
  const w = player.w();
  const h = player.sliding ? player.hSlide() : player.hStand();
  // shimmer outline
  const t = performance.now() * 0.005;
  const hue = (t * 40) % 360;
  ctx.shadowColor = `hsl(${hue}, 90%, 60%)`;
  ctx.shadowBlur = Math.max(10, Math.min(30, canvas.width * 0.02));
  ctx.fillStyle = '#ffd84d';
  ctx.fillRect(player.x(), player.y, w, h);
  ctx.shadowBlur = 0;
  // face dot
  ctx.fillStyle = '#000';
  ctx.fillRect(player.x() + w*0.75, player.y + h*0.3, Math.max(3, w*0.06), Math.max(3, h*0.08));
}

function drawObstacles() {
  obstacles.forEach(o => {
    ctx.fillStyle = o.color;
    ctx.fillRect(o.x, o.y, o.w, o.h);
  });
}

function drawCoins() {
  coins.forEach(c => {
    // coin
    const t = performance.now() * 0.004;
    const pulse = 0.1 + 0.05 * Math.sin(t + c.x*0.01);
    ctx.beginPath();
    ctx.fillStyle = '#ffd84d';
    ctx.arc(c.x, c.y, c.r * (1 + pulse), 0, Math.PI * 2);
    ctx.fill();
    // coin shine
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(c.x - c.r*0.3, c.y - c.r*0.3, c.r*0.3, 0, Math.PI*2);
    ctx.fill();
  });
}

function drawHUD() {
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.floor(canvas.height/20)}px Arial`;
  ctx.fillText(`Score: ${score}`, 24, 40);
  ctx.font = `${Math.floor(canvas.height/28)}px Arial`;
  ctx.fillText(`High: ${high}`, 24, 80);

  // Watermark
  ctx.font = `${Math.floor(canvas.height/30)}px Arial`;
  const t = performance.now() * 0.003;
  const hue = (t * 60) % 360;
  ctx.fillStyle = `hsl(${hue}, 90%, 65%)`;
  const text = 'GoldyPorter';
  const tw = ctx.measureText(text).width;
  ctx.fillText(text, canvas.width - tw - 24, 40);
}

function drawTitle() {
  drawBackground();
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.floor(canvas.height/8)}px Arial`;
  const title = 'Goldy Dash';
  const tw = ctx.measureText(title).width;
  ctx.fillText(title, (canvas.width - tw)/2, canvas.height * 0.36);

  ctx.font = `${Math.floor(canvas.height/24)}px Arial`;
  const sub = 'Tap/Press SPACE to Start';
  const sw = ctx.measureText(sub).width;
  ctx.fillText(sub, (canvas.width - sw)/2, canvas.height * 0.5);

  // credit shimmer
  const t = performance.now() * 0.003;
  const hue = (t * 60) % 360;
  ctx.fillStyle = `hsl(${hue}, 90%, 65%)`;
  const cred = 'by GoldyPorter';
  const cw = ctx.measureText(cred).width;
  ctx.fillText(cred, (canvas.width - cw)/2, canvas.height * 0.6);
}

function drawGameOver() {
  drawBackground();
  drawObstacles();
  drawCoins();
  drawPlayer();
  drawHUD();
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.floor(canvas.height/10)}px Arial`;
  const over = 'Game Over';
  const ow = ctx.measureText(over).width;
  ctx.fillText(over, (canvas.width - ow)/2, canvas.height * 0.45);

  ctx.font = `${Math.floor(canvas.height/26)}px Arial`;
  const sub = 'Press R or Tap to Restart';
  const sw = ctx.measureText(sub).width;
  ctx.fillText(sub, (canvas.width - sw)/2, canvas.height * 0.55);
}

// Main loop
function loop() {
  requestAnimationFrame(loop);

  if (state === 'paused') {
    // dimmed pause
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = `${Math.floor(canvas.height/12)}px Arial`;
    const txt = 'Paused';
    const tw = ctx.measureText(txt).width;
    ctx.fillText(txt, (canvas.width - tw)/2, canvas.height*0.5);
    return;
  }

  if (state === 'title') {
    drawTitle();
    return;
  }

  if (state === 'gameover') {
    drawGameOver();
    return;
  }

  // Playing
  time += speed;
  speed += speedIncrease; // ramp
  drawBackground();
  updatePlayer();
  updateWorld();
  handleCollisions();
  drawObstacles();
  drawCoins();
  drawPlayer();
  drawHUD();
}
loop();

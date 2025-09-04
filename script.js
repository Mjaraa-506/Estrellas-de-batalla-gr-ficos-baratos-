/* Estrellas de Batalla – juego completo básico, responsivo y listo para Netlify */
const qs = s => document.querySelector(s);
const screens = {
  start: qs('#screen-start'),
  select: qs('#screen-select'),
  how: qs('#screen-how'),
  score: qs('#screen-score'),
  game: qs('#screen-game'),
  over: qs('#screen-over')
};
function show(id){ Object.values(screens).forEach(el=>el.classList.remove('active')); screens[id].classList.add('active'); }

let heroId = localStorage.getItem('heroId') || 'arquero';
let round = 1, enemiesLeft = 0;
let game, ctx, W, H, images={}, scale=1;

// Botones menú
qs('#btnPlay').onclick = ()=> startGame();
qs('#btnChoose').onclick = ()=> show('select');
qs('#btnHow').onclick = ()=> show('how');
qs('#btnScore').onclick = ()=>{ renderScores(); show('score'); };
document.querySelectorAll('.back').forEach(b=>b.onclick=()=> show('start'));
qs('#btnRetry').onclick = ()=> startGame();
screens.select.querySelectorAll('.card').forEach(c=>c.onclick=()=>{
  heroId = c.dataset.id; localStorage.setItem('heroId', heroId);
  startGame();
});

// Scoreboard (localStorage)
function getScores(){ try { return JSON.parse(localStorage.getItem('scores')||'[]'); } catch { return []; } }
function pushScore(r){
  const name = localStorage.getItem('playerName') || 'Jugador';
  const list = getScores(); list.push({name, rounds:r, t:Date.now()});
  list.sort((a,b)=> b.rounds - a.rounds || a.t - b.t);
  localStorage.setItem('scores', JSON.stringify(list.slice(0,10)));
}
function renderScores(){
  const ol = qs('#scoreList'); ol.innerHTML = '';
  getScores().forEach((s,i)=>{
    const li = document.createElement('li');
    li.textContent = `${i+1}. ${s.name} — ${s.rounds} rondas`;
    ol.appendChild(li);
  });
}

// Assets
const toLoad = {
  hero_arquero: 'assets/arquero.png',
  hero_guerrero: 'assets/guerrero.png',
  hero_mago: 'assets/mago.png',
  enemy: 'assets/enemigo.png',
  bullet_arrow: 'assets/flecha.png',
  bullet_magic: 'assets/bola_magica.png',
  bullet_slash: 'assets/slash.png'
};
let loaded=false;
function loadImages(cb){
  let n=0, total=Object.keys(toLoad).length;
  for(const k in toLoad){
    const img = new Image();
    img.onload=()=>{ if(++n===total){ loaded=true; cb(); } };
    img.src = toLoad[k]; images[k]=img;
  }
}

// Entities
class Entity{
  constructor(x,y,r,sprite){ this.x=x; this.y=y; this.r=r; this.sprite=sprite; this.dead=false; }
  draw(){
    const s = this.sprite;
    const w = s.width*0.7*scale, h = s.height*0.7*scale;
    ctx.drawImage(s, this.x-w/2, this.y-h/2, w, h);
  }
}
class Hero extends Entity{
  constructor(){
    super(W/2,H/2,24*scale, images['hero_'+heroId]);
    this.speed = 2.6*scale;
    this.dir = {x:1,y:0}; this.cd=0;
  }
  update(dt){
    const mv = getMoveVector();
    this.x += mv.x * this.speed * dt * 60;
    this.y += mv.y * this.speed * dt * 60;
    this.x = Math.max(24, Math.min(W-24, this.x));
    this.y = Math.max(24, Math.min(H-24, this.y));
    const aim = getAimVector();
    if(aim.mag>0.2){ this.dir = {x:aim.x, y:aim.y}; }
    this.cd = Math.max(0, this.cd - dt);
    if(isShooting() && this.cd<=0){
      bullets.push(new Bullet(this.x, this.y, this.dir.x, this.dir.y, heroId));
      this.cd = 0.22;
    }
  }
}
class Bullet extends Entity{
  constructor(x,y,dx,dy, type){
    const spr = type==='mago' ? images.bullet_magic : (type==='guerrero' ? images.bullet_slash : images.bullet_arrow);
    super(x,y,8*scale, spr); this.dx=dx; this.dy=dy; this.speed=7.2*scale;
  }
  update(dt){
    this.x += this.dx * this.speed * dt * 60;
    this.y += this.dy * this.speed * dt * 60;
    if(this.x<0||this.y<0||this.x>W||this.y>H) this.dead=true;
  }
}
class Enemy extends Entity{
  constructor(x,y){ super(x,y,22*scale, images.enemy); this.speed = (1.2 + 0.18*round)*scale; }
  update(dt){
    const dx = hero.x - this.x, dy = hero.y - this.y;
    const m = Math.hypot(dx,dy) || 1;
    this.x += (dx/m) * this.speed * dt * 60;
    this.y += (dy/m) * this.speed * dt * 60;
  }
}

// Input: joysticks
const joyL = qs('#joystickL'), joyR = qs('#joystickR');
let mvVec = {x:0,y:0}, aimVec={x:1,y:0,mag:0}, shoot=false;
function setupJoysticks(){
  const rect = el => el.getBoundingClientRect();
  const knobs = {L: joyL.querySelector('.knob'), R: joyR.querySelector('.knob')};
  function bind(el, side){
    el.addEventListener('touchstart', e=>e.preventDefault(), {passive:false});
    el.addEventListener('touchmove', onMove, {passive:false});
    el.addEventListener('touchend', ()=>{ setVec(side,0,0); resetKnob(side); }, {passive:false});
    el.addEventListener('touchcancel', ()=>{ setVec(side,0,0); resetKnob(side); }, {passive:false});
    function onMove(e){
      e.preventDefault();
      const t = e.touches[0];
      const r = rect(el);
      const cx=r.left+r.width/2, cy=r.top+r.height/2;
      const dx = (t.clientX - cx), dy = (t.clientY - cy);
      const max = r.width*0.42;
      const m = Math.hypot(dx,dy) || 1;
      const cl = Math.min(m, max);
      const nx = dx/m*cl, ny = dy/m*cl;
      knobs[side].style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
      const vx = dx/max, vy = dy/max;
      setVec(side, vx, vy);
    }
  }
  function setVec(side,x,y){
    if(side==='L'){ mvVec={x:clamp(x,-1,1), y:clamp(y,-1,1)}; }
    else{ aimVec={x:clamp(x,-1,1), y:clamp(y,-1,1), mag:Math.min(1,Math.hypot(x,y))}; shoot = aimVec.mag>0.25; }
  }
  function resetKnob(side){ knobs[side].style.transform = 'translate(-50%,-50%)'; }
  bind(joyL,'L'); bind(joyR,'R');
}
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function getMoveVector(){ return mvVec; }
function getAimVector(){ return aimVec; }
function isShooting(){ return shoot || mouseDown; }

// Keyboard + mouse (desktop fallback)
let keys={}, mouse={x:0,y:0}, mouseDown=false;
addEventListener('keydown',e=>keys[e.key]=true);
addEventListener('keyup',e=>keys[e.key]=false);
function kbMove(){
  const x = (keys['ArrowRight']||keys['d']) - (keys['ArrowLeft']||keys['a']);
  const y = (keys['ArrowDown']||keys['s']) - (keys['ArrowUp']||keys['w']);
  const m = Math.hypot(x,y)||1;
  mvVec = {x:x/m, y:y/m};
}
const canvas = qs('#game');
canvas.addEventListener('mousemove', e=>{
  const r = canvas.getBoundingClientRect();
  mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  if(hero){
    const dx=mouse.x-hero.x, dy=mouse.y-hero.y, m=Math.hypot(dx,dy)||1;
    aimVec = {x:dx/m, y:dy/m, mag:1};
  }
});
canvas.addEventListener('mousedown', ()=>mouseDown=true);
canvas.addEventListener('mouseup', ()=>mouseDown=false);

// Game state
let hero, enemies=[], bullets=[], last=0, raf;
let W=0, H=0;
function startGame(){
  if(!loaded){ loadImages(()=>startGame()); return; }
  show('game');
  game = canvas; ctx = game.getContext('2d');
  resize(); setupJoysticks();
  round=1; spawnRound();
  last=performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
}
function spawnRound(){
  hero = new Hero(); enemies=[]; bullets=[];
  const count = 4 + round*2;
  enemiesLeft = count;
  for(let i=0;i<count;i++){
    const x=Math.random()*W, y=Math.random()*H;
    if(Math.hypot(x-W/2,y-H/2)<150){ i--; continue; }
    enemies.push(new Enemy(x,y));
  }
  qs('#lblRound').textContent = `Ronda ${round}`;
  qs('#lblLeft').textContent = `Enemigos: ${enemiesLeft}`;
}
function loop(ts){
  const dt = Math.min(0.05, (ts-last)/1000); last=ts;
  if(!('ontouchstart' in window)) kbMove();
  update(dt); draw();
  raf = requestAnimationFrame(loop);
}
function update(dt){
  hero.update(dt);
  bullets.forEach(b=>b.update(dt));
  enemies.forEach(e=>e.update(dt));
  // Bullet-enemy collisions
  bullets.forEach(b=>{
    enemies.forEach(e=>{
      if(!e.dead && Math.hypot(b.x-e.x,b.y-e.y) < e.r+10*scale){ e.dead=true; b.dead=true; enemiesLeft--; }
    });
  });
  enemies = enemies.filter(e=>!e.dead);
  bullets = bullets.filter(b=>!b.dead);
  qs('#lblLeft').textContent = `Enemigos: ${enemiesLeft}`;
  // Enemy touches hero
  for(const e of enemies){
    if(Math.hypot(e.x-hero.x,e.y-hero.y) < e.r+18*scale){ gameOver(); return; }
  }
  // Round clear
  if(enemiesLeft<=0){ round++; spawnRound(); }
}
function draw(){
  ctx.clearRect(0,0,W,H);
  // soft grid over tiled background
  ctx.save();
  ctx.strokeStyle='rgba(255,255,255,0.05)';
  for(let x=0;x<W;x+=40*scale){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
  for(let y=0;y<H;y+=40*scale){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }
  ctx.restore();
  hero.draw();
  bullets.forEach(b=>b.draw());
  enemies.forEach(e=>e.draw());
}
function gameOver(){
  cancelAnimationFrame(raf);
  pushScore(round-1);
  qs('#overRounds').textContent = (round-1);
  show('over');
}

// Resize responsivo
function resize(){
  const dpr = Math.min(2, window.devicePixelRatio||1);
  const vw = window.innerWidth, vh = window.innerHeight;
  canvas.width = vw*dpr; canvas.height = vh*dpr;
  canvas.style.width = vw+'px'; canvas.style.height = vh+'px';
  ctx && ctx.setTransform(dpr,0,0,dpr,0,0);
  W = vw; H = vh;
  // Escala relativa a 800x600
  scale = Math.max(0.7, Math.min(1.6, Math.min(W/800, H/600)));
}
addEventListener('resize', resize);

// Inicio
show('start');

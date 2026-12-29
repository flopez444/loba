
(function(){
'use strict';

// ---------- Canvas / view ----------
var canvas = document.getElementById('game');
var ctx = canvas.getContext('2d');
var shell = document.getElementById('gameShell');
var view = { w: 960, h: 600, dpr: 1, zoom: 1 };
var WORLD = { w: 1200, h: 760 };

function resize(){
  var r = shell.getBoundingClientRect();
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(320, Math.round(r.width * view.dpr));
  canvas.height = Math.max(300, Math.round(canvas.clientHeight * view.dpr));
  view.w = r.width;
  view.h = canvas.clientHeight;
  view.zoom = view.w < 560 ? 1.3 : (view.w < 900 ? 1.1 : 1);
}
window.addEventListener('resize', resize);

// ---------- DOM ----------
function el(id){ return document.getElementById(id); }
var coinEl = el('coinCount'), heartsEl = el('hearts'), waveEl = el('waveCount'), koEl = el('koCount');
var clueEl = el('clueCount'), carryStat = el('carryStat'), carryName = el('carryName');
var banner = el('banner'), bannerTitle = el('bannerTitle'), bannerText = el('bannerText');
var menuOverlay = el('menuOverlay'), howOverlay = el('howOverlay'), endOverlay = el('endOverlay');
var endTitle = el('endTitle'), endText = el('endText');
var storyOverlay = el('storyOverlay'), storyKicker = el('storyKicker'), storyTitle = el('storyTitle'),
    storyText = el('storyText'), storyPageEl = el('storyPage'),
    storyNextBtn = el('storyNextBtn'), storySkipBtn = el('storySkipBtn');
var storyObjectiveEl = el('storyObjective'), clueListEl = el('clueList');
var dlgBox = el('dialogue'), dlgWho = el('dlgWho'), dlgWhat = el('dlgWhat');
var muteBtn = el('muteBtn'), menuSoundBtn = el('menuSoundBtn'), optionsBtn = el('optionsBtn');

var bannerTimer = null;
function showBanner(title, text, ms){
  bannerTitle.textContent = title;
  bannerText.textContent = text || '';
  banner.classList.add('show');
  if (bannerTimer) window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(function(){ banner.classList.remove('show'); }, ms || 3000);
}
function focusGame(){
  try { canvas.focus({ preventScroll: true }); } catch(err) { try { canvas.focus(); } catch(err2){} }
}

// ---------- Audio: tiny synth SFX + a looping street tune ----------
// Everything is generated in code — no audio files — so the single HTML
// file plays anywhere, including straight off a Google Drive download.
var AC = null, masterGain = null, muted = false, musicOn = false, musicTimer = null, musicStep = 0;
function ensureAudio(){
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = AC.createGain();
    masterGain.gain.value = muted ? 0 : 0.16;
    masterGain.connect(AC.destination);
    startMusic();
  } catch(err) { AC = null; }
}
function tone(f0, f1, dur, type, vol, delay){
  if (!AC || muted) return;
  var t = AC.currentTime + (delay || 0);
  var o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol || 0.4, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(masterGain);
  o.start(t); o.stop(t + dur + 0.02);
}
function noiseHit(dur, freq, vol, type){
  if (!AC || muted) return;
  var t = AC.currentTime, len = Math.max(1, Math.floor(AC.sampleRate * dur));
  var buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  var src = AC.createBufferSource(); src.buffer = buf;
  var f = AC.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 800;
  var g = AC.createGain(); g.gain.value = vol || 0.4;
  src.connect(f); f.connect(g); g.connect(masterGain);
  src.start(t);
}
var sfx = {
  click:  function(){ tone(660, 660, 0.05, 'square', 0.25); },
  talk:   function(){ tone(520, 640, 0.06, 'square', 0.22); },
  punch:  function(){ noiseHit(0.08, 900, 0.5, 'bandpass'); tone(180, 90, 0.08, 'triangle', 0.4); },
  whiff:  function(){ noiseHit(0.05, 1600, 0.18, 'highpass'); },
  breakIt:function(){ noiseHit(0.22, 500, 0.55, 'lowpass'); tone(140, 60, 0.2, 'sawtooth', 0.3); },
  crack:  function(){ noiseHit(0.1, 700, 0.4, 'bandpass'); },
  coin:   function(){ tone(988, 988, 0.06, 'square', 0.3); tone(1319, 1319, 0.12, 'square', 0.3, 0.06); },
  heart:  function(){ tone(523, 523, 0.09, 'triangle', 0.45); tone(784, 784, 0.14, 'triangle', 0.45, 0.09); },
  pickup: function(){ tone(740, 990, 0.07, 'triangle', 0.35); },
  throwIt:function(){ noiseHit(0.12, 1200, 0.25, 'highpass'); },
  hurt:   function(){ tone(240, 70, 0.22, 'sawtooth', 0.5); noiseHit(0.14, 350, 0.45, 'lowpass'); },
  fine:   function(){ tone(392, 392, 0.11, 'square', 0.35); tone(330, 330, 0.11, 'square', 0.35, 0.11); tone(262, 262, 0.18, 'square', 0.35, 0.22); },
  ko:     function(){ tone(330, 330, 0.07, 'triangle', 0.5); tone(440, 440, 0.07, 'triangle', 0.5, 0.07); tone(660, 660, 0.12, 'triangle', 0.5, 0.14); },
  wave:   function(){ tone(262, 262, 0.09, 'triangle', 0.45); tone(392, 392, 0.09, 'triangle', 0.45, 0.09); tone(523, 523, 0.14, 'triangle', 0.45, 0.18); }
};
// NES-style street loop: a bouncy bass line + sparse lead, scheduled a
// step at a time so Exit / mute can stop it dead.
var BASS = [131,0,131,0, 165,0,131,0, 196,0,196,0, 165,0,147,0,
            131,0,131,0, 165,0,131,0, 220,0,196,0, 165,0,147,0];
var LEAD = [523,0,0,659, 0,0,784,0, 659,0,587,0, 523,0,0,0,
            523,0,0,659, 0,0,880,0, 784,0,659,0, 587,0,0,0];
function musicTick(){
  if (!AC || muted) return;
  var i = musicStep % 32;
  if (BASS[i]) tone(BASS[i], BASS[i], 0.11, 'triangle', 0.5);
  if (LEAD[i]) tone(LEAD[i], LEAD[i], 0.1, 'square', 0.13);
  if (i % 8 === 4) noiseHit(0.03, 6000, 0.05, 'highpass');
  musicStep++;
}
function startMusic(){
  if (musicTimer || !AC) return;
  musicOn = true;
  musicTimer = window.setInterval(musicTick, 150);
}
function stopMusic(){
  musicOn = false;
  if (musicTimer) { window.clearInterval(musicTimer); musicTimer = null; }
}
function setMuted(m){
  muted = m;
  muteBtn.textContent = muted ? 'Snd off' : 'Snd on';
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  menuSoundBtn.textContent = muted ? 'Sound: off' : 'Sound: on';
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.16;
  if (muted) stopMusic(); else if (AC) startMusic();
}

// ---------- Characters ----------
var CHARS = {
  geo:      { name:'Geo',      skin:'#e0a878', hair:'#17121a', style:'long',    top:'#f2ede6', pants:'#1d1d24', scale:1 },
  fernando: { name:'Fernando', skin:'#9c6642', hair:'#37302c', style:'glasses', top:'#22252a', pants:'#263238', scale:1.13 },
  bruce:    { name:'Bruce',    skin:'#c98d64', hair:'#6b4423', style:'short',   top:'#37a05a', pants:'#37474f', scale:1.07 },
  mel:      { name:'Mel',      skin:'#7a4a2d', hair:'#171217', style:'curly',   top:'#845ec2', pants:'#2d3142', scale:1 },
  valentim: { name:'Valentim', skin:'#a96f45', hair:'#4a4642', style:'bald',    top:'#4f6b43', pants:'#263238', scale:1.04 },
  guilherme:{ name:'Guilherme', skin:'#8d5a33', hair:'#17110e', style:'neat',   top:'#31517a', pants:'#1f2d3d', scale:1.02 },
  gabriel:  { name:'Gabriel',  skin:'#c98a5e', hair:'#191512', style:'round',   top:'#232326', pants:'#3a3f4a', scale:1.01 },
  barista:  { name:'Barista',  skin:'#8a5a3b', hair:'#3a2418', style:'bun',     top:'#fff4e0', pants:'#5d4037', scale:1 },
  cashier:  { name:'Cashier',  skin:'#6f4630', hair:'#14100e', style:'cap',     top:'#f4a259', pants:'#37474f', scale:1 },
  marta:    { name:'Dona Marta', skin:'#caa06a', hair:'#e8e2d4', style:'bun',   top:'#a03d5c', pants:'#4a3049', scale:0.98 },
  jorge:    { name:'Seu Jorge', skin:'#7a4a2d', hair:'#5a5148', style:'cap',    top:'#6b705c', pants:'#3d3a33', scale:1 },
  thug:     { name:'Thug',     skin:'#b77948', hair:'#39d353', style:'mohawk',  top:'#20242a', pants:'#3b2f2f', scale:1.05 },
  pickpocket:{ name:'Pickpocket', skin:'#6f4a32', hair:'#2d2430', style:'hood', top:'#4a4458', pants:'#22202a', scale:0.97 }
};
var DIRS = { down:{x:0,y:1}, up:{x:0,y:-1}, left:{x:-1,y:0}, right:{x:1,y:0} };

function makeActor(kind, x, y){
  var c = CHARS[kind];
  return {
    kind: kind, cfg: c, x: x, y: y, r: 14 * (c.scale || 1),
    dir: 'down', dx: 0, dy: 1, moving: false, anim: Math.random() * 6,
    punchT: 0, punchDur: 0.26, punchHitDone: true, cooldown: 0,
    hitT: 0, vx: 0, vy: 0
  };
}

// ---------- World solids ----------
var SOLIDS = [
  { t:'r', x:35,  y:55,  w:300, h:205, id:'cafe' },
  { t:'r', x:390, y:60,  w:230, h:190, id:'clinic' },
  { t:'r', x:650, y:85,  w:118, h:150, id:'house1' },
  { t:'r', x:788, y:85,  w:118, h:150, id:'house2' },
  { t:'r', x:932, y:78,  w:92,  h:132, id:'stall1' },
  { t:'r', x:1044,y:78,  w:98,  h:132, id:'stall2' },
  { t:'r', x:622, y:392, w:126, h:46,  id:'bus' },
  { t:'c', x:70,  y:462, r:8,  id:'lamp1' },
  { t:'c', x:1130,y:462, r:8,  id:'lamp2' }
];
var CAFE_SOLIDS = [
  { t:'r', x:0,   y:424, w:288, h:36, id:'cafe-wall-l' },
  { t:'r', x:392, y:424, w:288, h:36, id:'cafe-wall-r' },
  { t:'r', x:70,  y:112, w:340, h:42, id:'cafe-counter' },
  { t:'r', x:516, y:100, w:104, h:42, id:'cafe-case' },
  { t:'c', x:150, y:282, r:22, id:'cafe-t1' },
  { t:'c', x:332, y:302, r:22, id:'cafe-t2' },
  { t:'c', x:512, y:272, r:22, id:'cafe-t3' },
  { t:'c', x:58,  y:392, r:12, id:'cafe-plant1' },
  { t:'c', x:622, y:392, r:12, id:'cafe-plant2' }
];
var HOUSE_SOLIDS = [
  { t:'r', x:0,   y:404, w:268, h:36, id:'house-wall-l' },
  { t:'r', x:372, y:404, w:268, h:36, id:'house-wall-r' },
  { t:'r', x:36,  y:82,  w:122, h:64, id:'house-bed' },
  { t:'r', x:228, y:86,  w:152, h:46, id:'house-sofa' },
  { t:'r', x:466, y:82,  w:134, h:44, id:'house-desk' },
  { t:'r', x:36,  y:282, w:112, h:40, id:'house-kitchen' },
  { t:'r', x:556, y:176, w:46,  h:112, id:'house-shelf' },
  { t:'c', x:520, y:158, r:12, id:'house-chair' },
  { t:'c', x:598, y:378, r:12, id:'house-plant' }
];
var SCENES = {
  street: { id:'street', w:WORLD.w, h:WORLD.h, top:34, solids:SOLIDS },
  cafe:   { id:'cafe',   w:680, h:460, top:60, solids:CAFE_SOLIDS,  exit:{ x:340, y:440, r:30 }, entry:{ x:340, y:386 } },
  house:  { id:'house',  w:640, h:440, top:60, solids:HOUSE_SOLIDS, exit:{ x:320, y:420, r:30 }, entry:{ x:320, y:360 } }
};
var scene = 'street';
var CUR = SCENES.street;
var doorCd = 0;
var streetState = null;
var streetReturn = { x:300, y:392 };
var DOORS = [
  { to:'cafe',  x:185, y:270, r:27, back:{ x:185, y:302 } },
  { to:'house', x:709, y:248, r:27, back:{ x:709, y:280 } }
];
var roomState = { cafe:null, house:null };
function makeRoomState(id){
  if (id === 'cafe'){
    var bruce = makeActor('bruce', 500, 316); bruce.dir = 'left'; bruce.dx = -1; bruce.dy = 0;
    bruce.talkId = 'bruce';
    var bar = makeActor('barista', 240, 182); bar.dir = 'up'; bar.dy = -1; bar.talkId = 'baristaIn';
    return {
      breakables: [
        { id:'c1', x:120, y:200, type:'pot',   zone:'room', w:36, h:30, hp:1, maxHp:1, broken:false, hitT:0, seed:3 },
        { id:'c2', x:566, y:200, type:'pot',   zone:'room', w:36, h:30, hp:1, maxHp:1, broken:false, hitT:0, seed:7 },
        { id:'c3', x:606, y:348, type:'crate', zone:'room', w:36, h:30, hp:2, maxHp:2, broken:false, hitT:0, seed:5 }
      ],
      throwables: [ {x:150,y:244,type:'cup',taken:false}, {x:332,y:264,type:'cup',taken:false}, {x:520,y:330,type:'cup',taken:false} ],
      pickups: [],
      npcs: [ bar, bruce ]
    };
  }
  return {
    breakables: [
      { id:'h1', x:84,  y:360, type:'pot',   zone:'room', w:36, h:30, hp:1, maxHp:1, broken:false, hitT:0, seed:2 },
      { id:'h2', x:470, y:348, type:'crate', zone:'room', w:36, h:30, hp:2, maxHp:2, broken:false, hitT:0, seed:9 }
    ],
    throwables: [ {x:210,y:216,type:'cup',taken:false} ],
    pickups: [ { type:'clue', clueId:'hairtie', x:520, y:200, vx:0, vy:0, t:0, value:0 } ],
    npcs: []
  };
}
function enterRoom(id, door){
  streetState = { breakables:breakables, throwables:throwables, pickups:pickups, npcs:streetNpcs };
  streetReturn = { x:door.back.x, y:door.back.y };
  scene = id; CUR = SCENES[id];
  var rs = roomState[id];
  breakables = rs.breakables; throwables = rs.throwables; pickups = rs.pickups; streetNpcs = rs.npcs;
  projectiles = [];
  player.x = SCENES[id].entry.x; player.y = SCENES[id].entry.y;
  player.dir = 'up'; player.dx = 0; player.dy = -1; player.moving = false;
  doorCd = 0.9;
  if (id === 'cafe') showBanner('Inside Café da Geo', 'Warm and quiet, smells like coffee. The mat at the bottom walks you back out.', 3600);
  else showBanner('Mel’s apartment', 'Her desk is a mess — and something glitters by it. The mat at the bottom walks you back out.', 3600);
  sfx.click();
}
function exitRoom(){
  var rs = roomState[scene];
  rs.breakables = breakables; rs.throwables = throwables; rs.pickups = pickups; rs.npcs = streetNpcs;
  scene = 'street'; CUR = SCENES.street;
  breakables = streetState.breakables; throwables = streetState.throwables; pickups = streetState.pickups; streetNpcs = streetState.npcs;
  projectiles = [];
  player.x = streetReturn.x; player.y = streetReturn.y;
  player.dir = 'down'; player.dx = 0; player.dy = 1; player.moving = false;
  doorCd = 0.9;
  showBanner('Back on Rua do Brás', 'The street — and the wave — kept moving without you. Fists up.', 2600);
  sfx.click();
}

// ---------- Chapter 1 storyline: find Mel ----------
var CLUES = {
  hairtie: { name:'Mel’s hair tie',       text:'Her pink hair tie, dropped by her desk. Mel left in a hurry — or was taken.' },
  flyer:   { name:'Crumpled depot flyer', text:'A Rápido depot flyer, crushed in a pickpocket’s fist. Rafa’s crew is running something out of the depot.', wave:1, kind:'pickpocket' },
  token:   { name:'Depot gate token',     text:'A brass token for the Rápido depot gate. One of Rafa’s thugs was carrying it — the depot is the hub.', wave:2, kind:'thug' },
  note:    { name:'Rafa’s note',          text:'“Keep the mod quiet until the big stream Friday. — R.” Mel is alive. Rafa is holding her for leverage over Geo’s channel.', wave:3, kind:'thug' }
};
var CLUE_ORDER = ['hairtie', 'flyer', 'token', 'note'];
var clueState, storyDone;
function resetStory(){
  clueState = { hairtie:'dropped', flyer:'idle', token:'idle', note:'idle' };
  storyDone = false;
  updateClueUI();
}
function clueCount(){
  var n = 0;
  for (var i = 0; i < CLUE_ORDER.length; i++) if (clueState[CLUE_ORDER[i]] === 'found') n++;
  return n;
}
function nextEnemyClue(){
  for (var i = 0; i < CLUE_ORDER.length; i++){
    var id = CLUE_ORDER[i], c = CLUES[id];
    if (c.wave && clueState[id] === 'idle' && wave >= c.wave) return id;
  }
  return null;
}
function updateClueUI(){
  if (!clueEl || !clueState) return;
  clueEl.textContent = clueCount() + '/4';
  var hints = {
    hairtie:'??? — search Mel’s apartment (blue-grey roof, up the street)',
    flyer:'??? — a wave-1 pickpocket is carrying something',
    token:'??? — a wave-2 thug is carrying something brass',
    note:'??? — a wave-3 thug carries the last piece'
  };
  clueListEl.innerHTML = CLUE_ORDER.map(function(id){
    if (clueState[id] === 'found') return '<li class="found">✔ ' + CLUES[id].name + ' — ' + CLUES[id].text + '</li>';
    return '<li>' + hints[id] + '</li>';
  }).join('');
  storyObjectiveEl.innerHTML = storyDone
    ? '<strong>Objective:</strong> Trail complete — Mel is being held at the Rápido depot. The rescue is the next chapter; the street is yours meanwhile.'
    : '<strong>Objective:</strong> Mel vanished mid-stream. Find the <strong>4 clues</strong> — beat Rafa’s gold-glinting marked men, and search Mel’s apartment.';
}
function collectClue(id){
  clueState[id] = 'found';
  var c = CLUES[id];
  burst(player.x, player.y - 26, '#ffd94d', 12, 120);
  sfx.heart();
  updateClueUI();
  var n = clueCount();
  if (n >= CLUE_ORDER.length){
    storyDone = true;
    updateClueUI();
    showBanner('Final clue — ' + c.name, c.text, 5200);
    window.setTimeout(function(){ if (state === 'playing') openStory(CLOSING_PAGES, true); }, 900);
  } else {
    showBanner('Clue ' + n + ' of 4 — ' + c.name, c.text, 5200);
  }
}
var INTRO_PAGES = [
  { k:'Chapter 1 — The Missing Mod', t:'Mel has gone missing', b:'Geo went live from Brás like always. Halfway through the stream, Mel — her best friend, and the mod who runs her chat — vanished mid-sentence. Then Mel’s phone went dark.' },
  { k:'Chapter 1 — The Missing Mod', t:'Rafa’s crew knows something', b:'Rafa never forgave Geo for out-drawing his channel. Tonight his thugs and pickpockets are all over Rua do Brás — and some of them know exactly where Mel went.' },
  { k:'Chapter 1 — The Missing Mod', t:'Follow the trail', b:'Beat Rafa’s marked men — look for the gold glint — to shake loose clues. Talk to the street, too: the neighbours saw things. Search Mel’s apartment, the house with the blue-grey roof. Find all 4 clues to learn where she’s being kept.' }
];
var CLOSING_PAGES = [
  { k:'Chapter 1 — Trail’s End', t:'The depot, Friday night', b:'Four clues, one address: the Rápido depot. Rafa plans to force Geo to hand over her channel during Friday’s big stream — with Mel as leverage. The street trail ends here… the rescue is another chapter.' },
  { k:'Chapter 1 — Trail’s End', t:'Street cleared — for now', b:'You found every clue on Rua do Brás. Keep playing the waves for coins and glory — and watch this space: the depot rescue is coming.' }
];
var storyPages = null, storyIdx = 0, storyClosing = false;
function openStory(pages, closing){
  storyPages = pages; storyIdx = 0; storyClosing = !!closing;
  state = 'story';
  renderStoryPage();
  storyOverlay.hidden = false;
}
function renderStoryPage(){
  var p = storyPages[storyIdx];
  storyKicker.textContent = p.k;
  storyTitle.textContent = p.t;
  storyText.textContent = p.b;
  storyPageEl.textContent = 'Page ' + (storyIdx + 1) + ' of ' + storyPages.length;
  storyNextBtn.textContent = storyIdx === storyPages.length - 1 ? (storyClosing ? 'Keep playing' : 'Start searching') : 'Next';
  storySkipBtn.style.display = storyClosing ? 'none' : '';
}
function storyAdvance(){
  if (state !== 'story') return;
  ensureAudio(); sfx.click();
  if (storyIdx < storyPages.length - 1){ storyIdx++; renderStoryPage(); }
  else closeStory();
}
function closeStory(){
  storyOverlay.hidden = true;
  state = 'playing';
  if (!storyClosing) showBanner('Find the clues!', 'Beat the gold-glinting marked men, talk to the street, and search Mel’s apartment. Clues: ' + clueCount() + ' of 4.', 4200);
  focusGame();
}
storyNextBtn.addEventListener('click', storyAdvance);
storySkipBtn.addEventListener('click', function(){ if (state === 'story'){ ensureAudio(); sfx.click(); closeStory(); } });

// ---------- Talk: the street has people on it, and they talk ----------
var TALKS = {
  barista: [
    'Geo! Careful out there — Rafa’s boys smashed two of my planters this morning.',
    'My café pots are not punching bags, friend. Break café stock and I come after you myself — 40 coins, no mercy.',
    'Mel usually moderates the chat from that corner table. Tonight the chair’s just… empty.'
  ],
  cashier: [
    'Market’s open! Fruit’s fresh, crates are stacked neat — and they stay that way, sim?',
    'Break market stock and I’m coming over that counter. Forty coins. I don’t give warnings twice.',
    'A pickpocket ran past here with paper in his fist. Gold-glinting, that one. You didn’t hear it from me.'
  ],
  baristaIn: [
    'Welcome to Café da Geo! Sit anywhere you like.',
    'The cups on the tables? Regulars borrow them for throwing at troublemakers. Don’t tell Geo I said so.',
    'Bruce fixes everything in here. Chairs, shelves, my temper…'
  ],
  bruce: [
    'Geo keeps this place running. I just fix the chairs her fans break.',
    'If Rafa’s crew walks in here, they answer to me. And the barista. Mostly the barista.',
    'You’re looking for Mel? Check her desk at home — she never leaves without her hair tie. Never.'
  ],
  guilherme: [
    'I’m filming everything for Geo’s live — say hi to the chat!',
    'Rafa’s pickpocket dropped a flyer near the stalls earlier. The gold-glinting ones are carrying the good stuff — check their pockets after you deck them.',
    'If I’m not filming, I’m playing football. Today the street needs the camera more.'
  ],
  valentim: [
    'Olá! You want phone? Tripé? Câmera? I make you a great price, meu amigo!',
    'My friend, that Rafa — bad customer. Never pays. You find Mel, I film the rescue, we go viral!',
    'Valentim sells only quality. That thug’s mohawk? Not quality. Punch it.'
  ],
  marta: [
    'Mel? Such a sweet girl. She always leaves water out for the street cats by her door.',
    'I saw something brass glint in a thug’s hand yesterday. Shiny things travel fast on this street, meu bem.',
    'You crew kids look after each other. That’s how a street stays a street.'
  ]
};
var talkIdx = {};
var jorgeHelped = false;
function jorgePages(){
  if (jorgeHelped) return ['That pão de queijo was the best thing all week. You’re good people.', 'Rafa’s boys brag too loud. Whatever you’re hunting — it runs through that depot of theirs.'];
  if (coins >= 5) return [
    'Evening, friend. Long day. A pão de queijo would set me right…',
    'You press 5 coins into his hand. “Deus te abençoe! Listen — Rafa’s boys brag about a depot gate token. Wave two, they said. A thug carries it.”',
    'Go on, then. And keep your chin up — this street looks out for its own.'
  ];
  return [
    'Evening, friend. Long day. A pão de queijo would set me right…',
    '“No coins? No shame in it, friend.” He shrugs. “The depot token rides with Rafa’s wave-two thug, they say. Brass. Glints gold.”'
  ];
}
var dialogue = null;
function openDialogue(name, pages, onDone){
  dialogue = { name: name, pages: pages, idx: 0, onDone: onDone || null };
  dlgWho.textContent = name;
  dlgWhat.textContent = pages[0];
  dlgBox.hidden = false;
  sfx.talk();
}
function advanceDialogue(){
  if (!dialogue) return;
  sfx.talk();
  dialogue.idx++;
  if (dialogue.idx >= dialogue.pages.length){
    var done = dialogue.onDone;
    closeDialogue();
    if (done) done();
  } else {
    dlgWhat.textContent = dialogue.pages[dialogue.idx];
  }
}
function closeDialogue(){
  dialogue = null;
  dlgBox.hidden = true;
}
function talkTo(actor){
  var id = actor.talkId;
  if (!id) return;
  faceToward(actor, player.x, player.y);
  faceToward(player, actor.x, actor.y);
  if (id === 'jorge'){
    var firstTime = !jorgeHelped;
    openDialogue('Seu Jorge', jorgePages(), function(){
      if (firstTime && coins >= 5){
        coins -= 5; jorgeHelped = true; updateHUD();
        addFloater(player.x, player.y - 58, '-5 coins', '#ffd94d');
      }
    });
    return;
  }
  var lines = TALKS[id];
  if (!lines) return;
  var i = talkIdx[id] || 0;
  talkIdx[id] = i + 1;
  openDialogue(actor.cfg.name, [ lines[i % lines.length] ], null);
}
function nearestTalkable(){
  var best = null, bd = 56;
  var list = (scene === 'street') ? streetNpcs.concat(keepers) : streetNpcs;
  for (var i = 0; i < list.length; i++){
    var a = list[i];
    if (!a.talkId) continue;
    if (a.mode === 'chase') continue;
    var d = dist(player, a);
    if (d < bd){ bd = d; best = a; }
  }
  return best;
}

// ---------- Game state ----------
var state = 'playing'; // playing | story | menu | how | over | exited
var player, streetNpcs, keepers, enemies, breakables, pickups, particles, floaters;
var throwables = [], projectiles = [], carrying = null;
var THROW_SPOTS = [
  [150,368,'cup'], [290,372,'cup'], [430,352,'cup'],
  [520,556,'cone'], [700,624,'cone'], [250,606,'cone'], [880,560,'cone'],
  [958,392,'crate'], [545,478,'crate'], [1085,520,'cup']
];
var THROW_NAMES = { cup:'Café cup', cone:'Cone', crate:'Loose crate' };
var coins, hearts, wave, kos, coinsEarned, brokenCount;
var waveQueue, spawnTimer, swingId, elapsed, waveBreak;
var leaderKind = 'geo';

var BREAK_DEFS = [
  [86,302,'planter','cafe'], [250,290,'pot','cafe'], [322,320,'planter','cafe'], [150,382,'pot','cafe'],
  [438,288,'pot','street'], [584,288,'planter','street'], [478,438,'crate','street'], [618,462,'planter','street'],
  [760,330,'pot','street'], [836,462,'planter','street'], [372,452,'planter','street'],
  [950,288,'crate','market'], [1036,302,'crate','market'], [1112,292,'pot','market'], [992,342,'crate','market'],
  [930,438,'crate','park'], [1082,444,'planter','park'], [1012,398,'pot','park'], [560,356,'crate','street'],
  [118,318,'table','cafe'], [258,336,'table','cafe'],
  [365,322,'bush','street'], [852,318,'bush','street'], [52,452,'bush','street'], [1150,452,'bush','street'],
  [948,362,'bush','park'], [1102,382,'bush','park'], [905,338,'bush','park'], [1010,338,'bush','park'], [1115,338,'bush','park'],
  [648,300,'bush','street'], [806,300,'bush','street']
];

function makeStreetNpcs(){
  var g = makeActor('guilherme', 1005, 415); g.talkId = 'guilherme'; g.home = {x:1005,y:415}; g.wander = 26;
  var v = makeActor('valentim', 905, 316); v.talkId = 'valentim'; v.home = {x:905,y:316}; v.wander = 20;
  var m = makeActor('marta', 690, 306); m.talkId = 'marta'; m.home = {x:690,y:306}; m.wander = 14;
  var j = makeActor('jorge', 648, 470); j.talkId = 'jorge'; j.home = {x:648,y:470}; j.wander = 0; j.dir = 'left'; j.dx = -1; j.dy = 0;
  return [g, v, m, j];
}
function resetGame(){
  player = makeActor(leaderKind, 300, 392);
  player.invuln = 0;
  streetNpcs = makeStreetNpcs();
  keepers = [
    Object.assign(makeActor('barista', 255, 292), { post:{x:255,y:292}, mode:'post', timer:0, catchCd:0, store:'café', fineName:'Barista', talkId:'barista' }),
    Object.assign(makeActor('cashier', 1018, 292), { post:{x:1018,y:292}, mode:'post', timer:0, catchCd:0, store:'market', fineName:'Cashier', talkId:'cashier' })
  ];
  enemies = [];
  pickups = []; particles = []; floaters = [];
  breakables = BREAK_DEFS.map(function(d, i){
    var big = (d[2] === 'crate' || d[2] === 'bush' || d[2] === 'table');
    return { id:i, x:d[0], y:d[1], type:d[2], zone:d[3],
             w: d[2] === 'bush' ? 42 : (d[2] === 'table' ? 46 : 36),
             h: d[2] === 'bush' ? 38 : (d[2] === 'table' ? 36 : 30),
             hp: big ? 2 : 1, maxHp: big ? 2 : 1,
             broken:false, hitT:0, seed: (i * 37) % 10 };
  });
  throwables = THROW_SPOTS.map(function(d){ return { x:d[0], y:d[1], type:d[2], taken:false }; });
  projectiles = []; carrying = null;
  updateCarryUI();
  coins = 0; hearts = 5; wave = 1; kos = 0; coinsEarned = 0; brokenCount = 0;
  waveQueue = 3; spawnTimer = 0.25; swingId = 0; elapsed = 0; waveBreak = 0;
  jorgeHelped = false; talkIdx = {};
  scene = 'street'; CUR = SCENES.street; doorCd = 0; streetState = null;
  roomState = { cafe: makeRoomState('cafe'), house: makeRoomState('house') };
  resetStory();
  closeDialogue();
  state = 'playing';
  menuOverlay.hidden = true; howOverlay.hidden = true; endOverlay.hidden = true;
  if (storyOverlay) storyOverlay.hidden = true;
  updateHUD();
}
function updateCarryUI(){
  if (carrying){ carryStat.hidden = false; carryName.textContent = THROW_NAMES[carrying]; }
  else carryStat.hidden = true;
}
function updateHUD(){
  coinEl.textContent = coins;
  waveEl.textContent = wave;
  koEl.textContent = kos;
  var s = '';
  for (var i = 0; i < 5; i++) s += (i < hearts) ? '♥' : '<span class="lost">♥</span>';
  heartsEl.innerHTML = s;
  heartsEl.setAttribute('aria-label', hearts + ' hearts');
  updateClueUI();
}

// ---------- Collision ----------
function hitsSolid(x, y, r){
  if (x < r + 6 || x > CUR.w - r - 6 || y < r + CUR.top || y > CUR.h - r - 6) return true;
  var i, s;
  for (i = 0; i < CUR.solids.length; i++){
    s = CUR.solids[i];
    if (s.t === 'r'){
      var cx = Math.max(s.x, Math.min(x, s.x + s.w));
      var cy = Math.max(s.y, Math.min(y, s.y + s.h));
      if ((x-cx)*(x-cx) + (y-cy)*(y-cy) < r*r) return true;
    } else {
      var dx = x - s.x, dy = y - s.y;
      if (dx*dx + dy*dy < (r + s.r) * (r + s.r)) return true;
    }
  }
  for (i = 0; i < breakables.length; i++){
    var b = breakables[i];
    if (b.broken) continue;
    var bx = Math.max(b.x - b.w/2, Math.min(x, b.x + b.w/2));
    var by = Math.max(b.y - b.h/2, Math.min(y, b.y + b.h/2));
    if ((x-bx)*(x-bx) + (y-by)*(y-by) < r*r) return true;
  }
  return false;
}
function moveActor(a, dx, dy){
  if (dx !== 0 && !hitsSolid(a.x + dx, a.y, a.r)) a.x += dx;
  if (dy !== 0 && !hitsSolid(a.x, a.y + dy, a.r)) a.y += dy;
}
function dist(a, b){ var dx = a.x-b.x, dy = a.y-b.y; return Math.sqrt(dx*dx+dy*dy); }
function faceToward(a, tx, ty){
  var dx = tx - a.x, dy = ty - a.y;
  if (Math.abs(dx) > Math.abs(dy)) { a.dir = dx > 0 ? 'right' : 'left'; }
  else { a.dir = dy > 0 ? 'down' : 'up'; }
  var d = DIRS[a.dir]; a.dx = d.x; a.dy = d.y;
}

// ---------- Combat & street business ----------
function burst(x, y, color, n, speed){
  for (var i = 0; i < n; i++){
    var a = Math.random() * Math.PI * 2, sp = (0.3 + Math.random() * 0.7) * speed;
    particles.push({ x:x, y:y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp - 40, life:0.45 + Math.random()*0.3, max:0.7, color:color, size:2 + Math.random()*4, rot:Math.random()*3, vr:(Math.random()-0.5)*9 });
  }
}
function addFloater(x, y, text, color){ floaters.push({ x:x, y:y, text:text, color:color, t:0 }); }
function spawnCoins(x, y, n){
  for (var i = 0; i < n; i++){
    var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 80;
    pickups.push({ type:'coin', x:x, y:y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp - 30, t:0, value:1 });
  }
}
function spawnHeart(x, y){ pickups.push({ type:'heart', x:x, y:y - 10, vx:0, vy:-24, t:0, value:1 }); }

function tryPunch(){
  if (state !== 'playing' || dialogue) return;
  if (player.punchT > 0) return;
  player.punchT = player.punchDur;
  player.punchHitDone = false;
  swingId++;
  resolvePlayerHit();
}
function resolvePlayerHit(){
  if (player.punchHitDone) return;
  player.punchHitDone = true;
  var hx = player.x + player.dx * 32, hy = player.y + player.dy * 32;
  var hitSomething = false;
  var i, e, b;
  for (i = 0; i < enemies.length; i++){
    e = enemies[i];
    if (e.dead) continue;
    var de = Math.sqrt((e.x-hx)*(e.x-hx) + (e.y-hy)*(e.y-hy));
    if (de < 36 || dist(player, e) < 34){ damageEnemy(e, 1, player.dx, player.dy); hitSomething = true; }
  }
  for (i = 0; i < breakables.length; i++){
    b = breakables[i];
    if (b.broken) continue;
    var bx = Math.max(b.x - b.w/2, Math.min(hx, b.x + b.w/2));
    var by = Math.max(b.y - b.h/2, Math.min(hy, b.y + b.h/2));
    if ((hx-bx)*(hx-bx) + (hy-by)*(hy-by) < 30*30){ hitBreakable(b); hitSomething = true; }
  }
  if (hitSomething) sfx.punch(); else sfx.whiff();
}
function damageEnemy(e, dmg, kx, ky){
  e.hp -= dmg; e.hitT = 0.16; e.stun = 0.22;
  e.vx += kx * 130; e.vy += ky * 130;
  burst(e.x, e.y - 14, '#ffd94d', 4, 90);
  if (e.hp <= 0 && !e.dead){
    e.dead = true; e.deadT = 0.5;
    kos++;
    sfx.ko();
    burst(e.x, e.y - 10, '#ff8fb3', 12, 140);
    spawnCoins(e.x, e.y, e.kind === 'thug' ? 5 : 4);
    if (Math.random() < 0.1 && hearts < 5) spawnHeart(e.x, e.y);
    if (e.carrier){
      pickups.push({ type:'clue', clueId:e.carrier, x:e.x, y:e.y - 6, vx:0, vy:0, t:0, value:0 });
      clueState[e.carrier] = 'dropped';
    }
    updateHUD();
  }
}
function hitBreakable(b){
  b.hp -= 1; b.hitT = 0.18;
  if (b.hp > 0){
    sfx.crack();
    burst(b.x, b.y - 8, '#c9a15f', 5, 80);
    return;
  }
  b.broken = true; brokenCount++;
  sfx.breakIt();
  var colors = b.type === 'pot' ? ['#c96f3f','#a8542c','#5e8f3e'] : (b.type === 'planter' ? ['#8a6844','#5e8f3e','#3f7031'] : (b.type === 'bush' ? ['#35702a','#4c9440','#5da84e','#6f5133'] : (b.type === 'table' ? ['#e88bb0','#fff6e2','#6b4a2e'] : ['#c9a15f','#a87f42','#8a6844'])));
  for (var ci = 0; ci < colors.length; ci++) burst(b.x, b.y - 6, colors[ci], 4, 120);
  var drops = b.type === 'pot' ? 2 : (b.type === 'crate' ? 3 : (b.type === 'table' ? 2 : (b.type === 'planter' ? 2 : 1)));
  if (Math.random() < 0.8) spawnCoins(b.x, b.y, drops);
  if (b.zone === 'cafe' || b.zone === 'market') angerKeeper(b.zone === 'cafe' ? keepers[0] : keepers[1]);
}
function angerKeeper(k){
  if (scene !== 'street') return;
  if (k.mode === 'chase'){ k.timer = Math.max(k.timer, 6); return; }
  k.mode = 'chase'; k.timer = 10; k.catchCd = 0;
  showBanner(k.fineName + ': “HEY! You break it, you pay for it!”', 'You smashed ' + k.store + ' stock. Outrun the ' + k.fineName.toLowerCase() + ' for 10 seconds — getting caught costs 40 coins.', 3600);
  sfx.fine();
}
function damagePlayer(from){
  if (player.invuln > 0 || state !== 'playing') return;
  hearts--;
  player.invuln = 1.1;
  player.hitT = 0.25;
  var dx = player.x - from.x, dy = player.y - from.y, m = Math.sqrt(dx*dx + dy*dy) || 1;
  player.vx += dx / m * 190; player.vy += dy / m * 190;
  burst(player.x, player.y - 16, '#ff6b6b', 8, 120);
  sfx.hurt();
  updateHUD();
  if (hearts <= 0) gameOver();
}
function gameOver(){
  state = 'over';
  endTitle.textContent = 'The street got the better of you';
  endText.textContent = 'You scored ' + coinsEarned + ' coins, smashed ' + brokenCount + ' breakables, landed ' + kos + ' KOs and found ' + clueCount() + ' of 4 clues before the street won. Wave reached: ' + wave + '.';
  endOverlay.hidden = false;
  sfx.fine();
}
function throwItem(){
  if (state !== 'playing' || dialogue || !carrying) return;
  var type = carrying; carrying = null; updateCarryUI();
  var tx = player.dx, ty = player.dy, best = null, bd = 340;
  for (var i = 0; i < enemies.length; i++){
    var e = enemies[i];
    if (e.dead || scene !== 'street') continue;
    var d = dist(player, e);
    if (d < bd){ bd = d; best = e; }
  }
  if (best){ var m = bd || 1; tx = (best.x - player.x) / m; ty = (best.y - player.y) / m; faceToward(player, best.x, best.y); }
  projectiles.push({ x: player.x, y: player.y - 34, vx: tx * 470, vy: ty * 470, type: type, spin: 0 });
  sfx.throwIt();
}
// A button, in context: advance talk → talk → throw → punch.
function pressA(){
  ensureAudio();
  if (state === 'story'){ storyAdvance(); return; }
  if (state !== 'playing') return;
  if (dialogue){ advanceDialogue(); return; }
  var npc = nearestTalkable();
  if (npc){ talkTo(npc); return; }
  if (carrying){ throwItem(); return; }
  tryPunch();
}
// B button: cancel / close only. It never opens the menu.
function pressB(){
  ensureAudio();
  if (dialogue){ closeDialogue(); sfx.click(); return; }
  if (state === 'story'){ closeStory(); return; }
  if (state === 'how'){ closeHow(); return; }
  if (state === 'menu'){ closeMenu(); return; }
}

// ---------- Waves ----------
var SPAWN_SPOTS = [
  {x:80,y:600}, {x:1120,y:600}, {x:600,y:640}, {x:350,y:640}, {x:850,y:640},
  {x:60,y:420}, {x:1140,y:420}, {x:600,y:300}
];
function spawnEnemy(){
  var clueId = nextEnemyClue();
  var kind = clueId ? CLUES[clueId].kind : (Math.random() < 0.36 ? 'pickpocket' : 'thug');
  var spot = SPAWN_SPOTS[Math.floor(Math.random() * SPAWN_SPOTS.length)];
  var tries = 0;
  while (dist(player, spot) < 200 && tries < 8){ spot = SPAWN_SPOTS[Math.floor(Math.random() * SPAWN_SPOTS.length)]; tries++; }
  var e = makeActor(kind, spot.x, spot.y);
  e.hp = kind === 'thug' ? 3 : 2;
  e.maxHp = e.hp;
  e.speed = (kind === 'thug' ? 118 : 152) + Math.min(26, wave * 3);
  e.stun = 0; e.dead = false; e.deadT = 0; e.stuckT = 0; e.carrier = null;
  if (clueId){ e.carrier = clueId; clueState[clueId] = 'carried'; }
  enemies.push(e);
}

// ---------- Update ----------
function update(dt){
  elapsed += dt;
  if (doorCd > 0) doorCd -= dt;
  var i, j;
  // player movement (frozen while talking)
  var mx = 0, my = 0;
  if (!dialogue){
    // Touch input comes from the floating thumbstick, which only ever
    // sets ONE direction at a time (its angle collapsed to the dominant
    // axis — 4-way, never diagonal, with a centre dead zone). Keyboard
    // input is unchanged: two held keys can still combine, and opposing
    // keys cancel.
    if (keys['ArrowLeft'] || keys['KeyA'] || touchKeys['ArrowLeft']) mx -= 1;
    if (keys['ArrowRight'] || keys['KeyD'] || touchKeys['ArrowRight']) mx += 1;
    if (keys['ArrowUp'] || keys['KeyW'] || touchKeys['ArrowUp']) my -= 1;
    if (keys['ArrowDown'] || keys['KeyS'] || touchKeys['ArrowDown']) my += 1;
  }
  var dashing = keys['ShiftLeft'] || keys['ShiftRight'];
  var speed = dashing ? 262 : 178;
  player.moving = (mx !== 0 || my !== 0);
  if (player.moving){
    var m = Math.sqrt(mx*mx + my*my);
    moveActor(player, mx / m * speed * dt, 0);
    moveActor(player, 0, my / m * speed * dt);
    if (Math.abs(mx) > Math.abs(my)) { player.dir = mx > 0 ? 'right' : 'left'; }
    else if (my !== 0) { player.dir = my > 0 ? 'down' : 'up'; }
    var d = DIRS[player.dir]; player.dx = d.x; player.dy = d.y;
    player.anim += dt * (dashing ? 13 : 10);
  }
  // knockback slide
  if (player.vx || player.vy){
    moveActor(player, player.vx * dt, player.vy * dt);
    player.vx *= Math.pow(0.001, dt); player.vy *= Math.pow(0.001, dt);
    if (Math.abs(player.vx) < 4) player.vx = 0;
    if (Math.abs(player.vy) < 4) player.vy = 0;
  }
  if (player.punchT > 0) player.punchT -= dt;
  if (player.hitT > 0) player.hitT -= dt;
  if (player.invuln > 0) player.invuln -= dt;
  if (player.cooldown > 0) player.cooldown -= dt;

  // doors & exits
  if (doorCd <= 0){
    if (scene === 'street'){
      for (i = 0; i < DOORS.length; i++){
        var dr = DOORS[i];
        var ddx = player.x - dr.x, ddy = player.y - dr.y;
        if (ddx*ddx + ddy*ddy < dr.r * dr.r){ enterRoom(dr.to, dr); break; }
      }
    } else if (CUR.exit){
      var ex = CUR.exit, exx = player.x - ex.x, exy = player.y - ex.y;
      if (exx*exx + exy*exy < ex.r * ex.r) exitRoom();
    }
  }

  // waves (street only — the fight waits while you're indoors)
  if (scene === 'street'){
    if (waveQueue > 0){
      spawnTimer -= dt;
      if (spawnTimer <= 0){ spawnEnemy(); waveQueue--; spawnTimer = 0.9; }
    } else if (enemies.length === 0){
      waveBreak -= dt;
      if (waveBreak <= 0){
        wave++;
        waveQueue = Math.min(3 + wave, 8);
        waveBreak = 1.6;
        showBanner('Wave ' + wave + ' — more trouble on the street!', 'Thugs and pickpockets are rolling in. Keep your fists up.', 3000);
        sfx.wave();
        updateHUD();
      }
    } else {
      waveBreak = 1.6;
    }
  }

  // enemies
  for (i = enemies.length - 1; i >= 0; i--){
    var e = enemies[i];
    if (e.dead){
      e.deadT -= dt;
      if (e.deadT <= 0) enemies.splice(i, 1);
      continue;
    }
    if (e.hitT > 0) e.hitT -= dt;
    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.punchT > 0) e.punchT -= dt;
    if (scene === 'street' && !dialogue){
      if (e.stun > 0){
        e.stun -= dt;
        moveActor(e, e.vx * dt, e.vy * dt);
        e.vx *= Math.pow(0.001, dt); e.vy *= Math.pow(0.001, dt);
      } else {
        var vx = player.x - e.x, vy = player.y - e.y, vm = Math.sqrt(vx*vx + vy*vy) || 1;
        var beforeX = e.x, beforeY = e.y;
        moveActor(e, vx / vm * e.speed * dt, 0);
        moveActor(e, 0, vy / vm * e.speed * dt);
        var moved = Math.abs(e.x - beforeX) + Math.abs(e.y - beforeY);
        if (moved < e.speed * dt * 0.25) e.stuckT += dt; else e.stuckT = Math.max(0, e.stuckT - dt * 2);
        if (e.stuckT > 1.4){
          // hop to a nearby open spot so a wave can always reach the fight
          e.x = Math.max(30, Math.min(CUR.w - 30, player.x + (Math.random() < 0.5 ? -1 : 1) * 220));
          e.y = Math.max(300, Math.min(CUR.h - 30, player.y + (Math.random() - 0.5) * 160));
          e.stuckT = 0;
        }
        faceToward(e, player.x, player.y);
        e.anim += dt * 9;
        e.moving = true;
        if (vm < 42 && e.cooldown <= 0){
          e.punchT = e.punchDur; e.cooldown = 0.95;
          if (vm < 58) damagePlayer(e);
        }
      }
    }
  }

  // keepers: mind the shop, chase stock-smashers, fine on a catch
  if (scene === 'street'){
    for (i = 0; i < keepers.length; i++){
      var k = keepers[i];
      if (k.hitT > 0) k.hitT -= dt;
      if (k.catchCd > 0) k.catchCd -= dt;
      if (k.mode === 'chase' && !dialogue){
        k.timer -= dt;
        faceToward(k, player.x, player.y);
        var kvx = player.x - k.x, kvy = player.y - k.y, kvm = Math.sqrt(kvx*kvx + kvy*kvy) || 1;
        moveActor(k, kvx / kvm * 196 * dt, 0);
        moveActor(k, 0, kvy / kvm * 196 * dt);
        k.anim += dt * 11; k.moving = true;
        if (kvm < 34 && k.catchCd <= 0){
          var fine = Math.min(40, coins);
          coins -= fine;
          k.catchCd = 2; k.mode = 'post';
          addFloater(player.x, player.y - 58, '-' + fine + ' coins', '#ff8a80');
          showBanner(k.fineName + ': “You break it, you pay for it!”', fine > 0 ? ('That’ll be ' + fine + ' coins. The ' + k.store + ' till is square — don’t smash the stock again.') : 'You’re broke, so the fine is a very serious finger-wagging. Don’t smash the stock again.', 3800);
          sfx.fine();
          updateHUD();
        } else if (k.timer <= 0){
          k.mode = 'post';
          showBanner(k.fineName + ' gave up the chase!', 'Ten seconds and no catch — the ' + k.store + ' keeper waves you off and heads back. No fine this time.', 3200);
        }
      } else {
        // stroll back to the post
        var pvx = k.post.x - k.x, pvy = k.post.y - k.y, pvm = Math.sqrt(pvx*pvx + pvy*pvy);
        if (pvm > 6){
          moveActor(k, pvx / pvm * 90 * dt, 0);
          moveActor(k, 0, pvy / pvm * 90 * dt);
          faceToward(k, k.post.x, k.post.y);
          k.anim += dt * 8; k.moving = true;
        } else k.moving = false;
      }
    }
  }

  // neighbours: gentle wander near home, face the player when close
  for (i = 0; i < streetNpcs.length; i++){
    var n = streetNpcs[i];
    if (n.hitT > 0) n.hitT -= dt;
    if (dialogue) { n.moving = false; continue; }
    var nd = dist(player, n);
    if (nd < 60){ faceToward(n, player.x, player.y); n.moving = false; continue; }
    if (n.wander){
      n.timer = (n.timer || 0) - dt;
      if (n.timer <= 0){
        n.timer = 1.6 + Math.random() * 2.4;
        var ang = Math.random() * Math.PI * 2;
        n.tx = n.home.x + Math.cos(ang) * n.wander;
        n.ty = n.home.y + Math.sin(ang) * n.wander * 0.6;
      }
      if (n.tx !== undefined){
        var wvx = n.tx - n.x, wvy = n.ty - n.y, wvm = Math.sqrt(wvx*wvx + wvy*wvy);
        if (wvm > 5){
          moveActor(n, wvx / wvm * 44 * dt, 0);
          moveActor(n, 0, wvy / wvm * 44 * dt);
          faceToward(n, n.tx, n.ty);
          n.anim += dt * 7; n.moving = true;
        } else n.moving = false;
      }
    }
  }

  // projectiles
  for (i = projectiles.length - 1; i >= 0; i--){
    var p = projectiles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.spin += dt * 9;
    var dead = false;
    for (j = 0; j < enemies.length; j++){
      var te = enemies[j];
      if (te.dead) continue;
      var pdx = te.x - p.x, pdy = (te.y - 12) - p.y;
      if (pdx*pdx + pdy*pdy < 30*30){ damageEnemy(te, 2, p.vx / 470, p.vy / 470); dead = true; break; }
    }
    if (!dead){
      for (j = 0; j < breakables.length; j++){
        var tb = breakables[j];
        if (tb.broken) continue;
        if (p.x > tb.x - tb.w/2 - 6 && p.x < tb.x + tb.w/2 + 6 && p.y > tb.y - tb.h/2 - 16 && p.y < tb.y + tb.h/2){ hitBreakable(tb); dead = true; break; }
      }
    }
    if (!dead && (p.x < 4 || p.x > CUR.w - 4 || p.y < CUR.top + 4 || p.y > CUR.h - 4)) dead = true;
    if (dead){ burst(p.x, p.y, '#ffffff', 5, 80); projectiles.splice(i, 1); }
  }

  // throwables: walk over one to pick it up
  if (!carrying && !dialogue){
    for (i = 0; i < throwables.length; i++){
      var t = throwables[i];
      if (t.taken) continue;
      var tdx = player.x - t.x, tdy = player.y - t.y;
      if (tdx*tdx + tdy*tdy < 26*26){
        t.taken = true; carrying = t.type; updateCarryUI(); sfx.pickup();
        addFloater(player.x, player.y - 56, THROW_NAMES[t.type] + ' — A to throw', '#fff3a3');
        break;
      }
    }
  }

  // pickups
  for (i = pickups.length - 1; i >= 0; i--){
    var u = pickups[i];
    u.t += dt;
    u.x += u.vx * dt; u.y += u.vy * dt;
    u.vx *= Math.pow(0.01, dt); u.vy *= Math.pow(0.01, dt);
    var ud = dist(player, u);
    if (u.type === 'coin' && ud < 58){ u.x += (player.x - u.x) * dt * 7; u.y += (player.y - 12 - u.y) * dt * 7; }
    if (ud < 24){
      if (u.type === 'coin'){ coins += u.value; coinsEarned += u.value; sfx.coin(); }
      else if (u.type === 'heart'){ if (hearts < 5) hearts++; sfx.heart(); addFloater(player.x, player.y - 56, '+1 ♥', '#ff8fb3'); }
      else if (u.type === 'clue'){ collectClue(u.clueId); }
      pickups.splice(i, 1);
      updateHUD();
      continue;
    }
    if (u.t > 25 && u.type === 'coin') pickups.splice(i, 1);
  }

  // breakable hit flashes
  for (i = 0; i < breakables.length; i++) if (breakables[i].hitT > 0) breakables[i].hitT -= dt;

  // particles & floaters
  for (i = particles.length - 1; i >= 0; i--){
    var q = particles[i];
    q.life -= dt;
    if (q.life <= 0){ particles.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 260 * dt; q.rot += q.vr * dt;
  }
  for (i = floaters.length - 1; i >= 0; i--){
    floaters[i].t += dt;
    if (floaters[i].t > 1.5) floaters.splice(i, 1);
  }
}

// ---------- Drawing helpers ----------
function rr(x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circle(x, y, r){ ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function vgrad(x, y, w, h, c0, c1){ var g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
function rgrad(x, y, r, c0, c1){ var g = ctx.createRadialGradient(x - r*0.35, y - r*0.35, r*0.1, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
function shade(hex, amt){
  var n = parseInt(hex.slice(1), 16), r = (n>>16)&255, g = (n>>8)&255, b = n&255;
  r = Math.max(0, Math.min(255, Math.round(r + amt))); g = Math.max(0, Math.min(255, Math.round(g + amt))); b = Math.max(0, Math.min(255, Math.round(b + amt)));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function seedRand(seed){ var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function sign(x, y, w, text, bg, fg, size){
  ctx.fillStyle = 'rgba(30,20,10,.28)'; rr(x - w/2 + 3, y - 15 + 4, w, 30, 9); ctx.fill();
  ctx.fillStyle = bg; rr(x - w/2, y - 15, w, 30, 9); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.22)'; rr(x - w/2 + 4, y - 12, w - 8, 10, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(40,25,10,.55)'; ctx.lineWidth = 2; rr(x - w/2, y - 15, w, 30, 9); ctx.stroke();
  ctx.fillStyle = fg; ctx.font = '900 ' + (size || 15) + 'px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}
function drawBuildingBase(x, y, w, h, color){
  ctx.fillStyle = 'rgba(30,25,15,.10)'; rr(x - 6, y + h - 4, w + 12, 14, 7); ctx.fill();
  ctx.fillStyle = 'rgba(20,15,8,.22)'; rr(x + 7, y + 9, w, h, 11); ctx.fill();
  ctx.fillStyle = vgrad(x, y, w, h, shade(color, 26), shade(color, -22)); rr(x, y, w, h, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(50,35,18,.40)'; ctx.lineWidth = 2; rr(x, y, w, h, 11); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(x + 3, y + 3, w - 6, 16, 8); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.10)'; rr(x, y + h - 18, w, 18, 10); ctx.fill();
}
function drawWindow(x, y, w, h, warm){
  ctx.fillStyle = '#5a4632'; rr(x - 3, y - 3, w + 6, h + 6, 6); ctx.fill();
  ctx.fillStyle = warm ? '#ffd98a' : '#8ec8dd'; rr(x, y, w, h, 4); ctx.fill();
  var wg = ctx.createLinearGradient(x, y, x + w, y + h); wg.addColorStop(0, 'rgba(255,255,255,.55)'); wg.addColorStop(0.45, 'rgba(255,255,255,.06)'); wg.addColorStop(1, 'rgba(20,40,60,.14)');
  ctx.fillStyle = wg; rr(x, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x + w/2, y); ctx.lineTo(x + w/2, y + h); ctx.moveTo(x, y + h/2); ctx.lineTo(x + w, y + h/2); ctx.stroke();
  ctx.strokeStyle = 'rgba(50,35,18,.5)'; ctx.lineWidth = 1.6; rr(x, y, w, h, 4); ctx.stroke();
}
function drawDoor(x, y, w, h, color){
  ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(x + 3, y + 4, w, h, 7); ctx.fill();
  ctx.fillStyle = vgrad(x, y, w, h, shade(color, 18), shade(color, -20)); rr(x, y, w, h, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,25,10,.5)'; ctx.lineWidth = 2; rr(x, y, w, h, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.6; rr(x + 6, y + 8, w - 12, h*0.38, 4); ctx.stroke(); rr(x + 6, y + h*0.52, w - 12, h*0.34, 4); ctx.stroke();
  ctx.fillStyle = '#ffd94d'; circle(x + w - 9, y + h*0.52, 3.6); ctx.fill();
  ctx.fillStyle = '#a86e00'; circle(x + w - 9, y + h*0.52, 1.6); ctx.fill();
}
function drawStall(x, y, canopy){
  ctx.fillStyle = 'rgba(20,15,5,.20)'; rr(x + 5, y + 8, 92, 132, 9); ctx.fill();
  ctx.fillStyle = vgrad(x, y, 92, 132, '#c99a58', '#9c7439'); rr(x, y, 92, 132, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,12,.45)'; ctx.lineWidth = 2; rr(x, y, 92, 132, 8); ctx.stroke();
  ctx.fillStyle = '#6f5133'; rr(x + 7, y + 42, 78, 82, 6); ctx.fill();
  ctx.fillStyle = '#8a6844'; rr(x + 11, y + 46, 70, 74, 5); ctx.fill();
  var i;
  for (i = 0; i < 5; i++){
    var cg = ctx.createLinearGradient(x, y - 14, x, y + 10); if (i % 2){ cg.addColorStop(0, '#fff8ea'); cg.addColorStop(1, '#e3d2ae'); } else { cg.addColorStop(0, shade(canopy, 26)); cg.addColorStop(1, shade(canopy, -22)); }
    ctx.fillStyle = cg; ctx.fillRect(x - 5 + i * 20.4, y - 14, 20.4, 20);
    ctx.beginPath(); ctx.arc(x - 5 + i * 20.4 + 10.2, y + 6, 10.2, 0, Math.PI); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(x - 5, y + 16, 102, 5);
  var cols = ['#e2574c','#ffb52e','#7ac74f','#ff8a5c'];
  for (i = 0; i < 8; i++){
    var fx2 = x + 19 + (i % 4) * 18.5, fy2 = y + 64 + Math.floor(i / 4) * 24;
    ctx.fillStyle = rgrad(fx2, fy2, 8.5, shade(cols[i % 4], 40), shade(cols[i % 4], -18)); circle(fx2, fy2, 8.5); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,10,.28)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; circle(fx2 - 2.6, fy2 - 2.8, 2.2); ctx.fill();
  }
  ctx.fillStyle = '#5d4020'; rr(x + 10, y + 108, 72, 5, 2); ctx.fill();
  ctx.fillStyle = '#ffd94d'; rr(x + 30, y + 22, 32, 13, 3); ctx.fill(); ctx.fillStyle = '#5d4020'; ctx.font = '900 9px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FRESCO', x + 46, y + 29);
}
function drawLamp(x, y){
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y + 3, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  var lg = ctx.createLinearGradient(x - 3, y, x + 3, y); lg.addColorStop(0, '#5a6b74'); lg.addColorStop(0.5, '#2f3d46'); lg.addColorStop(1, '#1f2a31');
  ctx.fillStyle = lg; rr(x - 2.5, y - 28, 5, 30, 2); ctx.fill();
  ctx.fillStyle = '#2f3d46'; rr(x - 6, y - 36, 12, 5, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,110,.20)'; circle(x, y - 30, 15); ctx.fill();
  ctx.fillStyle = rgrad(x, y - 30, 7, '#fff6cf', '#f5b93e'); circle(x, y - 30, 6.5); ctx.fill();
  ctx.strokeStyle = '#2f3d46'; ctx.lineWidth = 1.6; ctx.stroke();
}

function drawMap(){
  var groundG = ctx.createLinearGradient(0, 0, 0, WORLD.h); groundG.addColorStop(0, '#e3d0a2'); groundG.addColorStop(0.55, '#d9c69c'); groundG.addColorStop(1, '#cdb488');
  ctx.fillStyle = groundG; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  var gx, gy, tx, ty, fi;
  for (tx = 0; tx < WORLD.w / 48; tx++) for (ty = 0; ty < WORLD.h / 48; ty++){
    if ((tx + ty) % 2 === 0){ ctx.fillStyle = 'rgba(255,248,225,.16)'; ctx.fillRect(tx * 48, ty * 48, 48, 48); }
    var sr = seedRand(tx * 31 + ty * 57);
    if (sr > 0.55){ ctx.fillStyle = 'rgba(110,85,45,.10)'; ctx.beginPath(); ctx.arc(tx * 48 + 8 + sr * 30, ty * 48 + 10 + sr * 26, 1.6 + sr * 1.6, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(110,85,45,.22)'; ctx.lineWidth = 1.4;
  for (gx = 0; gx <= WORLD.w; gx += 48){ ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, WORLD.h); ctx.stroke(); }
  for (gy = 0; gy <= WORLD.h; gy += 48){ ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(WORLD.w, gy); ctx.stroke(); }
  var grassG = ctx.createLinearGradient(0, 0, 0, 42); grassG.addColorStop(0, '#8fc46a'); grassG.addColorStop(1, '#6f9e4e');
  ctx.fillStyle = grassG; ctx.fillRect(0, 0, WORLD.w, 42);
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(0, 0, WORLD.w, 14); ctx.fillRect(0, 28, WORLD.w, 14);
  ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(0, 40, WORLD.w, 3);
  for (fi = 0; fi < 26; fi++){ var fx = seedRand(fi * 7 + 3) * WORLD.w, fy = 6 + seedRand(fi * 13) * 30; ctx.fillStyle = fi % 3 ? '#fff3a3' : '#ff9ec2'; circle(fx, fy, 2); ctx.fill(); }
  // park corner
  ctx.fillStyle = 'rgba(30,50,20,.18)'; rr(876, 332, 296, 150, 18); ctx.fill();
  var parkG = ctx.createLinearGradient(872, 326, 1168, 476); parkG.addColorStop(0, '#86bd63'); parkG.addColorStop(1, '#639747');
  ctx.fillStyle = parkG; rr(872, 326, 296, 150, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(35,70,25,.35)'; ctx.lineWidth = 2; rr(872, 326, 296, 150, 16); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.12)'; for (fi = 0; fi < 5; fi++) ctx.fillRect(884 + fi * 58, 330, 26, 142);
  ctx.fillStyle = '#e0cda0'; rr(886, 400, 268, 16, 8); ctx.fill(); ctx.strokeStyle = 'rgba(110,85,45,.3)'; ctx.lineWidth = 1.4; rr(886, 400, 268, 16, 8); ctx.stroke();
  ctx.fillStyle = '#7c4f24'; rr(970, 352, 66, 9, 4); ctx.fill(); ctx.fillStyle = '#5d3a18'; rr(970, 352, 66, 4, 2); ctx.fill();
  ctx.fillStyle = '#4a2f14'; rr(976, 361, 8, 13, 2); ctx.fill(); rr(1022, 361, 8, 13, 2); ctx.fill();
  ctx.fillStyle = '#e84f83'; for (fi = 0; fi < 7; fi++){ circle(892 + fi * 38 + seedRand(fi) * 10, 440 + seedRand(fi * 3) * 10, 3.2); ctx.fill(); }
  ctx.fillStyle = '#ffb52e'; for (fi = 0; fi < 5; fi++){ circle(910 + fi * 48, 458, 2.6); ctx.fill(); }

  // Café da Geo
  drawBuildingBase(35, 55, 300, 205, '#eec493');
  ctx.fillStyle = vgrad(27, 42, 316, 32, '#c96a4a', '#a84a32'); rr(27, 42, 316, 32, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(60,30,15,.45)'; ctx.lineWidth = 2; rr(27, 42, 316, 32, 10); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.28)'; rr(33, 46, 304, 8, 4); ctx.fill();
  ctx.fillStyle = '#8a4a30'; for (fi = 0; fi < 9; fi++) ctx.fillRect(40 + fi * 34, 58, 18, 4);
  drawWindow(62, 96, 82, 54, true); drawWindow(226, 96, 82, 54, true);
  ctx.fillStyle = '#7a3b22'; rr(52, 158, 262, 7, 3); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.font = '700 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('· PÃO · CAFÉ · BOLOS ·', 185, 167);
  drawDoor(158, 172, 54, 88, '#7a4630');
  var ax;
  ctx.fillStyle = 'rgba(60,20,30,.20)'; rr(42, 204, 286, 12, 6); ctx.fill();
  for (ax = 0; ax < 10; ax++){
    var awnG = ctx.createLinearGradient(45 + ax * 28, 192, 45 + ax * 28, 224);
    if (ax % 2){ awnG.addColorStop(0, '#fff8ea'); awnG.addColorStop(1, '#e8d9bc'); } else { awnG.addColorStop(0, '#f46a9a'); awnG.addColorStop(1, '#d63d73'); }
    ctx.fillStyle = awnG; ctx.fillRect(45 + ax * 28, 192, 28, 24);
    ctx.beginPath(); ctx.arc(45 + ax * 28 + 14, 216, 14, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(90,30,40,.25)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.fillStyle = '#3a2a20'; for (ax = 0; ax < 5; ax++){ ctx.fillRect(66 + ax * 56, 226, 2, 7); ctx.fillStyle = '#ffd94d'; circle(67 + ax * 56, 237, 3.4); ctx.fill(); ctx.fillStyle = 'rgba(255,217,77,.28)'; circle(67 + ax * 56, 237, 8); ctx.fill(); ctx.fillStyle = '#3a2a20'; }
  sign(185, 62, 196, 'CAFÉ DA GEO', '#2e2018', '#ffd9e8', 17);

  // Clínica
  drawBuildingBase(390, 60, 230, 190, '#f2f6f0');
  ctx.fillStyle = vgrad(382, 48, 246, 30, '#3db3a4', '#237a6f'); rr(382, 48, 246, 30, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(15,55,50,.45)'; ctx.lineWidth = 2; rr(382, 48, 246, 30, 10); ctx.stroke();
  ctx.fillStyle = '#fff'; circle(505, 122, 30); ctx.fill(); ctx.strokeStyle = '#c8d8d2'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e04848'; rr(494, 100, 22, 44, 4); ctx.fill(); rr(483, 111, 44, 22, 4); ctx.fill();
  drawWindow(412, 96, 50, 56, false); drawWindow(548, 96, 50, 56, false);
  ctx.fillStyle = '#2f8f83'; rr(408, 162, 194, 6, 3); ctx.fill();
  drawDoor(480, 176, 50, 74, '#46606b');
  sign(505, 60, 156, 'CLÍNICA', '#ffffff', '#1c6b60', 15);

  // Houses
  function house(x, wall, roof, doorC){
    drawBuildingBase(x, 85, 118, 150, wall);
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.moveTo(x - 14, 92); ctx.lineTo(x + 59, 44); ctx.lineTo(x + 132, 92); ctx.lineTo(x + 124, 92); ctx.lineTo(x + 59, 54); ctx.lineTo(x - 6, 92); ctx.closePath(); ctx.fill();
    var rg = ctx.createLinearGradient(x, 46, x, 92); rg.addColorStop(0, shade(roof, 22)); rg.addColorStop(1, shade(roof, -24));
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(x - 12, 90); ctx.lineTo(x + 59, 46); ctx.lineTo(x + 130, 90); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(50,25,10,.4)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(60,30,12,.28)'; ctx.lineWidth = 1.4;
    var ri; for (ri = 1; ri < 4; ri++){ ctx.beginPath(); ctx.moveTo(x - 12 + ri * 14, 90 - ri * 11); ctx.lineTo(x + 130 - ri * 14, 90 - ri * 11); ctx.stroke(); }
    ctx.fillStyle = '#9a9a92'; rr(x + 84, 58, 16, 26, 3); ctx.fill(); ctx.fillStyle = '#7c7c74'; rr(x + 82, 54, 20, 7, 3); ctx.fill();
    drawDoor(x + 42, 168, 34, 67, doorC);
    drawWindow(x + 14, 112, 30, 32, true); drawWindow(x + 74, 112, 30, 32, true);
    ctx.fillStyle = '#7a4a2a'; rr(x + 12, 146, 34, 9, 3); ctx.fill(); rr(x + 72, 146, 34, 9, 3); ctx.fill();
    ctx.fillStyle = '#e84f83'; circle(x + 20, 147, 3); ctx.fill(); circle(x + 30, 145, 3); ctx.fill(); circle(x + 80, 147, 3); ctx.fill(); circle(x + 90, 145, 3); ctx.fill();
    ctx.fillStyle = '#4c9440'; circle(x + 25, 149, 4); ctx.fill(); circle(x + 85, 149, 4); ctx.fill();
  }
  house(650, '#f5e0ae', '#b4633f', '#6d3f2a');
  house(788, '#ddeaf2', '#5d7d95', '#40586b');

  // Mercado stalls
  drawStall(932, 78, '#e2574c');
  drawStall(1044, 78, '#2e9e5b');
  sign(1042, 56, 176, 'MERCADO', '#223d24', '#ffe9a8', 16);

  // Bus stop
  ctx.fillStyle = 'rgba(0,0,0,.16)'; rr(626, 434, 126, 12, 6); ctx.fill();
  ctx.fillStyle = '#3d4f59'; rr(618, 388, 134, 9, 4); ctx.fill();
  ctx.fillStyle = 'rgba(190,225,240,.5)'; rr(624, 397, 122, 30, 4); ctx.fill();
  ctx.strokeStyle = '#3d4f59'; ctx.lineWidth = 3; rr(624, 397, 122, 30, 4); ctx.stroke();
  ctx.fillStyle = '#31424c'; rr(626, 392, 7, 50, 2); ctx.fill(); rr(737, 392, 7, 50, 2); ctx.fill();
  ctx.fillStyle = '#a86f3a'; rr(632, 424, 106, 7, 3); ctx.fill(); ctx.fillStyle = '#7c4f24'; rr(636, 431, 7, 10, 2); ctx.fill(); rr(727, 431, 7, 10, 2); ctx.fill();
  ctx.fillStyle = '#fff8e7'; rr(700, 402, 20, 24, 2); ctx.fill(); ctx.fillStyle = '#5a6b74'; ctx.fillRect(703, 406, 14, 2); ctx.fillRect(703, 411, 14, 2); ctx.fillRect(703, 416, 9, 2);
  sign(685, 376, 78, 'BUS', '#ffd94d', '#263238', 14);

  // Road
  ctx.fillStyle = vgrad(0, 470, WORLD.w, 38, '#dcc9a0', '#bfa87c'); ctx.fillRect(0, 470, WORLD.w, 38);
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(0, 470, WORLD.w, 4);
  ctx.fillStyle = 'rgba(90,70,40,.35)'; ctx.fillRect(0, 504, WORLD.w, 4);
  var roadG = ctx.createLinearGradient(0, 508, 0, 666); roadG.addColorStop(0, '#52565e'); roadG.addColorStop(0.5, '#43474e'); roadG.addColorStop(1, '#383c42');
  ctx.fillStyle = roadG; ctx.fillRect(0, 508, WORLD.w, 158);
  var rk; for (rk = 0; rk < 90; rk++){ var rx = seedRand(rk * 3 + 1) * WORLD.w, ry = 514 + seedRand(rk * 7) * 146; ctx.fillStyle = seedRand(rk) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.10)'; ctx.beginPath(); ctx.arc(rx, ry, 1 + seedRand(rk * 5) * 2.4, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.13)';
  ctx.beginPath(); ctx.ellipse(225, 557, 46, 13, 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(935, 619, 55, 14, -0.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = vgrad(0, 666, WORLD.w, 42, '#d8c294', '#bfa87c'); ctx.fillRect(0, 666, WORLD.w, 42);
  ctx.fillStyle = 'rgba(90,70,40,.35)'; ctx.fillRect(0, 666, WORLD.w, 4);
  var lowG = ctx.createLinearGradient(0, 708, 0, 760); lowG.addColorStop(0, '#86b862'); lowG.addColorStop(1, '#5f8f42');
  ctx.fillStyle = lowG; ctx.fillRect(0, 708, WORLD.w, 52);
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(0, 708, WORLD.w, 12); ctx.fillRect(0, 734, WORLD.w, 12);
  var cz;
  for (cz = 0; cz < 6; cz++){
    var cw = ctx.createLinearGradient(566, 516 + cz * 25, 642, 516 + cz * 25); cw.addColorStop(0, 'rgba(255,255,255,.88)'); cw.addColorStop(1, 'rgba(230,230,225,.68)');
    ctx.fillStyle = cw; rr(566, 516 + cz * 25, 76, 13, 3); ctx.fill();
  }
  ctx.fillStyle = '#f5c93e';
  var dx2;
  for (dx2 = 12; dx2 < WORLD.w; dx2 += 64){ if (dx2 > 540 && dx2 < 680) continue; rr(dx2, 582, 38, 7, 3); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(dx2, 587, 38, 2); ctx.fillStyle = '#f5c93e'; }
  drawLamp(70, 462); drawLamp(1130, 462); drawLamp(470, 462); drawLamp(760, 462);
  // store-zone patio tints
  ctx.fillStyle = 'rgba(232,79,131,.08)'; rr(38, 282, 330, 108, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(232,79,131,.30)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); rr(38, 282, 330, 108, 12); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(46,158,91,.09)'; rr(918, 276, 238, 92, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(46,158,91,.32)'; ctx.setLineDash([8, 6]); rr(918, 276, 238, 92, 12); ctx.stroke(); ctx.setLineDash([]);
  // door mats
  ctx.fillStyle = '#b03a5b'; rr(185 - 24, 258, 48, 10, 4); ctx.fill();
  ctx.fillStyle = '#5d7d95'; rr(709 - 24, 238, 48, 10, 4); ctx.fill();
}

function roomShell(w, h, floor, wall, title, titleBg, titleFg){
  ctx.fillStyle = '#141a13'; ctx.fillRect(-400, -300, w + 800, h + 600);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = floor; ctx.fillRect(14, 46, w - 28, h - 60);
  var tx, ty;
  ctx.strokeStyle = 'rgba(90,60,30,.16)'; ctx.lineWidth = 1.2;
  for (tx = 14; tx < w - 14; tx += 44){ ctx.beginPath(); ctx.moveTo(tx, 46); ctx.lineTo(tx, h - 14); ctx.stroke(); }
  for (ty = 46; ty < h - 14; ty += 44){ ctx.beginPath(); ctx.moveTo(14, ty); ctx.lineTo(w - 14, ty); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(40,25,10,.5)'; ctx.lineWidth = 3; ctx.strokeRect(7, 39, w - 14, h - 46);
  sign(w / 2, 26, 230, title, titleBg, titleFg, 15);
  // exit mat
  ctx.fillStyle = '#b03a5b'; rr(w/2 - 52, h - 40, 104, 30, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; rr(w/2 - 52, h - 40, 104, 30, 6); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '900 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('▼ STREET', w / 2, h - 24);
}
function drawCafeRoom(){
  roomShell(680, 460, '#d9b98a', '#7a4a30', 'CAFÉ DA GEO', '#2e2018', '#ffd9e8');
  // counter + case
  ctx.fillStyle = vgrad(70, 112, 340, 42, '#8a5a34', '#6b4423'); rr(70, 112, 340, 42, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(40,25,10,.5)'; ctx.lineWidth = 2; rr(70, 112, 340, 42, 6); ctx.stroke();
  ctx.fillStyle = '#fff6e2'; rr(86, 120, 120, 12, 4); ctx.fill();
  ctx.fillStyle = '#5d3a18'; ctx.font = '900 10px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MENU · CAFÉ · PÃO DE QUEIJO', 146, 127);
  ctx.fillStyle = 'rgba(190,225,240,.55)'; rr(516, 100, 104, 42, 6); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2; rr(516, 100, 104, 42, 6); ctx.stroke();
  ctx.fillStyle = '#e88bb0'; circle(540, 122, 7); ctx.fill(); ctx.fillStyle = '#ffb52e'; circle(568, 122, 7); ctx.fill(); ctx.fillStyle = '#7ac74f'; circle(596, 122, 7); ctx.fill();
  // round tables (solids)
  var tables = [[150,282],[332,302],[512,272]], ti;
  for (ti = 0; ti < tables.length; ti++){
    var cx = tables[ti][0], cy = tables[ti][1];
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(cx + 4, cy + 8, 25, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6e2'; circle(cx, cy, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(120,85,45,.4)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#8a5a34'; circle(cx - 6, cy - 3, 3.6); ctx.fill(); ctx.fillStyle = '#e84f83'; circle(cx + 7, cy + 4, 3); ctx.fill();
  }
  // corner plants
  var pl = [[58,392],[622,392]], pi;
  for (pi = 0; pi < pl.length; pi++){
    ctx.fillStyle = '#a8542c'; rr(pl[pi][0] - 10, pl[pi][1] - 4, 20, 14, 3); ctx.fill();
    ctx.fillStyle = '#3f7d33'; circle(pl[pi][0] - 6, pl[pi][1] - 10, 8); ctx.fill(); circle(pl[pi][0] + 6, pl[pi][1] - 12, 9); ctx.fill(); circle(pl[pi][0], pl[pi][1] - 18, 8); ctx.fill();
  }
}
function drawHouseRoom(){
  roomShell(640, 440, '#c9d4e2', '#5d6d85', 'MEL’S APARTMENT', '#33475e', '#ffe9a8');
  // bed
  ctx.fillStyle = '#845ec2'; rr(36, 82, 122, 64, 8); ctx.fill();
  ctx.fillStyle = '#fff6e2'; rr(44, 88, 50, 26, 6); ctx.fill();
  ctx.fillStyle = shade('#845ec2', -26); rr(36, 122, 122, 24, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(40,25,60,.4)'; ctx.lineWidth = 2; rr(36, 82, 122, 64, 8); ctx.stroke();
  // sofa
  ctx.fillStyle = '#c96a4a'; rr(228, 86, 152, 46, 10); ctx.fill();
  ctx.fillStyle = shade('#c96a4a', 22); rr(238, 94, 60, 30, 7); ctx.fill(); rr(310, 94, 60, 30, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,25,10,.4)'; ctx.lineWidth = 2; rr(228, 86, 152, 46, 10); ctx.stroke();
  // desk with glowing laptop — the clue glitters here
  ctx.fillStyle = vgrad(466, 82, 134, 44, '#8a5a34', '#6b4423'); rr(466, 82, 134, 44, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(40,25,10,.5)'; ctx.lineWidth = 2; rr(466, 82, 134, 44, 6); ctx.stroke();
  ctx.fillStyle = '#263238'; rr(512, 88, 34, 24, 3); ctx.fill();
  ctx.fillStyle = '#9be7ff'; rr(515, 91, 28, 18, 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)'; rr(480, 118, 22, 3, 1); ctx.fill(); rr(560, 100, 26, 3, 1); ctx.fill(); rr(566, 116, 18, 3, 1); ctx.fill();
  // kitchen counter
  ctx.fillStyle = '#e8e2d4'; rr(36, 282, 112, 40, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(60,55,45,.45)'; ctx.lineWidth = 2; rr(36, 282, 112, 40, 6); ctx.stroke();
  ctx.fillStyle = '#5a6b74'; circle(66, 302, 9); ctx.fill(); circle(104, 302, 9); ctx.fill();
  // shelf
  ctx.fillStyle = '#6b4423'; rr(556, 176, 46, 112, 5); ctx.fill();
  ctx.fillStyle = '#e84f83'; rr(564, 190, 12, 18, 2); ctx.fill(); ctx.fillStyle = '#ffb52e'; rr(580, 190, 12, 18, 2); ctx.fill();
  ctx.fillStyle = '#7ac74f'; rr(564, 222, 12, 18, 2); ctx.fill(); ctx.fillStyle = '#8ec8dd'; rr(580, 222, 12, 18, 2); ctx.fill();
  ctx.fillStyle = '#845ec2'; rr(564, 254, 28, 18, 2); ctx.fill();
  // chair + plant
  ctx.fillStyle = '#5d3a18'; circle(520, 158, 11); ctx.fill(); ctx.fillStyle = '#7c4f24'; circle(520, 158, 7); ctx.fill();
  ctx.fillStyle = '#a8542c'; rr(588, 372, 20, 14, 3); ctx.fill();
  ctx.fillStyle = '#3f7d33'; circle(592, 366, 8); ctx.fill(); circle(604, 364, 9); ctx.fill(); circle(598, 356, 8); ctx.fill();
}

// ---------- Breakables, throwables, pickups ----------
function drawBreakable(b){
  if (b.broken){
    ctx.fillStyle = 'rgba(60,40,20,.25)';
    ctx.beginPath(); ctx.ellipse(b.x, b.y + b.h/2 - 4, b.w/2, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = b.type === 'bush' ? '#4c7038' : '#8a6844';
    for (var i = 0; i < 4; i++){
      var a = seedRand(b.seed * 13 + i * 7) * Math.PI * 2, d = 6 + seedRand(i * 3 + b.seed) * 12;
      ctx.fillRect(b.x + Math.cos(a) * d - 3, b.y + b.h/2 - 6 + Math.sin(a) * 3, 6, 3);
    }
    return;
  }
  var shake = b.hitT > 0 ? Math.sin(elapsed * 70) * 2 : 0;
  ctx.save();
  ctx.translate(b.x + shake, b.y);
  var cracked = b.hp < b.maxHp;
  if (b.type === 'pot'){
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(2, 13, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = vgrad(-13, -12, 26, 26, '#d97f4a', '#a8542c'); rr(-13, -12, 26, 26, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(70,35,15,.45)'; ctx.lineWidth = 1.8; rr(-13, -12, 26, 26, 7); ctx.stroke();
    ctx.fillStyle = '#3f7d33'; circle(-6, -14, 7); ctx.fill(); circle(5, -16, 8); ctx.fill(); circle(0, -10, 6); ctx.fill();
    ctx.fillStyle = '#e84f83'; circle(-5, -16, 2.4); ctx.fill(); circle(6, -13, 2.2); ctx.fill();
  } else if (b.type === 'planter'){
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(2, 13, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = vgrad(-17, -6, 34, 20, '#9c7439', '#77572a'); rr(-17, -6, 34, 20, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,12,.45)'; ctx.lineWidth = 1.8; rr(-17, -6, 34, 20, 5); ctx.stroke();
    ctx.fillStyle = '#35702a'; circle(-9, -10, 8); ctx.fill(); circle(2, -14, 10); ctx.fill(); circle(11, -9, 7); ctx.fill();
    ctx.fillStyle = '#4c9440'; circle(-3, -12, 6); ctx.fill(); circle(7, -15, 5); ctx.fill();
    ctx.fillStyle = '#fff3a3'; circle(-8, -13, 2); ctx.fill(); circle(9, -11, 2); ctx.fill();
  } else if (b.type === 'crate'){
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(2, 14, 19, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = vgrad(-17, -15, 34, 30, '#c9a15f', '#a87f42'); rr(-17, -15, 34, 30, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(70,45,15,.55)'; ctx.lineWidth = 2; rr(-17, -15, 34, 30, 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,60,20,.5)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-17, -15); ctx.lineTo(17, 15); ctx.moveTo(17, -15); ctx.lineTo(-17, 15); ctx.stroke();
    ctx.strokeStyle = 'rgba(70,45,15,.55)'; rr(-17, -15, 34, 30, 4); ctx.stroke();
  } else if (b.type === 'bush'){
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(2, 15, 21, 6, 0, 0, Math.PI * 2); ctx.fill();
    var blobs = [[0,-8,15],[-12,-2,11],[12,-3,12],[-5,-15,10],[7,-14,9],[0,2,13]];
    var shades = ['#2f6b2a','#3f7d33','#4c9440','#5da84e','#3a752f','#69b457'];
    for (var bi = 0; bi < blobs.length; bi++){
      ctx.fillStyle = rgrad(blobs[bi][0], blobs[bi][1], blobs[bi][2], shade(shades[bi], 24), shades[bi]);
      circle(blobs[bi][0], blobs[bi][1], blobs[bi][2]); ctx.fill();
    }
    ctx.fillStyle = '#e84f83'; circle(-10, -8, 2.2); ctx.fill(); circle(11, -12, 2); ctx.fill();
    ctx.fillStyle = '#ffb52e'; circle(2, -4, 2); ctx.fill();
  } else if (b.type === 'table'){
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(3, 8, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4a2e'; ctx.fillRect(-2, -6, 4, 14);
    var ug = ctx.createRadialGradient(-6, -14, 3, 0, -8, 25); ug.addColorStop(0, '#f78fb8'); ug.addColorStop(1, '#d63d73');
    ctx.fillStyle = ug; circle(0, -8, 24); ctx.fill(); ctx.strokeStyle = 'rgba(60,25,15,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fff6e2'; circle(0, -8, 14.5); ctx.fill(); ctx.strokeStyle = 'rgba(120,85,45,.3)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#8a5a34'; circle(-5, -10, 3.2); ctx.fill(); ctx.fillStyle = '#fff'; circle(6, -5, 2.4); ctx.fill();
  }
  if (cracked){
    ctx.strokeStyle = 'rgba(30,20,10,.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, -12); ctx.lineTo(-1, -3); ctx.lineTo(-7, 4); ctx.lineTo(-2, 12);
    ctx.moveTo(-1, -3); ctx.lineTo(7, 1);
    ctx.stroke();
  }
  ctx.restore();
}
function drawThrowableIcon(type, x, y, s, spin){
  ctx.save();
  ctx.translate(x, y);
  if (spin) ctx.rotate(spin);
  ctx.scale(s, s);
  if (type === 'cup'){
    ctx.fillStyle = '#fff6e2'; rr(-6, -7, 12, 14, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,.5)'; ctx.lineWidth = 1.6; rr(-6, -7, 12, 14, 3); ctx.stroke();
    ctx.fillStyle = '#8a5a34'; rr(-6, -7, 12, 5, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,.6)'; ctx.beginPath(); ctx.arc(8.5, 0, 3.4, -1.1, 1.1); ctx.stroke();
  } else if (type === 'cone'){
    ctx.fillStyle = '#e86a2e'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff6e2'; ctx.fillRect(-4.6, 0, 9.2, 3.6);
    ctx.fillStyle = '#c6531f'; rr(-10, 8, 20, 4, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(80,30,5,.4)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(-8, 8); ctx.closePath(); ctx.stroke();
  } else {
    ctx.fillStyle = vgrad(-11, -10, 22, 20, '#c9a15f', '#a87f42'); rr(-11, -10, 22, 20, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(70,45,15,.55)'; ctx.lineWidth = 1.8; rr(-11, -10, 22, 20, 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-11, -10); ctx.lineTo(11, 10); ctx.moveTo(11, -10); ctx.lineTo(-11, 10); ctx.stroke();
  }
  ctx.restore();
}
function drawPickup(u){
  if (u.type === 'coin'){
    var sq = Math.abs(Math.sin(u.t * 6));
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(u.x, u.y + 6, 7, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(u.x, u.y - 4 + Math.sin(u.t * 5) * 1.6); ctx.scale(0.35 + 0.65 * sq, 1);
    ctx.fillStyle = rgrad(0, 0, 8, '#fff3a3', '#d98a00'); circle(0, 0, 7.5); ctx.fill();
    ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#8a5a00'; ctx.font = '900 8px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('¢', 0, 0.5);
    ctx.restore();
  } else if (u.type === 'heart'){
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(u.x, u.y + 8, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    var hs = 1 + Math.sin(u.t * 6) * 0.1;
    ctx.save(); ctx.translate(u.x, u.y - 2 + Math.sin(u.t * 4) * 2); ctx.scale(hs, hs);
    ctx.fillStyle = '#e84f6a';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.bezierCurveTo(-11, -1, -7, -10, 0, -4);
    ctx.bezierCurveTo(7, -10, 11, -1, 0, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; circle(-3.4, -3.4, 2.2); ctx.fill();
    ctx.restore();
  } else if (u.type === 'clue'){
    var bob = Math.sin(u.t * 4) * 2.4;
    ctx.fillStyle = 'rgba(255,217,77,.3)'; circle(u.x, u.y - 8 + bob, 17 + Math.sin(u.t * 5) * 3); ctx.fill();
    ctx.fillStyle = '#fff8e7'; rr(u.x - 8, u.y - 16 + bob, 16, 13, 2); ctx.fill();
    ctx.strokeStyle = '#a86e00'; ctx.lineWidth = 1.6; rr(u.x - 8, u.y - 16 + bob, 16, 13, 2); ctx.stroke();
    ctx.fillStyle = '#e84f83'; circle(u.x, u.y - 9.5 + bob, 3); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    for (var si = 0; si < 3; si++){
      var sa = u.t * 2.4 + si * 2.1, sx = u.x + Math.cos(sa) * 15, sy = u.y - 10 + bob + Math.sin(sa) * 9;
      circle(sx, sy, 1.7); ctx.fill();
    }
  }
}

// ---------- Characters, drawn in code (no image files needed) ----------
function drawCharacter(c2, cfg, opts){
  // opts: dir, walkPhase, moving, punchT (0..1 progress or -1), flash, scaleK
  var dir = opts.dir || 'down';
  var s = (cfg.scale || 1) * (opts.scaleK || 1);
  var flash = opts.flash;
  var skin = flash ? '#ffffff' : cfg.skin;
  var hair = flash ? '#ffffff' : cfg.hair;
  var top = flash ? '#ffffff' : cfg.top;
  var pants = flash ? '#ffffff' : cfg.pants;
  var ph = opts.moving ? Math.sin(opts.walkPhase || 0) : 0;
  var legSwing = ph * 4.5 * s;
  var bobY = opts.moving ? Math.abs(Math.cos(opts.walkPhase || 0)) * -1.4 * s : Math.sin((opts.idleT || 0) * 2) * 0.5;
  c2.save();
  c2.scale(s, s);
  c2.translate(0, bobY);
  // shadow
  c2.fillStyle = 'rgba(30,35,20,.25)';
  c2.beginPath(); c2.ellipse(0, 15 - bobY, 11, 4, 0, 0, Math.PI * 2); c2.fill();
  // long hair behind the body (Geo)
  if (cfg.style === 'long' && dir !== 'up'){
    c2.fillStyle = hair;
    rr2(c2, -8.5, -14, 17, 26, 7); c2.fill();
  }
  // legs
  c2.fillStyle = pants;
  if (dir === 'left' || dir === 'right'){
    rr2(c2, -3.5, 4, 7, 11 + Math.abs(legSwing) * 0.4, 3); c2.fill();
  } else {
    rr2(c2, -7.5, 4 + Math.max(0, legSwing) * 0.4, 6.4, 11 - Math.max(0, legSwing) * 0.3, 3); c2.fill();
    rr2(c2, 1.1, 4 + Math.max(0, -legSwing) * 0.4, 6.4, 11 - Math.max(0, -legSwing) * 0.3, 3); c2.fill();
  }
  // shoes
  c2.fillStyle = flash ? '#ffffff' : '#2b2b30';
  if (dir === 'left' || dir === 'right'){ rr2(c2, -4.5, 13.4, 9, 3.6, 1.8); c2.fill(); }
  else { rr2(c2, -8.2, 13.4 + Math.max(0, legSwing) * 0.3, 7.4, 3.6, 1.8); c2.fill(); rr2(c2, 0.8, 13.4 + Math.max(0, -legSwing) * 0.3, 7.4, 3.6, 1.8); c2.fill(); }
  // body
  c2.fillStyle = top;
  rr2(c2, -9, -8, 18, 14.5, 5); c2.fill();
  c2.fillStyle = 'rgba(0,0,0,.14)'; rr2(c2, -9, 3.4, 18, 3.1, 1.5); c2.fill();
  // arms — the facing arm punches
  var punch = (opts.punchT !== undefined && opts.punchT >= 0) ? opts.punchT : -1;
  var ext = punch >= 0 ? Math.sin(Math.min(1, punch) * Math.PI) * 11 : 0;
  function arm(side){ // side: -1 left, +1 right (screen space)
    var ax = side * 10.5, ay = -4 + (opts.moving ? -ph * side * 2 : 0);
    c2.fillStyle = top; circ2(c2, ax, ay, 3.6); c2.fill();
    c2.fillStyle = skin; circ2(c2, ax, ay + 3.6, 2.9); c2.fill();
  }
  if (dir === 'down'){
    if (punch >= 0){
      arm(-1);
      c2.fillStyle = top; rr2(c2, 8, -6, 5 + ext, 6, 3); c2.fill();
      c2.fillStyle = skin; circ2(c2, 13 + ext, -3, 3.4); c2.fill();
    } else { arm(-1); arm(1); }
  } else if (dir === 'up'){
    if (punch >= 0){
      arm(-1);
      c2.fillStyle = top; rr2(c2, 8, -8, 5 + ext, 6, 3); c2.fill();
      c2.fillStyle = skin; circ2(c2, 13 + ext, -5, 3.4); c2.fill();
    } else { arm(-1); arm(1); }
  } else {
    var f = dir === 'right' ? 1 : -1;
    if (punch >= 0){
      c2.fillStyle = top; rr2(c2, f > 0 ? 2 : -7 - ext, -6, 5 + ext, 6, 3); c2.fill();
      c2.fillStyle = skin; circ2(c2, f * (13 + ext), -3, 3.4); c2.fill();
    } else {
      c2.fillStyle = top; circ2(c2, f * 9.5, -3, 3.6); c2.fill();
      c2.fillStyle = skin; circ2(c2, f * 9.5, 0.6, 2.9); c2.fill();
    }
  }
  // head
  var hy = -16;
  c2.fillStyle = skin; circ2(c2, 0, hy, 8.6); c2.fill();
  // hair / headgear by style
  c2.fillStyle = hair;
  if (cfg.style === 'long'){
    c2.beginPath(); c2.arc(0, hy - 1, 8.8, Math.PI * 0.95, Math.PI * 2.05); c2.fill();
    if (dir === 'down' || dir === 'up'){ rr2(c2, -9.4, hy - 3, 3.4, 12, 1.6); c2.fill(); rr2(c2, 6, hy - 3, 3.4, 12, 1.6); c2.fill(); }
    if (dir === 'up'){ circ2(c2, 0, hy + 1, 8.4); c2.fill(); }
  } else if (cfg.style === 'glasses'){
    c2.beginPath(); c2.arc(0, hy - 2.4, 8.6, Math.PI * 1.02, Math.PI * 1.98); c2.fill();
    rr2(c2, -8.6, hy - 3.4, 17.2, 3.4, 1.6); c2.fill();
  } else if (cfg.style === 'curly'){
    var cb = [[-6,-6],[0,-8],[6,-6],[-7,0],[7,0],[-3,-3],[3,-3]];
    for (var ci = 0; ci < cb.length; ci++){ circ2(c2, cb[ci][0], hy + cb[ci][1], 3.6); c2.fill(); }
  } else if (cfg.style === 'bun'){
    c2.beginPath(); c2.arc(0, hy - 2, 8.6, Math.PI, Math.PI * 2); c2.fill();
    circ2(c2, 0, hy - 10.5, 3.4); c2.fill();
  } else if (cfg.style === 'cap'){
    c2.beginPath(); c2.arc(0, hy - 1.6, 8.6, Math.PI, Math.PI * 2); c2.fill();
    var cf = dir === 'left' ? -1 : 1;
    if (dir === 'down') { rr2(c2, -8.6, hy - 2.6, 17.2, 2.8, 1.4); c2.fill(); }
    else if (dir !== 'up') { rr2(c2, cf > 0 ? 2 : -13, hy - 2.6, 11, 2.8, 1.4); c2.fill(); }
  } else if (cfg.style === 'mohawk'){
    rr2(c2, -2.2, hy - 14, 4.4, 9, 2); c2.fill();
    circ2(c2, 0, hy - 13.4, 2.6); c2.fill();
  } else if (cfg.style === 'hood'){
    c2.beginPath(); c2.arc(0, hy - 0.6, 9.6, 0, Math.PI * 2); c2.fill();
    c2.fillStyle = skin; circ2(c2, dir === 'up' ? 0 : 0, hy + 0.6, 6.8); c2.fill();
    if (dir === 'up'){ c2.fillStyle = hair; circ2(c2, 0, hy + 0.4, 7); c2.fill(); }
  } else if (cfg.style === 'bald'){
    c2.fillStyle = 'rgba(255,255,255,.35)'; circ2(c2, -2.6, hy - 4.6, 2.4); c2.fill();
  } else { // short / neat / round
    c2.beginPath(); c2.arc(0, hy - 2, 8.6, Math.PI * 0.98, Math.PI * 2.02); c2.fill();
    rr2(c2, -8.6, hy - 3.6, 17.2, 3, 1.5); c2.fill();
  }
  // face (not when seen from behind)
  if (dir !== 'up'){
    c2.fillStyle = flash ? '#ffffff' : '#241d18';
    var ex = dir === 'left' ? -2.4 : (dir === 'right' ? 2.4 : 0);
    circ2(c2, -3.2 + ex, hy + 0.4, 1.15); c2.fill();
    circ2(c2, 3.2 + ex, hy + 0.4, 1.15); c2.fill();
    if (cfg.style === 'glasses'){
      c2.strokeStyle = flash ? '#ffffff' : '#151312'; c2.lineWidth = 1.3;
      c2.strokeRect(-6.6 + ex, hy - 2.2, 5.6, 5); c2.strokeRect(1 + ex, hy - 2.2, 5.6, 5);
      c2.beginPath(); c2.moveTo(-1 + ex, hy); c2.lineTo(1 + ex, hy); c2.stroke();
    }
    if (cfg.style === 'mohawk'){ c2.fillStyle = flash ? '#ffffff' : '#7a2020'; rr2(c2, -4 + ex, hy - 6.4, 2.2, 6, 1); c2.fill(); }
  }
  c2.restore();
}
function rr2(c2, x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  c2.beginPath();
  c2.moveTo(x + r, y);
  c2.arcTo(x + w, y, x + w, y + h, r);
  c2.arcTo(x + w, y + h, x, y + h, r);
  c2.arcTo(x, y + h, x, y, r);
  c2.arcTo(x, y, x + w, y, r);
  c2.closePath();
}
function circ2(c2, x, y, r){ c2.beginPath(); c2.arc(x, y, r, 0, Math.PI * 2); }

function drawActor(a){
  var flash = a.hitT > 0 && Math.floor(elapsed * 20) % 2 === 0;
  if (a === player && player.invuln > 0 && Math.floor(elapsed * 14) % 2 === 0 && a.hitT <= 0) ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.translate(a.x, a.y);
  var punchT = a.punchT > 0 ? 1 - a.punchT / a.punchDur : -1;
  drawCharacter(ctx, a.cfg, { dir: a.dir, walkPhase: a.anim, moving: a.moving, punchT: punchT, flash: flash, idleT: elapsed + a.x });
  ctx.restore();
  ctx.globalAlpha = 1;
  // overlays: keeper temper, clue glint, carried item, enemy HP
  if (a.mode === 'chase'){
    ctx.fillStyle = '#d93b3b';
    ctx.font = '1000 17px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('!', a.x, a.y - 46 + Math.sin(elapsed * 6) * 2);
  }
  if (a.carrier){
    var gl = 1 + Math.sin(elapsed * 7) * 0.25;
    ctx.save(); ctx.translate(a.x + 13, a.y - 40); ctx.scale(gl, gl);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(0, -6); ctx.lineTo(1.8, -1.8); ctx.lineTo(6, 0); ctx.lineTo(1.8, 1.8); ctx.lineTo(0, 6); ctx.lineTo(-1.8, 1.8); ctx.lineTo(-6, 0); ctx.lineTo(-1.8, -1.8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (a.maxHp && !a.dead && a.hp < a.maxHp){
    ctx.fillStyle = 'rgba(20,20,20,.55)'; rr(a.x - 14, a.y - 44, 28, 5, 2.5); ctx.fill();
    ctx.fillStyle = a.hp > 1 ? '#7ac74f' : '#e84f6a'; rr(a.x - 13, a.y - 43, 26 * (a.hp / a.maxHp), 3, 1.5); ctx.fill();
  }
  if (a === player && carrying) drawThrowableIcon(carrying, a.x, a.y - 46 + Math.sin(elapsed * 5) * 1.6, 1.05, 0);
}

// ---------- Render ----------
var camX = 0, camY = 0, lastTs = 0;
function render(){
  var vw = view.w / view.zoom, vh = view.h / view.zoom;
  camX = player.x - vw / 2;
  camY = player.y - vh / 2;
  camX = CUR.w <= vw ? (CUR.w - vw) / 2 : Math.max(0, Math.min(CUR.w - vw, camX));
  camY = CUR.h <= vh ? (CUR.h - vh) / 2 : Math.max(0, Math.min(CUR.h - vh, camY));
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#87b66a';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-camX, -camY);
  if (scene === 'street') drawMap();
  else if (scene === 'cafe') drawCafeRoom();
  else drawHouseRoom();
  var i;
  for (i = 0; i < breakables.length; i++) drawBreakable(breakables[i]);
  for (i = 0; i < throwables.length; i++){
    var t = throwables[i];
    if (t.taken) continue;
    ctx.fillStyle = 'rgba(0,0,0,.13)'; ctx.beginPath(); ctx.ellipse(t.x, t.y + 7, 10, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    drawThrowableIcon(t.type, t.x, t.y - 2 + Math.sin(elapsed * 3 + t.x) * 1.2, 0.95, 0);
  }
  for (i = 0; i < pickups.length; i++) drawPickup(pickups[i]);
  var actors = [];
  actors.push(player);
  for (i = 0; i < streetNpcs.length; i++) actors.push(streetNpcs[i]);
  if (scene === 'street') for (i = 0; i < keepers.length; i++) actors.push(keepers[i]);
  for (i = 0; i < enemies.length; i++) if (!enemies[i].dead) actors.push(enemies[i]);
  actors.sort(function(a, b){ return a.y - b.y; });
  for (i = 0; i < actors.length; i++) drawActor(actors[i]);
  // the fallen
  for (i = 0; i < enemies.length; i++){
    var e = enemies[i];
    if (!e.dead) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, e.deadT / 0.5);
    ctx.translate(e.x, e.y + 8);
    ctx.rotate(Math.PI / 2.4);
    drawCharacter(ctx, e.cfg, { dir: 'down', walkPhase: 0, moving: false, punchT: -1, idleT: 0 });
    ctx.restore();
  }
  for (i = 0; i < projectiles.length; i++){
    var p = projectiles[i];
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 26, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
    drawThrowableIcon(p.type, p.x, p.y, 1.1, p.spin);
  }
  for (i = 0; i < particles.length; i++){
    var q = particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, q.life / q.max);
    ctx.translate(q.x, q.y); ctx.rotate(q.rot);
    ctx.fillStyle = q.color;
    ctx.fillRect(-q.size / 2, -q.size / 2, q.size, q.size * 0.7);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (i = 0; i < floaters.length; i++){
    var f = floaters[i];
    ctx.globalAlpha = f.t < 1.1 ? 1 : Math.max(0, 1 - (f.t - 1.1) / 0.4);
    ctx.font = '1000 14px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(25,20,10,.7)';
    var fy = f.y - f.t * 26;
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, fy);
  }
  ctx.globalAlpha = 1;
  // talk prompt over the nearest neighbour
  if (state === 'playing' && !dialogue){
    var npc = nearestTalkable();
    if (npc){
      var bx = npc.x, by = npc.y - 52 + Math.sin(elapsed * 5) * 2;
      ctx.fillStyle = 'rgba(255,253,246,.95)'; rr(bx - 11, by - 10, 22, 19, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(30,46,28,.8)'; ctx.lineWidth = 1.6; rr(bx - 11, by - 10, 22, 19, 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 3, by + 9); ctx.lineTo(bx + 3, by + 9); ctx.lineTo(bx, by + 14); ctx.closePath();
      ctx.fillStyle = 'rgba(255,253,246,.95)'; ctx.fill();
      ctx.fillStyle = '#e84f83'; ctx.font = '1000 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('A', bx, by);
      ctx.textBaseline = 'alphabetic';
    }
  }
}
function loop(ts){
  window.requestAnimationFrame(loop);
  var dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (state === 'playing') update(dt);
  render();
}

// ---------- Input: Castline/Retro package ----------
// Floating thumbstick (4-way) + A (talk / punch) + B (cancel only).
// OPTIONS alone opens the menu. Keyboard: arrows move, Z / Enter /
// Space = A, X = B, Esc = OPTIONS, Shift = dash — captured at document
// level so a clicked button never swallows the keys.
var keys = {};
var KEY_FALLBACK = {
  'w':'KeyW', 'a':'KeyA', 's':'KeyS', 'd':'KeyD',
  'arrowup':'ArrowUp', 'arrowdown':'ArrowDown', 'arrowleft':'ArrowLeft', 'arrowright':'ArrowRight',
  ' ':'Space', 'spacebar':'Space', 'shift':'ShiftLeft',
  'z':'KeyZ', 'x':'KeyX', 'm':'KeyM', 'escape':'Escape', 'esc':'Escape', 'enter':'Enter'
};
function eventCode(e){
  if (e.code && e.code !== 'Unidentified') return e.code;
  var k = (e.key || '').toLowerCase();
  return KEY_FALLBACK[k] || e.code || '';
}
function onKeyDown(e){
  var code = eventCode(e);
  if (!code) return;
  ensureAudio();
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].indexOf(code) >= 0) e.preventDefault();
  if (code === 'KeyM'){ if (!e.repeat) setMuted(!muted); return; }
  if (code === 'Escape'){ if (!e.repeat) toggleMenu(); return; }
  if (code === 'KeyZ' || code === 'Enter' || code === 'Space'){ if (!e.repeat) pressA(); return; }
  if (code === 'KeyX'){ if (!e.repeat) pressB(); return; }
  keys[code] = true;
  if (e.shiftKey) keys['ShiftLeft'] = true;
}
function onKeyUp(e){
  var code = eventCode(e);
  if (code) keys[code] = false;
  if (!e.shiftKey){ keys['ShiftLeft'] = false; keys['ShiftRight'] = false; }
}
document.addEventListener('keydown', onKeyDown, true);
document.addEventListener('keyup', onKeyUp, true);
function clearAllInput(){
  for (var k in keys) keys[k] = false;
  for (var t in touchKeys) touchKeys[t] = false;
  resetStick();
  var act = document.querySelectorAll('.ab-cluster button.active');
  for (var i = 0; i < act.length; i++){ act[i].classList.remove('active'); }
}
window.addEventListener('blur', clearAllInput);
canvas.addEventListener('pointerdown', function(){ ensureAudio(); focusGame(); });

// ---------- Floating thumbstick input (Castline/Retro package) ----------
// Touch directions live in their own map, separate from keyboard keys,
// so releasing the stick never cancels a key holding the same
// direction. The stick tracks ONE pointer: touch down anywhere in the
// stick zone and the base sits under that thumb; the knob follows the
// thumb, clamped to the stick radius; on release the knob springs back
// to centre and every touch direction clears, so movement stops.
// Movement is 4-way like the MZ games: past a small centre dead zone,
// the stick's angle collapses to its dominant axis — horizontal beats
// vertical only when |dx| is the larger push — so exactly one of the
// four directions is ever on at a time, never a diagonal.
var touchKeys = {};
var stickZone = el('stickZone'), stickBase = el('stickBase'), stickKnob = el('stickKnob');
var stickPointer = null, stickCX = 0, stickCY = 0;
var STICK_R = 42;    // how far the knob may travel from the base centre
var STICK_DEAD = 13; // centre dead zone: a resting thumb doesn't drift
function setTouchDir(code){
  touchKeys['ArrowLeft']  = code === 'ArrowLeft';
  touchKeys['ArrowRight'] = code === 'ArrowRight';
  touchKeys['ArrowUp']    = code === 'ArrowUp';
  touchKeys['ArrowDown']  = code === 'ArrowDown';
}
function stickPoint(e){
  var r = stickZone.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
}
function placeBase(cx, cy){
  var half = stickBase.offsetWidth / 2;
  var x = Math.max(half, Math.min(stickZone.clientWidth - half, cx));
  var y = Math.max(half, Math.min(stickZone.clientHeight - half, cy));
  stickBase.style.left = (x - half) + 'px';
  stickBase.style.top = (y - half) + 'px';
  stickBase.style.bottom = 'auto';
  return { x: x, y: y };
}
function moveKnob(dx, dy){
  stickKnob.style.transition = 'none';
  stickKnob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
}
function resetStick(){
  stickPointer = null;
  setTouchDir(null);
  stickZone.classList.remove('active');
  // The knob springs back to the centre of the base.
  stickKnob.style.transition = 'transform .16s ease-out';
  stickKnob.style.transform = 'translate(-50%,-50%)';
}
function stickDown(e){
  if (stickPointer !== null) return;
  e.preventDefault();
  ensureAudio();
  stickPointer = e.pointerId;
  var p = stickPoint(e);
  var c = placeBase(p.x, p.y);
  stickCX = c.x; stickCY = c.y;
  stickZone.classList.add('active');
  moveKnob(0, 0);
  setTouchDir(null);
  if (stickZone.setPointerCapture) { try { stickZone.setPointerCapture(e.pointerId); } catch(err){} }
}
function stickMove(e){
  if (stickPointer === null || e.pointerId !== stickPointer) return;
  e.preventDefault();
  var p = stickPoint(e);
  var dx = p.x - stickCX, dy = p.y - stickCY;
  var dist = Math.sqrt(dx * dx + dy * dy);
  var kx = dx, ky = dy;
  if (dist > STICK_R){ kx = dx / dist * STICK_R; ky = dy / dist * STICK_R; }
  moveKnob(kx, ky);
  if (dist < STICK_DEAD){ setTouchDir(null); return; }
  // 4-way collapse: whichever axis is pushed furthest wins, outright.
  if (Math.abs(dx) > Math.abs(dy)) setTouchDir(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
  else setTouchDir(dy > 0 ? 'ArrowDown' : 'ArrowUp');
}
function stickUp(e){
  if (e && e.pointerId !== undefined && stickPointer !== null && e.pointerId !== stickPointer) return;
  if (stickPointer === null) return;
  resetStick();
}
stickZone.addEventListener('pointerdown', stickDown);
stickZone.addEventListener('pointermove', stickMove);
stickZone.addEventListener('pointerup', stickUp);
stickZone.addEventListener('pointercancel', stickUp);
stickZone.addEventListener('lostpointercapture', stickUp);
stickZone.addEventListener('contextmenu', function(e){ e.preventDefault(); });
var aBtn = el('aBtn'), bBtn = el('bBtn');
aBtn.addEventListener('pointerdown', function(e){ e.preventDefault(); aBtn.classList.add('active'); pressA(); });
aBtn.addEventListener('pointerup', function(){ aBtn.classList.remove('active'); });
aBtn.addEventListener('pointercancel', function(){ aBtn.classList.remove('active'); });
aBtn.addEventListener('contextmenu', function(e){ e.preventDefault(); });
bBtn.addEventListener('pointerdown', function(e){ e.preventDefault(); bBtn.classList.add('active'); pressB(); });
bBtn.addEventListener('pointerup', function(){ bBtn.classList.remove('active'); });
bBtn.addEventListener('pointercancel', function(){ bBtn.classList.remove('active'); });
bBtn.addEventListener('contextmenu', function(e){ e.preventDefault(); });

// ---------- Menu / OPTIONS ----------
var prevState = 'playing';
function openMenu(){
  if (state !== 'playing' && state !== 'story') return;
  prevState = state;
  if (dialogue) closeDialogue();
  clearAllInput();
  state = 'menu';
  menuOverlay.hidden = false;
  sfx.click();
}
function closeMenu(){
  menuOverlay.hidden = true;
  state = prevState;
  focusGame();
}
function toggleMenu(){
  if (state === 'menu') closeMenu();
  else if (state === 'how') closeHow();
  else openMenu();
}
function closeHow(){
  howOverlay.hidden = true;
  state = 'menu';
  menuOverlay.hidden = false;
}
optionsBtn.addEventListener('click', function(){ ensureAudio(); toggleMenu(); });
el('resumeBtn').addEventListener('click', function(){ ensureAudio(); sfx.click(); closeMenu(); });
el('howBtn').addEventListener('click', function(){
  ensureAudio(); sfx.click();
  menuOverlay.hidden = true; howOverlay.hidden = false; state = 'how';
});
el('howBackBtn').addEventListener('click', function(){ ensureAudio(); sfx.click(); closeHow(); });
el('menuRestartBtn').addEventListener('click', function(){
  ensureAudio(); resetGame(); menuOverlay.hidden = true;
  openStory(INTRO_PAGES, false); focusGame();
});
el('menuSoundBtn').addEventListener('click', function(){ ensureAudio(); setMuted(!muted); });
muteBtn.addEventListener('click', function(){ ensureAudio(); setMuted(!muted); });
el('againBtn').addEventListener('click', function(){
  ensureAudio(); resetGame(); openStory(INTRO_PAGES, false); focusGame();
});
// Save a copy of this exact game as one file — drop it in Google Drive
// and it plays from there in any browser, no other files needed.
el('downloadBtn').addEventListener('click', function(){
  ensureAudio(); sfx.click();
  // serialize a clean copy: strip the live session's built roster cards,
  // dialogue and banner so the saved file boots fresh, exactly like this one
  var root = document.documentElement.cloneNode(true);
  var hc = root.querySelector('#heroCards'); if (hc) hc.innerHTML = '';
  var vc = root.querySelector('#villainCards'); if (vc) vc.innerHTML = '';
  var cl = root.querySelector('#clueList'); if (cl) cl.innerHTML = '';
  var dg = root.querySelector('#dialogue'); if (dg) dg.setAttribute('hidden', '');
  var bn = root.querySelector('#banner'); if (bn) bn.classList.remove('show');
  var mo = root.querySelector('#menuOverlay'); if (mo) mo.setAttribute('hidden', '');
  var eo = root.querySelector('#endOverlay'); if (eo) eo.setAttribute('hidden', '');
  var ho = root.querySelector('#howOverlay'); if (ho) ho.setAttribute('hidden', '');
  var cs = root.querySelector('#carryStat'); if (cs) cs.setAttribute('hidden', '');
  var html = '<!doctype html>\n' + root.outerHTML;
  var blob = new Blob([html], { type: 'text/html' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'going-live-in-miniature.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  showBanner('Game file saved', 'Put going-live-in-miniature.html in your Google Drive — open it in a browser and it plays, all by itself.', 4200);
});
// Exit stops ALL audio — music and synth alike — and it stays off.
el('exitBtn').addEventListener('click', function(){
  stopMusic();
  if (AC) { try { AC.close(); } catch(err){} AC = null; masterGain = null; }
  menuOverlay.hidden = true;
  state = 'exited';
  endTitle.textContent = 'You left the street';
  endText.textContent = 'The live goes on without you — for now. Geo, the crew and one very unfinished clue trail will be right here when you come back.';
  endOverlay.hidden = false;
});
document.addEventListener('visibilitychange', function(){
  if (document.hidden) stopMusic();
  else if (AC && !muted && (state === 'playing' || state === 'story')) startMusic();
});

// ---------- Roster: pick your fighter, inspect the villains ----------
var HERO_INFO = {
  geo:      { name:'Geo — you’re playing as her', text:'The star of the live. Loose black hair, white top, black pants — Geo the way she picked herself: the real her.', stats:['Balanced speed and fists','The channel, the café and the street are all hers'] },
  fernando: { name:'Fernando', text:'Geo’s other half, in from Las Cruces. Bigger frame, bigger swing — the crew’s heavy.', stats:['Slightly larger and slower to corner','Same 1-damage punch, same big heart'] },
  valentim: { name:'Valentim', text:'Sells phones, tripods and dreams at the market — in Portuguese first, always. Films everything.', stats:['Talks a great game at the stalls','Ask him about Rafa — he has opinions'] },
  guilherme:{ name:'Guilherme', text:'Cameraman and football nut. If it happens on this street, Guilherme has it on film for Geo’s live.', stats:['Usually found by the park, filming','Knows what the pickpockets drop'] },
  gabriel:  { name:'Gabriel', text:'Fernando’s son, along for the street. Quiet until the fists come out — then not quiet.', stats:['Quick feet, quicker grin','Family is family — he shows up'] },
  bruce:    { name:'Bruce', text:'Fixes the café’s chairs and anything else that breaks. Mostly lets the barista do the chasing.', stats:['Found inside Café da Geo, holding the place together','Big build, calm temper'] }
};
var VILLAIN_INFO = {
  thug:       { name:'Thug — the villain', text:'Green mohawk, scarred vest, heavy boots. One of Rafa’s bandits, sent to watch the street and rush Geo’s crew.', stats:['Health: 3 punches (or one thrown item + one punch)','Speed: steady chase','Drops: 5 coins when KO’d'] },
  pickpocket: { name:'Pickpocket — the villain', text:'Hood up, hands quick, always circling. The second of Rafa’s crew on this street — weaker than the Thug but much faster, and he loves to box you in against the café tables.', stats:['Health: 2 punches (one thrown item KOs him)','Speed: fast — the quickest thing on the street','Drops: 4 coins when KO’d'] }
};
var HERO_ORDER = ['geo','fernando','valentim','guilherme','gabriel','bruce'];
function drawPreview(cv, kind, big){
  var c2 = cv.getContext('2d');
  c2.clearRect(0, 0, cv.width, cv.height);
  c2.save();
  c2.translate(cv.width / 2, cv.height / 2 + (big ? 26 : 8));
  drawCharacter(c2, CHARS[kind], { dir:'down', walkPhase: 0, moving: false, punchT: -1, idleT: 1.3, scaleK: big ? 2.1 : 1.25 });
  c2.restore();
}
var heroCardsEl = el('heroCards'), villainCardsEl = el('villainCards');
var detailPrev = el('detailPrev'), detailName = el('detailName'), detailText = el('detailText'), detailStats = el('detailStats');
var detailKind = 'geo';
function setDetail(kind, info, isVillain){
  detailKind = kind;
  detailName.textContent = info.name;
  detailText.textContent = info.text;
  detailStats.innerHTML = info.stats.map(function(s){ return '<li>' + s + '</li>'; }).join('');
  drawPreview(detailPrev, kind, true);
  var cards = document.querySelectorAll('.char-card');
  for (var i = 0; i < cards.length; i++) cards[i].classList.remove('viewing');
  if (isVillain){
    var vc = document.querySelector('[data-villain="' + kind + '"]');
    if (vc) vc.classList.add('viewing');
  }
}
HERO_ORDER.forEach(function(kind){
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'char-card';
  b.setAttribute('data-leader', kind);
  b.setAttribute('aria-pressed', kind === leaderKind ? 'true' : 'false');
  var cv = document.createElement('canvas');
  cv.width = 52; cv.height = 64;
  b.appendChild(cv);
  b.appendChild(document.createTextNode(CHARS[kind].name));
  drawPreview(cv, kind, false);
  b.addEventListener('click', function(){
    ensureAudio(); sfx.click();
    leaderKind = kind;
    var cards = heroCardsEl.querySelectorAll('.char-card');
    for (var i = 0; i < cards.length; i++) cards[i].setAttribute('aria-pressed', cards[i].getAttribute('data-leader') === kind ? 'true' : 'false');
    if (player && (state === 'playing' || state === 'menu')){
      var nx = player.x, ny = player.y, nd = player.dir;
      player = makeActor(kind, nx, ny);
      player.dir = nd; var dd = DIRS[nd]; player.dx = dd.x; player.dy = dd.y;
      player.invuln = 0;
    }
    setDetail(kind, HERO_INFO[kind], false);
    showBanner('Now playing as ' + CHARS[kind].name, 'Same street, same mission — find Mel’s 4 clues.', 2400);
  });
  heroCardsEl.appendChild(b);
});
['thug','pickpocket'].forEach(function(kind){
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'char-card villain-card';
  b.setAttribute('data-villain', kind);
  b.setAttribute('aria-pressed', 'false');
  var cv = document.createElement('canvas');
  cv.width = 52; cv.height = 64;
  b.appendChild(cv);
  b.appendChild(document.createTextNode(CHARS[kind].name));
  drawPreview(cv, kind, false);
  b.addEventListener('click', function(){ ensureAudio(); sfx.click(); setDetail(kind, VILLAIN_INFO[kind], true); });
  villainCardsEl.appendChild(b);
});
setDetail('geo', HERO_INFO.geo, false);

// ---------- Go ----------
resize();
resetGame();
openStory(INTRO_PAGES, false);
window.requestAnimationFrame(loop);
window.addEventListener('resize', function(){ drawPreview(detailPrev, detailKind, true); });
})();

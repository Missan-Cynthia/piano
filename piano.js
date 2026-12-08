const byId = id => document.getElementById(id);
const piano = byId('piano');
const stage = byId('stage');
const song = byId('song');
const message = byId('message');
const songs = [
  {name:'小星星', beat:480, melody:[60,60,67,67,69,69,67,0,65,65,64,64,62,62,60,0,67,67,65,65,64,64,62,0,67,67,65,65,64,64,62,0,60,60,67,67,69,69,67,0,65,65,64,64,62,62,60]},
  {name:'雙八度練習', beat:420, melody:[60,62,64,65,67,69,71,72,74,76,77,79,81,83,84,0,84,83,81,79,77,76,74,72,70,68,66,65,63,61,60]},
  {
    name: '小花貓',
    // Simplified single-note chart, estimated from the supplied clip around 0:54.
    notes: [
      [0, 67], [400, 70], [1200, 65], [1600, 67], [2000, 70], [2400, 67],
      [2800, 63], [3400, 65], [3800, 67], [5000, 63], [5600, 60],
      [6000, 63], [6800, 67], [7200, 63], [9000, 70], [10200, 67], [10600, 70]
    ]
  },
  {
    name: '爆米花',
    // Simplified single-note chart, estimated from the supplied clip around 0:41.
    notes: [
      [0, 67], [400, 66], [1200, 67], [2000, 67], [3400, 70],
      [4800, 71], [5400, 64], [6200, 72], [6800, 66], [7600, 74],
      [8000, 76], [8400, 66], [9600, 71], [10000, 67], [12000, 66]
    ]
  },
  {
    name: '卡農',
    // Pachelbel's Canon in D, opening violin line moved into the keyboard range.
    beat: 660,
    melody: [78, 76, 74, 73, 71, 69, 71, 73, 74, 73, 71, 69, 67, 66, 67, 64, 66]
  }
];
const solfege = ['Do','Re','Mi','Fa','Sol','La','Si'];
const keys = new Map();
const held = new Map();
let audio;
let white = 0;
let game;
let frame;
for (let midi = 60; midi <= 84; midi++) {
  const sharp = [1,3,6,8,10].includes(midi % 12);
  const element = document.createElement('button');
  element.type = 'button';
  element.className = sharp ? 'key black' : 'key';
  element.dataset.midi = midi;
  const center = sharp ? white : white + 0.5;
  const pitch = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi % 12];
  element.setAttribute('aria-label', pitch + (Math.floor(midi / 12) - 1));
  if (sharp) {
    element.style.left = (center - 0.31) / 15 * 100 + '%';
    element.style.width = 0.62 / 15 * 100 + '%';
  } else {
    element.textContent = solfege[white % 7];
    white++;
  }
  element.addEventListener('click', event => {
    if (event.detail !== 0) return;
    press('accessible', midi);
    release('accessible');
  });
  piano.append(element);
  keys.set(midi, {element, sharp, center});
}
songs.forEach((entry, index) => song.add(new Option(entry.name, index)));

function sound(midi) {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  const now = audio.currentTime;
  const pitch = 440 * 2 ** ((midi - 69) / 12);
  const envelope = audio.createGain();
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(0.19, now + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.052, now + 0.19);
  envelope.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
  const filter = audio.createBiquadFilter();
  filter.frequency.setValueAtTime(4600, now);
  filter.frequency.exponentialRampToValueAtTime(780, now + 0.65);
  envelope.connect(filter);
  filter.connect(audio.destination);
  const partials = [1, 0.32, 0.17, 0.08].map((volume, index) => {
    const oscillator = audio.createOscillator();
    const level = audio.createGain();
    oscillator.frequency.value = pitch * (index + 1);
    level.gain.value = volume;
    oscillator.connect(level).connect(envelope);
    oscillator.start(now);
    oscillator.stop(now + 1.2);
    return oscillator;
  });
  partials[0].onended = () => { envelope.disconnect(); filter.disconnect(); };
  return () => {
    const end = audio.currentTime;
    if (end >= now + 1.05) return;
    envelope.gain.cancelAndHoldAtTime(end);
    envelope.gain.setTargetAtTime(0.0001, end, 0.07);
  };
}

function press(id, midi) {
  if (held.get(id)?.midi === midi) return;
  release(id);
  held.set(id, {midi, stop:sound(midi)});
  keys.get(midi).element.classList.add('active');
  scoreHit(midi);
}
function release(id) {
  const voice = held.get(id);
  if (!voice) return;
  held.delete(id);
  voice.stop();
  if (![...held.values()].some(other => other.midi === voice.midi)) {
    keys.get(voice.midi).element.classList.remove('active');
  }
}
function playAt(event) {
  const key = document.elementFromPoint(event.clientX, event.clientY)?.closest('.key');
  if (key && piano.contains(key)) press(event.pointerId, Number(key.dataset.midi));
  else release(event.pointerId);
}
const pointers = new Set();
piano.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  pointers.add(event.pointerId);
  piano.setPointerCapture(event.pointerId);
  playAt(event);
});
piano.addEventListener('pointermove', event => {
  if (pointers.has(event.pointerId)) playAt(event);
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  piano.addEventListener(type, event => {
    pointers.delete(event.pointerId);
    release(event.pointerId);
  });
}
window.addEventListener('blur', () => {
  pointers.clear();
  for (const id of held.keys()) release(id);
});

const travel = 1700;
const timing = 200;
function showScore() {
  const {points = 0, combo = 0, hits = 0, notes = []} = game ?? {};
  const rate = notes.length ? Math.round(hits * 100 / notes.length) : 0;
  byId('score').textContent = `分數 ${points}　連擊 ${combo}　完成率 ${rate}%`;
}
function highScore() {
  try { return Number(localStorage.getItem('piano-best-' + song.value)) || 0; }
  catch { return 0; }
}
function stop() {
  cancelAnimationFrame(frame);
  game = undefined;
  stage.replaceChildren();
  for (const key of keys.values()) key.element.classList.remove('target');
  byId('start').textContent = '開始';
  showScore();
}
function idleMessage() {
  message.textContent = '音符落到判定線時，按下對應琴鍵。最高分 ' + highScore();
}
function setMode(mode) {
  stop();
  const rhythm = mode === 'rhythm';
  document.querySelector('main').dataset.mode = mode;
  byId('free').setAttribute('aria-pressed', !rhythm);
  byId('rhythm').setAttribute('aria-pressed', rhythm);
  stage.hidden = byId('controls').hidden = !rhythm;
  if (rhythm) idleMessage();
  else message.textContent = '';
}
function start() {
  stop();
  const {melody, beat, notes: chart} = songs[song.value];
  const notes = chart
    ? chart.map(([offset, midi]) => ({midi, time: travel + offset}))
    : melody.flatMap((midi, index) => midi ? [{midi, time:travel + beat * index}] : []);
  game = {notes, start:performance.now(), end:notes.at(-1).time + timing + 30, points:0, combo:0, hits:0};
  byId('start').textContent = '重新開始';
  message.textContent = '';
  frame = requestAnimationFrame(render);
}
function scoreHit(midi) {
  if (!game || game.finished) return;
  const now = performance.now() - game.start;
  const note = game.notes.find(entry => !entry.done && entry.midi === midi && Math.abs(entry.time - now) <= timing);
  if (note) {
    note.done = true;
    note.element?.remove();
    game.hits++;
    game.combo++;
    game.points += Math.abs(note.time - now) <= 90 ? 100 : 70;
  } else if (now >= travel - timing) {
    game.combo = 0;
  }
  showScore();
}
function render(stamp) {
  const now = stamp - game.start;
  const targets = new Set();
  for (const note of game.notes) {
    const remaining = note.time - now;
    if (remaining > travel) break;
    if (note.done) continue;
    if (remaining < -timing) {
      note.done = true;
      note.element?.remove();
      game.combo = 0;
      showScore();
      continue;
    }
    const key = keys.get(note.midi);
    if (!note.element) {
      note.element = document.createElement('div');
      note.element.className = key.sharp ? 'note sharp' : 'note';
      const width = key.sharp ? 0.57 : 0.77;
      note.element.style.left = (key.center - width / 2) / 15 * 100 + '%';
      note.element.style.width = width / 15 * 100 + '%';
      stage.append(note.element);
    }
    note.element.style.top = `calc(${Math.min(1, 1 - remaining / travel) * 100}% - 12px)`;
    if (remaining <= timing) targets.add(note.midi);
  }
  for (const [midi, key] of keys) key.element.classList.toggle('target', targets.has(midi));
  if (now < game.end) {
    frame = requestAnimationFrame(render);
    return;
  }
  game.finished = true;
  const best = Math.max(game.points, highScore());
  try { localStorage.setItem('piano-best-' + song.value, best); } catch {}
  message.textContent = '歌曲結束。最高分 ' + best;
  byId('start').textContent = '再玩一次';
}
byId('free').onclick = () => setMode('free');
byId('rhythm').onclick = () => setMode('rhythm');
byId('start').onclick = start;
song.onchange = () => { stop(); idleMessage(); };
setMode('free');

const full = byId('full');
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      await screen.orientation?.lock?.('landscape');
    }
  } catch {}
};
document.addEventListener('fullscreenchange', () => {
  full.textContent = document.fullscreenElement ? '離開全螢幕' : '全螢幕';
});
const install = byId('install');
let prompt;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  prompt = event;
  install.hidden = false;
});
install.onclick = async () => {
  if (prompt) await prompt.prompt();
  prompt = undefined;
  install.hidden = true;
};
window.addEventListener('appinstalled', () => { install.hidden = true; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(error => console.error('Offline setup failed', error));
}

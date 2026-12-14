// Хранилище, звук, ключ/декодер.
'use strict';

/* ================= Хранилище ================= */
const STORE_KEY = 'morse-trainer-v1';
const DEFAULT_SETTINGS = {
  lang: 'ru',
  inputMode: 'straight',   // buttons | straight | iambic
  charWpm: 20,             // скорость знаков при воспроизведении
  effWpm: 10,              // общая скорость (Фарнсворт)
  wordsCharWpm: 20,        // приём слов: скорость знаков
  wordsEffWpm: 10,         // приём слов: общая скорость
  keyWpm: 12,              // ориентир скорости передачи / скорость ямбического ключа
  gapFactor: 2.5,          // пауза конца буквы в длительностях точки
  pressMeter: true,        // прямой ключ: шкала длительности нажатия над ключом
  autoAdapt: true,        // прямой ключ: порог точка/тире подстраивается под темп
  dashMs: 160,             // прямой ключ без автоподстройки: нажатие дольше N мс = тире
  btnTimeout: 900,         // кнопочный режим: автоввод буквы через N мс (0 = только кнопкой ✓)
  tone: 650,
  volume: 0.6,
  sidetone: true,
  lessonLen: 20,
  passPct: 90,
  fastLimit: 1500,
  autoplayWord: false,
  listenSub: 'choice',
  keys: { straight: 'Space', dot: 'KeyZ', dash: 'KeyX', commit: 'Enter' }
};

function freshDB() {
  const per = () => ({ send: {}, listen: {} });
  return {
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    progress: { ru: { send: 1, listen: 1 }, en: { send: 1, listen: 1 } },
    best: { ru: per(), en: per() },
    chars: { ru: per(), en: per() },
    history: []
  };
}
function deepMerge(t, s) {
  for (const k in s) {
    const a = t[k], b = s[k];
    if (b && typeof b === 'object' && !Array.isArray(b) && a && typeof a === 'object' && !Array.isArray(a)) deepMerge(a, b);
    else t[k] = b;
  }
  return t;
}
let memStore = null;
function loadDB(raw) {
  const db = freshDB();
  if (raw === undefined) {
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = memStore; }
  }
  if (raw) { try { deepMerge(db, typeof raw === 'string' ? JSON.parse(raw) : raw); } catch (e) { /* битые данные */ } }
  return db;
}
let DB = loadDB();
let S = DB.settings;
function setDB(d) { DB = d; S = DB.settings; }
function save() {
  const s = JSON.stringify(DB);
  try { localStorage.setItem(STORE_KEY, s); } catch (e) { memStore = s; }
}

/* ================= Звук ================= */
function env(g, t, d) {
  const r = Math.min(0.005, d / 4);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1, t + r);
  g.gain.setValueAtTime(1, t + d - r);
  g.gain.linearRampToValueAtTime(0, t + d);
}

const Snd = {
  ctx: null, master: null, side: null, cur: null,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      // iOS: чтобы звук шёл и при беззвучном режиме (Safari 16.4+)
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
      this.master = this.ctx.createGain();
      this.master.gain.value = S.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    return this.ctx;
  },
  vol() { if (this.master) this.master.gain.value = S.volume; },
  osc() {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = S.tone;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    o.connect(g); g.connect(this.master);
    return { o, g };
  },
  toneOn() {
    if (!S.sidetone) return;
    const c = this.ensure();
    if (!c || this.side) return;
    const n = this.osc(), t = c.currentTime;
    n.g.gain.setValueAtTime(0, t);
    n.g.gain.linearRampToValueAtTime(1, t + 0.004);
    n.o.start(t);
    this.side = n;
  },
  toneOff() {
    const n = this.side;
    if (!n) return;
    this.side = null;
    const t = this.ctx.currentTime;
    n.g.gain.cancelScheduledValues(t);
    n.g.gain.setValueAtTime(n.g.gain.value, t);
    n.g.gain.linearRampToValueAtTime(0, t + 0.005);
    n.o.stop(t + 0.03);
  },
  beep(ms) {
    if (!S.sidetone) return;
    const c = this.ensure();
    if (!c) return;
    const n = this.osc(), t = c.currentTime + 0.005, d = ms / 1000;
    env(n.g, t, d);
    n.o.start(t); n.o.stop(t + d + 0.02);
  },
  // Проиграть текст морзянкой. Promise -> true если доиграл, false если прервали.
  play(text, lang = S.lang, wpm = S.charWpm, eff = S.effWpm) {
    this.stop();
    const c = this.ensure();
    if (!c) return Promise.resolve(false);
    const { u, cg, wg } = timing(wpm, Math.min(eff, wpm));
    const n = this.osc();
    const start = c.currentTime + 0.06;
    let t = start, last = start;
    for (const ch of norm(text)) {
      if (ch === ' ') { t += wg - cg; continue; }
      const code = MORSE[lang][ch];
      if (!code) continue;
      for (let j = 0; j < code.length; j++) {
        const d = code[j] === '.' ? u : 3 * u;
        env(n.g, t, d);
        t += d; last = t;
        if (j < code.length - 1) t += u;
      }
      t += cg;
    }
    n.o.start(start);
    n.o.stop(last + 0.05);
    return new Promise(res => {
      const timer = setTimeout(() => {
        if (this.cur && this.cur.timer === timer) this.cur = null;
        res(true);
      }, (last - c.currentTime) * 1000 + 30);
      this.cur = { n, timer, res };
    });
  },
  stop() {
    const p = this.cur;
    if (!p) return;
    this.cur = null;
    clearTimeout(p.timer);
    try { p.n.g.gain.cancelScheduledValues(0); p.n.g.gain.value = 0; p.n.o.stop(); } catch (e) { }
    p.res(false);
  },
  get playing() { return !!this.cur; }
};

/* ================= Ключ и декодер ================= */
// Логические клавиши: straight (прямой ключ), dot, dash (манипулятор или кнопки), commit (ввод буквы).
const Key = {
  L: null, code: '', lt: null, wt: null, gen: 0,
  dotEst: 100, down0: 0, pad: { dot: false, dash: false }, running: false, mem: null, last: null, cur: null,

  attach(listener) { this.reset(); this.L = listener; },
  detach() { this.reset(); this.L = null; },
  reset() {
    clearTimeout(this.lt); clearTimeout(this.wt);
    this.gen++;
    this.code = ''; this.down0 = 0;
    this.pad = { dot: false, dash: false };
    this.running = false; this.mem = null; this.cur = null; this.last = null;
    Snd.toneOff();
    if (this.L && this.L.onElement) this.L.onElement(null, '', 0);
  },
  resetSpeed() { this.dotEst = S.autoAdapt ? 1200 / S.keyWpm : S.dashMs / 2; },
  dashThreshold() { return S.autoAdapt ? 2 * this.dotEst : S.dashMs; },
  unit() { return S.inputMode === 'straight' ? this.dotEst : 1200 / S.keyWpm; },
  emit(s, d) {
    this.code += s;
    if (this.L && this.L.onElement) this.L.onElement(s, this.code, d);
  },
  sched(ms) {
    clearTimeout(this.lt);
    const g = this.gen;
    this.lt = setTimeout(() => { if (g === this.gen) this.finish(); }, ms);
  },
  finish() {
    clearTimeout(this.lt);
    if (!this.code) return;
    const c = this.code;
    this.code = '';
    if (this.L && this.L.onLetter) this.L.onLetter(c);
    const g = this.gen;
    const wm = S.inputMode === 'buttons' ? Math.max(1500, S.btnTimeout * 2) : Math.max(400, 4 * this.unit());
    clearTimeout(this.wt);
    this.wt = setTimeout(() => {
      if (g === this.gen && !this.code && this.L && this.L.onWordGap) this.L.onWordGap();
    }, wm);
  },
  down(k) {
    if (!this.L) return;
    Snd.ensure();
    clearTimeout(this.wt);
    const m = S.inputMode;
    if (m === 'buttons') {
      if (k === 'commit') { this.finish(); return; }
      if (k !== 'dot' && k !== 'dash') return;
      clearTimeout(this.lt);
      const s = k === 'dot' ? '.' : '-', u = 1200 / S.keyWpm;
      Snd.beep(s === '.' ? u : 3 * u);
      this.emit(s, 0);
      if (S.btnTimeout > 0) this.sched(S.btnTimeout);
      return;
    }
    if (m === 'straight') {
      if (this.down0) return;
      clearTimeout(this.lt);
      this.down0 = performance.now();
      Snd.toneOn();
      if (this.onPress) this.onPress(true);
      return;
    }
    // ямбический манипулятор
    if (k !== 'dot' && k !== 'dash') return;
    this.pad[k] = true;
    const s = k === 'dot' ? '.' : '-';
    if (!this.running) this.iNext(s);
    else if (this.cur !== s) this.mem = s;
  },
  up(k) {
    const m = S.inputMode;
    if (m === 'straight') {
      if (!this.down0) return;
      const d = performance.now() - this.down0;
      this.down0 = 0;
      Snd.toneOff();
      if (!this.L) return;
      const s = d < this.dashThreshold() ? '.' : '-';
      if (this.onPress) this.onPress(false, d, s);
      if (S.autoAdapt) {
        // подстраиваемся под темп пользователя
        this.dotEst = Math.min(600, Math.max(25, 0.8 * this.dotEst + 0.2 * (s === '.' ? d : d / 3)));
      } else this.dotEst = S.dashMs / 2;
      this.emit(s, d);
      this.sched(Math.max(120, S.gapFactor * this.dotEst));
      return;
    }
    if (m === 'iambic' && (k === 'dot' || k === 'dash')) this.pad[k] = false;
  },
  iNext(pref) {
    const g = this.gen;
    let s = pref || null;
    if (!s) {
      if (this.mem) { s = this.mem; this.mem = null; }
      else if (this.pad.dot && this.pad.dash) s = this.last === '.' ? '-' : '.';
      else if (this.pad.dot) s = '.';
      else if (this.pad.dash) s = '-';
    }
    if (!s) {
      this.running = false; this.cur = null; this.last = null;
      this.sched(Math.max(0.5, S.gapFactor - 1) * this.unit());
      return;
    }
    clearTimeout(this.lt);
    this.running = true; this.cur = s; this.last = s;
    const u = this.unit(), d = s === '.' ? u : 3 * u;
    Snd.toneOn();
    setTimeout(() => {
      if (g !== this.gen) return;
      Snd.toneOff();
      this.emit(s, d);
      this.cur = null;
      setTimeout(() => { if (g === this.gen) this.iNext(); }, u);
    }, d);
  },
  releaseAll() {
    if (S.inputMode === 'straight' && this.down0) this.up('straight');
    this.pad = { dot: false, dash: false };
  }
};
Key.resetSpeed();

function logicalKey(code) {
  const k = S.keys, m = S.inputMode;
  if (m === 'straight') {
    if (code === k.straight || code === k.dot || code === k.dash) return 'straight';
  } else if (m === 'iambic') {
    if (code === k.dot) return 'dot';
    if (code === k.dash) return 'dash';
  } else {
    if (code === k.dot) return 'dot';
    if (code === k.dash) return 'dash';
    if (code === k.commit || code === k.straight) return 'commit';
  }
  return null;
}

// Экраны приложения.
'use strict';

const app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = n => Math.floor(Math.random() * n);
const $ = (sel, root = app) => root.querySelector(sel);
const $$ = (sel, root = app) => [...root.querySelectorAll(sel)];
const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;

function fmt(code) {
  return `<span class="code">${[...(code || '')].map(s => s === '.' ? '<i class="d"></i>' : '<i class="h"></i>').join('')}</span>`;
}
function txtCode(code) { return (code || '').replace(/\./g, '·').replace(/-/g, '−'); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; }
function keyName(code) {
  if (!code) return '—';
  const m = { Space: 'Пробел', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Ctrl', ControlRight: 'Ctrl R', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'" };
  return m[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '↔');
}
function newChars(L, level) { const o = ORDER[L]; return level === 1 ? [o[0], o[1]] : [o[level]]; }
function maxLevel(L) { return ORDER[L].length - 1; }
const MODE_NAMES = { send: 'Передача', listen: 'Приём' };
const SUB_NAMES = { choice: 'Выбор из 4', letter: 'Буквы', words: 'Слова', fast: 'Скорость' };

/* ================= Навигация ================= */
let cleanup = null, screenKeys = null, capture = null;
function show(fn, ...args) {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = null; screenKeys = null; capture = null;
  Key.detach(); Snd.stop();
  window.scrollTo(0, 0);
  cleanup = fn(...args) || null;
}

/* ================= Клавиатура ================= */
function padVis(k, on) {
  const p = document.querySelector(`.pad[data-k="${k}"]`);
  if (p) p.classList.toggle('down', on);
}
document.addEventListener('keydown', e => {
  if (capture) {
    e.preventDefault();
    const f = capture; capture = null;
    f(e.code === 'Escape' ? null : e.code);
    return;
  }
  const t = e.target, tag = t.tagName || '';
  const typing = (tag === 'INPUT' && (t.type === 'text' || t.type === 'number')) || tag === 'TEXTAREA' || tag === 'SELECT';
  if (!typing && Key.L && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const k = logicalKey(e.code);
    if (k) {
      e.preventDefault();
      if (!e.repeat) { padVis(k, true); Key.down(k); }
      return;
    }
  }
  if (screenKeys && screenKeys(e, typing)) e.preventDefault();
});
document.addEventListener('keyup', e => {
  if (!Key.L) return;
  const k = logicalKey(e.code);
  if (k) { e.preventDefault(); padVis(k, false); Key.up(k); }
});
window.addEventListener('blur', () => { Key.releaseAll(); $$('.pad.down', document).forEach(p => p.classList.remove('down')); });
// кнопки не должны держать фокус, иначе Пробел их «нажимает»
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b) b.blur(); });
// первое касание разблокирует звук (iOS)
document.addEventListener('pointerdown', () => Snd.ensure(), { once: true });

/* ================= Элементы ввода ================= */
function padsHTML() {
  const k = S.keys, m = S.inputMode;
  if (m === 'straight') return `<div class="pads one">${S.pressMeter ? meterHTML() : ''}<button class="pad" data-k="straight">КЛЮЧ<small class="kb">${keyName(k.straight)}</small></button></div>`;
  if (m === 'iambic') return `<div class="pads two"><button class="pad" data-k="dot"><span class="sym">·</span><small class="kb">${keyName(k.dot)}</small></button><button class="pad" data-k="dash"><span class="sym">−</span><small class="kb">${keyName(k.dash)}</small></button></div>`;
  return `<div class="pads three"><button class="pad" data-k="dot"><span class="sym">·</span><small class="kb">${keyName(k.dot)}</small></button><button class="pad" data-k="dash"><span class="sym">−</span><small class="kb">${keyName(k.dash)}</small></button><button class="pad commit" data-k="commit">✓<small>буква</small><small class="kb">${keyName(k.commit)}</small></button></div>`;
}
/* Шкала нажатия (прямой ключ): зелёная зона — точка, янтарная — тире.
   Белая метка — порог тире, янтарная — «идеальное» тире (3 точки = 1.5 порога). */
function meterHTML() {
  return `<div class="meter"><i class="mz zdot"></i><i class="mz zdash"></i><i class="mfill"></i>
    <i class="mmark mthr"></i><i class="mmark mideal"></i>
    <span class="mside l">точка</span><span class="mside r">тире</span>
    <span class="mlabel">держи ключ — увидишь длительность</span><span class="mval"></span></div>`;
}
const Meter = {
  raf: 0, t0: 0, thr: 100, max: 225,
  el() { return document.querySelector('.meter'); },
  layout() {
    const m = this.el();
    if (!m) return;
    this.thr = Key.dashThreshold();
    this.max = this.thr * 2.25;
    m.style.setProperty('--thr', (this.thr / this.max * 100) + '%');
    m.style.setProperty('--ideal', (1.5 * this.thr / this.max * 100) + '%');
    m.querySelector('.mval').textContent = `порог ${Math.round(this.thr)} · цель ${Math.round(1.5 * this.thr)} мс`;
  },
  verdict(d, s) {
    const thr = this.thr, ideal = 1.5 * thr;
    if (s === '.') return d < thr * 0.8 ? ['точка', 'ok'] : ['точка · на грани', 'warn'];
    if (d < thr * 1.15) return ['тире · на грани, чуть дольше', 'warn'];
    if (d <= ideal * 1.25) return ['тире ✓', 'ok'];
    return ['тире · можно короче', 'long'];
  },
  draw(d, s) {
    const m = this.el();
    if (!m) return;
    const isDash = s ? s === '-' : d >= this.thr;
    m.querySelector('.mfill').style.width = Math.min(100, d / this.max * 100) + '%';
    m.classList.toggle('isdash', isDash);
    const lab = m.querySelector('.mlabel');
    if (s) {
      const [t, cls] = this.verdict(d, s);
      lab.textContent = `${Math.round(d)} мс · ${t}`;
      m.dataset.v = cls;
    } else {
      lab.textContent = `${Math.round(d)} мс`;
      m.dataset.v = '';
    }
  },
  press(on, d, s) {
    if (!this.el()) return;
    cancelAnimationFrame(this.raf);
    if (on) {
      this.layout();
      this.t0 = performance.now();
      const tick = () => {
        if (!this.el() || !Key.down0) return;
        this.draw(performance.now() - this.t0, null);
        this.raf = requestAnimationFrame(tick);
      };
      tick();
    } else this.draw(d, s);
  }
};
Key.onPress = (on, d, s) => Meter.press(on, d, s);

function bindPads(root = app) {
  Meter.layout();
  $$('.pad', root).forEach(p => {
    const k = p.dataset.k;
    p.addEventListener('pointerdown', e => {
      e.preventDefault();
      Snd.ensure();
      try { p.setPointerCapture(e.pointerId); } catch (_) { }
      p.classList.add('down');
      Key.down(k);
    });
    const up = () => { if (!p.classList.contains('down')) return; p.classList.remove('down'); Key.up(k); };
    p.addEventListener('pointerup', up);
    p.addEventListener('pointercancel', up);
    p.addEventListener('contextmenu', e => e.preventDefault());
  });
}

function hintPanelHTML(L, known, nc) {
  return `<div class="hint-title">Азбука · ${L === 'ru' ? 'РУС' : 'ENG'}<small>нажми на знак — прозвучит</small></div>
  <div class="hint-grid">${ORDER[L].map(ch => `<button class="hc ${known.includes(ch) ? 'known' : ''} ${nc.includes(ch) ? 'new' : ''}" data-ch="${esc(ch)}"><b>${esc(ch)}</b>${fmt(MORSE[L][ch])}</button>`).join('')}</div>`;
}
function bindHint(L) {
  $$('.hc').forEach(b => b.addEventListener('click', () => Snd.play(b.dataset.ch, L)));
}

/* ================= Генератор упражнений ================= */
function wpick(arr, wf) {
  let tot = 0;
  const ws = arr.map(x => { const w = wf(x); tot += w; return w; });
  let r = Math.random() * tot;
  for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; }
  return arr[arr.length - 1];
}
// Новые и «слабые» знаки выпадают чаще (адаптивный подбор).
function genItems(L, mode, level, count, kind) {
  const order = ORDER[L], known = order.slice(0, level + 1), nc = newChars(L, level), set = new Set(known);
  const st = DB.chars[L][mode];
  const cw = ch => {
    const s = st[ch], n = s ? s.ok + s.err : 0, er = n ? s.err / n : 0.25;
    return 1 + er * 6 + (nc.includes(ch) ? 2.5 : 0) + (n < 8 ? 0.8 : 0);
  };
  const out = [];
  if (kind === 'chars') {
    let prev = '';
    for (let i = 0; i < count; i++) {
      let c, tries = 0;
      do { c = wpick(known, cw); } while (c === prev && tries++ < 6);
      out.push(c); prev = c;
    }
    return out;
  }
  const maxLen = Math.min(3 + Math.floor(level / 2), 9);
  let words = WORDS[L].filter(w => [...w].every(c => set.has(c)));
  const short = words.filter(w => w.length <= maxLen);
  if (short.length >= 8) words = short;
  const useWords = words.length >= 6;
  const ww = w => { let s = 0; for (const c of w) s += cw(c); return s / w.length + (nc.some(c => w.includes(c)) ? 2 : 0); };
  const used = new Set();
  const maxG = Math.min(5, 2 + Math.ceil(level / 2));
  for (let i = 0; i < count; i++) {
    if (useWords && Math.random() < (words.length >= 25 ? 0.8 : 0.55)) {
      let w, tries = 0;
      do { w = wpick(words, ww); } while (used.has(w) && tries++ < 12);
      used.add(w); out.push(w);
    } else {
      const len = 2 + rnd(maxG - 1);
      let g = '';
      for (let j = 0; j < len; j++) g += wpick(known, cw);
      if (!nc.some(c => g.includes(c))) g = g.slice(0, -1) + nc[rnd(nc.length)];
      out.push(g);
    }
  }
  return out;
}

function recChar(ses, ch, ok) {
  ses.chars++;
  if (ok) ses.first++; else ses.errs++;
  const p = ses.per[ch] || (ses.per[ch] = { ok: 0, err: 0 });
  const d = DB.chars[ses.lang][ses.mode][ch] || (DB.chars[ses.lang][ses.mode][ch] = { ok: 0, err: 0 });
  if (ok) { p.ok++; d.ok++; } else { p.err++; d.err++; }
}
function recConf(ses, exp, got) {
  const k = exp + '→' + (got || '?');
  ses.conf[k] = (ses.conf[k] || 0) + 1;
}
function newSession(mode, L, level, sub) {
  return {
    mode, sub: sub || '', lang: L, level, start: Date.now(),
    chars: 0, first: 0, errs: 0, per: {}, conf: {},
    words: 0, cleanWords: 0, hintWords: 0, charMs: [], activeMs: 0, dots: [], dashes: [],
    items: 0, itemsOk: 0, rt: [], replays: 0
  };
}

/* ================= Главная ================= */
function Home() {
  const L = S.lang, n = maxLevel(L);
  app.innerHTML = `<div class="screen home">
    <header class="brand">
      <div class="lamp"></div>
      <h1>МОРЗЕ <span>·−−· −·−·</span> ТРЕНЕР</h1>
      <p class="sub">метод Коха · Фарнсворт · ${L === 'ru' ? 'русская азбука' : 'international code'}</p>
    </header>
    <div class="seg lang">${['ru', 'en'].map(l => `<button data-lang="${l}" class="${l === L ? 'on' : ''}">${l === 'ru' ? 'РУС' : 'ENG'}</button>`).join('')}</div>
    <nav class="menu">
      <button class="card" data-go="send"><b>⌨ Передача</b><small>Вижу слово — передаю ключом</small><em>ур. ${DB.progress[L].send} / ${n}</em></button>
      <button class="card" data-go="listen"><b>🎧 Приём на слух</b><small>Слушаю — отвечаю</small><em>ур. ${DB.progress[L].listen} / ${n}</em></button>
      <button class="card" data-go="free"><b>📡 Свободная передача</b><small>Песочница и калибровка ключа</small></button>
      <button class="card" data-go="stats"><b>📊 Статистика</b><small>Прогресс, слабые знаки, история</small></button>
      <button class="card" data-go="settings"><b>⚙ Настройки</b><small>Ключ, клавиши, скорость, тон</small></button>
      <button class="card" data-go="help"><b>❓ Как заниматься</b><small>Методика и управление</small></button>
    </nav>
    <footer class="foot">Ввод: ${({ buttons: 'кнопки · и −', straight: 'прямой ключ', iambic: 'ямбический манипулятор' })[S.inputMode]} · ${S.charWpm}/${S.effWpm} WPM · ${S.tone} Гц</footer>
  </div>`;
  $$('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; save(); show(Home); });
  const go = { send: () => show(Levels, 'send'), listen: () => show(Levels, 'listen'), free: () => show(Free), stats: () => show(Stats), settings: () => show(Settings), help: () => show(Help) };
  $$('[data-go]').forEach(b => b.onclick = go[b.dataset.go]);
}

function topbar(title, extra = '') {
  return `<div class="topbar"><button class="back" title="Назад (Esc)">←</button><div class="title">${title}</div>${extra}</div>`;
}
function bindBack(fn) {
  $('.back').onclick = fn;
  const prev = screenKeys;
  screenKeys = (e, typing) => {
    if (e.code === 'Escape') { fn(); return true; }
    return prev ? prev(e, typing) : false;
  };
}

/* ================= Выбор уровня ================= */
function Levels(mode) {
  const L = S.lang, order = ORDER[L], unlocked = DB.progress[L][mode], n = maxLevel(L);
  const best = DB.best[L][mode];
  const subs = mode === 'listen' ? `<div class="seg subs">${Object.keys(SUB_NAMES).map(s => `<button data-sub="${s}" class="${S.listenSub === s ? 'on' : ''}">${SUB_NAMES[s]}</button>`).join('')}</div>
    <p class="note">${({
      choice: 'Звучит знак — выбираешь из 4 вариантов. Самый простой режим, удобно на телефоне.',
      letter: 'Звучит знак — нажимаешь его на клавиатуре или в сетке изученных знаков.',
      words: 'Звучит слово или группа — набираешь его целиком. «Повторить» снижает балл.',
      fast: `Звучит знак — на ответ ${(S.fastLimit / 1000).toFixed(1)} с. Тренирует мгновенное узнавание.`
    })[S.listenSub]}</p>` : `<p class="note">Показывается слово — передай его ключом. Ошибочную букву нужно передать заново. Порог перехода — ${S.passPct}%.</p>`;
  app.innerHTML = `<div class="screen levels">
    ${topbar(`${MODE_NAMES[mode]} · ${L === 'ru' ? 'РУС' : 'ENG'}`)}
    ${subs}
    <button class="big go">▶ Уровень ${unlocked}: +${newChars(L, unlocked).join(' ')}</button>
    <div class="lvl-grid">${Array.from({ length: n }, (_, i) => i + 1).map(l => {
    const nc = newChars(L, l), lock = l > unlocked, b = best[l];
    return `<button class="lvl ${lock ? 'locked' : ''} ${b >= S.passPct ? 'passed' : ''}" data-l="${l}" ${lock ? 'disabled' : ''}>
        <span class="ln">${l}</span><b>${nc.map(esc).join(' ')}</b><small>${lock ? '🔒' : b !== undefined ? b + '%' : '—'}</small></button>`;
  }).join('')}</div>
    <p class="note">Знаков на уровне ${unlocked}: ${order.slice(0, unlocked + 1).map(esc).join(' ')}</p>
  </div>`;
  bindBack(() => show(Home));
  const start = l => mode === 'send' ? show(SendLesson, l) : show(ListenLesson, l, S.listenSub);
  $('.go').onclick = () => start(unlocked);
  $$('.lvl').forEach(b => b.onclick = () => start(+b.dataset.l));
  $$('[data-sub]').forEach(b => b.onclick = () => { S.listenSub = b.dataset.sub; save(); show(Levels, mode); });
}

/* ================= Урок: передача ================= */
function SendLesson(level) {
  const L = S.lang, known = ORDER[L].slice(0, level + 1), nc = newChars(L, level);
  const items = genItems(L, 'send', level, S.lessonLen, 'words');
  const ses = newSession('send', L, level);
  let idx = -1, word = '', pos = 0, errAt = new Set(), hinted = false, charStart = 0, wordFirstKey = 0, busy = false, hintOpen = false, timers = [];
  const later = (f, ms) => timers.push(setTimeout(f, ms));

  app.innerHTML = `<div class="screen lesson">
    ${topbar(`Передача · ур. ${level} <span class="newch">+${nc.map(esc).join(' ')}</span>`, `<div class="count"></div><button class="hint-btn" title="Подсказка (Tab)">Азбука</button>`)}
    <div class="lesson-body">
      <main class="stage">
        <div class="intro">
          <p class="lbl">${nc.length > 1 ? 'Первые знаки' : 'Новый знак'}</p>
          <div class="intro-chars">${nc.map(c => `<button class="ic" data-ch="${esc(c)}"><b>${esc(c)}</b>${fmt(MORSE[L][c])}</button>`).join('')}</div>
          <p class="note">Слушай ритм, а не считай точки. Нажми на знак, чтобы прослушать ещё раз. Попробуй передать:</p>
          <div class="echo"></div>
          <button class="big start">Начать урок</button>
        </div>
        <div class="work hidden">
          <div class="word"></div>
          <div class="buffer"></div>
          <div class="feedback"></div>
          <div class="row actions"><button class="play">▶ Прослушать</button><button class="skip">Пропустить</button></div>
        </div>
      </main>
      <aside class="hint-panel">${hintPanelHTML(L, known, nc)}</aside>
    </div>
    ${padsHTML()}
  </div>`;
  bindPads(); bindHint(L);
  const root = $('.lesson'), elBuf = $('.buffer'), elFb = $('.feedback'), elWord = $('.word'), elCount = $('.count');

  const showBuf = code => { elBuf.innerHTML = code ? fmt(code) : '&nbsp;'; };
  const toggleHint = () => {
    hintOpen = !hintOpen;
    root.classList.toggle('hint-on', hintOpen);
    if (hintOpen && word && !hinted) { hinted = true; ses.hintWords++; }
  };
  $('.hint-btn').onclick = toggleHint;

  // --- знакомство с новым знаком ---
  const echo = $('.echo');
  $$('.ic').forEach(b => b.onclick = () => Snd.play(b.dataset.ch, L));
  (async () => {
    for (let i = 0; i < 2; i++) for (const c of nc) { if (!(await Snd.play(c, L))) return; await new Promise(r => later(r, 450)); }
  })();
  Key.attach({
    onElement: (s, code) => showBuf(code),
    onLetter: code => {
      const ch = decodeCode(L, code);
      echo.insertAdjacentHTML('beforeend', `<span class="${nc.includes(ch) ? 'ok' : 'bad'}">${esc(ch || '▯')}</span>`);
      showBuf('');
    }
  });

  const start = () => {
    $('.intro').classList.add('hidden');
    $('.work').classList.remove('hidden');
    Snd.stop();
    Key.attach({
      onElement: (s, code, d) => {
        showBuf(code);
        if (!s) return;
        if (!wordFirstKey) wordFirstKey = performance.now();
        if (S.inputMode === 'straight' && d > 0) (s === '.' ? ses.dots : ses.dashes).push(d);
      },
      onLetter
    });
    nextWord();
  };
  $('.start').onclick = start;

  function renderWord() {
    elWord.innerHTML = [...word].map((c, i) => {
      const cls = i < pos ? (errAt.has(i) ? 'done fixed' : 'done') : i === pos ? (errAt.has(i) ? 'cur bad' : 'cur') : '';
      return `<span class="${cls}">${esc(c)}</span>`;
    }).join('');
    elCount.textContent = `${idx + 1} / ${items.length}`;
  }
  function nextWord() {
    idx++;
    if (idx >= items.length) return finish();
    word = items[idx]; pos = 0; errAt = new Set(); wordFirstKey = 0;
    hinted = hintOpen; if (hinted) ses.hintWords++;
    charStart = performance.now();
    elFb.innerHTML = '&nbsp;'; elFb.className = 'feedback';
    renderWord();
    if (S.autoplayWord) Snd.play(word, L);
  }
  function onLetter(code) {
    showBuf('');
    if (busy || !word) return;
    const got = decodeCode(L, code), exp = word[pos];
    if (got === exp) {
      const t = performance.now();
      ses.charMs.push(t - charStart); charStart = t;
      recChar(ses, exp, !errAt.has(pos));
      pos++;
      elFb.innerHTML = '&nbsp;'; elFb.className = 'feedback';
      if (pos >= word.length) {
        ses.words++;
        if (errAt.size === 0 && !hinted) ses.cleanWords++;
        ses.activeMs += t - (wordFirstKey || t);
        busy = true;
        renderWord();
        elWord.classList.add('win');
        later(() => { elWord.classList.remove('win'); busy = false; nextWord(); }, 450);
      } else renderWord();
    } else {
      if (!errAt.has(pos)) { errAt.add(pos); recConf(ses, exp, got); }
      elFb.className = 'feedback bad';
      elFb.innerHTML = `передано <b>${esc(got || '▯')}</b> ${fmt(code)} &nbsp;·&nbsp; нужно <b>${esc(exp)}</b> ${fmt(MORSE[L][exp])}`;
      renderWord();
      elWord.classList.remove('shake'); void elWord.offsetWidth; elWord.classList.add('shake');
    }
  }
  $('.play').onclick = () => word && Snd.play(word, L);
  $('.skip').onclick = () => {
    if (!word || busy) return;
    for (let i = pos; i < word.length; i++) { recChar(ses, word[i], false); recConf(ses, word[i], null); }
    ses.words++;
    nextWord();
  };
  function finish() { word = ''; Key.detach(); finishSession(ses); }

  bindBack(() => show(Levels, 'send'));
  const prev = screenKeys;
  screenKeys = (e, typing) => {
    if (e.code === 'Tab') { toggleHint(); return true; }
    if ($('.work').classList.contains('hidden') && e.code === 'Enter' && S.inputMode !== 'buttons') { start(); return true; }
    return prev(e, typing);
  };
  return () => timers.forEach(clearTimeout);
}

/* ================= Урок: приём на слух ================= */
function ListenLesson(level, sub) {
  const L = S.lang, known = ORDER[L].slice(0, level + 1), nc = newChars(L, level);
  const items = genItems(L, 'listen', level, S.lessonLen, sub === 'words' ? 'words' : 'chars');
  const ses = newSession('listen', L, level, sub);
  let idx = -1, item = '', tReady = 0, answered = true, hintOpen = false, hinted = false, replays = 0, timers = [], fastTimer = null;
  const later = (f, ms) => timers.push(setTimeout(f, ms));

  let answerHTML = '';
  if (sub === 'choice') answerHTML = `<div class="choices"></div>`;
  else if (sub === 'words') answerHTML = `<form class="wform"><input class="winput" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="send" placeholder="что услышал?"><button class="big keepfocus">OK</button></form>`;
  else answerHTML = `<div class="keygrid">${known.map(c => `<button class="kg" data-ch="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
  const speedHTML = sub === 'words' ? `<div class="spd"><span>Скорость</span><button class="keepfocus sdn" aria-label="Медленнее">−</button><b class="sval"></b><button class="keepfocus sup" aria-label="Быстрее">+</button></div>` : '';

  app.innerHTML = `<div class="screen lesson listen">
    ${topbar(`Приём · ${SUB_NAMES[sub]} · ур. ${level} <span class="newch">+${nc.map(esc).join(' ')}</span>`, `<div class="count"></div><button class="hint-btn" title="Подсказка (Tab)">Азбука</button>`)}
    <div class="lesson-body">
      <main class="stage">
        <div class="intro">
          <p class="lbl">${nc.length > 1 ? 'Первые знаки' : 'Новый знак'}</p>
          <div class="intro-chars">${nc.map(c => `<button class="ic" data-ch="${esc(c)}"><b>${esc(c)}</b>${fmt(MORSE[L][c])}</button>`).join('')}</div>
          <p class="note">Запомни, как звучит. Нажми на знак, чтобы прослушать ещё раз.</p>
          <button class="big start">Начать</button>
        </div>
        <div class="work hidden">
          <div class="ldisp">?</div>
          ${sub === 'fast' ? '<div class="tbar"><i></i></div>' : ''}
          <div class="feedback">&nbsp;</div>
          ${answerHTML}
          <div class="row actions"><button class="replay keepfocus">↻ Повторить <small>Пробел</small></button>${speedHTML}</div>
        </div>
      </main>
      <aside class="hint-panel">${hintPanelHTML(L, known, nc)}</aside>
    </div>
  </div>`;
  bindHint(L);
  const root = $('.lesson'), disp = $('.ldisp'), fb = $('.feedback'), elCount = $('.count');
  // На телефоне нажатие кнопки забирает фокус у поля ввода и прячет клавиатуру.
  // Не даём кнопкам забирать фокус, а после нажатия возвращаем его в поле.
  const winput = $('.winput');
  $$('.keepfocus').forEach(b => {
    ['pointerdown', 'mousedown'].forEach(ev => b.addEventListener(ev, e => { if (winput && document.activeElement === winput) e.preventDefault(); }, { passive: false }));
    b.addEventListener('click', () => { if (winput) winput.focus({ preventScroll: true }); });
  });
  const wpm = () => sub === 'words' ? [S.wordsCharWpm, S.wordsEffWpm] : [S.charWpm, S.effWpm];
  const showSpeed = () => { const v = $('.sval'); if (v) v.textContent = `${S.wordsEffWpm}/${S.wordsCharWpm} WPM`; };
  const changeSpeed = d => {
    S.wordsEffWpm = Math.max(3, Math.min(40, S.wordsEffWpm + d));
    if (S.wordsEffWpm > S.wordsCharWpm) S.wordsCharWpm = S.wordsEffWpm;
    save(); showSpeed();
  };
  if (sub === 'words') { $('.sdn').onclick = () => changeSpeed(-1); $('.sup').onclick = () => changeSpeed(1); showSpeed(); }
  $$('.ic').forEach(b => b.onclick = () => Snd.play(b.dataset.ch, L));
  (async () => {
    for (let i = 0; i < 2; i++) for (const c of nc) { if (!(await Snd.play(c, L))) return; await new Promise(r => later(r, 450)); }
  })();
  const toggleHint = () => {
    hintOpen = !hintOpen;
    root.classList.toggle('hint-on', hintOpen);
    if (hintOpen && !answered && !hinted) { hinted = true; ses.hintWords++; }
  };
  $('.hint-btn').onclick = toggleHint;

  let started = false;
  const start = () => {
    if (started) return; started = true;
    Snd.stop();
    $('.intro').classList.add('hidden');
    $('.work').classList.remove('hidden');
    next();
  };
  $('.start').onclick = start;

  async function playItem() {
    clearTimeout(fastTimer);
    const bar = $('.tbar i');
    if (bar) { bar.style.transition = 'none'; bar.style.width = '100%'; }
    const [cw, ew] = wpm();
    const done = await Snd.play(item, L, cw, ew);
    if (!done || answered) return;
    tReady = performance.now();
    if (sub === 'fast') {
      if (bar) { void bar.offsetWidth; bar.style.transition = `width ${S.fastLimit}ms linear`; bar.style.width = '0%'; }
      fastTimer = setTimeout(() => answer(''), S.fastLimit);
    }
  }
  function next() {
    idx++;
    if (idx >= items.length) { Key.detach(); return finishSession(ses); }
    item = items[idx]; answered = false; replays = 0; tReady = 0;
    hinted = hintOpen; if (hinted) ses.hintWords++;
    disp.textContent = '?'; disp.className = 'ldisp';
    fb.innerHTML = '&nbsp;'; fb.className = 'feedback';
    elCount.textContent = `${idx + 1} / ${items.length}`;
    if (sub === 'choice') {
      const others = shuffle(known.filter(c => c !== item)).slice(0, 3);
      $('.choices').innerHTML = shuffle([item, ...others]).map(c => `<button class="kg" data-ch="${esc(c)}">${esc(c)}</button>`).join('');
      $$('.choices .kg').forEach(b => b.onclick = () => answer(b.dataset.ch));
    }
    // поле не отключаем между словами, иначе iPhone прячет клавиатуру
    if (sub === 'words') { winput.value = ''; winput.focus({ preventScroll: true }); }
    later(playItem, 350);
  }
  function answer(raw) {
    if (answered) return;
    answered = true;
    clearTimeout(fastTimer);
    Snd.stop();
    let ans = norm(raw || '').trim();
    if (L === 'ru') ans = norm([...ans.toLowerCase()].map(c => LAT2RU[c] || c).join(''));
    const rt = tReady ? performance.now() - tReady : 0;
    ses.rt.push(rt);
    ses.items++;
    const ok = ans === item;
    if (ok) ses.itemsOk++;
    for (let i = 0; i < item.length; i++) {
      const good = ans[i] === item[i];
      recChar(ses, item[i], good);
      if (!good) recConf(ses, item[i], ans[i] || null);
    }
    disp.innerHTML = `${esc(item)}<div class="dcode">${[...item].map(c => fmt(MORSE[L][c])).join('<i class="sp"></i>')}</div>`;
    disp.className = 'ldisp ' + (ok ? 'ok' : 'bad');
    if (ok) { fb.innerHTML = `верно · ${(rt / 1000).toFixed(2)} с`; fb.className = 'feedback ok'; }
    else { fb.innerHTML = ans ? `твой ответ: <b>${esc(ans)}</b>` : 'нет ответа'; fb.className = 'feedback bad'; }
    $$('.kg').forEach(b => { if (b.dataset.ch === item) b.classList.add('right'); else if (b.dataset.ch === ans) b.classList.add('wrong'); });
    later(() => { $$('.kg').forEach(b => b.classList.remove('right', 'wrong')); next(); }, ok ? 700 : 1900);
  }
  const replay = () => {
    if (answered || !started) return;
    replays++; ses.replays++;
    playItem();
  };
  $('.replay').onclick = replay;
  $$('.keygrid .kg').forEach(b => b.onclick = () => answer(b.dataset.ch));
  if (sub === 'words') $('.wform').onsubmit = e => { e.preventDefault(); answer(winput.value); winput.focus({ preventScroll: true }); };

  bindBack(() => show(Levels, 'listen'));
  const prev = screenKeys;
  screenKeys = (e, typing) => {
    if (e.code === 'Tab') { toggleHint(); return true; }
    if (!started) { if (e.code === 'Enter' || e.code === 'Space') { start(); return true; } return prev(e, typing); }
    if (e.code === 'Space' && !typing) { replay(); return true; }
    if (!typing && (sub === 'letter' || sub === 'fast' || sub === 'choice') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      let ch = norm(e.key || '');
      if (L === 'ru' && !MORSE.ru[ch] && CODE2RU[e.code]) ch = norm(CODE2RU[e.code]);
      if (ch.length === 1 && known.includes(ch)) { answer(ch); return true; }
    }
    return prev(e, typing);
  };
  return () => { timers.forEach(clearTimeout); clearTimeout(fastTimer); };
}

/* ================= Итоги ================= */
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sd = a => { if (a.length < 2) return 0; const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };

function computeResults(ses) {
  const r = { acc: pct(ses.first, ses.chars), minutes: (Date.now() - ses.start) / 60000 };
  if (ses.mode === 'send') {
    r.cleanWords = ses.cleanWords; r.words = ses.words;
    r.charMs = avg(ses.charMs);
    r.wpm = ses.activeMs > 0 ? Math.round((ses.chars / 5) / (ses.activeMs / 60000) * 10) / 10 : 0;
    r.hintShare = ses.words ? ses.hintWords / ses.words : 0;
    r.pass = r.acc >= S.passPct && r.hintShare <= 0.2;
    if (ses.dots.length >= 3 && ses.dashes.length >= 3) {
      const d = avg(ses.dots), h = avg(ses.dashes);
      r.timing = { dot: d, dash: h, ratio: h / d, cvDot: sd(ses.dots) / d * 100, cvDash: sd(ses.dashes) / h * 100, keyWpm: 1200 / d };
    }
  } else {
    r.itemAcc = pct(ses.itemsOk, ses.items);
    r.rt = avg(ses.rt.filter(x => x > 0));
    r.hintShare = ses.items ? ses.hintWords / ses.items : 0;
    r.pass = r.acc >= S.passPct && r.hintShare <= 0.2;
  }
  r.weak = Object.entries(ses.per).filter(([, v]) => v.err > 0)
    .map(([ch, v]) => ({ ch, err: v.err, n: v.ok + v.err, rate: v.err / (v.ok + v.err) }))
    .sort((a, b) => b.rate - a.rate || b.err - a.err).slice(0, 6);
  r.conf = Object.entries(ses.conf).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return r;
}

function finishSession(ses) {
  const r = computeResults(ses);
  const L = ses.lang, M = ses.mode, lvl = ses.level;
  const b = DB.best[L][M];
  b[lvl] = Math.max(b[lvl] || 0, r.acc);
  r.unlocked = false;
  if (r.pass && lvl >= DB.progress[L][M] && lvl < maxLevel(L)) { DB.progress[L][M] = lvl + 1; r.unlocked = true; }
  DB.history.push({ t: Date.now(), lang: L, mode: M, sub: ses.sub, level: lvl, acc: r.acc, wpm: r.wpm || 0, rt: Math.round(r.rt || 0), n: ses.chars, pass: r.pass });
  if (DB.history.length > 1000) DB.history.splice(0, DB.history.length - 1000);
  save();
  show(Results, ses, r);
}

function tile(label, value, note = '', cls = '') {
  return `<div class="tile ${cls}"><small>${label}</small><b>${value}</b>${note ? `<em>${note}</em>` : ''}</div>`;
}

function Results(ses, r) {
  const L = ses.lang, M = ses.mode;
  const tiles = [];
  tiles.push(tile('Точность по знакам', r.acc + '%', `порог ${S.passPct}%`, r.acc >= S.passPct ? 'good' : 'badv'));
  if (M === 'send') {
    tiles.push(tile('Слов без ошибок', `${r.cleanWords} / ${r.words}`, 'и без подсказки'));
    tiles.push(tile('Скорость передачи', r.wpm ? r.wpm + ' WPM' : '—', 'по знакам, /5 в минуту'));
    tiles.push(tile('Время на знак', r.charMs ? (r.charMs / 1000).toFixed(2) + ' с' : '—', 'от предыдущего знака'));
  } else {
    tiles.push(tile(ses.sub === 'words' ? 'Слов верно' : 'Ответов верно', `${ses.itemsOk} / ${ses.items}`, r.itemAcc + '%'));
    tiles.push(tile('Время ответа', r.rt ? (r.rt / 1000).toFixed(2) + ' с' : '—', 'после окончания звука'));
    tiles.push(tile('Повторов', ses.replays, ''));
  }
  tiles.push(tile('С подсказкой', `${ses.hintWords}`, `${Math.round(r.hintShare * 100)}% (макс. 20%)`, r.hintShare > 0.2 ? 'badv' : ''));
  tiles.push(tile('Время урока', `${Math.floor(r.minutes)}:${String(Math.round((r.minutes % 1) * 60)).padStart(2, '0')}`));

  let timingHTML = '';
  if (r.timing) {
    const t = r.timing, rq = Math.abs(t.ratio - 3) < 0.5 ? 'good' : Math.abs(t.ratio - 3) < 1 ? '' : 'badv';
    timingHTML = `<h3>Качество работы ключом</h3><div class="tiles">
      ${tile('Точка, сред.', Math.round(t.dot) + ' мс', `≈ ${Math.round(t.keyWpm)} WPM`)}
      ${tile('Тире, сред.', Math.round(t.dash) + ' мс')}
      ${tile('Тире / точка', t.ratio.toFixed(2), 'идеал 3.0', rq)}
      ${tile('Разброс точек', Math.round(t.cvDot) + '%', 'чем меньше, тем ровнее', t.cvDot < 20 ? 'good' : t.cvDot > 35 ? 'badv' : '')}
      ${tile('Разброс тире', Math.round(t.cvDash) + '%', '', t.cvDash < 20 ? 'good' : t.cvDash > 35 ? 'badv' : '')}
    </div>`;
  }
  const weak = r.weak.length ? `<h3>Проблемные знаки</h3><div class="weak">${r.weak.map(w => `<div><b>${esc(w.ch)}</b>${fmt(MORSE[L][w.ch])}<small>${w.err} из ${w.n}</small></div>`).join('')}</div>` : '';
  const conf = r.conf.length ? `<h3>Путаница</h3><div class="conf">${r.conf.map(([k, v]) => { const [a, b] = k.split('→'); return `<div><b>${esc(a)}</b> ${fmt(MORSE[L][a])} → <b>${esc(b)}</b> ${b !== '?' && MORSE[L][b] ? fmt(MORSE[L][b]) : ''} <small>×${v}</small></div>`; }).join('')}</div>` : '';
  const canNext = ses.level < DB.progress[L][M];
  app.innerHTML = `<div class="screen results">
    ${topbar(`Итоги · ${MODE_NAMES[M]}${ses.sub ? ' · ' + SUB_NAMES[ses.sub] : ''} · ур. ${ses.level}`)}
    <div class="verdict ${r.pass ? 'pass' : 'fail'}">${r.pass ? (r.unlocked ? '✔ Уровень пройден! Открыт следующий знак: ' + esc(newChars(L, ses.level + 1).join(' ')) : '✔ Уровень пройден') : '✖ Пока не дотягивает. Повтори уровень.'}</div>
    <div class="tiles">${tiles.join('')}</div>
    ${timingHTML}${weak}${conf}
    <div class="row">
      <button class="big again">↻ Повторить</button>
      ${canNext ? `<button class="big next">Следующий уровень →</button>` : ''}
      <button class="menu-btn">Меню</button>
    </div>
  </div>`;
  const start = l => M === 'send' ? show(SendLesson, l) : show(ListenLesson, l, ses.sub);
  $('.again').onclick = () => start(ses.level);
  if (canNext) $('.next').onclick = () => start(ses.level + 1);
  $('.menu-btn').onclick = () => show(Home);
  bindBack(() => show(Levels, M));
  const prev = screenKeys;
  screenKeys = (e, typing) => {
    if (e.code === 'Enter') { canNext && r.pass ? start(ses.level + 1) : start(ses.level); return true; }
    return prev(e, typing);
  };
}

/* ================= Свободная передача ================= */
function Free() {
  const L = S.lang;
  let text = '', dots = [], dashes = [];
  app.innerHTML = `<div class="screen lesson free">
    ${topbar('Свободная передача', `<button class="hint-btn">Азбука</button>`)}
    <div class="lesson-body">
      <main class="stage">
        <div class="freetext"></div>
        <div class="buffer">&nbsp;</div>
        <div class="tiles small ftiles"></div>
        ${S.inputMode === 'straight' ? `<div class="fset">
          <label class="set chk"><span>Автоподстройка порога</span><input type="checkbox" class="fauto" ${S.autoAdapt ? 'checked' : ''}></label>
          <label class="set fdash"><span>Тире — нажатие дольше</span><input type="range" class="fdms" min="60" max="400" step="10" value="${S.dashMs}"><output>${S.dashMs} мс</output></label>
        </div>` : ''}
        <div class="row actions"><button class="clear">Очистить</button><button class="calib">Сбросить темп</button></div>
        <p class="note">Передавай что угодно — здесь видно, как распознаётся ключ. Длинная пауза = пробел.</p>
      </main>
      <aside class="hint-panel">${hintPanelHTML(L, ORDER[L], [])}</aside>
    </div>
    ${padsHTML()}
  </div>`;
  bindPads(); bindHint(L);
  const root = $('.lesson'), ft = $('.freetext'), buf = $('.buffer'), tl = $('.ftiles');
  let last = null;
  const render = () => {
    ft.innerHTML = esc(text) + '<span class="caret">▌</span>';
    ft.scrollTop = ft.scrollHeight;
    const d = avg(dots), h = avg(dashes);
    tl.innerHTML = S.inputMode === 'straight' ? [
      tile('Последнее нажатие', last ? Math.round(last.d) + ' мс' : '—', last ? (last.s === '.' ? 'точка' : 'тире') : ''),
      tile('Порог тире', Math.round(Key.dashThreshold()) + ' мс', S.autoAdapt ? 'авто' : 'фиксированный'),
      tile('Точка, сред.', dots.length ? Math.round(d) + ' мс' : '—'),
      tile('Тире, сред.', dashes.length ? Math.round(h) + ' мс' : '—'),
      tile('Тире/точка', d && h ? (h / d).toFixed(2) : '—', 'идеал 3.0'),
      tile('Темп', Math.round(1200 / Key.dotEst) + ' WPM', 'оценка декодера')
    ].join('') : tile('Скорость ключа', S.keyWpm + ' WPM', 'меняется в настройках');
  };
  if (S.inputMode === 'straight') {
    const fa = $('.fauto'), fd = $('.fdms'), row = $('.fdash');
    const sync = () => row.classList.toggle('off', !!S.autoAdapt);
    fa.onchange = () => { S.autoAdapt = fa.checked; save(); Key.resetSpeed(); sync(); render(); Meter.layout(); };
    fd.oninput = () => { S.dashMs = +fd.value; fd.nextElementSibling.textContent = S.dashMs + ' мс'; save(); Key.resetSpeed(); render(); Meter.layout(); };
    sync();
  }
  Key.attach({
    onElement: (s, code, d) => {
      buf.innerHTML = code ? fmt(code) : '&nbsp;';
      if (s && S.inputMode === 'straight') { last = { s, d }; (s === '.' ? dots : dashes).push(d); if (dots.length > 40) dots.shift(); if (dashes.length > 40) dashes.shift(); render(); }
    },
    onLetter: code => { text += decodeCode(L, code) || '▯'; buf.innerHTML = '&nbsp;'; render(); },
    onWordGap: () => { if (text && !text.endsWith(' ')) { text += ' '; render(); } }
  });
  $('.clear').onclick = () => { text = ''; dots = []; dashes = []; render(); };
  $('.calib').onclick = () => { Key.resetSpeed(); dots = []; dashes = []; render(); };
  $('.hint-btn').onclick = () => root.classList.toggle('hint-on');
  render();
  bindBack(() => show(Home));
}

/* ================= Статистика ================= */
function chartSVG(hist) {
  const W = 640, H = 180, P = 28;
  if (hist.length < 2) return '<p class="note">График появится после пары уроков.</p>';
  const x = i => P + i * (W - 2 * P) / (hist.length - 1);
  const y = v => H - P - v / 100 * (H - 2 * P);
  const line = mode => {
    const pts = hist.map((h, i) => h.mode === mode ? `${x(i).toFixed(1)},${y(h.acc).toFixed(1)}` : null).filter(Boolean);
    return pts.length ? `<polyline class="ln-${mode}" points="${pts.join(' ')}"/>` + hist.map((h, i) => h.mode === mode ? `<circle class="pt-${mode}" cx="${x(i).toFixed(1)}" cy="${y(h.acc).toFixed(1)}" r="3"><title>${new Date(h.t).toLocaleString()} · ур. ${h.level} · ${h.acc}%</title></circle>` : '').join('') : '';
  };
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    ${[0, 50, 100].map(v => `<line class="grid" x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}"/><text x="4" y="${y(v) + 4}">${v}</text>`).join('')}
    <line class="thr" x1="${P}" x2="${W - P}" y1="${y(S.passPct)}" y2="${y(S.passPct)}"/>
    ${line('send')}${line('listen')}
  </svg>
  <div class="legend"><span class="lg-send">● передача</span><span class="lg-listen">● приём</span><span class="lg-thr">┄ порог ${S.passPct}%</span></div>`;
}
function charGrid(L, mode) {
  const st = DB.chars[L][mode];
  return `<div class="cgrid">${ORDER[L].map(ch => {
    const s = st[ch], n = s ? s.ok + s.err : 0, a = n ? s.ok / n : null;
    const bg = a === null ? '' : `style="background:hsl(${Math.round(Math.max(0, a - 0.5) * 2 * 120)},55%,${n < 5 ? 22 : 30}%)"`;
    return `<div class="cg" ${bg} title="${n ? `${s.ok}/${n}` : 'нет данных'}"><b>${esc(ch)}</b><small>${a === null ? '·' : Math.round(a * 100) + '%'}</small></div>`;
  }).join('')}</div>`;
}
function Stats() {
  const L = S.lang;
  const hist = DB.history.filter(h => h.lang === L);
  const recent = hist.slice(-40);
  const totalMin = hist.length;
  app.innerHTML = `<div class="screen stats">
    ${topbar(`Статистика · ${L === 'ru' ? 'РУС' : 'ENG'}`)}
    <div class="tiles">
      ${tile('Передача', `ур. ${DB.progress[L].send} / ${maxLevel(L)}`)}
      ${tile('Приём', `ур. ${DB.progress[L].listen} / ${maxLevel(L)}`)}
      ${tile('Уроков', totalMin)}
      ${tile('Знаков отработано', hist.reduce((a, h) => a + (h.n || 0), 0))}
    </div>
    <h3>Точность по урокам (последние ${recent.length})</h3>
    ${chartSVG(recent)}
    <h3>Знаки · передача</h3>${charGrid(L, 'send')}
    <h3>Знаки · приём</h3>${charGrid(L, 'listen')}
    <h3>История</h3>
    <div class="hist">${hist.slice(-20).reverse().map(h => `<div class="${h.pass ? 'p' : 'f'}"><span>${new Date(h.t).toLocaleDateString()} ${new Date(h.t).toLocaleTimeString().slice(0, 5)}</span><span>${MODE_NAMES[h.mode]}${h.sub ? ' · ' + SUB_NAMES[h.sub] : ''}</span><span>ур. ${h.level}</span><b>${h.acc}%</b><span>${h.mode === 'send' ? (h.wpm ? h.wpm + ' WPM' : '') : (h.rt ? (h.rt / 1000).toFixed(2) + ' с' : '')}</span></div>`).join('') || '<p class="note">Пока пусто.</p>'}</div>
    <h3>Данные</h3>
    <p class="note">Прогресс хранится на этом устройстве. Чтобы перенести между ПК и iPhone — экспортируй файл и импортируй на другом.</p>
    <div class="row">
      <button class="exp">⇩ Экспорт</button>
      <label class="btn">⇧ Импорт<input type="file" class="imp" accept=".json,application/json" hidden></label>
      <button class="copy">Копировать JSON</button>
      <button class="paste">Вставить JSON</button>
      <button class="reset danger">Сбросить всё</button>
    </div>
    <p class="msg note"></p>
    <textarea class="json hidden" rows="5" placeholder="вставь сюда JSON и нажми «Вставить JSON» ещё раз"></textarea>
  </div>`;
  bindBack(() => show(Home));
  const msg = t => { $('.msg').textContent = t; };
  const applyImport = txt => {
    try {
      const d = JSON.parse(txt);
      if (!d || !d.progress) throw new Error('не похоже на файл тренажёра');
      setDB(loadDB(d)); save(); Key.resetSpeed(); show(Stats); msg('Импортировано ✔');
    } catch (e) { msg('Ошибка импорта: ' + e.message); }
  };
  $('.exp').onclick = () => {
    const blob = new Blob([JSON.stringify(DB, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `morse-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('.imp').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(applyImport); };
  $('.copy').onclick = async () => {
    const ta = $('.json'); ta.classList.remove('hidden'); ta.value = JSON.stringify(DB);
    try { await navigator.clipboard.writeText(ta.value); msg('Скопировано в буфер обмена ✔'); } catch (e) { ta.select(); msg('Выдели текст ниже и скопируй вручную'); }
  };
  $('.paste').onclick = () => {
    const ta = $('.json');
    if (ta.classList.contains('hidden') || !ta.value.trim()) { ta.classList.remove('hidden'); ta.value = ''; ta.focus(); return; }
    applyImport(ta.value);
  };
  $('.reset').onclick = e => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Точно? Нажми ещё раз'; msg('Удалится весь прогресс и статистика (настройки останутся). Отменить нельзя.'); return; }
    const keep = DB.settings, d = freshDB(); d.settings = keep; setDB(d); save(); show(Stats);
  };
}

/* ================= Настройки ================= */
function Settings() {
  const rng = (key, label, min, max, step, unit = '', note = '') => `<label class="set"><span>${label}<small>${note}</small></span>
    <input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${S[key]}"><output>${S[key]}${unit}</output></label>`;
  const chk = (key, label, note = '') => `<label class="set chk"><span>${label}<small>${note}</small></span><input type="checkbox" data-k="${key}" ${S[key] ? 'checked' : ''}></label>`;
  const keyRow = (k, label) => `<div class="set"><span>${label}</span><button class="bind" data-key="${k}">${keyName(S.keys[k])}</button></div>`;
  app.innerHTML = `<div class="screen settings">
    ${topbar('Настройки')}
    <h3>Язык</h3>
    <div class="seg lang">${['ru', 'en'].map(l => `<button data-lang="${l}" class="${l === S.lang ? 'on' : ''}">${l === 'ru' ? 'Русская азбука' : 'English'}</button>`).join('')}</div>
    <h3>Способ ввода</h3>
    <div class="seg mode">${[['buttons', 'Кнопки · −'], ['straight', 'Прямой ключ'], ['iambic', 'Манипулятор']].map(([m, t]) => `<button data-mode="${m}" class="${S.inputMode === m ? 'on' : ''}">${t}</button>`).join('')}</div>
    <p class="note">${({
      buttons: 'Отдельные кнопки для точки и тире, время нажатия не важно. Буква вводится паузой или кнопкой ✓. Хорошо для самого начала.',
      straight: 'Одна клавиша: короткое нажатие — точка, длинное — тире. Декодер подстраивается под твой темп. Ближе всего к настоящему ключу.',
      iambic: 'Две клавиши-лопатки: точка и тире, удержание повторяет, обе сразу — чередование. Скорость задаёт «Скорость ключа».'
    })[S.inputMode]}</p>
    ${rng('keyWpm', 'Скорость ключа', 5, 35, 1, ' WPM', 'темп манипулятора и стартовый темп прямого ключа')}
    ${S.inputMode === 'straight' ? `
    ${chk('pressMeter', 'Шкала нажатия над ключом', 'видно, сколько держать для тире: порог и целевая длина')}
    ${chk('autoAdapt', 'Автоподстройка порога', 'порог точка/тире сам следует за твоим темпом')}
    ${rng('dashMs', 'Тире — нажатие дольше', 60, 400, 10, ' мс', 'работает, когда автоподстройка выключена; меньше — короче тире')}
    <p class="note">Подобрать значение удобно в «Свободной передаче»: там видна длительность каждого нажатия.</p>` : ''}
    ${rng('gapFactor', 'Пауза конца буквы', 1.5, 6, 0.5, ' точки', 'больше — можно передавать медленнее')}
    ${rng('btnTimeout', 'Кнопки: автоввод буквы', 0, 2500, 100, ' мс', '0 — только кнопкой ✓')}
    <div class="pc-only">
    <h3>Клавиши (ПК)</h3>
    ${keyRow('straight', 'Прямой ключ')}${keyRow('dot', 'Точка / левая лопатка')}${keyRow('dash', 'Тире / правая лопатка')}${keyRow('commit', 'Ввести букву (режим кнопок)')}
    <p class="note">Нажми кнопку и затем нужную клавишу (Esc — отмена). В режиме прямого ключа клавиши точки и тире тоже работают как ключ.</p>
    </div>
    <h3>Звук</h3>
    ${rng('charWpm', 'Скорость знаков', 5, 40, 1, ' WPM', 'с какой скоростью звучит каждый знак (метод Коха: 18–20)')}
    ${rng('effWpm', 'Общая скорость (Фарнсворт)', 3, 40, 1, ' WPM', 'паузы между знаками растягиваются до этой скорости')}
    ${rng('wordsCharWpm', 'Приём слов: скорость знаков', 5, 40, 1, ' WPM', 'только для режима «Слова»')}
    ${rng('wordsEffWpm', 'Приём слов: общая скорость', 3, 40, 1, ' WPM', 'меняется и кнопками − / + прямо в уроке')}
    ${rng('tone', 'Тон', 300, 1000, 10, ' Гц')}
    ${rng('volume', 'Громкость', 0, 1, 0.05)}
    ${chk('sidetone', 'Звук ключа (самоконтроль)')}
    <div class="row"><button class="test">▶ Проверить звук</button></div>
    <h3>Обучение</h3>
    ${rng('lessonLen', 'Длина урока', 5, 50, 1, '', 'слов или знаков')}
    ${rng('passPct', 'Порог перехода', 70, 100, 1, '%')}
    ${rng('fastLimit', 'Время ответа в режиме «Скорость»', 600, 4000, 100, ' мс')}
    ${chk('autoplayWord', 'Проигрывать слово в передаче', 'звучит перед тем, как ты его передаёшь')}
    <p class="note">Настройки сохраняются сразу.</p>
  </div>`;
  bindBack(() => show(Home));
  $$('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; save(); show(Settings); });
  $$('[data-mode]').forEach(b => b.onclick = () => { S.inputMode = b.dataset.mode; save(); show(Settings); });
  $$('input[type=range]').forEach(inp => {
    const out = inp.nextElementSibling, unit = out.textContent.replace(String(S[inp.dataset.k]), '');
    inp.oninput = () => {
      const k = inp.dataset.k;
      S[k] = +inp.value;
      if (k === 'effWpm' && S.effWpm > S.charWpm) { S.charWpm = S.effWpm; syncRange('charWpm'); }
      if (k === 'charWpm' && S.effWpm > S.charWpm) { S.effWpm = S.charWpm; syncRange('effWpm'); }
      if (k === 'wordsEffWpm' && S.wordsEffWpm > S.wordsCharWpm) { S.wordsCharWpm = S.wordsEffWpm; syncRange('wordsCharWpm'); }
      if (k === 'wordsCharWpm' && S.wordsEffWpm > S.wordsCharWpm) { S.wordsEffWpm = S.wordsCharWpm; syncRange('wordsEffWpm'); }
      out.textContent = S[k] + unit;
      if (k === 'volume') Snd.vol();
      if (k === 'keyWpm' || k === 'dashMs') Key.resetSpeed();
      save();
    };
  });
  const syncDash = () => { const i = $('input[data-k="dashMs"]'); if (i) i.closest('.set').classList.toggle('off', !!S.autoAdapt); };
  syncDash();
  function syncRange(k) {
    const i = $(`input[data-k="${k}"]`); i.value = S[k];
    const o = i.nextElementSibling; o.textContent = S[k] + o.textContent.replace(/^[\d.]+/, '');
  }
  $$('input[type=checkbox]').forEach(c => c.onchange = () => {
    S[c.dataset.k] = c.checked; save();
    if (c.dataset.k === 'autoAdapt') { Key.resetSpeed(); syncDash(); }
  });
  $$('.bind').forEach(b => b.onclick = () => {
    b.textContent = 'нажми клавишу…'; b.classList.add('wait');
    capture = code => {
      b.classList.remove('wait');
      if (code) { S.keys[b.dataset.key] = code; save(); }
      b.textContent = keyName(S.keys[b.dataset.key]);
    };
  });
  $('.test').onclick = () => Snd.play(S.lang === 'ru' ? 'МОРЗЕ' : 'PARIS');
}

/* ================= Справка ================= */
function Help() {
  app.innerHTML = `<div class="screen help">
    ${topbar('Как заниматься')}
    <div class="prose">
      <h3>Методика</h3>
      <p><b>Метод Коха.</b> Начинаешь с двух знаков, которые сразу звучат на рабочей скорости (~20 WPM). Новый знак добавляется, когда точность на уровне ≥ ${S.passPct}%. Так ты запоминаешь звучание знака целиком, а не считаешь точки и тире.</p>
      <p><b>Фарнсворт.</b> Сами знаки звучат быстро, а паузы между ними длиннее. С ростом навыка поднимай «Общую скорость» в настройках, пока она не сравняется со скоростью знаков.</p>
      <p><b>Подбор упражнений.</b> Пока знаков мало, даются группы букв. Как только из изученных букв складываются слова, появляются настоящие слова из частотного словаря. Новый знак и знаки, в которых ты ошибаешься, выпадают чаще.</p>
      <p><b>Подсказка</b> (кнопка «Азбука» или Tab) открывает таблицу. Слово, во время которого она была открыта, считается «с подсказкой». Если таких слов больше 20%, уровень не засчитывается.</p>
      <h3>Режимы</h3>
      <p><b>Передача</b> — видишь слово и передаёшь его ключом. Ошибку видно сразу, букву надо передать заново. В итогах: точность, скорость, время на знак, а для прямого ключа — качество ритма (соотношение тире/точка, идеал 3:1, и разброс длительностей).</p>
      <p><b>Приём</b> — четыре ступени: выбор из 4 вариантов → буквы → слова → скоростной режим. Прогресс приёма и передачи считается отдельно.</p>
      <p><b>Свободная передача</b> — песочница: видно, как декодер понимает твой ключ. Полезно, чтобы подобрать паузу конца буквы.</p>
      <h3>Управление на ПК</h3>
      <p>Прямой ключ — <kbd>${keyName(S.keys.straight)}</kbd>. Манипулятор / кнопки — <kbd>${keyName(S.keys.dot)}</kbd> точка, <kbd>${keyName(S.keys.dash)}</kbd> тире, <kbd>${keyName(S.keys.commit)}</kbd> — ввести букву (режим кнопок). <kbd>Tab</kbd> — подсказка, <kbd>Esc</kbd> — назад. В приёме <kbd>Пробел</kbd> — повторить. Для русского ответа можно не переключать раскладку.</p>
      <p>Настоящий ключ можно подключить через USB-мышь: припаять контакты ключа к её кнопкам. Кнопки на экране реагируют и на мышь.</p>
      <h3>iPhone</h3>
      <p>Открой сайт в Safari → «Поделиться» → «На экран Домой». Приложение будет работать как обычное и без интернета. Если нет звука — проверь переключатель беззвучного режима и громкость; звук включается после первого касания экрана.</p>
      <p>Совет: 15–20 минут в день лучше, чем час раз в неделю.</p>
    </div>
  </div>`;
  bindBack(() => show(Home));
}

/* ================= Старт ================= */
show(Home);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}

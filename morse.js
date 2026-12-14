// Таблицы Морзе, порядок изучения (метод Коха), тайминги.
const DIGITS = {
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.'
};

const MORSE = {
  en: Object.assign({
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
    J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
    S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '=': '-...-'
  }, DIGITS),
  ru: Object.assign({
    'А': '.-', 'Б': '-...', 'В': '.--', 'Г': '--.', 'Д': '-..', 'Е': '.', 'Ж': '...-', 'З': '--..',
    'И': '..', 'Й': '.---', 'К': '-.-', 'Л': '.-..', 'М': '--', 'Н': '-.', 'О': '---', 'П': '.--.',
    'Р': '.-.', 'С': '...', 'Т': '-', 'У': '..-', 'Ф': '..-.', 'Х': '....', 'Ц': '-.-.', 'Ч': '---.',
    'Ш': '----', 'Щ': '--.-', 'Ь': '-..-', 'Ы': '-.--', 'Э': '..-..', 'Ю': '..--', 'Я': '.-.-'
  }, DIGITS)
};

// Порядок изучения.
// EN — классический порядок Коха (как на LCWO).
// RU — по принципу Коха (сразу рабочая скорость, контрастные звуки), но с частыми буквами пораньше,
// чтобы как можно раньше появлялись настоящие слова.
const ORDER = {
  en: [...'KMURESNAPTLWI.JZ=FOY,VG5/Q92H38B?47C1D60X'],
  ru: [...'КМОЕТСНАРИЛВДУПЯГБЗЫЬЙЧХЖШЮЦЩЭФ1234567890']
};

const REV = {};
for (const L in MORSE) {
  REV[L] = {};
  for (const ch in MORSE[L]) REV[L][MORSE[L][ch]] = ch;
}

function norm(s) {
  return String(s).toUpperCase().replace(/Ё/g, 'Е').replace(/Ъ/g, 'Ь');
}

function decodeCode(L, code) {
  return REV[L][code] || null;
}

const WORDS = {};
for (const L in WORDS_RAW) {
  WORDS[L] = [...new Set(
    WORDS_RAW[L].split(/\s+/).map(norm).filter(w => w.length >= 2 && [...w].every(c => MORSE[L][c]))
  )];
}

// Тайминги в секундах. Фарнсворт по формуле ARRL: буквы звучат на charWpm,
// а паузы растянуты так, чтобы общая скорость была effWpm.
function timing(charWpm, effWpm) {
  const u = 1.2 / charWpm;
  let cg = 3 * u, wg = 7 * u;
  if (effWpm && effWpm < charWpm) {
    const ta = (60 * charWpm - 37.2 * effWpm) / (effWpm * charWpm);
    cg = 3 * ta / 19;
    wg = 7 * ta / 19;
  }
  return { u, cg, wg };
}

// Русская раскладка ЙЦУКЕН: позволяет отвечать, даже если включена латиница.
const LAT2RU = {};
(() => {
  const lat = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
  const ru = 'йцукенгшщзхъфывапролджэячсмитьбюё';
  for (let i = 0; i < lat.length; i++) LAT2RU[lat[i]] = ru[i];
})();
const CODE2RU = {
  KeyQ: 'Й', KeyW: 'Ц', KeyE: 'У', KeyR: 'К', KeyT: 'Е', KeyY: 'Н', KeyU: 'Г', KeyI: 'Ш', KeyO: 'Щ',
  KeyP: 'З', BracketLeft: 'Х', BracketRight: 'Ъ', KeyA: 'Ф', KeyS: 'Ы', KeyD: 'В', KeyF: 'А', KeyG: 'П',
  KeyH: 'Р', KeyJ: 'О', KeyK: 'Л', KeyL: 'Д', Semicolon: 'Ж', Quote: 'Э', KeyZ: 'Я', KeyX: 'Ч',
  KeyC: 'С', KeyV: 'М', KeyB: 'И', KeyN: 'Т', KeyM: 'Ь', Comma: 'Б', Period: 'Ю', Backquote: 'Ё'
};

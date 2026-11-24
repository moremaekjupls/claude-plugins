// Сборка редактируемой PPTX-версии презентации ClientCo.
// Слайды рисует pptxgenjs, анимации описываются в anim.json и вшиваются скриптом inject.py.
const pptxgen = require('pptxgenjs');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const IMG = path.join(__dirname, '..', 'img');
const OUT = path.join(__dirname, 'build');
fs.mkdirSync(OUT, { recursive: true });

const px = v => v / 120;           // сцена 1600x900 px -> 13.333x7.5 дюйма
const FONT = 'Arial';
const C = { bg: '0A0A0A', card: '171717', line: '262626', muted: 'A3A3A3', ink: 'FAFAFA', soft: 'D4D4D4', ember: 'E7000B', navy: '060C1C', dark2: '121212', hot: '1C1C1C', hotline: '525252' };

// ---------- иконки (Lucide) ----------
const ICONS = {
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  usercheck: '<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  window: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  key: '<path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  server: '<rect width="20" height="8" x="2" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 6h.01"/><path d="M6 18h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
};
async function icon(name, color, file) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" fill="none" stroke="#${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(OUT, file));
  return path.join(OUT, file);
}
async function planePng() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24"><g transform="rotate(45 12 12)"><path fill="#FAFAFA" d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(OUT, 'plane.png'));
  return path.join(OUT, 'plane.png');
}

// ---------- анимации ----------
const anim = {};            // slideIndex -> [effects]
let cur = 0;
const ef = (name, type, t, dur, extra = {}) => anim[cur].push(Object.assign({ name, type, t, dur }, extra));
const fl = (name, t, dur = 600) => ef(name, 'float', t, dur);
const fi = (name, t, dur = 500) => ef(name, 'fade', t, dur);
const fo = (name, t, dur = 400) => ef(name, 'fadeout', t, dur);
const wp = (name, t, dur = 700, dir = 'left') => ef(name, 'wipe', t, dur, { dir });
const flFast = (names, t0, step, dur = 550) => names.forEach((n, i) => fl(n, Math.round(t0 + i * step), dur));

// ---------- строительные блоки ----------
let pres, slide, uid = 0;
const nm = p => `${p}${++uid}`;
function rect(name, x, y, w, h, o = {}) {
  const radius = o.r === undefined ? 24 : o.r;
  slide.addShape(radius ? pres.ShapeType.roundRect : pres.ShapeType.rect, {
    x: px(x), y: px(y), w: px(w), h: px(h), rectRadius: px(radius),
    fill: o.fill === null ? { type: 'none' } : { color: o.fill || C.card, transparency: o.tr || 0 },
    line: o.line === undefined ? { color: C.line, width: 0.75 } : (o.line === null ? { type: 'none' } : { color: o.line, width: o.lw || 0.75, dashType: o.dash }),
    objectName: name,
  });
}
function oval(name, x, y, w, h, o = {}) {
  slide.addShape(pres.ShapeType.ellipse, {
    x: px(x), y: px(y), w: px(w), h: px(h),
    fill: o.fill ? { color: o.fill } : { type: 'none' },
    line: o.line ? { color: o.line, width: o.lw || 1.5, dashType: o.dash } : { type: 'none' }, objectName: name,
  });
}
function text(name, t, x, y, w, h, o = {}) {
  slide.addText(t, {
    x: px(x), y: px(y), w: px(w), h: px(h), fontFace: FONT, fontSize: o.size || 14, color: o.color || C.ink,
    bold: !!o.bold, align: o.align || 'left', valign: o.valign || 'top', margin: 0, isTextBox: true,
    charSpacing: o.cs, lineSpacingMultiple: o.ls, fit: 'none', objectName: name, paraSpaceAfter: o.psa,
  });
}
function img(name, file, x, y, w, h) {
  slide.addImage({ path: file, x: px(x), y: px(y), w: px(w), h: px(h), objectName: name });
}
function newSlide(bgFile, overlayTr, idx) {
  slide = pres.addSlide();
  cur = idx; anim[cur] = [];
  slide.background = { path: path.join(IMG, bgFile) };
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.navy, transparency: overlayTr }, line: { type: 'none' }, objectName: 'overlay' });
  text('footer', 'Платформа найма ClientCo', 80, 836, 500, 30, { size: 10, color: '8A8A8A', valign: 'middle' });
  slide.slideNumber = { x: 12.2, y: 6.95, w: 0.7, h: 0.3, fontFace: FONT, fontSize: 10, color: '8A8A8A', align: 'right' };
}
function title(t, x = 80, y = 84, w = 1200, h = 150, size = 36) {
  text('title', t, x, y, w, h, { size, bold: true, cs: -1, ls: 0.95 });
}

// ======================================================================
async function main() {
  pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = 'Платформа найма ClientCo';
  pres.author = 'Istiqbolli Kadrlar';

  const ic = {};
  for (const [n] of Object.entries(ICONS)) {
    ic[n + 'W'] = await icon(n, 'FAFAFA', `${n}-w.png`);
    ic[n + 'D'] = await icon(n, '0A0A0A', `${n}-d.png`);
    ic[n + 'G'] = await icon(n, 'A3A3A3', `${n}-g.png`);
  }
  const planeFile = await planePng();

  // ------------------------------------------------ 1. Титул
  newSlide('apron.jpg', 62, 0);
  // дуга
  {
    const x0 = 60, y0 = 740, bw = 1480, bh = 680, by0 = 120;
    const rel = (X, Y) => ({ x: px(X - x0), y: px(Y - by0) });
    const P0 = rel(60, 740), P1 = rel(600, 800), P2 = rel(1000, 640), P3 = rel(1540, 120);
    slide.addShape(pres.ShapeType.custGeom, {
      x: px(x0), y: px(by0), w: px(bw), h: px(bh), fill: { type: 'none' }, line: { color: C.ink, width: 2.25 }, objectName: 'arc',
      points: [
        { x: P0.x, y: P0.y, moveTo: true },
        { x: P3.x, y: P3.y, curve: { type: 'cubic', x1: P1.x, y1: P1.y, x2: P2.x, y2: P2.y } },
      ],
    });
  }
  oval('startPt', 51, 731, 18, 18, { fill: C.bg, line: C.ink, lw: 2 });
  oval('endPt', 1531, 111, 18, 18, { fill: C.bg, line: C.ink, lw: 2 });
  text('tas', 'TAS', 84, 706, 120, 24, { size: 10, color: C.muted });
  rect('badge1', 80, 176, 396, 42, { r: 21, fill: C.card });
  text('badge1t', 'Istiqbolli Kadrlar × ClientCo', 80, 176, 396, 42, { size: 12, bold: true, align: 'center', valign: 'middle' });
  ['Платформа найма', 'для аэропортов', 'Узбекистана'].forEach((l, i) => text('h1l' + i, l, 80, 250 + i * 100, 1050, 100, { size: 56, bold: true, cs: -2 }));
  text('lead1', 'Сайт вакансий, тест с прокторингом и HR-панель в одной системе.', 80, 570, 780, 90, { size: 18, color: C.soft });
  img('plane', planeFile, 60 - 34, 740 - 34, 68, 68);
  // анимации
  fi('badge1', 150); fi('badge1t', 150);
  fl('h1l0', 250, 800); fl('h1l1', 350, 800); fl('h1l2', 450, 800);
  fl('lead1', 900);
  wp('arc', 700, 2800); fi('startPt', 300); fi('tas', 300);
  fi('plane', 700, 300);
  ef('plane', 'motion', 700, 2800, { path: 'M 0 0 C 0.3375 0.0667 0.5875 -0.1111 0.925 -0.6889 E', accel: 40000, decel: 40000 });
  ef('plane', 'rot', 700, 2800, { by: -3000000 });
  fi('endPt', 3000, 400);

  // ------------------------------------------------ 2. Путь кандидата
  newSlide('terminal.jpg', 20, 1);
  title('Весь путь кандидата в одной системе');
  fl('title', 100);
  rect('railBase', 204, 509, 1192, 3, { r: 0, fill: C.line, line: null });
  rect('railFill', 204, 509, 1192, 3, { r: 0, fill: C.ink, line: null });
  oval('railDot', 197, 503, 14, 14, { fill: C.ink });
  wp('railBase', 300, 300); wp('railFill', 600, 2400);
  const steps = [
    ['Вакансия', 'Кандидат находит вакансию и откликается на сайте.', 'briefcase'],
    ['Тест', 'Камера, микрофон, взгляд и строгий режим.', 'camera'],
    ['Оценка', 'Знания и психологический портрет.', 'activity'],
    ['Рейтинг', 'Баллы по темам и общий рейтинг.', 'chart'],
    ['Решение', 'HR открывает досье и принимает решение.', 'usercheck'],
  ];
  steps.forEach(([t, d, ik], i) => {
    const x = 80 + i * 298, y = 345, tt = 600 + Math.round(2400 * i / 4);
    rect('card' + i, x, y, 248, 330);
    rect('hot' + i, x, y, 248, 330, { fill: C.hot, line: C.hotline });
    text('num' + i, '0' + (i + 1), x + 24, y + 22, 100, 24, { size: 10, color: '737373', bold: true });
    rect('ic' + i, x + 24, y + 58, 52, 52, { r: 18, fill: '262626', line: null });
    img('icg' + i, ic[ik + 'G'], x + 38, y + 72, 24, 24);
    rect('icw' + i, x + 24, y + 58, 52, 52, { r: 18, fill: C.ink, line: null });
    img('icd' + i, ic[ik + 'D'], x + 38, y + 72, 24, 24);
    text('st' + i, t, x + 24, y + 130, 200, 40, { size: 18, bold: true, cs: -0.5 });
    text('sd' + i, d, x + 24, y + 176, 200, 130, { size: 12, color: C.muted });
    ['card', 'num', 'ic', 'icg', 'st', 'sd'].forEach(n => fl(n + i, Math.max(150, tt - 300), 550));
    fi('hot' + i, tt + 50, 250); fi('icw' + i, tt + 50, 250); fi('icd' + i, tt + 50, 250);
  });
  ef('railDot', 'fade', 600, 200);
  ef('railDot', 'motion', 600, 2400, { path: 'M 0 0 L 0.745 0 E', accel: 0, decel: 0 });

  // ------------------------------------------------ 3. Сайт вакансий
  newSlide('runway.jpg', 28, 2);
  title('Сайт вакансий\nна трёх языках', 80, 170, 600, 150);
  fl('title', 100);
  ['Русский, узбекский латиницей и кириллицей', 'Вакансия сама задаёт, какие тесты пройдёт кандидат', 'Тексты вакансий HR вносит в панели'].forEach((t, i) => {
    const y = 380 + i * 92;
    img('chk' + i, ic.checkG, 80, y + 4, 24, 24);
    text('pt' + i, t, 120, y, 520, 70, { size: 15, color: C.soft });
    fl('chk' + i, 350 + i * 100); fl('pt' + i, 350 + i * 100);
  });
  rect('win', 720, 150, 800, 620);
  fl('win', 250, 700);
  [0, 1, 2].forEach(i => oval('wd' + i, 748 + i * 18, 178, 11, 11, { fill: '333333' }));
  rect('url', 820, 170, 420, 34, { r: 17, fill: C.bg, line: null });
  text('urlt', 'tia-careers.pages.dev', 836, 170, 400, 34, { size: 10, color: '8A8A8A', valign: 'middle' });
  rect('seg', 1300, 168, 188, 38, { r: 19, fill: C.bg, line: null });
  [['RU', 1306], ['UZ', 1364], ['ЎЗ', 1422]].forEach(([l, x], i) => text('segt' + i, l, x, 172, 56, 30, { size: 10, bold: true, color: C.muted, align: 'center', valign: 'middle' }));
  text('brand', 'ClientCo', 752, 232, 300, 30, { size: 14, bold: true });
  const L = {
    ru: { h: 'Вакансии', s: 'Поиск вакансии', b: 'Откликнуться', r: ['Оператор', 'Сотрудник офиса', 'Сотрудник сервиса', 'Специалист по безопасности', 'Инспектор перронного контроля'], seg: 0 },
    uz: { h: 'Vakansiyalar', s: 'Vakansiya qidirish', b: 'Ariza topshirish', r: ['Operator', 'Ofis xodimi', 'Xizmat xodimi', 'Xavfsizlik mutaxassisi', 'Perron nazorati inspektori'], seg: 1 },
    cy: { h: 'Вакансиялар', s: 'Вакансия қидириш', b: 'Ариза топшириш', r: ['Оператор', 'Офис ходими', 'Хизмат ходими', 'Хавфсизлик мутахассиси', 'Перрон назорати инспектори'], seg: 2 },
  };
  rect('search', 752, 336, 736, 44, { r: 18, fill: C.bg, line: null });
  rect('rowsel', 752, 396, 736, 64, { r: 14, fill: C.bg });
  rect('btn', 1306, 408, 166, 40, { r: 20, fill: C.ink, line: null });
  [1, 2, 3, 4].forEach(i => img('arrow' + i, ic.chevG, 1460, 396 + i * 66 + 22, 20, 20));
  const stateNames = ['ru'];
  stateNames.forEach((k, si) => {
    const d = L[k];
    const segX = [1306, 1364, 1422][d.seg];
    rect(`segon_${k}`, segX, 172, 56, 30, { r: 15, fill: C.ink, line: null });
    text(`segont_${k}`, ['RU', 'UZ', 'ЎЗ'][d.seg], segX, 172, 56, 30, { size: 10, bold: true, color: C.bg, align: 'center', valign: 'middle' });
    text(`h_${k}`, d.h, 752, 276, 700, 50, { size: 24, bold: true, cs: -1 });
    text(`s_${k}`, d.s, 770, 336, 600, 44, { size: 11, color: '7A7A7A', valign: 'middle' });
    text(`b_${k}`, d.b, 1306, 408, 166, 40, { size: 11, bold: true, color: C.bg, align: 'center', valign: 'middle' });
    d.r.forEach((r, i) => text(`r${i}_${k}`, r, 772, 396 + i * 66, 640, 64, { size: 13, bold: i === 0, valign: 'middle', color: i === 0 ? C.ink : C.soft }));
  });
  ['win', 'wd0', 'wd1', 'wd2', 'url', 'urlt', 'seg', 'segt0', 'segt1', 'segt2', 'brand', 'search', 'rowsel', 'btn', 'arrow1', 'arrow2', 'arrow3', 'arrow4'].forEach((n, i) => { if (n !== 'win') fl(n, 500 + i * 30, 500); });
  ['segon_ru', 'segont_ru', 'h_ru', 's_ru', 'b_ru', 'r0_ru', 'r1_ru', 'r2_ru', 'r3_ru', 'r4_ru'].forEach((n, i) => fl(n, 700 + i * 60, 500));

  // ------------------------------------------------ 4. Прокторинг
  newSlide('takeoff.jpg', 30, 3);
  title('Тест проходит\nпод прокторингом', 80, 150, 640, 150);
  fl('title', 100);
  [['camera', 'Камера', 'Виртуальные камеры и застывший кадр не проходят'], ['mic', 'Микрофон', 'Проверка уровня звука, виртуальные не проходят'], ['eye', 'Взгляд', 'Уход взгляда с экрана записывается'], ['window', 'Вкладка', 'Уход со страницы в строгом режиме завершает тест']].forEach(([ik, t, d], i) => {
    const y = 340 + i * 112;
    rect('chk' + i, 80, y, 640, 98, { r: 10 });
    rect('chki' + i, 100, y + 22, 54, 54, { r: 14, fill: '262626', line: null });
    img('chkim' + i, ic[ik + 'W'], 115, y + 37, 24, 24);
    text('chkt' + i, t, 174, y + 18, 520, 30, { size: 14, bold: true });
    text('chkd' + i, d, 174, y + 48, 520, 44, { size: 11, color: C.muted });
    ['chk', 'chki', 'chkim', 'chkt', 'chkd'].forEach(n => fl(n + i, 350 + i * 130));
  });
  rect('mon', 800, 150, 720, 640);
  fl('mon', 250, 700);
  rect('view', 824, 174, 672, 330, { r: 10, fill: C.bg });
  // уголки видоискателя: две линии на каждый
  const L2 = (name, x1, y1, x2, y2) => slide.addShape(pres.ShapeType.line, { x: px(Math.min(x1, x2)), y: px(Math.min(y1, y2)), w: px(Math.abs(x2 - x1)), h: px(Math.abs(y2 - y1)), line: { color: C.ink, width: 2.25 }, objectName: name });
  const vx = 848, vy = 198, vx2 = 1472, vy2 = 480;
  L2('c1a', vx, vy, vx + 44, vy); L2('c1b', vx, vy, vx, vy + 44);
  L2('c2a', vx2 - 44, vy, vx2, vy); L2('c2b', vx2, vy, vx2, vy + 44);
  L2('c3a', vx, vy2, vx + 44, vy2); L2('c3b', vx, vy2 - 44, vx, vy2);
  L2('c4a', vx2 - 44, vy2, vx2, vy2); L2('c4b', vx2, vy2 - 44, vx2, vy2);
  oval('tgt', 1086, 244, 150, 190, { line: '404040', lw: 1.5, dash: 'dash' });
  oval('liveDot', 912, 218, 9, 9, { fill: C.ink });
  text('liveT', 'LIVE', 928, 211, 100, 24, { size: 9, bold: true, valign: 'middle' });
  rect('scan', 848, 198, 624, 2, { r: 0, fill: C.ink, line: null, tr: 50 });
  const logs = [['09:41:02', 'Камера подключена', C.ink], ['09:41:04', 'Микрофон: уровень в норме', C.ink], ['09:47:31', 'Взгляд ушёл с экрана', C.ink], ['09:52:18', 'Вкладка скрыта, тест завершён', C.ember]];
  logs.forEach(([tm, msg, col], i) => {
    const y = 524 + i * 54;
    rect('log' + i, 824, y, 672, 44, { r: 6, fill: C.bg, line: null });
    slide.addText([{ text: tm + '   ', options: { color: col === C.ember ? C.ember : '737373' } }, { text: msg, options: { color: col === C.ember ? C.ember : C.soft } }], { x: px(842), y: px(y), w: px(640), h: px(44), fontFace: 'Courier New', fontSize: 11, margin: 0, valign: 'middle', isTextBox: true, objectName: 'logt' + i });
    fl('log' + i, 1400 + i * 550, 450); fl('logt' + i, 1400 + i * 550, 450);
  });
  text('cap4', 'Пример журнала событий в карточке кандидата', 824, 746, 672, 24, { size: 10, color: '8A8A8A' });
  ['view', 'c1a', 'c1b', 'c2a', 'c2b', 'c3a', 'c3b', 'c4a', 'c4b', 'tgt', 'liveDot', 'liveT'].forEach((n, i) => fi(n, 600 + i * 40, 500));
  fi('scan', 1100, 200); ef('scan', 'motion', 1100, 1800, { path: 'M 0 0 L 0 0.2911 E', accel: 40000, decel: 40000 }); fo('scan', 2900, 300);
  fi('cap4', 3500, 400);

  // ------------------------------------------------ 5. Комплексная оценка
  newSlide('takeoff.jpg', 28, 4);
  title('Восемь тестов подряд дают\nполную картину кандидата', 80, 84, 1300, 150);
  fl('title', 100);
  const tiles = [['История Узбекистана', 'Знания'], ['Английский язык', 'Знания'], ['Логика и анализ', 'Портрет'], ['Матрицы Равена', 'Портрет'], ['Стрессоустойчивость', 'Портрет'], ['Социально-коммуникативная адаптивность', 'Портрет'], ['Стили принятия решений', 'Портрет'], ['Эмоциональный интеллект', 'Портрет']];
  tiles.forEach(([t, b], i) => {
    const c = i % 4, r = Math.floor(i / 4);
    const x = 80 + c * 365, y = 300 + r * 210, w = 345, h = 190, tt = 700 + i * 330;
    rect('tile' + i, x, y, w, h);
    rect('thot' + i, x, y, w, h, { fill: C.hot, line: C.hotline });
    text('tn' + i, '0' + (i + 1), x + 22, y + 20, 80, 24, { size: 10, bold: true, color: '737373' });
    rect('tb' + i, x + w - 22 - 88, y + 16, 88, 28, { r: 14, fill: '262626', line: null });
    text('tbt' + i, b, x + w - 22 - 88, y + 16, 88, 28, { size: 9, bold: true, align: 'center', valign: 'middle' });
    text('tt' + i, t, x + 22, y + 70, w - 44, 80, { size: 14, bold: true, cs: -0.3 });
    rect('tbar' + i, x + 22, y + 168, w - 44, 4, { r: 2, fill: '262626', line: null });
    rect('tfill' + i, x + 22, y + 168, w - 44, 4, { r: 2, fill: C.ink, line: null });
    ['tile', 'tn', 'tb', 'tbt', 'tt', 'tbar'].forEach(n => fl(n + i, 400 + i * 70, 500));
    fi('thot' + i, tt, 250); wp('tfill' + i, tt, 420);
  });
  text('note5a', 'Знания: результат и PDF получает кандидат', 80, 742, 640, 30, { size: 13, color: C.muted });
  text('note5b', 'Портрет: психологическую часть видит только HR', 780, 742, 740, 30, { size: 13, color: C.muted });
  fl('note5a', 3500); fl('note5b', 3600);

  // ------------------------------------------------ 6. HR-панель
  newSlide('terminal.jpg', 20, 5);
  title('HR видит рейтинг и досье в одной панели');
  fl('title', 100);
  rect('app', 80, 210, 1440, 590);
  fl('app', 250, 700);
  rect('side', 92, 222, 208, 566, { r: 18, fill: C.dark2, line: null });
  text('logo6', 'ClientCo', 112, 242, 160, 30, { size: 13, bold: true });
  rect('sidesel', 104, 284, 184, 40, { r: 14, fill: '262626', line: null });
  ['Главная', 'Кандидаты', 'Вакансии', 'Анализ', 'Жалобы', 'Журнал'].forEach((t, i) => text('sit' + i, t, 124, 284 + i * 44, 160, 40, { size: 11, bold: i === 0, color: i === 0 ? C.ink : C.muted, valign: 'middle' }));
  text('rt', 'Рейтинг кандидатов', 332, 240, 500, 34, { size: 14, bold: true });
  rect('demo', 1000, 238, 132, 30, { r: 15, fill: '262626', line: null });
  text('demot', 'Демо-данные', 1000, 238, 132, 30, { size: 9, bold: true, align: 'center', valign: 'middle' });
  text('th0', 'КАНДИДАТ', 332, 298, 260, 26, { size: 9, color: '737373', bold: true, valign: 'middle' });
  text('th1', 'ЗНАНИЯ', 640, 298, 200, 26, { size: 9, color: '737373', bold: true, valign: 'middle' });
  text('th2', 'ЭТАП', 1010, 298, 100, 26, { size: 9, color: '737373', bold: true, valign: 'middle' });
  const rows = [['Кандидат 01, оператор', 86, 'Решение'], ['Кандидат 02, офис', 78, 'Интервью'], ['Кандидат 03, сервис', 71, 'Интервью'], ['Кандидат 04, безопасность', 64, 'Тест'], ['Кандидат 05, перрон', 59, 'Тест']];
  rows.forEach(([n, v, st], i) => {
    const y = 330 + i * 84;
    rect('rl' + i, 332, y + 70, 800, 1, { r: 0, fill: C.line, line: null });
    text('rn' + i, n, 332, y, 300, 70, { size: 12, valign: 'middle' });
    rect('rb' + i, 640, y + 31, 270, 9, { r: 4, fill: '262626', line: null });
    rect('rf' + i, 640, y + 31, 270 * v / 100, 9, { r: 4, fill: C.ink, line: null });
    text('rv' + i, v + '%', 924, y, 70, 70, { size: 12, valign: 'middle' });
    rect('rs' + i, 1010, y + 20, 112, 30, { r: 15, fill: '262626', line: null });
    text('rst' + i, st, 1010, y + 20, 112, 30, { size: 9, bold: true, align: 'center', valign: 'middle' });
    ['rl', 'rn', 'rb', 'rv', 'rs', 'rst'].forEach(k => fl(k + i, 700 + i * 90, 450));
    wp('rf' + i, 1000 + i * 90, 800);
  });
  rect('rp', 1160, 222, 348, 566, { r: 18, fill: C.dark2, line: null });
  text('rpt', 'Компетенции\nкандидата 01', 1184, 244, 300, 60, { size: 13, bold: true });
  [['Логика', 88], ['Стрессоустойчивость', 74], ['Адаптивность', 81], ['Английский', 69]].forEach(([n, v], i) => {
    const y = 340 + i * 100;
    text('cn' + i, n, 1184, y, 220, 26, { size: 11, color: C.soft });
    text('cv' + i, v + '%', 1404, y, 80, 26, { size: 11, color: C.soft, align: 'right' });
    rect('cb' + i, 1184, y + 38, 300, 9, { r: 4, fill: '262626', line: null });
    rect('cf' + i, 1184, y + 38, 300 * v / 100, 9, { r: 4, fill: C.ink, line: null });
    ['cn', 'cv', 'cb'].forEach(k => fl(k + i, 900 + i * 90, 450));
    wp('cf' + i, 1200 + i * 90, 800);
  });
  ['side', 'logo6', 'sidesel', 'rt', 'demo', 'demot', 'th0', 'th1', 'th2', 'rp', 'rpt'].forEach((n, i) => fl(n, 550 + i * 30, 450));
  ['sit0', 'sit1', 'sit2', 'sit3', 'sit4', 'sit5'].forEach((n, i) => fl(n, 600 + i * 50, 400));

  // ------------------------------------------------ 7. Контроль и безопасность
  newSlide('runway.jpg', 28, 6);
  title('Каждое действие записано,\nданные под защитой', 80, 84, 1200, 150);
  fl('title', 100);
  [['file', 'Журнал действий HR', 'Каждое действие в панели записывается с именем сотрудника.'], ['shield', 'Аудит безопасности', 'Найдено три дефекта, все исправлены и проверены автотестами.'], ['key', 'Ключ ответов на сервере', 'Верные ответы не уходят в браузер кандидата.'], ['server', 'Серверы заказчика', 'Платформу можно полностью перенести на свои серверы.']].forEach(([ik, t, d], i) => {
    const c = i % 2, r = Math.floor(i / 2), x = 80 + c * 728, y = 320 + r * 230, w = 712, h = 206;
    rect('fc' + i, x, y, w, h);
    rect('fci' + i, x + 32, y + 32, 64, 64, { r: 18, fill: '262626', line: null });
    img('fcim' + i, ic[ik + 'W'], x + 32 + 18, y + 32 + 18, 28, 28);
    text('fct' + i, t, x + 124, y + 32, w - 156, 40, { size: 18, bold: true, cs: -0.5 });
    text('fcd' + i, d, x + 124, y + 82, w - 156, 100, { size: 13, color: C.muted });
    ['fc', 'fci', 'fcim', 'fct', 'fcd'].forEach(n => fl(n + i, 400 + i * 180, 550));
  });

  // ------------------------------------------------ 8. Тарифы
  newSlide('takeoff.jpg', 30, 7);
  title('Три тарифа: от тестов\nдо полного центра оценки', 80, 84, 1200, 150);
  fl('title', 100);
  const plans = [
    ['Basic', false, ['Тесты знаний с прокторингом', 'HR-панель: кандидаты, вакансии, рейтинг', 'PDF-досье и выгрузка CSV', 'Видеогид на русском и узбекском']],
    ['Standard', false, ['Всё из Basic', 'Психологический портрет, 4 методики', 'Комплексная оценка до 8 тестов', 'Журнал действий HR и помощник ИИ в тесте']],
    ['Premium', true, ['Всё из Standard', 'Личный кабинет кандидата через ONEID', 'Перенос на серверы заказчика', 'Онлайн-центр оценки и оценка сотрудников', 'Интеграция с кадровой системой']],
  ];
  plans.forEach(([n, pro, items], i) => {
    const x = 80 + i * 488, y = 260, w = 464, h = 530;
    rect('pl' + i, x, y, w, h, { fill: pro ? C.ink : C.card, line: pro ? C.ink : C.line });
    text('pn' + i, n, x + 32, y + 30, 240, 44, { size: 22, bold: true, color: pro ? C.bg : C.ink, cs: -1 });
    if (pro) { rect('pbadge', x + 190, y + 36, 140, 30, { r: 15, fill: C.bg, line: null }); text('pbadget', 'Рекомендуем', x + 190, y + 36, 140, 30, { size: 9, bold: true, align: 'center', valign: 'middle' }); }
    text('pp' + i, 'По договору', x + 32, y + 78, 300, 26, { size: 11, color: pro ? '525252' : C.muted });
    rect('psep' + i, x + 32, y + 122, w - 64, 1, { r: 0, fill: pro ? 'E5E5E5' : C.line, line: null });
    items.forEach((t, k) => {
      const yy = y + 150 + k * 70;
      img(`pc${i}_${k}`, pro ? ic.checkD : ic.checkW, x + 32, yy + 3, 22, 22);
      text(`pi${i}_${k}`, t, x + 68, yy, w - 100, 64, { size: 13, color: pro ? '171717' : C.ink });
    });
    ['pl', 'pn', 'pp', 'psep'].forEach(k => fl(k + i, 400 + i * 150, 650));
    items.forEach((t, k) => { fl(`pc${i}_${k}`, 900 + i * 150 + k * 110, 400); fl(`pi${i}_${k}`, 900 + i * 150 + k * 110, 400); });
  });
  fi('pbadge', 1500, 350); fi('pbadget', 1500, 350);

  // ------------------------------------------------ 9. Филиалы
  newSlide('apron.jpg', 28, 8);
  title('Новые аэропорты подключаются\nбез новой платформы', 80, 150, 620, 200, 32);
  fl('title', 100);
  ['Подключение новых филиалов по одному договору', 'Свой бренд: логотип, домен, письма', 'Отчёты для руководства и доступ по API'].forEach((t, i) => {
    const y = 400 + i * 80;
    img('chk' + i, ic.checkG, 80, y + 4, 24, 24);
    text('pt' + i, t, 120, y, 540, 66, { size: 14, color: C.soft });
    fl('chk' + i, 450 + i * 100); fl('pt' + i, 450 + i * 100);
  });
  rect('board', 720, 190, 800, 440);
  fl('board', 250, 700);
  const codes = [['TAS', 'Ташкент'], ['SKD', 'Самарканд'], ['BHK', 'Бухара'], ['UGC', 'Ургенч'], ['NMA', 'Наманган'], ['FEG', 'Фергана'], ['NVI', 'Навои'], ['NCU', 'Нукус']];
  codes.forEach(([cd, city], i) => {
    const c = i % 4, r = Math.floor(i / 4), x = 748 + c * 188, y = 218 + r * 198, w = 172, h = 180;
    rect('cell' + i, x, y, w, h, { r: 10, fill: C.bg });
    [...cd].forEach((ch, k) => {
      const bx = x + 12 + k * 49, by = y + 24;
      rect(`fl${i}_${k}`, bx, by, 46, 78, { r: 6, fill: '1C1C1C', line: '2E2E2E' });
      text(`flt${i}_${k}`, ch, bx, by, 46, 78, { size: 28, bold: true, align: 'center', valign: 'middle' });
      rect(`fls${i}_${k}`, bx, by + 38, 46, 2, { r: 0, fill: C.bg, line: null });
      const t0 = 800 + i * 140 + k * 90;
      wp(`fl${i}_${k}`, t0, 350, 'up'); wp(`flt${i}_${k}`, t0 + 120, 300, 'up'); fi(`fls${i}_${k}`, t0 + 200, 100);
    });
    text('city' + i, city, x, y + 124, w, 30, { size: 11, color: C.muted, align: 'center', valign: 'middle' });
    fl('cell' + i, 500 + i * 60, 450); fi('city' + i, 1200 + i * 120, 400);
  });

  // ------------------------------------------------ 10. Финал
  newSlide('takeoff.jpg', 50, 9);
  rect('badge10', 80, 236, 172, 42, { r: 21, fill: C.ink, line: null });
  text('badge10t', 'Следующий шаг', 80, 236, 172, 42, { size: 12, bold: true, color: C.bg, align: 'center', valign: 'middle' });
  ['Пилот на реальных', 'вакансиях аэропорта'].forEach((l, i) => text('f' + i, l, 80, 310 + i * 100, 1100, 100, { size: 56, bold: true, cs: -2 }));
  text('lead10', 'Запускаем платформу на нескольких вакансиях и смотрим на результат вместе с HR.', 80, 530, 780, 90, { size: 18, color: C.soft });
  rect('who0', 80, 760, 200, 40, { r: 20, fill: C.card });
  text('who0t', 'Istiqbolli Kadrlar', 80, 760, 200, 40, { size: 11, bold: true, align: 'center', valign: 'middle' });
  rect('who1', 296, 760, 140, 40, { r: 20, fill: C.card });
  text('who1t', 'ClientCo', 296, 760, 140, 40, { size: 11, bold: true, align: 'center', valign: 'middle' });
  fl('badge10', 150); fl('badge10t', 150);
  fl('f0', 250, 800); fl('f1', 350, 800); fl('lead10', 800); ['who0', 'who0t', 'who1', 'who1t'].forEach(n => fl(n, 1000));

  await pres.writeFile({ fileName: path.join(OUT, 'raw.pptx') });
  fs.writeFileSync(path.join(OUT, 'anim.json'), JSON.stringify(anim, null, 1));
  console.log('ok');
}
main().catch(e => { console.error(e); process.exit(1); });

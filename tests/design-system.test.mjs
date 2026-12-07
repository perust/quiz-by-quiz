// 디자인 시스템 잠금 (docs/design-system.md).
//
// 화면을 하나씩 고치다 보면 «이 카드만 2px 더», «이 버튼만 하단 그림자»가 쌓여 다시 조잡해진다.
// 그래서 개별 화면이 아니라 시스템의 규칙 자체를 검사한다.
//   · 간격은 4px 미세 / 8px 기본 격자 토큰으로만
//   · 표면 높이는 세 단계, 테두리는 1px·2px 두 종류, 모서리·색·글꼴·움직임은 토큰으로만
//   · 본문·제목·숫자는 Pretendard, 짧은 표식과 긴 글의 크기 위계는 유지
//   · 상태는 색만이 아니라 모양·표식·높이로도 구분
//   · 아이콘은 하나의 24×24 픽셀 묶음에서만, 손가락 목표 44px, 안전 영역
//
// «세계 장식»(대기실 픽셀 가구·액자, 캐릭터 몸통과 몸짓)은 그림이라 이 규칙에서 뺀다.
// 그 목록은 아래 DECOR 하나뿐이다 — 장식 이름을 붙여 규칙을 피해 가지 못하게 좁게 둔다.
// 쓰지 않는 장식은 예외째 지운다 — 복셀 마을(.voxel-*·.iso-cube*)이 홈에서 사라진 뒤에도 300줄 가까이
// 남아 이 예외의 보호를 받았다 (U49). 아래 «DECOR» 테스트가 예외 규칙의 클래스가 실제로 쓰이는지 본다.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DESKTOP, MOBILE, NARROW,
  lengthOf, loadStyles, node, nodeFromHtml, resolveVars, shorthandParts, tokens, valueOf,
} from './css-cascade.mjs';

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const html = await source('index.html');
const files = {
  'css/style.css': await loadStyles(['css/style.css']),
  'css/voxel-theme.css': await loadStyles(['css/voxel-theme.css']),
};
const rules = await loadStyles(['css/style.css', 'css/voxel-theme.css']);
const root = tokens(rules, DESKTOP);

const DECOR = [
  /\.lounge__(?:chair|sofa|table|seat|portrait|furniture)/,
  /\.walker__(?:body|dot|shadow)/,
  /^\.walker--(?:sad|seated|walking|idle|hop)\b/,
  /^\.walker--remote/,
  /^\.sr-only$/,
];

const isDecor = (rule) => rule.selectors.every((selector) => DECOR.some((pattern) => pattern.test(selector)));
const isRoot = (rule) => rule.selectors.every((selector) => selector.trim() === ':root');

/** 장식과 토큰 정의를 뺀 모든 선언 */
function* componentDeclarations() {
  for (const [file, list] of Object.entries(files)) {
    for (const rule of list) {
      if (isRoot(rule) || isDecor(rule)) continue;
      for (const declaration of rule.declarations) {
        if (declaration.property.startsWith('--')) continue;
        yield { file, selector: rule.selectors.join(', '), media: rule.media.join(' and '), ...declaration };
      }
    }
  }
}

function px(value) {
  return Number.parseFloat(value);
}

// ── 토큰 ───────────────────────────────────────────────────────────

test('토큰: 간격은 4px 미세 / 8px 기본 격자 한 벌이다', () => {
  const scale = [...root].filter(([name]) => /^--space-\d+$/.test(name));
  assert.deepEqual(
    Object.fromEntries(scale),
    {
      '--space-1': '4px',
      '--space-2': '8px',
      '--space-3': '12px',
      '--space-4': '16px',
      '--space-5': '20px',
      '--space-6': '24px',
      '--space-8': '32px',
      '--space-10': '40px',
      '--space-12': '48px',
      '--space-16': '64px',
    },
  );
  for (const [name, value] of scale) {
    assert.equal(px(value) % 4, 0, `${name} 는 4px 격자 위에 있다`);
  }
  // 바깥 여백도 격자 토큰이고, 좁은 화면에서만 한 단계 줄어든다
  assert.equal(lengthOf(rules, 'var(--page-pad)', DESKTOP), 16);
  assert.equal(lengthOf(rules, 'var(--page-pad)', NARROW), 12);
});

test('토큰: 표면 높이는 세 단계, 테두리는 1px·2px 두 종류, 모서리는 정해진 단계뿐이다', () => {
  const elevations = [...root.keys()].filter((name) => name.startsWith('--elevation-')).sort();
  assert.deepEqual(elevations, ['--elevation-1', '--elevation-2', '--elevation-3']);

  const borders = [...root].filter(([name]) => /^--border-\d+$/.test(name));
  assert.deepEqual(Object.fromEntries(borders), { '--border-1': '1px', '--border-2': '2px' });

  const radii = Object.fromEntries([...root].filter(([name]) => name.startsWith('--radius-')));
  assert.deepEqual(radii, {
    '--radius-xs': '4px',
    '--radius-sm': '8px',
    '--radius-md': '12px',
    '--radius-lg': '16px',
    '--radius-xl': '24px',
    '--radius-full': '999px',
  });
});

test('토큰: 움직임은 100–180ms 의 짧은 피드백이고, 글자 크기는 12px 아래로 내려가지 않는다', () => {
  const durations = [...root].filter(([name]) => name.startsWith('--duration-'));
  assert.ok(durations.length >= 2);
  for (const [name, value] of durations) {
    const ms = value.endsWith('ms') ? px(value) : px(value) * 1000;
    assert.ok(ms >= 100 && ms <= 180, `${name} ${value} 는 100–180ms 안이어야 한다`);
  }

  const sizes = [...root].filter(([name]) => /^--text-(?:xs|sm|md|lg|xl|\dxl)$/.test(name));
  assert.ok(sizes.length >= 6);
  for (const [name, value] of sizes) {
    assert.ok(px(value) >= 12, `${name} ${value} 는 12px 이상이어야 한다`);
  }
});

test('DECOR: 토큰 규칙을 면제받는 장식 규칙은 화면이 실제로 쓰는 클래스만 그린다 (U49)', async () => {
  // 마크업(index.html)과 화면 코드(src/**/*.ts)에 그 클래스 이름이 있어야 한다. 화면이 지운 장식이
  // 예외 뒤에 숨어 남지 않게 한다 — 복셀 마을이 그랬다
  const { readdir } = await import('node:fs/promises');
  const sources = (await readdir(new URL('../src/', import.meta.url), { recursive: true }))
    .filter((name) => name.endsWith('.ts'));
  const used = [html, ...await Promise.all(sources.map((name) => source(`src/${name.replaceAll('\\', '/')}`)))].join('\n');
  const decorClasses = new Set();
  for (const list of Object.values(files)) {
    for (const rule of list) {
      if (!isDecor(rule)) continue;
      for (const selector of rule.selectors) {
        for (const match of selector.matchAll(/\.([\w-]+)/g)) decorClasses.add(match[1]);
      }
    }
  }
  assert.ok(decorClasses.size > 10, `장식 규칙을 충분히 모으지 못했다: ${[...decorClasses]}`);
  const unused = [...decorClasses].filter((name) => !used.includes(name));
  assert.deepEqual(unused, [], '쓰지 않는 장식 규칙은 DECOR 예외와 함께 지운다');
  // 그리고 DECOR 의 패턴마다 그것이 면제하는 규칙이 하나는 있다 — 빈 예외를 남기지 않는다
  for (const pattern of DECOR) {
    const covered = Object.values(files).some((list) => list.some((rule) => rule.selectors.some((selector) => pattern.test(selector))));
    assert.ok(covered, `${pattern} 가 면제할 규칙이 없다`);
  }
});

// ── 규칙 검사 (장식 밖의 모든 컴포넌트) ───────────────────────────────

const SPACING = /^(?:margin|padding|gap|row-gap|column-gap)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?$/;
const SPACING_TOKENS = /var\(--(?:space-\d+|page-pad|icon-tile|icon-(?:sm|md|lg)|tap|walk-(?:(?:stick|knob|confirm)-size|controls-(?:reserve|left-clearance|right-clearance))|(?:screen-)?walker-width|lounge-floor)(?:,\s*0px)?\)/g;

test('간격: margin·padding·gap 은 토큰이거나 4px 격자 위의 값이다', () => {
  const offenders = [];
  for (const declaration of componentDeclarations()) {
    if (!SPACING.test(declaration.property)) continue;
    const stripped = declaration.value
      .replace(SPACING_TOKENS, '0')
      .replace(/env\(safe-area-inset-(?:top|right|bottom|left)(?:,\s*0px)?\)/g, '0');
    if (/var\(/.test(stripped)) {
      offenders.push(`${declaration.selector} { ${declaration.property}: ${declaration.value} } — 간격 토큰이 아니다`);
      continue;
    }
    if (/\d(?:em|rem|%|vh|vw)\b/.test(stripped)) {
      offenders.push(`${declaration.selector} { ${declaration.property}: ${declaration.value} } — 격자 밖 단위`);
      continue;
    }
    for (const match of stripped.matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
      if (Number(match[1]) % 4 !== 0) {
        offenders.push(`${declaration.selector} { ${declaration.property}: ${declaration.value} } — ${match[0]} 는 4px 격자 밖`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test('표면: box-shadow 는 세 단계 높이 토큰과 정해진 표식만 쓴다 — 카드마다 굵은 하단 그림자를 두지 않는다', () => {
  const allowed = /^var\(--(?:elevation-[123]|press-edge|marker-mine)\)$/;
  const offenders = [];
  for (const declaration of componentDeclarations()) {
    if (declaration.property !== 'box-shadow') continue;
    if (declaration.value === 'none') continue;
    const layers = declaration.value.split(/,(?![^(]*\))/).map((layer) => layer.trim());
    if (!layers.every((layer) => allowed.test(layer))) {
      offenders.push(`${declaration.selector} { box-shadow: ${declaration.value} }`);
    }
  }
  assert.deepEqual(offenders, []);

  // 덮는 것(대화상자·피드백 시트)만 가장 높은 3단계에 있다
  for (const id of ['feedback']) {
    assert.equal(valueOf(rules, nodeFromHtml(html, id), 'box-shadow', MOBILE), 'var(--elevation-3)');
  }
  const dialog = node('div.dialog', node('div.dialog-backdrop#exit-dialog', node('body')));
  assert.equal(valueOf(rules, dialog, 'box-shadow', MOBILE), 'var(--elevation-3)');
  // 읽는 표면은 1단계, 가장자리에 떠 있는 상태 HUD는 2단계다.
  for (const descriptor of ['div.result-block', 'ol.ranking-list']) {
    const element = node(descriptor, node("section.screen.quiz--character[data-screen='quiz']", node('main.app', node('body'))));
    assert.equal(valueOf(rules, element, 'box-shadow', MOBILE), 'var(--elevation-1)', descriptor);
  }
  for (const descriptor of ['div.quiz-hud', 'h1.question', 'div.home-quests']) {
    const element = node(descriptor, node("section.screen.quiz--character[data-screen='quiz']", node('main.app', node('body'))));
    assert.equal(valueOf(rules, element, 'box-shadow', MOBILE), 'var(--elevation-2)', descriptor);
  }
});

test('테두리: 폭은 --border-1(1px) 과 --border-2(2px) 두 종류뿐이고 이중 테두리를 쓰지 않는다', () => {
  const offenders = [];
  for (const declaration of componentDeclarations()) {
    if (!/^border(?:-(?:top|right|bottom|left))?(?:-width)?$/.test(declaration.property)) continue;
    const widths = declaration.value.replace(/var\(--border-[12]\)/g, '').replace(/var\(--[a-z0-9-]+\)/g, '');
    if (/\d+(?:\.\d+)?px/.test(widths) && declaration.value !== '0') {
      offenders.push(`${declaration.selector} { ${declaration.property}: ${declaration.value} }`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('모서리·색·글꼴: 컴포넌트는 토큰만 쓴다', () => {
  const offenders = [];
  const colorProperties = /^(?:color|background(?:-color|-image)?|border(?:-(?:top|right|bottom|left))?(?:-color)?|outline(?:-color)?|box-shadow|fill|stroke|accent-color|caret-color)$/;
  for (const declaration of componentDeclarations()) {
    const where = `${declaration.selector} { ${declaration.property}: ${declaration.value} }`;
    if (declaration.property === 'border-radius') {
      const parts = shorthandParts(declaration.value);
      if (!parts.every((part) => /^(?:0|50%|var\(--radius-(?:xs|sm|md|lg|xl|full)\))$/.test(part))) offenders.push(where);
    }
    if (colorProperties.test(declaration.property)) {
      if (/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:white|black|red|blue|green|gray|grey)\b/i.test(declaration.value)) offenders.push(where);
      if (/var\(--(?:mist|violet|mint|coral|gold)-\d+\)/.test(declaration.value)) offenders.push(`${where} — 컴포넌트는 역할 색을 쓴다`);
    }
    if (declaration.property === 'font-family') {
      if (!/^(?:var\(--font-(?:text|display)\)|inherit)$/.test(declaration.value)) offenders.push(where);
    }
    if (declaration.property === 'font') {
      if (declaration.value !== 'inherit') offenders.push(where);
    }
    if (declaration.property === 'font-size') {
      if (!/^(?:var\(--text-(?:xs|sm|md|lg|xl|2xl|3xl|4xl|5xl)\)|inherit)$/.test(declaration.value)) offenders.push(where);
    }
    if (declaration.property === 'font-weight') {
      if (!/^(?:var\(--weight-(?:bold|heavy)\)|400|inherit)$/.test(declaration.value)) offenders.push(where);
    }
  }
  assert.deepEqual(offenders, []);
});

test('움직임: 화면 피드백은 duration 토큰만 쓰고 끝없이 깜빡이지 않으며, 움직임 줄이기 설정을 따른다', () => {
  const offenders = [];
  for (const declaration of componentDeclarations()) {
    // 움직임 줄이기 블록은 움직임을 끄는 스위치 자체다. 기기 설정과 앱 설정(U55) 둘 다
    if (declaration.media.includes('prefers-reduced-motion')) continue;
    if (declaration.selector.includes("html[data-motion='reduce']")) continue;
    if (/^transition(?:-duration)?$/.test(declaration.property) && declaration.value !== 'none') {
      const durations = declaration.value.replace(/var\(--duration-(?:fast|base|slow)\)/g, '');
      if (/\d(?:ms|s)\b/.test(durations)) offenders.push(`${declaration.selector} { ${declaration.property}: ${declaration.value} }`);
    }
    if (/^animation(?:-duration)?$/.test(declaration.property) && declaration.value !== 'none') {
      const durations = declaration.value.replace(/var\(--duration-(?:fast|base|slow)\)/g, '').replace(/var\(--ease-[a-z-]+\)/g, '');
      if (/\d(?:ms|s)\b|infinite/.test(durations)) offenders.push(`${declaration.selector} { ${declaration.property}: ${declaration.value} }`);
    }
  }
  assert.deepEqual(offenders, []);

  const reduced = { ...MOBILE, reducedMotion: true };
  const anything = node('div.choice.choice--correct', node('body'));
  for (const property of ['animation-duration', 'transition-duration']) {
    assert.match(valueOf(rules, anything, property, reduced) ?? '', /^0\.0+1ms$/, `움직임 줄이기에서는 ${property} 를 끈다`);
  }
  assert.equal(valueOf(rules, anything, 'animation-iteration-count', reduced), '1', '캐릭터의 제자리 뛰기도 한 번에 멈춘다');

  // 앱 안의 «움직임 줄이기»(html[data-motion='reduce'], U55)는 기기 설정을 모르는 사람에게 같은 결과를 준다
  const app = node('html', null);
  app.attrs['data-motion'] = 'reduce';
  const inApp = node('div.choice.choice--correct', node('body', app));
  const idleBody = node('span.walker__body', node('div.walker.walker--idle', node('body', app)));
  for (const property of ['animation-duration', 'transition-duration']) {
    assert.match(valueOf(rules, inApp, property, MOBILE) ?? '', /^0\.0+1ms$/, `앱 설정에서도 ${property} 를 끈다`);
  }
  assert.equal(valueOf(rules, idleBody, 'animation-iteration-count', MOBILE), '1', '앱 설정에서도 제자리 뛰기가 멈춘다');
  assert.equal(valueOf(rules, node('div.choice', node('body', node('html'))), 'animation-duration', MOBILE), null, '설정을 끄면 움직임이 돌아온다');
});

// ── 글꼴 위계 ──────────────────────────────────────────────────────

test('글꼴: Pretendard로 통일하되 짧은 표식과 긴 글의 위계·최소 크기를 유지한다', () => {
  const allowed = new Set([
    '.home-title',
    '.quiz-position',
    '.choice__key',
    '.arena-tile__number',
    '.result-score strong',
    '.result-grade',
    '.ranking-item__rank',
    '.online-final-ranking__place',
  ]);
  const display = [];
  for (const list of Object.values(files)) {
    for (const rule of list) {
      if (rule.declarations.some((d) => d.property === 'font-family' && d.value.includes('--font-display'))) {
        display.push(...rule.selectors);
      }
    }
  }
  assert.ok(display.length > 0);
  for (const selector of display) assert.ok(allowed.has(selector), `${selector} 에 짧은 표식 전용 토큰을 쓰지 않는다`);

  const body = node('body');
  assert.equal(valueOf(rules, body, 'font-family', MOBILE), 'var(--font-text)');
  const quiz = node("section.screen.quiz--character[data-screen='quiz']", node('main.app', body));
  const longText = [
    node('h1.question#question-text', quiz),
    node('span.choice__text', node('button.choice', node('li', node('ul.choices#choices', quiz)))),
    node('p.feedback__explanation#feedback-explanation', node('div', node('div.feedback#feedback', body))),
    node('p.review__question', node('li.review__item', node('ol.review#result-review', body))),
    node('p.dialog__body', node('div.dialog', node('div.dialog-backdrop', body))),
    node('button.button.button--primary#next-button', node('div.feedback#feedback', body)),
  ];
  for (const element of longText) {
    const family = valueOf(rules, element, 'font-family', MOBILE);
    assert.ok(family === null || family === 'var(--font-text)', `${element.classes.join('.')} 는 공통 본문 글꼴을 물려받는다: ${family}`);
  }
  // 질문·보기·해설은 16px 이상으로 읽힌다
  for (const [element, minimum] of [[longText[0], 18], [longText[1], 16], [longText[2], 16]]) {
    for (const env of [MOBILE, DESKTOP]) {
      const size = lengthOf(rules, valueOf(rules, element, 'font-size', env), env);
      assert.ok(size >= minimum, `${element.classes.join('.')} ${size}px < ${minimum}px`);
    }
  }
});

// ── 화면 위계 ──────────────────────────────────────────────────────

test('홈: 중앙의 게임·분야·보조 메뉴와 동등한 온라인·전체 도전 진입점이다', () => {
  const home = html.slice(html.indexOf('data-screen="home"'), html.indexOf('data-screen="quiz"'));
  const order = ["id=\"home-hub\"", "<header class=\"home-header\">", "class=\"home-quests\"", "class=\"home-primary-actions\"", "id=\"open-online\"", "id=\"start-all\"", "id=\"category-grid\"", "id=\"open-nickname\"", "<nav class=\"home-menu\""];
  order.reduce((previous, marker) => {
    const at = home.indexOf(marker);
    assert.ok(at > previous, `${marker} 의 순서가 어긋났다`);
    return at;
  }, -1);
  const quests = home.slice(home.indexOf('class="home-quests"'), home.indexOf('id="home-character"'));
  assert.match(quests, /id="open-online"[\s\S]*id="start-all"[\s\S]*id="category-grid"/, '다섯 분야와 두 주요 게임 진입점은 한 패널 안에 있다');

  const body = node('body', null, { has: ["[data-screen='home']:not([hidden])"] });
  const stage = node('div.home-stage#home-stage', node("section.screen[data-screen='home']", node('main.app', body)));
  const panel = node('div.home-quests', stage);
  const primaryActions = node('div.home-primary-actions', panel);
  const online = node('button.challenge-card.challenge-card--online#open-online', primaryActions);
  const startAll = node('button.challenge-card.challenge-card--all#start-all', primaryActions);
  const nickname = node('button.menu-card.menu-card--wide#open-nickname', node('div.home-player', stage));
  const nicknameLabel = node('span.menu-card__label', nickname);
  for (const env of [DESKTOP, MOBILE]) {
    assert.equal(valueOf(rules, startAll, 'background', env), 'var(--primary-action)', '전체 도전은 골드 주 행동이다');
    assert.equal(valueOf(rules, online, 'background', env), 'var(--accent)', '온라인은 브랜드 보라 주요 행동이다');
    assert.match(valueOf(rules, startAll, 'box-shadow', env), /var\(--press-edge\)/, '눌러 들어가는 두께가 있다');
    assert.equal(valueOf(rules, online, 'box-shadow', env), valueOf(rules, startAll, 'box-shadow', env), '두 주요 행동의 눌림 깊이는 같다');
    assert.equal(valueOf(rules, online, 'width', env), valueOf(rules, startAll, 'width', env), '두 주요 행동의 폭 계약은 같다');
    assert.equal(valueOf(rules, online, 'min-height', env), valueOf(rules, startAll, 'min-height', env), '두 주요 행동의 높이 계약은 같다');
    assert.equal(valueOf(rules, panel, 'background', env), 'var(--hud-bg)');
    assert.equal(valueOf(rules, nicknameLabel, 'color', env), 'var(--hud-text-muted)', '작은 닉네임 라벨은 어두운 HUD에서 읽힌다');
    assert.equal(
      valueOf(rules, node('button.challenge-card.challenge-card--online#open-online:focus-visible', primaryActions), 'outline-color', env),
      'var(--focus-on-hud)',
      '온라인의 키보드 초점은 어두운 dock과 구분된다',
    );
    assert.equal(
      valueOf(rules, node('button.challenge-card.challenge-card--online#open-online.is-standing', primaryActions), 'outline-color', env),
      'var(--focus-on-hud)',
      '온라인의 캐릭터 위치는 배경색 변화에만 기대지 않는다',
    );
    assert.equal(
      valueOf(rules, node('button.challenge-card.challenge-card--all#start-all.is-standing', primaryActions), 'color', env),
      'var(--on-accent)',
      '전체 도전도 캐릭터가 올라서면 보라 바탕에서 읽힌다',
    );
    const standingHoveredAll = node('button.challenge-card.challenge-card--all#start-all.is-standing:hover', primaryActions);
    assert.equal(valueOf(rules, standingHoveredAll, 'background', env), 'var(--accent-hover)', '전체 도전의 캐릭터 위치는 hover보다 우선한다');
    assert.equal(valueOf(rules, standingHoveredAll, 'color', env), 'var(--on-accent)', 'hover 중인 캐릭터 위치도 보라 바탕에서 읽힌다');

    // 분야 색은 아이콘 칸에만. 칸 자체는 모두 같은 중립 바탕이다 — 무지개 카드를 만들지 않는다
    const looks = new Set();
    for (const category of ['history', 'science', 'geography', 'general', 'art']) {
      const card = node(`button.category-card[data-category='${category}']`, node('div.category-grid#category-grid', panel));
      looks.add(`${valueOf(rules, card, 'background', env)} | ${valueOf(rules, card, 'border-color', env)}`);
      assert.equal(valueOf(rules, node('span.category-card__icon', card), 'background', env), 'var(--cat-soft)');
      assert.equal(valueOf(rules, card, '--cat-soft', env), `var(--cat-${category}-soft)`);
    }
    assert.equal(looks.size, 1, `분야 칸의 바탕과 테두리는 하나다: ${[...looks].join(' / ')}`);

    // 두 보조 바로가기는 중앙 콘텐츠를 미는 panel이 아니라 독립 edge HUD 슬롯이다.
    const dock = node('nav.home-menu', stage);
    assert.equal(valueOf(rules, dock, 'display', env), 'grid');
    assert.equal(valueOf(rules, node('button.menu-card#open-ranking', dock), 'background', env), 'var(--hud-bg)');
    assert.equal(valueOf(rules, node('header.home-header', stage), 'background', env), 'transparent');

    // 「오늘의 퀴즈」는 주요 진입점 묶음으로 옮겨도 보조 메뉴 때의 홈 HUD 조각 모양 그대로다 (흰 글자 · 어두운 바탕 · 안쪽 고리)
    const daily = node('button.menu-card.home-daily#open-daily', primaryActions);
    assert.equal(valueOf(rules, daily, 'background', env), 'var(--hud-bg)', '오늘의 퀴즈는 어두운 HUD 바탕이다');
    assert.equal(valueOf(rules, daily, 'color', env), 'var(--hud-text)');
    assert.equal(valueOf(rules, node('span.menu-card__name', node('span.menu-card__body', daily)), 'color', env), 'var(--hud-text)');
    assert.equal(valueOf(rules, node('span.menu-card__status#daily-status', node('span.menu-card__body', daily)), 'color', env), 'var(--hud-text-muted)');
    assert.equal(valueOf(rules, node('button.menu-card.home-daily#open-daily.is-standing', primaryActions), 'background', env), 'var(--hud-bg)', '올라서도 흰 글자가 읽힌다');
    assert.equal(valueOf(rules, node('button.menu-card.home-daily#open-daily:focus-visible', primaryActions), 'outline-color', env), 'var(--focus-on-hud)');
  }
  // 온라인 → 오늘의 퀴즈 → 전체 도전은 DOM 순서대로 한 열이다 — 두 열이면 전체 도전이 온라인 아래 홀로 남는다.
  // 짧은 가로(높이 480px 이하·폭 421px 이상)만 세 칸 한 줄이다 — 한 열이면 묶음 안 스크롤 밑에 전체 도전·분야가 숨었다
  assert.equal(valueOf(rules, primaryActions, 'grid-template-columns', DESKTOP), 'minmax(0, 1fr)');
  assert.equal(valueOf(rules, primaryActions, 'grid-template-columns', MOBILE), 'minmax(0, 1fr)');
  const mediumPortrait = { ...MOBILE, width: 440, height: 844 };
  const shortMedium = { ...MOBILE, width: 440, height: 400 };
  const fractionalMedium = { ...MOBILE, width: 440, height: 480.5 };
  const shortNarrow = { ...MOBILE, width: 400, height: 400 };
  assert.equal(valueOf(rules, primaryActions, 'grid-template-columns', mediumPortrait), 'minmax(0, 1fr)', '기록 pill이 있는 중간 폭 세로 화면은 한 열이다');
  assert.equal(valueOf(rules, primaryActions, 'grid-template-columns', shortMedium), 'repeat(3, minmax(0, 1fr))', '짧은 가로 화면은 세 칸 한 줄이다');
  assert.equal(valueOf(rules, primaryActions, 'grid-template-columns', fractionalMedium), 'minmax(0, 1fr)', '소수 viewport 높이에도 반응형 규칙 사이 빈틈이 없다');
  assert.equal(valueOf(rules, node('span.challenge-card__meta#start-all-meta', startAll), 'display', shortMedium), 'none', '짧고 좁은 화면은 보조 기록을 접는다');
  assert.equal(valueOf(rules, primaryActions, 'grid-template-columns', shortNarrow), 'minmax(0, 1fr)', '420px 이하 화면은 짧아도 한 열을 유지한다');
  assert.equal(valueOf(rules, node('span.challenge-card__meta#start-all-meta', startAll), 'display', shortNarrow), 'none', '420px 이하 짧은 화면도 기록 pill은 시각적으로 접는다');
  assert.equal(
    valueOf(rules, node('button.menu-card.menu-card--wide#open-nickname:hover', node('div.home-player', stage)), 'background', DESKTOP),
    'var(--hud-bg)',
    '닉네임은 마우스를 올려도 밝은 글자가 어두운 HUD 위에 남는다',
  );
  assert.equal(
    valueOf(rules, node('button.menu-card#open-ranking:hover', node('nav.home-menu', stage)), 'background', DESKTOP),
    'var(--hud-bg)',
    '랭킹과 캐릭터 HUD도 마우스를 올렸을 때 어두운 바탕을 유지한다',
  );

  // 앱 바는 main 뒤에 있어 z-index 없이 월드 위, modal 아래에 뜬다.
  assert.ok(html.indexOf('</main>') < html.indexOf('<div class="app-bar"'));
  assert.ok(html.indexOf('<div class="app-bar"') < html.indexOf('id="feedback"'));
  const appBar = node('div.app-bar', body);
  assert.equal(valueOf(rules, appBar, 'position', MOBILE), 'fixed');
  const shortLandscape = { ...MOBILE, width: 568, height: 320 };
  assert.equal(valueOf(rules, appBar, 'position', shortLandscape), 'fixed', '짧은 홈의 설정 HUD는 월드 가장자리에 남는다');
  assert.equal(
    valueOf(rules, node('div.app-bar', node('body')), 'position', shortLandscape),
    'absolute',
    '짧은 스크롤 화면의 설정 버튼은 아래 콘텐츠를 덮지 않고 문서와 함께 흐른다',
  );
  assert.equal(valueOf(rules, nickname, 'width', MOBILE), '100%');
});

test('홈: 창 점·이중 테두리 같은 가짜 장식이 없다', () => {
  for (const descriptor of ['button.menu-card::after', 'button.category-card::after', 'button.challenge-card::after', 'header.home-header::before', 'header.home-header::after']) {
    assert.equal(valueOf(rules, node(descriptor), 'content', DESKTOP), null, `${descriptor} 에 그려 넣은 장식이 없다`);
  }
});

test('결과: 점수 장면 → 요약 칩 셋 → 다시 하기(주 행동) → 보조 행동 순서이고 칩은 아이콘을 단다', () => {
  const result = html.slice(html.indexOf('data-screen="result"'), html.indexOf('data-screen="ranking"'));
  const items = [...result.matchAll(/<div class="result-stats__item" data-icon="([a-z-]+)">/g)].map((match) => match[1]);
  assert.deepEqual(items, ['check', 'target', 'clock']);
  assert.match(result, /class="button button--primary" id="result-retry"/);
  for (const id of ['result-room', 'result-ranking', 'result-home']) {
    assert.match(result, new RegExp(`class="button button--ghost" id="${id}"`));
  }
  assert.ok(result.indexOf('class="result-header"') < result.indexOf('class="result-stats"'));

  const actions = node('div.result-actions', node("section.screen[data-screen='result']", node('main.app', node('body'))));
  assert.equal(valueOf(rules, node('button.button.button--primary#result-retry', actions), 'flex-basis', MOBILE), '100%', '다시 하기는 한 줄을 다 쓴다');
  const chip = node("div.result-stats__item[data-icon='check']", node('dl.result-stats', node('section.screen')));
  assert.equal(valueOf(rules, chip, 'box-shadow', MOBILE), 'var(--elevation-1)', '칩 셋은 각자 표면이다 — 한 카드 안의 세 칸이 아니다');
  assert.equal(valueOf(rules, node('dl.result-stats', node('section.screen')), 'box-shadow', MOBILE), null);
});

test('표면: 세계 그림 위에 바로 놓이던 대화·매치 상태·결과 등급 글은 유리 표면이나 scrim 위에서 읽힌다', () => {
  // 실제 마크업의 조상 사슬로 본다 — 대기실 채팅은 section 의 직계 자식이라 받침이 없었다
  const waitingForm = nodeFromHtml(html, 'chat-form');
  const waitingLog = nodeFromHtml(html, 'chat-log');
  const waitingHint = node('p.chat__hint', waitingLog.parent);
  const status = nodeFromHtml(html, 'online-match-status');
  const onlineLog = nodeFromHtml(html, 'online-chat-log');
  const onlineChat = onlineLog.parent;
  assert.ok(onlineChat.classes.includes('online-quiz-chat'));

  for (const env of [MOBILE, DESKTOP, NARROW]) {
    for (const [label, element] of [['대기실 채팅칸', waitingForm], ['대기실 안내', waitingHint], ['대기실 로그', waitingLog], ['매치 상태', status], ['온라인 채팅', onlineChat]]) {
      assert.equal(valueOf(rules, element, 'background', env), 'var(--world-glass)', `${label}: 유리 표면`);
      assert.match(valueOf(rules, element, 'border', env) ?? '', /var\(--world-floor-line\)/, `${label}: 표면 선`);
    }
    // 대기실의 세 형제는 한 표면으로 이어진다: 위아래 모서리를 나눠 갖고 사이에 바깥 여백이 없다.
    // 최근 대화(로그)가 맨 위, 채팅칸이 맨 아래다 — 가장 새 줄이 칸 바로 위에 온다 (U39)
    assert.equal(valueOf(rules, waitingLog, 'border-radius', env), 'var(--radius-lg) var(--radius-lg) 0 0');
    assert.equal(valueOf(rules, waitingForm, 'border-radius', env), '0 0 var(--radius-lg) var(--radius-lg)');
    assert.equal(valueOf(rules, waitingHint, 'border-radius', env), null);
    for (const element of [waitingHint, waitingForm]) {
      assert.equal(lengthOf(rules, valueOf(rules, element, 'margin-top', env), env), 0, '이어진 표면 사이에 틈이 없다');
      assert.equal(valueOf(rules, element, 'border-top', env), '0');
    }
    assert.equal(valueOf(rules, waitingLog, 'border-bottom', env), '0');
    // 세계 방과의 틈은 맨 위의 로그가 진다(예전에는 맨 위였던 채팅칸이 졌다)
    assert.equal(lengthOf(rules, valueOf(rules, waitingLog, 'margin-top', env), env), 12);
    // 온라인 채팅 안의 칸·안내·로그는 제 바탕 없이 표면 하나를 나눠 쓴다
    assert.equal(valueOf(rules, onlineLog, 'background', env), null);
    assert.ok(lengthOf(rules, valueOf(rules, onlineChat, 'padding', env), env) > 0, '온라인 채팅 표면은 안쪽 여백을 가진다');
    assert.equal(lengthOf(rules, valueOf(rules, onlineLog, 'margin-top', env), env), 0, '표면 안 첫 줄(로그)은 안쪽 여백만큼만 띄운다');
    assert.equal(lengthOf(rules, valueOf(rules, nodeFromHtml(html, 'online-chat-form'), 'margin-top', env), env), 0, '채팅칸 위 틈은 로그·안내가 진다');
    assert.ok(valueOf(rules, status, 'padding', env), '매치 상태 줄은 안쪽 여백을 가진다');

    // 결과 점수 장면은 카드 대신 글자 뒤 방사형 scrim 위에 뜬다
    const gradeMessage = nodeFromHtml(html, 'result-grade-message');
    const header = gradeMessage.parent;
    assert.ok(header.classes.includes('result-header'));
    assert.match(valueOf(rules, header, 'background', env) ?? '', /^radial-gradient\(.*var\(--hud-bg-soft\).*transparent/);
    assert.equal(valueOf(rules, header, 'border', env), '0', '점수 장면은 카드가 아니다');
    assert.equal(valueOf(rules, header, 'text-shadow', env), 'var(--world-title-shadow)');
    for (const id of ['result-grade', 'result-grade-message']) {
      assert.equal(valueOf(rules, nodeFromHtml(html, id), 'color', env), 'var(--hud-text)', `#${id}`);
    }
    assert.equal(valueOf(rules, gradeMessage, 'font-weight', env), 'var(--weight-bold)');
  }
});

test('결과: 320px 요약 칩은 네 글자 라벨과 값을 위한 가로 공간을 남긴다', () => {
  const stats = node('dl.result-stats', node('section.screen'));
  const chip = node("div.result-stats__item[data-icon='clock']", stats);
  assert.equal(valueOf(rules, chip, 'grid-template-columns', NARROW), 'var(--icon-sm) minmax(0, 1fr)');
  assert.equal(valueOf(rules, chip, 'padding', NARROW), 'var(--space-2) var(--space-1)');
  assert.equal(valueOf(rules, node('dd', chip), 'font-size', NARROW), 'var(--text-sm)');
});

test('주 행동 색: 골드 채움은 새 판을 여는 행동에만, 그 밖의 주 행동은 보라 채움이다 (U48)', () => {
  // 골드(--primary-action*)를 칠하는 자리는 홈 「전체 도전」 카드와 결과 화면들의 행동 줄 주 행동뿐이다
  const goldSpots = [];
  for (const list of Object.values(files)) {
    for (const rule of list) {
      if (isRoot(rule) || isDecor(rule)) continue;
      const gold = rule.declarations.some((d) => /^background(?:-color)?$/.test(d.property) && /var\(--primary-action(?:-hover)?\)/.test(d.value));
      if (gold) goldSpots.push(...rule.selectors);
    }
  }
  assert.ok(goldSpots.length >= 4, `골드 규칙을 찾지 못했다: ${goldSpots}`);
  const allowed = (selector) => (/\.challenge-card(?![\w-])/.test(selector) && !/challenge-card--online/.test(selector))
    || /^\[data-screen='(?:result|online-result)'\] \.result-actions \.button--primary(?::|$)/.test(selector);
  assert.deepEqual(goldSpots.filter((selector) => !allowed(selector)), [], '새 판을 여는 행동 밖에 골드 채움이 있다');

  const withState = (element, ...states) => ({ ...element, states: [...element.states, ...states] });
  // 결과 화면들의 행동 줄 주 행동을 마크업에서 찾는다 (로컬 「다시 하기」, 온라인 결과의 다음 판 행동)
  const resultPrimaries = ['result', 'online-result'].flatMap((screen) => {
    const start = html.indexOf(`data-screen="${screen}"`);
    const section = html.slice(start, html.indexOf('<section', start));
    const from = section.indexOf('class="result-actions"');
    const actions = section.slice(from, section.indexOf('</div>', from));
    return [...actions.matchAll(/class="button button--primary[^"]*" id="([\w-]+)"/g)].map((match) => match[1]);
  });
  assert.ok(resultPrimaries.includes('result-retry') && resultPrimaries.length >= 2, `결과 행동 줄 주 행동: ${resultPrimaries}`);
  for (const env of [DESKTOP, MOBILE, NARROW]) {
    // 새 판을 여는 행동: 골드 채움 + 진한 글자
    for (const id of resultPrimaries) {
      const button = nodeFromHtml(html, id);
      assert.equal(valueOf(rules, button, 'background', env), 'var(--primary-action)', `#${id}`);
      assert.equal(valueOf(rules, button, 'color', env), 'var(--on-primary-action)', `#${id}`);
      assert.match(valueOf(rules, button, 'box-shadow', env), /var\(--press-edge\)/, `#${id} 두께`);
      // 버튼 표의 눌림·꺼짐이 골드에도 있다 — 30절이 덮어 한때 눌러도 색이 그대로였고 꺼져도 채워져 있었다
      assert.equal(valueOf(rules, withState(button, 'active'), 'background', env), 'var(--primary-action-hover)', `#${id}:active`);
      assert.equal(valueOf(rules, withState(button, 'active'), 'box-shadow', env), 'none', `#${id}:active`);
      assert.equal(valueOf(rules, withState(button, 'disabled'), 'background', env), 'var(--surface-subtle)', `#${id}:disabled`);
      assert.equal(valueOf(rules, withState(button, 'disabled'), 'color', env), 'var(--text-disabled)', `#${id}:disabled`);
    }
    const startAll = nodeFromHtml(html, 'start-all');
    assert.equal(valueOf(rules, startAll, 'background', env), 'var(--primary-action)');
    assert.equal(valueOf(rules, startAll, 'color', env), 'var(--on-primary-action)');

    // 온라인 진입과 판·방 안의 진행, 폼·대화상자 확정: 보라 채움 + 흰 글자
    for (const id of ['next-button', 'waiting-start', 'create-submit', 'join-submit', 'room-empty-action', 'register-button', 'ranking-empty-start', 'help-close', 'settings-close']) {
      const button = nodeFromHtml(html, id);
      assert.equal(valueOf(rules, button, 'background', env), 'var(--accent)', `#${id} 는 보라 주 행동이다`);
      assert.equal(valueOf(rules, button, 'color', env), 'var(--on-accent)', `#${id}`);
    }
    assert.equal(valueOf(rules, nodeFromHtml(html, 'open-online'), 'background', env), 'var(--accent)', '온라인 진입');
    assert.equal(valueOf(rules, nodeFromHtml(html, 'walk-confirm'), 'background', env), 'var(--accent)', '손가락 「선택」');
  }
  // 마우스를 올리면 진한 골드다
  for (const id of resultPrimaries) {
    assert.equal(valueOf(rules, withState(nodeFromHtml(html, id), 'hover'), 'background', DESKTOP), 'var(--primary-action-hover)', `#${id}:hover`);
  }
  assert.equal(valueOf(rules, withState(nodeFromHtml(html, 'next-button'), 'hover'), 'background', DESKTOP), 'var(--accent-hover)');
});

test('월드 배경은 문서가 아니라 화면 크기로 맞춰 위에 붙이고, 흐림은 HUD 조각과 바닥 유리에만 둔다 (U50)', () => {
  const homeBody = node('body', null, { has: ["[data-screen='home']:not([hidden])"] });
  for (const [env, art] of [[MOBILE, 'mobile'], [NARROW, 'mobile'], [DESKTOP, 'desktop'], [{ ...MOBILE, width: 844, height: 390 }, 'desktop']]) {
    const ratio = art === 'desktop' ? '1672 / 941' : '941 / 1672';
    for (const body of [node('body'), homeBody]) {
      const at = `${env.width}×${env.height} ${body.has.length ? '홈' : '읽기 화면'}`;
      assert.match(valueOf(rules, body, 'background-image', env), new RegExp(`var\\(--world-art-${art}\\)`), at);
      // cover 는 캔버스로 퍼진 body 배경에서 문서 전체 높이를 덮어, 긴 화면일수록 그림이 확대됐다
      assert.equal(valueOf(rules, body, 'background-size', env), `100% 100%, max(100vw, calc(100lvh * ${ratio})) auto`, at);
      assert.equal(valueOf(rules, body, 'background-position', env), 'center top', at);
      assert.equal(valueOf(rules, body, 'background-repeat', env), 'no-repeat', at);
      assert.equal(valueOf(rules, body, 'background-attachment', env), 'fixed', at);
      assert.equal(valueOf(rules, body, 'background-color', env), 'var(--world-sky-2)', `${at}: 그림 아래는 하늘색으로 잇는다`);
    }
  }
  // lvh 를 모르는 브라우저를 위한 vh 대체 선언이 같은 규칙에서 먼저 온다
  for (const rule of files['css/voxel-theme.css']) {
    const sizes = rule.declarations.filter((d) => d.property === 'background-size').map((d) => d.value);
    if (!sizes.some((value) => value.includes('lvh'))) continue;
    assert.equal(sizes.length, 2, rule.selectors.join(', '));
    assert.equal(sizes[0], sizes[1].replace('100lvh', '100vh'), rule.selectors.join(', '));
  }
  for (const list of Object.values(files)) {
    for (const rule of list) {
      for (const d of rule.declarations) {
        if (/^background(?:-size)?$/.test(d.property) && rule.selectors.some((s) => /^body\b/.test(s))) {
          assert.doesNotMatch(d.value, /\bcover\b/, `${rule.selectors.join(', ')} 는 cover 로 문서를 덮지 않는다`);
        }
      }
    }
  }

  // 흐림은 어두운 HUD 조각과 월드가 그대로 비치는 22% 바닥 유리에만 남는다. 90% 유리 표면은
  // 아래 그림이 거의 비치지 않아 흐림이 보이지 않는데, 화면마다 여러 장이 겹쳐 스크롤을 무겁게 했다
  const quiz = node("section.screen.quiz--character[data-screen='quiz']", node('main.app', node('body')));
  const ranking = node("section.screen[data-screen='ranking']", node('main.app', node('body')));
  const reading = [
    ['질문', node('h1.question#question-text', quiz)],
    ['보기', node('button.choice', node('li', node('ul.choices#choices', quiz)))],
    ['피드백', nodeFromHtml(html, 'feedback')],
    ['요약 칩', nodeFromHtml(html, 'result-correct').parent],
    ['결과 블록', nodeFromHtml(html, 'register-form').parent],
    ['결과 저장 안내', nodeFromHtml(html, 'register-scope')],
    ['랭킹 안내', node('p.ranking-scope', ranking)],
    ['랭킹 탭', nodeFromHtml(html, 'ranking-tabs')],
    ['랭킹 목록', nodeFromHtml(html, 'ranking-list')],
    ['빈 랭킹', nodeFromHtml(html, 'ranking-empty')],
    // 빈 상태를 본떠 만든 패널이 옛 흐림까지 옮겨 왔다 (layout-03) — 새 읽는 표면은 여기 더한다
    ['기록 내보내기', nodeFromHtml(html, 'ranking-export')],
    ['로비 안내', nodeFromHtml(html, 'online-note')],
    ['방 목록', nodeFromHtml(html, 'room-browser')],
    ['코드 참가', nodeFromHtml(html, 'private-join-block')],
    ['대기실 설정 칸', nodeFromHtml(html, 'setting-category')],
    ['온라인 최종 요약', nodeFromHtml(html, 'online-final-summary')],
    ['온라인 최종 순위', nodeFromHtml(html, 'online-final-ranking')],
  ];
  const hud = [
    ['설정 버튼', nodeFromHtml(html, 'open-settings')],
    ['홈 dock', nodeFromHtml(html, 'home-quests')],
    ['닉네임 HUD', nodeFromHtml(html, 'open-nickname')],
    ['퀴즈 HUD', node('div.quiz-hud', quiz)],
    ['랭킹 머리말', node('header.ranking-header', ranking)],
    ['로비 동작 바', node('nav.online-actions', node("section.screen[data-screen='online']", node('main.app', node('body'))))],
  ];
  for (const env of [MOBILE, DESKTOP]) {
    for (const [label, element] of reading) {
      const blur = valueOf(rules, element, 'backdrop-filter', env);
      assert.ok(blur === null || blur === 'none', `${env.width}px ${label}: 읽는 표면에 흐림이 없다 (${blur})`);
    }
    for (const [label, element] of hud) {
      assert.match(valueOf(rules, element, 'backdrop-filter', env) ?? '', /^blur\(/, `${env.width}px ${label}: HUD 조각은 흐림을 남긴다`);
    }
    assert.match(valueOf(rules, nodeFromHtml(html, 'arena-tiles'), 'backdrop-filter', env) ?? '', /^blur\(2px\)$/, '무대 바닥 유리');
  }
});

test('글자 크기: 판정 알약과 로비 동작 이름은 폭 420px 이하에서만 12px 이고 그보다 넓으면 14px 다 (U53)', () => {
  const quiz = node("section.screen.quiz--character[data-screen='quiz']", node('main.app', node('body')));
  const mark = (layout) => node('span.choice__mark', node('button.choice.choice--correct:disabled', node('li', node(`ul.choices#choices[data-layout='${layout}']`, quiz))));
  const bar = node('nav.online-actions', node("section.screen[data-screen='online']", node('main.app', node('body'))));
  const card = node('button.online-action-card#open-public-rooms', bar);
  const label = node('strong', node('span.online-action-card__body', card));
  const glyph = node('span.online-action-card__icon::before', card);
  const px = (element, env) => lengthOf(rules, valueOf(rules, element, 'font-size', env), env);

  const wide = [DESKTOP, { ...MOBILE, width: 421 }, { ...MOBILE, width: 500 }, { ...MOBILE, width: 599 }, { ...MOBILE, width: 844, height: 390 }, { ...MOBILE, width: 600, height: 360 }];
  const narrow = [MOBILE, NARROW, { ...MOBILE, width: 420 }, { ...MOBILE, width: 420, height: 400 }];
  for (const env of wide) {
    const at = `${env.width}×${env.height}`;
    assert.equal(px(mark('grid'), env), 14, `${at} 2×2 판정 알약`);
    assert.equal(px(mark('list'), env), 14, `${at} 한 줄 판정 알약`);
    assert.equal(px(label, env), 14, `${at} 로비 동작 이름`);
  }
  for (const env of narrow) {
    const at = `${env.width}×${env.height}`;
    assert.equal(px(mark('list'), env), 12, `${at} 한 줄 판정 알약`);
    assert.equal(px(label, env), 12, `${at} 로비 동작 이름`);
  }
  // 높이만 짧은 가로 화면도 동작 바는 짧은 배치(작은 아이콘·한 줄 이름)를 그대로 쓴다
  const shortLandscape = { ...MOBILE, width: 844, height: 390 };
  assert.equal(valueOf(rules, glyph, 'width', shortLandscape), 'var(--icon-sm)');
  assert.equal(valueOf(rules, label, 'white-space', shortLandscape), 'nowrap');
});

// ── 상태 언어 ───────────────────────────────────────────────────────

test('상태: 보기의 정답·오답·제출 대기·캐릭터 위치는 색만이 아니라 표식과 모양으로도 다르다', () => {
  const list = node('ul.choices', node("section.screen.quiz--character[data-screen='quiz']", node('main.app', node('body'))));
  const choice = (descriptor) => node(descriptor, node('li', list));
  const markOf = (state) => node('span.choice__mark', choice(`button.choice.${state}:disabled`));

  assert.equal(valueOf(rules, markOf('choice--correct'), '--icon', MOBILE), 'var(--i-check)');
  assert.equal(valueOf(rules, markOf('choice--wrong'), '--icon', MOBILE), 'var(--i-cross)');
  assert.equal(valueOf(rules, markOf('choice--submitted'), '--icon', MOBILE), 'var(--i-hourglass)');
  assert.equal(valueOf(rules, choice('button.choice.choice--submitted:disabled'), 'border-style', MOBILE), 'dashed', '제출 대기는 점선 테두리다');
  assert.equal(valueOf(rules, node('span.choice__mark::before', choice('button.choice.choice--correct:disabled')), 'content', MOBILE), "''");

  // 캐릭터 위치는 번호 칸까지 채워 «불이 켜진» 모양이 된다
  const key = (descriptor) => node('span.choice__key', choice(descriptor));
  assert.equal(valueOf(rules, key('button.choice.is-standing'), 'background', MOBILE), 'var(--accent)');
  assert.equal(valueOf(rules, key('button.choice[data-arena-target]'), 'background', MOBILE), 'var(--accent)');
  assert.equal(valueOf(rules, key('button.choice'), 'background', MOBILE), 'var(--surface-subtle)');

  // 바닥 칸의 ✓ ✗ 도 같은 아이콘이다
  const tile = (state) => node('span.arena-tile__mark', node(`div.arena-tile.${state}`, node('div.arena__grid', node('div.arena'))));
  assert.equal(valueOf(rules, tile('arena-tile--correct'), '--icon', MOBILE), 'var(--i-check)');
  assert.equal(valueOf(rules, tile('arena-tile--wrong'), '--icon', MOBILE), 'var(--i-cross)');

  // 남은 5초는 아이콘 모양·글자·막대·HUD 선이 함께 바뀐다 (FR-3.9). 두 퀴즈 화면은 모두
  // quiz--character 라 그 맥락의 HUD 규칙이 경고 색을 덮었다 — 실제 화면 사슬에서 최종값을 본다
  for (const screen of ["section.screen.quiz--character[data-screen='quiz']", "section.screen.online-quiz.quiz--character[data-screen='online-quiz']"]) {
    for (const env of [MOBILE, DESKTOP]) {
      const hud = (warning) => node('div.quiz-hud', node(screen, node('main.app', node('body'))), { has: warning ? ['.timer--warning'] : [] });
      const timer = (warning) => node(`div.timer${warning ? '.timer--warning' : ''}`, hud(warning));
      const label = (warning) => node('p.timer__label', timer(warning));
      const icon = (warning) => node('span.timer__icon', label(warning));
      const fill = (warning) => node('div.timer__fill', node('div.timer__track', timer(warning)));

      assert.match(valueOf(rules, icon(false), '-webkit-mask', env) ?? '', /var\(--i-clock\)/);
      assert.equal(valueOf(rules, icon(true), 'mask-image', env), 'var(--i-alert)');
      assert.equal(valueOf(rules, label(false), 'color', env), 'var(--hud-text)');
      assert.equal(valueOf(rules, label(true), 'color', env), 'var(--hud-warning)', `${screen}: 경고 글자 색`);
      assert.equal(valueOf(rules, fill(false), 'background', env), 'var(--gold-soft)');
      assert.equal(valueOf(rules, fill(true), 'background', env), 'var(--hud-warning)', `${screen}: 경고 막대 색`);
      assert.equal(valueOf(rules, hud(false), 'border-color', env), 'var(--hud-line)');
      assert.equal(valueOf(rules, hud(true), 'border-color', env), 'var(--hud-warning)', `${screen}: 경고 HUD 선`);
      // 아이콘은 글자색을 따라 그린다 — 색이 바뀐 글자와 같은 코랄로 보인다
      assert.equal(valueOf(rules, icon(true), 'background-color', env), 'currentColor');
      // 끝없이 깜빡이지 않는다
      assert.equal(valueOf(rules, timer(true), 'animation', env), null);
      assert.equal(valueOf(rules, label(true), 'animation', env), null);
    }
  }
});

test('상태: 버튼은 쉬는·눌림·꺼짐이 높이와 채움으로 구분되고, 걸어서 올라선 표시는 초점 고리와 같다', () => {
  const primary = (state = '') => node(`button.button.button--primary${state}`, node('div.dialog__actions'));
  assert.match(valueOf(rules, primary(), 'box-shadow', MOBILE), /var\(--press-edge\)/);
  assert.equal(valueOf(rules, primary(':active'), 'box-shadow', MOBILE), 'none');
  assert.equal(valueOf(rules, primary(':active'), 'translate', MOBILE), '0 2px');
  assert.equal(valueOf(rules, primary(':disabled'), 'box-shadow', MOBILE), 'none');
  assert.equal(valueOf(rules, primary(':disabled'), 'background', MOBILE), 'var(--surface-subtle)');
  assert.equal(valueOf(rules, primary(':disabled'), 'color', MOBILE), 'var(--text-disabled)');

  const focusRing = valueOf(rules, node('button.button:focus-visible'), 'outline', DESKTOP);
  assert.equal(focusRing, 'var(--focus-width) solid var(--focus)');
  for (const descriptor of ['button.button.is-standing', 'button.menu-card.is-standing', 'button.setting-card.is-standing', 'button.character-card.is-standing', 'input.room-form__input.is-standing']) {
    assert.equal(valueOf(rules, node(descriptor), 'outline', MOBILE), focusRing, descriptor);
  }

  // 고른 탭은 흰 표면으로 들려 있다 — 색만이 아니라 높이로
  const tabs = node('div.ranking-tabs#ranking-tabs');
  assert.equal(valueOf(rules, node('button.ranking-tab.ranking-tab--active', tabs), 'box-shadow', MOBILE), 'var(--elevation-1)');
  assert.equal(valueOf(rules, node('button.ranking-tab', tabs), 'box-shadow', MOBILE), null);

  // 온라인·랭킹 워커는 머리말 오른쪽 아래에 쉬므로, 본문을 덮지 않는 전용 주차 폭을 둔다
  const ranking = node("section.screen[data-screen='ranking']", node('main.app', node('body')));
  assert.equal(root.get('--walker-width'), '34px');
  assert.equal(root.get('--walker-height'), '42px');
  assert.equal(root.get('--screen-walker-width'), '40px');
  assert.equal(root.get('--screen-walker-height'), '48px');
  assert.equal(valueOf(rules, node('div.walker.walker--home'), 'width', MOBILE), 'var(--screen-walker-width)');
  assert.equal(valueOf(rules, node('div.walker.walker--home'), 'height', MOBILE), 'var(--screen-walker-height)');
  assert.equal(
    valueOf(rules, node('p.ranking-scope', ranking), 'padding-inline-end', MOBILE),
    'calc(var(--screen-walker-width) + var(--space-5))',
  );
  assert.equal(
    valueOf(rules, node('p.online-note#online-note'), 'padding-inline-end', MOBILE),
    'calc(var(--screen-walker-width) + var(--space-5))',
  );

  // 고른 캐릭터·준비 완료·대기실 준비판은 ✓ 표식을 함께 단다
  assert.match(valueOf(rules, node('button.character-card.character-card--on::after'), 'background', MOBILE), /var\(--i-check-inverse\)/);
  assert.match(valueOf(rules, node("button.button.waiting-ready[aria-pressed='true']::before"), '-webkit-mask', MOBILE), /var\(--i-check\)/);
  assert.match(valueOf(rules, node('span.lounge__ready.lounge__ready--on::before'), 'mask', MOBILE), /var\(--i-check\)/);
  assert.equal(valueOf(rules, node('span.lounge__ready::before'), 'border-radius', MOBILE), '50%', '대기는 빈 동그라미다');
});

test('좁거나 짧은 온라인 동작의 compact 글자·아이콘은 theme cascade 뒤에도 유지된다', () => {
  const card = node('button.online-action-card');
  const body = node('span.online-action-card__body', card);
  const label = node('strong', body);
  const icon = node('span.online-action-card__icon', card);
  const glyph = node('span.online-action-card__icon::before', card);

  for (const viewport of [MOBILE, NARROW]) {
    assert.equal(valueOf(rules, label, 'font-size', viewport), 'var(--text-xs)');
    assert.equal(valueOf(rules, icon, 'width', viewport), 'var(--icon-sm)');
    assert.equal(valueOf(rules, glyph, 'width', viewport), 'var(--icon-sm)');
    assert.equal(valueOf(rules, glyph, 'height', viewport), 'var(--icon-sm)');
  }
});

// ── 아이콘 ─────────────────────────────────────────────────────────

test('아이콘: 쓰는 이름마다 하나의 24×24 픽셀 격자 아이콘이 있다', async () => {
  const [constants, app, online] = await Promise.all([
    source('src/constants.ts'),
    source('src/app.ts'),
    source('src/ui/online.ts'),
  ]);
  const names = new Set([
    ...[...html.matchAll(/data-icon="([a-z-]+)"/g)].map((match) => match[1]),
    ...[...constants.matchAll(/icon: '([a-z-]+)'/g)].map((match) => match[1]),
    ...[...app.matchAll(/(?:on|off): \{ icon: '([a-z-]+)'/g)].map((match) => match[1]),
    ...[...online.matchAll(/\?\.icon \?\? '([a-z-]+)'/g)].map((match) => match[1]),
  ]);
  assert.ok(names.size >= 20, `아이콘 이름을 충분히 모으지 못했다: ${[...names]}`);

  const mapped = new Map();
  for (const rule of files['css/voxel-theme.css']) {
    for (const selector of rule.selectors) {
      const match = selector.match(/^\[data-icon='([a-z-]+)'\]$/);
      if (match) mapped.set(match[1], rule.declarations.find((d) => d.property === '--icon')?.value);
    }
  }
  for (const name of names) {
    assert.equal(mapped.get(name), `var(--i-${name})`, `data-icon="${name}" 을 그릴 규칙이 있다`);
  }

  // 모든 아이콘 토큰은 같은 격자: viewBox 24×24, 점 하나가 1 단위인 픽셀 경로 (32비트 시대 해상도)
  const iconTokens = [...root].filter(([name]) => name.startsWith('--i-'));
  assert.ok(iconTokens.length >= names.size);
  for (const [name, value] of iconTokens) {
    assert.match(value, /^url\("data:image\/svg\+xml,%3Csvg xmlns='http:\/\/www\.w3\.org\/2000\/svg' viewBox='0 0 24 24'%3E%3Cpath (?:fill='%23fff' )?d='[^']+'\/%3E%3C\/svg%3E"\)$/, name);
    const path = value.match(/ d='([^']+)'/)[1];
    for (const number of path.match(/-?\d+(?:\.\d+)?/g)) {
      const unit = Math.abs(Number(number));
      assert.ok(Number.isInteger(unit) && unit <= 24, `${name}: ${number} 는 1단위 픽셀 격자 밖이다`);
    }
  }

  // CSS 가 부르는 아이콘 토큰은 모두 정의되어 있다
  const theme = await source('css/voxel-theme.css');
  const style = await source('css/style.css');
  for (const match of `${theme}\n${style}`.matchAll(/var\((--i-[a-z-]+)\)/g)) {
    assert.ok(root.has(match[1]), `${match[1]} 가 정의되지 않았다`);
  }
});

// ── 손가락 목표 · 안전 영역 ─────────────────────────────────────────

test('손가락 목표: 직접 누르는 모든 조각은 휴대폰 폭에서 44px 이상이다', () => {
  const quiz = node("section.screen.quiz--character[data-screen='quiz']", node('main.app', node('body')));
  const targets = [
    ['button.button', 'min-height'],
    ['button.button.button--small', 'min-height'],
    ['button.icon-button#open-settings', 'min-height'],
    ['button.icon-button#open-settings', 'min-width'],
    ['button.settings-toggle#setting-sound', 'min-height'],
    ['button.settings-toggle#setting-motion', 'min-height'],
    ['button.settings-choice', 'min-height'],
    ['button.arena__help', 'height'],
    ['button.arena__help', 'width'],
    ['button.category-card', 'min-height'],
    ['button.challenge-card#start-all', 'min-height'],
    ['button.menu-card.menu-card--wide#open-nickname', 'min-height'],
    ['button.ranking-tab', 'min-height'],
    ['button.online-action-card', 'min-height'],
    ['button.setting-card', 'min-height'],
    ['button.character-card', 'min-height'],
    ['input.room-form__input', 'min-height'],
    ['input.register__input', 'min-height'],
    ['input.chat__input', 'min-height'],
    ['button.lounge__seat', 'min-height'],
    ['button.walk-confirm#walk-confirm', 'height'],
  ];
  for (const env of [MOBILE, NARROW]) {
    for (const [descriptor, property] of targets) {
      const size = lengthOf(rules, valueOf(rules, node(descriptor, quiz), property, env), env);
      assert.ok(size >= 44, `${env.width}px ${descriptor} ${property} ${size}`);
    }
    const dockCell = node('button.menu-card#open-characters', node('nav.home-menu', node('div.home-player')));
    assert.ok(lengthOf(rules, valueOf(rules, dockCell, 'min-height', env), env) >= 44, `${env.width}px dock 칸`);
    const quizChoice = node('button.choice', node('li', node('ul.choices', quiz)));
    assert.ok(lengthOf(rules, valueOf(rules, quizChoice, 'min-height', env), env) >= 44, `${env.width}px 보기`);
  }
});

test('안전 영역: 노치·홈 표시줄이 있는 기기에서도 조작과 글이 가려지지 않는다', () => {
  const viewport = html.match(/<meta\s+name="viewport"\s+content="([^"]+)"/)[1];
  assert.match(viewport, /viewport-fit=cover/);
  assert.doesNotMatch(viewport, /user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=/i, '확대를 막지 않는다');

  // 화면의 안전 영역은 화면(.screen) 여백과 홈 월드의 가장자리 HUD 가 진다. 예전에는 .app 의
  // padding-inline 과 홈 화면의 padding-top 을 보았는데, 둘 다 월드 우선 구성(.app·홈 화면 padding: 0)에
  // 늘 덮여 화면에 나오지 않는 값이었다 — 그 죽은 선언은 U49 에서 지웠다
  const body = node('body');
  const app = node('main.app', body);
  const home = node("section.screen[data-screen='home']", app);
  const stage = node('div.home-stage', home);
  const controls = node('div.walk-controls#walk-controls', app);
  const checks = [
    [node("section.screen[data-screen='ranking']", app), 'padding',
      /safe-area-inset-top[\s\S]*safe-area-inset-right[\s\S]*safe-area-inset-bottom[\s\S]*safe-area-inset-left/],
    [node('div.app-bar', body), 'padding', /safe-area-inset-top/],
    [nodeFromHtml(html, 'home-hub'), 'top', /safe-area-inset-top/],
    [nodeFromHtml(html, 'home-hub'), 'left', /safe-area-inset-left/],
    [nodeFromHtml(html, 'home-hub'), 'bottom', /safe-area-inset-bottom/],
    [nodeFromHtml(html, 'feedback'), 'padding', /safe-area-inset-bottom/],
    [controls, '--walk-controls-bottom', /safe-area-inset-bottom/],
    [controls, '--walk-stick-left', /safe-area-inset-left/],
    [controls, '--walk-confirm-right', /safe-area-inset-right/],
    [node('div.dialog-backdrop', body), 'padding', /safe-area-inset-top[\s\S]*safe-area-inset-bottom/],
  ];
  for (const [element, property, pattern] of checks) {
    for (const env of [MOBILE, NARROW]) {
      assert.match(valueOf(rules, element, property, env) ?? '', pattern, `${element.classes.join('.') || element.id} ${property}`);
    }
  }
  assert.equal(resolveVars('var(--page-pad)', tokens(rules, NARROW)), '12px');
});

test('확대: viewport보다 긴 대화상자는 위에서 시작해 제목부터 끝까지 스크롤할 수 있다', () => {
  const body = node('body');
  const backdrop = node('div.dialog-backdrop', body);
  const dialog = node('div.dialog', backdrop);

  // `safe center`는 남는 공간에서는 가운데 정렬하고, 넘치는 경우 start로 물러나
  // 제목이 음수 좌표로 잘리지 않는다.
  assert.equal(valueOf(rules, backdrop, 'display', DESKTOP), 'flex');
  assert.equal(valueOf(rules, backdrop, 'align-items', DESKTOP), 'safe center');
  assert.equal(valueOf(rules, backdrop, 'justify-content', DESKTOP), 'center');
  assert.equal(valueOf(rules, dialog, 'margin', DESKTOP), '0');
  assert.equal(valueOf(rules, backdrop, 'overflow-y', DESKTOP), 'auto');
  assert.equal(valueOf(rules, node("div.dialog[tabindex='-1']:focus", backdrop), 'outline', DESKTOP), 'none');
});

test('화면 읽기 폭: 숨은 제목은 1px 접근성 위치를 지키고 대기실 직접 행동은 가운데 block flex다', () => {
  const resultTitle = nodeFromHtml(html, 'result-title');
  const ready = nodeFromHtml(html, 'waiting-ready');

  for (const env of [DESKTOP, MOBILE, NARROW]) {
    assert.equal(valueOf(rules, resultTitle, 'position', env), 'absolute');
    assert.equal(lengthOf(rules, valueOf(rules, resultTitle, 'width', env), env), 1);
    assert.equal(valueOf(rules, ready, 'display', env), 'flex');
    assert.equal(valueOf(rules, ready, 'margin-left', env), 'auto');
    assert.equal(valueOf(rules, ready, 'margin-right', env), 'auto');
  }
});

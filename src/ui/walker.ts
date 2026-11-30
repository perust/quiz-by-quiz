// 캐릭터를 걸어 다니게 하는 공용 장치
//
// 퀴즈 무대(보기 고르기), 홈(메뉴 고르기), 캐릭터 화면(캐릭터 고르기)이 모두 이걸 쓴다.
// 화면마다 «칸»의 뜻만 다르고 움직이는 방식은 같다.
//
// **게임 규칙은 갖지 않는다.** 밟은 칸의 번호를 넘길 뿐이고, 그 번호가 무엇을
// 뜻하는지는 부르는 쪽이 정한다.
//
// 한 번에 하나만 움직인다. 화면이 바뀌면 이전 것을 끄고 새것을 켠다 —
// 키와 스틱은 모듈 하나에 모아두고 지금 켜진 워커에게만 전달한다.

import {
  DEFAULT_WALKER_HIT_ANCHOR,
  walkerHitPoint,
  type WalkerHitAnchor,
} from './walker-geometry.js';
import { createWalkControls } from './walk-controls.js';

/** 초당 이동 거리(px). 한 화면을 가로지르는 데 1초 남짓 걸린다 */
const SPEED = 320;

/** 프레임 간격이 이보다 벌어지면 잘라낸다. 탭이 백그라운드에 갔다 오면 크게 튄다 */
const MAX_STEP_MS = 50;

/**
 * 화면 가장자리에서 이만큼 안쪽에 들어오면 화면이 따라오기 시작한다.
 *
 * 닿아야 밀리면 **벽을 미는 느낌**이고 가는 쪽이 보이지 않는다. 미리 밀어 두면
 * 캐릭터가 보는 쪽이 먼저 열려 시야를 따라가는 것처럼 읽힌다.
 * 짧은 화면에서는 위아래가 다 여백이 되지 않도록 화면 높이의 ¼로 줄인다.
 */
const CAMERA_MARGIN = 120;

/** 화면 기준 좌표. 캐릭터를 세울 자리를 주고받는 데 쓴다 */
export interface Point {
  x: number;
  y: number;
}

/**
 * 캐릭터가 걸어 다니는 방식. `createWalker` 가 받는 설정이다.
 *
 * 화면마다 다른 것은 «움직일 요소»와 «처음 설 자리»뿐이고, 나머지는 기본값으로 돈다.
 */
export interface WalkerConfig {
  /** 움직일 요소 */
  character: HTMLElement;
  /** «누를 수 있는 것»으로 볼 선택자 */
  pickable?: string;
  /** 현재 선택 대상에 붙일 클래스. 기본 is-standing */
  standClass?: string;
  /** 현재 선택 대상이 바뀔 때 */
  onStep?: (element: HTMLElement | null) => void;
  /**
   * 선택을 판정할 위치(선택점). 기본은 몸통 가운데이고 모든 화면이 그것을 쓴다 (U10).
   * 넘기는 곳은 퀴즈 무대(`'foot'`) 하나뿐이다 — 바닥 칸과 칸 사이 틈이 답을 정한다 (`walker-geometry.ts`)
   */
  hitAnchor?: WalkerHitAnchor;
  /** 화면 좌표가 바뀌거나 걷기/정지가 전환될 때 */
  onMove?: (point: Point, moving: boolean) => void;
  /** 화면 안쪽 여백 */
  edge?: number;
  /** 처음 설 자리. 없으면 한가운데 */
  startAt?: () => Point | null;
  /** 발밑 요소가 있어도 현재 화면 상태에서 확정할 수 있는지 */
  canPick?: (target: HTMLElement) => boolean;
}

/**
 * 걸어 다니는 캐릭터 하나. 화면들은 이 몇 가지만 부른다.
 *
 * **한 번에 하나만 켜진다.** 화면을 떠날 때 `setEnabled(false)` 를 부르지 않으면
 * 캐릭터가 안 보이는 화면에서 계속 뛴다.
 */
export interface Walker {
  /** 켜고 끈다. 켜면 이전에 켜져 있던 것은 꺼진다 */
  setEnabled(value: boolean): void;
  isEnabled(): boolean;
  /** 잠그면 더 움직이지도 고르지도 못한다 */
  setLocked(value: boolean): void;
  /** 손가락 확정 버튼이 부른다. 키보드의 Enter와 같은 일을 한다 */
  confirm(): void;
  /** 지금 선택점과 겹친 요소. 아무것도 없으면 null */
  standingElement(): HTMLElement | null;
  /** 스크롤 등으로 선택점 아래 요소가 바뀌었을 때 표시를 맞춘다 */
  refresh(): void;
  /** 크기가 바뀌면 비율을 지켜 옮긴다 */
  relayout(): void;
  /** 가구처럼 화면에 있는 목표의 좌표로 즉시 맞춘다. */
  placeAt(point: Point, report?: boolean): void;
  /** 스틱 입력이 들어왔을 때 루프를 깨운다 */
  onStickInput(): void;
  /** 화면이 받은 키를 넘겨준다. 처리했으면 true */
  handleKey(event: KeyboardEvent): boolean;
}

/**
 * 방향키 → (dx, dy). 두 개를 함께 누르면 대각선이 된다.
 * 칸을 세지 않는다 — 자유롭게 움직이고 «발이 어느 칸에 있는지»만 본다.
 */
const DIRECTIONS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], a: [-1, 0],
  ArrowRight: [1, 0], d: [1, 0],
  ArrowUp: [0, -1], w: [0, -1],
  ArrowDown: [0, 1], s: [0, 1],
};

/** WASD는 글자가 아니라 자판의 자리로 읽는다 — 한글 자판이면 key가 «ㅇ»이다 */
const PHYSICAL_KEYS: Record<string, string> = { KeyA: 'a', KeyD: 'd', KeyW: 'w', KeyS: 's' };

/**
 * 눌린 키를 걷기 방향의 이름으로. 아니면 null.
 * Shift를 누른 채 떼면 keydown의 `d`가 keyup에서 `D`가 되어 영영 걷는다 — 소문자로 맞춘다.
 */
function directionKey(event: KeyboardEvent): string | null {
  const key = PHYSICAL_KEYS[event.code] ?? (event.key?.length === 1 ? event.key.toLowerCase() : event.key);
  return DIRECTIONS[key] ? key : null;
}

export const PICK_KEYS = ['Enter', ' '];

/** 눌러서 쓰는 input. 커서가 머물지 않아 «적는 칸»이 아니다 */
const TAP_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color']);

/**
 * 글자를 적어 넣는 자리인가.
 *
 * 체크박스·라디오·버튼처럼 생긴 `input`은 여기서 빠진다 — 그것들은 «들어가는» 것이
 * 아니라 «누르는» 것이고, 커서가 머물지 않으니 갇힐 일도 없다.
 */
function isTypingTarget(node: EventTarget | null | undefined): node is HTMLElement {
  if (!node) return false;
  // EventTarget 에는 아무 속성이 없어 여기서 한 번 좁힌다. 아래 검사 자체가
  // «글자를 적는 HTMLElement 인가»이므로 instanceof 를 더하면 같은 판정이 둘이 된다.
  const element = node as HTMLElement;
  if (element.isContentEditable) return true;
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT') return true;
  return element.tagName === 'INPUT' && !TAP_INPUTS.has((element as HTMLInputElement).type);
}

/**
 * 지금 키를 워커가 받으면 안 되는 상황인가.
 *
 * - 글자를 입력하는 중이면 방향키와 Enter는 그쪽 것이다. 결과 화면에는
 *   닉네임 칸이 있어, 이 검사가 없으면 이름을 적는 동안 캐릭터가 같이 걸어간다.
 * - 다이얼로그가 열려 있으면 그 안이 전부다. 뒤에서 캐릭터가 걸어 다니면
 *   가려진 자리를 밟게 되고, 갇혀 있어야 할 조작이 밖으로 샌다.
 */
function isBlocked(): boolean {
  if (isTypingTarget(document.activeElement)) return true;
  return Boolean(document.querySelector('.dialog-backdrop:not([hidden])'));
}

/**
 * 걷기 시작하면 포커스를 놓는다.
 *
 * 캐릭터로 다이얼로그를 열고 닫으면 포커스가 그 버튼으로 돌아온다 — 키보드만 쓰는
 * 사람이 자리를 잃지 않게 하는 규칙이다. 그런데 그대로 두면 **캐릭터를 옮겨 Enter를
 * 눌러도 워커가 «버튼이 처리할 입력»이라며 비켜나**, 걸어간 자리가 아니라 포커스에
 * 남은 버튼이 눌린다. 실제로 「내 닉네임」을 고치고 나면 어디로 걸어가 눌러도
 * 닉네임 다이얼로그만 다시 열렸다.
 *
 * **걷기 시작했다는 것은 «이제 캐릭터로 고르겠다»는 뜻이다.** 글자를 적는 중이면
 * `isBlocked`가 이미 막아 여기 오지 않으므로, 놓는 것은 버튼류뿐이다.
 * Tab으로 옮겨 다니는 사람은 방향키를 쓰지 않으니 그 길은 그대로다.
 */
function dropFocus(): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused !== document.body) focused.blur();
}

// ── 입력 (모듈 하나에 모아둔다) ──────────────────────────────────

/**
 * 지금 눌려 있는 방향키. 대각선은 «두 방향을 같이 누른 상태»로 판정한다.
 * 창을 벗어나면 keyup을 놓칠 수 있어 blur에서 비운다.
 */
const held = new Set<string>();

/** keyup은 모듈이 받아 현재 워커만 깨운다. 화면 쪽 공개 API에는 넣지 않는다 */
interface ActiveWalker extends Walker {
  onKeyRelease(): void;
}

/** 지금 움직이고 있는 워커. 화면 하나만 켜지므로 하나면 된다 */
let active: ActiveWalker | null = null;

// DOM과 포인터 수명은 공용 컴포넌트가 소유하고, walker는 현재 방향과 confirm 의미만 받는다.
const controls = createWalkControls({
  onStickInput: () => active?.onStickInput(),
  onConfirm: () => {
    // 글자를 적는 동안에는 조작부가 숨어 있어 여기 오지 않는다. 그래도 칸에 커서가
    // 있으면 고르지 않고 칸에서 나오기만 한다 — 적던 칸 뒤의 버튼이 눌리면 안 된다.
    const node = document.activeElement;
    if (isTypingTarget(node)) node.blur();
    else active?.confirm();
    paintControls();
  },
});

/**
 * 조작부가 지금 입력 상태를 따라가게 한다.
 *
 * **글자를 적는 동안에는 조작부를 거둔다** (`data-typing`). 방향키와 Enter는 이미 그 칸
 * 것이고(`isBlocked`), 떠 있는 스틱과 확정 버튼은 입력칸과 키보드 쪽을 가릴 뿐이다.
 * 한때는 확정 버튼이 그동안 «나가기»가 되었는데, 퀴즈·대기실의 「나가기」와 같은 말이라
 * 방이나 판을 나가는 것으로 읽혔다. 손가락으로는 입력칸 밖을 누르거나 키보드의 완료로
 * 칸을 벗어나면(blur) 조작부가 돌아온다. 키보드는 여전히 `Esc`다.
 *
 * **바뀌는 자리에서 곧바로 부른다.** 포커스 이벤트에만 기대면 창이 포커스를 갖지
 * 않은 동안(`document.hasFocus()`가 false) 이벤트가 미뤄져 조작부가 어긋난다.
 * 리스너는 워커를 거치지 않는 길(Tab, 칸을 손가락으로 직접 누르기)을 위해 함께 둔다.
 */
function paintControls(node: EventTarget | null = document.activeElement): void {
  controls.setTyping(isTypingTarget(node));
}
document.addEventListener('focusin', () => paintControls());
// 나가는 쪽은 «어디로 가는지»(relatedTarget)를 보고 곧바로 정한다. focusout 시점에는
// activeElement가 아직 넘어가는 중이라 한 프레임 미뤄야 했는데, 프레임이 멈춘
// 화면에서는 그 갱신이 영영 오지 않았다
document.addEventListener('focusout', (event) => paintControls(event.relatedTarget));

/**
 * **입력칸에서 빠져나오는 길.** 캐릭터로 입력칸을 밟아 들어갈 수 있게 되면서
 * 필요해졌다 — 커서가 들어간 순간 방향키는 그쪽 것이 되어 캐릭터가 멈추고,
 * 나오는 길을 모르면 걷기로 돌아갈 수 없다.
 *
 * **캡처 단계에서 받아 화면 쪽으로 넘기지 않는다.** 화면들은 Escape를 «뒤로 가기»로
 * 쓰는데(로비 → 홈), 방 코드를 적다 Esc를 누른 사람이 홈으로 튕겨 나가면 적던 것이
 * 통째로 날아간다.
 *
 * **다이얼로그 안은 예외다.** 거기서는 Escape가 «취소»이고 갇힌 상태에서 나가는
 * 유일한 길이라, 입력칸에 커서가 있어도 다이얼로그 쪽에 양보한다.
 */
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !active) return;
  const node = document.activeElement;
  if (!isTypingTarget(node) || node.closest('.dialog')) return;
  event.preventDefault();
  event.stopPropagation();
  node.blur();
  paintControls();
}, true);

// 반대 키가 상쇄되어 루프가 잠들었어도, 한쪽을 떼면 남은 방향으로 다시 걷는다.
// 실제 기록된 방향키를 뗐을 때만 깨운다. 무관한 keyup은 입력을 바꾸지 않는다.
document.addEventListener('keyup', (event) => {
  const key = directionKey(event);
  if (key !== null && held.delete(key)) active?.onKeyRelease();
});
window.addEventListener('blur', () => held.clear());
window.addEventListener('resize', () => active?.relayout());
// 화면 전체를 걸어 다닐 때는 캐릭터가 화면에 붙어 있어, 사용자가 스스로 스크롤하면
// 캐릭터는 그대로인데 선택점 아래 요소만 바뀐다. 루프가 멈춰 있어도 표시를 맞춰 준다
window.addEventListener('scroll', () => active?.refresh(), { passive: true });

/** 눌려 있는 키와 스틱을 합쳐 방향을 만든다. 대각선은 여기서 생긴다 */
function inputVector(): readonly [number, number] {
  // 스틱을 밀고 있으면 그쪽이 우선. 민 정도가 속도가 된다
  const stick = controls.vector();
  if (stick[0] !== 0 || stick[1] !== 0) return stick;

  let dx = 0;
  let dy = 0;
  for (const key of held) {
    const direction = DIRECTIONS[key];
    if (!direction) continue;
    dx += direction[0];
    dy += direction[1];
  }
  dx = Math.sign(dx);
  dy = Math.sign(dy);
  // 대각선이 더 빠르지 않도록 길이를 1로 맞춘다
  if (dx !== 0 && dy !== 0) return [dx * Math.SQRT1_2, dy * Math.SQRT1_2];
  return [dx, dy];
}

/**
 * 손가락 조작부(스틱·확정 버튼)를 그릴지 말지.
 * 움직일 수 있는 화면에서, 잠기지 않았을 때만 보인다.
 * 잠긴 뒤에도 남아 있으면 «다음 문제» 버튼을 가린다.
 */
function showControls(value: boolean): void {
  if (value) controls.show();
  else controls.hide();
}

// ── 워커 ─────────────────────────────────────────────────────────

/**
 * 캐릭터는 **화면 전체를 걸어 다닌다.**
 *
 * 밟을 칸 목록을 받지 않고 **설정된 선택점에 실제로 무엇이 있는지**를
 * `document.elementFromPoint`로 그때그때 본다. 고르면 그 자리를 진짜로
 * 누른다(`element.click()`) — 버튼에 달린 리스너가 마우스로 눌렀을 때와 똑같이
 * 움직이므로, 화면 쪽에 «무엇을 골랐는지»를 잇는 코드를 둘 필요가 없다.
 *
 * 글자를 적는 칸도 밟아서 들어갈 수 있다. 거기서는 «누르기» 대신 커서를
 * 넣고(`focus()`), Esc를 누르면 다시 걷기로 돌아온다.
 *
 * 캐릭터가 화면에 붙어(`position: fixed`) 있어 밖으로 나갈 일이 없고, 대신
 * 가장자리를 밀면 페이지가 스크롤된다.
 */
export function createWalker(config: WalkerConfig): Walker {
  const {
    character,
    // 입력칸도 넣는다 — 걸어 다니는 사람만 «여기는 못 간다»가 되면 화면 절반이
    // 캐릭터에게 막힌 셈이다. 로비의 방 코드, 대기실의 채팅칸이 그렇다
    pickable = 'button, a[href], [role="button"], summary, input:not([type="hidden"]), textarea, select',
    onStep, onMove, standClass = 'is-standing', hitAnchor = DEFAULT_WALKER_HIT_ANCHOR, edge = 7, startAt,
    canPick = () => true,
  } = config;

  let enabled = false;
  /** 잠기면 움직이지도 고르지도 못한다 */
  let locked = false;

  /** 화면 기준 «발» 좌표 */
  const pos: Point = { x: 0, y: 0 };
  /** 선택점에 있는 «누를 수 있는 것» */
  let standingTarget: HTMLElement | null = null;
  /** 걸어 다닐 수 있는 범위. 화면이 곧 무대다 */
  let stageSize = { width: 0, height: 0 };

  /**
   * 자리를 잡았는가. 화면이 아직 보이지 않으면 크기를 0으로 재게 되어
   * 세울 수 없다. 그때는 false로 남아 어느 경로로 들어오든 다시 세운다.
   */
  let placed = false;

  let frameId: number | null = null;
  let lastTs = 0;
  let wasMoving = false;

  function measure(): void {
    stageSize = { width: window.innerWidth, height: window.innerHeight };
  }

  function clampPosition(): void {
    if (stageSize.width === 0) return;

    const half = character.offsetWidth / 2;
    pos.x = Math.min(Math.max(pos.x, edge + half), stageSize.width - edge - half);

    // 위쪽은 캐릭터 높이만큼 띄우지 않는다. 띄우면 **화면 맨 위의 버튼에 발이
    // 닿지 않는다** — 앱 바가 딱 그 높이에 있다. 대신 맨 위에서는 머리가 화면
    // 밖으로 조금 잘린다.
    pos.y = Math.min(Math.max(pos.y, edge), stageSize.height - edge);
  }

  /**
   * 설정된 선택점에 있는 «누를 수 있는 것». 선택점은 `walkerHitPoint`가 정한다 — 화면은 이 계산을
   * 따로 두지 않는다.
   *
   * 캐릭터 자신은 `.walker`가 `pointer-events: none`이라 잡히지 않는다.
   * 화면에 띄운 조작부(스틱·확정 버튼)는 어느 화면의 자손도 아니고 늘 같은 자리에
   * 있어서, 그 위에 올라섰다고 «고를 수 있다»고 보면 안 된다.
   */
  function pickableAtWalker(): HTMLElement | null {
    const point = walkerHitPoint(pos, { height: character.offsetHeight }, hitAnchor);
    const hit = document.elementFromPoint(point.x, point.y);
    if (!hit || controls.contains(hit)) return null;

    const target = hit.closest<HTMLElement>(pickable);
    // disabled 는 button·input 등에만 있는 속성이다. 없는 요소에서는 undefined 라
    // 지금까지처럼 그대로 통과한다
    if (!target || (target as HTMLButtonElement).disabled) return null;
    return target;
  }

  /**
   * 지금 «고르기»를 하면 무언가 눌리는가. Enter·Space와 확정 버튼이 같은 답을 쓴다.
   * 발밑이 비었거나, 화면이 아직 고를 수 없다고 하면(`canPick`) 아니다.
   */
  function armed(): boolean {
    return enabled && !locked && standingTarget !== null && canPick(standingTarget);
  }

  /** 누를 대상이 없으면 확정 버튼을 흐리게 그린다. 켜진 워커만 공용 조작부를 칠한다 */
  function paintArmed(): void {
    if (active === walker) controls.setArmed(armed());
  }

  function render(): void {
    character.style.transform =
      `translate(${pos.x}px, ${pos.y}px) translate(-50%, -100%)`;

    const next = pickableAtWalker();
    if (next !== standingTarget) {
      standingTarget?.classList.remove(standClass);
      standingTarget = next;
      standingTarget?.classList.add(standClass);
      onStep?.(standingTarget);
    }
    // 발밑이 그대로여도 `canPick`의 답은 바뀔 수 있다 (퀴즈의 첫 이동 전후)
    paintArmed();
  }

  /**
   * 화면이 캐릭터를 따라온다.
   *
   * 가장자리에 **닿았을 때가 아니라 가까워지면** 민다 (`CAMERA_MARGIN`).
   * 닿아야 밀리면 벽을 미는 느낌이고 가는 쪽이 보이지 않는다.
   *
   * **민 만큼 캐릭터를 되돌린다.** 그래야 캐릭터가 화면 그 자리에 머물고 배경만
   * 흐른다. 되돌리지 않으면 캐릭터와 화면이 **같은 방향으로 함께** 움직여,
   * 가장자리 가까이 있는 것이 다가가는 만큼 멀어져 영영 잡히지 않는다.
   * 되돌리면 반대로 **목표가 캐릭터 쪽으로 다가온다.**
   *
   * 스크롤이 끝에 닿으면 실제로 밀린 양이 0이라 되돌릴 것도 없다. 그때는
   * 캐릭터가 그대로 나아가 화면 가장자리까지 간다 — 페이지 끝의 버튼도 밟힌다.
   *
   * **움직이는 동안에만 부른다.** `place()`에서 부르면 화면에 들어올 때마다
   * 캐릭터 쪽으로 스크롤이 끌려가 위쪽 글이 밀려난다.
   */
  function pushScroll(vy: number, dt: number): void {
    if (vy === 0) return;

    // 위아래가 통째로 여백이 되지 않게 짧은 화면에서는 좁힌다
    const margin = Math.min(CAMERA_MARGIN, stageSize.height / 4);
    const height = character.offsetHeight;
    // 위쪽은 «머리»가, 아래쪽은 «발»이 기준이다. 눈에 보이는 몸이 가장자리에
    // 가까워지는 순간을 재야 따라오는 느낌이 어긋나지 않는다
    const nearTop = pos.y - height <= margin;
    const nearBottom = pos.y >= stageSize.height - margin;
    if (!((vy < 0 && nearTop) || (vy > 0 && nearBottom))) return;

    const before = window.scrollY;
    window.scrollBy(0, vy * SPEED * dt);
    pos.y -= window.scrollY - before;
  }

  /** 캐릭터를 처음 자리에 세운다 */
  function place(): void {
    measure();
    if (stageSize.width === 0) return; // 아직 크기를 얻지 못했다. placed는 false로 남는다

    const start = startAt?.();
    // **`startAt` 이 null 을 주면 «아직 잴 수 없다»는 뜻이다.** 화면이 보이기 전에는
    // `getBoundingClientRect` 가 0을 준다. 그때 한가운데로 세워 버리면 엉뚱한 칸에
    // 불이 들어오고, `placed` 가 true 라 다시 세우지도 않는다.
    //
    // `stageSize` 는 화면 크기(`window.innerWidth`)라 0이 될 일이 없어 위의 검사로는
    // 이 경우가 걸리지 않는다. `placed` 를 false 로 두면 루프와 `relayout` 이 다시 세운다.
    if (startAt && !start) return;

    pos.x = start ? start.x : stageSize.width / 2;
    pos.y = start ? start.y : stageSize.height / 2;
    clampPosition();
    render();
    onMove?.({ ...pos }, false);
    placed = true;
  }

  /**
   * 이미 보이는 화면의 목표에 워커를 맞춘다.
   *
   * 대기실 좌석은 문서와 함께 스크롤되지만 워커는 viewport에 고정돼 있다. 그래서
   * 좌석을 고를 때와 스크롤·resize 뒤에 그 좌표를 다시 넣을 수 있어야 한다.
   * `report=false`는 같은 좌석을 재정렬할 뿐인 경우 불필요한 network frame을 막는다.
   */
  function placeAt(point: Point, report = true): void {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    measure();
    if (stageSize.width === 0 || stageSize.height === 0) return;
    pos.x = point.x;
    pos.y = point.y;
    clampPosition();
    placed = true;
    wasMoving = false;
    character.classList.remove('walker--walking');
    render();
    if (report) onMove?.({ ...pos }, false);
  }

  function loop(ts: number): void {
    frameId = null;
    if (!enabled || locked) return;

    if (!placed) {
      place();
      lastTs = ts;
      frameId = requestAnimationFrame(loop);
      return;
    }

    // 같은 프레임 중 깨어나면 RAF 시각이 start보다 이를 수 있다.
    // 경과를 음수로 쓰거나 기준을 과거로 되돌려 다음 걸음을 부풀리지 않는다.
    const frameTs = Math.max(ts, lastTs);
    const dt = Math.min(frameTs - lastTs, MAX_STEP_MS) / 1000;
    lastTs = frameTs;

    const [vx, vy] = inputVector();
    const moving = vx !== 0 || vy !== 0;
    // 움직일 때는 걷는 동작, 서 있을 때는 제자리 뛰기
    character.classList.toggle('walker--walking', moving);
    character.classList.toggle('walker--idle', !moving);

    if (!moving) {
      if (wasMoving) {
        wasMoving = false;
        onMove?.({ ...pos }, false);
        // 마지막 걸음의 onMove가 `canPick`을 바꿨을 수 있다 (퀴즈의 첫 이동)
        paintArmed();
      }
      // 움직이지 않으면 루프를 멈춘다. 매 프레임 깨어나 아무 일도 하지 않으면
      // 휴대폰 배터리만 쓴다. 제자리 뛰기는 CSS 애니메이션이라 프레임을
      // 돌리지 않아도 뛰고(멈춰 선 뒤 세 번), 입력이 오면 start()가 다시 깨운다
      // (handleKey·onKeyRelease·onStickInput이 start를 부른다).
      return;
    }

    pos.x += vx * SPEED * dt;
    pos.y += vy * SPEED * dt;
    // 화면을 민 만큼 pos.y 를 되돌리므로 clamp 와 그리기보다 먼저 와야 한다
    pushScroll(vy, dt);
    clampPosition();
    render();
    wasMoving = true;
    onMove?.({ ...pos }, true);

    frameId = requestAnimationFrame(loop);
  }

  function start(): void {
    if (frameId !== null || !enabled || locked) return;
    lastTs = performance.now();
    frameId = requestAnimationFrame(loop);
  }

  function stop(): void {
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    if (wasMoving) onMove?.({ ...pos }, false);
    wasMoving = false;
    character.classList.remove('walker--walking');
  }

  /**
   * 한 번 뛰기가 끝나면 스스로 뗀다.
   *
   * `walker--hop`은 `--idle`을 이기도록 CSS에서 뒤에 두었고, `walker-land`는 한 번만
   * 도는 애니메이션이다. 그래서 남아 있으면 **제자리 뛰기가 영영 가려진다.**
   *
   * 화면을 옮기는 자리(홈에서 카테고리를 고르는 것 등)는 다음 `setEnabled(true)`가
   * 떼어 주지만, **그 자리에 머무는 자리**(로비의 «만들기»·«새로고침», 랭킹 탭,
   * 앱 바 토글)는 다시 켜지지 않아 캐릭터가 그대로 굳었다.
   *
   * 숨은 탭에서는 CSS 애니메이션이 멈춰 이 이벤트가 오지 않을 수 있다.
   * `setEnabled`가 떼는 것은 그래서 남겨 둔다.
   */
  character.addEventListener('animationend', (event) => {
    if (event.animationName !== 'walker-land') return;
    character.classList.remove('walker--hop');
    // 루프는 서 있는 동안 멈춰 있다. 걷는 중이 아니면 제자리 뛰기를 되돌려 준다
    if (enabled && !character.classList.contains('walker--walking')) {
      character.classList.add('walker--idle');
    }
  });

  /**
   * 선택점과 겹친 대상을 «그 자리에서» 고른다. 버튼이 제 리스너로 알아서 움직이므로
   * 워커는 무엇을 골랐는지 알 필요가 없다.
   *
   * 글자를 적는 칸만 다르다. `click()`은 커서를 넣어 준다는 보장이 없고,
   * 넣어 준다 해도 **누르는 것과 들어가는 것은 뜻이 다르다** — 폼의 「만들기」를
   * 밟았을 때처럼 무언가 일어나는 게 아니라 이제부터 적겠다는 것이다.
   */
  function pick(): boolean {
    if (!standingTarget || !armed()) return false;
    // 두 갈래가 같은 요소를 쓴다. isTypingTarget 은 «글자 칸이면 HTMLElement»라고
    // 좁혀 주는 함수라 아닌 쪽에서는 타입이 비어 버리므로, 선택 대상을 한 번 붙잡아 둔다
    const target: HTMLElement = standingTarget;
    character.classList.remove('walker--idle');
    character.classList.add('walker--hop');
    if (isTypingTarget(standingTarget)) target.focus();
    else target.click();
    paintControls();
    return true;
  }

  const walker: ActiveWalker = {
    /**
     * 이 워커를 켜고 끈다. **켜면 이전에 켜져 있던 것은 꺼진다.**
     *
     * 이미 켜져 있을 때 다시 켜도 안전하다 — 자리와 입력을 처음 상태로 되돌리므로
     * «초기화»가 필요할 때도 이걸 부르면 된다. 별도의 reset을 두지 않는 이유다.
     * 화면이 바뀌면 이 워커가 조용히 꺼져 있을 수 있어, 다시 쓰기 전에는
     * 반드시 여기를 거쳐야 한다.
     */
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) {
        if (active === walker) {
          active = null;
          showControls(false);
        }
        stop();
        character.classList.remove('walker--walking', 'walker--idle', 'walker--hop');
        // 화면을 떠나면서 선택 대상 표시도 거둔다. 남겨 두면 돌아왔을 때
        // 캐릭터가 없는 자리에 불이 켜져 있다
        standingTarget?.classList.remove(standClass);
        standingTarget = null;
        return;
      }

      if (active && active !== walker) active.setEnabled(false);
      active = walker;
      held.clear();
      controls.release();
      // 고를 때 붙인 «한 번 뛰기»를 여기서 뗀다. 이 클래스는 겹칠 때 이기려고
      // --idle 뒤에 두었기 때문에, 남아 있으면 제자리 뛰기가 영영 가려진다.
      // 실제로 그래서 2번 문제부터 캐릭터가 굳어 있었다.
      character.classList.remove('walker--hop');
      showControls(true);
      locked = false;
      placed = false;
      // 아직 서지 않았으니 누를 것도 없다. 다음 프레임의 place()가 발밑을 보고 다시 칠한다
      controls.setArmed(false);
      // 배치가 잡힌 다음 프레임에 좌표를 잰다.
      //
      // **그 사이에 다른 워커가 켜져 이쪽이 꺼졌을 수 있다.** 여기서 예약한 프레임은
      // `frameId` 에 담기지 않아 `stop()` 이 취소하지 못하므로, 도는 순간에 다시 본다.
      // 확인하지 않으면 **꺼진 워커가 `place()` → `render()` 로 지금 화면의 요소에
      // 발자국(`is-standing`)을 남기고**, 그 워커는 꺼져 있으니 아무도 떼지 않는다.
      requestAnimationFrame(() => {
        if (!enabled) return;
        place();
        start();
      });
    },

    isEnabled() {
      return enabled;
    },

    /** 잠그면 더 움직이지도 고르지도 못한다. 조작부도 함께 치운다 */
    setLocked(value) {
      locked = Boolean(value);
      // CSS 선택자로 숨기지 않는다 — 조작부는 화면에 띄운(fixed) 요소라
      // 어느 화면의 자손도 아니다. 잠금은 워커가 아는 상태이므로 여기서 처리한다
      if (active === walker) showControls(enabled && !locked);
      paintArmed();
      if (locked) stop();
      else start();
    },

    /** 손가락 확정 버튼이 부른다. 키보드의 Enter와 같은 일을 한다 */
    confirm() {
      pick();
    },

    /** 지금 선택점과 겹친 요소. 아무것도 없으면 null */
    standingElement() {
      return enabled ? standingTarget : null;
    },

    /**
     * 화면이 스크롤되면 캐릭터는 그대로인데 선택점 아래 요소가 바뀐다.
     * 루프는 서 있는 동안 멈춰 있으므로 여기서 한 번 다시 본다.
     */
    refresh() {
      if (!enabled || !placed) return;
      render();
    },

    /** 크기가 바뀌면 비율을 지켜 옮긴다 */
    relayout() {
      if (!enabled) return;
      if (!placed) {
        place();
        return;
      }
      const previous = { ...stageSize };
      measure();
      if (previous.width > 0 && stageSize.width > 0) {
        pos.x *= stageSize.width / previous.width;
        pos.y *= stageSize.height / previous.height;
      }
      clampPosition();
      render();
      onMove?.({ ...pos }, wasMoving);
    },

    placeAt(point, report = true) {
      placeAt(point, report);
    },

    /** 방향키 release는 입력만 이어간다. keydown과 달리 포커스를 놓지 않는다 */
    onKeyRelease() {
      if (!isBlocked()) start();
    },

    /** 스틱 입력이 들어왔을 때 루프를 깨운다 */
    onStickInput() {
      dropFocus();
      start();
    },

    /**
     * 화면이 받은 키를 넘겨준다. 처리했으면 true.
     * 방향키는 «눌린 상태»로만 기록하고 실제 이동은 루프가 한다.
     */
    handleKey(event) {
      if (!enabled || isBlocked()) return false;
      // 브라우저·OS 단축키는 건드리지 않는다. Ctrl+S의 s, Alt+←(뒤로 가기)의 ←는 걷기 키와
      // 같지만 걸으려고 누른 것이 아니다 — 가로채면 저장·뒤로 가기·찾기가 죽는다
      if (event.ctrlKey || event.metaKey || event.altKey) return false;

      const direction = directionKey(event);
      if (direction !== null) {
        // 잠겨 있어도 눌린 키는 기록해 둔다. 안 그러면 다음에 유령 방향이 생긴다
        held.add(direction);
        if (locked) return false;
        dropFocus();
        start();
        return true; // 화면이 스크롤되지 않게 막는다
      }

      if (locked) return false;

      if (PICK_KEYS.includes(event.key)) {
        // **제 키를 스스로 쓰는 것에 포커스가 있으면 그건 그쪽 입력이다.**
        // 버튼만 비켜 주면 모자란다 — 체크박스는 Space가 곧 조작인데, 여기서
        // 가로채면 `preventDefault`가 그 기본 동작까지 죽인다. 실제로 그래서
        // 키보드만 쓰는 사람은 「비공개로 만들기」를 켤 수 없었고(Enter는 폼 제출이라
        // 우회로도 없다), 그 Space가 대신 선택점의 「만들기」를 눌러 버렸다.
        //
        // 무엇이 «제 키를 쓰는 것»인지는 `pickable`이 이미 알고 있다. 화면이 포커스를
        // 얹어 두는 `<section data-screen>`이나 문제 제목은 여기 걸리지 않아 걷기는 그대로다.
        const focused = document.activeElement;
        if (focused && focused !== document.body && focused.closest(pickable)) return false;
        // **발밑에 고를 것이 없으면 브라우저 몫이다.** 빈자리에서 삼키면 Space로 긴 결과·
        // 랭킹을 내려 읽을 수 없고, 눌러도 아무 일이 없는 키가 된다. 그때는 그냥 넘긴다.
        if (!armed()) return false;
        // 길게 누르면 OS가 keydown을 되풀이한다(`repeat`). 한 번 누른 것은 한 번만 고른다 —
        // 되풀이마다 고르면 걸어간 자리의 버튼이 연달아 눌린다. 되풀이는 삼켜 그사이
        // Space가 페이지를 내리지도 않게 한다.
        if (event.repeat) return true;
        return pick();
      }
      return false;
    },
  };

  return walker;
}

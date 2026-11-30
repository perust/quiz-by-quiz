// 게임 전반에서 쓰는 상수를 이 파일 한 곳에 모은다.
// 값 조정이 필요하면 다른 파일을 뒤지지 않고 여기만 고친다.

import type { Category, OnlineQuestionTime, TimeLimitChoice } from './types.js';

/** 한 판에 출제할 문항 수. 문제 은행 크기와 분리해 관리한다 (FR-1.2) */
export const QUESTIONS_PER_ROUND = 10;

/**
 * 전체 도전에서 카테고리마다 뽑을 문항 수 (FR-2.2).
 *
 * 카테고리 모드와 같은 10을 쓰면 다섯 카테고리를 합쳐 50문제가 되고,
 * 기본 문항 시간 20초로 한 판에 16분 40초가 걸린다. 중간 저장이 없어(새로고침하면 홈)
 * 그만큼 완주가 어렵다. 카테고리마다 절반씩만 뽑아 25문제·최대 8분 20초로 줄인다.
 *
 * 카테고리별로 같은 수를 뽑는 것이 핵심이다 — 결과 화면의 카테고리별 정답
 * 개수를 서로 비교하려면 분모가 같아야 한다 (FR-5.6).
 */
export const QUESTIONS_PER_CATEGORY_IN_ALL = 5;

/** 문항당 제한 시간의 기본값 (밀리초, FR-3.7). 온라인 방의 기본 문항 시간이기도 하다 */
export const TIME_LIMIT_MS = 20_000;

/**
 * 로컬 판에서 고를 수 있는 문항 시간 (FR-3.7, PRD v1.2). 설정 대화상자에서 고르고
 * 새로 여는 판부터 쓴다. **null 은 제한 없음**이다 — 시간 초과가 아예 없다.
 *
 * 점수에 속도가 없으므로(FR-5.1, PRD 2.1) 고른 시간으로 랭킹을 나누지 않는다.
 */
export const TIME_LIMIT_CHOICES: readonly TimeLimitChoice[] = [TIME_LIMIT_MS, 40_000, null];

/**
 * 온라인 방에서 방장이 고를 수 있는 문항 시간 (FR-3.7). 서버(`server/app/domain.py`)·DB(migration 011)와
 * 같은 목록이다. 로컬 판과 달리 **제한 없음이 없다** — 한 사람이 답하지 않으면 방 전체가 마감까지 멈춘다.
 * 대기실 설정 칸은 이 순서로 돈다.
 */
export const ONLINE_QUESTION_TIME_CHOICES: readonly OnlineQuestionTime[] = [TIME_LIMIT_MS, 40_000];

/** 남은 시간이 이 값 이하로 떨어지면 경고 상태로 전환한다 (FR-3.9) */
export const WARNING_THRESHOLD_MS = 5_000;

/**
 * 처음 몇 판 동안 무대 아래의 규칙 한 줄(«보기를 누르면 바로 답 · 시간이 끝나면 선 칸이 답»)을
 * 짧은 touch 화면·좁은 화면에서도 접지 않을지 (U01). 로컬 판을 열 때 센다. 그 뒤로는 중복 조작
 * 설명과 함께 예전처럼 접는다 — 규칙은 홈의 「게임 방법」에 늘 있다.
 */
export const RULE_HINT_ROUNDS = 3;

/**
 * 문제 JSON 하나를 기다리는 한도 (밀리초, U05). 넘기면 그 분야를 «불러오지 못함»으로 두고
 * 나머지로 홈을 연다. 다섯을 함께 받고, 부팅 화면의 15초 실패 안내는 app.ts 가 받기 시작할 때
 * (`window.__bootProgress()`) 다시 세므로 늘 그보다 먼저 끝난다 — 모듈이 늦게 와도 받는 도중에
 * «불러오지 못했어요»가 뜨지 않는다 (local-ux-3).
 */
export const BANK_FETCH_TIMEOUT_MS = 10_000;

/** 정답 1문항당 배점 (FR-5.1). 속도 보너스나 난이도 배점은 두지 않는다 */
export const POINTS_PER_CORRECT = 10;

/**
 * 다음 판에서 후순위로 밀 «최근 출제 문제» 를 몇 개까지 기억할지 (FR-1.4).
 *
 * 직전 한 판(10개)만 기억하면 은행이 커져도 같은 문제가 금방 되돌아온다.
 * 반대로 한 카테고리 은행 전체를 덮을 만큼 크면 모두 «본 문제»가 되어
 * 기억하지 않은 것과 같아진다 — 그래서 가장 작은 카테고리 은행보다 넉넉히
 * 작게 잡는다. 은행을 크게 늘리면 이 값도 함께 키운다.
 *
 * 카테고리별 은행이 340문항이라 300까지 기억해도 한 분야만 내리 풀 때
 * 안 본 문제가 한 판 분량(10)보다 넉넉히 남는다 — 분야 판 30번, 전체 도전
 * 12번 분량이다. 기억이 가득 차도 sampleQuestions가 아직 보지 않은 문제와
 * 오래전에 본 문제를 우선한다.
 */
export const RECENT_QUESTION_MEMORY = 300;

/**
 * 온라인 방 (PRD 밖의 확장).
 *
 * 코드는 사람이 불러 주고 받아 적는 것이라 짧게 잡는다. 인원은 목록에서 한눈에
 * 보이도록 몇 가지로 묶어 둔다 — 아무 숫자나 받으면 «3명짜리 방»처럼 어중간한
 * 방이 생겨 고르기가 어려워진다.
 */
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CAPACITY_CHOICES: number[] = [2, 4, 6, 8, 10, 12];
export const ROOM_NAME_MAX_LENGTH = 16;
export const ROOM_PASSWORD_MIN_LENGTH = 4;
export const ROOM_PASSWORD_MAX_LENGTH = 12;

/** 랭킹 하나에 보관하고 표시할 상위 기록 수 (FR-6.4) */
export const RANKING_TOP_N = 10;

/**
 * 처음 쓰는 닉네임. 비워 두면 결과 화면에서 매번 새로 지어야 하고,
 * 온라인 방에서는 이름 없는 사람이 된다.
 */
export const DEFAULT_NICKNAME = '퀴즈왕';

/** 닉네임 길이 제한 (FR-6.1) */
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 10;

/** 보기 개수. 데이터 검증 기준으로도 쓴다 */
export const CHOICE_COUNT = 4;

/**
 * 보기 넷이 모두 이 글자 수 이하(앞뒤 공백 제외)이면 좁은 화면에서도 2×2로 놓는다
 * (`ui/choice-layout.ts`). 은행의 약 97%가 여기 든다. 하나라도 길면 한 줄에 하나다.
 */
export const SHORT_CHOICE_MAX_LENGTH = 12;

/** 문제 JSON이 놓인 디렉터리. 상대 경로라서 하위 경로 배포에서도 동작한다 */
export const DATA_DIR = 'data';

/**
 * 카테고리 정의. id는 PRD 6.1의 카테고리 코드이자 JSON 파일 이름이다.
 * (`data/history.json` 등)
 *
 * icon 은 글리프가 아니라 디자인 시스템 아이콘 이름이다 (css/voxel-theme.css 의 data-icon
 * 목록, docs/design-system.md). 카테고리를 더할 때는 목록에 있는 이름을 고르면 CSS 를
 * 고치지 않아도 된다. 분야 색은 data-category 로 따로 붙고, 없으면 브랜드 보라가 된다.
 */
export const CATEGORIES: Category[] = [
  { id: 'history', name: '한국사', icon: 'book', description: '연표 속 그날의 이야기' },
  { id: 'science', name: '과학', icon: 'flask', description: '자연과 우주의 기본기' },
  { id: 'geography', name: '지리', icon: 'globe', description: '땅과 도시에 관한 감각' },
  { id: 'general', name: '일반상식', icon: 'bulb', description: '알아두면 쓸모 있는 것들' },
  { id: 'art', name: '예술과문화', icon: 'music', description: '그림과 음악, 이야기의 결' },
];

/**
 * 이 게임의 GitHub 저장소. 풀이의 «이 문제 이상해요»가 여기에 새 이슈를 연다 (FR-5.8, `ui/report-link.ts`).
 * 주소 끝에 `/` 를 붙이지 않는다 — 뒤에 `/issues/new` 를 잇는다.
 */
export const REPOSITORY_URL = 'https://github.com/perust/quiz-by-quiz';

/** 신고 이슈의 템플릿 파일 이름. `.github/ISSUE_TEMPLATE/` 안에 있고, 미리 채운 본문이 그 칸을 따른다 */
export const QUESTION_REPORT_TEMPLATE = 'question-report.md';

/**
 * 신고 주소 전체의 길이 한도(글자 수). 한글은 한 자가 `%XX%XX%XX` 아홉 자가 되어 주소가 금방 길어진다.
 * 브라우저·GitHub 가 받는 길이에 넉넉히 못 미치게 잡고, 넘으면 질문·보기 부분만 잘라 낸다.
 */
export const QUESTION_REPORT_URL_MAX_LENGTH = 6000;

/**
 * 오늘의 퀴즈 결과 공유 글의 서비스 이름과 공식 주소 (`core/daily-share.ts`). 공유 글은 지금 페이지의 주소
 * (`location`)를 쓰지 않는다 — 로컬 서버·미리보기 주소나 query·hash 가 글에 실려 나가지 않게 배포 주소를 박아 둔다.
 */
export const SERVICE_NAME = 'Quiz by Quiz';
export const SERVICE_URL = 'https://perust.github.io/quiz-by-quiz/';

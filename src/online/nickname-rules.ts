// 닉네임 금칙 규칙 (PRD 12.1, FR-7.13 2단계)
//
// 온라인 랭킹은 모두에게 보이므로 서버가 받는 닉네임에서 욕설과 개인 정보 모양(전화번호처럼 긴 숫자,
// 이메일, 주소창 주소)을 막는다. 같은 이름은 그대로 허용한다(방 안에서만 뒤에 숫자를 붙인다).
// 이 파일은 server/app/nickname_rules.json 과 server/app/nickname_filter.py 를 그대로 옮긴 것이다 —
// 홈의 닉네임 대화상자가 보내기 전에 같은 말로 설명하려는 것이다. 값이나 판정을 고치면 두 곳을 함께
// 고친다(tests/nickname-rules.test.mjs 가 값과 서버의 사례 표를 견준다).
//
// 판정은 일부러 단순하다. 정규화(전각 → 반각, 소문자) 뒤에
// - 숫자가 NICKNAME_MAX_DIGIT_RUN 개를 넘어 이어지면 전화번호 모양이다. 사이에 영문·한글 음절이 아닌 것
//   (공백·하이픈·점·빗금·물결·쉼표·대시, 모음 «ㅡ»로 쓴 줄표 같은 자모)이 끼어도 이어진 것으로 본다,
// - «글자@글자»면 이메일 모양,
// - «://»·«www.»나 «무엇.<주소 끝>»(com, kr …)이면 주소창 주소 모양,
// - 욕설은 두 목록이다. NICKNAME_BLOCKED_WORDS 는 글자만 남긴 꼴(숫자·기호·공백을 지운다)의 어디에 들어
//   있어도 걸리고, NICKNAME_BLOCKED_TOKENS 는 흔한 이름·낱말 안에도 들어 있는 말이라 따로 선 말일 때만
//   걸린다 — 앞뒤가 같은 글자(영문이면 영문, 한글이면 한글 음절)로 이어지지 않을 때다. 숫자·기호를 지운 꼴과
//   공백으로 바꾼 꼴을 둘 다 보고, 글자만 남긴 이름 전체가 그 말이어도 걸린다(«Shitae»·«생존나라»는 통과).
// 길이(2~10자)는 여기서 보지 않는다 — 대화상자가 먼저 본다.
// 뒤돌아보기(lookbehind) 정규식은 쓰지 않는다 — 오래된 Safari는 그것을 읽지 못해 모듈째 뜨지 않는다.

export type NicknameProblem = 'profanity' | 'digits' | 'email' | 'url';

/** 이만큼까지는 숫자를 이어 써도 된다. 하나 더 이어지면 전화번호 모양으로 본다 */
export const NICKNAME_MAX_DIGIT_RUN = 5;

export const NICKNAME_URL_SUFFIXES: readonly string[] = [
  'com', 'net', 'org', 'kr', 'io', 'co', 'me', 'gg', 'xyz', 'app',
  'dev', 'ly', 'to', 'tv', 'info', 'biz', 'site', 'link', 'shop', 'page',
];

/** 어디에 들어 있어도 걸리는 말. 짧고 보수적으로 둔다. 글자만 남긴 꼴로 적는다 */
export const NICKNAME_BLOCKED_WORDS: readonly string[] = [
  '시발', '씨발', '씨빨', '씨팔', 'ㅅㅂ', 'ㅆㅂ',
  '병신', '븅신', 'ㅂㅅ', 'ㅄ',
  '개새끼', '개새기', '개색기', '개색히',
  '좆', '지랄', 'ㅈㄹ',
  '미친놈', '미친년', '니애미', '느금마', '엿먹', '썅', '쌍년',
  '섹스',
  'fuck', 'bitch', 'tlqkf', 'qudtls', 'sibal', 'ssibal',
];

/** 따로 선 말일 때만 걸리는 말. 흔한 이름·낱말 안에도 들어 있다(Ashita·Pornchai·생존나라) */
export const NICKNAME_BLOCKED_TOKENS: readonly string[] = [
  '존나',
  'shit', 'porn',
];

/** 대화상자가 보내기 전에 보이는 까닭 (해요체 한 문장씩) */
export const NICKNAME_PROBLEM_MESSAGES: Readonly<Record<NicknameProblem, string>> = {
  profanity: '닉네임에 쓸 수 없는 말이 들어 있어요. 다른 이름을 지어 주세요.',
  digits: `숫자는 사이에 기호나 공백을 넣어도 ${NICKNAME_MAX_DIGIT_RUN}개까지만 이어 쓸 수 있어요. 전화번호 같은 개인 정보는 넣지 말아 주세요.`,
  email: '이메일 주소처럼 보이는 닉네임은 쓸 수 없어요. 개인 정보는 넣지 말아 주세요.',
  url: '인터넷 주소처럼 보이는 닉네임은 쓸 수 없어요.',
};

const FULL_WIDTH = /[！-～]/g;
const IDEOGRAPHIC_SPACE = /　/g;
const NOT_LETTER = /[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g;
const NOT_LETTER_OR_SPACE = /[^a-z가-힣ㄱ-ㅎㅏ-ㅣ ]/g;
const LATIN_WORD = /^[a-z]+$/;
// 숫자 사이에 끼어도 «이어진 숫자»로 보는 글자: 숫자·영문·한글 음절이 아닌 모든 것 (서버와 같다)
const DIGITS = new RegExp(`[0-9](?:[^0-9a-z가-힣]*[0-9]){${NICKNAME_MAX_DIGIT_RUN},}`);
const EMAIL = /[0-9a-z._%+-]@[0-9a-z]/;
const URL_MARKERS = /:\/\/|www\./;
const URL_SHAPE = new RegExp(`[^ .]\\.(?:${NICKNAME_URL_SUFFIXES.join('|')})(?![0-9a-z])`);
const TOKENS = new RegExp(
  NICKNAME_BLOCKED_TOKENS.map((token) => {
    const letter = LATIN_WORD.test(token) ? 'a-z' : '가-힣';
    return `(?:^|[^${letter}])${token}(?![${letter}])`;
  }).join('|'),
);

// 서버가 이름에서 빼는 글자(server/app/domain.py 의 _STRIPPED_CATEGORIES·_STRIPPED_FORMAT): 제어·줄·문단 구분자와
// 폭이 없거나 방향을 바꾸는 서식. 서버는 뺀 뒤에 금칙 규칙을 보므로 화면도 빼고 본다 — 한때 «kim\u200b@naver»를
// 대화상자는 받고 서버는 거절해 온라인이 «홈에서 닉네임을 바꿔 주세요»로 막혔다
const STRIPPED = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u061c\u200b\u200e\u200f\u2060\ufeff\u202a-\u202e\u2066-\u2069]/g;
// 그리면 빈칸인 글자(domain.py 의 _BLANK)·공백·서식·결합 문자만 남았으면 보이는 글자가 없다
const VISIBLE = /[^\s\p{Cf}\p{Mn}\p{Me}\u115f\u1160\u3164\uffa0\u2800]/u;

/** 서버가 남기는 이름 그대로(domain.py 의 _visible_text). 보이는 글자가 없으면 빈 글이다 */
export function visibleText(value: string): string {
  const text = value.replace(STRIPPED, '').trim();
  return VISIBLE.test(text) ? text : '';
}

/**
 * 전각 영숫자·기호(０１＠．)와 대문자를 한 꼴로 모은다. 서버와 같은 순서다.
 * NFKC는 쓰지 않는다 — 한글 호환 자모(ㅅ·ㅂ)까지 첫가끝 자모로 풀어 «ㅅㅂ»을 놓친다.
 */
export function normalizeNickname(value: string): string {
  return value
    .replace(STRIPPED, '')
    .normalize('NFC')
    .replace(FULL_WIDTH, (character) => String.fromCharCode(character.charCodeAt(0) - 0xfee0))
    .replace(IDEOGRAPHIC_SPACE, ' ')
    .toLowerCase();
}

/** 정규화한 뒤 영문 소문자와 한글만 남긴다 */
export function compactNickname(value: string): string {
  return normalizeNickname(value).replace(NOT_LETTER, '');
}

/** 따로 선 말을 찾는 두 꼴: 숫자·기호를 지운 꼴과 공백으로 바꾼 꼴 (공백은 남긴다) */
export function nicknameTokenViews(value: string): [string, string] {
  const normalized = normalizeNickname(value);
  return [normalized.replace(NOT_LETTER_OR_SPACE, ''), normalized.replace(NOT_LETTER_OR_SPACE, ' ')];
}

/**
 * 결과 등록 칸의 이름을 홈의 닉네임(온라인 프로필)으로 올릴 수 있으면 서버가 남길 꼴, 아니면 null 이다.
 * 대화상자와 같은 문턱이다 — 보이는 꼴이 두 글자 이상이고 금칙 규칙에 걸리지 않는다. 한때 빈칸 글자로만 된
 * 이름이 이 길로 홈의 닉네임이 되어 홈에는 빈칸, 온라인에는 «손님»이 보였다
 */
export function onlineNickname(value: string, minLength: number): string | null {
  const visible = visibleText(value);
  return visible.length >= minLength && nicknameProblem(visible) === null ? visible : null;
}

/** 닉네임이 걸리는 까닭. 괜찮으면 null 이다 */
export function nicknameProblem(value: string): NicknameProblem | null {
  const normalized = normalizeNickname(value);
  if (DIGITS.test(normalized)) return 'digits';
  if (EMAIL.test(normalized)) return 'email';
  if (URL_MARKERS.test(normalized) || URL_SHAPE.test(normalized)) return 'url';
  const letters = compactNickname(value);
  if (NICKNAME_BLOCKED_WORDS.some((word) => letters.includes(word))) return 'profanity';
  if (NICKNAME_BLOCKED_TOKENS.includes(letters)) return 'profanity';
  if (nicknameTokenViews(value).some((view) => TOKENS.test(view))) return 'profanity';
  return null;
}

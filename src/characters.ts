// 캐릭터 목록
//
// 모두 20×20 도트 그림이다 — 32비트 시대 스프라이트(소유자 결정, docs/design-system.md §1의 9).
// 1도트 색 외곽선(그 색의 어둡고 색상이 비낀 단계), 왼쪽 위 빛의 3단 명암, 하이라이트 점, 10색 이하.
// 슬라임 여섯은 같은 몸(SLIME_GRID)에 팔레트만 다르다.
//
// **이미지 파일을 쓰지 않는다.** ui/sprite.ts 가 grid 를 그 자리에서 SVG 한 장으로 옮겨 칠한다.
// 이 프로젝트는 바이너리 자산을 두지 않는다.
//
// 도트 그림은 문자 하나가 픽셀 하나다. '.'은 비운다.
// 글자는 palette의 키이며, 어느 글자를 쓰든 상관없다. 바닥 줄(마지막 줄)에 발이 닿아야 그림자에 선다.
//
// **name은 화면에 그리지 않는다.** 무엇으로 보이는지는 보는 사람이 정한다.
// 다만 스크린리더에는 이 값을 알려준다 — 그림만 있는 버튼은 눈으로 볼 수 없는
// 사람에게 아무것도 아니고, «캐릭터 3» 같은 자리 번호보다 실제 이름이 쓸모 있다.
// 눈으로 보는 사람에게만 이름을 감추는 것이 목적이다.

import type { Character } from './types.js';

/** 도트 한 칸의 화면 크기(px). 스프라이트 크기는 grid 폭 × 이 값이다 — 20 × 2 = 40px */
export const PIXEL_UNIT = 2;

/** 슬라임 여섯의 몸. 모양은 하나이고 팔레트만 다르다 — 고칠 때 한 벌로 고친다.
    O 외곽선 · D 그림자 · B 바탕 · L 밝음 · H 하이라이트 · R 아래 테두리 빛 · E 눈 · W 눈 반짝임 · P 볼 */
const SLIME_GRID = [
  '....................',
  '....................',
  '.........OO.........',
  '........OLBO........',
  '......OOLBBDOO......',
  '....OOLHHLBBDDOO....',
  '...OLHHLBBBBBBDDO...',
  '..OLHLBBBBBBBBBDDO..',
  '..OLLBBBBBBBBBBDDO..',
  '..OLHBBBBBBBBBBDDO..',
  '.OLLBBBBBBBBBBBBDDO.',
  '.OLBBBWEBBBBWEBBDDO.',
  '.OLBBBEEBBBBEEBBDDO.',
  '.OLBBBEEBBBBEEBBDDO.',
  'OBBBPPBBEBBEBBPPDDDO',
  'OBBBBBBBBEEBBBBBDDDO',
  'ODBBBBBBBBBBBBBDDDDO',
  'ODDBBBBBBBBBBDDDDDDO',
  'ODRRRRRRRRRRRRDDDDDO',
  '.OOOOOOOOOOOOOOOOOO.',
];

export const CHARACTERS: Character[] = [
  {
    id: 'slime-blue',
    name: '파랑 슬라임',
    palette: { O: '#1b1e5e', D: '#2f42c2', B: '#4f6ef0', L: '#86a2ff', H: '#f2f6ff', R: '#7a96ff', E: '#141638', W: '#ffffff', P: '#ff8fb8' },
    grid: SLIME_GRID,
  },
  {
    id: 'slime-mint',
    name: '민트 슬라임',
    palette: { O: '#0b3b3c', D: '#0b8c79', B: '#1fc398', L: '#7deeb9', H: '#f2fff2', R: '#5fe3c4', E: '#0c2a29', W: '#ffffff', P: '#ff8fa3' },
    grid: SLIME_GRID,
  },
  {
    id: 'slime-grape',
    name: '포도 슬라임',
    palette: { O: '#2a1263', D: '#5530c4', B: '#7d5cf0', L: '#bca2ff', H: '#fbf2ff', R: '#a68cff', E: '#1d0e45', W: '#ffffff', P: '#ff86c8' },
    grid: SLIME_GRID,
  },
  {
    id: 'slime-peach',
    name: '복숭아 슬라임',
    palette: { O: '#5e1026', D: '#cf2f50', B: '#f0605e', L: '#ffaa9c', H: '#fff5ea', R: '#ff9a9a', E: '#3a0b17', W: '#ffffff', P: '#ffc0d6' },
    grid: SLIME_GRID,
  },
  {
    id: 'slime-lemon',
    name: '레몬 슬라임',
    palette: { O: '#6a3407', D: '#e5860a', B: '#ffc21c', L: '#fff08a', H: '#fffdeb', R: '#ffe680', E: '#3d2206', W: '#ffffff', P: '#ff8c6e' },
    grid: SLIME_GRID,
  },
  {
    id: 'slime-ink',
    name: '먹물 슬라임',
    palette: { O: '#0a0c12', D: '#313842', B: '#535c67', L: '#8a939c', H: '#f0f4f8', R: '#7d8a98', E: '#06070b', W: '#ffffff', P: '#d77a9a' },
    grid: SLIME_GRID,
  },
  {
    id: 'pixel-ghost',
    name: '꼬마 유령',
    palette: { O: '#382868', E: '#271a52', S: '#8c84c6', M: '#b4addd', B: '#d8d5ee', L: '#f1ecf1', W: '#ffffff', P: '#f497bd' },
    grid: [
      '.......OOOOOO.......',
      '.....OOLLLBBBOO.....',
      '....OLLWWBBBBBMO....',
      '...OLLWBBBBBBBMMO...',
      '..OLLLBBBBBBBBBMSO..',
      '..OLLBBBBBBBBBBMSO..',
      '..OLLBBBBBBBBBBMSO..',
      '..OLBBWEBBBBWEBMSO..',
      '..OLBBEEBBBBEEBMSO..',
      '..OBBBEEBBBBEEBMSO..',
      '..OBPPBBEBBEBBPPSO..',
      '.OOBBBBBBEEBBBBMSOO.',
      'OLBBBBBBBBBBBBMMSMSO',
      'OMMBBBBBBBBBBBMMSSSO',
      '.OOMBBBBBBBBBBMSSOO.',
      '..OBBBBBBBBBBBMMSO..',
      '..OMBBMMBBBBMMMMSO..',
      '..OMMMOOMMMMOOMSSO..',
      '..OMSO..OMSO..OSSO..',
      '...OO....OO....OO...',
    ],
  },
  {
    id: 'pixel-frog',
    name: '개구리',
    palette: { O: '#0f3329', S: '#23895a', G: '#40c057', L: '#8ee05a', B: '#f6f2c0', Y: '#cdd98e', E: '#1b1f3b', W: '#ffffff', K: '#b9cde0', P: '#ff8fa0' },
    grid: [
      '...OOO........OOO...',
      '..OLLGO......OLLGO..',
      '.OLWWWGO....OLWWWGO.',
      '.OWWWEWO....OWWEWWO.',
      '.OWWEEWOOOOOOWEEWWO.',
      '.OWWEEKOLWGGOWEEWKO.',
      'OLOKKKOLLLGGGOKKKOSO',
      'OLLOOOLLGGGGGGOOOSSO',
      'OLLPPGGGGGGGGGGPPSSO',
      'OLGGOGGGGGGGGGGOGSSO',
      'OGGGGOOGGGGGGOOGGSSO',
      'OGGGGGGOOOOOOGGGGSSO',
      'OGGGGGGBBBBBBGGGGSSO',
      'OGGGGGBBBBBBBBGGSSSO',
      'OGGGGBBBBBBBBBYGSSSO',
      '.OSGGBBBBBBBBBYGGSO.',
      '.OSSGGYBBBBBBYYGSSO.',
      'OLGGSGGOOOOOOGGSGSSO',
      'OLGGGGSO....OLGGGSSO',
      '.OOOOOO......OOOOOO.',
    ],
  },
  {
    id: 'pixel-cat',
    name: '고양이',
    palette: { K: '#5e2518', O: '#e8780e', S: '#f2a12a', Y: '#ffd43b', L: '#fff2a6', P: '#ff9eaa', N: '#f0607a', E: '#2b1d3a', W: '#ffffff' },
    grid: [
      '...KK..........KK...',
      '..KLYK........KYSK..',
      '..KLPYK......KYPSK..',
      '.KLYPPYKKKKKKYPPYSK.',
      '.KLLYYYOYOOYOYYYSSK.',
      '.KLYYYYYYOOYYYYYYSK.',
      '.KYYYWEYYYYYYWEYYSK.',
      '.KOOYEEYYYYYYEEYOOK.',
      '.KYYYEEYYPNYYEEYYSK.',
      '.KYPPYYYKYYKYYYPPSK.',
      '..KSYYYYYKKYYYYYSK..',
      '...KKSSSSSSSSSSKK...',
      '....KLLYLLLLYYSK.KK.',
      '...KLYYYLLLLYYSSKOOK',
      '...KOOYYLLLLYYOOKYSK',
      '...KYYSSLLLLSSYSKYSK',
      '...KOSLLLSSLLLSOKOSK',
      '...KYSLLYSSLLYSSSSK.',
      '...KSSYYSKKYYSSSSK..',
      '....KKKKKKKKKKKKK...',
    ],
  },
  {
    id: 'pixel-bat',
    name: '박쥐',
    palette: { O: '#170a38', S: '#4b2fb0', V: '#845ef7', L: '#b9a2ff', H: '#fbf7ff', P: '#ff8ac4', M: '#6a3fd0', N: '#8f6cf0', F: '#3b2496' },
    grid: [
      '....................',
      '....................',
      '.......O....O.......',
      'O.....OPO..OPO.....O',
      'OO....OPLOOVPO....OO',
      'OFO...OPHLLVPO...OFO',
      'ONFO..OLLLVVSO..OFNO',
      'ONFNOOLLLVVVVSOONFNO',
      'ONFNNOLLVVVVVSOMNFMO',
      'OMFNMOVHOVVHOSOMMFMO',
      'OOFMMOVOOVVOOSOMMFOO',
      'O.FOMOVOOVVOOSOMOF.O',
      '..F.MOPVVOOVVPOM.F..',
      '..O.OOVVVHHVVSOO.O..',
      '.....OVVVVVVSSO.....',
      '......OVVVSSSO......',
      '.......OSSSSO.......',
      '........OOOO........',
      '........O..O........',
      '.......OO..OO.......',
    ],
  },
  {
    id: 'pixel-mush',
    name: '버섯',
    palette: { O: '#4a1730', r: '#c42a4c', R: '#fa5252', L: '#ff8f6b', W: '#fff5f5', s: '#e9ad9d', S: '#ffe8cc', G: '#a8685a', P: '#ff8fa0', E: '#2a1426' },
    grid: [
      '......OOOOOOOO......',
      '....OOLLWWWRRROO....',
      '...OLLLWWWWWRRRrO...',
      '..OLLLRWWWWsRRRrrO..',
      '.OLLRRRRWssRRRWWrrO.',
      '.OLWWRRRRRRRRWWWsrO.',
      'OLWWWRRRRRRRRRssrrrO',
      'ORssRRRRRRWWRRRRrrrO',
      'OrrRRRRRRRssRRRRrrrO',
      '.OrrrrrrrrrrrrrrrrO.',
      '..OGGGGGGGGGGGGGGO..',
      '...OOGssssssssGOO...',
      '....OWSSSSSSSssO....',
      '...OWSWESSSSWESsO...',
      '...OWSEESSSSEESsO...',
      '...OWSEESSSSEESsO...',
      '...OWPPSEEEESPPsO...',
      '...OWSSSSPPSSSssO...',
      '...OSSSsOOOOSSssO...',
      '....OOOO....OOOO....',
    ],
  },
  {
    id: 'pixel-robot',
    name: '로봇',
    palette: { O: '#1a1f3d', V: '#2a3870', S: '#7a87a8', M: '#c2cad8', L: '#e6eaee', W: '#ffffff', E: '#4dabf7', B: '#b5e6ff', R: '#fa5252', D: '#b02a4a' },
    grid: [
      '........OOOO........',
      '.......ORWRRO.......',
      '.......ORRDDO.......',
      '........OMSO........',
      '...OOOOOOOOOOOOOO...',
      '..OLWWLMMMMMMMMMSO..',
      '.OLMVVVVVVVVVVBBMSO.',
      '.OLVVWBVVVVVVWBVVSO.',
      '.OMVVBEVVVVVVBEVVSO.',
      '.OMVVEEVEVVEVEEVVSO.',
      '.OMMRVVVVEEVVVVRMSO.',
      '.OMMMMMMMMMMMMMSSSO.',
      '..OOOOOOOOOOOOOOOO..',
      '....OLMMMMMMMMSO....',
      '..OOOLMVRVVEVMSOOO..',
      '.OLMOLMVVVVVVMSOMSO.',
      '.OMSOLMMMMMMMMSOSSO.',
      '..OOOSSSSSSSSSSOOO..',
      '....OMMMSOOMMMSO....',
      '.....OOOO..OOOO.....',
    ],
  },
];

export const DEFAULT_CHARACTER_ID = CHARACTERS[0].id;

/**
 * id로 캐릭터를 찾는다. 없는 id(옛 저장값 등)면 기본값을 돌려준다 —
 * 캐릭터를 빼도 앱이 죽지 않아야 한다.
 */
export function findCharacter(id: string | null | undefined): Character {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

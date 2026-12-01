// 캐릭터 그리기
//
// 이미지 파일 없이 그린다. 도트 그림(characters.ts 의 grid)을 그 자리에서 SVG 한 장으로 옮겨
// 점 요소 하나의 배경으로 칠한다. 같은 색이 가로로 이어진 점은 사각형 하나로 묶는다.
//
// 요소 하나라 scale·translate 가 스프라이트 전체에 통째로 먹는다 (제자리 뛰기와 걷기 동작).
// 한때 점마다 box-shadow 하나를 얹었는데, 20×20 도트면 그림자가 수백 개라 원격 캐릭터가
// 여럿 걷는 화면에서 다시 그리는 값이 컸고 점 크기가 정수 px 가 아니면 틈이 났다.
// SVG 는 크기와 상관없이 점이 빈틈없이 붙는다(`shape-rendering: crispEdges`).

import { PIXEL_UNIT, findCharacter } from '../characters.js';
import type { Character } from '../types.js';

/** 도트 그림을 SVG data URI 로 옮긴다. 색마다 path 하나, 가로로 이어진 같은 색은 사각형 하나다 */
export function spriteDataUri({ grid, palette }: Pick<Character, 'grid' | 'palette'>): string {
  const width = Math.max(0, ...grid.map((row) => row.length));
  const paths = new Map<string, string>();
  grid.forEach((row, y) => {
    const cells = [...row];
    for (let x = 0; x < cells.length; ) {
      const color = palette[cells[x]];
      let end = x + 1;
      while (end < cells.length && cells[end] === cells[x]) end += 1;
      // 공백과 '.'(팔레트에 없는 글자)은 비운다
      if (color) paths.set(color, `${paths.get(color) ?? ''}M${x} ${y}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  });
  const body = [...paths].map(([color, d]) => `<path fill='${color}' d='${d}'/>`).join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${grid.length}' shape-rendering='crispEdges'>${body}</svg>`;
  return `data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}`;
}

/**
 * 캐릭터의 «몸통»을 그린다. 부르는 쪽은 이 요소를 껍데기에 넣기만 하면 된다.
 * 껍데기(.walker)가 위치를, 몸통이 뛰고 눌리는 동작을 맡는다.
 *
 * id 는 없어도 된다 — `findCharacter` 가 못 찾으면 기본 캐릭터로 되돌린다.
 * 캐릭터를 빼도 앱이 죽지 않아야 한다는 그 규칙이 여기까지 이어진다.
 */
export function createBody(id?: string | null): HTMLElement {
  const character = findCharacter(id);
  const body = document.createElement('span');
  body.className = 'walker__body';

  const dot = document.createElement('span');
  dot.className = 'walker__dot';
  dot.style.backgroundImage = `url("${spriteDataUri(character)}")`;
  const columns = Math.max(0, ...character.grid.map((row) => row.length));
  body.style.setProperty('--sprite-width', `${columns * PIXEL_UNIT}px`);
  body.style.setProperty('--sprite-height', `${character.grid.length * PIXEL_UNIT}px`);
  body.append(dot);
  return body;
}

/**
 * 껍데기 안의 몸통을 갈아 끼운다. 껍데기의 위치와 클래스는 건드리지 않는다 —
 * 워커가 그 요소를 붙잡고 움직이는 중일 수 있다.
 *
 * @param shell .walker 요소
 */
export function paintCharacter(shell: HTMLElement, id?: string | null): void {
  shell.querySelector('.walker__body')?.remove();
  // 그림자는 그대로 두고 몸통만 바꾼다
  shell.append(createBody(id));
}

/** 목록에 보여줄 미리보기. 움직이지 않는 정지 그림이다 */
export function createPreview(id?: string | null): HTMLElement {
  const preview = document.createElement('span');
  preview.className = 'character-card__figure';
  preview.append(createBody(id));
  return preview;
}

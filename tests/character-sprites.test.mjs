import test from 'node:test';
import assert from 'node:assert/strict';

const { CHARACTERS, PIXEL_UNIT, DEFAULT_CHARACTER_ID } = await import('../js/characters.js');
const { spriteDataUri } = await import('../js/ui/sprite.js');

const SIZE = 20;

test('캐릭터는 모두 20×20 도트 그림이고 40px 로 그려진다', () => {
  assert.equal(PIXEL_UNIT * SIZE, 40);
  assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, CHARACTERS.length, 'id 는 겹치지 않는다');
  assert.equal(DEFAULT_CHARACTER_ID, 'slime-blue', '서버의 DEFAULT_CHARACTER_ID 와 같다');
  for (const { id, grid, palette } of CHARACTERS) {
    assert.equal(grid.length, SIZE, `${id} 줄 수`);
    for (const [y, row] of grid.entries()) {
      assert.equal(row.length, SIZE, `${id} ${y}번 줄 폭`);
      for (const cell of row) assert.ok(cell === '.' || cell in palette, `${id} 의 '${cell}' 은 팔레트에 있다`);
    }
    const keys = Object.keys(palette);
    assert.ok(keys.length <= 10, `${id} 는 10색 이하다`);
    for (const key of keys) {
      assert.match(palette[key], /^#[0-9a-f]{6}$/i, `${id} ${key}`);
      assert.ok(grid.some((row) => row.includes(key)), `${id} 의 팔레트 '${key}' 는 쓰인다`);
    }
    // 발이 그림자에 닿는다 — 바닥 줄이 비면 떠 보인다
    assert.match(grid[SIZE - 1], /[^.]/, `${id} 는 바닥 줄에 선다`);
  }
});

test('슬라임 여섯은 같은 몸에 팔레트만 다르다', () => {
  const slimes = CHARACTERS.filter((c) => c.id.startsWith('slime-'));
  assert.equal(slimes.length, 6);
  for (const slime of slimes) {
    assert.deepEqual(slime.grid, slimes[0].grid, slime.id);
    assert.deepEqual(Object.keys(slime.palette).sort(), Object.keys(slimes[0].palette).sort(), slime.id);
  }
});

test('spriteDataUri 는 같은 색이 이어진 점을 사각형 하나로 묶고 빈 점은 그리지 않는다', () => {
  const uri = spriteDataUri({ grid: ['AA.B', '.AAA'], palette: { A: '#112233', B: '#ffffff' } });
  assert.ok(uri.startsWith('data:image/svg+xml,'));
  const svg = decodeURIComponent(uri.slice('data:image/svg+xml,'.length));
  assert.match(svg, /viewBox='0 0 4 2'/);
  assert.match(svg, /shape-rendering='crispEdges'/);
  assert.match(svg, /<path fill='#112233' d='M0 0h2v1h-2zM1 1h3v1h-3z'\/>/);
  assert.match(svg, /<path fill='#ffffff' d='M3 0h1v1h-1z'\/>/);
  assert.equal((svg.match(/<path /g) ?? []).length, 2, '색마다 path 하나');
  // CSS url("…") 안에 그대로 넣을 수 있어야 한다
  assert.doesNotMatch(uri, /["#<>]/);
});

test('40px 스프라이트는 34px 껍데기에서도 가운데에 선다 — 넘친 열이 왼쪽에 붙으면 그림자·선택점보다 3px 오른쪽이다', async () => {
  const { DESKTOP, loadStyles, node, valueOf } = await import('./css-cascade.mjs');
  const rules = await loadStyles(['css/style.css', 'css/voxel-theme.css']);
  // 퀴즈 무대(#arena-character)·원격 캐릭터는 --walker-width 34px 껍데기다
  const body = node('span.walker__body', node('div.walker', node('body')));
  assert.equal(valueOf(rules, body, 'display', DESKTOP), 'grid');
  assert.equal(valueOf(rules, body, 'justify-content', DESKTOP), 'center');
});

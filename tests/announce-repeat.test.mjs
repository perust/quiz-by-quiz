import test from 'node:test';
import assert from 'node:assert/strict';

// 같은 글을 다시 넣으면 스크린리더가 읽지 않는다 — 문항마다 «시간이 얼마 남지 않았어요»가 2번째부터 조용했다
const region = { textContent: '' };
globalThis.document = { getElementById: (id) => (id === 'announcer' ? region : null) };
const { announce } = await import('../js/ui/screens.js');

test('같은 안내를 다시 하면 비웠다가 다시 넣어 또 읽힌다', async () => {
  announce('시간이 얼마 남지 않았어요.');
  assert.equal(region.textContent, '시간이 얼마 남지 않았어요.');
  announce('시간이 얼마 남지 않았어요.');
  assert.equal(region.textContent, '');
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(region.textContent, '시간이 얼마 남지 않았어요.');
});

test('비운 사이 다른 안내가 오면 그것을 덮지 않는다', async () => {
  announce('다음 문제');
  announce('다음 문제');
  announce('정답이에요.');
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(region.textContent, '정답이에요.');
});

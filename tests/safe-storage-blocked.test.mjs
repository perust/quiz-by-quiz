import test from 'node:test';
import assert from 'node:assert/strict';

// 사이트 데이터를 막으면 `window.localStorage` 조회 자체가 SecurityError를 던진다.
// safe-storage.js는 불러올 때 한 번 저장소를 고르므로 이 파일은 따로 둔다
globalThis.window = {
  get localStorage() {
    throw new DOMException('Access is denied for this document.', 'SecurityError');
  },
};
const originalWarn = console.warn;
console.warn = () => {};
const { safeStorage, isPersistent } = await import('../js/storage/safe-storage.js');
console.warn = originalWarn;

test('저장소 조회가 던져도 모듈이 뜨고 메모리 저장소로 이어 간다', () => {
  assert.equal(isPersistent, false);
  safeStorage.setItem('k', 'v');
  assert.equal(safeStorage.getItem('k'), 'v');
});

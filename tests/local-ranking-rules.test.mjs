import test from 'node:test';
import assert from 'node:assert/strict';

// 상위 10개만 남기고 밀려난 기록은 지운다 (FR-6.4). 비교나 경계가 뒤집히면 최고 기록이 사라진다
const { placeRecord, selectRanking, bestScore } = await import('../js/core/ranking.js');

const target = { mode: 'category', category: 'science' };
const record = (id, score, playedAt = '2026-11-01T00:00:00Z', extra = {}) => ({
  id, nickname: 'n', mode: 'category', category: 'science', score,
  correctCount: 0, totalCount: 10, durationMs: 1, playedAt, ...extra,
});
const board = () => Array.from({ length: 10 }, (_, i) => record(`r${i}`, 100 - i * 10));

test('10위 밖 점수는 남지 않고 순위는 11위다', () => {
  const placed = placeRecord(board(), record('new', 5));
  assert.equal(placed.rank, 11);
  assert.equal(placed.kept, false);
  assert.equal(placed.ranking.length, 10);
  assert.ok(!placed.ranking.some((item) => item.id === 'new'));
});

test('높은 점수는 끼어들고 꼴찌가 밀려난다', () => {
  const placed = placeRecord(board(), record('new', 95));
  assert.equal(placed.rank, 2);
  assert.equal(placed.kept, true);
  assert.deepEqual(placed.ranking.map((item) => item.score), [100, 95, 90, 80, 70, 60, 50, 40, 30, 20]);
});

test('동점이면 먼저 낸 기록이 앞이고, 시각이 깨진 기록은 맨 뒤다', () => {
  const records = [record('later', 50, '2026-11-02T00:00:00Z'), record('broken', 50, 'not-a-date')];
  const placed = placeRecord(records, record('earlier', 50, '2026-11-01T00:00:00Z'));
  assert.deepEqual(placed.ranking.map((item) => item.id), ['earlier', 'later', 'broken']);
});

test('다른 분야·모드의 기록은 섞지 않는다', () => {
  const others = [record('math', 999, undefined, { category: 'history' }), record('all', 999, undefined, { mode: 'all', category: null })];
  assert.deepEqual(selectRanking([...others, record('mine', 10)], target).map((item) => item.id), ['mine']);
  assert.equal(bestScore(others, target), null);
});

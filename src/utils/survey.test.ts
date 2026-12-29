import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSurveyStats } from './survey';
import type { CustomerSurvey } from '../types';

function makeSurvey(id: string, rating: number): CustomerSurvey {
  return {
    id,
    customerName: `Pelanggan ${id}`,
    rating,
    comment: '',
    createdAt: '2026-12-29T00:00:00.000Z',
  };
}

test('computeSurveyStats returns zeroed metrics for empty survey list', () => {
  const stats = computeSurveyStats([]);
  assert.equal(stats.total, 0);
  assert.equal(stats.average, 0);
  assert.deepEqual(
    stats.breakdown.map((b) => [b.rating, b.count, b.percent]),
    [
      [5, 0, 0],
      [4, 0, 0],
      [3, 0, 0],
      [2, 0, 0],
      [1, 0, 0],
    ]
  );
});

test('computeSurveyStats calculates rounded average and star distribution accurately', () => {
  const stats = computeSurveyStats([
    makeSurvey('1', 5),
    makeSurvey('2', 5),
    makeSurvey('3', 4),
    makeSurvey('4', 2),
  ]);
  assert.equal(stats.total, 4);
  assert.equal(stats.average, 4);
  assert.deepEqual(
    stats.breakdown.map((b) => [b.rating, b.count, b.percent]),
    [
      [5, 2, 50],
      [4, 1, 25],
      [3, 0, 0],
      [2, 1, 25],
      [1, 0, 0],
    ]
  );
});

test('computeSurveyStats ignores out-of-range ratings safely', () => {
  const stats = computeSurveyStats([
    makeSurvey('ok', 5),
    makeSurvey('bad-low', 0),
    makeSurvey('bad-high', 9),
  ]);
  assert.equal(stats.total, 1);
  assert.equal(stats.average, 5);
  assert.equal(stats.breakdown[0].percent, 100);
});

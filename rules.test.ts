import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { evaluate, sample } from './rules.ts';

const raw = { amountCents: 4500, typicalCents: 4500, attempts: 1, newPayee: false, exception: false };
const rows = [
  { ...raw, id: 'found', amountCents: 60_000, attempts: 3, newPayee: true, exception: true },
  { ...raw, id: 'false', attempts: 3, newPayee: true },
  { ...raw, id: 'missed', newPayee: true, exception: true },
  { ...raw, id: 'clear' },
];

test('threshold equality counts a flag and the four outcomes reconcile', () => {
  const { metrics, count } = evaluate(rows, 45);
  assert.deepEqual(metrics, { threshold: 45, truePositive: 1, falsePositive: 1, falseNegative: 1,
    trueNegative: 1, flagged: 2, precision: 0.5, recall: 0.5 });
  assert.equal(count, 4);
});

test('undefined ratios remain distinct from zero', () => {
  const noneFlagged = evaluate(rows, 101).metrics;
  assert.equal(noneFlagged.precision, null);
  assert.equal(noneFlagged.recall, 0);
  assert.equal(evaluate([rows[3]], 0).metrics.recall, null);
});

test('seeded chronological sample is stable and workload cannot grow with threshold', () => {
  const first = sample();
  assert.deepEqual(first, sample());
  const { curve } = evaluate(first.slice(240), 45);
  for (let index = 1; index < curve.length; index++) {
    assert.ok(curve[index].flagged <= curve[index - 1].flagged);
  }
});

test('rejects malformed labels, duplicate IDs and impossible thresholds', () => {
  assert.throws(() => evaluate([{ ...rows[0], exception: 'yes' }], 10), /booleans/);
  assert.throws(() => evaluate([rows[0], rows[0]], 10), /unique/);
  assert.throws(() => evaluate(rows, 102), /threshold/);
});

test('CLI uses the held-out cohort and returns exact counts', () => {
  const result = JSON.parse(execFileSync(process.execPath, ['app.ts', 'demo', '45', 'holdout'], {
    encoding: 'utf8', timeout: 10_000,
  }));
  assert.equal(result.count, 160);
  assert.deepEqual(result.metrics, evaluate(sample().slice(240), 45).metrics);
});

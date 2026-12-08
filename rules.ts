export interface Transaction {
  id: string;
  amountCents: number;
  typicalCents: number;
  attempts: number;
  newPayee: boolean;
  exception: boolean;
}

export const RULES = [
  { label: 'Amount at least triple typical', points: 35, test: (row: Transaction) => row.amountCents >= 3 * row.typicalCents },
  { label: 'At least three recent attempts', points: 25, test: (row: Transaction) => row.attempts >= 3 },
  { label: 'New payee', points: 20, test: (row: Transaction) => row.newPayee },
  { label: 'Amount of at least $500', points: 20, test: (row: Transaction) => row.amountCents >= 50_000 },
];

const fields = ['id', 'amountCents', 'typicalCents', 'attempts', 'newPayee', 'exception'];

export function validate(value: unknown): Transaction[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 2000) {
    throw new Error('Supply an array of 1 to 2,000 transactions.');
  }
  const identifiers = new Set<string>();
  for (const row of value) {
    if (row === null || typeof row !== 'object' || Object.keys(row).length !== fields.length
        || !fields.every((name) => Object.hasOwn(row, name))) {
      throw new Error('Each transaction needs exactly the six documented fields.');
    }
    if (typeof row.id !== 'string' || !/^[A-Za-z0-9_-]{1,24}$/.test(row.id) || identifiers.has(row.id)) {
      throw new Error('Use unique transaction IDs of 1 to 24 letters or digits, hyphens, or underscores.');
    }
    identifiers.add(row.id);
    for (const field of ['amountCents', 'typicalCents', 'attempts']) {
      const maximum = field === 'attempts' ? 100 : 100_000_000;
      if (!Number.isInteger(row[field]) || row[field] < 1 || row[field] > maximum) {
        throw new Error('Invalid ' + field + ' for ' + row.id + '.');
      }
    }
    if (typeof row.newPayee !== 'boolean' || typeof row.exception !== 'boolean') {
      throw new Error('Payee and exception indicators must be booleans.');
    }
  }
  return value;
}

function flaggedScore(row: Transaction) {
  const hits = RULES.filter((rule) => rule.test(row));
  return { ...row, score: hits.reduce((sum, rule) => sum + rule.points, 0),
    reasons: hits.map(({ label, points }) => ({ label, points })) };
}

type Scored = ReturnType<typeof flaggedScore>;

function outcome(row: Scored, threshold: number) {
  return (row.score >= threshold)
    ? (row.exception ? 'truePositive' : 'falsePositive')
    : (row.exception ? 'falseNegative' : 'trueNegative');
}

function measure(rows: Scored[], threshold: number) {
  const counts = { truePositive: 0, falsePositive: 0, falseNegative: 0, trueNegative: 0 };
  for (const row of rows) counts[outcome(row, threshold)]++;
  const flagged = counts.truePositive + counts.falsePositive;
  const positives = counts.truePositive + counts.falseNegative;
  return { threshold, ...counts, flagged, precision: flagged ? counts.truePositive / flagged : null,
    recall: positives ? counts.truePositive / positives : null };
}

export function evaluate(input: unknown, threshold: number) {
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 101) {
    throw new Error('Choose a whole threshold from 0 to 101.');
  }
  const scored = validate(input).map(flaggedScore);
  const metrics = measure(scored, threshold);
  const curve = [...Array.from({ length: 21 }, (_, index) => index * 5), 101]
    .map((point) => measure(scored, point));
  const rows = scored.map((row) => ({ ...row, outcome: outcome(row, threshold) }))
    .sort((left, right) => right.score - left.score || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  return { count: rows.length, metrics, curve, rows };
}

export function sample() {
  let seed = 176_431;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x1_0000_0000;
  }
  return Array.from({ length: 400 }, (_, index) => {
    const exception = random() < (index < 240 ? 0.16 : 0.2);
    const typicalCents = 3000 + Math.floor(random() * 15_000);
    const multiplier = 0.5 + random() * (exception ? 5.8 : 3.8);
    const newPayee = random() < (exception ? 0.53 : 0.22);
    const attempts = 1 + Math.floor(random() * (exception ? 5 : 4));
    return { id: 'TX-' + String(index + 1).padStart(4, '0'), typicalCents,
      amountCents: Math.floor(typicalCents * multiplier), newPayee, attempts, exception };
  });
}

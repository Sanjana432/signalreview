const field = (id) => document.getElementById(id);
const controls = field('controls');
const threshold = field('threshold');
const filter = field('filter');
const run = controls.querySelector('button');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const fraction = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const labels = {
  truePositive: 'Found exception', falsePositive: 'False alert',
  falseNegative: 'Missed exception', trueNegative: 'Correctly cleared',
};
let report;

function make(tag, text, style) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (style) element.className = style;
  return element;
}

function ratio(value) {
  return value === null ? '—' : fraction.format(value);
}

function updateRows() {
  if (!report) return;
  const matching = report.rows.filter((row) => !filter.value || row.outcome === filter.value);
  const visible = matching.slice(0, 40);
  const rows = visible.map((row) => {
    const result = make('tr');
    const id = make('th', row.id);
    id.scope = 'row';
    const evidence = row.reasons.map(({ label, points }) => label + ' +' + points).join(' · ') || 'No rules triggered';
    const warn = row.outcome === 'falsePositive' || row.outcome === 'falseNegative';
    result.append(id, make('td', money.format(row.amountCents / 100)), make('td', row.score),
      make('td', labels[row.outcome], warn ? 'warn' : ''), make('td', evidence));
    return result;
  });
  if (!rows.length) {
    const empty = make('tr');
    const note = make('td', 'No transactions in this outcome.');
    note.colSpan = 5;
    empty.append(note);
    rows.push(empty);
  }
  field('rows').replaceChildren(...rows);
  field('rows-count').textContent = visible.length + ' of ' + matching.length + ' transactions shown, highest score first.';
}

function show(data) {
  report = data;
  const { metrics } = data;
  field('metrics').replaceChildren(...Object.entries({ 'Flagged for review': metrics.flagged + ' / ' + data.count,
    Precision: ratio(metrics.precision), Recall: ratio(metrics.recall) }).map(([name, value]) => {
    const card = make('article');
    card.append(make('span', name), make('strong', value));
    return card;
  }));
  field('outcomes').replaceChildren(...Object.entries(labels).map(([key, label]) => {
    const item = make('div');
    item.append(make('dt', label), make('dd', metrics[key]));
    return item;
  }));
  const points = data.curve.filter(({ threshold }) => threshold % 20 === 0 || threshold === 101 || threshold === metrics.threshold);
  if (!points.some(({ threshold }) => threshold === metrics.threshold)) points.push(metrics);
  points.sort((a, b) => a.threshold - b.threshold);
  field('curve').replaceChildren(...points.map((point) => {
    const button = make('button', undefined, 'curve');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(point.threshold === metrics.threshold));
    button.setAttribute('aria-label', 'Threshold ' + point.threshold + ': ' + point.flagged + ' flagged');
    const track = make('span', undefined, 'track');
    track.setAttribute('aria-hidden', 'true');
    const bar = make('span');
    bar.style.width = (100 * point.flagged / data.count) + '%';
    track.append(bar);
    button.append(make('span', point.threshold), track, make('span', point.flagged + ' flagged'));
    button.addEventListener('click', () => {
      threshold.value = point.threshold;
      field('setting').value = point.threshold;
      evaluate();
    });
    return button;
  }));
  field('report').hidden = false;
  updateRows();
  field('status').textContent = 'Threshold ' + metrics.threshold + ' evaluated. ' + metrics.falseNegative + ' exceptions missed.';
}

async function evaluate() {
  if (run.disabled) return;
  run.disabled = true;
  field('status').dataset.error = 'false';
  field('status').textContent = 'Evaluating transactions…';
  try {
    const response = await fetch('/api/evaluate?' + new URLSearchParams({ cohort: field('cohort').value, threshold: threshold.value }));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to evaluate this threshold.');
    show(data);
  } catch (error) {
    field('status').dataset.error = 'true';
    field('status').textContent = error.message;
  } finally {
    run.disabled = false;
  }
}

threshold.addEventListener('input', () => { field('setting').value = threshold.value; });
controls.addEventListener('submit', (event) => { event.preventDefault(); evaluate(); });
filter.addEventListener('change', updateRows);
evaluate();

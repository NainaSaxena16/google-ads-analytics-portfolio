// Small chart helpers for the dashboard. No library is needed.
const BLUE = '#2878d7', GREY = '#adb1b5';
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const divide = (a, b) => b ? a / b : null;
const whole = v => v == null ? '–' : Math.round(v).toLocaleString('en-US');
const fixed = digits => v => v == null ? '–' : v.toFixed(digits);
const percent = digits => v => v == null ? '–' : (v * 100).toFixed(digits) + '%';
const signed = v => v == null ? '–' : (v > 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
const day = iso => new Date(iso + 'T00:00:00Z');
const dayLabel = iso => day(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

async function loadCsv(name) {
  const answer = await fetch('../report-data/' + name + '.csv');
  if (!answer.ok) throw new Error(name + '.csv: ' + answer.status);
  const [head, ...lines] = (await answer.text()).replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(line => line.replace(/"/g, '').split(','));
  return lines.map(cells => Object.fromEntries(head.map((key, i) => [key, /^-?\d+(\.\d+)?$/.test(cells[i]) ? Number(cells[i]) : cells[i]])));
}

function svg(tag, attributes, parent, text) {
  const node = document.createElementNS(NS, tag);
  for (const key in attributes) node.setAttribute(key, attributes[key]);
  if (text != null) node.textContent = text;
  if (parent) parent.append(node);
  return node;
}

function html(tag, parent, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  if (parent) parent.append(node);
  return node;
}

// Tooltip
const tip = html('div', document.body, null, 'tip');
function showTip(event, title, lines) {
  tip.replaceChildren();
  html('strong', tip, title);
  lines.forEach(line => html('div', tip, line));
  tip.style.display = 'block';
  tip.style.left = Math.max(8, Math.min(event.clientX + 14, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = Math.max(8, event.clientY - tip.offsetHeight - 12) + 'px';
}
const hideTip = () => { tip.style.display = 'none'; };

// Every chart is drawn again when its box changes size
const drawings = new Map();
const watcher = new ResizeObserver(entries => entries.forEach(entry => redraw(entry.target)));
function redraw(box) {
  const paint = drawings.get(box);
  if (!paint || !box.clientWidth) return;
  box.replaceChildren();
  paint(box, box.clientWidth, box.clientHeight);
}
function chart(id, paint) {
  const box = $(id);
  drawings.set(box, paint);
  redraw(box);
  watcher.observe(box);
}
function canvas(box, width, height, label) {
  return svg('svg', { width, height, role: 'img', 'aria-label': label }, box);
}
function legend(box, series) {
  if (series.length < 2) return 0;
  const list = html('div', box, null, 'legend');
  series.forEach(s => { const item = html('span', list, s.name); item.style.setProperty('--dot', s.color); });
  return list.offsetHeight;
}
function describe(rows, series, format) {
  return rows.map(r => r.label + ': ' + series.map((s, i) => (series.length > 1 ? s.name + ' ' : '') + format(r.values[i])).join(', ')).join('; ');
}
function wrap(text, x, y, parent, width) {
  const lines = [''];
  text.split(' ').forEach(word => {
    const last = lines.length - 1;
    if (lines[last] && (lines[last] + ' ' + word).length * 6.2 > width) lines.push(word);
    else lines[last] = (lines[last] + ' ' + word).trim();
  });
  const node = svg('text', { x, y, class: 'axis', 'text-anchor': 'middle' }, parent);
  lines.forEach((line, i) => svg('tspan', { x, dy: i ? 13 : 0 }, node, line));
}
function interact(node, row, series, format, onPick) {
  node.addEventListener('pointermove', e => showTip(e, row.label, series.map((s, i) => s.name + ': ' + format(row.values[i]))));
  node.addEventListener('pointerleave', hideTip);
  if (onPick) { node.style.cursor = 'pointer'; node.addEventListener('click', () => { hideTip(); onPick(row.label); }); }
}

// rows: [{ label, values: [one per series] }]
function barChart(id, rows, series, format, onPick) {
  chart(id, (box, width, height) => {
    const g = canvas(box, width, height, describe(rows, series, format));
    const left = Math.max(...rows.map(r => r.label.length)) * 6.3 + 14, right = 48;
    const top = Math.max(...rows.map(r => r.values[0] || 0)) || 1;
    const step = Math.min(height / rows.length, 60), start = (height - step * rows.length) / 2;
    rows.forEach((row, i) => {
      const y = start + i * step, length = (row.values[0] || 0) / top * (width - left - right);
      const part = svg('g', {}, g);
      svg('rect', { x: 0, y, width, height: step, fill: 'transparent' }, part);
      svg('text', { x: left - 8, y: y + step / 2 + 4, class: 'axis', 'text-anchor': 'end' }, part, row.label);
      svg('rect', { x: left, y: y + step * 0.12, width: length, height: step * 0.76, fill: series[0].color, class: 'mark' }, part);
      svg('text', { x: left + length + 6, y: y + step / 2 + 4, class: 'value' }, part, format(row.values[0]));
      interact(part, row, series, format, onPick);
    });
  });
}

function columnChart(id, rows, series, format, onPick) {
  chart(id, (box, width, height) => {
    height -= legend(box, series);
    const g = canvas(box, width, height, describe(rows, series, format));
    const base = height - 32, top = Math.max(...rows.flatMap(r => r.values.map(v => v || 0))) || 1;
    const step = Math.min(width / rows.length, 190), start = (width - step * rows.length) / 2;
    const bar = Math.min(step * 0.78 / series.length, 68), small = bar < 26 && series.length > 1;
    rows.forEach((row, i) => {
      const middle = start + (i + 0.5) * step, part = svg('g', {}, g);
      svg('rect', { x: middle - step / 2, y: 0, width: step, height, fill: 'transparent' }, part);
      row.values.forEach((v, k) => {
        const size = (v || 0) / top * (base - 24), x = middle - bar * series.length / 2 + k * bar;
        svg('rect', { x: x + 0.5, y: base - size, width: bar - 1, height: size, fill: series[k].color, class: 'mark' }, part);
        if (v != null) svg('text', { x: x + bar / 2, y: base - size - 6, class: small ? 'value small' : 'value', 'text-anchor': 'middle' }, part, format(v));
      });
      wrap(row.label, middle, base + 15, part, step);
      interact(part, row, series, format, onPick);
    });
  });
}

function niceStep(range, count) {
  const raw = range / count, power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= raw);
}

function lineChart(id, rows, series, format, bottom, axisFormat) {
  chart(id, (box, width, height) => {
    height -= legend(box, series);
    const g = canvas(box, width, height, describe(rows, series, format));
    const left = 44, right = 26, base = height - 24, head = 12;
    const highest = Math.max(...rows.flatMap(r => r.values.map(v => v || 0)));
    const step = niceStep((highest - bottom) || 1, 4), top = bottom + Math.ceil((highest - bottom) / step) * step || 1;
    const x = i => left + i / (rows.length - 1) * (width - left - right);
    const y = v => base - (v - bottom) / (top - bottom) * (base - head);
    for (let v = bottom; v <= top + step / 100; v += step) {
      svg('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), class: 'grid' }, g);
      svg('text', { x: left - 8, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, g, (axisFormat || format)(v));
    }
    const every = Math.ceil(rows.length / ((width - left) / 62));
    rows.forEach((row, i) => { if (i % every === 0) svg('text', { x: x(i), y: height - 6, class: 'axis', 'text-anchor': 'middle' }, g, row.label); });
    series.forEach((s, k) => {
      let path = '', pen = 'M';
      rows.forEach((row, i) => { if (row.values[k] == null) pen = 'M'; else { path += pen + x(i) + ' ' + y(row.values[k]); pen = 'L'; } });
      svg('path', { d: path, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
    });
    const cursor = svg('g', { visibility: 'hidden' }, g);
    const rule = svg('line', { y1: head, y2: base, class: 'cursor' }, cursor);
    const dots = series.map(s => svg('circle', { r: 4.5, fill: s.color, stroke: '#fff', 'stroke-width': 2 }, cursor));
    const area = svg('rect', { x: left - 10, y: 0, width: width - left, height, fill: 'transparent' }, g);
    area.addEventListener('pointermove', e => {
      const place = (e.clientX - g.getBoundingClientRect().left - left) / (width - left - right) * (rows.length - 1);
      const i = Math.max(0, Math.min(rows.length - 1, Math.round(place)));
      cursor.setAttribute('visibility', 'visible');
      rule.setAttribute('x1', x(i)); rule.setAttribute('x2', x(i));
      dots.forEach((dot, k) => {
        const v = rows[i].values[k];
        dot.setAttribute('visibility', v == null ? 'hidden' : 'inherit');
        if (v != null) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(v)); }
      });
      showTip(e, rows[i].label, series.map((s, k) => s.name + ': ' + format(rows[i].values[k])));
    });
    area.addEventListener('pointerleave', () => { hideTip(); cursor.setAttribute('visibility', 'hidden'); });
  });
}

// points: [{ label, x, y }]
function scatterChart(id, points, xName, yName, xFormat, yFormat) {
  chart(id, (box, width, height) => {
    const g = canvas(box, width, height, points.map(p => p.label + ': ' + xName + ' ' + xFormat(p.x) + ', ' + yName + ' ' + yFormat(p.y)).join('; '));
    const left = 48, right = 24, base = height - 40, head = 14;
    const scale = values => {
      const low = Math.min(...values), high = Math.max(...values), step = niceStep((high - low) || 1, 4);
      return { low: Math.max(0, Math.floor((low - step * 0.2) / step) * step), high: Math.ceil((high + step * 0.1) / step) * step, step };
    };
    const sx = scale(points.map(p => p.x)), sy = scale(points.map(p => p.y));
    const x = v => left + (v - sx.low) / (sx.high - sx.low) * (width - left - right);
    const y = v => base - (v - sy.low) / (sy.high - sy.low) * (base - head);
    for (let v = sx.low; v <= sx.high + sx.step / 100; v += sx.step) {
      svg('line', { x1: x(v), x2: x(v), y1: head, y2: base, class: 'grid' }, g);
      svg('text', { x: x(v), y: base + 16, class: 'axis', 'text-anchor': 'middle' }, g, xFormat(v));
    }
    for (let v = sy.low; v <= sy.high + sy.step / 100; v += sy.step) {
      svg('line', { x1: left, x2: width - right, y1: y(v), y2: y(v), class: 'grid' }, g);
      svg('text', { x: left - 8, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, g, sy.step < 1 ? v.toFixed(1) : whole(v));
    }
    svg('text', { x: (left + width - right) / 2, y: height - 6, class: 'axis', 'text-anchor': 'middle' }, g, xName);
    svg('text', { x: 11, y: (head + base) / 2, class: 'axis', 'text-anchor': 'middle', transform: 'rotate(-90 11 ' + (head + base) / 2 + ')' }, g, yName);
    // Put each name where it does not cover a dot or another name
    const taken = points.map(p => ({ l: x(p.x) - 7, r: x(p.x) + 7, t: y(p.y) - 7, b: y(p.y) + 7 }));
    points.forEach(p => {
      const cx = x(p.x), cy = y(p.y), w = p.label.length * 6.2, options = [[cx - w / 2, cy + 19], [cx - w / 2, cy - 10], [cx + 10, cy + 4], [cx - w - 10, cy + 4]];
      const area = ([a, b]) => ({ l: a, r: a + w, t: b - 10, b: b + 2 });
      const free = o => { const q = area(o); return q.l > left && q.r < width && q.b < base && !taken.some(t => q.l < t.r && q.r > t.l && q.t < t.b && q.b > t.t); };
      const spot = options.find(free) || options[0];
      taken.push(area(spot));
      const part = svg('g', {}, g);
      svg('circle', { cx, cy, r: 6, fill: BLUE, stroke: '#fff', 'stroke-width': 1.5, class: 'mark' }, part);
      svg('text', { x: spot[0], y: spot[1], class: 'value' }, part, p.label);
      part.addEventListener('pointermove', e => showTip(e, p.label, [xName + ': ' + xFormat(p.x), yName + ': ' + yFormat(p.y)]));
      part.addEventListener('pointerleave', hideTip);
    });
  });
}

function cards(id, items) {
  $(id).replaceChildren();
  items.forEach(([name, value]) => { const card = html('div', $(id), null, 'card'); html('b', card, value); html('span', card, name); });
}

function slicer(id, values, onChange) {
  const list = $(id);
  ['All', ...values].forEach(value => html('option', list, value).value = value);
  list.addEventListener('change', onChange);
  // Click a bar to filter, click it again to show everything
  return value => { list.value = list.value === value ? 'All' : value; onChange(); };
}

function tabs(onShow) {
  const buttons = [...document.querySelectorAll('nav button')];
  const show = button => {
    buttons.forEach(b => { b.setAttribute('aria-selected', b === button); $(b.dataset.page).hidden = b !== button; });
    onShow();
  };
  buttons.forEach(b => b.addEventListener('click', () => { history.replaceState(null, '', '#' + b.dataset.page); show(b); }));
  show(buttons.find(b => '#' + b.dataset.page === location.hash) || buttons[0]);
}

function start(run) {
  run().then(() => $('loading').remove()).catch(error => { $('loading').textContent = 'The data could not be loaded. Please reload the page. (' + error.message + ')'; });
}

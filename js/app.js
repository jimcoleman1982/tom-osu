/* Genesis Family Tree — layout, rendering and pan/zoom board. No dependencies. */
(() => {
  'use strict';

  const PEOPLE = window.GENESIS_PEOPLE || [];
  const byId = new Map(PEOPLE.map((p) => [p.id, p]));

  // ---------- Geometry ----------
  const CARD_W = 176;
  const CARD_H = 72;
  const GHOST_W = 150;
  const PAIR_GAP = 22;    // between a husband and his wives
  const SIB_GAP = 22;     // between siblings
  const COUSIN_GAP = 40;  // between neighbouring families further down
  const ROW_H = 200;      // distance between generations
  const PAD = 140;        // world padding
  const OPEN_W = 400;

  const BRANCHES = {
    adam: 'Adam & Eve',
    cain: 'Line of Cain',
    seth: 'Line of Seth',
    japheth: 'Japheth',
    ham: 'Ham',
    shem: 'Shem',
    terah: 'Nahor, Haran & Lot',
    abraham: 'Abraham & Isaac',
    ishmael: 'Ishmael & Keturah',
    edom: 'Esau (Edom)',
    israel: 'Jacob (Israel)',
  };
  const BRANCH_ROOTS = {
    adam: 'adam', eve: 'adam', abel: 'adam', cain: 'cain', seth: 'seth',
    japheth: 'japheth', ham: 'ham', shem: 'shem',
    nahor: 'terah', haran: 'terah', abraham: 'abraham',
    ishmael: 'ishmael', zimran: 'ishmael', jokshan: 'ishmael', medan: 'ishmael',
    midian: 'ishmael', ishbak: 'ishmael', shuah: 'ishmael',
    esau: 'edom', jacob: 'israel',
  };
  // Wives in the order their children should appear (matches birth order in Genesis).
  const SPOUSE_ORDER = {
    jacob: ['leah', 'bilhah', 'zilpah', 'rachel'],
    esau: ['adah_e', 'basemath', 'oholibamah'],
  };

  // ---------- Relationships ----------
  const childrenOf = new Map();
  const spousesOf = new Map();
  for (const p of PEOPLE) {
    if (p.father) push(childrenOf, p.father, p);
    if (p.spouseOf) push(spousesOf, p.spouseOf, p);
  }
  for (const [h, order] of Object.entries(SPOUSE_ORDER)) {
    spousesOf.set(h, order.map((id) => byId.get(id)));
  }
  function push(map, k, v) { (map.get(k) || map.set(k, []).get(k)).push(v); }

  const branchMemo = new Map();
  function branchOf(p) {
    if (branchMemo.has(p.id)) return branchMemo.get(p.id);
    const b = BRANCH_ROOTS[p.id]
      || (p.spouseOf ? branchOf(byId.get(p.spouseOf))
        : p.father ? branchOf(byId.get(p.father)) : 'adam');
    branchMemo.set(p.id, b);
    return b;
  }
  const genMemo = new Map();
  function genOf(p) {
    if (genMemo.has(p.id)) return genMemo.get(p.id);
    const g = p.spouseOf ? genOf(byId.get(p.spouseOf)) : p.father ? genOf(byId.get(p.father)) + 1 : 0;
    genMemo.set(p.id, g);
    return g;
  }
  const color = (id) => `var(--b-${branchOf(byId.get(id))})`;

  function descriptor(p) {
    if (p.spouseOf) return `${p.sex === 'f' ? 'wife' : 'husband'} of ${byId.get(p.spouseOf).name}`;
    if (p.father) return `${p.sex === 'f' ? 'daughter' : 'son'} of ${byId.get(p.father).name}`;
    return p.title || '';
  }

  // ---------- Tree of layout nodes ----------
  // A node is a "unit": a person plus any wives drawn beside them, with children grouped by mother.
  // A daughter who married into another branch appears as a dashed "ghost" leaf in her father's family.
  function buildNode(p) {
    const spouses = spousesOf.get(p.id) || [];
    const kids = childrenOf.get(p.id) || [];
    const groups = [];
    for (const m of [null, ...spouses.map((s) => s.id)]) {
      const list = kids.filter((k) => ((k.mother && spouses.some((s) => s.id === k.mother)) ? k.mother : null) === m);
      if (list.length) {
        groups.push({ mother: m, nodes: list.map((k) => (k.spouseOf ? { ghost: true, person: k } : buildNode(k))) });
      }
    }
    return { person: p, spouses, groups };
  }

  // Contour-based tidy layout: each subtree keeps its left/right extent per depth,
  // and siblings are pushed together until their contours just clear.
  function measure(node) {
    const n = node.ghost ? 0 : node.spouses.length;
    node.w = node.ghost ? GHOST_W : (n + 1) * CARD_W + n * PAIR_GAP;
    const kids = node.ghost ? [] : node.groups.flatMap((g) => g.nodes);
    node.kids = kids;
    if (!kids.length) { node.lc = [0]; node.rc = [node.w]; return; }
    kids.forEach(measure);
    const accL = [];
    const accR = [];
    kids.forEach((k, i) => {
      let shift = 0;
      if (i > 0) {
        shift = -Infinity;
        const depth = Math.min(k.lc.length, accR.length);
        for (let d = 0; d < depth; d++) {
          shift = Math.max(shift, accR[d] + (d === 0 ? SIB_GAP : COUSIN_GAP) - k.lc[d]);
        }
      }
      k.rel = shift;
      for (let d = 0; d < k.lc.length; d++) {
        accL[d] = Math.min(accL[d] ?? Infinity, shift + k.lc[d]);
        accR[d] = Math.max(accR[d] ?? -Infinity, shift + k.rc[d]);
      }
    });
    const first = kids[0];
    const last = kids[kids.length - 1];
    const center = (first.rel + first.w / 2 + last.rel + last.w / 2) / 2;
    const left = center - node.w / 2;
    kids.forEach((k) => { k.rel -= left; });
    node.lc = [0, ...accL.map((v) => v - left)];
    node.rc = [node.w, ...accR.map((v) => v - left)];
  }

  function place(node, x) {
    node.x = x;
    node.kids.forEach((k) => place(k, x + k.rel));
  }

  const root = buildNode(byId.get('adam'));
  measure(root);
  place(root, 0);

  // Collect positioned boxes.
  const boxes = new Map();      // person id -> { x, y, w } of their main card
  const ghosts = [];            // { person, x, y, w }
  const units = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let maxGen = 0;
  (function collect(node) {
    if (node.ghost) {
      const y = rowY(genOf(byId.get(node.person.father)) + 1);
      ghosts.push({ person: node.person, x: node.x, y, w: GHOST_W });
      track(node.x, node.x + GHOST_W);
      return;
    }
    const g = genOf(node.person);
    maxGen = Math.max(maxGen, g);
    const y = rowY(g);
    boxes.set(node.person.id, { x: node.x, y, w: CARD_W });
    node.spouses.forEach((s, i) => {
      boxes.set(s.id, { x: node.x + (i + 1) * (CARD_W + PAIR_GAP), y, w: CARD_W });
    });
    track(node.x, node.x + node.w);
    units.push(node);
    node.kids.forEach(collect);
  })(root);
  function track(a, b) { minX = Math.min(minX, a); maxX = Math.max(maxX, b); }
  function rowY(g) { return PAD + g * ROW_H; }

  // Shift so the world starts at PAD.
  const dx = PAD - minX;
  for (const b of boxes.values()) b.x += dx;
  for (const g of ghosts) g.x += dx;
  const WORLD_W = maxX - minX + PAD * 2;
  const WORLD_H = rowY(maxGen) + CARD_H + PAD;

  // ---------- DOM ----------
  const $ = (s) => document.querySelector(s);
  const viewport = $('#viewport');
  const world = $('#world');
  const svg = $('#links');
  const cardsLayer = $('#cards');
  const rail = $('#rail');
  const zoomLabel = $('#zoom-level');

  world.style.width = `${WORLD_W}px`;
  world.style.height = `${WORLD_H}px`;
  svg.setAttribute('width', WORLD_W);
  svg.setAttribute('height', WORLD_H);

  const realCount = PEOPLE.length;
  $('#stats').textContent = `${realCount} people across ${maxGen + 1} generations, from Adam and Eve to the sons of Jacob`;

  // ----- Connectors -----
  const edges = [];
  const lineEdges = [];
  const marriages = [];
  const xlinks = [];
  for (const u of units) {
    const hb = boxes.get(u.person.id);
    const top = hb.y;
    const midY = top + CARD_H / 2;
    if (u.spouses.length) {
      const lastS = boxes.get(u.spouses[u.spouses.length - 1].id);
      marriages.push(`M${hb.x + CARD_W} ${midY}H${lastS.x}`);
    }
    const G = u.groups.length;
    u.groups.forEach((grp, gi) => {
      let ax;
      let ay;
      if (grp.mother === null) {
        ax = hb.x + CARD_W / 2; ay = top + CARD_H;
      } else if (u.spouses.length === 1) {
        ax = hb.x + CARD_W + PAIR_GAP / 2; ay = midY;
      } else {
        const mb = boxes.get(grp.mother);
        ax = mb.x + CARD_W / 2; ay = top + CARD_H;
      }
      const busY = top + CARD_H + (ROW_H - CARD_H) / 2 + (gi - (G - 1) / 2) * 14;
      const childTop = top + ROW_H;
      const xs = grp.nodes.map((n) => n.x + dx + (n.ghost ? GHOST_W : CARD_W) / 2);
      const lo = Math.min(ax, ...xs);
      const hi = Math.max(ax, ...xs);
      let d = `M${ax} ${ay}V${busY}M${lo} ${busY}H${hi}`;
      xs.forEach((cx) => { d += `M${cx} ${busY}V${childTop}`; });
      edges.push(d);
      grp.nodes.forEach((n, i) => {
        if (!n.ghost && n.person.line && u.person.line) {
          lineEdges.push(`M${ax} ${ay}V${busY}H${xs[i]}V${childTop}`);
        }
      });
    });
  }
  for (const g of ghosts) {
    const r = boxes.get(g.person.id);
    const gx = g.x + GHOST_W / 2;
    const rx = r.x + CARD_W / 2;
    if (r.y < g.y) {
      const y1 = g.y; const y2 = r.y + CARD_H; const k = Math.max(60, (y1 - y2) * 0.6);
      xlinks.push(`M${gx} ${y1}C${gx} ${y1 - k} ${rx} ${y2 + k} ${rx} ${y2}`);
    } else if (r.y === g.y) {
      const y = g.y + CARD_H;
      xlinks.push(`M${gx} ${y}C${gx} ${y + 90} ${rx} ${y + 90} ${rx} ${y}`);
    } else {
      const y1 = g.y + CARD_H; const y2 = r.y; const k = Math.max(60, (y2 - y1) * 0.6);
      xlinks.push(`M${gx} ${y1}C${gx} ${y1 + k} ${rx} ${y2 - k} ${rx} ${y2}`);
    }
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function addPath(d, cls) {
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', cls);
    svg.appendChild(p);
  }
  addPath(xlinks.join(''), 'xlink');
  addPath(edges.join(''), 'edge');
  addPath(marriages.join(''), 'marriage');
  addPath(lineEdges.join(''), 'edge-line');

  // ----- Cards -----
  const cardEls = new Map();
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function cardHead(p, subtitle) {
    return `<div class="head">${p.line ? '<span class="star" title="Line from Adam to Hezron">✦</span>' : ''}`
      + `<span class="name">${esc(p.name)}</span>`
      + `${p.years ? `<span class="yrs" title="Lifespan given in Genesis">${p.years} yrs</span>` : ''}</div>`
      + `<div class="title">${esc(subtitle)}</div>`;
  }

  for (const p of PEOPLE) {
    const b = boxes.get(p.id);
    if (!b) continue;
    const el = document.createElement('div');
    el.className = `card${p.line ? ' line' : ''}`;
    el.dataset.id = p.id;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-expanded', 'false');
    el.setAttribute('aria-label', `${p.name}, ${p.title || descriptor(p)}`);
    el.style.left = `${b.x}px`;
    el.style.top = `${b.y}px`;
    el.style.setProperty('--c', color(p.id));
    el.innerHTML = cardHead(p, p.title || descriptor(p)) + '<div class="details"></div>';
    cardsLayer.appendChild(el);
    cardEls.set(p.id, el);
  }
  for (const g of ghosts) {
    const p = g.person;
    const el = document.createElement('div');
    el.className = 'card ghost';
    el.dataset.goto = p.id;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `${p.name}: shown with her husband ${byId.get(p.spouseOf).name}. Go there.`);
    el.style.left = `${g.x}px`;
    el.style.top = `${g.y}px`;
    el.style.setProperty('--c', color(p.id));
    el.innerHTML = cardHead({ name: p.name }, `Married ${byId.get(p.spouseOf).name} ↗`);
    cardsLayer.appendChild(el);
  }

  function chip(id) {
    const p = byId.get(id);
    return `<button class="chip" data-goto="${id}" style="--c:${color(id)}" title="${esc(p.title || descriptor(p))}">${esc(p.name)}</button>`;
  }
  function relRow(label, ids) {
    if (!ids.length) return '';
    return `<div class="rel-row"><span class="rel-label">${label}</span>${ids.map(chip).join('')}</div>`;
  }
  function fillDetails(el) {
    const det = el.querySelector('.details');
    if (det.dataset.ready) return;
    const p = byId.get(el.dataset.id);
    const parents = [p.father, p.mother].filter(Boolean);
    const spouses = p.spouseOf ? [p.spouseOf] : (spousesOf.get(p.id) || []).map((s) => s.id);
    const kids = (childrenOf.get(p.id) || []).concat(PEOPLE.filter((c) => c.mother === p.id && !c.father)).map((c) => c.id);
    const kidsViaMother = p.sex === 'f' ? PEOPLE.filter((c) => c.mother === p.id).map((c) => c.id) : [];
    const allKids = [...new Set([...kids, ...kidsViaMother])];
    const spouseLabel = p.spouseOf ? (p.sex === 'f' ? 'Husband' : 'Wife') : (spouses.length > 1 ? 'Wives' : 'Wife');
    const sibs = p.father ? (childrenOf.get(p.father) || []).filter((s) => s.id !== p.id).map((s) => s.id) : [];
    det.innerHTML = ''
      + (p.meaning ? `<p class="meaning"><b>Name:</b> ${esc(p.meaning)}</p>` : '')
      + `<div class="bio">${(p.bio || []).map((t) => `<p>${esc(t)}</p>`).join('')}</div>`
      + '<div class="rel">'
      + relRow('Parents', parents)
      + relRow(spouseLabel, spouses)
      + relRow('Children', allKids)
      + relRow('Brothers & sisters', sibs)
      + '</div>'
      + `<p class="refs"><span>${p.refs ? `Read: ${esc(p.refs)}` : ''}</span><span class="collapse-hint">Click to close</span></p>`;
    det.dataset.ready = '1';
  }

  // ---------- Legend ----------
  $('#legend-list').innerHTML = Object.entries(BRANCHES)
    .map(([k, label]) => `<li><span class="sw" style="--c:var(--b-${k})"></span>${esc(label)}</li>`).join('');
  const legend = $('#legend');
  const legendToggle = $('#legend-toggle');
  function setLegend(collapsed) {
    legend.classList.toggle('collapsed', collapsed);
    legendToggle.setAttribute('aria-expanded', String(!collapsed));
  }
  if (window.innerWidth < 860) setLegend(true);
  legendToggle.addEventListener('click', () => setLegend(!legend.classList.contains('collapsed')));
  $('#show-links').addEventListener('change', (e) => svg.classList.toggle('no-xlinks', !e.target.checked));

  // ---------- View transform ----------
  const MIN_K = 0.06;
  const MAX_K = 2.2;
  const view = { x: 0, y: 0, k: 1 };
  let vw = viewport.clientWidth;
  let vh = viewport.clientHeight;
  const TOPBAR = () => $('.topbar').offsetHeight;
  const clampK = (k) => Math.min(MAX_K, Math.max(MIN_K, k));

  let raf = 0;
  function apply() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      world.style.transform = `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.k})`;
      const s = 26 * view.k;
      viewport.style.backgroundSize = `${s}px ${s}px`;
      viewport.style.backgroundImage = s < 9 ? 'none' : '';
      viewport.style.backgroundPosition = `${view.x}px ${view.y}px`;
      zoomLabel.textContent = `${Math.round(view.k * 100)}%`;
      updateRail();
      drawMinimap();
    });
  }
  function zoomAt(px, py, factor) {
    const k = clampK(view.k * factor);
    const f = k / view.k;
    view.x = px - (px - view.x) * f;
    view.y = py - (py - view.y) * f;
    view.k = k;
    apply();
  }
  const RAIL = () => rail.offsetWidth;
  function centerOn(wx, wy, k) {
    view.k = clampK(k);
    const top = TOPBAR();
    view.x = (vw + RAIL()) / 2 - wx * view.k;
    view.y = top + (vh - top) / 2 - wy * view.k;
    apply();
  }
  function currentCenter() {
    const top = TOPBAR();
    return { x: ((vw + RAIL()) / 2 - view.x) / view.k, y: (top + (vh - top) / 2 - view.y) / view.k };
  }

  let anim = 0;
  function flyTo(wx, wy, k, dur = 650) {
    cancelAnimationFrame(anim);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { centerOn(wx, wy, k); return; }
    const from = currentCenter();
    const k0 = view.k;
    const k1 = clampK(k);
    const t0 = performance.now();
    world.classList.add('moving');
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = ease(t);
      const kk = k0 * Math.pow(k1 / k0, e);
      centerOn(from.x + (wx - from.x) * e, from.y + (wy - from.y) * e, kk);
      if (t < 1) anim = requestAnimationFrame(step);
      else world.classList.remove('moving');
    };
    anim = requestAnimationFrame(step);
  }
  function stopFlight() { cancelAnimationFrame(anim); world.classList.remove('moving'); }

  function fitAll(animate = true) {
    const top = TOPBAR();
    const k = clampK(Math.min((vw - 40) / WORLD_W, (vh - top - 40) / WORLD_H));
    if (animate) flyTo(WORLD_W / 2, WORLD_H / 2, k);
    else centerOn(WORLD_W / 2, WORLD_H / 2, k);
  }
  function goHome(animate = true) {
    const a = boxes.get('adam');
    const wx = a.x + CARD_W + PAIR_GAP / 2;
    const k = vw < 700 ? 0.75 : 0.95;
    const top = TOPBAR();
    const wy = a.y + ((vh - top) / 2 - 90) / k;
    if (animate) flyTo(wx, wy, k); else centerOn(wx, wy, k);
  }

  // ---------- Generation rail ----------
  const genEls = [];
  for (let g = 0; g <= maxGen; g++) {
    const d = document.createElement('div');
    d.className = 'gen';
    d.innerHTML = `<small>GEN</small><span>${g + 1}</span>`;
    rail.appendChild(d);
    genEls.push(d);
  }
  function updateRail() {
    const step = ROW_H * view.k;
    const every = step > 46 ? 1 : step > 22 ? 2 : step > 11 ? 5 : 10;
    const top = TOPBAR();
    genEls.forEach((el, g) => {
      const y = view.y + (rowY(g) + CARD_H / 2) * view.k;
      const show = (g + 1) % every === 0 || g === 0 || every === 1;
      el.style.top = `${y}px`;
      el.style.display = show && y > top + 10 && y < vh + 20 ? '' : 'none';
    });
  }

  // ---------- Minimap ----------
  const mini = $('#minimap');
  const mctx = mini.getContext('2d');
  let mScale = 1;
  let miniBase = null;
  function buildMinimap() {
    const maxW = 240;
    const maxH = 130;
    mScale = Math.min(maxW / WORLD_W, maxH / WORLD_H);
    const w = Math.round(WORLD_W * mScale);
    const h = Math.round(WORLD_H * mScale);
    const dpr = window.devicePixelRatio || 1;
    mini.width = w * dpr; mini.height = h * dpr;
    mini.style.width = `${w}px`; mini.style.height = `${h}px`;
    miniBase = document.createElement('canvas');
    miniBase.width = mini.width; miniBase.height = mini.height;
    const c = miniBase.getContext('2d');
    c.scale(dpr * mScale, dpr * mScale);
    const cs = getComputedStyle(document.documentElement);
    for (const [id, b] of boxes) {
      c.fillStyle = cs.getPropertyValue(`--b-${branchOf(byId.get(id))}`).trim() || '#999';
      c.fillRect(b.x, b.y, CARD_W, CARD_H);
    }
    c.globalAlpha = 0.45;
    for (const g of ghosts) {
      c.fillStyle = cs.getPropertyValue(`--b-${branchOf(g.person)}`).trim() || '#999';
      c.fillRect(g.x, g.y, GHOST_W, CARD_H);
    }
    drawMinimap();
  }
  function drawMinimap() {
    if (!miniBase || !mini.clientWidth) return;
    const dpr = window.devicePixelRatio || 1;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, mini.width, mini.height);
    mctx.drawImage(miniBase, 0, 0);
    const s = dpr * mScale;
    const x = (-view.x / view.k) * s;
    const y = ((TOPBAR() - view.y) / view.k) * s;
    const w = (vw / view.k) * s;
    const h = ((vh - TOPBAR()) / view.k) * s;
    const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim();
    mctx.strokeStyle = gold;
    mctx.lineWidth = 2 * dpr;
    mctx.fillStyle = 'rgba(184,137,43,0.12)';
    mctx.fillRect(x, y, w, h);
    mctx.strokeRect(x, y, w, h);
  }
  function miniJump(e) {
    const r = mini.getBoundingClientRect();
    stopFlight();
    centerOn((e.clientX - r.left) / mScale, (e.clientY - r.top) / mScale, view.k);
  }
  mini.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    mini.setPointerCapture(e.pointerId);
    miniJump(e);
    const move = (ev) => miniJump(ev);
    const up = () => { mini.removeEventListener('pointermove', move); mini.removeEventListener('pointerup', up); };
    mini.addEventListener('pointermove', move);
    mini.addEventListener('pointerup', up);
    dismissHint();
  });

  // ---------- Opening / closing cards ----------
  let openEl = null;
  function setHash(id) {
    const url = id ? `#${id}` : location.pathname + location.search;
    history.replaceState(null, '', url);
  }
  function closeOpen() {
    if (!openEl) return;
    openEl.classList.remove('open');
    openEl.setAttribute('aria-expanded', 'false');
    openEl = null;
    setHash(null);
  }
  function openCard(el) {
    if (openEl && openEl !== el) closeOpen();
    fillDetails(el);
    el.classList.add('open');
    el.setAttribute('aria-expanded', 'true');
    cardsLayer.appendChild(el); // paint above neighbours
    openEl = el;
    setHash(el.dataset.id);
  }
  // Bring an opened card into comfortable reading range.
  function revealOpen(el, forceZoom) {
    const b = boxes.get(el.dataset.id);
    const h = el.offsetHeight;
    const top = TOPBAR();
    let k = view.k;
    if (forceZoom || k < 0.8) k = vw < 700 ? Math.min(0.9, (vw - RAIL() - 16) / OPEN_W) : 1;
    const visH = (vh - top) / k;
    const cx = b.x + CARD_W / 2;
    const cy = h + 60 / k > visH ? b.y - 30 / k + visH / 2 : b.y + h / 2;
    if (forceZoom || k !== view.k) { flyTo(cx, cy, k); return; }
    // Only nudge if the card is not fully on screen.
    const sx = view.x + (cx - OPEN_W / 2) * k - RAIL();
    const sx2 = view.x + (cx + OPEN_W / 2) * k;
    const sy = view.y + b.y * k;
    const sy2 = view.y + (b.y + h) * k;
    if (sx < 4 || sx2 > vw - 10 || sy < top + 10 || sy2 > vh - 10) flyTo(cx, cy, k, 450);
  }
  function goTo(id) {
    const el = cardEls.get(id);
    if (!el) return;
    openCard(el);
    revealOpen(el, true);
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  function activate(target) {
    const chipEl = target.closest('.chip');
    if (chipEl) { goTo(chipEl.dataset.goto); return; }
    const card = target.closest('.card');
    if (!card) { closeOpen(); return; }
    if (card.dataset.goto) { goTo(card.dataset.goto); return; }
    if (card === openEl) { closeOpen(); return; }
    openCard(card);
    revealOpen(card, false);
  }

  // ---------- Pointer: pan, pinch, click ----------
  const pointers = new Map();
  let drag = null;
  let suppressClick = false;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stopFlight();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, id: e.pointerId };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      drag = { pinch: true, dist: Math.hypot(a.x - b.x, a.y - b.y), k: view.k, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, vx: view.x, vy: view.y, moved: true };
      viewport.setPointerCapture(e.pointerId);
    }
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !drag) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const k = clampK(drag.k * dist / drag.dist);
      const f = k / drag.k;
      view.k = k;
      view.x = mx - (drag.mx - drag.vx) * f;
      view.y = my - (drag.my - drag.vy) * f;
      apply();
      return;
    }
    const ddx = e.clientX - drag.x;
    const ddy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(ddx, ddy) > 5) {
      drag.moved = true;
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('dragging');
      world.classList.add('moving');
      dismissHint();
    }
    if (drag.moved) {
      view.x = drag.vx + ddx;
      view.y = drag.vy + ddy;
      apply();
    }
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (drag && drag.moved) suppressClick = true;
    if (pointers.size === 1 && drag && drag.pinch) {
      const [p] = [...pointers.values()];
      drag = { x: p.x, y: p.y, vx: view.x, vy: view.y, moved: true };
      return;
    }
    if (pointers.size === 0) {
      drag = null;
      viewport.classList.remove('dragging');
      world.classList.remove('moving');
      setTimeout(() => { suppressClick = false; }, 0);
    }
  }
  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', endPointer);

  viewport.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; return; }
    activate(e.target);
  });
  viewport.addEventListener('dblclick', (e) => {
    if (e.target.closest('.card')) return;
    const r = viewport.getBoundingClientRect();
    flyTo(...worldAt(e.clientX - r.left, e.clientY - r.top), view.k * 1.8, 350);
  });
  function worldAt(px, py) { return [(px - view.x) / view.k, (py - view.y) / view.k]; }

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    stopFlight();
    dismissHint();
    const r = viewport.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      const delta = Math.max(-30, Math.min(30, e.deltaMode === 1 ? e.deltaY * 10 : e.deltaY));
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-delta * 0.012));
      return;
    }
    let mx = e.deltaX;
    let my = e.deltaY;
    if (e.deltaMode === 1) { mx *= 18; my *= 18; }
    if (e.shiftKey && !mx) { mx = my; my = 0; }
    view.x -= mx;
    view.y -= my;
    apply();
  }, { passive: false });

  // Safari trackpad pinch
  let gestureK = 1;
  viewport.addEventListener('gesturestart', (e) => { e.preventDefault(); gestureK = view.k; });
  viewport.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    const r = viewport.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, (gestureK * e.scale) / view.k);
  });

  // ---------- Keyboard ----------
  document.addEventListener('keydown', (e) => {
    const inField = e.target.matches('input, textarea');
    if (e.key === '/' && !inField) { e.preventDefault(); searchInput.focus(); return; }
    if (inField) return;
    if (e.key === 'Escape') { closeOpen(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('card')) {
      e.preventDefault(); activate(e.target); return;
    }
    const cx = vw / 2;
    const cy = (vh + TOPBAR()) / 2;
    const map = {
      ArrowLeft: () => { view.x += 90; apply(); },
      ArrowRight: () => { view.x -= 90; apply(); },
      ArrowUp: () => { view.y += 90; apply(); },
      ArrowDown: () => { view.y -= 90; apply(); },
      '+': () => zoomAt(cx, cy, 1.25),
      '=': () => zoomAt(cx, cy, 1.25),
      '-': () => zoomAt(cx, cy, 0.8),
      0: () => fitAll(),
    };
    if (map[e.key] && !e.metaKey && !e.ctrlKey) { e.preventDefault(); stopFlight(); map[e.key](); }
  });

  $('#zoom-in').addEventListener('click', () => { const c = currentCenter(); flyTo(c.x, c.y, view.k * 1.4, 250); });
  $('#zoom-out').addEventListener('click', () => { const c = currentCenter(); flyTo(c.x, c.y, view.k / 1.4, 250); });
  $('#fit').addEventListener('click', () => { closeOpen(); fitAll(); });
  $('#home').addEventListener('click', () => goHome());

  // ---------- Theme ----------
  const themeBtn = $('#theme');
  try {
    const saved = localStorage.getItem('gft-theme');
    if (saved) document.documentElement.dataset.theme = saved;
  } catch (_) { /* storage unavailable */ }
  themeBtn.addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('gft-theme', next); } catch (_) { /* ignore */ }
    buildMinimap();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', buildMinimap);

  // ---------- Search ----------
  const searchInput = $('#search');
  const results = $('#results');
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '');
  const index = PEOPLE.map((p) => ({ p, n: norm(p.name), t: norm(p.title || '') }));
  let hits = [];
  let sel = 0;
  function renderResults() {
    const q = norm(searchInput.value.trim());
    if (!q) { results.hidden = true; searchInput.setAttribute('aria-expanded', 'false'); return; }
    hits = index
      .map((r) => ({ r, s: r.n.startsWith(q) ? 0 : r.n.includes(q) ? 1 : r.t.includes(q) ? 2 : 9 }))
      .filter((h) => h.s < 9)
      .sort((a, b) => a.s - b.s || genOf(a.r.p) - genOf(b.r.p))
      .slice(0, 12)
      .map((h) => h.r.p);
    sel = 0;
    results.innerHTML = hits.length
      ? hits.map((p, i) => `<li role="option" id="opt-${p.id}" data-id="${p.id}" aria-selected="${i === sel}">`
        + `<span class="dot" style="--c:${color(p.id)}"></span><span><div class="r-name">${esc(p.name)}</div>`
        + `<div class="r-meta">${esc(p.title || '')}${p.title ? ' · ' : ''}${esc(descriptor(p))} · Gen ${genOf(p) + 1}</div></span></li>`).join('')
      : '<li class="empty">No one by that name in Genesis here.</li>';
    results.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
  }
  function choose(id) {
    results.hidden = true;
    searchInput.setAttribute('aria-expanded', 'false');
    searchInput.blur();
    dismissHint();
    goTo(id);
  }
  searchInput.addEventListener('input', renderResults);
  searchInput.addEventListener('focus', () => { if (searchInput.value) renderResults(); });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!hits.length) return;
      sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      [...results.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === sel)));
      results.children[sel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && hits[sel]) {
      choose(hits[sel].id);
    } else if (e.key === 'Escape') {
      searchInput.value = ''; results.hidden = true; searchInput.blur();
    }
  });
  results.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li[data-id]');
    if (li) { e.preventDefault(); choose(li.dataset.id); }
  });
  searchInput.addEventListener('blur', () => setTimeout(() => { results.hidden = true; }, 120));

  // ---------- Hint ----------
  const hint = $('#hint');
  let hintTimer = setTimeout(dismissHint, 9000);
  function dismissHint() {
    if (!hint || hint.classList.contains('gone')) return;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.add('gone'), 1200);
  }

  // ---------- Boot ----------
  window.addEventListener('resize', () => {
    const c = currentCenter();
    vw = viewport.clientWidth; vh = viewport.clientHeight;
    centerOn(c.x, c.y, view.k);
  });
  window.addEventListener('hashchange', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (byId.has(id) && (!openEl || openEl.dataset.id !== id)) goTo(id);
  });

  buildMinimap();
  const startId = decodeURIComponent(location.hash.slice(1));
  if (byId.has(startId)) {
    goHome(false);
    goTo(startId);
  } else {
    goHome(false);
  }
})();

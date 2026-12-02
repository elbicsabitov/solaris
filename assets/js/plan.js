// Drawings of the map made by code: a room is outlined by lidar points when a drone reaches it, a closed room stays hatched.
// The house is the one from the film (two storeys, eleven rooms); the building is a plain four-storey block with seven rooms on a floor.
(() => {
  const CYAN = '176,236,255', WARM = '255,149,80';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1), ease = (k) => k * k * (3 - 2 * k);
  const random = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clock = (seconds) => String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

  // where a drone is at the moment t: [x, y, how visible it is]; nothing before its start
  function place(drone, t) {
    const path = drone.path;
    if (t < path[0][0]) return null;
    for (let i = 1; i < path.length; i++) {
      if (t <= path[i][0]) {
        const a = path[i - 1], b = path[i], k = ease(ramp(t, a[0], b[0]));
        return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, (a[3] ?? 1) + ((b[3] ?? 1) - (a[3] ?? 1)) * k];
      }
    }
    const end = path[path.length - 1];
    return [end[1], end[2], end[3] ?? 1];
  }

  // make(width in CSS pixels) returns { width, height, length, hold, step, dur, sweep, rooms, frames, drones, marks, hud(t) }; lengths are metres, times are seconds
  function drawing(canvas, make) {
    const ctx = canvas.getContext('2d'), slots = {}, shown = {};
    canvas.closest('.board').querySelectorAll('[data-hud]').forEach((el) => { slots[el.dataset.hud] = el; });
    let spec, scale = 1, edge = 0, dpr = 1, wide = 0, running = false, started = 0;
    const X = (x) => edge + x * scale, Y = (y) => edge + y * scale;
    const now = () => ((performance.now() - started) / 1000) % (spec.length + spec.hold);

    function fit() {
      const width = canvas.clientWidth;
      if (!width || width === wide) return;
      wide = width; spec = make(width); dpr = Math.min(devicePixelRatio || 1, 2);
      const pad = 8, high = Math.round((width - pad * 2) * spec.height / spec.width + pad * 2);
      canvas.style.height = high + 'px'; canvas.width = Math.round(width * dpr); canvas.height = Math.round(high * dpr);
      scale = (width - pad * 2) / spec.width * dpr; edge = pad * dpr;
      const rnd = random(7), step = Math.max(spec.step, 4.4 * dpr / scale);
      spec.rooms.forEach((room) => {
        if (room.t == null) return;
        const [x0, y0, x1, y1] = room.r, from = room.from || [(x0 + x1) / 2, (y0 + y1) / 2], gaps = room.gaps || {}, pts = [];
        const side = (name, ax, ay, bx, by) => {
          if (gaps[name] === 'open') return;
          const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / step));
          for (let i = 0; i <= n; i++) {
            const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n, along = ax === bx ? y : x;
            if ((gaps[name] || []).some(([a, b]) => along > a && along < b)) continue;
            pts.push([x + (rnd() - 0.5) * step * 0.3, y + (rnd() - 0.5) * step * 0.3, Math.hypot(x - from[0], y - from[1]), 0.5 + rnd() * 0.5]);
          }
        };
        side('back', x0, y0, x1, y0); side('right', x1, y0, x1, y1); side('front', x1, y1, x0, y1); side('left', x0, y1, x0, y0);
        const far = Math.max(...pts.map((p) => p[2]), 0.001);
        pts.forEach((p) => { p[2] /= far; });
        room.pts = pts;
      });
      if (!running) paint(still || !started ? spec.length : now());
    }

    function label(text, rx, ry, rw, rh, color) {
      if (ctx.measureText(text).width > rw - 8 * dpr || rh < 15 * dpr) return;
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, rx + rw / 2, ry + rh / 2);
    }

    function paint(t) {
      const T = Math.min(t, spec.length), px = dpr, size = (wide < 480 ? 9 : 10) * px;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = still ? 1 : Math.min(ramp(t, 0, 0.5), 1 - ramp(t, spec.length + spec.hold - 0.6, spec.length + spec.hold));
      ctx.font = `500 ${size}px "JetBrains Mono", ui-monospace, monospace`; ctx.textBaseline = 'middle'; ctx.lineWidth = px;
      spec.frames.forEach((frame) => {
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.strokeRect(X(frame.r[0]), Y(frame.r[1]), (frame.r[2] - frame.r[0]) * scale, (frame.r[3] - frame.r[1]) * scale);
        if (frame.label) { ctx.fillStyle = 'rgba(163,172,184,.95)'; ctx.textAlign = 'left'; ctx.fillText(frame.label, X(frame.at[0]), Y(frame.at[1])); }
      });
      spec.rooms.forEach((room) => {
        const [x0, y0, x1, y1] = room.r, rx = X(x0), ry = Y(y0), rw = (x1 - x0) * scale, rh = (y1 - y0) * scale;
        if (room.closed != null) {
          const k = ramp(T, room.closed, room.closed + 0.6);
          if (!k) return;
          ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
          ctx.strokeStyle = `rgba(255,255,255,${0.15 * k})`; ctx.beginPath();
          for (let d = -rh; d < rw; d += 7 * px) { ctx.moveTo(rx + d, ry + rh); ctx.lineTo(rx + d + rh, ry); }
          ctx.stroke(); ctx.restore();
          ctx.setLineDash([4 * px, 4 * px]); ctx.strokeStyle = `rgba(255,255,255,${0.36 * k})`; ctx.strokeRect(rx + px, ry + px, rw - 2 * px, rh - 2 * px); ctx.setLineDash([]);
          label(spec.closed, rx, ry, rw, rh, `rgba(255,255,255,${0.66 * k})`);
          return;
        }
        if (room.t == null) return;
        const k = ramp(T, room.t, room.t + (room.dur || spec.dur)) * (room.part || 1);
        if (!k) return;
        ctx.fillStyle = `rgba(${CYAN},${0.06 * k})`; ctx.fillRect(rx, ry, rw, rh);
        const dot = 1.7 * px;
        room.pts.forEach((p) => {
          const a = ramp(k, p[2] * 0.85, p[2] * 0.85 + 0.15);
          if (a) { ctx.fillStyle = `rgba(${CYAN},${a * p[3]})`; ctx.fillRect(X(p[0]) - dot / 2, Y(p[1]) - dot / 2, dot, dot); }
        });
        if (room.label) label(room.label, rx, ry, rw, rh, `rgba(${CYAN},${0.82 * ramp(k, 0.3, 0.6)})`);
      });
      (spec.marks || []).forEach((mark) => {
        const k = ramp(T, mark.t, mark.t + 0.5);
        if (!k) return;
        const x = X(mark.at[0]), y = Y(mark.at[1]), beat = (t * 0.8) % 1;
        ctx.strokeStyle = `rgba(${WARM},${(1 - beat) * 0.7 * k})`; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.arc(x, y, (5 + beat * 12) * px, 0, 7); ctx.stroke();
        ctx.fillStyle = `rgba(${WARM},${k})`; ctx.beginPath(); ctx.arc(x, y, 4 * px, 0, 7); ctx.fill();
        ctx.textAlign = 'right'; ctx.fillText(mark.label, x - 10 * px, y);
      });
      spec.drones.forEach((drone, n) => {
        const here = place(drone, T);
        if (!here) return;
        for (let i = 12; i > 0; i--) {
          const p = place(drone, T - i * 0.05);
          if (p && p[2] > 0) { ctx.fillStyle = `rgba(255,255,255,${0.035 * (13 - i) * p[2]})`; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 1.5 * px, 0, 7); ctx.fill(); }
        }
        const x = X(here[0]), y = Y(here[1]), a = here[2], turn = t * 5 + n, s = 6 * px;
        if (a <= 0) return;
        ctx.lineWidth = 1.2 * px; ctx.strokeStyle = `rgba(${CYAN},${0.32 * a})`; ctx.beginPath(); ctx.arc(x, y, spec.sweep * scale, turn, turn + 1.3); ctx.stroke();
        ctx.strokeStyle = `rgba(${CYAN},${0.95 * a})`; ctx.beginPath();
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { ctx.moveTo(x + sx * s, y + sy * (s - 3 * px)); ctx.lineTo(x + sx * s, y + sy * s); ctx.lineTo(x + sx * (s - 3 * px), y + sy * s); });
        ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(x, y, 2.3 * px, 0, 7); ctx.fill();
        if (drone.name) { ctx.fillStyle = `rgba(${CYAN},${0.9 * a})`; ctx.textAlign = 'left'; ctx.fillText(drone.name, x + s + 3 * px, y - s); }
      });
      const lines = spec.hud(T);
      Object.keys(lines).forEach((key) => { if (slots[key] && shown[key] !== lines[key]) { slots[key].textContent = shown[key] = lines[key]; } });
    }

    function frame() { if (running) { paint(now()); requestAnimationFrame(frame); } }
    new ResizeObserver(fit).observe(canvas);
    new IntersectionObserver(([entry]) => {
      const go = entry.isIntersecting && !still;
      if (go && !running) { running = true; started = started || performance.now(); requestAnimationFrame(frame); } else if (!go) running = false;
    }, { threshold: 0.15 }).observe(canvas);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!running && spec) paint(spec.length); });
    fit();
  }

  /* the house of the film: ground floor on the left, upper floor on the right, the street is below */
  function house() {
    const SLOW = 1.6, GAP = 1.8, HEAD = 1.2, shift = [[0, HEAD], [9 + GAP, HEAD]];
    const plan = [   // name, storey, rectangle (x0, y0, x1, y1), moment of the scan, where the scan spreads from, doorways in its walls
      ['HALL', 0, [3.4, 5, 5.8, 10], 0.5, [4.45, 10], { front: [[4.0, 4.9]], left: [[6.8, 8.6]], back: [[3.9, 4.8]], right: 'open' }],
      ['KITCHEN', 0, [3.4, 0, 9, 5], 1.0, [4.35, 5.0], { front: [[3.9, 4.8]] }],
      ['LIVING', 0, [0, 4.5, 3.4, 10], 1.75, [3.4, 7.7], { right: [[6.8, 8.6]] }],
      ['STAIRS', 0, [5.8, 5, 6.9, 10], 3.3, [6.2, 9.6], { left: 'open' }],
      ['LANDING', 1, [0, 4, 6.9, 7], 4.5, [6.35, 4.6], { front: [[5.0, 5.8]], back: [[5.8, 6.9]] }],
      ['BEDROOM', 1, [4.5, 7, 9, 10], 5.25, [5.4, 7.0], { back: [[5.0, 5.8]] }, 0.55],
    ];
    const shut = [[0, [6.9, 5, 9, 10], 1.6], [0, [0, 0, 3.4, 4.5], 1.6], [1, [0, 7, 4.5, 10], 4.7], [1, [0, 0, 3, 4], 4.7], [1, [3, 0, 6.9, 4], 4.7], [1, [6.9, 0, 9, 7], 4.7]];
    const move = (f, x, y) => [x + shift[f][0], y + shift[f][1]], box = (f, r) => [...move(f, r[0], r[1]), ...move(f, r[2], r[3])];
    const rooms = plan.map(([label, f, r, t, from, gaps, part]) => {
      const moved = {};
      Object.keys(gaps).forEach((name) => { const d = shift[f][name === 'left' || name === 'right' ? 1 : 0]; moved[name] = gaps[name] === 'open' ? 'open' : gaps[name].map(([a, b]) => [a + d, b + d]); });
      return { label, r: box(f, r), t: t * SLOW, from: move(f, ...from), gaps: moved, part };
    }).concat(shut.map(([f, r, t]) => ({ r: box(f, r), closed: t * SLOW })));
    // the flight: moment, x, y, height above the ground floor
    const flight = [[-0.3, 4.45, 11.5, 1], [0.5, 4.45, 9.7, 1], [0.95, 4.35, 5.6, 1], [1.45, 4.4, 7.4, 1.2], [2.15, 2.7, 7.7, 1.2], [2.85, 4.6, 7.6, 1.2], [3.35, 5.4, 9.2, 1.2], [3.6, 6.3, 9.45, 1.3],
      [4.5, 6.3, 5.4, 3.9], [4.8, 6.35, 4.6, 3.9], [5.15, 5.2, 5.2, 3.9], [5.55, 5.45, 6.72, 3.9], [8.0, 5.45, 6.72, 3.9]];
    const track = (f) => ({ name: '1', path: flight.map(([t, x, y, z]) => [t * SLOW, ...move(f, x, y), (z > 2.6) === Boolean(f) ? 1 : 0]) });
    const whole = ['HALL', 'KITCHEN', 'LIVING', 'LANDING'];
    return {
      width: 18 + GAP, height: HEAD + 10 + 1.7, length: 7.2 * SLOW, hold: 2.6, step: 0.17, dur: 1.3, sweep: 1.4, closed: 'NOT SCANNED', rooms,
      frames: [{ r: box(0, [0, 0, 9, 10]), label: 'GROUND FLOOR', at: move(0, 0, -0.62) }, { r: box(1, [0, 0, 9, 10]), label: 'UPPER FLOOR', at: move(1, 0, -0.62) }],
      drones: [track(0), track(1)],
      marks: [{ at: move(1, 8.1, 8.9), t: 5.5 * SLOW, label: 'PERSON' }],
      hud(t) {
        const done = rooms.filter((room) => whole.includes(room.label) && t >= room.t + 1.3).length, part = t >= 5.25 * SLOW + 0.8, missed = rooms.filter((room) => room.closed != null && t >= room.closed).length;
        return { scanned: `Scanned ${done} of 11`, partial: part ? 'Partial 1' : '', closed: missed ? `Not scanned ${missed}` : '', person: t >= 5.5 * SLOW + 0.3 ? 'Person · bedroom' : '', clock: 'T+' + clock(t * 6.5) };
      },
    };
  }

  /* four floors one above another, each a row of rooms along a corridor with the stairs at the right end */
  function building(width) {
    const small = width < 560, N = 7, FLOORS = 4, RW = 4.2, ROOM = small ? 3.6 : 1.9, COR = small ? 1.5 : 0.8, GAP = small ? 1.5 : 0.9, STAIRS = 2.8, LEFT = 1.5, HEAD = 1.0, PITCH = ROOM + COR + GAP, SPEED = 11;
    const top = (f) => HEAD + (FLOORS - 1 - f) * PITCH, lane = (f) => top(f) + ROOM + COR / 2, door = (j) => LEFT + (j + 0.5) * RW, shaft = LEFT + N * RW + STAIRS / 2;
    const rooms = [], frames = [], drones = [], locked = new Set(['1:2', '2:5']);
    for (let f = 0; f < FLOORS; f++) {
      frames.push({ r: [LEFT, top(f), LEFT + N * RW + STAIRS, top(f) + ROOM + COR], label: 'FLOOR ' + (f + 1), at: [LEFT, top(f) - GAP * 0.45] });
      for (let j = 0; j < N; j++) rooms.push({ r: [LEFT + j * RW, top(f), LEFT + (j + 1) * RW, top(f) + ROOM], closed: locked.has(f + ':' + j) ? 0 : null });
    }
    [[0, [0, 1, 2, 3, 4, 5, 6]], [1, [6, 5, 4, 3, 2, 1, 0]], [2, [6, 5, 4, 3, 2, 1, 0]], [3, [6, 5, 4, 3]], [3, [2, 1, 0]]].forEach(([floor, order], n) => {
      let t = 0.3 + n * 0.45, x = 0, y = lane(0);
      const path = [[t, x, y]], go = (nx, ny) => { t += Math.hypot(nx - x, ny - y) / SPEED; x = nx; y = ny; path.push([t, x, y]); }, wait = (seconds) => { t += seconds; path.push([t, x, y]); };
      go(LEFT + 0.5, y);
      if (floor) { go(shaft, y); for (let f = 1; f <= floor; f++) { t += 0.35; y = lane(f); path.push([t, x, y]); } }
      order.forEach((j) => {
        const room = rooms[floor * N + j];
        go(door(j), lane(floor));
        if (room.closed != null) { room.closed = t; wait(0.3); return; }
        go(door(j), top(floor) + ROOM * 0.55); room.t = t - 0.1; room.from = [door(j), top(floor) + ROOM]; wait(0.45); go(door(j), lane(floor));
      });
      drones.push({ name: String(n + 1), path });
    });
    const length = Math.max(...drones.map((d) => d.path[d.path.length - 1][0])) + 0.4, total = rooms.length;
    return {
      width: LEFT + N * RW + STAIRS + 0.3, height: HEAD + FLOORS * PITCH - GAP + 0.3, length, hold: 2.8, step: 0.22, dur: 0.5, sweep: 1.1, closed: 'NOT SCANNED', rooms, frames, drones,
      hud(t) {
        const done = rooms.filter((room) => room.t != null && t >= room.t + 0.5).length, missed = rooms.filter((room) => room.closed != null && t >= room.closed).length;
        return { link: 'Drones 5 · linked', scanned: `Scanned ${done} of ${total}`, closed: missed ? `Not scanned ${missed}` : '', clock: clock(Math.min(1, t / (length - 0.4)) * 32 * 60) };
      },
    };
  }

  const start = (id, make) => { const canvas = document.getElementById(id); if (canvas && canvas.getContext) drawing(canvas, make); };
  start('plan', house);
  start('building', building);
})();

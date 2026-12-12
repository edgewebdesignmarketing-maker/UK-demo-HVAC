/* Brindle Heat & Air: page behaviour. No framework. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };

  /* ---------- Year ---------- */
  document.querySelectorAll('[data-year]').forEach((n) => { n.textContent = new Date().getFullYear(); });

  /* ---------- Count-up figures ---------- */
  const fmt = new Intl.NumberFormat('en-GB');
  const counts = document.querySelectorAll('.count[data-to]');
  if (!reduced && 'IntersectionObserver' in window) {
    counts.forEach((c) => { c.textContent = '0' + (c.dataset.suffix || ''); });
    const run = (c) => {
      const to = Number(c.dataset.to), suffix = c.dataset.suffix || '';
      const dur = 1400, t0 = performance.now();
      const tick = (now) => {
        const t = clamp((now - t0) / dur);
        const e = 1 - Math.pow(1 - t, 3);
        c.textContent = fmt.format(Math.round(to * e)) + suffix;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
    }), { threshold: 0.6 });
    counts.forEach((c) => io.observe(c));
  }

  /* ---------- Spotlight glow (GlowCard, in local coordinates) ---------- */
  let px = -9999, py = -9999, glowQueued = false;
  const paintGlow = () => {
    glowQueued = false;
    document.documentElement.style.setProperty('--xp', (px / window.innerWidth).toFixed(3));
    const vh = window.innerHeight;
    document.querySelectorAll('.glow').forEach((g) => {
      const r = g.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200 || r.width === 0) return;
      g.style.setProperty('--gx', (px - r.left).toFixed(1) + 'px');
      g.style.setProperty('--gy', (py - r.top).toFixed(1) + 'px');
    });
  };
  const queueGlow = () => { if (!glowQueued) { glowQueued = true; requestAnimationFrame(paintGlow); } };
  document.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; queueGlow(); }, { passive: true });
  addEventListener('scroll', queueGlow, { passive: true });

  /* ---------- Card deal (vanilla port of CardDeal) ---------- */
  const deal = document.querySelector('[data-deal]');
  if (deal && !reduced && CSS.supports('transform-style', 'preserve-3d')) {
    const SEG = 24, HALF = SEG / 2;
    const LENGTH = 3.2, COLUMNS = 2, ASPECT = 0.6, CURL = 100, HEADROOM = 0.16, FOOTROOM = 0.12;
    const pane = deal.querySelector('[data-deal-pane]');
    const stage = deal.querySelector('[data-deal-stage]');
    const light = deal.querySelector('[data-light]');
    const sources = [...deal.querySelectorAll('[data-deal-cards] > li')];

    const face = (src) => {
      const f = document.createDocumentFragment();
      const plain = el('div', 'deal-face__layer'); plain.append(src.cloneNode(true));
      const lit = el('div', 'deal-face__layer deal-face__lit'); lit.append(src.cloneNode(true));
      f.append(plain, lit, el('span', 'deal-face__shade'), el('span', 'deal-face__edge-r'), el('span', 'deal-face__edge-l'));
      return f;
    };
    const strip = (src, side, k) => {
      const a = side > 0 ? 0.5 + k / SEG : 0.5 - (k + 1) / SEG;
      const b = 1 - a - 1 / SEG;
      const pct = (v) => `calc(${(v * 100).toFixed(3)}% - 1px)`;
      const s = el('div', 'deal-strip');
      s.style.width = k === 0 ? `${100 / SEG}%` : '100%';
      if (side > 0) {
        s.style.left = k === 0 ? '50%' : '100%';
        s.style.transformOrigin = '0 50%';
        s.style.transform = `rotateY(calc(var(--r) * ${k === 0 ? 0.5 : 1}deg))`;
      } else {
        s.style.right = k === 0 ? '50%' : '100%';
        s.style.transformOrigin = '100% 50%';
        s.style.transform = `rotateY(calc(var(--l) * ${k === 0 ? -0.5 : -1}deg))`;
      }
      const slice = el('div', 'deal-strip__slice');
      slice.style.left = `${(-a * SEG * 100).toFixed(3)}%`;
      slice.style.width = `${SEG * 100}%`;
      slice.style.clipPath = `inset(0 ${pct(b)} 0 ${pct(a)})`;
      slice.append(face(src));
      s.append(slice);
      if (k + 1 < HALF) { const next = el('div', 'deal-strip__next'); next.append(strip(src, side, k + 1)); s.append(next); }
      return s;
    };

    const els = sources.map((li) => {
      const src = li.querySelector('.svc__face');
      const card = el('div', 'deal-card');
      card.style.setProperty('--tint', li.dataset.tone === 'air' ? 'var(--color-air)' : 'var(--color-heat)');
      card.dataset.tone = li.dataset.tone;
      const strips = el('div', 'deal-card__strips');
      strips.append(strip(src, 1, 0), strip(src, -1, 0));
      const flat = el('div', 'deal-card__flat glow');
      flat.append(face(src));
      card.append(strips, flat);
      stage.append(card);
      return card;
    });
    deal.classList.add('is-dealt');

    const n = els.length;
    let raf = 0, then = performance.now(), P = -1, W = 0, H = 0;
    let size = { w: 0, h: 0 }, grid = [], overflow = 0, side = [], box = { x: 0, y: 0, w: 0, h: 0 };
    const glow = { x: 0, y: 0, tx: 0, ty: 0 };

    const layout = () => {
      W = pane.clientWidth; H = pane.clientHeight;
      const phone = W < 640;
      const cols = phone ? 1 : Math.min(COLUMNS, n);
      const rows = Math.ceil(n / cols);
      const gap = phone ? 14 : Math.min(22, Math.max(12, W * 0.014));
      const availW = Math.min(W * 0.9, 1100);
      const availH = H * (1 - HEADROOM - FOOTROOM);
      const w = phone ? Math.min(availW, 520)
        : Math.min((availW - gap * (cols - 1)) / cols, (availH - gap * (rows - 1)) / rows / ASPECT);
      size = { w, h: w * ASPECT };
      const totalW = cols * w + (cols - 1) * gap;
      const totalH = rows * size.h + (rows - 1) * gap;
      overflow = Math.max(0, totalH - availH);
      const top = H * HEADROOM + Math.max(0, (availH - totalH) / 2) - H / 2;
      side = els.map((_, i) => (cols === 1 ? (i % 2 ? 1 : -1) : i % cols < cols / 2 ? -1 : 1));
      grid = els.map((_, i) => {
        const r = Math.floor(i / cols), c = i % cols;
        return { x: -totalW / 2 + c * (w + gap) + w / 2, y: top + r * (size.h + gap) + size.h / 2 };
      });
      box = { x: -totalW / 2, y: top, w: totalW, h: totalH };
      els.forEach((c) => {
        c.style.width = `${w}px`; c.style.height = `${size.h}px`;
        c.style.margin = `${-size.h / 2}px 0 0 ${-w / 2}px`;
      });
      pane.style.perspective = `${Math.max(900, W * 1.1)}px`;
      deal.style.height = `calc(${LENGTH} * 100svh + ${Math.round(overflow * 1.6)}px)`;
    };

    let running = false, visible = true;
    const frame = (now) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const rect = deal.getBoundingClientRect();
      const target = clamp(-rect.top / Math.max(1, rect.height - H));
      P = P < 0 ? target : P + (target - P) * (1 - Math.exp(-dt * 7));
      pane.style.setProperty('--p', P.toFixed(4));

      const START = 0.04;
      const FLIGHT = n > 1 ? (0.8 - START) / (1 + (n - 1) * 0.32) : 0.76;
      const STEP = FLIGHT * 0.32;
      const pt = clamp((P - (START + FLIGHT * 0.8)) / (0.95 - (START + FLIGHT * 0.8)));
      const pan = overflow * smooth(pt);
      pane.style.setProperty('--pan', pan.toFixed(1));

      let landed = 0;
      els.forEach((c, i) => {
        const g = { x: grid[i].x, y: grid[i].y - pan };
        const s = side[i];
        const run = (P - START - i * STEP) / FLIGHT;
        const t = clamp(run);
        const e = 1 - (1 - t) ** 1.45;
        const u = 1 - e;
        const from = { x: g.x + s * W * 0.2, y: H / 2 + size.h * 0.75 + H * 0.08 };
        const via = { x: g.x + s * W * 0.03, y: g.y + H * 0.3 };
        const x = u * u * from.x + 2 * u * e * via.x + e * e * g.x;
        const y = u * u * from.y + 2 * u * e * via.y + e * e * g.y;
        const z = Math.sin(Math.PI * t) * 140;
        const v = (1 - t) ** 1.5;
        const rx = 28 * v, ry = -s * 62 * v ** 1.3, rz = -s * 58 * v ** 1.2;
        c.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
        c.style.visibility = t <= 0 ? 'hidden' : 'visible';

        const bend = CURL * (1 - t) ** 1.2;
        const inner = bend / HALF, outer = (bend * 0.08) / HALF;
        const flat = bend < 0.25;
        c.children[0].style.visibility = flat ? 'hidden' : '';
        c.children[1].style.visibility = flat ? 'visible' : 'hidden';
        c.style.setProperty('--r', (s < 0 ? inner : outer).toFixed(3));
        c.style.setProperty('--l', (s < 0 ? outer : inner).toFixed(3));
        const facing = Math.cos((ry * Math.PI) / 180) * Math.cos((rx * Math.PI) / 180);
        c.style.setProperty('--sh', (0.35 * (1 - facing * facing)).toFixed(3));
        const edge = Math.min(0.32, bend / 320).toFixed(3);
        c.style.setProperty('--edge-r', s < 0 ? edge : '0');
        c.style.setProperty('--edge-l', s < 0 ? '0' : edge);
        c.style.setProperty('--fill', (smooth(clamp(t / 0.55)) * (1 - smooth(clamp((run - 0.95) / 0.4)))).toFixed(3));
        landed += smooth(clamp((t - 0.6) / 0.4)) / n;
      });
      pane.style.setProperty('--form', landed.toFixed(3));

      const k = 1 - Math.exp(-dt * 6);
      glow.x += (glow.tx - glow.x) * k;
      glow.y += (glow.ty - glow.y) * k;
      light.style.setProperty('--gx', `${(W / 2 + glow.x).toFixed(1)}px`);
      light.style.setProperty('--gy', `${(H / 2 + glow.y).toFixed(1)}px`);
      queueGlow();

      const moving = Math.abs(target - P) > 1e-4 || Math.abs(glow.tx - glow.x) + Math.abs(glow.ty - glow.y) > 0.5;
      if (visible && moving) raf = requestAnimationFrame(frame);
      else running = false;
    };
    const wake = () => {
      if (running || !visible) return;
      running = true; then = performance.now();
      raf = requestAnimationFrame(frame);
    };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }, { rootMargin: '100px' }).observe(deal);
    addEventListener('scroll', wake, { passive: true });
    layout();
    new ResizeObserver(() => { layout(); wake(); }).observe(pane);
    wake();

    const onLeave = () => { glow.tx = 0; glow.ty = box.y + box.h / 2; wake(); };
    onLeave();
    pane.addEventListener('pointermove', (e) => {
      const b = pane.getBoundingClientRect();
      glow.tx = e.clientX - b.left - b.width / 2;
      glow.ty = e.clientY - b.top - b.height / 2;
      wake();
    });
    pane.addEventListener('pointerleave', onLeave);
  }

  /* ---------- Mobile action bar: hidden over the hero, slides up once past it ---------- */
  const bar = document.querySelector('.action-bar');
  const hero = document.querySelector('.hero');
  if (bar && hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      bar.classList.toggle('is-shown', !e.isIntersecting);
    }, { rootMargin: '0px 0px -40% 0px' }).observe(hero);
  } else if (bar) {
    bar.classList.add('is-shown');
  }

  /* ---------- Quote form (validation only; not connected) ---------- */
  const form = document.querySelector('form.form');
  if (form) {
    const status = form.querySelector('.form__status');
    const messages = {
      name: 'Tell us your name so the engineer knows who to ask for.',
      phone: 'Add a UK phone number, for example 07700 900 418.',
      postcode: 'Add your postcode, for example ME15 6XX.',
      job: 'Choose the closest job type.',
    };
    const check = (input) => {
      const err = form.querySelector(`#${input.id}-err`);
      const ok = input.checkValidity();
      input.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (err) { err.textContent = ok ? '' : messages[input.name]; if (!ok) input.setAttribute('aria-describedby', err.id); }
      return ok;
    };
    const fields = [...form.querySelectorAll('input[required], select[required]')];
    fields.forEach((f) => f.addEventListener('blur', () => { if (f.value) check(f); }));
    fields.forEach((f) => f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true') check(f); }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      status.classList.remove('is-error');
      const bad = fields.filter((f) => !check(f));
      if (bad.length) {
        status.classList.add('is-error');
        status.textContent = bad.length === 1 ? 'One field needs a look.' : `${bad.length} fields need a look.`;
        bad[0].focus();
        return;
      }
      const name = form.querySelector('#f-name').value.trim().split(' ')[0];
      status.textContent = `Thanks ${name}. This is a demo, so nothing was sent: on the live site this goes straight to the engineers.`;
      form.reset();
      fields.forEach((f) => f.setAttribute('aria-invalid', 'false'));
    });
  }
})();

// Solaris site: loops that play only while they are on screen, the film in full, tabs, the request form.
(() => {
  const $ = (selector, root = document) => root.querySelector(selector), $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cinema = $('#cinema'), reel = $('#reel'), loops = $$('video.bg');

  /* media: a poster is fetched when its screen is near, the file when the screen is reached; a loop plays only while it is seen */
  const near = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    if (target.dataset.poster) target.poster = target.dataset.poster;
    near.unobserve(target);
  }), { rootMargin: '150% 0px' });
  const seen = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    target.seen = isIntersecting;
    if (!isIntersecting) { target.pause(); return; }
    if (!target.getAttribute('src') && target.dataset.src) target.src = target.dataset.src;
    if (!still && !(cinema && cinema.open)) target.play().catch(() => {});
  }), { threshold: 0.2 });
  loops.forEach((video) => { near.observe(video); seen.observe(video); });
  if (still) loops.forEach((video) => { video.removeAttribute('autoplay'); video.pause(); });

  /* header and the menu of a narrow screen */
  const header = $('#top'), burger = $('#burger');
  if (header) {
    const settle = () => header.classList.toggle('solid', scrollY > Math.min(innerHeight * 0.6, 420));
    addEventListener('scroll', settle, { passive: true }); settle();
  }
  if (burger) {
    const menu = (open) => { document.body.classList.toggle('menu', open); burger.setAttribute('aria-expanded', String(open)); };
    burger.addEventListener('click', () => menu(!document.body.classList.contains('menu')));
    $$('#sheet a').forEach((link) => link.addEventListener('click', () => menu(false)));
    addEventListener('keydown', (event) => { if (event.key === 'Escape') menu(false); });
  }

  /* things appear once when they come into view */
  const appear = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) { target.classList.add('in'); appear.unobserve(target); }
  }), { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
  $$('[data-reveal],[data-watch]').forEach((element) => appear.observe(element));

  /* the claim lights up word by word while it is scrolled through */
  const claim = $('#claim');
  if (claim && !still) {
    claim.innerHTML = claim.textContent.trim().split(/\s+/).map((word) => `<span>${word}</span>`).join(' ');
    const words = $$('span', claim);
    let queued = false;
    const light = () => {
      queued = false;
      const k = (innerHeight * 0.92 - claim.getBoundingClientRect().top) / (innerHeight * 0.55);
      words.forEach((word, i) => word.classList.toggle('lit', i < Math.round(k * (words.length + 1))));
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(light); } }, { passive: true });
    addEventListener('resize', light); light();
  }

  /* lists where one line is lit at a time */
  $$('[data-cycle]').forEach((list) => {
    if (still) return;
    const items = [...list.children];
    let at = 0, timer = 0;
    const show = () => items.forEach((item, i) => item.classList.toggle('on', i === at));
    show();
    new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = setInterval(() => { at = (at + 1) % items.length; show(); }, Number(list.dataset.cycle));
    }).observe(list);
  });

  /* a row of tabs: click or arrows; pick(button, by hand) does the change */
  function tabs(buttons, pick) {
    const choose = (button, byHand) => {
      buttons.forEach((other) => { const on = other === button; other.setAttribute('aria-selected', String(on)); other.tabIndex = on ? 0 : -1; });
      pick(button, byHand);
    };
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => choose(button, true));
      button.addEventListener('keydown', (event) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        const next = buttons[(i + step + buttons.length) % buttons.length];
        next.focus(); choose(next, true);
      });
    });
    return choose;
  }

  /* team view: three loops in one screen; they follow each other until a tab is chosen by hand */
  const view = $('#view'), viewer = $('#viewer');
  if (view && viewer) {
    const buttons = $$('[data-view]', view);
    const choose = tabs(buttons, (button, byHand) => {
      const name = button.dataset.view;
      buttons.forEach((other) => { $('#' + other.getAttribute('aria-controls')).hidden = other !== button; });
      if (byHand) viewer.loop = true;
      view.classList.add('swap');
      setTimeout(() => {
        viewer.poster = `assets/img/${name}.jpg`; viewer.dataset.src = `assets/media/${name}.mp4`; delete viewer.dataset.poster;
        if (viewer.seen || viewer.getAttribute('src')) { viewer.src = viewer.dataset.src; if (!still && viewer.seen) viewer.play().catch(() => {}); }
        view.classList.remove('swap');
      }, 280);
    });
    viewer.addEventListener('ended', () => choose(buttons[(buttons.findIndex((button) => button.getAttribute('aria-selected') === 'true') + 1) % buttons.length], false));
  }

  /* the aircraft from four sides */
  const stage = $('#stage');
  if (stage) {
    let [front, back] = $$('img', stage);
    tabs($$('[data-shot]'), (button) => {
      const name = button.dataset.shot;
      back.src = `assets/img/s1-${name}.jpg`; back.alt = `S1 aircraft, ${name} view`;
      (back.decode ? back.decode() : Promise.resolve()).catch(() => {}).then(() => { back.classList.remove('off'); front.classList.add('off'); front.alt = ''; [front, back] = [back, front]; });
    });
  }

  /* numbers count up once */
  $$('[data-count]').forEach((element) => {
    if (still) return;
    const end = Number(element.dataset.count);
    new IntersectionObserver(([entry], watcher) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      const from = performance.now();
      const tick = (now) => { const k = Math.min(1, (now - from) / 1100); element.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, { threshold: 0.6 }).observe(element);
  });

  /* the film in full, with sound */
  if (cinema && reel) {
    const slow = (navigator.connection || {}).saveData;   // the size follows the screen; the estimate of speed a browser gives is not used: a long ping alone makes it call a fast line slow
    const file = () => `assets/media/film-${slow ? 480 : innerWidth < 760 ? 720 : 1080}.mp4`;
    $$('[data-cinema]').forEach((button) => button.addEventListener('click', () => {
      if (!cinema.showModal) { location.href = file(); return; }
      if (!reel.getAttribute('src')) reel.src = file();
      loops.forEach((video) => video.pause());
      cinema.showModal(); reel.currentTime = 0; reel.play().catch(() => {});
    }));
    cinema.addEventListener('click', (event) => { if (event.target === cinema || event.target.closest('[data-close]')) cinema.close(); });
    cinema.addEventListener('close', () => { reel.pause(); if (!still) loops.forEach((video) => { if (video.seen) video.play().catch(() => {}); }); });
  }

  /* the footer link opens the full table */
  $$('[data-open-specs]').forEach((link) => link.addEventListener('click', () => { const table = $('#specs'); if (table) table.open = true; }));

  /* the request goes to the mailbox through the form-delivery service; a failure is said plainly and the typed text stays */
  const form = $('#form'), request = $('#request');
  if (form && request) {
    const check = (input) => {
      const label = input.closest('label'), why = $('.why', label), bad = !input.validity.valid;
      label.classList.toggle('bad', bad); input.setAttribute('aria-invalid', String(bad));
      if (why) why.textContent = !bad ? '' : input.validity.valueMissing ? 'Please fill in this field.' : 'Please enter a valid email address.';
      return !bad;
    };
    const checked = $$('input[required]', form);
    checked.forEach((input) => input.addEventListener('blur', () => { if (input.value || input.closest('label').classList.contains('bad')) check(input); }));
    const done = () => { request.classList.add('sent'); const box = $('.done', request); if (box) box.focus({ preventScroll: true }); };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const wrong = checked.filter((input) => !check(input));
      if (wrong.length) { wrong[0].focus(); return; }
      const data = Object.fromEntries(new FormData(form)), button = $('button[type=submit]', form), key = (window.SOLARIS || {}).formKey;
      if (data.website) { done(); return; }   // a robot filled the hidden field: nothing is sent
      delete data.website;
      request.classList.remove('failed'); button.disabled = true; button.textContent = 'Sending…';
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
      try {
        if (!key) throw new Error('the form has no delivery key');
        const reply = await fetch('https://api.web3forms.com/submit', {
          method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ access_key: key, subject: `Solaris demo request: ${data.organisation}`, from_name: 'Solaris website', replyto: data.email, ...data }),
        });
        const answer = await reply.json().catch(() => ({}));
        if (!reply.ok || !answer.success) throw new Error(answer.message || `status ${reply.status}`);
        done();
      } catch (error) {
        request.classList.add('failed'); console.warn('request not sent:', error.message);
      } finally {
        clearTimeout(timer); button.disabled = false; button.textContent = 'Send request';
      }
    });
  }
})();

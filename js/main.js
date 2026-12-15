/* Выезды в ЮАР — логика страницы. Без библиотек. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function store(key, val) {
    try {
      if (val === undefined) return window.sessionStorage.getItem(key);
      window.sessionStorage.setItem(key, val);
    } catch (e) { return null; }
  }

  /* ---------------- Топографические линии для загрузки ---------------- */
  function hash(ix, iy, seed) { var s = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function vnoise(x, y, seed) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    var a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y, seed) { return vnoise(x, y, seed) * 0.6 + vnoise(x * 2.1, y * 2.1, seed + 1) * 0.28 + vnoise(x * 4.3, y * 4.3, seed + 2) * 0.12; }
  var SEG = { 1: [['L', 'B']], 2: [['B', 'R']], 3: [['L', 'R']], 4: [['T', 'R']], 5: [['L', 'T'], ['B', 'R']], 6: [['T', 'B']], 7: [['L', 'T']],
    8: [['L', 'T']], 9: [['T', 'B']], 10: [['T', 'R'], ['L', 'B']], 11: [['T', 'R']], 12: [['L', 'R']], 13: [['B', 'R']], 14: [['L', 'B']] };
  function drawTopo(ctx, w, h, opts) {
    var step = 9, seed = opts.seed || 1, freq = 1 / (opts.scale || 300);
    var cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1, f = new Float32Array(cols * rows), min = 1, max = 0, i, j;
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) { var v = fbm(i * step * freq, j * step * freq, seed); f[j * cols + i] = v; if (v < min) min = v; if (v > max) max = v; }
    ctx.lineWidth = 1;
    for (var k = 1; k < 16; k++) {
      var L = min + (max - min) * (k / 16);
      ctx.strokeStyle = 'rgba(' + opts.color + ',' + (k % 5 === 0 ? opts.alpha * 1.9 : opts.alpha) + ')';
      ctx.beginPath();
      for (j = 0; j < rows - 1; j++) for (i = 0; i < cols - 1; i++) {
        var a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], d = f[(j + 1) * cols + i];
        var segs = SEG[(a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0)]; if (!segs) continue;
        var x0 = i * step, y0 = j * step;
        for (var s = 0; s < segs.length; s++) for (var e = 0; e < 2; e++) {
          var edge = segs[s][e], px, py;
          if (edge === 'T') { px = x0 + step * (L - a) / (b - a); py = y0; }
          else if (edge === 'R') { px = x0 + step; py = y0 + step * (L - b) / (c - b); }
          else if (edge === 'B') { px = x0 + step * (L - d) / (c - d); py = y0 + step; }
          else { px = x0; py = y0 + step * (L - a) / (d - a); }
          if (e === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }
  }
  function sizeCanvas(cv) {
    var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height };
  }

  /* ---------------- Видео первого экрана ---------------- */
  var hero = $('#hero'), video = $('#heroVideo'), audio = $('#heroAudio'), header = $('#header');
  var small = window.matchMedia('(max-width: 800px)').matches;
  (small ? [['assets/video/hero-720.mp4', 'video/mp4']]
         : [['assets/video/hero-1080.webm', 'video/webm'], ['assets/video/hero-1080.mp4', 'video/mp4']]
  ).forEach(function (src) { var el = document.createElement('source'); el.src = src[0]; el.type = src[1]; video.appendChild(el); });
  video.load();

  /* ---------------- Цвет полосок вокруг страницы на телефоне: в тон тому, что сейчас на экране ---------------- */
  var phone = window.matchMedia('(max-width: 900px)').matches, themeMeta = $('meta[name="theme-color"]'), revealed = false;
  function tint() {
    if (!revealed) return;
    var atHero = window.scrollY <= hero.offsetHeight - 80;
    if (atHero === document.body.classList.contains('at-hero')) return;
    document.body.classList.toggle('at-hero', atHero);
    themeMeta.content = getComputedStyle(document.body).backgroundColor;
  }

  /* ---------------- Пятна: экран «прожигается» неровными кляксами ---------------- */
  function makeBlobs(w, h) {
    var cell = Math.max(160, Math.min(w, h) / 3.5), blobs = [];
    for (var y = -cell / 2; y < h + cell; y += cell) for (var x = -cell / 2; x < w + cell; x += cell) {
      var pts = []; for (var k = 0; k < 22; k++) pts.push(0.72 + Math.random() * 0.5);
      blobs.push({ x: x + (Math.random() - 0.5) * cell * 0.8, y: y + (Math.random() - 0.5) * cell * 0.8, r: cell * (0.95 + Math.random() * 0.35), d: Math.random() * 0.55, pts: pts, rot: Math.random() * 6 });
    }
    return blobs;
  }
  function drawBlobs(ctx, blobs, t) {
    ctx.beginPath();
    blobs.forEach(function (b) {
      var tt = Math.max(0, Math.min(1, (t - b.d) / 0.45)); if (!tt) return;
      var r = b.r * (1 - Math.pow(1 - tt, 3));
      for (var k = 0; k <= b.pts.length; k++) {
        var ang = b.rot + (k / b.pts.length) * Math.PI * 2, rr = r * b.pts[k % b.pts.length];
        var px = b.x + Math.cos(ang) * rr, py = b.y + Math.sin(ang) * rr;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    });
    ctx.fill();
  }
  // burn: стираем бумагу пятнами (видно, что под ней); cover: закрываем экран бумагой пятнами
  function blobAnim(ctx, w, h, mode, dur, done) {
    var blobs = makeBlobs(w, h), start = null;
    requestAnimationFrame(function step(now) {
      if (!start) start = now;
      var t = (now - start) / dur;
      if (mode === 'burn') { ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; }
      else { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = paperFill(ctx, w, h); }
      drawBlobs(ctx, blobs, t);
      if (t < 1.05) requestAnimationFrame(step); else done();
    });
  }
  function paperFill(ctx, w, h) {
    if (ctx._paper) return ctx._paper;
    var paperPattern;
    var off = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
    off.width = Math.round(w * dpr); off.height = Math.round(h * dpr);
    var c = off.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#f5f6f2'; c.fillRect(0, 0, w, h);
    drawTopo(c, w, h, { seed: 11, color: '23,26,22', alpha: 0.06, scale: 320 });
    paperPattern = ctx.createPattern(off, 'no-repeat');
    if (paperPattern && paperPattern.setTransform && window.DOMMatrix) paperPattern.setTransform(new DOMMatrix().scale(1 / dpr));
    ctx._paper = paperPattern || '#f5f6f2';
    return ctx._paper;
  }

  /* ---------------- Загрузка: счётчик 0→100, линия дороги, слоган ---------------- */
  var loader = $('#loader'), countEl = $('#loaderCount'), road = $('#loaderRoad'), trail = $('#loaderTrail');
  var roadLen = road.getTotalLength();
  road.style.strokeDasharray = roadLen; road.style.strokeDashoffset = roadLen;
  var notes = [
    'Rocklands\u00a0— один из\u00a0главных боулдеринговых районов мира.',
    'В\u00a0июне–августе в\u00a0ЮАР зима: днём на\u00a0солнце тепло, ночью холодно.',
    'Ночью в\u00a0Седерберге хорошо видно Млечный путь.',
    'Песчаник после дождя мокрый и хрупкий\u00a0— в\u00a0такие дни не\u00a0лазаем.'
  ];
  var noteEl = $('#loaderNote'), noteI = 0;
  var noteTimer = setInterval(function () {
    noteEl.style.opacity = 0;
    setTimeout(function () { noteI = (noteI + 1) % notes.length; noteEl.textContent = notes[noteI]; noteEl.style.opacity = ''; }, 380);
  }, 2600);

  var lc = $('#loaderCanvas'), lcs;
  function paintPaper() {
    lcs = sizeCanvas(lc);
    lcs.ctx.globalCompositeOperation = 'source-over';
    lcs.ctx.fillStyle = '#f5f6f2'; lcs.ctx.fillRect(0, 0, lcs.w, lcs.h);
    drawTopo(lcs.ctx, lcs.w, lcs.h, { seed: 11, color: '23,26,22', alpha: 0.06, scale: 320 });
  }
  paintPaper();
  function pinLoader() { if (phone) loader.style.top = window.scrollY + 'px'; }
  pinLoader(); window.addEventListener('scroll', pinLoader, { passive: true });

  var parts = { fonts: 0, poster: 0, video: 0 };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { parts.fonts = 1; }); else parts.fonts = 1;
  var poster = new Image(); poster.onload = poster.onerror = function () { parts.poster = 1; }; poster.src = 'assets/video/hero-poster.webp';
  if (video.readyState >= 2) parts.video = 1;
  video.addEventListener('loadeddata', function () { parts.video = 1; });
  video.addEventListener('error', function () { parts.video = 1; }, true);

  var minDur = reduceMotion ? 300 : 3200, maxDur = 9000;
  var t0 = performance.now(), shown = 0, loaderDone = false;
  function loaderTick(now) {
    var el = now - t0, ready = parts.fonts * 0.2 + parts.poster * 0.3 + parts.video * 0.5;
    if (el > maxDur) ready = 1;
    var target = Math.min(el / minDur, 1) * 100 * (ready >= 1 ? 1 : Math.min(0.95, 0.15 + ready));
    shown += (target - shown) * 0.1;
    if (target >= 100 && shown > 99.4) shown = 100;
    var p = Math.floor(shown);
    countEl.textContent = p;
    road.style.strokeDashoffset = roadLen * (1 - shown / 100);
    if (p >= 100) { trail.classList.add('is-end'); setTimeout(showTag, reduceMotion ? 0 : 300); return; }
    requestAnimationFrame(loaderTick);
  }
  // при 100 счётчик превращается в слоган, потом бумага «прожигается» и открывается первый экран
  function showTag() {
    clearInterval(noteTimer);
    loader.classList.add('is-tag');
    setTimeout(revealSite, reduceMotion ? 0 : 1900);
  }
  // загрузка показывается при каждом открытии сайта
  requestAnimationFrame(loaderTick);

  function revealSite() {
    if (loaderDone) return; loaderDone = true;
    loader.classList.add('is-done');
    revealed = true; tint();
    if (reduceMotion) { finishLoader(); return; }
    setTimeout(function () { blobAnim(lcs.ctx, lcs.w, lcs.h, 'burn', 1500, finishLoader); }, 450);
    setTimeout(function () { hero.classList.add('is-in'); }, 700);
  }
  function finishLoader() { window.removeEventListener('scroll', pinLoader); loader.remove(); document.body.classList.remove('is-locked'); hero.classList.add('is-in'); }

  /* ---------------- Первый экран реагирует на мышь ---------------- */
  if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var mx = 0, my = 0, tx = 0, ty = 0, raf = 0;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1;
      if (!raf) raf = requestAnimationFrame(follow);
    });
    hero.addEventListener('pointerleave', function () { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(follow); });
    function follow() {
      mx += (tx - mx) * 0.08; my += (ty - my) * 0.08;
      hero.style.setProperty('--mx', mx.toFixed(4)); hero.style.setProperty('--my', my.toFixed(4));
      raf = (Math.abs(tx - mx) > 0.001 || Math.abs(ty - my) > 0.001) ? requestAnimationFrame(follow) : 0;
    }
  }

  /* ---------------- «Поехали»: проезд по дороге ---------------- */
  var driving = false, driveDone = false, driveTimer, fadeId = 0;
  function fadeAudio(to, ms, cb) {
    var from = audio.volume, s = performance.now(), id = ++fadeId;
    (function f(now) { if (id !== fadeId) return; var t = Math.max(0, Math.min(1, (now - s) / ms)); audio.volume = from + (to - from) * t; if (t < 1) requestAnimationFrame(f); else if (cb) cb(); })(s);
  }
  function startDrive(withSound) {
    if (driving || driveDone) return;
    driving = true;
    hero.classList.add('is-driving'); document.body.classList.add('is-driving');
    try { video.currentTime = 0; } catch (e) {}
    video.playbackRate = 1.15;
    var pr = video.play(); if (pr && pr.catch) pr.catch(function () {});
    if (withSound) { audio.volume = 0; var ap = audio.play(); if (ap && ap.catch) ap.catch(function () {}); fadeAudio(0.7, 1500); }
    driveTimer = setTimeout(function () { finishDrive(true, true); }, reduceMotion ? 0 : 6500);
  }
  // Мелодия сама стихает к 15-й секунде: это записано в файле, поэтому работает и на айфоне, где сайт не может менять громкость.
  // Если проезд пропустили раньше, убавляем громкость, а на айфоне переходим на тот же такт в затихающей части.
  var LOOP = 8.276;
  function easeAudio() {
    if (audio.paused) return;
    var was = audio.volume; audio.volume = 0.5;
    var canFade = Math.abs(audio.volume - 0.5) < 0.01; audio.volume = was;
    if (canFade) fadeAudio(0, 3000, function () { audio.pause(); });
    else if (audio.currentTime < LOOP - 1) { try { audio.currentTime += LOOP; } catch (e) {} }
  }
  function finishDrive(scroll, natural) {
    if (driveDone) return; driveDone = true; driving = false;
    clearTimeout(driveTimer);
    hero.classList.remove('is-driving'); hero.classList.add('is-done'); document.body.classList.remove('is-driving');
    if (scroll) goMain();
    if (!natural) easeAudio();
  }
  // переезд в основной экран: бумага закрывает видео пятнами, под ней уже следующий блок
  function goMain() {
    var target = $('.lead');
    if (reduceMotion) { target.scrollIntoView(); return; }
    var cv = document.createElement('canvas');
    cv.className = 'wipe'; document.body.appendChild(cv);
    function pin() { if (phone) cv.style.top = window.scrollY + 'px'; }
    pin(); window.addEventListener('scroll', pin, { passive: true });
    var c = sizeCanvas(cv);
    blobAnim(c.ctx, c.w, c.h, 'cover', 1100, function () {
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
      pin();
      setTimeout(function () { blobAnim(c.ctx, c.w, c.h, 'burn', 1300, function () { window.removeEventListener('scroll', pin); cv.remove(); }); }, 150);
    });
  }
  $('#goSound').addEventListener('click', function () { startDrive(true); });
  $('#goMute').addEventListener('click', function () { startDrive(false); });
  $('#skip').addEventListener('click', function () { finishDrive(true); });
  video.addEventListener('ended', function () { video.pause(); });

  /* ---------------- Шапка и меню ---------------- */
  function onScroll() {
    tint();
    header.classList.toggle('is-solid', window.scrollY > hero.offsetHeight - 80);
    if (driving && window.scrollY > hero.offsetHeight * 0.3) finishDrive(false);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  var burger = $('#burger');
  function setMenu(open) {
    header.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Меню');
  }
  burger.addEventListener('click', function () { setMenu(!header.classList.contains('is-open')); });
  // меню закрывается по ссылке, по нажатию на затемнённый фон и по Escape
  $$('#header a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  $('#menuShade').addEventListener('click', function () { setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && header.classList.contains('is-open')) { setMenu(false); burger.focus(); } });
  window.matchMedia('(min-width: 981px)').addEventListener('change', function (e) { if (e.matches) setMenu(false); });

  /* ---------------- Маршрут поверх фото прорисовывается, когда виден ---------------- */
  var roadBlock = $('#road');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { threshold: 0.35 });
    io.observe(roadBlock);
    io.observe($('#trail'));
  } else { roadBlock.classList.add('in'); $('#trail').classList.add('in'); }

  /* ---------------- Видео в блоках: грузим и играем, только когда видно ---------------- */
  var clips = $$('video.autoplay');
  if ('IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting) {
          if (!v.src && v.dataset.src) v.src = v.dataset.src;
          if (!reduceMotion) { var pp = v.play(); if (pp && pp.catch) pp.catch(function () {}); }
        } else if (!v.paused) v.pause();
      });
    }, { threshold: 0.25 });
    clips.forEach(function (v) { vio.observe(v); });
  } else { clips.forEach(function (v) { v.src = v.dataset.src; }); }

  /* ---------------- Слайдер «Ради чего всё это» ---------------- */
  (function () {
    var root = $('#evenings'); if (!root) return;
    var slides = $$('.ws', root), tabs = $$('.wt', root), i = 0, timer = null, DUR = 7000, visible = false, hover = false;
    root.style.setProperty('--ws-dur', DUR + 'ms');
    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach(function (s, k) { var on = k === i; s.classList.toggle('is-active', on); if (on) s.removeAttribute('hidden'); else s.setAttribute('hidden', ''); });
      tabs.forEach(function (t, k) {
        t.classList.toggle('is-done', k < i);
        t.classList.remove('is-active'); t.setAttribute('aria-selected', k === i ? 'true' : 'false');
      });
      if (tabs[i]) tabs[i].classList.add('is-active');
      // у слайда может быть своё фото (data-slide), остальные показывают общее
      $$('.why-slider__pic', root).forEach(function (p) { p.classList.toggle('is-on', Number(p.dataset.slide) === i); });
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (reduceMotion || !visible || hover) { root.classList.add('is-paused'); return; }
      root.classList.remove('is-paused');
      timer = setTimeout(function () { show(i + 1); }, DUR);
    }
    tabs.forEach(function (t, k) { t.addEventListener('click', function () { show(k); }); });
    $('#wsPrev').addEventListener('click', function () { show(i - 1); });
    $('#wsNext').addEventListener('click', function () { show(i + 1); });
    root.addEventListener('mouseenter', function () { hover = true; schedule(); });
    root.addEventListener('mouseleave', function () { hover = false; show(i); });
    root.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });
    var x0 = null;
    root.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) show(dx < 0 ? i + 1 : i - 1);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) show(i); else schedule(); }, { threshold: 0.4 }).observe(root);
    } else { visible = true; show(0); }
  })();

  /* ---------------- Всплывающие окна ---------------- */
  function openModal(name) {
    var d = document.getElementById('modal-' + name);
    if (!d) return;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  }
  function closeModal(d) { if (d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); } }
  $$('[data-open]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); openModal(b.dataset.open); }); });
  $$('dialog.modal').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) closeModal(d); });
    $$('[data-close]', d).forEach(function (c) { c.addEventListener('click', function () { closeModal(d); }); });
  });
  // Заявки и вопросы уходят в Telegram через send.php на хостинге. Ключа бота в коде сайта нет: он лежит на хостинге вне папки сайта.
  // На других адресах (GitHub, компьютер) формы в тестовом режиме.
  var LEADS_URL = /(^|\.)sokorsh\.com$/.test(location.hostname) ? '/send.php' : '';
  function sendForm(f, msg, data, done) {
    if (!LEADS_URL) { msg.textContent = 'Форма пока в тестовом режиме: сообщение никуда не отправилось.'; return; }
    var btn = $('button[type="submit"]', f);
    if (btn.disabled) return;
    var label = btn.textContent, ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 25000);
    btn.disabled = true; btn.textContent = 'Отправляю…'; msg.textContent = '';
    data.agree = true;
    // обычный текст вместо JSON-заголовка: иначе браузер шлёт предварительный запрос, который Google не принимает
    fetch(LEADS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data), signal: ctl.signal })
      .then(function (r) { return r.json(); })
      .then(function (r) { if (!r.ok) throw new Error('not sent'); f.reset(); msg.textContent = done; })
      .catch(function () {
        msg.textContent = 'Не получилось отправить. Напиши мне, пожалуйста, в ';
        var a = document.createElement('a');
        a.href = 'https://t.me/korzh22'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Telegram';
        msg.appendChild(a); msg.appendChild(document.createTextNode('.'));
      })
      .then(function () { clearTimeout(timer); btn.disabled = false; btn.textContent = label; });
  }
  // без галочки согласия форма не отправляется
  function agreed(f, msg) {
    var box = f.elements.agree, ok = box.checked;
    box.parentNode.classList.toggle('is-miss', !ok);
    if (!ok) { msg.textContent = 'Поставь, пожалуйста, галочку согласия с политикой конфиденциальности.'; box.focus(); }
    return ok;
  }
  $$('.agree input').forEach(function (b) { b.addEventListener('change', function () { if (b.checked) { b.parentNode.classList.remove('is-miss'); $('.form__msg', b.form).textContent = ''; } }); });
  $('#askForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, msg = $('#askMsg');
    if (!f.elements.contact.value.trim() || !f.elements.question.value.trim()) { msg.textContent = 'Напиши, пожалуйста, контакт и вопрос.'; return; }
    if (!agreed(f, msg)) return;
    sendForm(f, msg, { type: 'question', name: f.elements.name.value, contact: f.elements.contact.value, text: f.elements.question.value }, 'Вопрос отправлен! Скоро отвечу.');
  });

  /* ---------------- Форма ---------------- */
  // выезды: карточка под курсором (или в фокусе) раскрывается шире
  var tripCards = $$('#tripsGrid .trip');
  function openTrip(card) { tripCards.forEach(function (c) { c.classList.toggle('is-open', c === card); }); }
  tripCards.forEach(function (c) { c.addEventListener('mouseenter', function () { openTrip(c); }); c.addEventListener('focusin', function () { openTrip(c); }); });
  // все кнопки записи открывают окно; с карточки выезда сразу подставляются её даты
  $$('a[href="#apply"]').forEach(function (a) {
    a.setAttribute('aria-haspopup', 'dialog');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (a.dataset.trip) $('#p-trip').value = a.dataset.trip;
      $('#applyMsg').textContent = '';
      openModal('apply');
    });
  });
  function sendLead(e) {
    e.preventDefault();
    var f = e.target, msg = $('.form__msg', f);
    if (!f.elements.name.value.trim() || !f.elements.contact.value.trim()) { msg.textContent = 'Напиши, пожалуйста, имя и Telegram или телефон.'; return; }
    if (!agreed(f, msg)) return;
    sendForm(f, msg, { type: 'lead', name: f.elements.name.value, contact: f.elements.contact.value, trip: f.elements.trip.value, text: f.elements.comment.value }, 'Заявка отправлена! Скоро напишу тебе.');
  }
  $('#leadForm').addEventListener('submit', sendLead);
  $('#applyForm').addEventListener('submit', sendLead);

  /* ---------------- Тренеры на телефоне: выбираешь даты — появляется тренер ---------------- */
  (function () {
    var btns = $$('.pick button');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (x) {
          var on = x === b;
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
          document.getElementById(x.getAttribute('aria-controls')).classList.toggle('is-picked', on);
        });
      });
    });
  })();

  /* ---------------- Отзывы: листаются пальцем, мышью и стрелками ---------------- */
  (function () {
    var list = $('#rvList'), prev = $('#rvPrev'), next = $('#rvNext'), x0 = 0, s0 = 0, drag = false;
    function edges() { prev.disabled = list.scrollLeft < 8; next.disabled = list.scrollLeft > list.scrollWidth - list.clientWidth - 8; }
    function move(dir) {
      var step = list.children[1].offsetLeft - list.children[0].offsetLeft;
      var n = Math.max(1, Math.floor(list.clientWidth * 0.8 / step));
      list.scrollBy({ left: dir * n * step, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    prev.addEventListener('click', function () { move(-1); });
    next.addEventListener('click', function () { move(1); });
    list.addEventListener('scroll', edges, { passive: true });
    list.addEventListener('scrollend', edges);
    window.addEventListener('resize', edges);
    list.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button) return; drag = true; x0 = e.clientX; s0 = list.scrollLeft; });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (Math.abs(e.clientX - x0) > 4) list.classList.add('is-drag');
      list.scrollLeft = s0 - (e.clientX - x0);
    });
    window.addEventListener('pointerup', function () { drag = false; list.classList.remove('is-drag'); });
    edges();
  })();

  /* ---------------- Маркер в заголовках ---------------- */
  var marks = document.querySelectorAll('.mk, .lead__text');
  if ('IntersectionObserver' in window) {
    var mio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-on'); mio.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -15% 0px' });
    marks.forEach(function (m) { mio.observe(m); });
  } else {
    marks.forEach(function (m) { m.classList.add('is-on'); });
  }

  /* ---------------- Гайд: телефон сам листает экраны ---------------- */
  (function () {
    var gd = $('#guide'); if (!gd) return;
    var tabs = $$('.gd__tab', gd), screens = $$('.ps', gd), cur = 0, timer = null, TIME = 4500, visible = false, hover = false;
    function show(i) {
      cur = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, k) { var on = k === cur; t.classList.toggle('is-active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
      screens.forEach(function (s, k) { s.classList.toggle('is-active', k === cur); });
      // перезапуск анимаций полоски и экрана
      var bar = tabs[cur].querySelector('i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (reduceMotion || !visible || hover) return;
      timer = setTimeout(function () { show(cur + 1); }, TIME);
    }
    gd.style.setProperty('--gd-time', TIME + 'ms');
    tabs.forEach(function (t, k) { t.addEventListener('click', function () { show(k); }); });
    gd.addEventListener('mouseenter', function () { hover = true; gd.classList.add('is-paused'); clearTimeout(timer); });
    gd.addEventListener('mouseleave', function () { hover = false; gd.classList.remove('is-paused'); show(cur); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        gd.classList.toggle('is-run', visible && !reduceMotion);
        if (visible) show(cur); else clearTimeout(timer);
      }, { threshold: 0.3 }).observe(gd);
    }
    var pl = $('#plan');
    if (pl) {
      if ('IntersectionObserver' in window && !reduceMotion) {
        var po = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { pl.classList.add('in'); po.disconnect(); } }, { threshold: 0.3 });
        po.observe(pl);
      } else pl.classList.add('in');
    }
  })();

  /* ---------------- Как проходят дни: переключатель и таймлайн ---------------- */
  (function () {
    var dy = $('.dy'); if (!dy) return;
    var sw = $('.dy__switch', dy), tRock = $('#dyTabRock'), tRest = $('#dyTabRest'), pRock = $('#dyRock'), pRest = $('#dyRest');
    function setTab(rest) {
      sw.classList.toggle('is-rest', rest);
      tRock.classList.toggle('is-active', !rest); tRest.classList.toggle('is-active', rest);
      tRock.setAttribute('aria-selected', rest ? 'false' : 'true'); tRest.setAttribute('aria-selected', rest ? 'true' : 'false');
      pRock.hidden = rest; pRest.hidden = !rest;
      pRock.classList.toggle('is-active', !rest); pRest.classList.toggle('is-active', rest);
      if (rest) clearTimeout(timer); else go(cur);
    }
    tRock.addEventListener('click', function () { setTab(false); });
    tRest.addEventListener('click', function () { setTab(true); });

    var steps = $$('.tl__step', dy), pics = $$('.tl__pics img', dy), box = $('.tl__pics', dy), cur = 0, timer = null, visible = false, hover = false;
    var narrow = window.matchMedia('(max-width: 900px)'); // на телефоне шаги переключаются только нажатием, чтобы страница не прыгала
    function readTime(step) { return Math.max(4500, step.querySelector('.tl__text').textContent.length * 55); } // чем длиннее текст, тем дольше показ
    function go(i) {
      cur = (i + steps.length) % steps.length;
      steps.forEach(function (s, k) { s.classList.toggle('is-active', k === cur); });
      pics.forEach(function (p, k) { p.classList.toggle('is-active', k === cur); });
      box.setAttribute('data-pic', cur);
      var time = readTime(steps[cur]); dy.style.setProperty('--tl-time', time + 'ms');
      var bar = steps[cur].querySelector('.tl__bar'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      clearTimeout(timer);
      if (!reduceMotion && visible && !hover && !pRock.hidden && !narrow.matches) timer = setTimeout(function () { go(cur + 1); }, time);
    }
    steps.forEach(function (s, k) { s.querySelector('button').addEventListener('click', function () { go(k); }); });
    // на телефоне под текст шага сразу отведено место по самому длинному: при переключении ничего не прыгает
    function fitText() {
      var max = 0;
      steps.forEach(function (s) { max = Math.max(max, s.querySelector('.tl__text').scrollHeight); });
      if (max) dy.style.setProperty('--tl-text', max + 'px');
    }
    fitText(); window.addEventListener('resize', fitText);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitText);
    pRock.addEventListener('mouseenter', function () { hover = true; dy.classList.add('is-paused'); clearTimeout(timer); });
    pRock.addEventListener('mouseleave', function () { hover = false; dy.classList.remove('is-paused'); go(cur); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        dy.classList.toggle('is-run', visible && !reduceMotion);
        if (visible) go(cur); else clearTimeout(timer);
      }, { threshold: 0.3 }).observe(pRock.parentNode);
    }
  })();

  /* ---------------- Ресайз ---------------- */
  var lastW = window.innerWidth, rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { if (window.innerWidth === lastW) return; lastW = window.innerWidth; if (!loaderDone && document.body.contains(lc)) paintPaper(); }, 200);
  });
})();

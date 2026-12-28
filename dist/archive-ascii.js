(() => {
  'use strict';
  const frames = window.museumFrames;
  if (!frames || !window.createAsciiMorph || !globalThis.createAsciiFrames ||
      !window.IntersectionObserver || !window.ResizeObserver) return;

  const originsColors = {
    dark: [
      [[119,149,185],[146,225,241],[255,198,126]],
      [[116,151,196],[164,206,255],[159,245,189]],
      [[143,132,184],[199,181,249],[248,196,147]]
    ],
    light: [
      [[96,114,149],[22,104,131],[146,65,27]],
      [[98,119,149],[47,75,158],[29,109,80]],
      [[116,101,151],[92,59,155],[152,69,40]]
    ]
  };

  function box(path, left, top, right, bottom, density, tone) {
    path([[left,top],[right,top],[right,bottom],[left,bottom],[left,top]], density, tone);
  }

  function arcade({ put, path, area, curve }) {
    const face = [[.29,.14],[.64,.14],[.64,.47],[.69,.57],[.62,.63],[.62,.87],[.28,.87],[.28,.61],[.34,.54],[.29,.47],[.29,.14]];
    path([[.64,.14],[.75,.21],[.75,.46],[.78,.55],[.74,.67],[.74,.84],[.62,.87]], .68, 0);
    area((x,y,grain) => {
      if (grain > .53 && x > .647 && x < .744 && y > .219 + (x-.65)*.34 && y < .86-(x-.65)*.28) put(x,y,.28+grain*.22,0);
      if (grain > .57 && x > .30 && x < .60 && y > .646 && y < .86) put(x,y,.19+grain*.14,0);
    });
    path(face, .94, 1);
    box(path,.315,.165,.613,.219,.76,2);
    path([[.338,.193],[.586,.193]], .68, 2);
    box(path,.324,.252,.607,.47,.68,1);
    box(path,.348,.276,.583,.439,.47,0);
    path([[.376,.318],[.376,.365]], .94, 2);
    path([[.551,.347],[.551,.396]], .94, 2);
    put(.463,.362,1,2);
    path([[.432,.374],[.450,.367]], .55, 1);
    path([[.338,.507],[.614,.507],[.655,.565],[.313,.59],[.338,.507]], .74, 1);
    path([[.382,.55],[.382,.521]], .92, 2);
    put(.382,.518,1,2);put(.531,.547,1,2);put(.566,.542,.87,2);
    box(path,.405,.675,.507,.758,.54,0);
    path([[.442,.707],[.470,.707]], .96,2);
    curve(t => [.48+(t-.5)*.63,.892+.009*Math.sin(t*Math.PI)], .42,0);
  }

  function microcomputer({ put, path, area }) {
    area((x,y,grain) => {
      if (grain > .45 && x > .264 && x < .633 && y > .235 && y < .472) put(x,y,.15+grain*.21,0);
      if (grain > .58 && x > .652 && x < .727 && y > .213 && y < .482) put(x,y,.34+grain*.22,0);
    });
    path([[.225,.18],[.657,.18],[.738,.226],[.738,.485],[.659,.519],[.225,.519],[.225,.18]], .91, 1);
    path([[.657,.181],[.657,.518]], .70, 1);
    box(path,.251,.214,.630,.481,.62,0);
    path([[.276,.237],[.602,.237],[.615,.257],[.615,.439],[.597,.460],[.276,.460],[.262,.44],[.262,.255],[.276,.237]], .78, 1);
    path([[.322,.31],[.367,.348],[.322,.388]], .98,2);
    path([[.400,.386],[.485,.386]], .96,2);
    path([[.347,.52],[.347,.558],[.55,.558],[.55,.52]], .74,0);
    path([[.235,.59],[.654,.59],[.776,.758],[.124,.758],[.235,.59]], .93,1);
    path([[.124,.758],[.124,.793],[.776,.793],[.776,.758]], .72,0);
    for (let row = 0; row < 4; row++) {
      const y = .618 + row * .034;
      for (let key = 0; key < 16; key++) {
        put(.218-row*.011 + key*(.031+row*.0016), y, key%4===0 ? .82 : .62, row===3 && key<2 ? 2 : 1);
      }
    }
    box(path,.775,.530,.927,.632,.66,2);
    put(.817,.575,.91,2);put(.884,.575,.91,2);
    path([[.779,.641],[.921,.641]], .41,0);
  }

  function classroom({ put, path, area, curve }) {
    function terminal(x, y, size) {
      const trace = (points, density, tone) => path(points.map(([u,v])=>[x+u*size,y+v*size]),density,tone);
      trace([[0,0],[.77,0],[.93,.13],[.93,.66],[.77,.74],[0,.74],[0,0]], .86,1);
      trace([[.77,0],[.77,.74]], .58,0);
      trace([[.09,.095],[.67,.095],[.67,.605],[.09,.605],[.09,.095]], .62,0);
      trace([[.19,.24],[.27,.33],[.19,.42],[.40,.42],[.53,.42]], .88,2);
      trace([[.32,.74],[.32,.85],[.49,.85],[.49,.74]], .66,1);
      trace([[.075,.90],[.68,.90],[.79,1.09],[-.04,1.09],[.075,.90]], .78,1);
    }
    area((x,y,grain) => {
      if (grain > .946 && x>.08 && x<.92 && y>.14 && y<.83) put(x,y,.32,0);
    });
    terminal(.37,.14,.30);
    terminal(.105,.514,.285);
    terminal(.624,.514,.285);
    path([[.487,.481],[.487,.71],[.389,.71]], .58,2);
    path([[.487,.71],[.563,.71],[.563,.64],[.616,.64]], .57,2);
    put(.487,.71,1,2);
    curve(t=>[.50+(t-.50)*.85,.865+.035*Math.sin(t*Math.PI)],.39,0);
  }

  const pioneersColors = {
    dark: [
      [[154,129,109],[255,199,132],[253,230,187]],
      [[106,141,190],[174,205,255],[149,243,190]],
      [[143,128,188],[206,181,250],[255,168,151]]
    ],
    light: [
      [[133,102,81],[157,75,26],[111,68,29]],
      [[96,117,157],[48,76,158],[24,111,70]],
      [[113,96,147],[92,59,145],[154,63,70]]
    ]
  };

  function cassette({ put, path, curve, area }) {
    const at = (u, v, lift = 0) => [.10 + .69 * u + .13 * v, .30 - .055 * u + .41 * v + lift];
    const trace = (points, density, tone, lift) => path(points.map(([u,v]) => at(u,v,lift)), density, tone);
    const shell = [[.04,0],[.97,0],[1,.09],[1,.91],[.96,1],[.04,1],[0,.91],[0,.09],[.04,0]];
    area((x,y,grain) => {
      const dx = x - .10, dy = y - .30;
      const u = (.41 * dx - .13 * dy) / .29005, v = (.055 * dx + .69 * dy) / .29005;
      if (u > .02 && u < .98 && v > .03 && v < .97 && grain > .49) put(x,y,.20 + grain * .24,0);
    });
    curve(t => [.56 + .31 * Math.sin(t * Math.PI), .71 + .19 * Math.sin(t * Math.PI * .95)], .42, 0);
    trace(shell, .54, 0, .055);
    trace([[1,.11],[1,.9],[.96,1],[.04,1]], .77, 1, .055);
    trace(shell, .96, 1);
    trace([[.09,.14],[.91,.14],[.91,.72],[.09,.72],[.09,.14]], .72, 1);
    trace([[.13,.25],[.86,.25]], .56, 0);
    trace([[.13,.64],[.86,.64]], .65, 1);
    trace([[.28,.99],[.34,.80],[.65,.80],[.71,.99]], .81, 2);
    trace([[.29,.40],[.71,.40],[.71,.56],[.29,.56],[.29,.40]], .53, 0);
    for (const center of [.31,.69]) {
      curve(t => at(center + .126 * Math.cos(t * Math.PI * 2), .48 + .182 * Math.sin(t * Math.PI * 2)), .96, 2);
      curve(t => at(center + .070 * Math.cos(t * Math.PI * 2), .48 + .103 * Math.sin(t * Math.PI * 2)), .81, 1);
      for (let tooth = 0; tooth < 6; tooth++) {
        const angle = tooth * Math.PI / 3;
        put(...at(center + .041 * Math.cos(angle), .48 + .062 * Math.sin(angle)), .89, 2);
      }
    }
    for (const [u,v] of [[.052,.10],[.949,.10],[.052,.89],[.949,.89]]) put(...at(u,v),1,2);
  }

  function homeMicro({ put, path, area }) {
    area((x,y,grain) => {
      if (grain > .59 && x > .30 && x < .64 && y > .26 && y < .49) put(x,y,.16+grain*.26,0);
      if (grain > .57 && x > .71 && x < .80 && y > .24 && y < .56) put(x,y,.34+grain*.22,0);
    });
    path([[.247,.177],[.704,.177],[.799,.223],[.799,.555],[.722,.601],[.222,.601],[.247,.177]], .96, 1);
    path([[.704,.177],[.722,.601]], .73, 1);
    box(path,.277,.222,.671,.545,.56,0);
    path([[.298,.25],[.648,.25],[.657,.273],[.657,.486],[.634,.511],[.296,.511],[.286,.486],[.286,.27],[.298,.25]], .81,1);
    path([[.328,.316],[.373,.358],[.328,.400]], .98,2);
    path([[.408,.398],[.478,.398]], .95,2);
    for (let row = 0; row < 3; row++) {
      path([[.51,.325+row*.052],[.613-row*.024,.325+row*.052]], .43+row*.07,0);
    }
    put(.677,.57,1,2);
    path([[.22,.638],[.733,.638],[.886,.817],[.098,.817],[.22,.638]], .93,1);
    path([[.098,.817],[.098,.857],[.886,.857],[.886,.817]], .71,0);
    for (let row = 0; row < 4; row++) {
      const y = .661 + row*.037;
      for (let key = 0; key < 16; key++) put(.225-row*.015+key*(.032+row*.0022),y,key%5===0?.84:.66, row===3 && key>4 && key<11 ? 2 : 1);
    }
    path([[.38,.797],[.60,.797]], .91,2);
  }

  function floppyLibrary({ put, path, area }) {
    function disk(x,y,size,tilt,density,tone) {
      const at = (u,v) => [x + size*(u+v*tilt), y + size*(v-u*tilt*.68)];
      const trace = (points, amount, color) => path(points.map(([u,v]) => at(u,v)), amount*density, color);
      trace([[0,0],[.84,0],[1,.135],[1,1],[0,1],[0,0]], .98,tone);
      trace([[.17,.04],[.72,.04],[.72,.34],[.17,.34],[.17,.04]], .75,tone);
      trace([[.45,.08],[.63,.08],[.63,.29],[.45,.29],[.45,.08]], .88,2);
      trace([[.10,.49],[.9,.49],[.9,.9],[.10,.9],[.10,.49]], .7,tone);
      for(let row = 0; row < 4; row++) trace([[.18,.58+row*.071],[.82-row*.081,.58+row*.071]],.79-row*.10,row===0?2:tone);
      put(...at(.89,.12), .91*density,2);
      put(...at(.054,.955), .70*density,tone);
    }
    area((x,y,grain) => {
      if (grain > .96 && x>.06 && x<.93 && y>.12 && y<.87) put(x,y,.29,0);
    });
    disk(.11,.31,.37,-.12,.63,0);
    disk(.55,.30,.35,.15,.72,0);
    disk(.29,.20,.48,.035,1,1);
    path([[.09,.77],[.24,.82],[.78,.82],[.91,.76]],.42,0);
  }


  function mountArchiveArt({ panelSelector, storiesSelector, entrySelector, drawings, palettes, aspect, timeline = false }) {
    const panel = document.querySelector(panelSelector);
    const canvas = panel?.querySelector('canvas');
    const stories = document.querySelector(storiesSelector);
    const shelf = panel?.parentElement;
    const layout = shelf?.parentElement;
    const entries = stories ? [...stories.querySelectorAll(entrySelector)] : [];
    if (!canvas || !layout || entries.length !== drawings.length) return;
    const artwork = window.createAsciiMorph(canvas, {
      aspect, palettes,
      makeFrames: (columns, rows) => globalThis.createAsciiFrames(drawings, columns, rows)
    });
    if (!artwork.ready) return;

    const root = document.documentElement;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () => root.classList.contains('motion-reduced') ||
      (preference.matches && !root.classList.contains('motion-full'));
    const meter = shelf.querySelector('.archive-scroll-track');
    const year = timeline ? shelf.querySelector('.era-year') : null;
    const chapters = entries.length - 1;
    let visible = false, dirty = true, suspended = false, width = 0, height = 0;
    const storyProgress = window.createAsciiStoryProgress(entries, shelf);
    let activeChapter = -1, previousProgress = -1;
    const canRender=()=>visible&&!suspended&&!document.hidden&&
      !['modal-open','is-game-fullscreen','is-game-focused','is-exhibition-menu-open'].some(mode=>root.classList.contains(mode));
    layout.classList.add('has-scroll-story');

    function updateChapter(index, reduced) {
      if (index !== activeChapter) {
        entries.forEach((entry, i) => entry.classList.toggle('is-active', i === index));
        activeChapter = index;
      }
      if (!year) return;
      const value = entries[index].dataset.timelineYear;
      if (year.dataset.year === value && (!reduced || !year.firstElementChild)) return;
      window.gsap?.killTweensOf(year.children);
      year.dataset.year = value;
      if (reduced || !window.gsap) year.textContent = value;
      else {
        const digits = [...value].map(digit => {
          const span = document.createElement('span');
          span.className = 'year-char';
          span.textContent = digit;
          return span;
        });
        year.replaceChildren(...digits);
        window.gsap.fromTo(digits, { yPercent: 100 }, { yPercent: 0, duration: .72, stagger: .045, ease: 'power4.out', overwrite: true });
      }
    }

    function draw() {
      if (!canRender()) return;
      artwork.resize(width, height);
      artwork.setBackdrop(root.dataset.theme === 'dark');
      const progress = storyProgress.progress();
      const active = Math.round(progress * chapters), reduced = isReduced();
      updateChapter(active, reduced);
      artwork.render(reduced ? active / chapters : progress);
      if (progress !== previousProgress) {
        meter?.style.setProperty('--archive-progress', String(progress));
        previousProgress = progress;
      }
      if (!panel.classList.contains('has-ascii')) panel.classList.add('has-ascii');
    }

    function measure() {
      width = Math.max(1, canvas.clientWidth); height = Math.max(1, canvas.clientHeight);
      storyProgress.measure(window.innerWidth <= 760);
      dirty = false;
      frames.write(draw);
    }
    function queue() {
      if (!canRender()) return;
      if (dirty) frames.read(measure);
      else frames.write(draw);
    }
    function invalidate() { dirty = true; queue(); }
    function stop() { frames.cancel(measure); frames.cancel(draw); }
    function sync(){if(canRender())invalidate();else stop();}

    const intersection = new IntersectionObserver(([entry])=>{
      visible = entry.isIntersecting;
      if (visible) invalidate(); else stop();
    });
    intersection.observe(panel);
    const sizes = new ResizeObserver(invalidate);
    sizes.observe(shelf);
    sizes.observe(stories);
    sizes.observe(document.body);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', invalidate, { passive: true });
    window.visualViewport?.addEventListener('resize', invalidate, { passive: true });
    window.addEventListener('lart-lang-change', invalidate);
    window.addEventListener('lart-theme-change', queue);
    window.addEventListener('lart-motion-change', invalidate);
    window.addEventListener('lart-dialog-change', sync);
    window.addEventListener('lart-arcade-change', sync);
    window.addEventListener('lart-menu-change', sync);
    window.addEventListener('lart-entrance-complete', invalidate);
    window.ScrollTrigger?.addEventListener('refresh', invalidate);
    preference.addEventListener('change', invalidate);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else invalidate(); });
    window.addEventListener('pagehide', () => { suspended = true; stop(); });
    window.addEventListener('pageshow', () => { suspended = false; invalidate(); });
  }

  mountArchiveArt({
    panelSelector: '.origins-ascii', storiesSelector: '.origins-stories', entrySelector: '.history-origin-entry',
    drawings: [arcade, microcomputer, classroom], palettes: originsColors, aspect: 1.19
  });
  mountArchiveArt({
    panelSelector: '.pioneers-ascii', storiesSelector: '.timeline-spine', entrySelector: '.timeline-entry',
    drawings: [cassette, homeMicro, floppyLibrary], palettes: pioneersColors, aspect: 1.34, timeline: true
  });
})();

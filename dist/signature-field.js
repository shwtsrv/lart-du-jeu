(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = value => Math.max(0, Math.min(1, value));
  const noise = (x, y) => {
    const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return hash - Math.floor(hash);
  };

  function createGrid(columns, rows) {
    const cells = new Array(columns * rows);
    function put(x, y, density, tone) {
      const column = Math.floor(x * columns), row = Math.floor(y * rows);
      if (column < 0 || column >= columns || row < 0 || row >= rows) return;
      const index = row * columns + column;
      if (!cells[index] || density >= cells[index].density) {
        cells[index] = { x: column, y: row, density: clamp(density), tone };
      }
    }
    function area(sample) {
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        sample((x + .5) / columns, (y + .5) / rows, noise(x, y));
      }
    }
    function path(points, density, tone) {
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1], [nextX, nextY] = points[i];
        const count = Math.max(1, Math.ceil(2 * Math.hypot((nextX - x) * columns, (nextY - y) * rows)));
        for (let j = 0; j <= count; j++) put(x + (nextX - x) * j / count, y + (nextY - y) * j / count, density, tone);
      }
    }
    function curve(sample, density, tone, steps = columns * 2) {
      path(Array.from({ length: steps + 1 }, (_, i) => sample(i / steps)), density, tone);
    }
    return { put, area, path, curve, points: () => cells.filter(Boolean) };
  }

  function drawnImage({ put, area, path, curve }) {
    const page = (u, v, offset = 0) => [.13 + .54 * u + .19 * v + .6 * offset, .24 - .15 * u + .56 * v + offset];
    const trace = (points, density, tone, offset) => path(points.map(([u, v]) => page(u, v, offset)), density, tone);
    const border = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    trace(border, .34, 0, .12);
    trace(border, .52, 0, .069);
    trace([[1, 0], [1, 1], [0, 1]], .74, 1, .069);
    area((x, y, grain) => {
      const dx = x - .13, dy = y - .24;
      const u = (.56 * dx - .19 * dy) / .3309, v = (.15 * dx + .54 * dy) / .3309;
      if (u > 0 && u < 1 && v > 0 && v < 1 && grain > .37) {
        put(x, y, .15 + grain * .24, 0);
      }
    });
    trace(border, .94, 1);
    function panel(left, top, right, bottom, density) {
      trace([[left, top], [right, top], [right, bottom], [left, bottom], [left, top]], density, 1);
    }
    panel(.075, .10, .925, .59, .67);
    panel(.075, .67, .46, .9, .62);
    panel(.54, .67, .925, .9, .62);
    curve(t => page(.67 + .092 * Math.cos(t * TAU), .28 + .085 * Math.sin(t * TAU)), .86, 2);
    trace([[.08,.49],[.27,.29],[.40,.40],[.48,.34],[.65,.51],[.79,.43],[.92,.53]], .83, 1);
    trace([[.08,.545],[.29,.44],[.39,.48],[.46,.43],[.63,.56]], .58, 0);
    trace([[.12,.85],[.23,.74],[.33,.84],[.43,.76]], .82, 2);
    for (let i = 0; i < 3; i++) trace([[.60,.72+i*.056],[.87-i*.055,.72+i*.056]], .66 - i * .08, 1);
    for (const [u, v] of [[.025,.046],[.965,.046],[.965,.957],[.025,.957]]) put(...page(u, v), 1, 2);
  }

  function livingSystems({ put, path, area }) {
    const roots = [[.16,.82],[.26,.92],[.39,.95],[.65,.95],[.78,.89],[.86,.78]];
    roots.forEach(([x, y], i) => path([[.50,.83],[.50+(x-.50)*.52,.87],[x,y]], .40 + (i%2)*.13, 0));
    path([[.48,.9],[.50,.83],[.52,.68],[.49,.57],[.52,.47]], .92, 1);
    function branch(x, y, angle, length, depth, seed) {
      const endX = x + Math.cos(angle) * length;
      const endY = y + Math.sin(angle) * length * 1.36;
      const bend = (noise(seed, depth) - .5) * .06;
      path([[x,y],[(x+endX)/2+bend,(y+endY)/2],[endX,endY]], .48 + depth * .13, depth > 1 ? 1 : 0);
      put(endX, endY, depth > 0 ? .82 : 1, 2);
      if (!depth) return;
      branch(endX, endY, angle - .55 - noise(seed, 1) * .26, length * .59, depth - 1, seed * 2);
      branch(endX, endY, angle + .51 + noise(seed, 2) * .28, length * .65, depth - 1, seed * 2 + 1);
    }
    branch(.50,.69,-2.61,.205,3,3);
    branch(.52,.67,-.49,.198,3,5);
    branch(.49,.57,-2.11,.181,3,7);
    branch(.50,.56,-1.05,.187,3,11);
    branch(.52,.47,-1.52,.145,2,13);
    area((x,y,grain) => {
      const halo = ((x-.50)/.41)**2 + ((y-.43)/.36)**2;
      if (halo < 1 && grain > .927) put(x, y, .26 + (grain - .92) * 2, grain > .987 ? 2 : 0);
    });
  }

  function electronicDreams({ put, path, curve, area }) {
    const signal = t => Math.sin(Math.PI * t) ** .65 *
      (.21 * Math.sin(t * TAU * 2.4 - .8) + .085 * Math.sin(t * TAU * 5.6 + .4));
    area((x,y,grain) => {
      const t = (x - .055) / .89;
      if (t < 0 || t > 1) return;
      const span = Math.abs(signal(t)) * 1.25 + .058;
      if (Math.abs(y-.50) < span && grain > .39) put(x, y, .14 + grain * .31, 0);
      if (Math.abs(y-.50) < .019 && grain > .37) put(x, y, .44, 0);
    });
    for (let lane = 0; lane < 5; lane++) {
      curve(t => {
        const s = Math.sin(Math.PI * t);
        return [.055 + t * .89, .50 + signal(t) * (1 - lane * .33) +
          (lane - 2) * .046 * s + .046 * Math.sin(t * TAU * 3.5 + lane) * s];
      }, [.97,.76,.66,.74,.89][lane], lane === 0 || lane === 4 ? 2 : 1);
    }
    for (let i = 1; i < 21; i++) {
      const t = i / 21, x = .055 + t * .89, peak = .09 + Math.abs(signal(t)) * 1.06;
      path([[x,.51 - peak],[x,.51 + peak]], .26 + (i % 5 === 0 ? .18 : 0), 0);
    }
    for (const t of [.18,.36,.57,.76]) put(.055 + t * .89,.50 + signal(t),1,2);
  }

  function beautifulMelancholy({ put, area, curve }) {
    area((x,y,grain) => {
      const u = (x-.51)/.18, v = (y-.37)/.268;
      const moon = Math.hypot(u, v), shadow = Math.hypot(u-.42, v+.23);
      if (moon < 1 && shadow > .9) {
        put(x,y,moon > .88 || shadow < 1.01 ? .97 : .47 + grain * .43, moon > .72 ? 2 : 1);
      } else if (y < .65 && grain > .976) {
        put(x,y,grain > .994 ? .86 : .30,grain > .994 ? 2 : 0);
      }
      if (y > .68 && y < .93) {
        const depth = (y-.68)/.25, drift = .043 * Math.sin(y*36);
        const spread = .10 + depth*.33;
        const strength = 1 - Math.abs(x-.49-drift)/spread;
        if (strength > 0 && grain > .36 + depth*.22) {
          put(x,y,.17 + strength * (.53 - depth*.28),strength > .75 ? 2 : 0);
        }
      }
    });
    for (let i = 0; i < 4; i++) {
      const width = .30 + i * .12;
      curve(t => [.5 + (t-.5) * width, .69+i*.054+.012*Math.sin(t*TAU*2.2+i)], .44 - i*.055, i === 0 ? 1 : 0);
    }
  }

  function spatialKey({ x, y }) {
    let key = 0;
    for (let bit = 0; bit < 7; bit++) key |= ((x >> bit & 1) | (y >> bit & 1) << 1) << (bit * 2);
    return key;
  }
  function createFrames(drawings, columns, rows) {
    const forms = drawings.map(draw => {
      const grid = createGrid(columns, rows);
      draw(grid);
      return grid.points().sort((a,b) => spatialKey(a) - spatialKey(b));
    });
    const count = Math.max(...forms.map(form => form.length));
    return forms.map(form => Array.from({ length: count }, (_, i) => form[Math.floor(i * form.length / count)]));
  }
  globalThis.createAsciiFrames = createFrames;
  globalThis.createSignatureAsciiFrames = (columns, rows) =>
    createFrames([drawnImage, livingSystems, electronicDreams, beautifulMelancholy], columns, rows);
})();

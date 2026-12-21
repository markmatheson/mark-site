// The robot in the header: two-link inverse kinematics, taught points, and a RAPID listing.
(() => {
  const $ = id => document.getElementById(id), svg = $("cell"), NS = svg.namespaceURI;
  const S = { x: 838, y: 446 }, L1 = 320, L2 = 374, TOOL = 74, MM = 7, SPEED = 1000; // 1 svg unit = 7 mm
  const DEMO = [[690, 300], [634, 222], [500, 206], [376, 218], [300, 284], [240, 330], [150, 346], [84, 372]];
  const HOME = { x: 640, y: 150 }, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let pts = DEMO.map(([x, y]) => ({ x, y })), tcp = { ...HOME }, raf = 0;

  const pose = p => {
    tcp = p;
    const a = Math.PI - .35 - (p.x - 80) / 700;            // gun leans over as it reaches out
    let w = { x: p.x - Math.cos(a) * TOOL, y: p.y - Math.sin(a) * TOOL };
    let dx = w.x - S.x, dy = w.y - S.y, r = Math.hypot(dx, dy);
    const m = Math.min(L1 + L2 - 1, Math.max(L2 - L1 + 20, r));
    w = { x: S.x + dx / r * m, y: S.y + dy / r * m }; r = m;
    const base = Math.atan2(dy, dx), k = Math.acos((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r));
    const t1 = base + k, e = { x: S.x + Math.cos(t1) * L1, y: S.y + Math.sin(t1) * L1 };
    const t2 = Math.atan2(w.y - e.y, w.x - e.x), deg = v => v * 180 / Math.PI;
    const put = (id, q, t) => $(id).setAttribute("transform", `translate(${q.x} ${q.y}) rotate(${deg(t)})`);
    put("l1", S, t1); put("s0", S, 0); put("l2", e, t2); put("gun", w, Math.atan2(p.y - w.y, p.x - w.x));
    const n = { x: Math.sin(t2) * 46, y: -Math.cos(t2) * 46 }, s = n.y > 0 ? -1 : 1;
    $("hose").setAttribute("d", `M${S.x + 20} ${S.y - 20}Q${e.x + 70} ${e.y - 10} ${e.x + n.x * s * .6} ${e.y + n.y * s * .6}T${w.x} ${w.y - 8}`);
  };
  const reach = p => { const a = Math.PI - .35 - (p.x - 80) / 700; return Math.hypot(p.x - Math.cos(a) * TOOL - S.x, p.y - Math.sin(a) * TOOL - S.y) < L1 + L2 - 2; };
  const list = a => a.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const len = a => a.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - a[i].x, p.y - a[i].y), 0);

  const show = (active = -1) => {
    $("plan").setAttribute("points", list(pts));
    $("pts").replaceChildren(...pts.map((p, i) => {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", i === active ? 10 : 6); return c;
    }));
    const L = len(pts) * MM;
    $("rp").textContent = pts.length; $("rl").textContent = (L / 1000).toFixed(1); $("rt").textContent = (L / SPEED).toFixed(1);
    const rows = ["PROC SealBody()", "  MoveJ pHome, v1000, z50, tGun;"];
    pts.forEach((p, i) => {
      const n = "p" + (i + 1) * 10;
      rows.push(i ? `  MoveL ${n}, v${SPEED}, ${i === pts.length - 1 ? "fine" : "z5"}, tGun;` : `  MoveL ${n}, v500, fine, tGun;`);
      if (!i) rows.push("  SetDO doGunOn, 1;");
    });
    if (pts.length) rows.push("  SetDO doGunOn, 0;");
    rows.push("  MoveJ pHome, v1000, z50, tGun;", "ENDPROC");
    const at = active < 0 ? -1 : active ? active + 3 : 2;
    $("code").replaceChildren(...rows.map((t, i) => {
      const s = document.createElement("span"); s.textContent = t + "\n"; if (i === at) s.className = "on"; return s;
    }));
    const on = $("code").querySelector(".on"); if (on) $("code").scrollTop = on.offsetTop - $("code").clientHeight / 2; else if (active < 0) $("code").scrollTop = 0;
    $("run").disabled = pts.length < 2; $("undo").disabled = $("clear").disabled = !pts.length;
  };

  const stop = () => { cancelAnimationFrame(raf); $("bead").setAttribute("points", ""); };
  const run = () => {
    stop();
    if (pts.length < 2) return;
    if (still) { $("bead").setAttribute("points", list(pts)); pose(pts.at(-1)); return; }
    const legs = [{ a: { ...tcp }, b: pts[0], v: 420 }, ...pts.slice(1).map((b, i) => ({ a: pts[i], b, v: SPEED / MM, i: i + 1 })), { a: pts.at(-1), b: HOME, v: 420, out: 1 }];
    let k = 0, t0 = performance.now(), done = [];
    show(0);
    const tick = now => {
      let g = legs[k], T = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) / g.v * 1000 || 1, u = Math.max(0, (now - t0) / T);
      while (u >= 1) {
        if (g.i || !k) done.push(g.b);
        t0 += T; k++; if (k === legs.length) { pose({ ...HOME }); show(); return; }
        g = legs[k]; show(g.out ? -1 : g.i); T = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) / g.v * 1000 || 1; u = (now - t0) / T;
      }
      const e = g.i ? u : u * u * (3 - 2 * u), p = { x: g.a.x + (g.b.x - g.a.x) * e, y: g.a.y + (g.b.y - g.a.y) * e };
      pose(p); $("bead").setAttribute("points", list(g.i ? [...done, p] : done));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  let fresh = true; // the first tap replaces the demo path
  $("car").addEventListener("click", ev => {
    const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()), p = { x: q.x, y: q.y };
    stop(); if (fresh) { pts = []; fresh = false; }
    if (pts.length >= 24) return;
    const ok = reach(p); $("msg").textContent = ok ? "" : "That spot is out of reach. Try closer to the robot.";
    if (ok) { pts.push(p); pose(p); }
    show(pts.length - 1);
  });
  $("run").onclick = run;
  $("undo").onclick = () => { stop(); fresh = false; pts.pop(); show(); };
  $("clear").onclick = () => { stop(); fresh = false; pts = []; pose({ ...HOME }); show(); };
  $("demo").onclick = () => { fresh = true; pts = DEMO.map(([x, y]) => ({ x, y })); run(); };
  pose({ ...HOME }); show(); run();
})();

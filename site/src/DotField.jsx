import { useEffect, useRef } from 'react';

/**
 * Hero background: a dot-matrix field. A few tracking boxes drift across it, each
 * labelled with an AI's name and its live coordinates, lighting the dots beneath.
 * A ray runs from the box holding the baton to the next one, and a pulse travels
 * along it: the handoff Baton makes when one AI runs out. Your pointer gets its
 * own crosshair box. Black and white only.
 */
const NAMES = ['chatgpt', 'claude', 'gemini', 'deepseek', 'le chat', 'grok'];
const GAP = 16; // pixels between dots
const HANDOFF_MS = 2600; // one baton pass

export default function DotField() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let visible = true;
    const pointer = { x: -1, y: -1, on: false };

    // Targets wander on slow Lissajous paths, so the motion never repeats exactly.
    const targets = NAMES.map((name, i) => ({
      name,
      ax: 0.36 + 0.1 * ((i * 37) % 5) / 5,
      ay: 0.32 + 0.1 * ((i * 53) % 7) / 7,
      fx: 0.00007 + i * 0.000013,
      fy: 0.00009 + ((i * 7) % 5) * 0.000011,
      px: i * 1.7,
      py: i * 2.3,
      x: 0,
      y: 0,
    }));

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const place = (t) => {
      for (const p of targets) {
        p.x = w * (0.5 + p.ax * Math.sin(t * p.fx + p.px));
        p.y = h * (0.5 + p.ay * Math.sin(t * p.fy + p.py));
      }
    };

    const pad = (n) => String(Math.max(0, Math.round(n))).padStart(4, '0');

    const bracket = (x, y, s, alpha) => {
      const c = s * 0.32;
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = x + sx * s;
        const cy = y + sy * s;
        ctx.moveTo(cx, cy - sy * c);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx - sx * c, cy);
      }
      ctx.stroke();
    };

    const label = (text, x, y, alpha) => {
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillText(text, x, y);
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, w, h);
      place(t);

      const pass = Math.floor(t / HANDOFF_MS);
      const k = (t % HANDOFF_MS) / HANDOFF_MS;
      const from = targets[pass % targets.length];
      const to = targets[(pass + 1) % targets.length];
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const bx = from.x + (to.x - from.x) * ease;
      const by = from.y + (to.y - from.y) * ease;

      // Dots: dim everywhere, brighter near a tracking box, the pointer or the baton.
      const lights = [...targets.map((p) => [p.x, p.y, 110]), [bx, by, 80]];
      if (pointer.on) lights.push([pointer.x, pointer.y, 120]);
      const ox = (w % GAP) / 2;
      const oy = (h % GAP) / 2;
      for (let y = oy; y < h; y += GAP) {
        for (let x = ox; x < w; x += GAP) {
          let glow = 0;
          for (const [lx, ly, r] of lights) {
            const d2 = (x - lx) ** 2 + (y - ly) ** 2;
            if (d2 < r * r) glow = Math.max(glow, 1 - Math.sqrt(d2) / r);
          }
          const a = 0.2 + glow * 0.75;
          const s = glow > 0.55 ? 2.4 : 1.6;
          ctx.fillStyle = `rgba(255,255,255,${a})`;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
      }

      ctx.font = '12px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textBaseline = 'top';

      // The ray: holder to next, dashed, with the baton riding it.
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.fillRect(bx - 5, by - 2, 10, 4);

      for (const p of targets) {
        const active = p === from || p === to;
        const a = active ? 0.9 : 0.4;
        bracket(p.x, p.y, active ? 22 : 16, a);
        label(p.name, p.x + 26, p.y - 22, a);
        label(`${pad(p.x)} ${pad(p.y)}`, p.x + 26, p.y - 8, a * 0.6);
      }

      if (pointer.on) {
        bracket(pointer.x, pointer.y, 14, 0.9);
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.moveTo(0, pointer.y);
        ctx.lineTo(w, pointer.y);
        ctx.moveTo(pointer.x, 0);
        ctx.lineTo(pointer.x, h);
        ctx.stroke();
        label(`you ${pad(pointer.x)} ${pad(pointer.y)}`, pointer.x + 18, pointer.y + 10, 0.8);
      }
    };

    const loop = (t) => {
      if (visible) draw(t);
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.on = pointer.y >= 0 && pointer.y <= r.height;
      if (reduce) draw(HANDOFF_MS * 0.5);
    };
    const onLeave = () => {
      pointer.on = false;
      if (reduce) draw(HANDOFF_MS * 0.5);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduce) draw(HANDOFF_MS * 0.5);
    });
    ro.observe(canvas);
    // Stop drawing while the hero is scrolled out of view.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(canvas);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    if (reduce) draw(HANDOFF_MS * 0.5);
    else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={ref} className="dotfield" aria-hidden="true" />;
}

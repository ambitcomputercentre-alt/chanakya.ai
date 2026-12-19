import React, { useEffect, useRef } from 'react';

// Animated night sky: drifting stars and slow, silky ribbons of light. Plain canvas, no libraries.
export default function Cosmos({ className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let stars = [];
    const pointer = { x: 0, y: 0 };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round((w * h) / 5500) }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.2 + 0.2,
        a: Math.random() * 0.7 + 0.2, t: Math.random() * 6.28, d: Math.random() * 0.6 + 0.2,
      }));
    }

    const ribbons = [
      { y: 0.72, amp: 0.1, len: 1.3, speed: 0.00018, width: 26, hue: '195,200,255', alpha: 0.55 },
      { y: 0.66, amp: 0.07, len: 0.9, speed: -0.00025, width: 12, hue: '245,165,36', alpha: 0.4 },
      { y: 0.3, amp: 0.09, len: 1.6, speed: 0.00012, width: 18, hue: '111,125,224', alpha: 0.32 },
    ];

    function draw(time) {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const tw = reduce ? 1 : 0.6 + 0.4 * Math.sin(time * 0.001 * s.d + s.t);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(s.x + pointer.x * s.d * 14, s.y + pointer.y * s.d * 14, s.r, 0, 6.283);
        ctx.fill();
      }
      for (const r of ribbons) {
        for (let layer = 0; layer < 3; layer += 1) {
          ctx.beginPath();
          for (let x = -20; x <= w + 20; x += 8) {
            const p = x / w;
            const y = h * r.y
              + Math.sin(p * 6.283 * r.len + time * r.speed * 6 + layer * 0.5) * h * r.amp
              + Math.sin(p * 6.283 * r.len * 2.3 - time * r.speed * 4) * h * r.amp * 0.35
              + layer * 5;
            if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.globalAlpha = r.alpha * (layer === 0 ? 1 : 0.35);
          ctx.strokeStyle = `rgb(${r.hue})`;
          ctx.lineWidth = r.width * (layer === 0 ? 1 : 0.45);
          ctx.lineCap = 'round';
          ctx.shadowColor = `rgb(${r.hue})`;
          ctx.shadowBlur = layer === 0 ? 24 : 8;
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    function loop(time) {
      draw(time);
      raf = requestAnimationFrame(loop);
    }

    function onMove(e) {
      pointer.x = e.clientX / window.innerWidth - 0.5;
      pointer.y = e.clientY / window.innerHeight - 0.5;
    }
    function onVisibility() {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduce) raf = requestAnimationFrame(loop);
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove);
    document.addEventListener('visibilitychange', onVisibility);
    if (reduce) draw(0); else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

// Everything is synthesised: city drone, wind, distant klaxon, footsteps.
export function makeAudio() {
  let ctx, master, noise; let muted = false;
  const start = () => {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; }
    const loop = (f, q, g, rate, lfo) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; const a = ctx.createGain(); a.gain.value = g; s.connect(fl).connect(a).connect(master); s.start(); const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = lfo; og.gain.value = g * 0.6; o.connect(og).connect(a.gain); o.start(); };
    loop(220, 0.5, 0.16, 1, 0.07); loop(620, 2.5, 0.05, 1.3, 0.11); loop(70, 0.7, 0.3, 0.6, 0.043);
    for (const [f, g] of [[41.2, 0.05], [55.1, 0.03], [82.6, 0.012], [100, 0.006]]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 190; a.gain.value = g; o.connect(l).connect(a).connect(master); o.start(); }
    const far = () => { const t = ctx.currentTime, o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(98 + Math.random() * 20, t); o.frequency.linearRampToValueAtTime(82, t + 4.5); l.type = 'lowpass'; l.frequency.value = 260; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.045, t + 1.6); a.gain.linearRampToValueAtTime(0, t + 5); o.connect(l).connect(a).connect(master); o.start(); o.stop(t + 5.2); setTimeout(far, 24000 + Math.random() * 40000); }; setTimeout(far, 9000);
  };
  return {
    start, toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.55; return muted; },
    step(wet, run) { if (!ctx) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = noise; s.playbackRate.value = 1.6 + Math.random() * 0.7; f.type = wet ? 'highpass' : 'bandpass'; f.frequency.value = wet ? 900 : 420 + Math.random() * 200; g.gain.setValueAtTime(run ? 0.5 : 0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + (wet ? 0.2 : 0.12)); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 3, 0.25); },
  };
}

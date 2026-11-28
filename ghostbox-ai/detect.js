// Detection: (1) voice-band energy spikes from the analyser, (2) optional word detection
// via the browser's SpeechRecognition (Chrome/Edge/Android Chrome). Swap in Whisper later (see README).
const Detector = (() => {
  let raf, rec, lastSpike = 0;
  function rms(an) { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); }

  function startEnergy(getThreshold, onLevel, onSpike, canvas) {
    const g = canvas.getContext('2d');
    const loop = () => {
      const an = AudioEngine.analyser(); if (!an) return;
      const e = rms(an); onLevel(e);
      const now = performance.now();
      if (e > getThreshold() && now - lastSpike > 1500) { lastSpike = now; onSpike(e); }
      const f = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(f);
      g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
      const n = 200, w = canvas.width / n;
      for (let i = 0; i < n; i++) { const h = f[i] / 255 * canvas.height; g.fillStyle = `hsl(${180 + i},80%,55%)`; g.fillRect(i * w, canvas.height - h, w - 1, h); }
      raf = requestAnimationFrame(loop);
    };
    loop();
  }

  function startWords(onWords) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return false;
    rec = new SR(); rec.continuous = true; rec.interimResults = false; rec.lang = 'en-US';
    rec.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) onWords(ev.results[i][0].transcript.trim(), ev.results[i][0].confidence); };
    rec.onend = () => { if (rec) try { rec.start(); } catch (e) {} };
    try { rec.start(); } catch (e) {}
    return true;
  }
  function pause(p) { if (!rec) return; try { p ? rec.abort() : rec.start(); } catch (e) {} }
  function stop() { cancelAnimationFrame(raf); if (rec) { const r = rec; rec = null; try { r.stop(); } catch (e) {} } }
  return { startEnergy, startWords, pause, stop };
})();

// Audio engine: mic capture, noise generator, and the "sweep" layer.
const AudioEngine = (() => {
  let ctx, micStream, micSource, analyser, bandpass, noiseNode, noiseGain, sweepGain, sweepTimer, recorder, chunks = [];
  let bank = []; // decoded AudioBuffers from user files (optional)

  function makeNoise(type, seconds = 3) {
    const len = ctx.sampleRate * seconds, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,last=0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w;
      else if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { // pink (Paul Kellet filter)
        b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;
        d[i]=(b0+b1+b2+b3+b4+b5+b6+w*.5362)*.11;b6=w*.115926;
      }
    }
    return buf;
  }

  function startNoise(type, level) {
    stopNoise();
    noiseNode = ctx.createBufferSource(); noiseNode.buffer = makeNoise(type); noiseNode.loop = true;
    noiseGain.gain.value = level; noiseNode.connect(noiseGain); noiseNode.start();
  }
  function stopNoise() { try { noiseNode && noiseNode.stop(); } catch (e) {} noiseNode = null; }

  // Sweep: rapid random slices, like a spirit box jumping stations.
  // Uses the user's sound bank if loaded, otherwise synthesized formant blips.
  function blip() {
    const t = ctx.currentTime, dur = 0.05 + Math.random() * 0.12;
    if (bank.length) {
      const b = bank[Math.floor(Math.random() * bank.length)], src = ctx.createBufferSource();
      src.buffer = b; src.connect(sweepGain);
      const off = Math.random() * Math.max(0, b.duration - dur); src.start(t, off, dur); return;
    }
    const osc = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    osc.type = 'sawtooth'; osc.frequency.value = 90 + Math.random() * 160;
    f.type = 'bandpass'; f.frequency.value = 400 + Math.random() * 2400; f.Q.value = 6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.01); g.gain.linearRampToValueAtTime(0, t + dur);
    osc.connect(f).connect(g).connect(sweepGain); osc.start(t); osc.stop(t + dur + 0.02);
  }
  function startSweep(ms) { stopSweep(); sweepTimer = setInterval(blip, ms); }
  function stopSweep() { clearInterval(sweepTimer); }

  async function start({ noiseType, noiseLevel, sweepMs }) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    micSource = ctx.createMediaStreamSource(micStream);
    // Voice-band filter (~300-3400 Hz) for detection.
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
    bandpass = ctx.createBiquadFilter(); bandpass.type = 'lowpass'; bandpass.frequency.value = 3400;
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    micSource.connect(hp).connect(bandpass).connect(analyser); // mic is analysed, not played (avoids feedback)
    noiseGain = ctx.createGain(); noiseGain.connect(ctx.destination);
    sweepGain = ctx.createGain(); sweepGain.gain.value = 0.6; sweepGain.connect(ctx.destination);
    startNoise(noiseType, noiseLevel); startSweep(sweepMs);
    // Record raw mic for later review.
    chunks = []; recorder = new MediaRecorder(micStream); recorder.ondataavailable = e => chunks.push(e.data); recorder.start(1000);
  }

  function stop() {
    stopSweep(); stopNoise();
    return new Promise(res => {
      if (!recorder || recorder.state === 'inactive') return res(null);
      recorder.onstop = () => { const blob = new Blob(chunks, { type: recorder.mimeType }); micStream.getTracks().forEach(t => t.stop()); ctx.close(); res(blob); };
      recorder.stop();
    });
  }

  async function loadBank(files) {
    const tmp = new (window.AudioContext || window.webkitAudioContext)();
    bank = [];
    for (const f of files) { try { bank.push(await tmp.decodeAudioData(await f.arrayBuffer())); } catch (e) { console.warn('skip', f.name); } }
    tmp.close(); return bank.length;
  }

  function burst(n = 12) { for (let i = 0; i < n; i++) setTimeout(blip, i * 40); }
  return { start, stop, burst, startNoise, startSweep, setNoiseLevel: v => noiseGain && (noiseGain.gain.value = v),
           duck: on => { if (sweepGain) sweepGain.gain.value = on ? 0.05 : 0.6; }, analyser: () => analyser, loadBank };
})();

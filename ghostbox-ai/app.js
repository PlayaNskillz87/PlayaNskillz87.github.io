// Wires UI -> AudioEngine -> Detector -> Speaker.
const $ = id => document.getElementById(id);
let speaking = false, pttHeld = false, wordsOk = false;
function log(msg, cls) { const li = document.createElement('li'); li.className = cls || ''; li.textContent = `${new Date().toLocaleTimeString()}  ${msg}`; $('log').prepend(li); }

function respond(evt) {
  if (!$('speakBack').checked || speaking) return;
  const reply = Speaker.interpret(evt);
  if (!reply) return;
  Speaker.say(reply,
    () => { speaking = true; AudioEngine.duck(true); Detector.pause(true); log(`AI voice: "${reply}"`, 'reply'); },
    () => { speaking = false; AudioEngine.duck(false); if (wordsOk) Detector.pause(false); });
}

$('startBtn').onclick = async () => {
  try {
    await AudioEngine.start({ noiseType: $('noiseType').value, noiseLevel: +$('noiseLevel').value, sweepMs: +$('sweepMs').value });
  } catch (e) { log('Mic error: ' + e.message + ' (open via http://localhost, not file://)'); return; }
  $('startBtn').disabled = true; $('stopBtn').disabled = false; $('pttBtn').disabled = false;
  log('Session started: noise and sweep running, listening.');
  Detector.startEnergy(() => +$('threshold').value, e => $('energy').textContent = e.toFixed(3),
    e => { if (speaking) return; log(`Energy spike ${e.toFixed(3)}`, 'spike'); if (!pttHeld) respond({ type: 'spike', level: e }); }, $('spectrum'));
  wordsOk = Detector.startWords((text, conf) => { if (speaking) return; log(`Detected words: "${text}" (${(conf || 0).toFixed(2)})`, 'word'); respond({ type: 'words', text }); });
  const notes = await GhostSensors.start({
    onUpdate: st => {
      if (st.mag) { $('magVal').textContent = st.mag.m.toFixed(1); $('magSrc').textContent = st.magSource; }
      if (st.pressure != null) { $('presVal').textContent = st.pressure.toFixed(2) + ' hPa'; $('presSrc').textContent = st.pressureSource; }
    },
    onEvent: ev => {
      const what = ev.type === 'mag' ? `Magnetic shift ${ev.delta > 0 ? '+' : ''}${ev.delta.toFixed(1)} (${ev.source})` : `Pressure ${ev.delta < 0 ? 'drop' : 'rise'} ${ev.delta.toFixed(2)} hPa`;
      log(what, 'sensor');
      if ($('sensorTrigger').checked && !speaking) { AudioEngine.burst(); respond(ev); }
    }
  }, { magDelta: +$('magDelta').value, presDelta: +$('presDelta').value });
  notes.forEach(n => log(n, 'sensor'));
  $('simMag').disabled = $('simPres').disabled = false;
  if (!wordsOk) log('Word detection not supported in this browser (try Chrome). Energy detection still works.');
};

$('stopBtn').onclick = async () => {
  GhostSensors.stop(); $('simMag').disabled = $('simPres').disabled = true;
  Detector.stop(); const blob = await AudioEngine.stop();
  $('startBtn').disabled = false; $('stopBtn').disabled = true; $('pttBtn').disabled = true;
  if (blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `session-${Date.now()}.webm`; a.textContent = 'Download raw mic recording';
    const li = document.createElement('li'); li.appendChild(a); $('log').prepend(li); }
  log('Session stopped.');
};

// Push-to-talk: while held, the app ducks the sweep and only logs; on release it answers.
const pttDown = () => { pttHeld = true; $('pttBtn').classList.add('active'); AudioEngine.duck(true); };
const pttUp = () => { pttHeld = false; $('pttBtn').classList.remove('active'); AudioEngine.duck(false); };
['mousedown','touchstart'].forEach(e => $('pttBtn').addEventListener(e, pttDown));
['mouseup','mouseleave','touchend'].forEach(e => $('pttBtn').addEventListener(e, pttUp));

$('noiseLevel').oninput = e => AudioEngine.setNoiseLevel(+e.target.value);
$('noiseType').onchange = e => AudioEngine.startNoise && $('stopBtn').disabled === false && AudioEngine.startNoise(e.target.value, +$('noiseLevel').value);
$('sweepMs').onchange = e => $('stopBtn').disabled === false && AudioEngine.startSweep(+e.target.value);
$('bankFiles').onchange = async e => log(`Loaded ${await AudioEngine.loadBank(e.target.files)} sound-bank file(s) for the sweep.`);

$('magDelta').oninput = e => GhostSensors.setConfig({ magDelta: +e.target.value });
$('presDelta').oninput = e => GhostSensors.setConfig({ presDelta: +e.target.value });
// Test buttons (desktop has no sensors). Simulated readings are labeled in the log.
let simP = 1013.25;
$('simPres').onclick = () => { log('(simulated)', 'sensor'); for (let i = 0; i < 5; i++) GhostSensors.pushPressure(simP); simP -= 1.0; GhostSensors.pushPressure(simP); };
$('simMag').onclick = () => { log('(simulated)', 'sensor'); const s = GhostSensors.state.mag; const b = s ? s.m : 45; respond({ type: 'mag', delta: 25 }); AudioEngine.burst(); log(`Magnetic shift +25.0 from ${b.toFixed(1)} (simulated)`, 'sensor'); };

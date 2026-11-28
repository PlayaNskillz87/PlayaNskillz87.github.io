// Environmental sensors: magnetometer + barometer, with spike/abrupt-change detection.
// Browser reality: Magnetometer exists in Chrome Android behind the "Generic Sensor Extra Classes" flag
// (chrome://flags/#enable-generic-sensor-extra-classes). There is NO web barometer API, so pressure
// arrives through a native bridge (Capacitor / React Native wrapper) calling GhostSensors.pushPressure(hPa).
// If no magnetometer is available, motion (devicemotion) is used as a labeled fallback so triggers still work.
const GhostSensors = (() => {
  const state = { mag: null, magSource: 'none', pressure: null, pressureSource: 'none' };
  let magBase = null, presBase = null, onEvent = () => {}, onUpdate = () => {}, cfg = { magDelta: 8, presDelta: 0.3 };
  let lastMagSpike = 0, lastPresSpike = 0, magSensor, motionHandler;

  function handleMag(x, y, z, source) {
    const m = Math.sqrt(x * x + y * y + z * z);
    state.mag = { x, y, z, m }; state.magSource = source;
    if (magBase === null) magBase = m;
    const d = m - magBase; magBase = magBase * 0.97 + m * 0.03; // slow rolling baseline
    const now = performance.now();
    if (Math.abs(d) > cfg.magDelta && now - lastMagSpike > 2000) { lastMagSpike = now; onEvent({ type: 'mag', delta: d, value: m, source }); }
    onUpdate(state);
  }

  function pushPressure(hPa) {
    state.pressure = hPa; state.pressureSource = 'native';
    if (presBase === null) presBase = hPa;
    const d = hPa - presBase; presBase = presBase * 0.98 + hPa * 0.02;
    const now = performance.now();
    if (Math.abs(d) > cfg.presDelta && now - lastPresSpike > 3000) { lastPresSpike = now; onEvent({ type: 'pressure', delta: d, value: hPa }); }
    onUpdate(state);
  }

  async function start(handlers, config) {
    onEvent = handlers.onEvent; onUpdate = handlers.onUpdate; Object.assign(cfg, config || {});
    const notes = [];
    if ('Magnetometer' in window) {
      try {
        magSensor = new Magnetometer({ frequency: 20 });
        magSensor.addEventListener('reading', () => handleMag(magSensor.x, magSensor.y, magSensor.z, 'magnetometer (µT)'));
        magSensor.addEventListener('error', e => notes.push('Magnetometer error: ' + e.error.name));
        magSensor.start(); notes.push('Magnetometer active.');
      } catch (e) { notes.push('Magnetometer blocked: ' + e.message); magSensor = null; }
    } else notes.push('No web Magnetometer (enable chrome://flags/#enable-generic-sensor-extra-classes on Android Chrome, or use the native wrapper).');

    if (!magSensor) {
      // Fallback so the trigger pipeline still works: motion magnitude, clearly labeled.
      if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) { try { await DeviceMotionEvent.requestPermission(); } catch (e) {} }
      motionHandler = e => { const a = e.accelerationIncludingGravity; if (a && a.x != null) handleMag(a.x, a.y, a.z, 'motion fallback (m/s², not magnetic)'); };
      window.addEventListener('devicemotion', motionHandler); notes.push('Using motion as a stand-in for magnetic readings.');
    }
    notes.push('Barometer: waiting for native bridge (no browser barometer API). Use "Simulate pressure drop" to test.');
    return notes;
  }

  function stop() { try { magSensor && magSensor.stop(); } catch (e) {} if (motionHandler) window.removeEventListener('devicemotion', motionHandler); magBase = presBase = null; }
  function setConfig(c) { Object.assign(cfg, c); }
  return { start, stop, pushPressure, setConfig, state };
})();
window.GhostSensors = GhostSensors; // native wrappers call window.GhostSensors.pushPressure(hPa)

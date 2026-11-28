// Speak-back: interprets detections and voices a reply with the device's built-in text-to-speech.
// "interpret" is a local rule-based stub. Replace it with an LLM call later (see README).
const Speaker = (() => {
  const fragments = ['here','cold','listen','who','yes','no','leave','stay','dark','name','help','behind you','wait','home'];
  function interpret(evt) {
    if (evt.type === 'words') {
      const w = evt.text.toLowerCase();
      if (/\b(is anyone|anybody|are you) here\b/.test(w)) return pick(['yes','here','listen']);
      if (/\bname\b/.test(w)) return pick(['name','who','wait']);
      if (/\b(how many|count)\b/.test(w)) return pick(['one','two','three']);
      return evt.text.split(/\s+/).slice(-1)[0]; // echo last detected word
    }
    if (evt.type === 'mag') return pick(['here','near','close','energy','behind you']);
    if (evt.type === 'pressure') return pick(['cold','moving','door','listen','wait']);
    return pick(fragments); // energy spike with no words
  }
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function say(text, onStart, onEnd) {
    if (!('speechSynthesis' in window)) return onEnd && onEnd();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.8; u.pitch = 0.6; u.volume = 1;
    const voices = speechSynthesis.getVoices(); if (voices.length) u.voice = voices.find(v => /en/i.test(v.lang)) || voices[0];
    u.onstart = onStart; u.onend = onEnd; u.onerror = onEnd;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  return { interpret, say };
})();

// All sound is synthesised with WebAudio: an engine hum that follows speed, tyre noise while
// drifting, countdown beeps, a lap chime and a small bass-and-hat loop for music. No audio
// files, no network. Everything guards on the context existing, so the game is silent —
// never broken — before the first key press or in a screenshot.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let musicTimer = null;
  let musicStep = 0;
  let muted = false;
  let musicOn = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noiseBuffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, when = 0, volume = 0.16) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  // A 16-step loop: a driving bassline with a hat tick, at 132 BPM.
  const BASS = [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 58.3, 0, 73.4, 0];
  function musicTick() {
    if (!ctx || muted || !musicOn) return;
    const note = BASS[musicStep % BASS.length];
    if (note > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = note * 2;
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    }
    if (musicStep % 2 === 0) {
      const src = ctx.createBufferSource();
      src.buffer = skidSrc.buffer;
      const gain = ctx.createGain();
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.03, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6000;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t, Math.random() * 0.5, 0.05);
    }
    musicStep += 1;
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    startMusic() {
      if (!ensure() || musicOn) return;
      musicOn = true;
      musicTimer = window.setInterval(musicTick, 60000 / 132 / 4);
    },
    stopMusic() {
      musicOn = false;
      if (musicTimer !== null) window.clearInterval(musicTimer);
      musicTimer = null;
    },
    /** Called every frame while racing: engine pitch follows speed, skid follows drift. */
    update(speed, maxSpeed, drifting, offTrack) {
      if (!ctx || muted) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
        return;
      }
      const ratio = Math.abs(speed) / maxSpeed;
      const freq = 55 + ratio * 165 + (drifting ? 12 : 0);
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.045 + ratio * 0.05, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting || offTrack ? 0.05 : 0, ctx.currentTime, 0.08);
    },
    countdownBeep(final) {
      if (!ensure()) return;
      beep(final ? 1320 : 880, final ? 0.45 : 0.18);
    },
    lapChime() {
      if (!ensure()) return;
      beep(660, 0.12, 0, 0.14);
      beep(990, 0.2, 0.12, 0.14);
    },
    finishFanfare() {
      if (!ensure()) return;
      beep(523, 0.14, 0, 0.15);
      beep(659, 0.14, 0.14, 0.15);
      beep(784, 0.3, 0.28, 0.15);
    },
    toggleMute() {
      muted = !muted;
      if (muted) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}

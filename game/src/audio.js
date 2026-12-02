// Sound, all synthesised with WebAudio: an engine hum whose pitch follows the
// player's speed, countdown beeps and a short finish phrase. No audio files,
// no network. The context is created on the first gesture, and M mutes.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(context.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Follow the player's speed: pitch and loudness rise with it. */
    engine(speed, topSpeed, racing) {
      if (!context || muted) return;
      const ratio = Math.max(0, Math.min(1, Math.abs(speed) / topSpeed));
      engineOsc.frequency.setTargetAtTime(52 + ratio * 165, context.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.035 + ratio * 0.05 : 0, context.currentTime, 0.09);
    },
    /** A short beep at `frequency` Hz for `seconds`. */
    beep(frequency, seconds) {
      if (!ensure() || muted) return;
      try {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'square';
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.12, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
        osc.connect(gain).connect(context.destination);
        osc.start();
        osc.stop(context.currentTime + seconds);
      } catch {
        // Sound is garnish: never let it break the game.
      }
    },
    /** Three rising notes for the finish. */
    fanfare() {
      if (!ensure() || muted) return;
      [523, 659, 784].forEach((frequency, index) => {
        window.setTimeout(() => this.beep(frequency, 0.22), index * 130);
      });
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}

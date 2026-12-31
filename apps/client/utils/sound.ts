let context: AudioContext | undefined;

/**
 * Browsers only allow sound after a click or a key press in the page, so call
 * this from one. A background tab can play it afterwards.
 */
export function unlockSound() {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume().catch(() => {});
}

/** A short, quiet tone. */
export function playSound() {
  if (context?.state !== 'running') return;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  const end = context.currentTime + 0.25;
  oscillator.frequency.value = 880;
  volume.gain.setValueAtTime(0.15, context.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, end);
  oscillator.connect(volume).connect(context.destination);
  oscillator.start();
  oscillator.stop(end);
}

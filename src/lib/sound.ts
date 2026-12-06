/**
 * Alerta sonoro de novo pedido gerado no navegador (sem arquivo de áudio).
 * Navegadores só liberam som depois de um clique: por isso o botão "Ativar som".
 */
let ctx: AudioContext | null = null;

export function unlockAudio(): boolean {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = ctx ?? new AC();
    void ctx.resume();
    beep(0.05);
    return true;
  } catch {
    return false;
  }
}

export const audioReady = () => !!ctx && ctx.state === 'running';

function tone(freq: number, start: number, dur: number, volume: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** "Ding-dong" curto e bem audível. */
export function beep(volume = 0.25) {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(988, t, 0.18, volume);
  tone(1319, t + 0.2, 0.28, volume);
  tone(988, t + 0.6, 0.18, volume);
  tone(1319, t + 0.8, 0.28, volume);
}

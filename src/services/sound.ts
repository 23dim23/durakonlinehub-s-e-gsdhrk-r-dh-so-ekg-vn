/**
 * Lightweight Web Audio synthesizer for crisp tactile card game sounds.
 * Zero external audio assets needed — fast load inside Cloudflare Pages iframe.
 */

class SoundService {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(next: boolean): void {
    this.enabled = next;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playNoiseBurst(durationSec: number, frequency: number, gainPeak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.28));
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime + delaySec;

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public cardPlay(): void {
    this.playNoiseBurst(0.085, 1900, 0.14);
    this.playTone(210, 110, 0.06, 'triangle', 0.04);
  }

  public cardDefend(): void {
    this.playNoiseBurst(0.07, 2500, 0.13);
    this.playTone(320, 440, 0.08, 'triangle', 0.045);
  }

  public bitoSweep(): void {
    this.playNoiseBurst(0.16, 1200, 0.12);
    this.playTone(392, 523.25, 0.14, 'sine', 0.06);
  }

  public takeCards(): void {
    this.playNoiseBurst(0.14, 900, 0.15);
    this.playTone(220, 140, 0.18, 'triangle', 0.06);
  }

  public deal(): void {
    this.playNoiseBurst(0.055, 2200, 0.08);
  }

  public win(): void {
    this.playTone(523.25, 523.25, 0.16, 'triangle', 0.08, 0);
    this.playTone(659.25, 659.25, 0.18, 'triangle', 0.08, 0.11);
    this.playTone(783.99, 1046.5, 0.34, 'triangle', 0.09, 0.22);
  }

  public loss(): void {
    this.playTone(329.63, 293.66, 0.22, 'sine', 0.07, 0);
    this.playTone(261.63, 196, 0.36, 'sine', 0.07, 0.16);
  }

  public draw(): void {
    this.playTone(440, 440, 0.18, 'sine', 0.06, 0);
    this.playTone(493.88, 493.88, 0.24, 'sine', 0.06, 0.14);
  }

  public error(): void {
    this.playTone(180, 130, 0.12, 'sawtooth', 0.035);
  }
}

export const sound = new SoundService();

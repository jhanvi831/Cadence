import {AmbientSound} from '../types/study';

interface TrackHandle {
  stop: () => void;
  setVolume: (volume: number) => void;
}

class OfflineSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private activeTrack: TrackHandle | null = null;
  private timers: number[] = [];
  private currentMode: AmbientSound = 'off';
  private currentVolume = 0.6;
  private generation = 0;

  private alarmIntervalId: number | null = null;
  private isAlarmPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private async resumeContext(): Promise<AudioContext | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Browser may require another user gesture
      }
    }
    return ctx;
  }

  /** Call synchronously inside a click/tap handler on Android/iOS Chrome to unlock Web Audio. */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      // Play a tiny 1-sample silent buffer to unlock iOS/Android audio pipelines
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore unlock failures
    }
  }

  public setVolume(volume: number): void {
    const safeVol = Math.max(0.05, Math.min(1, volume));
    this.currentVolume = safeVol;
    if (this.activeTrack) {
      this.activeTrack.setVolume(safeVol);
    }
  }

  public stop(): void {
    this.generation += 1;

    for (const id of this.timers) {
      window.clearInterval(id);
      window.clearTimeout(id);
    }
    this.timers = [];

    if (this.activeTrack) {
      try {
        this.activeTrack.stop();
      } catch {
        // Ignore already stopped nodes
      }
      this.activeTrack = null;
    }

    this.currentMode = 'off';
  }

  public play(mode: AmbientSound, volume = this.currentVolume): void {
    if (mode === 'off') {
      this.stop();
      return;
    }

    this.currentVolume = Math.max(0.05, Math.min(1, volume));

    if (mode === this.currentMode) {
      this.activeTrack?.setVolume(this.currentVolume);
      return;
    }

    this.stop();
    const myGen = this.generation;
    this.currentMode = mode;

    // Ensure AudioContext is unlocked & resumed before building and scheduling nodes
    void this.startTrackAsync(mode, this.currentVolume, myGen);
  }

  private async startTrackAsync(
    mode: Exclude<AmbientSound, 'off'>,
    volume: number,
    myGen: number
  ): Promise<void> {
    const ctx = await this.resumeContext();
    if (!ctx || this.generation !== myGen) return;

    // Each track gets its own GainNode so stopping one track can NEVER mute future tracks
    const trackGain = ctx.createGain();
    trackGain.gain.setValueAtTime(0.001, ctx.currentTime);
    trackGain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.18);
    trackGain.connect(ctx.destination);

    const cleanupNodes: Array<() => void> = [];
    const registerNode = (fn: () => void) => cleanupNodes.push(fn);

    const handle: TrackHandle = {
      setVolume: (nextVol: number) => {
        try {
          const now = ctx.currentTime;
          trackGain.gain.cancelScheduledValues(now);
          trackGain.gain.setTargetAtTime(Math.max(0.05, Math.min(1, nextVol)), now, 0.05);
        } catch {
          // Ignore gain scheduling error
        }
      },
      stop: () => {
        try {
          const now = ctx.currentTime;
          trackGain.gain.cancelScheduledValues(now);
          trackGain.gain.setValueAtTime(0, now);
        } catch {
          // Ignore
        }
        for (const fn of cleanupNodes) {
          try {
            fn();
          } catch {
            // Ignore already stopped/disconnected node
          }
        }
        try {
          trackGain.disconnect();
        } catch {
          // Ignore
        }
      },
    };

    this.activeTrack = handle;

    if (mode === 'rain') {
      // Warm soothing rainfall tuned for phone & laptop speakers (no harsh static hiss)
      const bufferLen = ctx.sampleRate * 4;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);

      // Gentle pink-like noise for natural smooth texture
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let maxAbs = 0.001;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        const sample = b0 + b1 + b2 + white * 0.02;
        data[i] = sample;
        if (Math.abs(sample) > maxAbs) maxAbs = Math.abs(sample);
      }
      // Normalize so level is predictable and clearly audible on any device
      const norm = 0.65 / maxAbs;
      for (let i = 0; i < bufferLen; i++) {
        data[i] *= norm;
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuf;
      source.loop = true;

      // High-pass removes muddy rumble; low-pass removes harsh radio hiss
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 140;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 760;
      lp.Q.value = 0.6;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.42;

      // Slow organic swell so the rain feels gentle and alive
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.16;
      lfoGain.gain.value = 0.1;
      lfo.connect(lfoGain);
      lfoGain.connect(bedGain.gain);

      source.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(trackGain);

      source.start();
      lfo.start();

      registerNode(() => {
        source.stop();
        source.disconnect();
      });
      registerNode(() => {
        lfo.stop();
        lfo.disconnect();
        lfoGain.disconnect();
      });
      registerNode(() => {
        hp.disconnect();
        lp.disconnect();
        bedGain.disconnect();
      });

      // Soft melodic rain droplets clearly audible over the warm rain bed
      const dropFreqs = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const scheduleDrop = () => {
        if (this.generation !== myGen || !this.ctx || !this.activeTrack) return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const dropGain = ctx.createGain();
        const freq = dropFreqs[Math.floor(Math.random() * dropFreqs.length)];

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 1.12, t);
        osc.frequency.exponentialRampToValueAtTime(freq, t + 0.12);

        const peak = 0.14 + Math.random() * 0.08;
        dropGain.gain.setValueAtTime(0.0001, t);
        dropGain.gain.linearRampToValueAtTime(peak, t + 0.015);
        dropGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

        osc.connect(dropGain);
        dropGain.connect(trackGain);
        osc.start(t);
        osc.stop(t + 0.7);

        const tid = window.setTimeout(scheduleDrop, 700 + Math.random() * 1100);
        this.timers.push(tid);
      };

      const startId = window.setTimeout(scheduleDrop, 220);
      this.timers.push(startId);
    } else if (mode === 'brown') {
      // Warm soothing ambient chord drone in phone-audible register (A3, E4, A4)
      const freqs = [220, 329.63, 440];
      const chordFilter = ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.frequency.value = 820;

      const chordGain = ctx.createGain();
      chordGain.gain.value = 0.34;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.1;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(chordFilter.frequency);

      const oscs = freqs.map((f, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = idx === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        g.gain.value = idx === 0 ? 0.5 : 0.22;
        o.connect(g);
        g.connect(chordFilter);
        o.start();
        return {o, g};
      });

      chordFilter.connect(chordGain);
      chordGain.connect(trackGain);
      lfo.start();

      registerNode(() => {
        oscs.forEach(({o, g}) => {
          o.stop();
          o.disconnect();
          g.disconnect();
        });
        lfo.stop();
        lfo.disconnect();
        lfoGain.disconnect();
        chordFilter.disconnect();
        chordGain.disconnect();
      });
    } else if (mode === 'alpha') {
      // Gentle calming Cmaj7 study pad clearly audible on phone speakers
      const notes = [261.63, 329.63, 392.0, 493.88]; // C4, E4, G4, B4
      const padGain = ctx.createGain();
      padGain.gain.value = 0.28;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 960;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 0.08;
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);

      const oscs = notes.map((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.value = i === 0 ? 0.34 : 0.24;
        o.connect(g);
        g.connect(filter);
        o.start();
        return {o, g};
      });

      filter.connect(padGain);
      padGain.connect(trackGain);
      lfo.start();

      registerNode(() => {
        oscs.forEach(({o, g}) => {
          o.stop();
          o.disconnect();
          g.disconnect();
        });
        lfo.stop();
        lfo.disconnect();
        lfoGain.disconnect();
        filter.disconnect();
        padGain.disconnect();
      });
    } else if (mode === 'library') {
      // Clear, gentle wooden metronome tick every second
      const tick = () => {
        if (this.generation !== myGen || !this.ctx || !this.activeTrack) return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(210, t + 0.04);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.45, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
        osc.connect(g);
        g.connect(trackGain);
        osc.start(t);
        osc.stop(t + 0.08);
      };
      tick();
      const id = window.setInterval(tick, 1000);
      this.timers.push(id);
    }
  }

  /** Plays a bright, unmistakable "tring-tring / bell" completion ring once. */
  public playCompletionChime(): void {
    void (async () => {
      const ctx = await this.resumeContext();
      if (!ctx) return;

      const ring = (offset: number, freq1: number, freq2: number, peak: number) => {
        const start = ctx.currentTime + offset;
        [freq1, freq2].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(idx === 0 ? peak : peak * 0.5, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.76);
        });
      };

      // Clear double bell ring + uplifting final tone ("tring - tring - ding!")
      ring(0.0, 880, 1760, 0.48);
      ring(0.24, 1174.66, 2349.32, 0.48);
      ring(0.5, 1318.51, 2637.02, 0.44);
    })();
  }

  /** Starts a repeating completion alarm + gentle vibration until user acknowledges. */
  public startCompletionAlarm(): void {
    this.stopCompletionAlarm();
    this.isAlarmPlaying = true;
    this.playCompletionChime();

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([250, 120, 250, 120, 380]);
      } catch {
        // Ignore vibrate failure
      }
    }

    let repeats = 0;
    this.alarmIntervalId = window.setInterval(() => {
      if (!this.isAlarmPlaying || repeats >= 4) {
        this.stopCompletionAlarm();
        return;
      }
      repeats += 1;
      this.playCompletionChime();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([200, 100, 200]);
        } catch {
          // Ignore
        }
      }
    }, 2400);
  }

  public stopCompletionAlarm(): void {
    this.isAlarmPlaying = false;
    if (this.alarmIntervalId !== null) {
      window.clearInterval(this.alarmIntervalId);
      this.alarmIntervalId = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }
}

export const soundscape = new OfflineSoundscapeEngine();

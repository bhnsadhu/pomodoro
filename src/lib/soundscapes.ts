export type Soundscape = 'wind' | 'rain' | 'waves';

// Independent stereo beds. Short, damped impacts add raindrops on leaves.
function texture(ctx: AudioContext, drops = false) {
  const rate = 24_000;
  const buffer = ctx.createBuffer(2, rate * (drops ? 13 : 7), rate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    if (!drops) {
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      continue;
    }
    for (let i = 0; i < 1200; i++) {
      const start = Math.floor(Math.random() * samples.length);
      const pitch = (500 + 3100 * Math.random()) * 2 * Math.PI / rate;
      const decay = 0.987 + Math.random() * 0.009;
      let amplitude = 0.04 + 0.16 * Math.random() ** 3;
      for (let j = 0; amplitude > 0.002; j++, amplitude *= decay) {
        const impact = Math.random() * 2 - 1 + Math.sin(j * pitch) * 0.25;
        samples[(start + j) % samples.length] += impact * amplitude * Math.min(1, j / 12);
      }
    }
  }
  return buffer;
}

function scene(ctx: AudioContext, noise: AudioBuffer, sound: Soundscape, output: GainNode) {
  const sources: AudioScheduledSourceNode[] = [];
  const mix = new GainNode(ctx, { gain: 0 });
  mix.connect(output);

  // Detuned loops and slow, overlapping swells keep the layers out of sync.
  function layer(rate: number, cutoff: number, level: number, resonance = 0, buffer = noise) {
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate, loop: true });
    const filter = new BiquadFilterNode(ctx, {
      type: resonance ? 'bandpass' : 'lowpass', frequency: cutoff, Q: resonance || -3,
    });
    const gain = new GainNode(ctx, { gain: level });
    source.connect(filter).connect(gain).connect(mix);
    source.start(0, Math.random() * buffer.duration);
    sources.push(source);
    return { cutoff: filter.frequency, level: gain.gain };
  }

  function swell(parameter: AudioParam, frequency: number, depth: number) {
    const oscillator = new OscillatorNode(ctx, { frequency });
    oscillator.connect(new GainNode(ctx, { gain: depth })).connect(parameter);
    oscillator.start();
    sources.push(oscillator);
  }

  if (sound === 'wind') {
    const air = layer(0.83, 340, 0.86);
    swell(air.cutoff, 0.071, 140);
    swell(air.cutoff, 0.19, 60);
    swell(air.level, 0.048, 0.18);
    const gust = layer(1, 650, 0.13, 2.5);
    swell(gust.cutoff, 0.063, 125);
    swell(gust.level, 0.135, 0.1);
  } else if (sound === 'rain') {
    layer(0.71, 1250, 0.28);
    const canopy = layer(1, 4300, 0.16);
    swell(canopy.level, 0.093, 0.026);
    layer(1, 5100, 0.95, 0, texture(ctx, true));
  } else {
    const surf = layer(0.76, 380, 0.59);
    swell(surf.level, 0.123, 0.3);
    swell(surf.cutoff, 0.077, 120);
    const foam = layer(1, 2450, 0.14);
    swell(foam.level, 0.123, 0.11);
    swell(foam.cutoff, 0.155, 1200);
    const wash = layer(0.93, 1050, 0.14);
    swell(wash.level, 0.096, 0.11);
  }

  mix.gain.setTargetAtTime(1, ctx.currentTime, 0.15);
  return () => {
    mix.gain.setTargetAtTime(0, ctx.currentTime, 0.065);
    for (const source of sources) source.stop(ctx.currentTime + 0.55);
  };
}

export class SoundscapePlayer {
  private ctx?: AudioContext;
  private noise?: AudioBuffer;
  private output?: GainNode;
  private fadeOut?: () => void;
  private idle?: ReturnType<typeof setTimeout>;

  async play(sound: Soundscape, volume: number): Promise<void> {
    clearTimeout(this.idle);
    const ctx = this.ctx ??= new AudioContext();
    if (!this.output) {
      this.output = new GainNode(ctx, { gain: 0 });
      this.output.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 45, Q: -3 }))
        .connect(ctx.destination);
    }
    this.setVolume(volume);
    this.fadeOut?.();
    this.noise ??= texture(ctx);
    this.fadeOut = scene(ctx, this.noise, sound, this.output);
    try {
      await ctx.resume();
    } catch (error) {
      if (this.ctx === ctx) this.dispose();
      throw error;
    }
  }

  setVolume(volume: number): void {
    const level = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0;
    if (this.ctx) this.output?.gain.setTargetAtTime(level, this.ctx.currentTime, 0.03);
  }

  stop(): void {
    this.fadeOut?.();
    this.fadeOut = undefined;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.ctx?.suspend(), 600);
  }

  dispose(): void {
    this.fadeOut?.();
    clearTimeout(this.idle);
    const ctx = this.ctx;
    if (ctx) setTimeout(() => void ctx.close(), 600);
    this.fadeOut = undefined;
    this.output = undefined;
    this.noise = undefined;
    this.ctx = undefined;
  }
}

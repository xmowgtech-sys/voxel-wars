import { BlockType } from './types';

export interface AudioVolumes {
  master: number;
  sfx: number;
  hits: number;
  bedBreak: number;
  voice?: number;
  voiceEnabled?: boolean;
}

class BedwarsAudioEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  public lastVoiceAnnouncement = '';
  public voiceCount = 0;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private voiceTimer: number | null = null;
  private lastVoiceTime = 0;
  private volumes: AudioVolumes = {
    master: 0.75,
    sfx: 0.85,
    hits: 0.9,
    bedBreak: 1.0,
    voice: 0.95,
    voiceEnabled: true,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('mousedown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
      window.addEventListener('touchstart', unlockHandler, { passive: true });

      if ('speechSynthesis' in window) {
        const refreshVoices = () => {
          try {
            const list = window.speechSynthesis.getVoices();
            if (list && list.length > 0) {
              this.cachedVoices = list;
            }
          } catch {
            // ignore
          }
        };
        refreshVoices();
        try {
          window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
        } catch {
          window.speechSynthesis.onvoiceschanged = refreshVoices;
        }
      }
    }
  }

  setVolumes(vols: AudioVolumes) {
    this.volumes = {
      ...this.volumes,
      ...vols,
    };
  }

  unlock(): AudioContext | null {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!this.unlocked && ctx && ctx.state === 'running') {
      this.unlocked = true;
      // Play silent 1-sample buffer to unlock iOS/Chrome WebAudio pipeline
      try {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();
        const voices = synth.getVoices();
        if (voices.length > 0) this.cachedVoices = voices;
      } catch {
        // ignore
      }
    }
    return ctx;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private gainFor(channel: 'sfx' | 'hits' | 'bedBreak' | 'voice'): number {
    const chVol =
      channel === 'voice'
        ? this.volumes.voiceEnabled === false
          ? 0
          : (this.volumes.voice ?? 0.95)
        : this.volumes[channel];
    return Math.min(1.2, this.volumes.master * chVol * 1.15);
  }

  playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    channel: 'sfx' | 'hits' | 'bedBreak' | 'voice' = 'sfx',
    gainVal = 0.3,
    endFreq?: number,
  ) {
    if (gainVal <= 0.002) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const g = this.gainFor(channel) * gainVal;
    if (g <= 0.001) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration,
      );
    }
    gain.gain.setValueAtTime(g, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise(
    duration: number,
    filterFreq: number,
    channel: 'sfx' | 'hits' | 'bedBreak' | 'voice' = 'sfx',
    gainVal = 0.35,
  ) {
    if (gainVal <= 0.002) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const g = this.gainFor(channel) * gainVal;
    if (g <= 0.001) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /**
   * Speaks a crisp Bedwars announcer voice via Web Speech API (fixing Chrome's
   * cancel+speak drop bug, paused-queue stall, and utterance GC cutoff).
   */
  speakVoice(
    text: string,
    opts?: {
      pitch?: number;
      rate?: number;
      channel?: 'sfx' | 'hits' | 'bedBreak' | 'voice';
      priority?: boolean;
    },
  ) {
    const clean = text.trim();
    if (!clean) return;
    if (this.volumes.voiceEnabled === false) return;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Prevent rapid non-priority chatter overlap (< 450ms)
    if (!opts?.priority && now - this.lastVoiceTime < 450) {
      return;
    }
    this.lastVoiceTime = now;
    this.lastVoiceAnnouncement = clean;
    this.voiceCount += 1;

    const vol = Math.min(1, this.gainFor('voice'));
    if (vol <= 0.01) return;

    // Crisp subtle Minecraft note-block announcer chime
    this.playTone(523.25, 0.08, 'triangle', 'voice', 0.16, 659.25);
    setTimeout(() => {
      this.playTone(659.25, 0.12, 'triangle', 'voice', 0.18, 783.99);
    }, 65);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (this.voiceTimer !== null) {
          window.clearTimeout(this.voiceTimer);
          this.voiceTimer = null;
        }
        const speakNow = () => {
          try {
            if (synth.paused) synth.resume();
            const utter = new SpeechSynthesisUtterance(clean);
            utter.lang = 'en-US';
            utter.volume = Math.max(0.15, Math.min(1, vol));
            utter.rate = opts?.rate ?? 1.04;
            utter.pitch = opts?.pitch ?? 0.96;

            const voices =
              this.cachedVoices.length > 0 ? this.cachedVoices : synth.getVoices();
            if (voices.length > 0) {
              this.cachedVoices = voices;
              const preferred =
                voices.find(
                  (v) =>
                    /en(-|_)(US|GB)/i.test(v.lang) &&
                    /Google|Natural|Daniel|Alex|Samantha|David|Mark|Aria|Guy/i.test(
                      v.name,
                    ),
                ) ??
                voices.find((v) => /^en/i.test(v.lang)) ??
                voices[0];
              if (preferred) utter.voice = preferred;
            }
            // Hold strong reference until speech ends so Chromium GC never cuts off utterance
            this.activeUtterance = utter;
            utter.onend = () => {
              if (this.activeUtterance === utter) this.activeUtterance = null;
            };
            utter.onerror = () => {
              if (this.activeUtterance === utter) this.activeUtterance = null;
            };
            synth.speak(utter);
          } catch {
            // Chime already played as fallback
          }
        };

        if (synth.speaking || synth.pending) {
          synth.cancel();
          // Defer 40ms after cancel() so Chromium does not swallow the new utterance
          this.voiceTimer = window.setTimeout(speakNow, 40);
        } else {
          speakNow();
        }
      } catch {
        // Chime fallback already played
      }
    }
  }

  /**
   * Authentic Minecraft Villager "Hrmmm!" nasal formant voice when opening NPC Shop/Upgrades or trading.
   */
  playVillagerVoice(mood: 'greet' | 'trade' | 'deny' = 'greet') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const g = this.gainFor('sfx') * 0.24;
    if (g <= 0.001) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(4.2, now);

    if (mood === 'greet') {
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.linearRampToValueAtTime(178, now + 0.14);
      osc.frequency.linearRampToValueAtTime(162, now + 0.28);
      gain.gain.setValueAtTime(g, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (mood === 'trade') {
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(210, now + 0.12);
      osc.frequency.linearRampToValueAtTime(195, now + 0.22);
      gain.gain.setValueAtTime(g, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(102, now + 0.18);
      gain.gain.setValueAtTime(g, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  /**
   * Authentic Minecraft wooden chest lid creak on open & thud on close.
   */
  playChestOpen(isEnder = false) {
    if (isEnder) {
      this.playTone(220, 0.16, 'triangle', 'sfx', 0.22, 390);
      this.playNoise(0.11, 1400, 'sfx', 0.18);
    } else {
      this.playNoise(0.12, 920, 'sfx', 0.24);
      this.playTone(170, 0.14, 'sawtooth', 'sfx', 0.14, 240);
    }
  }

  playChestClose(isEnder = false) {
    if (isEnder) {
      this.playTone(340, 0.13, 'triangle', 'sfx', 0.2, 180);
    } else {
      this.playNoise(0.09, 760, 'sfx', 0.24);
      this.playTone(210, 0.09, 'triangle', 'sfx', 0.16, 115);
    }
  }

  /**
   * Classic Minecraft 1.8.9 player/bot hurt voice ("Oof!" / hit grunt).
   */
  playHurtVoice(volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone(195 * jitter, 0.09, 'sawtooth', 'hits', 0.22 * volumeScale, 118 * jitter);
    this.playTone(340 * jitter, 0.07, 'triangle', 'hits', 0.18 * volumeScale, 210 * jitter);
  }

  playBlockPlace(blockType: BlockType = BlockType.WOOL, volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const s = Math.min(1, volumeScale);
    const jitter = 0.92 + Math.random() * 0.16;
    if (blockType === BlockType.WOOL || blockType === BlockType.SPONGE) {
      // Authentic Minecraft 1.8.9 dig.cloth crisp fabric thud
      this.playNoise(0.068, 680 * jitter, 'sfx', 0.30 * s);
      this.playTone(165 * jitter, 0.058, 'triangle', 'sfx', 0.24 * s, 96);
    } else if (
      blockType === BlockType.OAK_PLANKS ||
      blockType === BlockType.LADDER ||
      blockType === BlockType.CHEST
    ) {
      // Authentic dig.wood hollow plank knock
      this.playNoise(0.055, 1150 * jitter, 'sfx', 0.26 * s);
      this.playTone(245 * jitter, 0.062, 'square', 'sfx', 0.20 * s, 140);
    } else if (blockType === BlockType.GLASS) {
      // Crisp glass placement clink
      this.playTone(640 * jitter, 0.05, 'sine', 'sfx', 0.22 * s, 450);
      this.playNoise(0.042, 2500 * jitter, 'sfx', 0.16 * s);
    } else {
      // dig.stone crisp mineral click (End Stone, Terracotta, Obsidian, Stone)
      this.playNoise(0.06, 1700 * jitter, 'sfx', 0.28 * s);
      this.playTone(290 * jitter, 0.055, 'triangle', 'sfx', 0.23 * s, 165);
    }
  }

  playBlockDig(blockType: BlockType = BlockType.WOOL, volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const s = Math.min(1, volumeScale);
    const jitter = 0.94 + Math.random() * 0.14;
    if (blockType === BlockType.WOOL || blockType === BlockType.SPONGE) {
      this.playNoise(0.048, 620 * jitter, 'sfx', 0.18 * s);
    } else if (
      blockType === BlockType.OAK_PLANKS ||
      blockType === BlockType.BED_FOOT ||
      blockType === BlockType.BED_HEAD
    ) {
      this.playTone(215 * jitter, 0.045, 'square', 'sfx', 0.15 * s, 135);
    } else {
      this.playNoise(0.045, 1500 * jitter, 'sfx', 0.18 * s);
    }
  }

  playBlockBreak(blockType: BlockType = BlockType.WOOL, volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const s = Math.min(1, volumeScale);
    const jitter = 0.9 + Math.random() * 0.2;
    if (blockType === BlockType.GLASS) {
      this.playNoise(0.11, 3200 * jitter, 'sfx', 0.36 * s);
      this.playTone(980 * jitter, 0.07, 'sine', 'sfx', 0.20 * s, 520);
      setTimeout(
        () => this.playTone(1240 * jitter, 0.05, 'sine', 'sfx', 0.16 * s, 680),
        32,
      );
    } else if (blockType === BlockType.WOOL || blockType === BlockType.SPONGE) {
      this.playNoise(0.095, 760 * jitter, 'sfx', 0.34 * s);
      this.playTone(140 * jitter, 0.075, 'triangle', 'sfx', 0.20 * s, 74);
    } else if (
      blockType === BlockType.OAK_PLANKS ||
      blockType === BlockType.LADDER ||
      blockType === BlockType.BED_FOOT ||
      blockType === BlockType.BED_HEAD
    ) {
      this.playNoise(0.09, 1200 * jitter, 'sfx', 0.33 * s);
      this.playTone(180 * jitter, 0.075, 'square', 'sfx', 0.20 * s, 88);
    } else {
      this.playNoise(0.1, 1500 * jitter, 'sfx', 0.34 * s);
      this.playTone(155 * jitter, 0.08, 'sawtooth', 'sfx', 0.18 * s, 70);
    }
  }

  playHit(isCrit = false, volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const s = Math.min(1, volumeScale);
    const jitter = 0.94 + Math.random() * 0.12;
    this.playNoise(0.065, 1480, 'hits', 0.3 * s);
    this.playTone(
      isCrit ? 880 * jitter : 520 * jitter,
      0.085,
      'triangle',
      'hits',
      0.3 * s,
      220,
    );
    this.playHurtVoice(s);
  }

  playBowDing() {
    this.playTone(1174, 0.16, 'sine', 'hits', 0.28, 1174);
  }

  playPickup(currency: 'iron' | 'gold' | 'diamond' | 'emerald') {
    const pitch =
      currency === 'emerald'
        ? 1046
        : currency === 'diamond'
          ? 880
          : currency === 'gold'
            ? 698
            : 587;
    this.playTone(pitch, 0.075, 'sine', 'sfx', 0.2, pitch * 1.25);
  }

  playPurchase() {
    this.playTone(660, 0.06, 'sine', 'sfx', 0.22, 880);
    this.playVillagerVoice('trade');
    setTimeout(
      () => this.playTone(990, 0.09, 'sine', 'sfx', 0.22, 1320),
      55,
    );
  }

  playError() {
    this.playTone(180, 0.12, 'sawtooth', 'sfx', 0.18, 120);
    this.playVillagerVoice('deny');
  }

  playExplosion(volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const s = Math.min(1, volumeScale);
    this.playNoise(0.55, 380, 'sfx', 0.72 * s);
    this.playTone(95, 0.45, 'sawtooth', 'sfx', 0.4 * s, 28);
  }

  playFireballShoot(volumeScale = 1) {
    if (volumeScale <= 0.015) return;
    const s = Math.min(1, volumeScale);
    this.playNoise(0.18, 1250, 'sfx', 0.35 * s);
    this.playTone(420, 0.18, 'sawtooth', 'sfx', 0.22 * s, 160);
  }

  playEnderPearlThrow() {
    this.playTone(540, 0.11, 'sine', 'sfx', 0.26, 260);
    this.playNoise(0.07, 1850, 'sfx', 0.2);
  }

  playEnderDragonBedBreak() {
    // Authentic booming Ender Dragon growl + wither shockwave + voice announcement
    this.playNoise(0.95, 420, 'bedBreak', 0.78);
    this.playTone(115, 0.85, 'sawtooth', 'bedBreak', 0.5, 48);
    setTimeout(
      () => this.playTone(165, 0.65, 'sawtooth', 'bedBreak', 0.4, 62),
      140,
    );
    this.speakVoice('Bed Destroyed!', {
      pitch: 0.86,
      rate: 1.04,
      channel: 'bedBreak',
      priority: true,
    });
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(
        () => this.playTone(n, 0.24, 'triangle', 'sfx', 0.3),
        idx * 110,
      );
    });
    this.speakVoice('Victory! Your team won Bed Wars!', {
      pitch: 1.02,
      rate: 1.04,
      channel: 'voice',
      priority: true,
    });
  }
}

export const soundEngine = new BedwarsAudioEngine();


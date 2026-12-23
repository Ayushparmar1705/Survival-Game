import { getBridgeDeckHeightAt } from '../Terrain'
import { Season } from '../store'
import { WeatherState } from './WeatherSystem'
import { clamp } from './noise'

export interface AudioFrameContext {
  weatherState: WeatherState
  season: Season
  timeOfDay: number
  simSpeed: number
  camX: number
  camY: number
  camZ: number
  muted: boolean
  volume: number
}

/**
 * Procedural Web Audio environmental soundscape and gameplay SFX engine.
 * Synthesizes wind gusts, rain patter, river rapids, crackling hearthfire,
 * songbirds, thunderclaps, footsteps, construction hammering, and UI feedback
 * with zero external audio files and browser-compliant first-gesture unlock.
 */
class AudioSystemEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null

  // Continuous ambient layers
  private windGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private rainBodyGain: GainNode | null = null
  private rainCrispGain: GainNode | null = null
  private riverGain: GainNode | null = null
  private fireGain: GainNode | null = null

  private noiseBuffer: AudioBuffer | null = null
  private pinkBuffer: AudioBuffer | null = null
  private unlocked = false
  private unlockListenersBound = false
  private birdCooldown = 3.5
  private thunderCooldown = 4.0
  private crackleCooldown = 0.25

  constructor() {
    this.bindAutoUnlock()
  }

  private bindAutoUnlock() {
    if (this.unlockListenersBound || typeof window === 'undefined') return
    this.unlockListenersBound = true
    const tryUnlock = () => {
      this.unlock()
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', tryUnlock)
        window.removeEventListener('keydown', tryUnlock)
      }
    }
    window.addEventListener('pointerdown', tryUnlock, { passive: true })
    window.addEventListener('keydown', tryUnlock, { passive: true })
  }

  unlock() {
    if (typeof window === 'undefined') return
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx()
        this.setupGraph(this.ctx)
      } catch {
        return
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    this.unlocked = this.ctx.state === 'running'
  }

  private createNoiseBuffers(ctx: AudioContext) {
    const length = ctx.sampleRate * 4
    const white = ctx.createBuffer(1, length, ctx.sampleRate)
    const pink = ctx.createBuffer(1, length, ctx.sampleRate)
    const wData = white.getChannelData(0)
    const pData = pink.getChannelData(0)

    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    let b4 = 0
    let b5 = 0
    let b6 = 0
    for (let i = 0; i < length; i++) {
      const wn = Math.random() * 2 - 1
      wData[i] = wn
      b0 = 0.99886 * b0 + wn * 0.0555179
      b1 = 0.99332 * b1 + wn * 0.0750759
      b2 = 0.969 * b2 + wn * 0.153852
      b3 = 0.8665 * b3 + wn * 0.3104856
      b4 = 0.55 * b4 + wn * 0.5329522
      b5 = -0.7616 * b5 - wn * 0.016898
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.11
      b6 = wn * 0.115926
    }
    this.noiseBuffer = white
    this.pinkBuffer = pink
  }

  private createLoopedSource(ctx: AudioContext, buf: AudioBuffer): AudioBufferSourceNode {
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.start(0)
    return src
  }

  private setupGraph(ctx: AudioContext) {
    this.createNoiseBuffers(ctx)

    this.masterGain = ctx.createGain()
    this.masterGain.gain.value = 0.65
    this.masterGain.connect(ctx.destination)

    if (!this.pinkBuffer || !this.noiseBuffer) return

    // 1. Wind gusts layer (slow LFO modulating bandpass frequency)
    const windSrc = this.createLoopedSource(ctx, this.pinkBuffer)
    this.windFilter = ctx.createBiquadFilter()
    this.windFilter.type = 'bandpass'
    this.windFilter.frequency.value = 380
    this.windFilter.Q.value = 1.6
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.0001

    const windLfo = ctx.createOscillator()
    windLfo.frequency.value = 0.16
    const windLfoGain = ctx.createGain()
    windLfoGain.gain.value = 140
    windLfo.connect(windLfoGain)
    windLfoGain.connect(this.windFilter.frequency)
    windLfo.start()

    windSrc.connect(this.windFilter)
    this.windFilter.connect(this.windGain)
    this.windGain.connect(this.masterGain)

    // 2. Rain layer (low rumble body + crisp high droplet shimmer)
    const rainBodySrc = this.createLoopedSource(ctx, this.pinkBuffer)
    const rainBodyFilter = ctx.createBiquadFilter()
    rainBodyFilter.type = 'lowpass'
    rainBodyFilter.frequency.value = 980
    this.rainBodyGain = ctx.createGain()
    this.rainBodyGain.gain.value = 0.0001
    rainBodySrc.connect(rainBodyFilter)
    rainBodyFilter.connect(this.rainBodyGain)
    this.rainBodyGain.connect(this.masterGain)

    const rainCrispSrc = this.createLoopedSource(ctx, this.noiseBuffer)
    const rainCrispFilter = ctx.createBiquadFilter()
    rainCrispFilter.type = 'bandpass'
    rainCrispFilter.frequency.value = 2600
    rainCrispFilter.Q.value = 0.9
    this.rainCrispGain = ctx.createGain()
    this.rainCrispGain.gain.value = 0.0001
    rainCrispSrc.connect(rainCrispFilter)
    rainCrispFilter.connect(this.rainCrispGain)
    this.rainCrispGain.connect(this.masterGain)

    // 3. River / waterfall moat ambience
    const riverSrc = this.createLoopedSource(ctx, this.pinkBuffer)
    const riverFilter = ctx.createBiquadFilter()
    riverFilter.type = 'bandpass'
    riverFilter.frequency.value = 460
    riverFilter.Q.value = 0.85
    this.riverGain = ctx.createGain()
    this.riverGain.gain.value = 0.0001
    riverSrc.connect(riverFilter)
    riverFilter.connect(this.riverGain)
    this.riverGain.connect(this.masterGain)

    // 4. Warm hearthfire base hum
    const fireSrc = this.createLoopedSource(ctx, this.pinkBuffer)
    const fireFilter = ctx.createBiquadFilter()
    fireFilter.type = 'lowpass'
    fireFilter.frequency.value = 280
    this.fireGain = ctx.createGain()
    this.fireGain.gain.value = 0.0001
    fireSrc.connect(fireFilter)
    fireFilter.connect(this.fireGain)
    this.fireGain.connect(this.masterGain)
  }

  update(dt: number, info: AudioFrameContext) {
    if (!this.ctx || !this.masterGain) return
    if (this.ctx.state === 'suspended') return
    this.unlocked = true

    const now = this.ctx.currentTime
    const targetMaster = info.muted ? 0 : clamp(info.volume, 0, 1)
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.08)

    if (info.muted || targetMaster <= 0.005) return

    const w = info.weatherState
    const isPaused = info.simSpeed === 0
    const windNorm = clamp(w.windSpeedKmh / 55, 0.06, 1)
    const blizzardBoost = w.weather === 'Blizzard' || w.weather === 'Thunderstorm' ? 0.14 : 0
    const windLevel = isPaused ? 0.015 : 0.03 + windNorm * 0.22 + blizzardBoost

    this.windGain?.gain.setTargetAtTime(windLevel, now, 0.25)
    this.windFilter?.frequency.setTargetAtTime(260 + windNorm * 520, now, 0.25)

    // Rain scaling
    let rainTarget = 0
    if (w.weather === 'Light Rain') rainTarget = 0.42
    else if (w.weather === 'Heavy Rain') rainTarget = 0.85
    else if (w.weather === 'Thunderstorm') rainTarget = 1.0
    if (isPaused) rainTarget *= 0.25
    this.rainBodyGain?.gain.setTargetAtTime(rainTarget * 0.22, now, 0.3)
    this.rainCrispGain?.gain.setTargetAtTime(rainTarget * 0.08, now, 0.3)

    // Proximity-attenuated river & campfire ambience
    const distMoat = Math.abs(Math.hypot(info.camX, info.camZ - 20) - 25.2)
    const altAtten = clamp(1 - (info.camY - 6) / 65, 0.15, 1)
    const riverProx = clamp(1 - distMoat / 36, 0.12, 1) * altAtten
    this.riverGain?.gain.setTargetAtTime(isPaused ? 0.01 : riverProx * 0.11, now, 0.25)

    const distFire = Math.hypot(info.camX + 5.5, info.camZ - 34.0)
    const fireProx = clamp(1 - distFire / 26, 0, 1) * clamp(1 - (info.camY - 4) / 30, 0.08, 1)
    this.fireGain?.gain.setTargetAtTime(isPaused ? 0.005 : fireProx * 0.12, now, 0.2)

    if (isPaused) return

    // Occasional hearthfire crackle pop when close to campfire
    if (fireProx > 0.28) {
      this.crackleCooldown -= dt
      if (this.crackleCooldown <= 0) {
        this.crackleCooldown = 0.18 + Math.random() * 0.65
        this.triggerFireCrackle(fireProx * 0.12)
      }
    }

    // Daylight forest songbirds in pleasant weather
    const isDay = info.timeOfDay >= 6.5 && info.timeOfDay <= 18.2
    const calmWeather = w.weather === 'Sunny' || w.weather === 'Partly Cloudy' || w.weather === 'Cloudy'
    if (isDay && calmWeather && info.season !== 'Winter') {
      this.birdCooldown -= dt
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 4.2 + Math.random() * 6.5
        this.triggerBirdChirp(altAtten * 0.06)
      }
    }

    // Rolling thunder during thunderstorms or lightning disasters
    if (w.weather === 'Thunderstorm' || w.activeDisaster?.type === 'lightning') {
      this.thunderCooldown -= dt
      if (this.thunderCooldown <= 0) {
        this.thunderCooldown = 9 + Math.random() * 14
        this.playThunder(0.75 + Math.random() * 0.25)
      }
    }
  }

  private triggerFireCrackle(level: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'bandpass'
    hp.frequency.value = 3200 + Math.random() * 2600
    hp.Q.value = 3.5
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(Math.max(0.005, level), now + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045)
    src.connect(hp)
    hp.connect(g)
    g.connect(this.masterGain)
    src.start(now, Math.random() * 2.5, 0.06)
  }

  private triggerBirdChirp(level: number) {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    const notes = 2 + Math.floor(Math.random() * 2)
    const baseFreq = 2100 + Math.random() * 950
    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.11
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(baseFreq, start)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.18 + Math.random() * 0.22), start + 0.05)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + 0.09)
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(Math.max(0.003, level), start + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.095)
      osc.connect(g)
      g.connect(this.masterGain)
      osc.start(start)
      osc.stop(start + 0.1)
    }
  }

  playThunder(intensity = 0.85) {
    this.unlock()
    if (!this.ctx || !this.masterGain || !this.pinkBuffer || !this.unlocked) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.pinkBuffer
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(340, now)
    lp.frequency.exponentialRampToValueAtTime(75, now + 2.6)

    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.001, now)
    g.gain.exponentialRampToValueAtTime(0.55 * intensity, now + 0.08)
    g.gain.exponentialRampToValueAtTime(0.22 * intensity, now + 0.55)
    g.gain.exponentialRampToValueAtTime(0.32 * intensity, now + 0.9)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.9)

    src.connect(lp)
    lp.connect(g)
    g.connect(this.masterGain)
    src.start(now, 0, 3.0)
  }

  playUiClick() {
    this.unlock()
    if (!this.ctx || !this.masterGain || !this.unlocked) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(620, now)
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.038)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.08, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042)
    osc.connect(g)
    g.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.045)
  }

  playBuildPlace(instant = false) {
    this.unlock()
    if (!this.ctx || !this.masterGain || !this.unlocked) return
    const now = this.ctx.currentTime
    const taps = instant ? 1 : 2
    for (let i = 0; i < taps; i++) {
      const t = now + i * 0.14
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(i === 0 ? 155 : 210, t)
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.11)
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.24, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
      osc.connect(g)
      g.connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 0.14)
    }
  }

  playSuccessChime() {
    this.unlock()
    if (!this.ctx || !this.masterGain || !this.unlocked) return
    const now = this.ctx.currentTime
    ;[523.25, 659.25, 783.99].forEach((freq, idx) => {
      const t = now + idx * 0.075
      const osc = this.ctx!.createOscillator()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      const g = this.ctx!.createGain()
      g.gain.setValueAtTime(0.09, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
      osc.connect(g)
      g.connect(this.masterGain!)
      osc.start(t)
      osc.stop(t + 0.34)
    })
  }

  playAlertWarn() {
    this.unlock()
    if (!this.ctx || !this.masterGain || !this.unlocked) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(196, now)
    osc.frequency.linearRampToValueAtTime(174.6, now + 0.35)
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 540
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.001, now)
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.06)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
    osc.connect(lp)
    lp.connect(g)
    g.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.44)
  }

  playFootstep(running: boolean, x: number, z: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || !this.unlocked) return
    const now = this.ctx.currentTime
    const onWoodBridge = getBridgeDeckHeightAt(x, z) !== null
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filt = this.ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.value = onWoodBridge ? 290 + Math.random() * 80 : 620 + Math.random() * 240
    filt.Q.value = onWoodBridge ? 2.4 : 1.1

    const g = this.ctx.createGain()
    const amp = running ? 0.09 : 0.055
    g.gain.setValueAtTime(amp, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + (onWoodBridge ? 0.08 : 0.07))
    src.connect(filt)
    filt.connect(g)
    g.connect(this.masterGain)
    src.start(now, Math.random() * 2.0, 0.09)
  }
}

export const audioSystem = new AudioSystemEngine()

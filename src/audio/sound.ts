/** 全部音效由 WebAudio 实时合成，无外部素材，不存在授权问题。 */
let ac: AudioContext | null = null
let master: GainNode
let volume = 0.6
let hum: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null
let beep: { o: OscillatorNode; g: GainNode } | null = null
let buzz: { o: OscillatorNode; g: GainNode } | null = null
let noise: AudioBuffer

export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') void ac.resume(); return }
  try {
    ac = new AudioContext()
    master = ac.createGain(); master.gain.value = volume; master.connect(ac.destination)
    noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate)
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  } catch { ac = null }
}
export function setVolume(v: number) { volume = v; if (ac) master.gain.value = v }

function burst(freq: number, dur: number, gain: number, q = 1, delay = 0) {
  if (!ac) return
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + delay
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur)
}
function tone(freq: number, end: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  if (!ac) return
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(end, t + dur)
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(master); o.start(t); o.stop(t + dur)
}
export const sfx = {
  contactorOn() { tone(150, 60, 0.09, 0.8); burst(1800, 0.05, 0.7); burst(900, 0.06, 0.4, 1, 0.018) },
  contactorOff() { tone(110, 55, 0.07, 0.5); burst(1200, 0.05, 0.45) },
  relay() { burst(3200, 0.03, 0.5, 2) },
  button() { burst(2400, 0.025, 0.35, 3) },
  trip() { tone(220, 50, 0.16, 0.9, 'square'); burst(1500, 0.12, 1) },
  crash() { tone(140, 40, 0.35, 0.9, 'square'); burst(700, 0.3, 1, 0.7); burst(2600, 0.15, 0.5, 1, 0.05) },
  air() { burst(5200, 0.28, 0.16, 0.5); burst(2600, 0.12, 0.12, 0.8, 0.03) },
  blow() { burst(5000, 0.25, 0.7, 0.6); tone(900, 80, 0.12, 0.3, 'sawtooth') },
  screw() { burst(4200, 0.05, 0.22, 5); burst(3800, 0.05, 0.18, 5, 0.07) },
  place() { tone(260, 130, 0.06, 0.4); burst(1500, 0.04, 0.35) },
  win() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, f, 0.35, 0.25, 'triangle'), i * 130)) },
  fail() { tone(240, 160, 0.3, 0.25, 'triangle') },
}
let far: { o: OscillatorNode; g: GainNode; b: OscillatorNode; bg: GainNode } | null = null
/** 远处工位的声音：电动机的闷响和蜂鸣器，音量已按距离折算 */
export function distant(speed: number, gain: number, buzzer: number) {
  if (!ac || !far && !gain && !buzzer) return
  const t = ac.currentTime
  if (!far) { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), b = ac.createOscillator(), bg = ac.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0; o.connect(f).connect(g).connect(master); o.start(); b.type = 'square'; b.frequency.value = 620; bg.gain.value = 0; b.connect(bg).connect(master); b.start(); far = { o, g, b, bg } }
  if (gain) far.o.frequency.setTargetAtTime(30 + speed * 68, t, 0.1)
  far.g.gain.setTargetAtTime(gain * 0.12, t, 0.15); far.bg.gain.setTargetAtTime(buzzer * 0.05, t, 0.05)
}
let room: GainNode | null = null
/** 厂房环境底噪：低频风机声，只在厂房和现场响 */
export function roomTone(on: boolean) {
  if (!ac) return
  if (!room) { const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = v * 5 * Math.min(1, i / 4000, (d.length - i) / 4000) } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; room = ac.createGain(); room.gain.value = 0; s.connect(room).connect(master); s.start() }
  room.gain.setTargetAtTime(on ? 0.09 : 0, ac.currentTime, 0.6)
}
/** 连续声音：由仿真量驱动 */
export function ambient(speed: number, stalled: boolean, meterBeep: boolean, buzzer: boolean) {
  if (!ac) return
  const t = ac.currentTime
  if (!hum) { const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'triangle'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start(); hum = { o, o2, g, f } }
  const w = Math.min(1.2, Math.abs(speed))
  hum.o.frequency.setTargetAtTime(stalled ? 100 : 28 + w * 72, t, 0.05); hum.o2.frequency.setTargetAtTime(stalled ? 100 : 60 + w * 210, t, 0.05)
  hum.f.frequency.setTargetAtTime(200 + w * 500, t, 0.05); hum.g.gain.setTargetAtTime(stalled ? 0.22 : w * 0.12, t, 0.08)
  if (!beep) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 2300; g.gain.value = 0; o.connect(g).connect(master); o.start(); beep = { o, g } }
  beep.g.gain.setTargetAtTime(meterBeep ? 0.06 : 0, t, 0.005)
  if (!buzz) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 620; g.gain.value = 0; o.connect(g).connect(master); o.start(); buzz = { o, g } }
  buzz.g.gain.setTargetAtTime(buzzer ? 0.07 : 0, t, 0.01)
}

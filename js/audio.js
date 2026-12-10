// 오디오: WebAudio + OGG 에셋. 첫 사용자 입력 후 잠금 해제.
export class AudioMan {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.buffers = {};
    this.bgmSrc = null;
    this.rainSrc = null;
    this.bgmGain = null;
    this.rainGain = null;
  }
  async unlock() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.35;
    this.bgmGain.connect(this.master);
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainGain.connect(this.master);
    const files = ['click1', 'click2', 'switch2', 'switch23', 'mouserelease1', 'rollover2'];
    await Promise.all(files.map(async (n) => {
      try {
        const r = await fetch(`assets/audio/${n}.ogg`);
        this.buffers[n] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch (e) { /* 무음 진행 */ }
    }));
    this.startBgm();
  }
  async startBgm() {
    try {
      const r = await fetch('assets/audio/bgm-meadow.ogg');
      const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      this.bgmSrc = this.ctx.createBufferSource();
      this.bgmSrc.buffer = buf;
      this.bgmSrc.loop = true;
      this.bgmSrc.connect(this.bgmGain);
      this.bgmSrc.start();
    } catch (e) { /* 무음 진행 */ }
    try {
      const r = await fetch('assets/audio/rain.ogg');
      const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      this.rainSrc = this.ctx.createBufferSource();
      this.rainSrc.buffer = buf;
      this.rainSrc.loop = true;
      this.rainSrc.connect(this.rainGain);
      this.rainSrc.start();
    } catch (e) { /* 무음 진행 */ }
  }
  setRain(on) {
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.5);
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 1;
  }
  play(name, vol = 1, rate = 1) {
    if (!this.ctx || !this.buffers[name]) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffers[name];
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    s.connect(g); g.connect(this.master);
    s.start();
  }
  // 짧은 코드 멜로디 (하루 종료 등)
  jingle(notes = [523, 659, 784, 1047], dur = 0.12) {
    if (!this.ctx) return;
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, this.ctx.currentTime + i * dur * 1.2);
      g.gain.exponentialRampToValueAtTime(0.15, this.ctx.currentTime + i * dur * 1.2 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + (i + 1) * dur * 1.2);
      o.connect(g); g.connect(this.master);
      o.start(this.ctx.currentTime + i * dur * 1.2);
      o.stop(this.ctx.currentTime + (i + 1) * dur * 1.2 + 0.05);
    });
  }
}

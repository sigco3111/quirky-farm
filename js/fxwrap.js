// pixelfx 래퍼: 이펙트 인스턴스를 오프스크린 캔버스에 렌더해 메인 캔버스에 붙인다.
import { createFrame, clearFrame, createFx, composite } from '../pixelfx/core/index.js';
import * as rainMod from '../pixelfx/fx/weather/rain.js';
import * as godRaysMod from '../pixelfx/fx/weather/god-rays.js';
import * as splashMod from '../pixelfx/fx/water/splash.js';
import * as ripplesMod from '../pixelfx/fx/water/ripples.js';
import * as collectBurstMod from '../pixelfx/fx/pickups/collect-burst.js';
import * as heartPickupMod from '../pixelfx/fx/pickups/heart-pickup.js';
import * as achievementMod from '../pixelfx/fx/ui/achievement.js';
import * as confettiMod from '../pixelfx/fx/ui/confetti.js';
import * as coinCollectMod from '../pixelfx/fx/ui/coin-collect.js';

export const FXMODS = {
  rain: rainMod, godRays: godRaysMod, splash: splashMod, ripples: ripplesMod,
  collectBurst: collectBurstMod, heartPickup: heartPickupMod,
  achievement: achievementMod, confetti: confettiMod, coinCollect: coinCollectMod,
};

class FxInstance {
  constructor(mod, opts = {}) {
    const [w, h] = mod.meta.size;
    const [ox, oy] = mod.meta.origin;
    this.w = w; this.h = h; this.ox = ox; this.oy = oy;
    this.frame = createFrame(w, h);
    this.img = new ImageData(w, h);
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    this.fx = createFx(mod, { x: ox, y: oy, ...opts });
  }
  update(dt) {
    this.fx.update(dt);
    clearFrame(this.frame);
    this.fx.draw(this.frame);
    composite(this.frame, this.img.data, null);
    this.ctx.putImageData(this.img, 0, 0);
  }
  stop() { this.fx.stop(); }
  done() { return this.fx.done(); }
  // 메인 캔버스의 (sx, sy)가 이펙트 origin에 대응되도록 scale 배로 그린다
  drawOn(ctx, sx, sy, scale, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, sx - this.ox * scale, sy - this.oy * scale, this.w * scale, this.h * scale);
    ctx.restore();
  }
}

export class FxManager {
  constructor() { this.list = []; }
  spawn(name, opts = {}) {
    const mod = FXMODS[name];
    if (!mod) return null;
    try {
      const inst = new FxInstance(mod, opts);
      this.list.push(inst);
      return inst;
    } catch (e) {
      return null;  // 특정 이펙트 실패가 게임을 멈추지 않게
    }
  }
  // done 체크도 실패 허용
  safeUpdate(dt) { this.update(dt); }
  update(dt) {
    const keep = [];
    for (const f of this.list) {
      try {
        f.update(dt);
        if (!f.done()) keep.push(f);
      } catch (e) { /* 실패한 이펙트는 제거 */ }
    }
    this.list = keep;
  }
  clear() { this.list = []; }
}

// ── 7. light ─────────────────────────────────────────────────────────────────
//
// Ambient occlusion: how much of a light that comes from everywhere reaches each point. The scene is drawn from SKY directions, spread over the sphere, for its depths
// alone; a point that is seen on the screen is then lit by the directions from which nothing hides it. These depths do not depend on where one looks from: they are made
// once for a state, a few directions for each picture, so that nothing waits for them. Any first ones of the directions are spread too: the light is right at once, then smoother.

const SKY = 64, SKY_SIDE = 512, SKY_EACH = 12;

const SKY_TO = Array.from({ length: SKY }, (_, i) => { const z = 1 - 2 * ((.5 + i * .7548776662) % 1), a = 2 * Math.PI * ((.5 + i * .569840291) % 1), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });

class Light {
  constructor() {
    const { gl } = card, T = gl.TEXTURE_2D_ARRAY; this.depths = gl.createTexture(); this.f = gl.createFramebuffer(); this.bytes = 2 * SKY * SKY_SIDE ** 2; this.start("", [], null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, this.depths); gl.texStorage3D(T, 1, gl.DEPTH_COMPONENT16, SKY_SIDE, SKY_SIDE, SKY);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(T, k, v);
  }
  start(key, mades, box) { Object.assign(this, { key, mades, box, done: 0 }); }
  free(gl) { gl.deleteTexture(this.depths); gl.deleteFramebuffer(this.f); }

  // `nb` more directions: `draw( sight )` draws what stops the light, seen so
  more(nb, cut, draw) {
    const { gl } = card, half = SKY_SIDE / 2, end = Math.min(SKY, this.done + nb); if (this.done === end) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.f); gl.drawBuffers([gl.NONE]); gl.viewport(0, 0, SKY_SIDE, SKY_SIDE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    for (; this.done < end; this.done++) {
      const m = sightFrom(SKY_TO[this.done], this.box);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.depths, 0, this.done); gl.clear(gl.DEPTH_BUFFER_BIT);
      draw({ uAll: m.all, uView: m.view, uP: m.P, uPixels: half / this.box.radius, uParallel: 1, uHalf: [half, half], uSize: [SKY_SIDE, SKY_SIDE], uCutP: cutPlanes(cut, m.view) });
    }
  }
}

// the box seen from far in the direction `to`, which fills the picture; its axes are those of `lit` in the program
function sightFrom(to, box) {
  const c = box.centre, side = unit(cross(Math.abs(to[2]) < .9 ? [0, 0, 1] : [1, 0, 0], to)), up = cross(to, side), k = 1 / box.radius;
  const view = new Float32Array([side[0], up[0], to[0], 0, side[1], up[1], to[1], 0, side[2], up[2], to[2], 0, -dot(side, c), -dot(up, c), -dot(to, c), 1]), P = new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, -k, 0, 0, 0, 0, 1]);
  return { view, P, all: product(P, view) };
}

// the light of a scene `s`, made again when what stops it changed; `draw` as above
function lightOf(s, box, cut, draw) {
  const mades = s.things.map(t => t.made), key = [s.look.size, s.look.opacity, cut && [s.cut.entire, s.cut.at, s.cut.side].join()].join("|"), light = card.keep(s, "", () => new Light());
  if (light.key !== key || light.mades.length !== mades.length || light.mades.some((m, i) => m !== mades[i])) light.start(key, mades, box.wider(.01));
  light.more(s.fully ? SKY : SKY_EACH, cut ? s.cut : null, draw);
  if (light.done < SKY) s.later();
  return light;
}

// ── 4. card ──────────────────────────────────────────────────────────────────
//
// One WebGL context for all the scenes of the page ( a browser gives a few, and forgets the first ones ): it draws a picture, which is copied to the canvas
// of its window. What the states of the items take on the card is shared by the windows, and the oldest goes first when there is too much.

const ROOM = 900e6;                          // bytes of what is kept on the card

class Card {
  constructor() {
    this.canvas = document.createElement("canvas"); this.canvas.width = this.canvas.height = 16;
    const gl = this.gl = this.canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no WebGL 2");
    this.canFloat = !!gl.getExtension("EXT_color_buffer_float"); this.canBlend = !!gl.getExtension("EXT_float_blend");
    this.programs = {}; this.ramps = {}; this.targets = {}; this.kept = new Map(); this.bytes = 0; this.turn = 0;
    gl.bindVertexArray(gl.createVertexArray());                               // ( one for all: the attributes are said again for each thing drawn )
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.canvas.addEventListener("webglcontextlost", e => e.preventDefault());
    this.canvas.addEventListener("webglcontextrestored", () => { card = null; scenes.forEach(s => s.again()); });      // all of it is made again
  }

  room(w, h) { if (this.canvas.width < w || this.canvas.height < h) { this.canvas.width = Math.max(this.canvas.width, w); this.canvas.height = Math.max(this.canvas.height, h); } }

  // a program, ready, with these uniforms
  use(name, values) {
    const gl = this.gl, p = this.programs[name] ??= this.program(...PROGRAMS[name]);
    gl.useProgram(p.it);
    for (const k in values) {
      const u = p.uniforms[k], v = values[k];
      if (!u) continue;
      switch (u.type) {
        case gl.FLOAT: gl.uniform1f(u.at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
        case gl.INT: gl.uniform1i(u.at, v); break;
        default: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(u.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : u.type === gl.SAMPLER_2D_ARRAY_SHADOW ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, v);
      }
    }
  }
  program(vertex, fragment) {
    const gl = this.gl, it = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(it, s);
    }
    gl.linkProgram(it); if (!gl.getProgramParameter(it, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(it));
    const uniforms = {}; let unit = 0; gl.useProgram(it);
    for (let i = 0; i < gl.getProgramParameter(it, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(it, i), u = uniforms[name.replace("[0]", "")] = { type, at: gl.getUniformLocation(it, name) };
      if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D || type === gl.SAMPLER_2D_ARRAY_SHADOW) gl.uniform1i(u.at, u.unit = unit++);
    }
    return { it, uniforms };
  }

  buffer(data) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return { b, bytes: data.byteLength }; }
  // an attribute, from a buffer, or the same for all
  attribute(place, buffer, size, each = 0, bytes = false) {
    const gl = this.gl;
    if (!buffer || Array.isArray(buffer)) { gl.disableVertexAttribArray(place); gl.vertexAttrib4f(place, ...[...(buffer || []), 0, 0, 0, 0].slice(0, 4)); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer.b); gl.enableVertexAttribArray(place); gl.vertexAttribDivisor(place, each);
    gl.vertexAttribPointer(place, size, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, bytes, 0, 0);
  }

  // values on two or three dimensions, the last one the fastest; bytes, or half floats
  texture(a, type, shape, rgb = false) {
    const gl = this.gl, [d, h, w] = [1, 1, 1, ...shape.slice(0, rgb ? 2 : 3)].slice(-3), T = shape.length - rgb === 3 ? gl.TEXTURE_3D : gl.TEXTURE_2D, t = gl.createTexture(), [inside, outside, unit] = rgb ? [gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE] : type === "u1" ? [gl.R8, gl.RED, gl.UNSIGNED_BYTE] : [gl.R16F, gl.RED, gl.HALF_FLOAT];
    const most = gl.getParameter(T === gl.TEXTURE_3D ? gl.MAX_3D_TEXTURE_SIZE : gl.MAX_TEXTURE_SIZE); if (Math.max(w, h, d) > most) throw new Error(`${shape.join(" × ")} values: this card takes ${most} in a direction`);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t);
    if (T === gl.TEXTURE_3D) gl.texImage3D(T, 0, inside, w, h, d, 0, outside, unit, a); else gl.texImage2D(T, 0, inside, w, h, 0, outside, unit, a);
    const small = T === gl.TEXTURE_2D && (unit !== gl.HALF_FLOAT || this.canFloat);            // ( smaller copies, for when it is seen from far )
    if (small) gl.generateMipmap(T);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, T === gl.TEXTURE_3D ? gl.LINEAR : gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T, k, gl.CLAMP_TO_EDGE);
    return { t, bytes: a.byteLength * (small ? 4 / 3 : 1) };
  }
  ramp(name) {
    if (!this.ramps[name]) {
      const gl = this.gl, t = this.ramps[name] = gl.createTexture(), a = new Uint8Array(1024);
      for (let i = 0; i < 256; i++) a.set([...rampAt(name, i / 255).map(v => Math.round(255 * v)), 255], 4 * i);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, a);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    return this.ramps[name];
  }
  // where a picture is drawn before it is finished: its colours, or sums of numbers; with its depths or not
  target(name, sums) {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height, old = this.targets[name];
    if (old && old.w === w && old.h === h) return old;
    if (old) { gl.deleteFramebuffer(old.f); gl.deleteTexture(old.colour); gl.deleteTexture(old.depths); }
    const texture = inside => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, inside, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; };
    const t = this.targets[name] = { f: gl.createFramebuffer(), w, h, colour: texture(sums ? (this.canBlend ? gl.R32F : gl.R16F) : gl.RGBA8), depths: sums ? null : texture(gl.DEPTH_COMPONENT24) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.colour, 0);
    if (t.depths) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depths, 0);
    return t;
  }

  // what was made from `key`: { bytes, free }, made again by `make` when `stamp` is another one; null while something it needs is on its way, and what was there
  // stays there until then
  keep(key, stamp, make) {
    let k = this.kept.get(key);
    if (!k || k.stamp !== stamp) {
      const made = make(); if (!made) return null;
      this.forget(key); k = { made, stamp }; this.bytes += made.bytes;
    }
    this.kept.delete(key); this.kept.set(key, k); k.turn = this.turn;
    return k.made;
  }
  still(key) { const k = key && this.kept.get(key); if (k) k.turn = this.turn; return k ? k.made : null; }
  grow(made, bytes) { made.bytes += bytes; this.bytes += bytes; }
  forget(key) { const k = this.kept.get(key); if (k) { this.kept.delete(key); this.bytes -= k.made.bytes; k.made.free(this.gl); } }
  clean() { for (const [key, k] of this.kept) { if (this.bytes < ROOM) return; if (k.turn < this.turn - 8) this.forget(key); } }
}
let card = null;
const scenes = new Set();

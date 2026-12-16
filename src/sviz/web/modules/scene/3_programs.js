// ── 3. programs ──────────────────────────────────────────────────────────────
//
// An attribute has the same place in all of them: 0 the position, 1 a second one, 2 the radius, 3 the colour, 4 the value, 5 the ellipse, 6 the density,
// 7 the middle of the element: where it is for the cut, when the cut takes whole elements away ( uEntire ).
// A value that is not a number is NONE ( a card may be built not to know them ).

const NONE = -3e38;

const COLOUR = `
uniform int uPaint; uniform vec4 uCol; uniform sampler2D uRamp; uniform vec2 uRange;                      // uPaint: 0 that of the item, 1 its own, + 2 by its value
vec4 painted(vec4 own, float value) {
  vec4 c = uPaint % 2 == 1 ? vec4(own.rgb, own.a * uCol.a) : uCol;
  return uPaint >= 2 && value > -2e38 ? vec4(textureLod(uRamp, vec2((0.5 + 255.0 * clamp((value - uRange.x) / (uRange.y - uRange.x), 0.0, 1.0)) / 256.0, 0.5), 0.0).rgb, uCol.a) : c;
}`;

// THE CUT: a corner of the scene taken away, where ( p - uCutC ) * uCutS > 0 on the three axes
const CUT = `
uniform float uCut; uniform vec3 uCutS; uniform vec3 uCutC;
bool away(vec3 p) { return uCut > 0.5 && all(greaterThan((p - uCutC) * uCutS, vec3(0.0))); }`;

const SCREEN = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;      // one triangle over all of it

const POINT = `#version 300 es
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNext; layout(location = 2) in float aRad; layout(location = 3) in vec4 aCol;
layout(location = 4) in float aVal; layout(location = 5) in vec4 aMat; layout(location = 6) in float aAmp;
uniform mat4 uAll; uniform mat4 uView; uniform float uPixels; uniform float uParallel; uniform vec2 uHalf; uniform float uScale; uniform float uDot; uniform float uMix; uniform float uGrow;
uniform float uByDepth; uniform vec2 uDepth; uniform float uBall; uniform float uEntire; uniform vec3 uCutS; uniform vec3 uCutC;
out vec4 vCol; out vec3 vC; out float vR; out vec2 vD; out float vAmp;` + COLOUR + `
// a point is a square of its size ON SCREEN, one instance ( gl_PointSize stops at 64 to 511 pixels )
const vec2 CORNER[6] = vec2[6](vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0));
vec3 byDepth(float t) {                                // warm in front, cool behind
  const vec3 a = vec3(0.95, 0.38, 0.25), b = vec3(0.98, 0.75, 0.30), c = vec3(0.30, 0.72, 0.66), d = vec3(0.25, 0.38, 0.80);
  return t < 1.0 / 3.0 ? mix(a, b, 3.0 * t) : t < 2.0 / 3.0 ? mix(b, c, 3.0 * t - 1.0) : mix(c, d, 3.0 * t - 2.0);
}
void main() {
  vec3 p = uMix > 0.0 ? mix(aPos, aNext, uMix) : aPos;
  if (uEntire > 0.5 && all(greaterThan((p - uCutC) * uCutS, vec3(0.0)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 c = uAll * vec4(p, 1.0), q = uView * vec4(p, 1.0);
  float perWorld = uPixels / (uParallel > 0.5 ? 1.0 : max(-q.z, 1e-30));                                  // pixels per unit of length, there
  float r = aRad > 0.0 ? aRad * uScale : uDot / perWorld, px = max(r * perWorld, 0.5);                    // without a radius: so many pixels
  float wide = 1.0 + uGrow;
  if (uBall > 0.5 && uParallel < 0.5) { float k = r / max(-q.z, 1e-30); wide *= sqrt((1.0 + dot(q.xy, q.xy) / (q.z * q.z)) / max(1.0 - k * k, 0.05)); }      // a ball in perspective is seen larger than its disc, and longer away from the middle
  vD = CORNER[gl_VertexID] * wide; vAmp = aAmp; vC = q.xyz; vR = r;
  if (aMat != vec4(0.0)) c = uAll * vec4(p + vec3(aMat.x * vD.x + aMat.y * vD.y, aMat.z * vD.x + aMat.w * vD.y, 0.0) * uScale, 1.0);      // an ellipse
  else c.xy += vD * px / uHalf * c.w;
  gl_Position = c;
  vCol = painted(aCol, aVal);
  if (uByDepth > 0.5) vCol.rgb = byDepth(clamp((-q.z - uDepth.x) / (uDepth.y - uDepth.x), 0.0, 1.0));
}`;

// the ray of a pixel in the space of the camera, and its interval [ lo, hi ] in the corner taken away ( three half-spaces dot( n, q ) > k ): empty when
// hi <= lo; by: the face it leaves the corner by
const RAY = `
uniform mat4 uP; uniform float uCut; uniform vec4 uCutP[3]; uniform vec2 uSize;
void rayAt(vec2 pixel, out vec3 o, out vec3 d) {
  vec2 p = pixel / uSize * 2.0 - 1.0;
  if (uP[2][3] != 0.0) { o = vec3(0.0); d = normalize(vec3(p.x / uP[0][0], p.y / uP[1][1], -1.0)); }
  else { o = vec3(p.x / uP[0][0], p.y / uP[1][1], 0.0); d = vec3(0.0, 0.0, -1.0); }
}
void corner(vec3 o, vec3 d, out float lo, out float hi, out int by) {
  lo = -1e30; hi = 1e30; by = -1;
  if (uCut < 0.5) { hi = -1e30; return; }
  for (int i = 0; i < 3; i++) {
    float dn = dot(uCutP[i].xyz, d), h = dot(uCutP[i].xyz, o) - uCutP[i].w;
    if (abs(dn) < 1e-7) { if (h <= 0.0) hi = -1e30; }
    else if (dn > 0.0) lo = max(lo, -h / dn);
    else if (-h / dn < hi) { hi = -h / dn; by = i; }
  }
}
float depthOf(vec3 q) { vec4 c = uP * vec4(q, 1.0); return 0.5 * c.z / c.w + 0.5; }`;

// what is looked at on a face: in 3D, where the ray leaves the corner taken away, inside the box of the scene; in 2D, the plane z = 0
const FACE = `
uniform float uFlat; uniform mat4 uView; uniform vec3 uBoxLo; uniform vec3 uBoxHi;
bool onFace(vec3 o, vec3 d, out float t) {
  if (uFlat > 0.5) { vec3 n = uView[2].xyz; t = dot(n, uView[3].xyz - o) / dot(n, d); return true; }
  float lo, hi; int by; corner(o, d, lo, hi, by);
  if (!(lo < hi) || by < 0 || hi > 1e29 || hi < 0.0) return false;
  vec3 w = transpose(mat3(uView)) * (o + hi * d - uView[3].xyz);
  t = hi;
  return all(greaterThanEqual(w, uBoxLo)) && all(lessThanEqual(w, uBoxHi));
}`;

const PROGRAMS = {
  points: [POINT, `#version 300 es
precision highp float; precision highp int;
in vec4 vCol; in vec3 vC; in float vR; in vec2 vD; out vec4 oCol;
uniform float uBall;` + RAY + `
const vec3 LIGHT = vec3(-0.45, 0.55, 0.70);            // from the upper left, in front
vec3 lit(vec3 n, vec3 d) { vec3 l = normalize(LIGHT); return vCol.rgb * (0.45 + 0.65 * max(dot(n, l), 0.0)) + 0.22 * pow(max(dot(reflect(-l, n), -d), 0.0), 24.0); }
void main() {
  if (uBall < 0.5) { if (dot(vD, vD) > 1.0) discard; gl_FragDepth = gl_FragCoord.z; oCol = vCol; return; }
  // a true sphere: the depth of its surface, so that spheres go into one another. And the cut, exactly: the first point of it that is not in the corner is either
  // on its surface or in its section, a disc on a face of the cut. The ray is that of the pixel, so that all the spheres find the same depth on a face
  vec3 o, d; rayAt(gl_FragCoord.xy, o, d);
  vec3 oc = o - vC; float b = dot(d, oc), h = b * b - (dot(oc, oc) - vR * vR), lo, hi; int by;
  if (h < 0.0) discard;
  corner(o, d, lo, hi, by);
  float t0 = -b - sqrt(h), t = t0; bool section = lo < hi && t0 >= lo && t0 < hi;
  if (section) { if (hi >= -b + sqrt(h)) discard; t = hi; }
  vec3 q = o + t * d, n = (q - vC) / vR; gl_FragDepth = depthOf(q);
  if (section) { float e = length(n); oCol = vec4(vCol.rgb * (0.8 + 0.25 * abs(dot(uCutP[by].xyz, normalize(vec3(0.25, 0.45, 1.0))))) * (e > 1.0 - 1.2 * fwidth(e) ? 0.7 : 1.0), vCol.a); }
  else oCol = vec4(lit(n, d), vCol.a);
}`],

  faces: [`#version 300 es
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNrm; layout(location = 3) in vec4 aCol; layout(location = 4) in float aVal; layout(location = 7) in vec3 aMid;
uniform mat4 uAll; uniform mat4 uView; uniform float uEntire; out vec4 vCol; out vec3 vN; out vec3 vW;` + COLOUR + `
void main() { vW = uEntire > 0.5 ? aMid : aPos; gl_Position = uAll * vec4(aPos, 1.0); vN = mat3(uView) * aNrm; vCol = painted(aCol, aVal); }`, `#version 300 es
precision highp float;
in vec4 vCol; in vec3 vN; in vec3 vW; out vec4 oCol; uniform float uBall;` + CUT + `
void main() {                                          // lit from the front on BOTH sides: the inside of an open shape stays readable
  if (away(vW)) discard;
  oCol = vec4(vCol.rgb * (uBall > 0.5 ? 0.45 + 0.55 * abs(dot(normalize(vN), normalize(vec3(0.25, 0.45, 1.0)))) : 1.0), vCol.a);
}`],

  edges: [`#version 300 es
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNext; layout(location = 3) in vec4 aCol; layout(location = 4) in float aVal; layout(location = 7) in vec3 aMid;
uniform mat4 uAll; uniform float uEntire; uniform vec2 uHalf; uniform float uWidth; uniform vec4 uTint; out vec4 vCol; out vec3 vW; out float vAlong;` + COLOUR + `
const vec2 CORNER[6] = vec2[6](vec2(0.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0), vec2(0.0, -1.0), vec2(1.0, 1.0), vec2(0.0, 1.0));
void main() {                                          // an edge is one instance, widened ON SCREEN ( a card draws lines of one pixel )
  vec2 k = CORNER[gl_VertexID]; vW = uEntire > 0.5 ? aMid : mix(aPos, aNext, k.x);
  vec4 a = uAll * vec4(aPos, 1.0), b = uAll * vec4(aNext, 1.0), c = mix(a, b, k.x);
  vec2 d = b.xy / max(b.w, 1e-30) * uHalf - a.xy / max(a.w, 1e-30) * uHalf; float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0);
  c.xy += vec2(-d.y, d.x) * (uWidth * 0.5 * k.y) / uHalf * c.w;
  gl_Position = c; vAlong = k.x * l; vCol = painted(aCol, aVal);
  if (uTint.a > 0.0) vCol = vec4(mix(vCol.rgb, uTint.rgb, uTint.a), 1.0);      // the contour of a face, from the colour of the face
}`, `#version 300 es
precision highp float;
in vec4 vCol; in vec3 vW; in float vAlong; out vec4 oCol; uniform float uAlpha; uniform float uDash;` + CUT + `
void main() { if (away(vW) || uDash > 0.0 && mod(vAlong, uDash) > 0.6 * uDash) discard; oCol = vec4(vCol.rgb, vCol.a * uAlpha); }`],

  // an image: a rectangle from uO along uU and uV; a value is found by its column along uU, its row along uV, and is stored the rows first
  image: [`#version 300 es
uniform mat4 uAll; uniform vec3 uO; uniform vec3 uU; uniform vec3 uV; out vec2 vT; out vec3 vW;
const vec2 CORNER[6] = vec2[6](vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 1.0));
void main() { vec2 k = CORNER[gl_VertexID]; vT = k.yx; vW = uO + k.x * uU + k.y * uV; gl_Position = uAll * vec4(vW, 1.0); }`, `#version 300 es
precision highp float;
in vec2 vT; in vec3 vW; out vec4 oCol; uniform sampler2D uTex; uniform sampler2D uRamp; uniform vec2 uRange; uniform float uAlpha; uniform float uRgb;` + CUT + `
void main() {
  if (away(vW)) discard;
  vec4 v = texture(uTex, vT);
  if (uRgb > 0.5) { oCol = vec4(v.rgb, uAlpha); return; }
  if (v.r < -1.5) discard;                             // nothing there
  oCol = vec4(textureLod(uRamp, vec2((0.5 + 255.0 * clamp((v.r - uRange.x) / (uRange.y - uRange.x), 0.0, 1.0)) / 256.0, 0.5), 0.0).rgb, uAlpha);
}`],

  // THE SUM of the densities of the balls: each adds to each pixel its density amp ( 1 - r²/R² )^p at the point of the face that the pixel shows, or its integral
  // along the line of sight ( p = 1: a polynomial ), without what the cut takes away. No grid, no order
  sum: [POINT, `#version 300 es
precision highp float; precision highp int;
in vec3 vC; in float vR; in float vAmp; out vec4 oCol; uniform float uThrough; uniform float uPower;` + RAY + FACE + `
void main() {
  vec3 o, d; rayAt(gl_FragCoord.xy, o, d); float v;
  if (uThrough > 0.5) {
    vec3 oc = o - vC; float b = dot(d, oc), h2 = b * b - (dot(oc, oc) - vR * vR), lo, hi; int by; if (h2 <= 0.0) discard;
    float h = sqrt(h2); v = 4.0 / 3.0 * h * h2;        // in u = t + b, the density is ( h² - u² ) / R² on [ -h, h ]
    corner(o, d, lo, hi, by);
    if (lo < hi) { float a = clamp(lo + b, -h, h), e = clamp(hi + b, -h, h); v -= (h2 * e - e * e * e / 3.0) - (h2 * a - a * a * a / 3.0); }
    v = vAmp * v / (vR * vR);
  } else {
    float t; if (!onFace(o, d, t)) discard;
    vec3 q = o + t * d - vC; float w = 1.0 - dot(q, q) / (vR * vR); if (w <= 0.0) discard;
    v = vAmp * pow(w, uPower);
  }
  oCol = vec4(v, 0.0, 0.0, 1.0);
}`],

  // the outline of each ball over the sum: its circle on the face, or its silhouette
  rims: [POINT, `#version 300 es
precision highp float; precision highp int;
in vec3 vC; in float vR; out vec4 oCol; uniform float uThrough;` + RAY + FACE + `
void main() {
  vec3 o, d; rayAt(gl_FragCoord.xy, o, d); float far, depth;
  if (uThrough > 0.5) {
    vec3 oc = o - vC; float b = dot(d, oc), r2 = max(dot(oc, oc) - b * b, 0.0), lo, hi; int by;
    far = sqrt(r2); depth = -vC.z; if (far > vR) discard;
    corner(o, d, lo, hi, by); float h = sqrt(vR * vR - r2); if (lo <= -b - h && hi >= -b + h) discard;
  } else { float t; if (!onFace(o, d, t)) discard; vec3 q = o + t * d; far = length(q - vC); depth = -q.z; }
  float pixel = (uP[2][3] != 0.0 ? depth : 1.0) * 2.0 / (uP[1][1] * uSize.y), in_ = vR - far;
  if (in_ < 0.0 || in_ > 1.5 * pixel) discard;
  oCol = vec4(1.0, 1.0, 1.0, 0.4);
}`],

  // the sum and the volume, coloured, over the scene where the face is the first thing seen
  shown: [SCREEN, `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
out vec4 oCol; uniform sampler2D uSum; uniform sampler2D uRamp; uniform float uTop; uniform float uThrough; uniform float uDark;
uniform sampler3D uVolume; uniform float uUnit; uniform vec3 uVolumeLo; uniform vec3 uVolumeHi; uniform int uSource; uniform vec4 uLevels; uniform int uNbLevels;` + RAY + FACE + `
float volumeAt(vec3 w) {                               // 0 outside of its box
  vec3 t = (w - uVolumeLo) / (uVolumeHi - uVolumeLo);
  if (any(lessThan(t, vec3(0.0))) || any(greaterThan(t, vec3(1.0)))) return 0.0;
  float v = textureLod(uVolume, t.zyx, 0.0).r; return v < -1.5 ? 0.0 : v * uUnit;
}
float along(vec3 o, vec3 d, float a, float b, float h) {
  if (!(b > a)) return 0.0;
  int n = int(clamp(ceil((b - a) / h), 1.0, 1024.0)); float s = 0.0, k = (b - a) / float(n);
  for (int i = 0; i < n; i++) s += volumeAt(o + (a + (float(i) + 0.5) * k) * d);
  return s * k;
}
float volumeSeen(vec3 o, vec3 d) {
  mat3 back = transpose(mat3(uView)); vec3 ow = back * (o - uView[3].xyz), dw = back * d;
  if (uThrough < 0.5) { float t; return onFace(o, d, t) ? volumeAt(ow + t * dw) : 0.0; }
  vec3 i = (uVolumeLo - ow) / dw, j = (uVolumeHi - ow) / dw, m = min(i, j), M = max(i, j);
  float a = max(max(m.x, m.y), m.z), b = min(min(M.x, M.y), M.z), lo, hi; int by;
  if (uP[2][3] != 0.0) a = max(a, 0.0);
  if (!(b > a)) return 0.0;
  vec3 size = (uVolumeHi - uVolumeLo) / vec3(textureSize(uVolume, 0).zyx); float h = min(min(size.x, size.y), size.z);
  corner(o, d, lo, hi, by);
  return lo < hi ? along(ow, dw, a, min(b, lo), h) + along(ow, dw, max(a, hi), b, h) : along(ow, dw, a, b, h);
}
float onFaceOf(vec2 off) { vec3 o, d; float t; rayAt(gl_FragCoord.xy + off, o, d); return onFace(o, d, t) ? volumeAt(transpose(mat3(uView)) * (o + t * d - uView[3].xyz)) : -1e30; }
bool onLevel() {                                       // a level is between this pixel and the next ones
  float a = onFaceOf(vec2(0.0)), b = onFaceOf(vec2(1.5, 0.0)), c = onFaceOf(vec2(0.0, 1.5)); if (a < -1e29) return false;
  for (int i = 0; i < uNbLevels; i++) { float l = uLevels[i]; if ((b > -1e29 && (a - l) * (b - l) < 0.0) || (c > -1e29 && (a - l) * (c - l) < 0.0)) return true; }
  return false;
}
void main() {
  vec3 o, d; float t = 0.0; rayAt(gl_FragCoord.xy, o, d); bool face = uThrough < 0.5 && onFace(o, d, t);
  if (uThrough < 0.5) { if (!face) discard; gl_FragDepth = clamp(depthOf(o + t * d) - 3e-6, 0.0, 1.0); } else gl_FragDepth = 0.5;
  if (face && uNbLevels > 0 && onLevel()) { oCol = uDark > 0.5 ? vec4(0.55, 1.0, 0.75, 0.9) : vec4(0.0, 0.35, 0.2, 0.85); return; }
  float v = uSource == 1 ? 0.0 : texelFetch(uSum, ivec2(gl_FragCoord.xy), 0).r;
  if (uSource != 0) { float u = volumeSeen(o, d); v = uSource == 1 ? u : v - u; }
  float x = clamp(abs(v) / uTop, 0.0, 1.0);
  if (uSource == 2 ? x < 0.004 : v <= 0.0) discard;
  if (uSource == 2) { oCol = vec4(v > 0.0 ? (uDark > 0.5 ? vec3(1.0, 0.40, 0.30) : vec3(0.75, 0.10, 0.10)) : (uDark > 0.5 ? vec3(0.35, 0.60, 1.0) : vec3(0.08, 0.25, 0.75)), pow(x, 0.7)); return; }
  oCol = vec4(textureLod(uRamp, vec2((0.5 + 255.0 * (uDark > 0.5 ? x : 1.0 - 0.85 * x)) / 256.0, 0.5), 0.0).rgb, pow(x, 0.7));
}`],

  // RELIEF: each pixel is darkened by how far its neighbours stand in front of it ( eye-dome lighting ): silhouettes and steps come out, without any normal, which a lone
  // point does not have. CONTACT: and by how many of those around it, within uReach, stand in front ( ambient occlusion, from the depths alone )
  relief: [SCREEN, `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uPicture; uniform sampler2D uDepths; uniform float uNear; uniform float uFar; uniform float uParallel; uniform float uRef; uniform float uRelief; uniform float uStep;
uniform float uContact; uniform float uReach; uniform float uPixels; uniform vec2 uSize; out vec4 oCol;
uniform mat4 uP; uniform mat4 uView; uniform highp sampler2DArrayShadow uSky; uniform vec3 uSkyTo[64]; uniform int uSkyNb; uniform vec4 uSkyBall;
float depth(ivec2 p) { float z = 2.0 * texelFetch(uDepths, p, 0).r - 1.0; return uParallel > 0.5 ? 0.5 * (uNear + uFar + z * (uFar - uNear)) : 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
ivec2 near(ivec2 c, vec2 d) { return clamp(c + ivec2(round(d)), ivec2(0), ivec2(uSize) - 1); }
vec3 seen(ivec2 p) { float z = depth(p); vec2 q = ((vec2(p) + 0.5) / uSize * 2.0 - 1.0) / vec2(uP[0][0], uP[1][1]); return vec3(uParallel > 0.5 ? q : q * z, -z); }      // what this pixel shows, for the camera
vec3 along(ivec2 c, vec3 p, vec2 d) {                  // from a pixel to the next one, on the side where the surface goes on
  vec3 a = seen(near(c, d)) - p, b = p - seen(near(c, -d)); return a == vec3(0.0) ? b : b == vec3(0.0) || abs(a.z) < abs(b.z) ? a : b;
}
float lit(ivec2 c) {                                   // the part of the light from everywhere that reaches this pixel ( see 7_light )
  vec3 p = seen(c), n = normalize(cross(along(c, p, vec2(1.0, 0.0)), along(c, p, vec2(0.0, 1.0)))); mat3 turn = transpose(mat3(uView)); n = turn * n;
  vec3 q = (turn * (p - uView[3].xyz) - uSkyBall.xyz) / uSkyBall.w + 0.006 * n; float sum = 0.0, all_ = 1e-6;      // ( a little off the surface, more than a pixel of the depths )
  for (int i = 0; i < uSkyNb; i++) {
    vec3 to = uSkyTo[i]; float k = dot(n, to); if (k <= 0.0) continue;
    vec3 side = normalize(cross(abs(to.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), to)), up = cross(to, side);
    all_ += k; sum += k * texture(uSky, vec4(0.5 + 0.5 * dot(side, q), 0.5 + 0.5 * dot(up, q), float(i), 0.5 - 0.5 * dot(to, q)));
  }
  return sum / all_;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); float z = depth(c), s = 0.0, shade, ref = uParallel > 0.5 ? uRef : z;      // ( in perspective, relative to the depth )
  for (int i = 0; i < 8; i++) { float a = 0.7853982 * float(i); s += max(0.0, z - depth(near(c, uStep * vec2(cos(a), sin(a))))) / ref; }
  shade = exp(-uRelief * s / 8.0);
  if (uContact > 0.0 && texelFetch(uDepths, c, 0).r < 0.99999) {
    float px = uReach * uPixels / (uParallel > 0.5 ? 1.0 : max(z, 1e-30)), sum = 0.0;
    for (int i = 0; i < 24; i++) {
      float t = (float(i) + 0.5) / 24.0, a = 2.3999632 * float(i), dz = z - depth(near(c, px * sqrt(t) * vec2(cos(a), sin(a))));
      sum += dz > 0.05 * uReach ? clamp(2.0 - dz / (2.0 * uReach), 0.0, 1.0) : 0.0;
    }
    shade *= 1.0 - uContact * sum / 24.0;
  }
  if (uSkyNb > 0 && texelFetch(uDepths, c, 0).r < 0.99999) shade *= 0.12 + 0.98 * lit(c);
  oCol = vec4(texelFetch(uPicture, c, 0).rgb * shade, 1.0);
}`],
};

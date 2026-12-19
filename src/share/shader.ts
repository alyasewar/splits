// Backgrounds, drawn by one small shader: a dark shape with light bleeding round
// it, slow bands, paper, or two-ink print. All of it is maths, no image files.

export type Kind = 'glow' | 'flow' | 'paper' | 'riso';
export type Scheme = { id: string; name: string; kind: Kind; colors: [string, string, string, string]; ink: string; accent: string; frame: string };

// colours run from the darkest ground to the brightest edge; for paper and riso they are paper, ink, ink, speck
export const SCHEMES: Scheme[] = [
  { id: 'ember', name: 'Ember', kind: 'glow', colors: ['#060302', '#b3260a', '#ff4d12', '#ff9a1f'], ink: '#ffffff', accent: '#ffb55c', frame: '#0a0808' },
  { id: 'water', name: 'Deep water', kind: 'glow', colors: ['#02040b', '#0a34d6', '#0f76ff', '#43d2ff'], ink: '#ffffff', accent: '#7fe0ff', frame: '#07090e' },
  { id: 'moss', name: 'Moss', kind: 'glow', colors: ['#020504', '#04553c', '#0d8f66', '#9fb9bd'], ink: '#ffffff', accent: '#2be3bd', frame: '#070a09' },
  { id: 'crimson', name: 'Crimson', kind: 'glow', colors: ['#060103', '#8d0c25', '#ec2a46', '#f08ba4'], ink: '#ffffff', accent: '#ff8095', frame: '#0b0708' },
  { id: 'dusk', name: 'Dusk', kind: 'flow', colors: ['#0c0618', '#4b1a9c', '#f0527a', '#ffc07a'], ink: '#ffffff', accent: '#ffd0a0', frame: '#0b0910' },
  { id: 'aurora', name: 'Aurora', kind: 'flow', colors: ['#04080f', '#134a8a', '#1fc6a6', '#dcf56a'], ink: '#ffffff', accent: '#e4ff7a', frame: '#070a0c' },
  { id: 'ink', name: 'Ink', kind: 'glow', colors: ['#050505', '#121214', '#26262b', '#55555e'], ink: '#ffffff', accent: '#ffcf3f', frame: '#000000' },
  { id: 'paper', name: 'Paper', kind: 'paper', colors: ['#efe7d6', '#e2531f', '#f0a43a', '#8a7b5e'], ink: '#1b1712', accent: '#c93f10', frame: '#e6dcc8' },
  { id: 'blueprint', name: 'Blueprint', kind: 'paper', colors: ['#dfe6ea', '#2352c8', '#5aa6dc', '#6c7c88'], ink: '#101b33', accent: '#1d4bc4', frame: '#d2dbe1' },
  { id: 'riso', name: 'Riso', kind: 'riso', colors: ['#f3ecdc', '#ff4f5e', '#2b5bd7', '#8a7b5e'], ink: '#16182b', accent: '#e02f43', frame: '#eae1cd' },
  { id: 'lime', name: 'Lime riso', kind: 'riso', colors: ['#eef0dd', '#b7d400', '#ff8ac0', '#83886a'], ink: '#17190e', accent: '#647600', frame: '#e2e6c9' },
];

const FRAG = `precision highp float;
uniform vec2 res; uniform float t, seed, kind; uniform vec3 a, b, c, d;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., k = .5; for (int i = 0; i < 5; i++){ v += k*noise(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 7.1; k *= .5; } return v; }
vec3 ramp(float h){ return h < .42 ? mix(a, b, smoothstep(0., .42, h)) : h < .74 ? mix(b, c, smoothstep(.42, .74, h)) : mix(c, d, smoothstep(.74, 1., h)); }
float halftone(vec2 px, float angle, float cell, float tone){ float s = sin(angle), k = cos(angle); vec2 q = mat2(k,-s,s,k)*px/cell; vec2 f = fract(q)-.5; return smoothstep(.06, -.06, length(f) - .72*sqrt(clamp(tone,0.,1.))*.98); }
void main(){
  float m = min(res.x, res.y);
  vec2 uv = gl_FragCoord.xy / res, p = (gl_FragCoord.xy - .5*res) / m;
  float s = seed * 17.3;
  vec2 px = gl_FragCoord.xy * 1080. / m; // the same texture at any size
  vec3 col;
  if (kind < 1.5) {
    vec2 w = vec2(fbm(p*1.1 + s + t*.05), fbm(p*1.1 + s + 9. - t*.04)) - .5;
    if (kind < .5) {
      float asp = res.y / res.x;
      vec2 o = vec2(sin(s)*.34, (cos(s*1.7)*.16 - .16)*asp);
      vec2 q = p + w*.9 - o; float an = .5 + .35*sin(s*2.3); q = mat2(cos(an),-sin(an),sin(an),cos(an))*q;
      float h = length(q / vec2(.62, .62*max(1., asp*.82)));
      h = smoothstep(.72, 1.75, h);
      col = ramp(h);
      col = mix(col, a, smoothstep(.34, .0, uv.y)*.82); // the foot stays dark so the number reads
    } else {
      float h = .5 + .5*sin(p.y*2.1 - p.x*1.5 + w.x*5.2 + s + t*.07);
      h = mix(h, fbm(p*.9 + w*2. + s), .4);
      h *= smoothstep(-.05, .8, uv.y);
      col = ramp(h);
    }
    float g = hash(px*.71 + s) - .5, g2 = hash(floor(px*.5) + s) - .5;
    float lum = dot(col, vec3(.3,.6,.1));
    col += (g*.11 + g2*.06) * (.35 + 1.5*sqrt(lum)*(1.-lum*.6));
  } else {
    // paper: long fibres, soft mottling and the odd speck
    float fib = fbm(vec2(px.x*.012 + fbm(px*.004)*3., px.y*.11) + s)*.5 + fbm(vec2(px.x*.1, px.y*.014) + s)*.5;
    float mott = fbm(px*.006 + s);
    vec3 sheet = a * (1. + (fib-.5)*.13 + (mott-.5)*.09 + (hash(px*.71+s)-.5)*.06);
    sheet = mix(sheet, d, step(.9965, noise(px*.33 + s))*.5);
    vec2 w = vec2(fbm(p*1.6 + s), fbm(p*1.6 + s + 5.)) - .5;
    float f1 = smoothstep(.95, .1, length(p + w*1.1 - vec2(sin(s)*.3, .34*res.y/res.x)));
    float f2 = smoothstep(.85, .05, length(p + w*1.3 - vec2(-sin(s)*.36, .02)));
    col = sheet;
    float lift = smoothstep(.3, .66, uv.y); // the foot is left almost bare, for the words
    f1 *= mix(.12, 1., lift); f2 *= mix(.3, 1., lift);
    if (kind < 2.5) {
      // watercolour: pigment gathers at the edge of each wash and settles in the fibres
      float e1 = smoothstep(.12,.2,f1) * (.62 + .5*smoothstep(.34,.16,f1)), e2 = smoothstep(.16,.24,f2) * (.5 + .55*smoothstep(.38,.2,f2));
      col *= mix(vec3(1.), b, e1*(.72 + (fib-.5)*.8));
      col *= mix(vec3(1.), c, e2*(.6 + (mott-.5)*.9));
    } else {
      float wear = .86 + .3*(noise(px*.5 + s) - .5);
      col *= mix(vec3(1.), b, halftone(px, .26, 15., f1*1.05)*wear);
      col *= mix(vec3(1.), c, halftone(px + 4., 1.31, 15., f2*.95)*wear);
    }
  }
  gl_FragColor = vec4(col, 1.);
}`;

let gl: WebGLRenderingContext | null | undefined, glCanvas: HTMLCanvasElement, program: WebGLProgram;

function start() {
  glCanvas = document.createElement('canvas');
  const g = glCanvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
  if (!g) return null;
  const make = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? 'shader'); return s; };
  program = g.createProgram()!;
  g.attachShader(program, make(g.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }'));
  g.attachShader(program, make(g.FRAGMENT_SHADER, FRAG));
  g.linkProgram(program); g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const at = g.getAttribLocation(program, 'p');
  g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
  glCanvas.addEventListener('webglcontextlost', () => { gl = undefined; });
  return g;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const KINDS: Kind[] = ['glow', 'flow', 'paper', 'riso'];

/** Fills a rectangle of a 2D canvas with a scheme's background. */
export function paintBackground(c: CanvasRenderingContext2D, s: Scheme, x: number, y: number, w: number, h: number, seed: number, time = 0, res = 1) {
  if (gl === undefined) { try { gl = start(); } catch { gl = null; } }
  const W = Math.max(1, Math.round(w * res)), H = Math.max(1, Math.round(h * res));
  if (!gl) {
    const g = c.createLinearGradient(x, y, x, y + h);
    (s.kind === 'glow' || s.kind === 'flow' ? [s.colors[3], s.colors[2], s.colors[1], s.colors[0]] : [s.colors[0], s.colors[0]]).forEach((k, i, all) => g.addColorStop(i / (all.length - 1), k));
    c.fillStyle = g; c.fillRect(x, y, w, h);
    return;
  }
  if (glCanvas.width !== W || glCanvas.height !== H) { glCanvas.width = W; glCanvas.height = H; }
  gl.viewport(0, 0, W, H);
  const u = (n: string) => gl!.getUniformLocation(program, n);
  gl.uniform2f(u('res'), W, H); gl.uniform1f(u('t'), time); gl.uniform1f(u('seed'), seed); gl.uniform1f(u('kind'), KINDS.indexOf(s.kind));
  (['a', 'b', 'c', 'd'] as const).forEach((k, i) => gl!.uniform3f(u(k), ...rgb(s.colors[i])));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  c.drawImage(glCanvas, x, y, w, h);
}

// Mini moteur 3D WebGL (sans dépendance) : matrices, maillages, programmes d'ombrage.
// Utilisé par l'arrivée du fondateur et les jeux 3D.

export type Mat4 = Float32Array
export type Vec3 = [number, number, number]

export const m4 = {
  ident(): Mat4 {
    const m = new Float32Array(16)
    m[0] = m[5] = m[10] = m[15] = 1
    return m
  },
  mul(a: Mat4, b: Mat4): Mat4 {
    const o = new Float32Array(16)
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
      }
    }
    return o
  },
  perspective(fovy: number, aspect: number, near: number, far: number): Mat4 {
    const f = 1 / Math.tan(fovy / 2)
    const o = new Float32Array(16)
    o[0] = f / aspect
    o[5] = f
    o[10] = (far + near) / (near - far)
    o[11] = -1
    o[14] = (2 * far * near) / (near - far)
    return o
  },
  lookAt(eye: Vec3, at: Vec3, up: Vec3 = [0, 1, 0]): Mat4 {
    let zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2]
    const zl = Math.hypot(zx, zy, zz) || 1
    zx /= zl; zy /= zl; zz /= zl
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx
    const xl = Math.hypot(xx, xy, xz) || 1
    xx /= xl; xy /= xl; xz /= xl
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx
    const o = new Float32Array(16)
    o[0] = xx; o[1] = yx; o[2] = zx
    o[4] = xy; o[5] = yy; o[6] = zy
    o[8] = xz; o[9] = yz; o[10] = zz
    o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2])
    o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2])
    o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2])
    o[15] = 1
    return o
  },
  translate(x: number, y: number, z: number): Mat4 {
    const m = m4.ident()
    m[12] = x; m[13] = y; m[14] = z
    return m
  },
  scale(x: number, y: number = x, z: number = x): Mat4 {
    const m = m4.ident()
    m[0] = x; m[5] = y; m[10] = z
    return m
  },
  rotX(a: number): Mat4 {
    const m = m4.ident(), c = Math.cos(a), s = Math.sin(a)
    m[5] = c; m[6] = s; m[9] = -s; m[10] = c
    return m
  },
  rotY(a: number): Mat4 {
    const m = m4.ident(), c = Math.cos(a), s = Math.sin(a)
    m[0] = c; m[2] = -s; m[8] = s; m[10] = c
    return m
  },
  rotZ(a: number): Mat4 {
    const m = m4.ident(), c = Math.cos(a), s = Math.sin(a)
    m[0] = c; m[1] = s; m[4] = -s; m[5] = c
    return m
  },
}

// ---------- Construction de maillages ----------
// Chaque sommet : position(3) normale(3) couleur(3) matière(1)   matière : 0 = métal doré, 1 = gemme brillante, 2 = mat, 3 = émissif (néon)
export class MeshBuilder {
  v: number[] = []
  count = 0
  tri(a: Vec3, b: Vec3, c: Vec3, col: Vec3, mat = 0, na?: Vec3, nb?: Vec3, nc?: Vec3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l; ny /= l; nz /= l
    const flat: Vec3 = [nx, ny, nz]
    const push = (p: Vec3, n?: Vec3) => {
      const q = n ?? flat
      this.v.push(p[0], p[1], p[2], q[0], q[1], q[2], col[0], col[1], col[2], mat)
      this.count++
    }
    push(a, na); push(b, nb); push(c, nc)
  }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, col: Vec3, mat = 0, na?: Vec3, nb?: Vec3, nc?: Vec3, nd?: Vec3) {
    this.tri(a, b, c, col, mat, na, nb, nc)
    this.tri(a, c, d, col, mat, na, nc, nd)
  }
  // Octaèdre (gemme)
  gem(cx: number, cy: number, cz: number, r: number, h: number, col: Vec3, mat = 1) {
    const top: Vec3 = [cx, cy + h, cz], bot: Vec3 = [cx, cy - h, cz]
    const ring: Vec3[] = [[cx + r, cy, cz], [cx, cy, cz + r], [cx - r, cy, cz], [cx, cy, cz - r]]
    for (let i = 0; i < 4; i++) {
      const a = ring[i], b = ring[(i + 1) % 4]
      this.tri(top, b, a, col, mat)
      this.tri(bot, a, b, col, mat)
    }
  }
  sphere(cx: number, cy: number, cz: number, r: number, col: Vec3, mat = 0, seg = 10, rings = 7) {
    const P = (i: number, j: number): Vec3 => {
      const th = (i / seg) * Math.PI * 2, ph = (j / rings) * Math.PI
      return [Math.cos(th) * Math.sin(ph), Math.cos(ph), Math.sin(th) * Math.sin(ph)]
    }
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < seg; i++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1)
        const w = (n: Vec3): Vec3 => [cx + n[0] * r, cy + n[1] * r, cz + n[2] * r]
        this.quad(w(a), w(d), w(c), w(b), col, mat, a, d, c, b)
      }
    }
  }
  // Pavé aux couleurs unies, centré (cx,cy,cz), demi-tailles (hx,hy,hz)
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, col: Vec3, mat = 2) {
    const p = (sx: number, sy: number, sz: number): Vec3 => [cx + sx * hx, cy + sy * hy, cz + sz * hz]
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), col, mat)
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), col, mat)
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), col, mat)
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), col, mat)
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), col, mat)
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), col, mat)
  }
  // Cylindre vertical (axe Y), demi-hauteur hy, normales lissées
  cylinder(cx: number, cy: number, cz: number, r: number, hy: number, col: Vec3, mat = 2, seg = 16, caps = true) {
    const P = (i: number, y: number): Vec3 => { const a = (i / seg) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r] }
    const N = (i: number): Vec3 => { const a = (i / seg) * Math.PI * 2; return [Math.cos(a), 0, Math.sin(a)] }
    for (let i = 0; i < seg; i++) {
      this.quad(P(i + 1, -hy), P(i, -hy), P(i, hy), P(i + 1, hy), col, mat, N(i + 1), N(i), N(i), N(i + 1))
      if (caps) {
        this.tri([cx, cy + hy, cz], P(i + 1, hy), P(i, hy), col, mat, [0, 1, 0], [0, 1, 0], [0, 1, 0])
        this.tri([cx, cy - hy, cz], P(i, -hy), P(i + 1, -hy), col, mat, [0, -1, 0], [0, -1, 0], [0, -1, 0])
      }
    }
  }
  // Cône vertical : base en cy-hy, pointe en cy+hy
  cone(cx: number, cy: number, cz: number, r: number, hy: number, col: Vec3, mat = 2, seg = 16, cap = true) {
    const P = (i: number): Vec3 => { const a = (i / seg) * Math.PI * 2; return [cx + Math.cos(a) * r, cy - hy, cz + Math.sin(a) * r] }
    const N = (i: number): Vec3 => {
      const a = (i / seg) * Math.PI * 2, nx = Math.cos(a) * 2 * hy, nz = Math.sin(a) * 2 * hy, ny = r
      const l = Math.hypot(nx, ny, nz) || 1
      return [nx / l, ny / l, nz / l]
    }
    const apex: Vec3 = [cx, cy + hy, cz]
    for (let i = 0; i < seg; i++) {
      const nm = N(i + 0.5 as number)
      this.tri(apex, P(i + 1), P(i), col, mat, nm, N(i + 1), N(i))
      if (cap) this.tri([cx, cy - hy, cz], P(i), P(i + 1), col, mat, [0, -1, 0], [0, -1, 0], [0, -1, 0])
    }
  }
  // Tore de rayon R, section r ; axis = normale du plan de l'anneau
  torus(cx: number, cy: number, cz: number, R: number, r: number, col: Vec3, mat = 2, seg = 24, tube = 10, axis: 'x' | 'y' | 'z' = 'z') {
    const map = (x: number, y: number, z: number): Vec3 => (axis === 'z' ? [x, y, z] : axis === 'y' ? [x, z, y] : [z, x, y])
    const P = (i: number, j: number): [Vec3, Vec3] => {
      const u = (i / seg) * Math.PI * 2, v = (j / tube) * Math.PI * 2
      const nx = Math.cos(v) * Math.cos(u), ny = Math.cos(v) * Math.sin(u), nz = Math.sin(v)
      const n = map(nx, ny, nz)
      const q = map(Math.cos(u) * R + nx * r, Math.sin(u) * R + ny * r, nz * r)
      return [[cx + q[0], cy + q[1], cz + q[2]], n]
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < tube; j++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1)
        this.quad(a[0], b[0], c[0], d[0], col, mat, a[1], b[1], c[1], d[1])
      }
    }
  }
  // Plan horizontal (normale +Y), demi-tailles hx, hz
  plane(cx: number, cy: number, cz: number, hx: number, hz: number, col: Vec3, mat = 2) {
    const up: Vec3 = [0, 1, 0]
    this.quad([cx - hx, cy, cz + hz], [cx + hx, cy, cz + hz], [cx + hx, cy, cz - hz], [cx - hx, cy, cz - hz], col, mat, up, up, up, up)
  }
  // Ajoute les sommets d'un autre maillage transformés par une matrice (échelle uniforme conseillée)
  addMesh(src: MeshBuilder, m: Mat4) {
    const s = src.v
    for (let i = 0; i < s.length; i += 10) {
      const x = s[i], y = s[i + 1], z = s[i + 2], nx = s[i + 3], ny = s[i + 4], nz = s[i + 5]
      let tx = m[0] * nx + m[4] * ny + m[8] * nz, ty = m[1] * nx + m[5] * ny + m[9] * nz, tz = m[2] * nx + m[6] * ny + m[10] * nz
      const l = Math.hypot(tx, ty, tz) || 1
      tx /= l; ty /= l; tz /= l
      this.v.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], tx, ty, tz, s[i + 6], s[i + 7], s[i + 8], s[i + 9])
      this.count++
    }
  }
}

const LIT_VS = `
attribute vec3 a_pos; attribute vec3 a_nrm; attribute vec3 a_col; attribute float a_mat;
uniform mat4 u_vp; uniform mat4 u_model; uniform vec3 u_eye;
varying vec3 v_n; varying vec3 v_col; varying float v_mat; varying vec3 v_world; varying float v_w;
void main(){
  vec4 w = u_model * vec4(a_pos,1.0);
  v_world = w.xyz;
  v_n = mat3(u_model) * a_nrm;
  v_col = a_col; v_mat = a_mat;
  vec4 p = u_vp * w; v_w = p.w;
  gl_Position = p;
}`
const LIT_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 v_n; varying vec3 v_col; varying float v_mat; varying vec3 v_world; varying float v_w;
uniform vec3 u_eye; uniform vec3 u_light; uniform float u_time; uniform float u_fog; uniform float u_alpha;
uniform vec3 u_tint; uniform vec3 u_add; uniform vec3 u_fogc;
void main(){
  vec3 N = normalize(v_n); vec3 V = normalize(u_eye - v_world); vec3 L = normalize(u_light);
  float dif = max(dot(N,L),0.0);
  vec3 H = normalize(L+V);
  float spec = pow(max(dot(N,H),0.0), v_mat < 1.5 ? 70.0 : 20.0);
  vec3 R = reflect(-V,N);
  float fres = pow(1.0 - max(dot(N,V),0.0), 3.0);
  vec3 col;
  if (v_mat < 0.5) {
    float e = pow(0.5 + 0.5*R.y, 2.0);
    vec3 env = mix(vec3(0.28,0.16,0.02), vec3(1.0,0.93,0.62), e);
    float sweep = pow(max(sin(R.x*3.0 + R.z*2.0 + u_time*2.2),0.0), 8.0) * 0.45;
    col = v_col * (0.25 + 0.55*dif) * 0.9 + env*0.42 + vec3(1.0,0.95,0.8)*spec*0.9 + vec3(1.0,0.9,0.5)*sweep + fres*vec3(1.0,0.85,0.4)*0.35;
  } else if (v_mat < 1.5) {
    float e = pow(0.5 + 0.5*R.y, 1.5);
    col = v_col*(0.45 + 0.8*dif) + vec3(1.0)*spec*1.2 + v_col*e*0.5 + fres*v_col*0.9 + 0.12*sin(u_time*4.0 + v_world.x*3.0)*v_col;
  } else if (v_mat > 2.5) {
    col = v_col*1.15 + fres*v_col*0.4;
  } else {
    col = v_col*(0.35 + 0.75*dif) + vec3(1.0)*spec*0.15 + fres*vec3(0.3,0.5,1.0)*0.15;
  }
  float fog = clamp(1.0 - v_w / u_fog, 0.0, 1.0);
  col = col*u_tint + u_add;
  gl_FragColor = vec4(mix(u_fogc, col, fog), u_alpha);
}`

const FLAT_VS = `
attribute vec3 a_pos; uniform mat4 u_mvp; varying float v_w;
void main(){ vec4 p = u_mvp * vec4(a_pos,1.0); v_w = p.w; gl_Position = p; }`
const FLAT_FS = `
precision mediump float; varying float v_w; uniform vec4 u_color; uniform float u_fog;
void main(){ float f = clamp(1.0 - v_w/u_fog, 0.0, 1.0); gl_FragColor = vec4(u_color.rgb * u_color.a * f, u_color.a * f); }`

const PT_VS = `
attribute vec3 a_pos; attribute vec4 a_col; uniform mat4 u_vp; uniform float u_size; varying vec4 v_col;
void main(){ vec4 p = u_vp * vec4(a_pos,1.0); gl_Position = p; gl_PointSize = max(1.0, u_size * a_col.a / max(p.w,0.1)); v_col = a_col; }`
const PT_FS = `
precision mediump float; varying vec4 v_col;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d)*2.0; if (r>1.0) discard; float a = pow(1.0-r, 1.6); gl_FragColor = vec4(v_col.rgb * a, a); }`

function compile(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram | null {
  const mk = (type: number, src: string) => {
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
  }
  const v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs)
  if (!v || !f) return null
  const p = gl.createProgram()
  if (!p) return null
  gl.attachShader(p, v)
  gl.attachShader(p, f)
  gl.linkProgram(p)
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null
}

export type GpuMesh = { buf: WebGLBuffer; count: number }
// Options d'ombrage facultatives : teinte (multiplie), ajout (additif), couleur du brouillard
export type LitFx = { tint?: Vec3; add?: Vec3; fogc?: Vec3 }
const FX_TINT: Vec3 = [1, 1, 1], FX_ADD: Vec3 = [0, 0, 0], FX_FOGC: Vec3 = [0, 0, 0]
export type Renderer = {
  gl: WebGLRenderingContext
  mesh: (b: MeshBuilder) => GpuMesh
  lines: (pts: number[]) => GpuMesh
  clear: (r: number, g: number, b: number, a: number) => void
  resize: () => void
  drawLit: (m: GpuMesh, vp: Mat4, model: Mat4, eye: Vec3, light: Vec3, time: number, fog?: number, alpha?: number, fx?: LitFx) => void
  drawFlat: (m: GpuMesh, mvp: Mat4, color: [number, number, number, number], mode: 'lines' | 'tris', fog?: number) => void
  drawPoints: (data: Float32Array, n: number, vp: Mat4, size: number) => void
  dispose: () => void
}

// Crée un moteur sur un canvas ; renvoie null si WebGL n'est pas disponible.
export function createRenderer(canvas: HTMLCanvasElement): Renderer | null {
  let gl: WebGLRenderingContext | null = null
  try { gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }) as WebGLRenderingContext | null } catch { gl = null }
  if (!gl) return null
  const g = gl
  const lit = compile(g, LIT_VS, LIT_FS), flat = compile(g, FLAT_VS, FLAT_FS), pts = compile(g, PT_VS, PT_FS)
  if (!lit || !flat || !pts) return null
  const ptBuf = g.createBuffer()
  const owned: WebGLBuffer[] = []
  // caches d'emplacements (évite les getUniformLocation à chaque dessin)
  const uc = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  const ac = new Map<WebGLProgram, Map<string, number>>()
  const uni = (p: WebGLProgram, n: string) => {
    let m = uc.get(p)
    if (!m) { m = new Map(); uc.set(p, m) }
    let l = m.get(n)
    if (l === undefined) { l = g.getUniformLocation(p, n); m.set(n, l) }
    return l
  }
  const attr = (p: WebGLProgram, n: string) => {
    let m = ac.get(p)
    if (!m) { m = new Map(); ac.set(p, m) }
    let l = m.get(n)
    if (l === undefined) { l = g.getAttribLocation(p, n); m.set(n, l) }
    return l
  }
  const FS = 4
  const res: Renderer = {
    gl: g,
    mesh(b) {
      const buf = g.createBuffer() as WebGLBuffer
      g.bindBuffer(g.ARRAY_BUFFER, buf)
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(b.v), g.STATIC_DRAW)
      owned.push(buf)
      return { buf, count: b.count }
    },
    lines(p) {
      const buf = g.createBuffer() as WebGLBuffer
      g.bindBuffer(g.ARRAY_BUFFER, buf)
      g.bufferData(g.ARRAY_BUFFER, new Float32Array(p), g.STATIC_DRAW)
      owned.push(buf)
      return { buf, count: p.length / 3 }
    },
    clear(r, gg, b, a) {
      g.clearColor(r, gg, b, a)
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr)), h = Math.max(1, Math.floor(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
      g.viewport(0, 0, canvas.width, canvas.height)
    },
    drawLit(m, vp, model, eye, light, time, fog = 60, alpha = 1, fx) {
      g.useProgram(lit)
      g.enable(g.DEPTH_TEST)
      g.disable(g.BLEND)
      g.bindBuffer(g.ARRAY_BUFFER, m.buf)
      const stride = 10 * FS
      const at = (name: string, size: number, off: number) => {
        const l = attr(lit, name)
        if (l < 0) return
        g.enableVertexAttribArray(l)
        g.vertexAttribPointer(l, size, g.FLOAT, false, stride, off * FS)
      }
      at('a_pos', 3, 0); at('a_nrm', 3, 3); at('a_col', 3, 6); at('a_mat', 1, 9)
      g.uniformMatrix4fv(uni(lit, 'u_vp'), false, vp)
      g.uniformMatrix4fv(uni(lit, 'u_model'), false, model)
      g.uniform3fv(uni(lit, 'u_eye'), eye)
      g.uniform3fv(uni(lit, 'u_light'), light)
      g.uniform1f(uni(lit, 'u_time'), time)
      g.uniform1f(uni(lit, 'u_fog'), fog)
      g.uniform1f(uni(lit, 'u_alpha'), alpha)
      g.uniform3fv(uni(lit, 'u_tint'), fx?.tint ?? FX_TINT)
      g.uniform3fv(uni(lit, 'u_add'), fx?.add ?? FX_ADD)
      g.uniform3fv(uni(lit, 'u_fogc'), fx?.fogc ?? FX_FOGC)
      g.drawArrays(g.TRIANGLES, 0, m.count)
    },
    drawFlat(m, mvp, color, mode, fog = 60) {
      g.useProgram(flat)
      g.enable(g.BLEND)
      g.blendFunc(g.ONE, g.ONE)
      g.depthMask(false)
      g.bindBuffer(g.ARRAY_BUFFER, m.buf)
      const l = g.getAttribLocation(flat, 'a_pos')
      g.enableVertexAttribArray(l)
      g.vertexAttribPointer(l, 3, g.FLOAT, false, 0, 0)
      g.uniformMatrix4fv(g.getUniformLocation(flat, 'u_mvp'), false, mvp)
      g.uniform4fv(g.getUniformLocation(flat, 'u_color'), color)
      g.uniform1f(g.getUniformLocation(flat, 'u_fog'), fog)
      g.drawArrays(mode === 'lines' ? g.LINES : g.TRIANGLES, 0, m.count)
      g.depthMask(true)
    },
    drawPoints(data, n, vp, size) {
      if (n <= 0) return
      g.useProgram(pts)
      g.enable(g.BLEND)
      g.blendFunc(g.ONE, g.ONE)
      g.depthMask(false)
      g.bindBuffer(g.ARRAY_BUFFER, ptBuf)
      g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW)
      const stride = 7 * FS
      const a = g.getAttribLocation(pts, 'a_pos'), c = g.getAttribLocation(pts, 'a_col')
      g.enableVertexAttribArray(a)
      g.vertexAttribPointer(a, 3, g.FLOAT, false, stride, 0)
      g.enableVertexAttribArray(c)
      g.vertexAttribPointer(c, 4, g.FLOAT, false, stride, 3 * FS)
      g.uniformMatrix4fv(g.getUniformLocation(pts, 'u_vp'), false, vp)
      g.uniform1f(g.getUniformLocation(pts, 'u_size'), size)
      g.drawArrays(g.POINTS, 0, n)
      g.depthMask(true)
    },
    dispose() {
      for (const b of owned) g.deleteBuffer(b)
      if (ptBuf) g.deleteBuffer(ptBuf)
      g.deleteProgram(lit); g.deleteProgram(flat); g.deleteProgram(pts)
    },
  }
  return res
}

import { panoramaPath } from "./imagePaths.js";

function preferredWidth(maxSize) {
  if (maxSize < 4096) return 1536;
  if (
    maxSize < 8192 ||
    matchMedia("(pointer:coarse)").matches ||
    navigator.connection?.saveData
  )
    return 4096;
  return 8192;
}

async function fetchImage(file, signal, priority) {
  const response = await fetch(file, { signal, priority });
  if (!response.ok) throw new Error("Kunde inte läsa " + file);
  return response.blob();
}

export function createPanorama(canvas, refresh) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  const flat = gl ? null : canvas.getContext("2d");
  let maxSize = 4096,
    program,
    uniforms;
  if (gl) {
    maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const vertex = `#version 300 es
   out vec2 pos;
   void main(){
    pos=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
    gl_Position=vec4(pos,0.,1.);
   }`;
    const fragment = `#version 300 es
   precision highp float;
   in vec2 pos;
   uniform sampler2D photo;
   uniform mat3 view;
   uniform vec4 uv;
   uniform vec2 size;
   uniform float opacity;
   out vec4 color;
   void main(){
    vec3 n=normalize(view*vec3(pos*size,1.));
    vec2 sc=normalize(n.xy+vec2(.0000001));
    float u=atan(n.x,n.y)/6.283185307+uv.x+(sc.y*uv.y-sc.x*uv.z)*n.z/max(.08,length(n.xy));
    float v=acos(clamp(n.z,-1.,1.))/3.141592654+2.*(dot(sc,uv.yz)+uv.w);
    vec2 st=vec2(u,v);
    vec2 dx=dFdx(st),dy=dFdy(st);
    dx.x-=round(dx.x);
    dy.x-=round(dy.x);
    color=vec4(textureGrad(photo,st,dx,dy).rgb,opacity);
   }`;
    program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    uniforms = Object.fromEntries(
      ["view", "uv", "size", "opacity"].map((n) => [
        n,
        gl.getUniformLocation(program, n),
      ]),
    );
  }
  let current,
    previous,
    start = 0,
    request = 0,
    controller,
    preview;
  function free(o) {
    if (!o) return;
    if (gl) gl.deleteTexture(o.texture);
    else o.img.close();
  }
  // Keep only the compressed preview. Decode it if the visitor takes this exit.
  function preload(scene) {
    const connection = navigator.connection;
    if (
      connection?.saveData ||
      ["slow-2g", "2g"].includes(connection?.effectiveType)
    )
      return;
    const pending = new AbortController();
    const file = panoramaPath(scene.id, 1536);
    preview = {
      scene,
      controller: pending,
      bytes: fetchImage(file, pending.signal, "low").catch(() => null),
    };
  }
  async function load(scene, ready, failed) {
    const token = ++request;
    controller?.abort();
    const cached = preview?.scene === scene ? preview : null;
    if (!cached) preview?.controller.abort();
    preview = null;
    controller = cached?.controller ?? new AbortController();
    const { signal } = controller;
    const quality = preferredWidth(maxSize);
    async function level(width, pending) {
      const file = panoramaPath(scene.id, width);
      const cachedBytes = pending && (await pending);
      const bytes = cachedBytes ?? (await fetchImage(file, signal, "high"));
      if (token !== request) return;
      const img = await createImageBitmap(bytes);
      if (token !== request) {
        img.close();
        return;
      }
      const item = { scene, img };
      if (gl) {
        const t = (item.texture = gl.createTexture());
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          img,
        );
        img.close();
        gl.generateMipmap(gl.TEXTURE_2D);
        if (gl.getError() !== gl.NO_ERROR) {
          free(item);
          throw new Error("Kunde inte visa bilden i full upplösning.");
        }
      }
      if (current?.scene === scene) free(current);
      else {
        free(previous);
        previous = current;
        start = performance.now();
      }
      current = item;
      ready();
      refresh();
    }
    try {
      await level(1536, cached?.bytes);
      if (quality !== 1536 && token === request) {
        try {
          await level(quality);
        } catch (e) {
          if (token === request && quality === 8192) await level(4096);
          else throw e;
        }
      }
    } catch (e) {
      if (token === request) failed(e.message, current?.scene === scene);
    }
  }
  function paint(o, yaw, pitch, scale, alpha) {
    const { uv } = o.scene;
    if (gl) {
      const a = Math.sin(yaw),
        b = Math.cos(yaw),
        c = Math.sin(pitch),
        d = Math.cos(pitch);
      gl.uniformMatrix3fv(uniforms.view, false, [
        b,
        -a,
        0,
        -c * a,
        -c * b,
        d,
        d * a,
        d * b,
        c,
      ]);
      gl.uniform4fv(uniforms.uv, uv);
      gl.uniform2f(
        uniforms.size,
        scale,
        (scale * canvas.height) / canvas.width,
      );
      gl.uniform1f(uniforms.opacity, alpha);
      gl.bindTexture(gl.TEXTURE_2D, o.texture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      const width = (canvas.width * Math.PI) / Math.atan(scale);
      const left =
        canvas.width / 2 -
        ((((yaw / (2 * Math.PI) + uv[0]) % 1) + 1) % 1) * width;
      flat.globalAlpha = alpha;
      for (let i = -1; i <= 1; i++)
        flat.drawImage(
          o.img,
          left + width * i,
          canvas.height / 2 - width * (0.25 - pitch / (2 * Math.PI)),
          width,
          width / 2,
        );
    }
  }
  function draw(view) {
    if (!current) return;
    const ratio = Math.min(
      2,
      devicePixelRatio,
      3400 / innerWidth,
      2200 / innerHeight,
    );
    const w = Math.round(innerWidth * ratio),
      h = Math.round(innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl?.viewport(0, 0, w, h);
    let t = 1;
    if (previous) {
      t = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 1
        : Math.min(1, (performance.now() - start) / 270);
      if (t < 1) {
        const before = previous.last || view;
        paint(previous, before.yaw, before.pitch, before.scale, 1);
        refresh();
      } else {
        free(previous);
        previous = null;
      }
    }
    current.last = view;
    paint(current, view.yaw, view.pitch, view.scale, t * t * (3 - 2 * t));
  }
  return { load, draw, preload };
}

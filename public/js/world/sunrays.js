// Sun rays: when you look toward the sun and something stands in front of it (branches, a tower,
// a ridge), shafts of light fan out between the shadows.
//
// How: after the world is drawn, the picture is copied; the brightest part of the sky around the
// sun is kept (small, a quarter of the size), smeared outward from the sun, and laid back over the
// picture. Three small draws, and none at all when the sun is behind you, down, or the setting is 0.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const shader = (uniforms, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });

export function createSunRays(renderer) {
  let steps = 0, frame = null, small = null, rays = null;
  const size = new THREE.Vector2(), sunAt = new THREE.Vector3(), fwd = new THREE.Vector3(), zero = new THREE.Vector2();
  const sun = { value: new THREE.Vector2() }, aspect = { value: 1 };
  // keep what is bright and close to the sun
  const keep = shader({ map: { value: null }, sun, aspect }, `
    uniform sampler2D map; uniform vec2 sun; uniform float aspect; varying vec2 vUv;
    void main() {
      float l = dot(texture2D(map, vUv).rgb, vec3(0.299, 0.587, 0.114));
      vec2 d = (vUv - sun) * vec2(aspect, 1.0);
      gl_FragColor = vec4(vec3(smoothstep(0.85, 1.0, l) * pow(smoothstep(0.22, 0.0, length(d)), 2.0)), 1.0);
    }`);
  // smear it outward from the sun
  const smear = shader({ map: { value: null }, sun }, `
    uniform sampler2D map; uniform vec2 sun; varying vec2 vUv;
    void main() {
      vec2 hop = (sun - vUv) * (0.95 / float(STEPS));
      // (each dot starts a different part of a step along, which hides the steps)
      vec2 uv = vUv + hop * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float sum = 0.0, w = 1.0;
      for (int i = 0; i < STEPS; i++) { sum += texture2D(map, uv).r * w; w *= DECAY; uv += hop; }
      // (a sliver of sun between two branches still throws a clear ray)
      gl_FragColor = vec4(vec3(min(1.0, sum * 6.0 * (1.0 - DECAY) / (1.0 - pow(DECAY, float(STEPS))))), 1.0);
    }`);
  // lay the rays over the picture
  const lay = shader({ map: { value: null }, tint: { value: new THREE.Color() } }, `
    uniform sampler2D map; uniform vec3 tint; varying vec2 vUv;
    void main() { gl_FragColor = vec4(tint * texture2D(map, vUv).r, 1.0); }`, { blending: THREE.AdditiveBlending, transparent: true });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), keep);
  quad.frustumCulled = false;
  const cam = new THREE.Camera();
  const TINT = new THREE.Color(1.0, 0.82, 0.55);

  function free() { frame?.dispose(); small?.dispose(); rays?.dispose(); frame = small = rays = null; }
  function fit() {
    renderer.getDrawingBufferSize(size);
    if (frame && frame.image.width === size.x && frame.image.height === size.y) return;
    free();
    frame = new THREE.FramebufferTexture(size.x, size.y);
    frame.minFilter = frame.magFilter = THREE.LinearFilter;
    const w = Math.max(1, size.x >> 2), h = Math.max(1, size.y >> 2), o = { depthBuffer: false };
    small = new THREE.WebGLRenderTarget(w, h, o);
    rays = new THREE.WebGLRenderTarget(w, h, o);
  }
  const pass = (mat, map, target) => { mat.uniforms.map.value = map; quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); };

  return {
    setSteps(n) {
      if (n === steps) return;
      steps = n;
      if (!n) return free();
      smear.defines = { STEPS: n, DECAY: (0.3 ** (1 / n)).toFixed(4) }; // (the far end of a ray is 30% as bright)
      smear.needsUpdate = true;
    },
    // call right after the world is drawn; `strength` 0 to 1
    draw(camera, sunDir, strength) {
      if (!steps || strength <= 0.01) return;
      const facing = camera.getWorldDirection(fwd).dot(sunDir);
      if (facing < 0.25) return; // the sun is beside or behind you
      sunAt.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
      sun.value.set(sunAt.x * 0.5 + 0.5, sunAt.y * 0.5 + 0.5);
      fit();
      aspect.value = size.x / size.y;
      renderer.copyFramebufferToTexture(zero, frame);
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      pass(keep, frame, small);
      pass(smear, small.texture, rays);
      lay.uniforms.tint.value.copy(TINT).multiplyScalar(strength * 0.5 * THREE.MathUtils.smoothstep(facing, 0.25, 0.6));
      pass(lay, rays.texture, null);
      renderer.autoClear = auto;
    },
    dispose() { free(); keep.dispose(); smear.dispose(); lay.dispose(); quad.geometry.dispose(); },
  };
}

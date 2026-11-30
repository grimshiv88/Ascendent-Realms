// Flat things lying on other flat things (a street on the ground, a garden path on the castle's
// stone, a carpet on a floor, a puddle on a road) must never flicker into each other.
//
// Why they did: the world draws with a logarithmic depth buffer (world.js), and three.js then works
// out each pixel's depth in the fragment shader from a value spread across the triangle. Across a
// long thin triangle (a 40 m strip of gravel is two of them) that value drifts by more than the
// few millimetres a path is lifted, so the ground underneath poked through in jagged bands that
// crawled as the camera moved. polygonOffset, the usual cure, does nothing here: it moves the depth
// the shader then overwrites.
//
// The cure, for every material: a layer (DEPTH_LAYER, 1 and up) pulls its pixels towards the camera
// by half a pixel's worth of depth slope plus a sliver, per layer. That is polygonOffset done where
// the log depth is written, so it scales with distance and viewing angle and costs one subtraction.
// A higher layer always wins over a lower one, and any layer over the bare ground (layer 0).
// Keep laying overlays a few millimetres higher too (LAYER_LIFT in houses.js): close up the real
// height decides, far off the layer does, and both agree.
import * as THREE from 'three';

THREE.ShaderChunk.logdepthbuf_fragment = `#if defined( USE_LOGDEPTHBUF ) && defined( USE_LOGDEPTHBUF_EXT )
	float logDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
	#if defined( DEPTH_LAYER ) && __VERSION__ >= 300
		logDepth -= float( DEPTH_LAYER ) * ( 0.5 * max( abs( dFdx( logDepth ) ), abs( dFdy( logDepth ) ) ) + 1e-6 );
	#endif
	gl_FragDepthEXT = logDepth;
#endif`;

// Mark this material itself as drawn on layer `layer` (for a material used only by flat overlays)
export function setLayer(m, layer) {
  if (!layer) return m;
  m.defines = { ...(m.defines || {}), DEPTH_LAYER: layer.toFixed(1) };
  m.userData.depthLayer = layer;
  m.needsUpdate = true;
  return m;
}

// A copy of a shared material drawn on layer `layer` (one copy per material and layer)
const copies = new WeakMap();
export function onLayer(m, layer = 1) {
  if (!layer) return m;
  let byLayer = copies.get(m);
  if (!byLayer) copies.set(m, (byLayer = new Map()));
  if (!byLayer.has(layer)) byLayer.set(layer, setLayer(m.clone(), layer));
  return byLayer.get(layer);
}

// A flat w × d rectangle lying on y = 0, cut into squares of at most `cell` metres: long thin
// triangles are what let the ground show through, so no flat overlay should be one big quad.
export function flatPlane(w, d, cell = 4) {
  return new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / cell)), Math.max(1, Math.ceil(d / cell))).rotateX(-Math.PI / 2);
}
// A flat disc of radius r lying on y = 0, in rings (a plain CircleGeometry is a fan of slivers
// from the middle out to the rim)
export function flatDisc(r, segments = 32, cell = 4) {
  return new THREE.RingGeometry(0, r, segments, Math.max(1, Math.ceil(r / cell))).rotateX(-Math.PI / 2);
}

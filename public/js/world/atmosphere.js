// The air: every fogged thing in the world shares one haze. It glows toward the sun (or the moon),
// and a low mist lies on the ground, thickest at dawn and thinning as you climb above it.
//
// Three's own fog is one flat colour, so its fog code is swapped here (once, before anything is
// drawn) for one that also knows where the sun is and how high each bit of land stands. The numbers
// live in AIR, which every built-in material reads by reference: setting them costs nothing.
import * as THREE from 'three';

export const AIR = {
  sun: new THREE.Vector3(),  // the way to the sun (or moon), as the camera sees it
  up: new THREE.Vector3(),   // straight up, as the camera sees it
  glow: new THREE.Color(0),  // the colour added to the haze toward the sun
  mist: 0,                   // how thick the low mist is at the camera's own height (per metre)
  fall: 0,                   // how fast the mist thins with height (per metre)
};
// (the same glow, for the sky to paint along the horizon: see sky.js)
export const GLOW_POWER = 8;

for (const lib of Object.values(THREE.ShaderLib)) if (lib.uniforms.fogColor) lib.uniforms.air = { value: AIR };

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogPos;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogPos = mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogPos;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    struct Air { vec3 sun; vec3 up; vec3 glow; float mist; float fall; };
    uniform Air air;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogDist = length( vFogPos );
  #ifdef FOG_EXP2
    vec3 fogRay = vFogPos / max( fogDist, 1e-4 );
    float fogThick = fogDensity * fogDensity * fogDist * fogDist;
    // the low mist, added up along the line of sight (thinner the higher the line climbs)
    float fogClimb = clamp( dot( fogRay, air.up ) * air.fall * fogDist, -40.0, 40.0 );
    fogThick += air.mist * fogDist * ( abs( fogClimb ) < 1e-3 ? 1.0 : ( 1.0 - exp( - fogClimb ) ) / fogClimb );
    float fogFactor = 1.0 - exp( - fogThick );
    vec3 fogTint = fogColor + air.glow * pow( max( dot( fogRay, air.sun ), 0.0 ), ${GLOW_POWER.toFixed(1)} );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, fogDist );
    vec3 fogTint = fogColor;
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
#endif`;

const FALL = 1 / 30; // the mist is a third as thick 33 m above the ground
const v = new THREE.Vector3();
// Call once a frame, outdoors. `light` is the way to the sun or moon, `ground` the height the mist lies on.
export function setAir(camera, light, glow, mist, ground) {
  AIR.sun.copy(light).transformDirection(camera.matrixWorldInverse);
  AIR.up.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
  AIR.glow.copy(glow);
  AIR.fall = FALL;
  AIR.mist = mist * Math.exp(-Math.max(0, camera.getWorldPosition(v).y - ground) * FALL);
}
// Indoors and underground the air is plain: no sun in it, no mist
export function stillAir() { AIR.glow.setRGB(0, 0, 0); AIR.mist = 0; }

// Your character as the game draws it, turning slowly; drag to turn it yourself. The game's own
// body and gear code does the drawing, so it is loaded only when a page shows a figure.
export async function figure(el, looks) {
  const [THREE, { makeStage }, { buildCharacter, animateCharacter }, { wearGear }, { ITEMS }] = await Promise.all([
    import('three'), import('../../../js/characters/stage.js'), import('../../../js/characters/model.js'),
    import('../../../js/characters/gear.js'), import('../../../js/data/items.mjs'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Your character. Drag to turn it.');
  el.replaceChildren(canvas);
  const { renderer, scene, camera, resize, floor } = makeStage(canvas);
  scene.remove(floor);
  const model = buildCharacter({ race: looks.race, form: looks.form, stage: looks.stage || 0, look: looks.look || {}, age: looks.age });
  const worn = {};
  for (const [slot, g] of Object.entries(looks.gear || {})) if (ITEMS[g.id]) worn[slot] = { ...ITEMS[g.id], plus: g.plus || 0, inl: g.inl || null };
  wearGear(model, worn);
  scene.add(model);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const tall = Math.max(size.y, 0.3), reach = Math.max(tall, size.x * 0.8, size.z * 0.8);
  camera.position.set(0, tall * 0.6, reach * 2.2 + 0.4);
  camera.lookAt(0, tall * 0.5, 0);
  resize();

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let turn = 0.4, dragX = null, held = false;
  canvas.addEventListener('pointerdown', (e) => { dragX = e.clientX; held = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (dragX === null) return; turn += (e.clientX - dragX) * 0.012; dragX = e.clientX; });
  canvas.addEventListener('pointerup', () => { dragX = null; });
  const draw = (ms) => {
    if (!held && !still) turn = 0.4 + ms / 3200;
    model.rotation.y = turn;
    animateCharacter(model, still ? 0 : ms / 1000, 0);
    renderer.render(scene, camera);
  };
  // drawn only while it is on screen and the page is in front
  const seen = new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? draw : null));
  seen.observe(canvas);
  window.addEventListener('resize', resize);
  return () => { seen.disconnect(); window.removeEventListener('resize', resize); renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss(); };
}

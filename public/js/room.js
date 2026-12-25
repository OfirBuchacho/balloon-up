/* A map built and baked in Blender (three.js r128). The lightmap holds the soft sky light and the
   bounced sun. The sun itself is a real light, so everything in the room casts a crisp shadow.
   Meshes inside the file: Shell (floor, walls, ceiling), Room (everything solid), RoomExtra
   (the clutter of Free Play and 2 vs 2, may be missing) and RoomGlow (unlit: sky, screens, bulbs, may be missing). */
const ROOM_LIGHT = {                                                    // what a map gets if its file doesn't say otherwise
  lightMapIntensity: 1.4,
  sun:  { color: 0xffe9c8, intensity: 0.80, dir: [-6, 19, 12] },
  hemi: { sky: 0xf8ece4, ground: 0xcfb5a2, intensity: 1.0 },            // lights the players and the balloon only
  hand: [0xfff0dc, 0xc98850, 0.78],                                     // the same for the first-person hands
  background: 0xf2c48d,
  fog: [22, 62],
  preview: { pos: [12.4, 9.0, 7.6], look: [-2.6, 0.6, -3.4], fov: 58 }  // camera of the loading screen
};
function dressRoom(gltf, lightTexture) {
  const get = n => gltf.scene.getObjectByName(n) || null;
  const shell = get('Shell'), room = get('Room'), extra = get('RoomExtra'), glow = get('RoomGlow');
  const light = Object.assign({}, ROOM_LIGHT, gltf.scene.userData.light);
  lightTexture.encoding = THREE.sRGBEncoding;
  lightTexture.flipY = false;
  lightTexture.generateMipmaps = false;                                 // islands must not bleed into each other
  lightTexture.minFilter = lightTexture.magFilter = THREE.LinearFilter;
  lightTexture.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0,
    lightMap: lightTexture, lightMapIntensity: light.lightMapIntensity
  });
  mat.shadowSide = THREE.FrontSide;                                     // hidden faces were removed, so the lit side casts
  mat.onBeforeCompile = s => {                                          // ambient and hemisphere lights are for the moving things only
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>',
      '#include <lights_fragment_begin>\n#if defined( RE_IndirectDiffuse )\n  irradiance = vec3( 0.0 );\n#endif');
  };
  for (const m of [shell, room, extra]) {
    if (!m) continue;
    const g = m.geometry;
    g.setAttribute('uv2', g.attributes.uv);
    if (!g.attributes.normal) g.computeVertexNormals();
    m.material = mat;
    m.receiveShadow = true;
    m.castShadow = m !== shell;
    m.matrixAutoUpdate = false; m.updateMatrix();
  }
  if (glow) glow.material.fog = false;
  return { shell, room, extra, glow, light };
}

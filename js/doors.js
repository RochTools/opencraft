/* Hinged objects: doors, gates, fences, windows. Decodes js/data/doors.js + objects.js, builds meshes, renders bag icons.
   A def has parts (static, or attached to a leaf that swings about a pivot) and leaves = [{px, pz, ang}]. */
window.DoorKit = (function () {
  const T = .15, defs = window.DOOR_DEFS || [], built = [], texCache = [];
  const buf = s => { const r = atob(s), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a.buffer; };
  const leavesOf = d => d.leaves || [{ px: -.5 + T, pz: d.hz === undefined ? .5 : d.hz, ang: Math.PI / 2 }]; /* old doors: one hinge on the left edge */
  return {
    load(THREE, done) {
      let left = 0; const fin = () => { if (--left === 0) done(); };
      const mk = src => { const t = new THREE.Texture(); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; left++; const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; fin(); }; im.onerror = fin; im.src = src; return t; };
      const shared = (window.DOOR_TEXS || []).map(mk), mats = {};
      defs.forEach((d, di) => {
        const own = (d.tex || []).map(mk);
        built[di] = d.parts.map(p => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf(p.p)), 3));
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf(p.u)), 2));
          g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf(p.i)), 1));
          const tex = p.tx !== undefined ? (p.tx >= 0 ? shared[p.tx] : null) : own[p.t], a = p.a === undefined ? 1 : p.a, c = p.c || [255, 255, 255], key = (p.tx !== undefined ? 's' + p.tx : 'o' + di + '_' + p.t) + '|' + c + '|' + a;
          const mat = mats[key] || (mats[key] = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255), transparent: a < 1, opacity: a, depthWrite: a >= 1, alphaTest: a < 1 ? 0 : .1, side: THREE.DoubleSide }));
          return { g, mat, leaf: p.g === undefined ? 0 : p.g };
        });
      });
      if (!left) done();
    },
    /* one object in a cell centred on (0,0,0), front (+z) towards the viewer when dir = 0 */
    make(THREE, type) {
      const root = new THREE.Group(), leaves = leavesOf(defs[type]).map(l => { const g = new THREE.Group(); g.position.set(l.px, 0, l.pz); root.add(g); return { g, ang: l.ang }; });
      built[type].forEach(p => { const m = new THREE.Mesh(p.g, p.mat); if (p.mat.transparent) m.renderOrder = 2; (p.leaf >= 0 ? leaves[p.leaf].g : root).add(m); });
      return { root, leaves };
    },
    icon(THREE, renderer, type) {
      const d = defs[type], dbl = d.partner !== undefined && d.pside > 0, tall = d.kind === 'door', w = dbl ? 80 : tall ? 40 : 64, h = dbl ? 80 : tall ? 80 : 64;
      const cam = dbl ? new THREE.OrthographicCamera(-.5, 1.5, 2, 0, .1, 10) : tall ? new THREE.OrthographicCamera(-.5, .5, 2, 0, .1, 10) : new THREE.OrthographicCamera(-.55, .55, 1.05, -.05, .1, 10);
      const rt = new THREE.WebGLRenderTarget(w, h), sc = new THREE.Scene(); cam.position.set(0, 0, 3);
      sc.add(this.make(THREE, type).root); if (dbl) { const r = this.make(THREE, d.partner).root; r.position.x = 1; sc.add(r); }
      const oc = new THREE.Color(), oa = renderer.getClearAlpha(), ort = renderer.getRenderTarget(); renderer.getClearColor(oc);
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
      const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
      renderer.setRenderTarget(ort); renderer.setClearColor(oc, oa); rt.dispose();
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'), im = cx.createImageData(w, h);
      for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      cx.putImageData(im, 0, 0); return cv.toDataURL('image/png');
    }
  };
})();

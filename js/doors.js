/* Hinged objects: doors, gates, fences, windows. Decodes js/data/doors.js + objects.js, builds meshes, renders bag icons.
   A def has parts (static, or attached to a leaf that swings about a pivot) and leaves = [{px, pz, ang}]. */
window.DoorKit = (function () {
  const T = .15, defs = window.DOOR_DEFS || [], built = [], texCache = [], allMats = [];
  const buf = s => { const r = atob(s), a = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a.buffer; };
  const leavesOf = d => d.leaves || [{ px: -.5 + T, pz: d.hz === undefined ? .5 : d.hz, ang: Math.PI / 2 }]; /* old doors: one hinge on the left edge */
  const clip = (THREE, geo, sign) => { /* keep the x>=0 (sign>0) or x<=0 (sign<0) half of a mesh, cutting triangles at x = 0 */
    const P = geo.attributes.position.array, U = geo.attributes.uv.array, ix = geo.index.array, np = [], nu = [], ni = []; let vc = 0;
    for (let t = 0; t < ix.length; t += 3) {
      const poly = []; for (let k = 0; k < 3; k++) { const v = ix[t + k]; poly.push([P[v * 3], P[v * 3 + 1], P[v * 3 + 2], U[v * 2], U[v * 2 + 1]]); }
      const out = []; for (let k = 0; k < 3; k++) { const a = poly[k], b = poly[(k + 1) % 3], da = sign * a[0], db = sign * b[0];
        if (da >= 0) out.push(a); if ((da >= 0) !== (db >= 0)) { const f = da / (da - db); out.push(a.map((c, m) => c + (b[m] - c) * f)); } }
      for (let k = 1; k + 1 < out.length; k++) for (const q of [out[0], out[k], out[k + 1]]) { np.push(q[0], q[1], q[2]); nu.push(q[3], q[4]); ni.push(vc++); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(np), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nu), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ni), 1)); return g;
  };
  const halves = {};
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
          const mat = mats[key] || (mats[key] = (m => { m.userData.base = m.color.clone(); m.userData.emissive = !!p.e; allMats.push(m); return m; })(new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255), transparent: a < 1, opacity: a, depthWrite: a >= 1, alphaTest: a < 1 ? 0 : .1, side: THREE.DoubleSide })));
          return { g, mat, leaf: p.g === undefined ? 0 : p.g };
        });
      });
      if (!left) done();
    },
    /* one object in a cell centred on (0,0,0), front (+z) towards the viewer when dir = 0 */
    make(THREE, type) {
      const root = new THREE.Group(), leaves = leavesOf(defs[type]).map(l => { const g = new THREE.Group(); g.position.set(l.px, 0, l.pz); root.add(g); return { g, ang: l.ang }; });
      built[type].forEach(p => { const m = new THREE.Mesh(p.g, p.mat); if (p.mat.transparent) m.renderOrder = 2; (p.leaf >= 0 ? leaves[p.leaf].g : root).add(m); });
      if(window.PlacementVolumes)PlacementVolumes.prepare(root);return { root, leaves };
    },
    /* garden border cell with a turn / T / cross: a half panel towards every connected side plus the matching post in the middle */
    makeCorner(THREE, type, c) {
      const root = new THREE.Group(), d = defs[type], hv = halves[type] || (halves[type] = built[type].map(p => ({ pos: clip(THREE, p.g, 1), neg: clip(THREE, p.g, -1), mat: p.mat })));
      [[0, 1, 0], [1, -1, 0], [2, 1, -Math.PI / 2], [3, 1, Math.PI / 2]].forEach(([i, sg, rot]) => { if (!c[i]) return; const gr = new THREE.Group(); gr.rotation.y = rot; hv.forEach(h => gr.add(new THREE.Mesh(sg > 0 ? h.pos : h.neg, h.mat))); root.add(gr); });
      if (d.border !== undefined) built[d.border].forEach(p => root.add(new THREE.Mesh(p.g, p.mat)));
      return { root, leaves: [] };
    },
    ambient(r, g, b, night) { /* night tint for every object material (flames stay bright), and stronger halos after dark */
      allMats.forEach(m => { if (!m.userData.emissive) m.color.setRGB(m.userData.base.r * r, m.userData.base.g * g, m.userData.base.b * b); });
      for (const t in (this._gm || {})) { const gd = defs[t].glow; this._gm[t].opacity = gd.o * (1 + 1.1 * night); }
    },
    part: type => built[type][0], /* first mesh part (used for instanced print blocks) */
    glow(THREE, type) { /* soft additive halo for lamps and flames */
      const g = defs[type].glow; if (!g) return null;
      if (!this._gt) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(.3, 'rgba(255,200,120,.45)'); gr.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); this._gt = new THREE.CanvasTexture(cv); }
      (this._gm = this._gm || {})[type] = this._gm[type] || new THREE.SpriteMaterial({ map: this._gt, color: new THREE.Color(g.c[0] / 255, g.c[1] / 255, g.c[2] / 255), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: g.o });
      const s = new THREE.Sprite(this._gm[type]); s.position.set(g.p[0], g.p[1], g.p[2]); s.scale.setScalar(g.r * 2); s.renderOrder = 3; return s;
    },
    icon(THREE, renderer, type) {
      const d = defs[type], dbl = d.partner !== undefined && d.pside > 0, tall = d.kind === 'door', w = dbl ? 80 : tall ? 40 : 64, h = dbl ? 80 : tall ? 80 : 64;
      const half = d.ib ? d.ib[1] / 2 : .55, cam = dbl ? new THREE.OrthographicCamera(-.5, 1.5, 2, 0, .1, 10) : tall ? new THREE.OrthographicCamera(-.5, .5, 2, 0, .1, 10) : d.ib ? new THREE.OrthographicCamera(-half, half, d.ib[0] + half, d.ib[0] - half, .1, 10) : new THREE.OrthographicCamera(-.55, .55, 1.05, -.05, .1, 10);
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

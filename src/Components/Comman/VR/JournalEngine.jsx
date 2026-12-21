import * as THREE from 'three';
import { COLORS, DIM, HUD } from './constants.js';
import { Interaction } from './Interaction.js';
import { Book } from './Book.js';
import { InfoWindow } from './InfoWindow.js';
import { IntroPanel } from './IntroPanel.js';
import { MenuHud } from './MenuHud.js';
import { Boundary } from './Boundary.js';
import { FloatingDecor } from './FloatingDecor.js';
import { sfx } from './sound.js';

// Owns the renderer, the scene and the main loop. React only creates it, feeds it data and disposes it.
export class JournalEngine {
  constructor(container, { coverUrl, onStarted, onSessionEnd, onXRError } = {}) {
    this.container = container;
    this.onStarted = onStarted;
    this.onSessionEnd = onSessionEnd;
    this.onXRError = onXRError;
    this.started = false;
    this.xrActive = false;
    this.presence = 1;
    this.allProjects = [];
    this.categories = [];
    this.activeCat = 'all';
    this.clock = new THREE.Clock();
    this.head = new THREE.Vector3();
    this.camBase = new THREE.Vector3(0, 1.5, 1.2);
    this.camPos = new THREE.Vector3();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0); // transparent: the CSS background (desktop) or the room (passthrough) shows through
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    this.renderer = renderer;
    container.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
    this.scene.add(this.camera);

    this.interaction = new Interaction({ renderer, camera: this.camera, scene: this.scene, dom: renderer.domElement });

    // dims the real room in passthrough
    this.dim = new THREE.Mesh(
      new THREE.SphereGeometry(30, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x050814, side: THREE.BackSide, transparent: true, opacity: DIM, depthWrite: false })
    );
    this.dim.renderOrder = -100;
    this.dim.visible = false;
    this.scene.add(this.dim);

    this.boundary = new Boundary(this.camera);
    this.scene.add(this.boundary.group);

    // everything that disappears when the visitor leaves the circle
    this.content = new THREE.Group();
    this.scene.add(this.content);

    this.decor = new FloatingDecor();
    this.content.add(this.decor.group);

    this.book = new Book({
      interaction: this.interaction,
      coverUrl,
      getIsXR: () => this.xrActive,
      onSelectProject: (p) => this._openProject(p),
    });
    this.content.add(this.book.object);

    this.window = new InfoWindow({ interaction: this.interaction, getIsXR: () => this.xrActive });
    this.window.setAnchor(this.book.tilt, 0.4, 0.48);
    this.content.add(this.window.group, this.window.lines);

    this.menu = new MenuHud({
      interaction: this.interaction,
      onHome: () => {
        this.window.close();
        this.book.home();
      },
      onHelp: () => this.intro.show({ replay: true }),
      onExit: () => this.endXR(),
    });
    this.content.add(this.menu.group);
    this.scene.add(this.menu.exitGroup);

    this.intro = new IntroPanel({ interaction: this.interaction, onStart: (replay) => this._afterIntro(replay) });
    this.content.add(this.intro.mesh);

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
    renderer.setAnimationLoop((t, frame) => this._loop(t, frame));
  }

  // ---------- data ----------
  setData({ projects, categories }) {
    this.allProjects = projects || [];
    this.categories = [{ id: 'all', name: 'All' }, ...(categories || []).map((c) => ({ id: c.id, name: c.name }))];
    this.activeCat = 'all';
    this.book.setCategories(this.categories, 'all', (id) => this._pickCategory(id));
    this.book.setProjects(this.allProjects);
  }

  _pickCategory(id) {
    if (id === this.activeCat || this.book.busy) return;
    this.activeCat = id;
    this.book.setActiveCategory(id);
    const list = id === 'all' ? this.allProjects : this.allProjects.filter((p) => p.category_id === id);
    this.book.setProjects(list);
  }

  _openProject(project) {
    this.book.setSelected(project.id);
    this.window.open(project);
  }

  // ---------- flow ----------
  startExperience() {
    if (this.started) return;
    this.started = true;
    sfx.init();
    sfx.startAmbient();
    this.intro.show();
    if (this.onStarted) this.onStarted();
  }

  _afterIntro(replay) {
    if (replay) return;
    setTimeout(async () => {
      await this.book.appear();
      this.menu.show();
      this.book.refreshHint();
    }, 450);
  }

  async enterXR() {
    try {
      sfx.init();
      const xr = navigator.xr;
      let mode = 'immersive-ar';
      if (!(await xr.isSessionSupported('immersive-ar'))) mode = 'immersive-vr';
      const session = await xr.requestSession(mode, { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await this.renderer.xr.setSession(session);
      session.addEventListener('end', () => this._onSessionEnd());
      this._onSessionStart(session);
    } catch (err) {
      if (this.onXRError) this.onXRError(err);
    }
  }

  _onSessionStart(session) {
    this.xrActive = true;
    const passthrough = session.environmentBlendMode && session.environmentBlendMode !== 'opaque';
    this.dim.visible = passthrough;
    if (!passthrough) this.scene.background = new THREE.Color(COLORS.navy);
    this.menu.setXR(true);
    this.book.refreshHint();
    this.startExperience();
  }

  _onSessionEnd() {
    this.xrActive = false;
    this.dim.visible = false;
    this.scene.background = null;
    this.menu.setXR(false);
    this.presence = 1;
    this.book.refreshHint();
    if (this.onSessionEnd) this.onSessionEnd();
  }

  endXR() {
    const s = this.renderer.xr.getSession();
    if (s) s.end();
  }

  // ---------- loop ----------
  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // make sure the whole scene (about 2.3 m wide) fits on narrow screens
    const halfW = 1.15;
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dist = Math.max(1.8, halfW / (tanV * this.camera.aspect));
    this.camBase.z = -1.0 + dist;
    this.camera.updateProjectionMatrix();
  }

  _desktopCamera(dt) {
    const n = this.interaction.mouse.ndc;
    const tx = this.camBase.x + n.x * 0.14;
    const ty = this.camBase.y + n.y * 0.06;
    this.camPos.x += (tx - this.camPos.x) * Math.min(1, dt * 3);
    this.camPos.y += (ty - this.camPos.y) * Math.min(1, dt * 3);
    this.camPos.z = this.camBase.z;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(0, 1.22, -1.0);
  }

  _loop() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    if (!this.renderer.xr.isPresenting) this._desktopCamera(dt);

    const cam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    cam.updateMatrixWorld();
    cam.getWorldPosition(this.head);
    this.dim.position.copy(this.head);

    const outside = this.boundary.update(dt, t, this.head, this.renderer.xr.isPresenting);
    this.presence += ((outside ? 0 : 1) - this.presence) * Math.min(1, dt * 5);
    this.content.visible = this.presence > 0.02;
    this.content.scale.setScalar(Math.max(0.0001, this.presence));
    if (outside) this.window.pauseForAbsence();

    this.interaction.update(dt);
    this.decor.update(dt, t);
    this.book.update(dt, t);
    this.window.update(dt);
    this.intro.update(dt);
    this.menu.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this._onResize);
    this.interaction.dispose();
    const s = this.renderer.xr.getSession();
    if (s) s.end().catch(() => {});
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}
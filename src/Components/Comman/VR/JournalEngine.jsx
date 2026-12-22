import * as THREE from 'three';
import { BOOK } from './constants';
import { Interaction } from './Interaction';
import { Book } from './Book';
import { CasePanel, VideoPanel } from './SidePanels';
import { Environment } from './Environment';
import { drawJournalPage, drawJournalTab } from './journalArt';
import { IntroPanel } from './IntroPanel';
import { MenuHud } from './MenuHud';
import { Boundary } from './Boundary';
import { loadImage } from './draw';
import { loadFonts } from './fonts';
import { sfx } from './sound';

const FIRST = BOOK.FIXED_LEAVES + 1;

export class JournalEngine {
  constructor(container, { onStarted, onSessionEnd, onXRError } = {}) {
    Object.assign(this, { container, onStarted, onSessionEnd, onXRError });
    this.started = false;
    this.presence = 1;
    this.allProjects = [];
    this.activeCat = 'all';
    this.lastC = 0;
    this.want = { case: true, video: true };
    this.clock = new THREE.Clock();
    this.head = new THREE.Vector3();

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    this.renderer = renderer;
    container.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b0c3a');
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
    this.scene.add(this.camera);
    this.interaction = new Interaction({ renderer, camera: this.camera, scene: this.scene, dom: renderer.domElement });
    this.boundary = new Boundary(this.camera);
    this.content = new THREE.Group();
    this.scene.add(this.boundary.group, this.content);

    this.book = new Book({
      interaction: this.interaction,
      getIsXR: () => renderer.xr.isPresenting,
      onSelectProject: (p) => {
        this.want = { case: true, video: true };
        this._showProject(p);
      },
      onToggleCase: () => this._toggle('case'),
      onToggleVideo: () => this._toggle('video'),
    });
    const build = this.book._buildDynamic.bind(this.book);
    this.book._buildDynamic = (list) => {
      build(list);
      this.book.pages.forEach((page) => {
        page.draw = () => drawJournalPage(page);
        page.draw();
      });
    };

    this.book.object.scale.setScalar(1.6);
    this.book.hint.mesh.visible = false;
    this.book.controls.position.set(0, -0.33, 0.05);
    this.book.controls.rotation.x = 0;
    this.book.rightBoard.material.color.set('#24439a');
    this.book.spine.material.color.set('#1b347c');
    this.book._drawTab = (ctx, w, h, tab, pn) => drawJournalTab(ctx, w, h, tab, tab.id === this.book.activeCat, pn.isHover('tab'));
    loadImage(`${process.env.PUBLIC_URL}/vr/cover.jpg`).then((img) => {
      const cover = this.book.coverTex.image;
      cover.getContext('2d').drawImage(img, 0, 0, cover.width, cover.height);
      this.book.coverTex.needsUpdate = true;
    }).catch(() => {});

    const panel = (Type, key) => new Type({ interaction: this.interaction, onClose: () => this._toggle(key) });
    this.casePanel = panel(CasePanel, 'case');
    this.videoPanel = panel(VideoPanel, 'video');
    this.content.add(this.book.object, this.casePanel.mesh, this.videoPanel.mesh);

    this.menu = new MenuHud({
      interaction: this.interaction,
      onHome: () => this.book.home(),
      onHelp: () => this.intro.show({ replay: true }),
      onExit: () => this.endXR(),
    });
    this.intro = new IntroPanel({ interaction: this.interaction, onStart: (replay) => this._afterIntro(replay) });
    this.content.add(this.menu.group, this.intro.mesh);
    this.scene.add(this.menu.exitGroup);

    loadFonts().then(() => {
      if (this.disposed) return;
      this.env = new Environment({
        interaction: this.interaction,
        onPedestal: () => (this.book.isOpen ? this.book._go(0) : this.book.appeared && this.book.open()),
        onFolder: () => this.book.appeared && this.book.next(),
        onTerminal: () => {
          this.menu.soundOn = !this.menu.soundOn;
          sfx.setEnabled(this.menu.soundOn);
          this.menu.menu.redraw();
        },
      });
      this.scene.add(this.env.group);
    });

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
    renderer.setAnimationLoop(() => this._loop());
  }

  setData({ projects, categories }) {
    this.allProjects = projects || [];
    const cats = (categories || []).map((c) => (typeof c === 'string' ? { id: c, name: c } : { id: c.id, name: c.name }));
    this.categories = [{ id: 'all', name: 'All' }, ...cats];
    this.activeCat = 'all';
    this.book.setCategories(this.categories, 'all', (id) => this._pickCategory(id));
    this.book.setProjects(this.allProjects);
  }

  _pickCategory(id) {
    if (id === this.activeCat || this.book.busy) return;
    this.activeCat = id;
    this.book.setActiveCategory(id);
    const name = this.categories.find((c) => c.id === id)?.name;
    this.book.setProjects(id === 'all' ? this.allProjects : this.allProjects.filter((p) => p.category_id === id || p.category === name));
  }

  _showProject(p) {
    this.book.setSelected(p.id);
    this.casePanel.setProject(p);
    this.videoPanel.setProject(p);
    this._applyPanels();
  }

  _toggle(key) {
    this.want[key] = !this.want[key];
    this._applyPanels();
  }

  _applyPanels(open = this.book.c > 0) {
    this.casePanel.show(open && this.want.case);
    this.videoPanel.show(open && this.want.video);
    this.book.setPanelState(this.casePanel.open, this.videoPanel.open);
  }

  _syncPanels() {
    const { c, projects } = this.book;
    if (c === this.lastC) return;
    this.lastC = c;
    if (c === 0) {
      this.want = { case: true, video: true };
      this._applyPanels(false);
    } else if (c >= FIRST && projects.length) {
      this._showProject(projects[Math.min(projects.length - 1, 2 * (c - FIRST))]);
    } else if (c >= FIRST) this._applyPanels(false);
  }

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
      const mode = (await navigator.xr.isSessionSupported('immersive-vr')) ? 'immersive-vr' : 'immersive-ar';
      const session = await navigator.xr.requestSession(mode, { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await this.renderer.xr.setSession(session);
      session.addEventListener('end', () => {
        this.menu.setXR(false);
        this.presence = 1;
        this.book.refreshHint();
        if (this.onSessionEnd) this.onSessionEnd();
      });
      this.menu.setXR(true);
      this.book.refreshHint();
      this.startExperience();
    } catch (err) {
      if (this.onXRError) this.onXRError(err);
    }
  }

  endXR() {
    this.renderer.xr.getSession()?.end();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    const aspect = w / h;
    const visible = aspect >= 16 / 9 ? 4.07 / aspect : aspect >= 1.45 ? 2.29 : 3.4 / aspect;
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(visible / 4.4));
    this.camera.updateProjectionMatrix();
  }

  _loop() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    const xr = this.renderer.xr.isPresenting;
    if (!xr) {
      this.camera.position.set(0, 1.5, 1.2);
      this.camera.rotation.set(0, 0, 0);
    }
    const cam = xr ? this.renderer.xr.getCamera() : this.camera;
    cam.updateMatrixWorld();
    cam.getWorldPosition(this.head);
    const outside = this.boundary.update(dt, t, this.head, xr);
    this.presence += ((outside ? 0 : 1) - this.presence) * Math.min(1, dt * 5);
    this.boundary.group.visible = xr;
    this.content.visible = this.presence > 0.02;
    if (outside) this.videoPanel.video?.pause();

    this.interaction.update(dt);
    this.book.update(dt, t);
    const closed = 1 - Math.min(1, this.book.leaves[0].theta / Math.PI);
    this.book.object.rotation.set(0, -0.15 * closed, 0.1 * closed);
    const gap = Math.min(0.095, 0.46 / Math.max(1, this.book.tabs.length));
    this.book.tabs.forEach((tab, i) => {
      const { mesh } = tab.panel;
      mesh.position.set(BOOK.W + 0.018 + tab.curX * 0.5, 0.18 - i * gap, 0.012);
      mesh.rotation.z = -Math.PI / 2;
      mesh.scale.multiplyScalar(Math.min(0.6, gap / 0.16));
    });
    this.env?.update(dt, t, this.book.c > 0, xr);
    this._syncPanels();
    this.casePanel.update(dt);
    this.videoPanel.update(dt);
    this.intro.update(dt);
    this.menu.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this._onResize);
    this.interaction.dispose();
    this.videoPanel.stop();
    sfx.stopAmbient();
    this.renderer.xr.getSession()?.end().catch(() => {});
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { COLORS } from './constants.js';
import { haptic } from './sound.js';

const _m = new THREE.Matrix4();
const shown = (o) => {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
};

// One input system for everything: the mouse/touch on desktop and both Quest controllers in VR.
// Any mesh registered here with mesh.userData.ui = { onHover, onPointMove, onClick, onPress, onMove, onRelease, onScroll, drag, cursor }
// can be pointed at, hovered, clicked and dragged.
export class Interaction {
  constructor({ renderer, camera, scene, dom }) {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = scene;
    this.dom = dom;
    this.targets = [];
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 8;
    this.pointers = [];
    this.mouse = this._makePointer('mouse');
    this.mouse.ndc = new THREE.Vector2();
    this.mouse.active = false;
    this.pointers.push(this.mouse);
    this._bindMouse();
    this._bindXR();
  }

  register(mesh) {
    if (!this.targets.includes(mesh)) this.targets.push(mesh);
  }
  unregister(mesh) {
    const i = this.targets.indexOf(mesh);
    if (i >= 0) this.targets.splice(i, 1);
    this.pointers.forEach((p) => {
      if (p.hover === mesh) p.hover = null;
      if (p.pressTarget === mesh) p.pressTarget = null;
    });
  }

  _makePointer(type) {
    return {
      type,
      ray: new THREE.Ray(),
      pressed: false,
      hover: null,
      hit: null,
      pressTarget: null,
      inputSource: null,
      controller: null,
      line: null,
      dot: null,
      active: false,
    };
  }

  // ----- mouse / touch -----
  _bindMouse() {
    const dom = this.dom;
    const setNdc = (e) => {
      const r = dom.getBoundingClientRect();
      this.mouse.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    this._onMove = (e) => {
      if (this.renderer.xr.isPresenting) return;
      setNdc(e);
      this.mouse.active = true;
    };
    this._onDown = (e) => {
      if (this.renderer.xr.isPresenting || e.button > 0) return;
      setNdc(e);
      this.mouse.active = true;
      this._updatePointer(this.mouse, 0);
      this._press(this.mouse);
      try {
        dom.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
    };
    this._onUp = (e) => {
      if (this.renderer.xr.isPresenting) return;
      setNdc(e);
      this._updatePointer(this.mouse, 0);
      this._release(this.mouse);
      if (e.pointerType === 'touch') this._clearHover(this.mouse);
    };
    this._onLeave = () => {
      if (!this.mouse.pressed) this._clearHover(this.mouse);
    };
    this._onWheel = (e) => {
      const ui = this.mouse.hover && this.mouse.hover.userData.ui;
      if (ui && ui.onScroll) {
        ui.onScroll(e.deltaY, this.mouse);
        e.preventDefault();
      }
    };
    dom.addEventListener('pointermove', this._onMove);
    dom.addEventListener('pointerdown', this._onDown);
    dom.addEventListener('pointerup', this._onUp);
    dom.addEventListener('pointercancel', this._onUp);
    dom.addEventListener('pointerleave', this._onLeave);
    dom.addEventListener('wheel', this._onWheel, { passive: false });
    dom.style.touchAction = 'none';
  }

  _clearHover(p) {
    if (p.hover) {
      const ui = p.hover.userData.ui;
      if (ui && ui.onHover) ui.onHover(false, p);
    }
    p.hover = null;
    p.hit = null;
    p.active = p.type === 'mouse' ? false : p.active;
    if (p.type === 'mouse') this.dom.style.cursor = 'default';
  }

  // ----- Quest controllers -----
  _bindXR() {
    const factory = new XRControllerModelFactory();
    for (let i = 0; i < 2; i++) {
      const p = this._makePointer('xr');
      const controller = this.renderer.xr.getController(i);
      const grip = this.renderer.xr.getControllerGrip(i);
      grip.add(factory.createControllerModel(grip));

      const laser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5),
        new THREE.MeshBasicMaterial({ color: COLORS.lime, transparent: true, opacity: 0.8 })
      );
      laser.visible = false;
      controller.add(laser);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 12), new THREE.MeshBasicMaterial({ color: COLORS.white }));
      dot.visible = false;
      this.scene.add(dot);

      controller.addEventListener('connected', (e) => {
        p.inputSource = e.data;
        p.active = e.data.targetRayMode === 'tracked-pointer' || e.data.targetRayMode === 'gaze';
        laser.visible = p.active;
      });
      controller.addEventListener('disconnected', () => {
        this._release(p);
        p.inputSource = null;
        p.active = false;
        laser.visible = false;
        dot.visible = false;
      });
      controller.addEventListener('selectstart', () => this._press(p));
      controller.addEventListener('selectend', () => this._release(p));

      this.scene.add(controller);
      this.scene.add(grip);
      p.controller = controller;
      p.line = laser;
      p.dot = dot;
      this.pointers.push(p);
    }
  }

  // ----- core -----
  _press(p) {
    if (p.pressed) return;
    p.pressed = true;
    p.pressTarget = p.hover;
    const ui = p.pressTarget && p.pressTarget.userData.ui;
    if (ui && ui.onPress) ui.onPress(p, p.hit);
  }

  _release(p) {
    if (!p.pressed) return;
    p.pressed = false;
    const t = p.pressTarget;
    p.pressTarget = null;
    const ui = t && t.userData.ui;
    if (!ui) return;
    if (ui.onRelease) ui.onRelease(p, p.hit);
    if (!ui.drag && p.hover === t && ui.onClick) ui.onClick(p.hit, p);
  }

  _updatePointer(p, dt) {
    if (p.type === 'mouse') {
      this.camera.updateMatrixWorld();
      this.raycaster.setFromCamera(p.ndc, this.camera);
      p.ray.copy(this.raycaster.ray);
    } else {
      p.controller.updateMatrixWorld(true);
      _m.identity().extractRotation(p.controller.matrixWorld);
      p.ray.origin.setFromMatrixPosition(p.controller.matrixWorld);
      p.ray.direction.set(0, 0, -1).applyMatrix4(_m);
    }
    const list = this.targets.filter(shown);
    this.raycaster.ray.copy(p.ray);
    const hits = list.length ? this.raycaster.intersectObjects(list, false) : [];
    const hit = hits[0] || null;
    const obj = hit ? hit.object : null;
    if (obj !== p.hover) {
      const old = p.hover && p.hover.userData.ui;
      if (old && old.onHover) old.onHover(false, p);
      p.hover = obj;
      const ui = obj && obj.userData.ui;
      if (ui && ui.onHover) ui.onHover(true, p, hit);
    }
    p.hit = hit;
    const ui = obj && obj.userData.ui;
    if (ui && ui.onPointMove) ui.onPointMove(hit, p);

    if (p.pressed && p.pressTarget) {
      const pu = p.pressTarget.userData.ui;
      if (pu && pu.onMove) pu.onMove(p.ray, p, hit);
    }

    if (p.type === 'mouse') {
      this.dom.style.cursor = ui ? ui.cursor || 'default' : 'default';
    } else {
      const len = hit ? hit.distance : 2.5;
      p.line.scale.z = len;
      p.dot.visible = !!hit;
      if (hit) p.dot.position.copy(hit.point);
      const gp = p.inputSource && p.inputSource.gamepad;
      if (gp && ui && ui.onScroll) {
        const y = gp.axes[3] || 0;
        if (Math.abs(y) > 0.25) ui.onScroll(y * dt * 900, p);
      }
    }
  }

  update(dt) {
    for (const p of this.pointers) {
      if (!p.active) continue;
      this._updatePointer(p, dt);
    }
  }

  vibrate(p, s, ms) {
    haptic(p, s, ms);
  }

  dispose() {
    const dom = this.dom;
    dom.removeEventListener('pointermove', this._onMove);
    dom.removeEventListener('pointerdown', this._onDown);
    dom.removeEventListener('pointerup', this._onUp);
    dom.removeEventListener('pointercancel', this._onUp);
    dom.removeEventListener('pointerleave', this._onLeave);
    dom.removeEventListener('wheel', this._onWheel);
  }
}
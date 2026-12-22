import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line, Grid, RoundedBox, Text } from '@react-three/drei';
import { XR, createXRStore, useXR } from '@react-three/xr';
import useVrProjects from '../lib/useVrProjects';
import { loadFonts } from '../Components/Comman/VR/fonts';
import './Vr.css';

const store = createXRStore();
const C = { bg: '#090d33', blue: '#2347f5', hero: '#2b3bcf', lime: '#b2ff00', pink: '#ff3d9a', peri: '#6b6cff', paper: '#f1f1ee', ink: '#0d0d12' };
const W = 0.8, H = 1.02;
const FONT = 'https://cdn.jsdelivr.net/npm/@fontsource';
const BODY = `${FONT}/dm-sans/files/dm-sans-latin-500-normal.woff`;
const HEAD = `${FONT}/syne/files/syne-latin-800-normal.woff`;

function wrap(g, text, x, y, max, lh, lines) {
  let line = '', n = 0;
  for (const word of String(text).split(/\s+/)) {
    if (line && g.measureText(`${line} ${word}`).width > max) {
      g.fillText(++n === lines ? `${line}…` : line, x, y);
      if (n === lines) return;
      y += lh;
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  g.fillText(line, x, y);
}

// Curved sheet. angle 0 lies on the right, PI lies on the left.
function shape(geo, angle, lift) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = geo.userData.u[i];
    const a = angle - Math.sin(angle) * 0.5 * u;
    pos.setX(i, u * W * Math.cos(a));
    pos.setZ(i, u * W * Math.sin(a) + Math.sin(Math.PI * Math.min(1, u * 1.25)) * 0.07 * (1 - u * 0.4) + lift);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
}

function sheet(flip) {
  const g = new THREE.PlaneGeometry(W, H, 24, 1);
  g.translate(W / 2, 0, 0);
  g.userData.u = Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.uv.getX(i));
  if (flip) g.userData.u.forEach((u, i) => g.attributes.uv.setX(i, 1 - u));
  return g;
}

function Page({ map, angle, lift = 0, back }) {
  const geo = useMemo(() => sheet(back), [back]);
  useEffect(() => shape(geo, angle, lift), [geo, angle, lift]);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial map={map} side={back ? THREE.BackSide : THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

// The project picture stands up out of the page, like a pop-up book.
function PopUp({ url, show }) {
  const ref = useRef();
  const [map, setMap] = useState(null);
  useEffect(() => {
    setMap(null);
    if (url) new THREE.TextureLoader().load(url, (t) => ((t.colorSpace = THREE.SRGBColorSpace), setMap(t)));
  }, [url]);
  useFrame((_, dt) => {
    const el = ref.current;
    if (!el) return;
    el.rotation.x = THREE.MathUtils.damp(el.rotation.x, show ? 1.05 : 0, 6, dt);
    el.visible = el.rotation.x > 0.03;
  });
  if (!map) return null;
  const h = Math.min(0.62, (0.72 * map.image.height) / map.image.width);
  return (
    <group ref={ref} position={[-W / 2, -0.3, 0.09]} visible={false}>
      <mesh position={[0, h / 2, -0.002]}>
        <planeGeometry args={[0.76, h + 0.04]} />
        <meshBasicMaterial color={C.lime} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <planeGeometry args={[0.72, h]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
    </group>
  );
}

// Index tab stuck into the book's edge. It slides out when you point at it.
function Tab({ label, i, active, onClick }) {
  const ref = useRef();
  const [hover, setHover] = useState(false);
  useFrame((_, dt) => {
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, W + (active ? 0.11 : hover ? 0.095 : 0.07), 10, dt);
  });
  return (
    <group ref={ref} position={[W + 0.07, 0.42 - i * 0.125, -0.012]} onClick={(e) => (e.stopPropagation(), onClick())} onPointerOver={(e) => (e.stopPropagation(), setHover(true))} onPointerOut={() => setHover(false)}>
      <mesh>
        <boxGeometry args={[0.24, 0.11, 0.008]} />
        <meshBasicMaterial color={active ? C.lime : [C.blue, C.peri, C.pink][i % 3]} />
      </mesh>
      <Text font={BODY} position={[0.02, 0, 0.006]} fontSize={0.027} color={active ? C.ink : '#fff'}>
        {label}
      </Text>
    </group>
  );
}


function canvasTex(w, h, url, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  draw(g);
  if (url) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => (draw(g, img), (t.needsUpdate = true));
    img.src = url;
  }
  return t;
}

function fit(g, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  g.drawImage(img, (img.width - w / k) / 2, (img.height - h / k) / 2, w / k, h / k, x, y, w, h);
}

function grid(g, w, h, color) {
  g.strokeStyle = color;
  for (let v = 40; v < Math.max(w, h); v += 40) {
    g.strokeRect(v, -1, 0, h + 2);
    g.strokeRect(-1, v, w + 2, 0);
  }
}

const picturePage = (p) =>
  canvasTex(640, 816, p.image, (g, img) => {
    g.fillStyle = C.hero;
    g.fillRect(0, 0, 640, 816);
    if (img) fit(g, img, 0, 0, 640, 600);
    g.fillStyle = C.lime;
    g.fillRect(0, 600, 640, 10);
    g.fillStyle = '#fff';
    g.font = '800 54px Syne';
    wrap(g, p.title, 44, 690, 550, 62, 2);
  });

const textPage = (p) =>
  canvasTex(640, 816, null, (g) => {
    g.fillStyle = C.paper;
    g.fillRect(0, 0, 640, 816);
    grid(g, 640, 816, '#2347f514');
    g.fillStyle = p.featured ? C.pink : C.blue;
    g.fillRect(52, 56, 70, 10);
    g.font = '700 26px "DM Sans"';
    g.fillText(p.featured ? `Featured ${p.category}` : p.category, 52, 108);
    g.fillStyle = C.ink;
    g.font = '800 58px Syne';
    wrap(g, p.title, 52, 196, 530, 66, 3);
    g.font = '500 29px "DM Sans"';
    wrap(g, p.description, 52, 420, 530, 43, 8);
  });

// Editorial cover: big name, one line, and a collage of the featured work.
function coverTexture(featured) {
  const imgs = [];
  const boxes = [[96, 760, 660, 720], [780, 760, 404, 348], [780, 1132, 404, 348]];
  const draw = (g) => {
    g.fillStyle = C.hero;
    g.fillRect(0, 0, 1280, 1632);
    grid(g, 1280, 1632, '#ffffff14');
    g.fillStyle = C.lime;
    g.font = '800 310px Syne';
    g.fillText('Samia', 84, 440, 1100);
    g.fillStyle = '#fff';
    g.font = '500 62px "DM Sans"';
    g.fillText('A UX/UI designer who also codes', 96, 570, 1090);
    g.fillText('Portfolio 2026', 96, 660);
    boxes.forEach(([x, y, w, h], i) => {
      g.fillStyle = [C.lime, C.pink, C.peri][i];
      g.fillRect(x + 16, y + 16, w, h);
      g.fillStyle = C.blue;
      g.fillRect(x, y, w, h);
      if (imgs[i]) fit(g, imgs[i], x, y, w, h);
    });
  };
  const t = canvasTex(1280, 1632, null, draw);
  featured.slice(0, 3).forEach((p, i) => {
    if (!p.image) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ((imgs[i] = img), draw(t.image.getContext('2d')), (t.needsUpdate = true));
    img.src = p.image;
  });
  return t;
}

// Capsule button.
function Btn({ label, w = 0.3, color = '#fff', ink = C.ink, onClick, ...props }) {
  const [hover, setHover] = useState(false);
  return (
    <group {...props}>
      <group scale={hover ? 1.08 : 1} onClick={(e) => (e.stopPropagation(), onClick())} onPointerOver={() => setHover(true)} onPointerOut={() => setHover(false)}>
        <mesh>
          <planeGeometry args={[w - 0.1, 0.1]} />
          <meshBasicMaterial color={color} />
        </mesh>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[k * (w / 2 - 0.05), 0, 0]}>
            <circleGeometry args={[0.05, 32]} />
            <meshBasicMaterial color={color} />
          </mesh>
        ))}
        <Text font={BODY} position={[0, 0, 0.004]} fontSize={0.038} color={ink}>{label}</Text>
      </group>
    </group>
  );
}

// Spread 0 is the closed cover, spread n shows project n. Pages follow your hand, then spring into place.
function Book({ list, spread, setSpread, api, cover, pages, tabs, filter, pick }) {
  const root = useRef();
  const slide = useRef();
  const [turn, setTurn] = useState(null);
  const [pop, setPop] = useState(false);
  const front = useMemo(() => sheet(false), []);
  const rear = useMemo(() => sheet(true), []);
  const m = useRef({ a: 0, v: 0, to: 0, turn: null, drag: null }).current;
  const bend = () => [front, rear].forEach((g) => shape(g, m.a, 0.014));

  const begin = (lo, hi, forward) => {
    Object.assign(m, { a: forward ? 0 : Math.PI, v: 0, to: forward ? Math.PI : 0, turn: { lo, hi } });
    bend();
    setPop(false);
    setTurn(m.turn);
  };
  api.current = (target) => {
    const n = Math.max(0, Math.min(target, list.length));
    if (!m.turn && n !== spread) begin(Math.min(n, spread), Math.max(n, spread), n > spread);
  };

  useFrame((_, delta) => {
    const shut = m.turn ? m.turn.hi === 0 : spread === 0;
    slide.current.position.x = THREE.MathUtils.damp(slide.current.position.x, shut ? -W / 2 : 0, 7, delta);
    if (!m.turn) return;
    const dt = Math.min(delta, 1 / 30);
    const goal = m.drag ? m.drag.a : m.to;
    m.v += ((goal - m.a) * (m.drag ? 500 : 70) - m.v * (m.drag ? 45 : 15)) * dt;
    m.a = Math.max(0, Math.min(Math.PI, m.a + m.v * dt));
    bend();
    if (!m.drag && Math.abs(m.to - m.a) < 0.004) {
      setSpread(m.to ? m.turn.hi : m.turn.lo);
      m.turn = null;
      setTurn(null);
    }
  });

  const localX = (e) => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.02).applyMatrix4(root.current.matrixWorld);
    const hit = e.ray.intersectPlane(plane, new THREE.Vector3());
    return hit ? root.current.worldToLocal(hit).x : null; // measured from the resting spine
  };
  const hand = (side) => ({
    onPointerDown: (e) => {
      e.stopPropagation();
      const off = spread === 0 ? -W / 2 : 0;
      const hit = localX(e);
      if (m.turn || hit === null) return;
      const x = hit - off;
      e.target.setPointerCapture(e.pointerId);
      m.drag = { side, off, start: x, moved: false, a: side > 0 ? 0 : Math.PI };
    },
    onPointerMove: (e) => {
      const d = m.drag, hit = d && localX(e);
      if (!d || hit === null) return;
      const x = hit - d.off;
      if (!d.moved) {
        if ((x - d.start) * d.side > -0.025) return;
        const n = spread + d.side;
        if (n < 0 || n > list.length) return;
        d.moved = true;
        begin(Math.min(n, spread), Math.max(n, spread), d.side > 0);
      }
      d.a = Math.acos(Math.max(-1, Math.min(1, x / Math.max(0.15, Math.abs(d.start)))));
    },
    onPointerUp: (e) => {
      const d = m.drag;
      m.drag = null;
      if (!d) return;
      e.target.releasePointerCapture(e.pointerId);
      if (d.moved) m.to = m.a + m.v * 0.18 > Math.PI / 2 ? Math.PI : 0;
      else api.current(spread + d.side);
    },
  });

  const lo = turn ? turn.lo : spread;
  const hi = turn ? turn.hi : spread;
  const right = (n) => (n === 0 ? cover : pages[n - 1]?.[1]);
  const left = (n) => pages[n - 1]?.[0];
  const open = hi > 0;

  return (
    <group ref={root}>
    <group ref={slide} position-x={-W / 2}>
      {tabs.map((name, i) => (
        <Tab key={name} label={name} i={i} active={filter === name} onClick={() => pick(name)} />
      ))}
      <PopUp url={list[spread - 1]?.image} show={pop && !turn} />
      {(open ? [-1, 1] : [1]).map((k) => (
        <group key={k} position={[(k * W) / 2, 0, 0]}>
          <RoundedBox args={[W + 0.04, H + 0.06, 0.036]} radius={0.015} position={[0, 0, -0.065]}>
            <meshStandardMaterial color="#101c8f" roughness={0.35} />
          </RoundedBox>
          <mesh position={[0, 0, -0.033]}>
            <boxGeometry args={[W - 0.02, H - 0.02, 0.036]} />
            <meshStandardMaterial color="#d9d7cc" />
          </mesh>
        </group>
      ))}
      {lo > 0 && (
        <group {...hand(-1)}>
          <Page map={left(lo)} angle={Math.PI} back />
        </group>
      )}
      <group {...hand(1)}>
        <Page key={hi === 0 ? 'c' : 'p'} map={right(hi)} angle={0} lift={hi === 0 ? 0.016 : 0.004} />
      </group>
      <group visible={!!turn}>
        <mesh geometry={front} raycast={() => null}>
          <meshBasicMaterial key={right(lo)?.uuid} map={right(lo)} toneMapped={false} />
        </mesh>
        <mesh geometry={rear} raycast={() => null}>
          <meshBasicMaterial key={left(hi)?.uuid} map={left(hi)} side={THREE.BackSide} toneMapped={false} />
        </mesh>
      </group>
      {open && (
        <group position={[0, -0.64, 0.06]}>
          <Btn position={[-0.55, 0, 0]} label="Previous" onClick={() => api.current(spread - 1)} />
          <Btn position={[-0.21, 0, 0]} label="Close" onClick={() => api.current(0)} />
          <Btn position={[0.18, 0, 0]} w={0.42} color={C.lime} label={pop ? 'Fold picture' : 'Pop up picture'} onClick={() => setPop(!pop)} />
          <Btn position={[0.57, 0, 0]} label="Next" onClick={() => api.current(spread + 1)} />
        </group>
      )}
    </group>
    </group>
  );
}

// Featured work stands beside the book, always one click away.
function Shelf({ items, onOpen }) {
  const maps = useMemo(() => items.map(picturePage), [items]);
  return (
    <group position={[-1.45, 1.55, -1.55]} rotation={[0, 0.5, 0]}>
      <Text font={HEAD} position={[0, 0.66, 0]} fontSize={0.1} color={C.lime}>Featured</Text>
      {items.map((p, i) => (
        <group key={p.id} position={[0, 0.3 - i * 0.44, 0]} onClick={() => onOpen(p)}>
          <mesh position={[0.025, -0.025, -0.005]}>
            <planeGeometry args={[0.56, 0.38]} />
            <meshBasicMaterial color={[C.lime, C.pink, C.peri][i % 3]} />
          </mesh>
          <mesh>
            <planeGeometry args={[0.56, 0.38]} />
            <meshBasicMaterial map={maps[i]} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Window({ project }) {
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [project]);
  if (!project) return null;
  const parts = project.sections.length ? project.sections : [['About', project.description]];
  const body = (parts[i] ?? parts[0])[1];
  return (
    <group position={[0, 2.2, -2.15]}>
      <mesh position={[0.04, -0.04, -0.01]}>
        <planeGeometry args={[1.5, 0.86]} />
        <meshBasicMaterial color={C.lime} />
      </mesh>
      <mesh>
        <planeGeometry args={[1.5, 0.86]} />
        <meshBasicMaterial color={C.paper} />
      </mesh>
      {parts.slice(0, 7).map(([name], k) => (
        <Btn key={name} position={[-0.54 + (k % 4) * 0.36, 0.34 - Math.floor(k / 4) * 0.12, 0.01]} w={0.34} label={name} color={k === i ? C.blue : '#dfe2f7'} ink={k === i ? '#fff' : C.ink} onClick={() => setI(k)} />
      ))}
      <Text font={BODY} position={[-0.68, 0.09, 0.01]} anchorX="left" anchorY="top" fontSize={0.037} lineHeight={1.4} maxWidth={1.36} color={C.ink}>
        {body.length > 320 ? `${body.slice(0, 320)}…` : body}
      </Text>
      {project.video && <Btn position={[0.52, -0.33, 0.01]} label="Watch video" w={0.36} color={C.pink} onClick={() => (store.getState().session?.end(), window.open(project.video, '_blank', 'noopener'))} />}
    </group>
  );
}

// The portfolio's world: electric blue, blueprint grid, one oversized word.
function Room() {
  return (
    <>
      <color attach="background" args={[C.hero]} />
      <fog attach="fog" args={[C.hero, 5, 13]} />
      <ambientLight intensity={1.4} />
      <directionalLight position={[2, 4, 3]} />
      <Grid args={[30, 30]} cellSize={0.4} cellColor="#6b7bff" sectionSize={2} sectionColor={C.lime} fadeDistance={12} infiniteGrid />
      <Text font={HEAD} position={[0, 3.25, -4.5]} fontSize={1.5} color={C.lime}>Portfolio</Text>
      <mesh position={[0, 0.36, -1.62]}>
        <cylinderGeometry args={[0.1, 0.28, 0.72, 32]} />
        <meshStandardMaterial color={C.ink} />
      </mesh>
    </>
  );
}

function Hud() {
  const session = useXR((s) => s.session);
  return session ? <Btn position={[1.4, 2.5, -1.7]} label="Exit XR" color={C.pink} onClick={() => session.end()} /> : null;
}

export default function Vr() {
  const { status, categories, projects, error } = useVrProjects();
  const [filter, setFilter] = useState('All');
  const [spread, setSpread] = useState(0);
  const [fonts, setFonts] = useState(false);
  const api = useRef(() => {});
  const wanted = useRef(null);
  useEffect(() => {
    loadFonts().then(() => setFonts(true));
  }, []);
  const list = useMemo(() => (filter === 'All' ? projects : projects.filter((p) => p.category === filter)), [projects, filter]);
  const featured = useMemo(() => projects.filter((p) => p.featured).slice(0, 3), [projects]);
  const pages = useMemo(() => list.map((p) => [picturePage(p), textPage(p)]), [list, fonts]);
  useEffect(() => () => pages.flat().forEach((t) => t.dispose()), [pages]);
  const cover = useMemo(() => coverTexture(featured), [featured, fonts]);

  const openProject = (p) => {
    if (filter === 'All') return api.current(list.indexOf(p) + 1);
    wanted.current = p;
    setFilter('All');
    setSpread(0);
  };
  useEffect(() => {
    if (!wanted.current || filter !== 'All') return;
    setSpread(projects.indexOf(wanted.current) + 1);
    wanted.current = null;
  }, [filter, projects]);

  useEffect(() => {
    const key = (e) => {
      if (e.key === 'ArrowRight') api.current(spread + 1);
      if (e.key === 'ArrowLeft') api.current(spread - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [spread]);

  return (
    <div className="vr">
      <div className="vr_top">
        <span />
        <button type="button" className="vr_pill" onClick={() => store.enterVR()}>Enter VR</button>
      </div>
      <Canvas camera={{ position: [0, 2.05, 0.75], fov: 55 }} onCreated={({ camera }) => camera.lookAt(0, 1.65, -1.6)}>
        <XR store={store}>
          <Room />
          <Hud />
          <group position={[0, 1.25, -1.5]} rotation={[-0.75, 0, 0]}>
            <Book key={filter} list={list} spread={spread} setSpread={setSpread} api={api} cover={cover} pages={pages} tabs={['All', ...categories]} filter={filter} pick={(name) => (setFilter(name), setSpread(name === filter ? spread : 0))} />
          </group>
          <Shelf items={featured} onOpen={openProject} />
          <Window project={list[spread - 1]} />
        </XR>
      </Canvas>
      {status !== 'ready' && <div className="vr_state">{error || 'Loading projects…'}</div>}
      <p className="vr_hint">{spread === 0 ? 'Drag the cover to the left, or click it' : 'Drag a page to flip it'}</p>
    </div>
  );
}
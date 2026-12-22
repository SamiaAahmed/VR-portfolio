import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, GradientTexture, Grid, Html, OrbitControls, RoundedBox, Text } from '@react-three/drei';
import { XR, createXRStore, useXR } from '@react-three/xr';
import useVrProjects from '../lib/useVrProjects';
import usePageTitle from '../lib/usePageTitle';
import './Vr.css';

/* ------------------------------------------------------------------ */
/* Brand tokens (same as your website). No audio anywhere on this page. */
/* ------------------------------------------------------------------ */
const C = {
  blue: '#2347f5',
  hero: '#2b3bcf',
  navy: '#0a0f55',
  peri: '#6b6cff',
  lime: '#b2ff00',
  pink: '#ff3d9a',
  ink: '#0d0d12',
  paper: '#e9e9e9',
};
const FONT = 'https://cdn.jsdelivr.net/npm/@fontsource';
const F = {
  display: `${FONT}/syne/files/syne-latin-800-normal.woff`,
  body: `${FONT}/dm-sans/files/dm-sans-latin-500-normal.woff`,
  bold: `${FONT}/dm-sans/files/dm-sans-latin-700-normal.woff`,
};

const store = createXRStore();
const D = 0.004; // gap between stacked pages
const pad = (n) => String(n).padStart(2, '0');
const clip = (s, n) => (s.length > n ? `${s.slice(0, n).trim()}…` : s);
const cursorOn = () => (document.body.style.cursor = 'pointer');
const cursorOff = () => (document.body.style.cursor = '');

function useImage(url) {
  const [tex, setTex] = useState(null);
  useEffect(() => {
    if (!url) {
      setTex(null);
      return undefined;
    }
    let dead = false;
    new THREE.TextureLoader().load(
      url,
      (t) => {
        if (dead) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        const pa = 16 / 10;
        const ta = t.image.width / t.image.height;
        if (ta > pa) {
          t.repeat.set(pa / ta, 1);
          t.offset.set((1 - pa / ta) / 2, 0);
        } else {
          t.repeat.set(1, ta / pa);
          t.offset.set(0, (1 - ta / pa) / 2);
        }
        setTex(t);
      },
      undefined,
      () => !dead && setTex(null)
    );
    return () => {
      dead = true;
    };
  }, [url]);
  return tex;
}

function embed(url) {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return { type: 'iframe', src: `https://www.youtube.com/embed/${yt[1]}` };
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return { type: 'iframe', src: `https://player.vimeo.com/video/${vm[1]}` };
  const gd = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (gd) return { type: 'iframe', src: `https://drive.google.com/file/d/${gd[1]}/preview` };
  if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) return { type: 'video', src: url };
  return { type: 'link', src: /^https?:\/\//i.test(url) ? url : `https://${url}` };
}

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                      */
/* ------------------------------------------------------------------ */
function Btn({ x = 0, y = 0, w = 0.4, h = 0.15, label, size = 0.045, active, disabled, onClick, children }) {
  const [hov, setHov] = useState(false);
  const fill = disabled ? '#2c3487' : active ? C.lime : hov ? '#4a68ff' : C.blue;
  const ink = active ? C.ink : disabled ? '#7f87d6' : '#ffffff';
  return (
    <group
      position={[x, y, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (disabled) return;
        setHov(true);
        cursorOn();
      }}
      onPointerOut={() => {
        setHov(false);
        cursorOff();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled && e.delta <= 4) onClick();
      }}
    >
      <RoundedBox args={[w, h, 0.03]} radius={Math.min(w, h) / 2 - 0.002} smoothness={6}>
        <meshStandardMaterial color={fill} roughness={0.5} />
      </RoundedBox>
      {label && (
        <Text font={F.bold} fontSize={size} color={ink} anchorX="center" anchorY="middle" position={[0, 0, 0.019]}>
          {label}
        </Text>
      )}
      <group position={[0, 0, 0.019]}>{children}</group>
    </group>
  );
}

function Tri({ rot = 0, color = '#fff' }) {
  return (
    <mesh rotation={[0, 0, rot]}>
      <coneGeometry args={[0.036, 0.062, 3]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

function Paper() {
  return (
    <mesh>
      <planeGeometry args={[1, 1.4]} />
      <meshStandardMaterial color={C.paper} roughness={1} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Book pages                                                           */
/* ------------------------------------------------------------------ */
function CoverArt() {
  return (
    <group position={[0.01, 0, 0]}>
      <mesh position={[0, 0.58, 0.001]}>
        <planeGeometry args={[0.8, 0.012]} />
        <meshBasicMaterial color={C.lime} />
      </mesh>
      <Text font={F.display} fontSize={0.22} color={C.lime} anchorX="left" anchorY="bottom" position={[-0.4, 0.04, 0.002]}>
        Samia
      </Text>
      <Text
        font={F.body}
        fontSize={0.058}
        lineHeight={1.4}
        color="#ffffff"
        anchorX="left"
        anchorY="top"
        position={[-0.4, 0.0, 0.002]}
        maxWidth={0.8}
      >
        {'UX/UI design\nand frontend\nPortfolio 2026'}
      </Text>
      <mesh position={[0.28, -0.52, 0.002]}>
        <circleGeometry args={[0.1, 48]} />
        <meshBasicMaterial color={C.pink} />
      </mesh>
      <mesh position={[0.28, -0.52, 0.0015]}>
        <ringGeometry args={[0.13, 0.142, 64]} />
        <meshBasicMaterial color={C.lime} />
      </mesh>
    </group>
  );
}

function ImagePage({ project, index }) {
  const tex = useImage(project?.image);
  if (!project) return null;
  return (
    <>
      <Paper />
      <mesh position={[0.015, 0.315, 0.0015]}>
        <planeGeometry args={[0.84, 0.525]} />
        <meshBasicMaterial color={C.lime} />
      </mesh>
      <mesh position={[0, 0.33, 0.003]}>
        <planeGeometry args={[0.84, 0.525]} />
        {tex ? <meshBasicMaterial map={tex} toneMapped={false} /> : <meshBasicMaterial color={C.hero} />}
      </mesh>
      {!tex && (
        <Text
          font={F.display}
          fontSize={0.09}
          color="#fff"
          anchorX="center"
          anchorY="middle"
          maxWidth={0.7}
          textAlign="center"
          position={[0, 0.33, 0.005]}
        >
          {project.title}
        </Text>
      )}
      <Text font={F.display} fontSize={0.34} color={C.blue} anchorX="left" anchorY="bottom" position={[-0.42, -0.64, 0.002]}>
        {pad(index)}
      </Text>
      {project.category && (
        <Text font={F.bold} fontSize={0.042} color={C.ink} anchorX="right" anchorY="bottom" position={[0.42, -0.6, 0.002]}>
          {project.category}
        </Text>
      )}
    </>
  );
}

function InfoPage({ project, index }) {
  if (!project) return null;
  const len = project.title.length;
  const size = len > 16 ? 0.075 : len > 10 ? 0.09 : 0.11;
  const perLine = 0.84 / (size * 0.66);
  const lines = Math.min(3, Math.max(1, Math.ceil(len / perLine)));
  const descY = 0.48 - lines * size * 1.15 - 0.07;
  const desc = clip(project.description || project.overview || '', 300);
  const chipW = 0.12 + project.category.length * 0.03;
  const meta = [project.role, project.type].filter(Boolean).join('  ·  ');

  return (
    <>
      <Paper />
      <mesh position={[0, 0.655, 0.0015]}>
        <planeGeometry args={[0.84, 0.008]} />
        <meshBasicMaterial color={C.blue} />
      </mesh>
      {project.category && (
        <group position={[-0.42 + chipW / 2, 0.585, 0.003]}>
          <RoundedBox args={[chipW, 0.07, 0.004]} radius={0.034} smoothness={5}>
            <meshStandardMaterial color={C.lime} roughness={0.6} />
          </RoundedBox>
          <Text font={F.bold} fontSize={0.032} color={C.ink} anchorX="center" anchorY="middle" position={[0, 0, 0.003]}>
            {project.category}
          </Text>
        </group>
      )}
      <Text
        font={F.display}
        fontSize={size}
        lineHeight={1.05}
        color={C.ink}
        anchorX="left"
        anchorY="top"
        maxWidth={0.84}
        position={[-0.42, 0.48, 0.002]}
      >
        {project.title}
      </Text>
      <Text
        font={F.body}
        fontSize={0.034}
        lineHeight={1.55}
        color="#2a2a35"
        anchorX="left"
        anchorY="top"
        maxWidth={0.84}
        position={[-0.42, descY, 0.002]}
      >
        {desc || 'Open the case study to read the full story.'}
      </Text>
      {meta && (
        <Text font={F.bold} fontSize={0.032} color={C.blue} anchorX="left" anchorY="bottom" maxWidth={0.6} position={[-0.42, -0.6, 0.002]}>
          {meta}
        </Text>
      )}
      <Text font={F.display} fontSize={0.06} color={C.blue} anchorX="right" anchorY="bottom" position={[0.42, -0.64, 0.002]}>
        {pad(index)}
      </Text>
    </>
  );
}

function Leaf({ k, N, p, projects, setP }) {
  const g = useRef();
  const flipped = k < p;
  const near = Math.abs(k - p) <= 2; // only build text for pages close to the open spread
  const T = k === 0 ? 0.008 : 0.003;

  useFrame((_, dt) => {
    const el = g.current;
    if (!el) return;
    const r = THREE.MathUtils.damp(el.rotation.y, flipped ? -Math.PI : 0, 5, Math.min(dt, 0.05));
    el.rotation.y = r;
    const base = flipped ? (k - N) * D : -k * D;
    el.position.z = base + Math.sin((Math.abs(r) / Math.PI) * Math.PI) * 0.12;
  });

  return (
    <group
      ref={g}
      onPointerOver={(e) => {
        e.stopPropagation();
        cursorOn();
      }}
      onPointerOut={cursorOff}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 4) return;
        setP(flipped ? k : k + 1);
      }}
    >
      {k === 0 ? (
        <RoundedBox args={[1.03, 1.46, T]} radius={0.003} smoothness={4} position={[0.51, 0, 0]}>
          <meshStandardMaterial color={C.blue} roughness={0.5} />
        </RoundedBox>
      ) : (
        <mesh position={[0.5, 0, 0]}>
          <boxGeometry args={[1, 1.4, T]} />
          <meshStandardMaterial color="#d6d6d6" />
        </mesh>
      )}
      {near && (
        <>
          <group position={[0.5, 0, T / 2 + 0.001]}>
            {k === 0 ? <CoverArt /> : <InfoPage project={projects[k - 1]} index={k} />}
          </group>
          {k < N && (
            <group position={[0.5, 0, -(T / 2 + 0.001)]} rotation={[0, Math.PI, 0]}>
              <ImagePage project={projects[k]} index={k + 1} />
            </group>
          )}
        </>
      )}
    </group>
  );
}

function Book({ projects, p, setP }) {
  const N = projects.length;
  const depth = N * D;
  return (
    <group position={[-0.0, 0, 0]}>
      {/* back cover + spine */}
      <RoundedBox args={[1.03, 1.46, 0.012]} radius={0.004} smoothness={4} position={[0.51, 0, -depth - 0.014]}>
        <meshStandardMaterial color={C.blue} roughness={0.5} />
      </RoundedBox>
      <RoundedBox args={[0.05, 1.46, depth + 0.04]} radius={0.016} smoothness={4} position={[-0.005, 0, -(depth + 0.04) / 2 + 0.004]}>
        <meshStandardMaterial color={C.hero} roughness={0.45} />
      </RoundedBox>
      {Array.from({ length: N + 1 }, (_, k) => (
        <Leaf key={k} k={k} N={N} p={p} projects={projects} setP={setP} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Stand with the controls: categories, flip buttons, tab toggles       */
/* ------------------------------------------------------------------ */
function Stand({ projects, categories, filter, setFilter, p, go, caseOpen, setCaseOpen, videoOpen, setVideoOpen }) {
  const N = projects.length;
  const holderZ = -(N * D + 0.14);

  const names = ['All', ...categories];
  const widths = names.map((n) => 0.16 + n.length * 0.03);
  const gap = 0.05;
  const total = widths.reduce((a, b) => a + b, 0) + gap * (names.length - 1);
  const scale = Math.min(1, 2.3 / total);
  let cx = -total / 2;

  return (
    <group>
      {/* holder */}
      <RoundedBox args={[2.54, 2.56, 0.05]} radius={0.08} smoothness={5} position={[0, 0.06, holderZ - 0.012]}>
        <meshStandardMaterial color={C.blue} roughness={0.5} />
      </RoundedBox>
      <RoundedBox args={[2.5, 2.52, 0.06]} radius={0.07} smoothness={5} position={[0, 0.06, holderZ]}>
        <meshStandardMaterial color="#0d1470" roughness={0.6} />
      </RoundedBox>

      <Book projects={projects} p={p} setP={(v) => go(v)} />

      {/* category tabs (every category from Supabase) */}
      <group position={[0, 1.06, -0.01]} scale={scale}>
        {names.map((n, i) => {
          const x = cx + widths[i] / 2;
          cx += widths[i] + gap;
          return <Btn key={n} x={x} w={widths[i]} h={0.1} size={0.036} label={n} active={filter === n} onClick={() => setFilter(n)} />;
        })}
      </group>

      {/* flip + tab controls */}
      <group position={[0, -0.95, -0.02]}>
        <Btn x={-0.3} w={0.2} h={0.2} disabled={p <= 0} onClick={() => go(p - 1)}>
          <Tri rot={Math.PI / 2} />
        </Btn>
        <Btn x={0.3} w={0.2} h={0.2} disabled={p >= N} onClick={() => go(p + 1)}>
          <Tri rot={-Math.PI / 2} />
        </Btn>
        <Text font={F.bold} fontSize={0.05} color="#ffffff" anchorX="center" anchorY="middle" position={[0, 0, 0.01]}>
          {N === 0 ? '—' : p === 0 ? 'Cover' : `${pad(p)} / ${pad(N)}`}
        </Text>
        <Btn x={-0.92} w={0.5} h={0.15} label="Video" active={videoOpen} onClick={() => setVideoOpen(!videoOpen)} />
        <Btn x={0.9} w={0.66} h={0.15} label="Case study" active={caseOpen} onClick={() => setCaseOpen(!caseOpen)} />
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Side panels (open together or separately)                            */
/* ------------------------------------------------------------------ */
function usePanel(open) {
  const root = useRef();
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return undefined;
    }
    const t = setTimeout(() => setMounted(false), 450);
    return () => clearTimeout(t);
  }, [open]);
  useFrame((_, dt) => {
    const el = root.current;
    if (!el) return;
    const s = THREE.MathUtils.damp(el.scale.x, open ? 1 : 0.0001, 7, Math.min(dt, 0.05));
    el.scale.setScalar(Math.max(s, 0.0001));
  });
  const setRef = (el) => {
    root.current = el;
    if (el && !el.userData.init) {
      el.userData.init = true;
      el.scale.setScalar(0.0001);
    }
  };
  return { mounted, setRef };
}

const WIN_W = 1.44;
const WIN_H = 1.2;
const STEP = 0.45;

function buildSections(p) {
  if (!p) return [];
  const rows = [
    ['Overview', p.overview],
    ['Objectives', p.objectives],
    ['Who it is for', p.audience],
    ['Research', p.research],
    ['Design', p.design],
    ['Outcome', p.outcome],
  ].filter((r) => r[1]);
  return rows.length ? rows.map(([h, b]) => ({ h, b })) : [{ h: 'About', b: p.description || 'No case study written yet.' }];
}

function CasePanel({ open, project }) {
  const { mounted, setRef } = usePanel(open);
  const [scroll, setScroll] = useState(0);
  const [heights, setHeights] = useState({});
  const target = useRef(0);

  useEffect(() => {
    target.current = 0;
    setScroll(0);
    setHeights({});
  }, [project?.id]);

  const sections = useMemo(() => buildSections(project), [project]);
  let cursor = 0;
  const laid = sections.map((s, i) => {
    const top = cursor;
    cursor = top + 0.1 + (heights[i] ?? 0.3) + 0.14;
    return { ...s, top, i };
  });
  const total = Math.max(0, cursor - 0.14);
  const max = Math.max(0, total - WIN_H);

  // The text only ever moves when a button is pressed (no wheel, no auto scroll).
  useFrame((_, dt) => {
    const n = THREE.MathUtils.damp(scroll, target.current, 9, Math.min(dt, 0.05));
    if (Math.abs(n - scroll) > 0.0008) setScroll(n);
    else if (scroll !== target.current) setScroll(target.current);
  });

  if (!mounted) return null;
  const clipFor = (c) => [-0.02, c - scroll - WIN_H, WIN_W + 0.02, c - scroll];
  const thumbH = Math.max(0.16, (WIN_H * WIN_H) / Math.max(total, WIN_H));
  const thumbY = 0.58 - thumbH / 2 - (max > 0 ? (scroll / max) * (WIN_H - thumbH) : 0);

  return (
    <group ref={setRef} position={[2.0, 1.85, -1.2]} rotation={[0, -0.38, 0]}>
      <RoundedBox args={[1.64, 2.0, 0.04]} radius={0.06} smoothness={5} position={[0.045, -0.045, -0.04]}>
        <meshStandardMaterial color={C.lime} roughness={0.7} />
      </RoundedBox>
      <RoundedBox args={[1.64, 2.0, 0.05]} radius={0.06} smoothness={5}>
        <meshStandardMaterial color={C.hero} roughness={0.55} />
      </RoundedBox>

      <Text font={F.display} fontSize={0.1} color={C.lime} anchorX="left" anchorY="top" position={[-0.72, 0.9, 0.03]}>
        Case study
      </Text>
      <Text font={F.bold} fontSize={0.045} color="#ffffff" anchorX="left" anchorY="top" maxWidth={1.4} position={[-0.72, 0.76, 0.03]}>
        {project ? project.title : 'Open the book to start'}
      </Text>

      {open &&
        project &&
        laid.map((s) => (
          <group key={s.i}>
            <Text
              font={F.display}
              fontSize={0.06}
              color={C.lime}
              anchorX="left"
              anchorY="top"
              clipRect={clipFor(s.top)}
              position={[-0.72, 0.58 - s.top + scroll, 0.03]}
            >
              {s.h}
            </Text>
            <Text
              font={F.body}
              fontSize={0.045}
              lineHeight={1.45}
              color="#ffffff"
              anchorX="left"
              anchorY="top"
              maxWidth={WIN_W}
              clipRect={clipFor(s.top + 0.1)}
              position={[-0.72, 0.58 - (s.top + 0.1) + scroll, 0.03]}
              onSync={(t) => {
                const b = t.textRenderInfo?.blockBounds;
                if (!b) return;
                const h = b[3] - b[1];
                setHeights((prev) => (Math.abs((prev[s.i] ?? 0) - h) < 0.002 ? prev : { ...prev, [s.i]: h }));
              }}
            >
              {s.b}
            </Text>
          </group>
        ))}

      {max > 0 && (
        <>
          <mesh position={[0.78, -0.02, 0.03]}>
            <planeGeometry args={[0.012, WIN_H]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.25} />
          </mesh>
          <mesh position={[0.78, thumbY, 0.031]}>
            <planeGeometry args={[0.02, thumbH]} />
            <meshBasicMaterial color={C.lime} />
          </mesh>
        </>
      )}

      <group position={[0, -0.82, 0.03]}>
        <Btn x={-0.2} w={0.3} h={0.15} label="Up" disabled={scroll < 0.01} onClick={() => (target.current = Math.max(0, target.current - STEP))} />
        <Btn x={0.2} w={0.3} h={0.15} label="Down" disabled={scroll >= max - 0.01} onClick={() => (target.current = Math.min(max, target.current + STEP))} />
      </group>
    </group>
  );
}

function VideoPanel({ open, project }) {
  const { mounted, setRef } = usePanel(open);
  if (!mounted) return null;
  const v = embed(project?.videoUrl);

  return (
    <group ref={setRef} position={[-2.0, 1.85, -1.2]} rotation={[0, 0.38, 0]}>
      <RoundedBox args={[1.84, 1.3, 0.04]} radius={0.06} smoothness={5} position={[-0.045, -0.045, -0.04]}>
        <meshStandardMaterial color={C.pink} roughness={0.7} />
      </RoundedBox>
      <RoundedBox args={[1.84, 1.3, 0.05]} radius={0.06} smoothness={5}>
        <meshStandardMaterial color="#0d1470" roughness={0.55} />
      </RoundedBox>
      <Text font={F.display} fontSize={0.1} color={C.lime} anchorX="left" anchorY="top" position={[-0.8, 0.58, 0.03]}>
        Video
      </Text>

      {open && v?.type === 'iframe' && (
        <Html transform center scale={0.1} position={[0, -0.1, 0.04]}>
          <div style={{ width: 640, height: 360, background: '#000', borderRadius: 12, overflow: 'hidden' }}>
            <iframe
              title={`${project.title} video`}
              src={v.src}
              width="640"
              height="360"
              style={{ border: 0 }}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        </Html>
      )}
      {open && v?.type === 'video' && (
        <Html transform center scale={0.1} position={[0, -0.1, 0.04]}>
          <video src={v.src} controls playsInline width="640" height="360" style={{ background: '#000', borderRadius: 12 }} />
        </Html>
      )}
      {open && v?.type === 'link' && (
        <>
          <Text font={F.body} fontSize={0.05} color="#ffffff" anchorX="center" anchorY="middle" maxWidth={1.4} position={[0, 0.05, 0.03]}>
            This video opens on its own page.
          </Text>
          <group position={[0, -0.2, 0.03]}>
            <Btn w={0.7} h={0.15} label="Open video" active onClick={() => window.open(v.src, '_blank', 'noopener,noreferrer')} />
          </group>
        </>
      )}
      {open && !v && (
        <Text font={F.body} fontSize={0.05} color="#ffffff" anchorX="center" anchorY="middle" maxWidth={1.4} position={[0, -0.05, 0.03]}>
          {project ? 'This project has no video.' : 'Open the book to pick a project.'}
        </Text>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Environment: navy-to-blue sky, blueprint grid floor, soft light      */
/* ------------------------------------------------------------------ */
function Ring({ radius, tube = 0.012, color, speed = 0.05, tilt = [0, 0, 0], position = [0, 0, 0], opacity = 1 }) {
  const ref = useRef();
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z += dt * speed;
  });
  return (
    <group position={position} rotation={tilt}>
      <mesh ref={ref}>
        <torusGeometry args={[radius, tube, 12, 128]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} />
      </mesh>
    </group>
  );
}

const BITS = [
  { p: [-3.3, 2.7, -3.2], c: C.lime, r: 0.07 },
  { p: [3.5, 3.1, -3.6], c: C.pink, r: 0.09 },
  { p: [-1.7, 3.5, -4.2], c: C.peri, r: 0.05 },
  { p: [2.5, 0.9, -2.6], c: C.lime, r: 0.045 },
  { p: [-2.8, 0.7, -2.8], c: C.pink, r: 0.05 },
];

function Environment() {
  return (
    <>
      <fog attach="fog" args={[C.navy, 14, 46]} />
      <mesh>
        <sphereGeometry args={[60, 32, 16]} />
        <meshBasicMaterial side={THREE.BackSide} fog={false}>
          <GradientTexture stops={[0, 0.5, 1]} colors={[C.navy, '#1a2bb0', C.hero]} />
        </meshBasicMaterial>
      </mesh>

      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#070b45" roughness={0.9} />
      </mesh>
      <Grid
        position={[0, 0.002, 0]}
        args={[40, 40]}
        cellSize={0.5}
        cellThickness={0.7}
        cellColor={C.blue}
        sectionSize={2.5}
        sectionThickness={1.3}
        sectionColor={C.peri}
        fadeDistance={18}
        fadeStrength={1.6}
        infiniteGrid
      />

      {/* pedestal under the stand */}
      <mesh position={[0, 0.03, -1.8]}>
        <cylinderGeometry args={[1.1, 1.15, 0.06, 64]} />
        <meshStandardMaterial color="#10187a" roughness={0.6} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.066, -1.8]}>
        <torusGeometry args={[1.05, 0.012, 12, 96]} />
        <meshBasicMaterial color={C.lime} />
      </mesh>
      <mesh position={[0, 0.55, -1.85]}>
        <cylinderGeometry args={[0.1, 0.14, 1.0, 24]} />
        <meshStandardMaterial color={C.blue} roughness={0.4} metalness={0.2} />
      </mesh>

      {/* a few quiet floating pieces in brand colours */}
      <Ring radius={2.6} color={C.lime} opacity={0.5} speed={0.04} position={[0, 2.2, -4.5]} />
      <Ring radius={3.3} tube={0.008} color={C.peri} opacity={0.6} speed={-0.03} position={[0, 2.2, -4.6]} />
      {BITS.map((b, i) => (
        <Float key={i} speed={1} rotationIntensity={0} floatIntensity={0.6} floatingRange={[-0.08, 0.08]}>
          <mesh position={b.p}>
            <sphereGeometry args={[b.r, 24, 24]} />
            <meshStandardMaterial color={b.c} emissive={b.c} emissiveIntensity={0.5} roughness={0.4} />
          </mesh>
        </Float>
      ))}

      <ambientLight intensity={0.9} />
      <directionalLight position={[2, 5, 3]} intensity={1.6} />
      <pointLight position={[-2.6, 2.6, -0.4]} intensity={3} color={C.pink} distance={9} />
      <pointLight position={[2.6, 2.4, 0]} intensity={6} color={C.peri} distance={9} />
    </>
  );
}

function Controls() {
  const session = useXR((s) => s.session);
  if (session) return null;
  return (
    <OrbitControls
      target={[0, 1.7, -1.6]}
      enablePan={false}
      minDistance={1.8}
      maxDistance={6}
      minPolarAngle={0.7}
      maxPolarAngle={Math.PI / 2.05}
      minAzimuthAngle={-1.1}
      maxAzimuthAngle={1.1}
      dampingFactor={0.08}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */
export default function Vr() {
  usePageTitle('VR · Samia');
  const { status, categories, projects, error } = useVrProjects();
  const [filter, setFilter] = useState('All');
  const [p, setP] = useState(0);
  const [caseOpen, setCaseOpen] = useState(true);
  const [videoOpen, setVideoOpen] = useState(false);
  const [xrOk, setXrOk] = useState(false);

  const list = useMemo(() => (filter === 'All' ? projects : projects.filter((x) => x.category === filter)), [projects, filter]);
  const N = list.length;
  const page = Math.min(p, N);
  const project = page > 0 ? list[page - 1] : null;
  const go = (v) => setP(Math.max(0, Math.min(v, N)));

  // open the book on the first project once the data is in
  useEffect(() => {
    if (status !== 'ready') return undefined;
    const t = setTimeout(() => setP(1), 700);
    return () => clearTimeout(t);
  }, [status]);

  useEffect(() => {
    navigator.xr?.isSessionSupported?.('immersive-vr').then(setXrOk).catch(() => setXrOk(false));
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(page + 1);
      if (e.key === 'ArrowLeft') go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pickFilter = (name) => {
    setFilter(name);
    setP(1);
  };

  return (
    <div className="vr">
      <div className="vr_top">
        <Link to="/" className="vr_pill vr_pill--ghost">
          ← Back to site
        </Link>
        <button type="button" className="vr_pill" disabled={!xrOk} onClick={() => store.enterVR()} title={xrOk ? '' : 'No VR headset detected'}>
          {xrOk ? 'Enter VR' : 'VR headset not detected'}
        </button>
      </div>

      <Canvas camera={{ position: [0, 1.7, 2.0], fov: 55, near: 0.05, far: 200 }} dpr={[1, 2]} gl={{ antialias: true }}>
        <XR store={store}>
          <Environment />
          <Controls />
          <group position={[0, 1.75, -1.6]} rotation={[-0.22, 0, 0]}>
            <Stand
              projects={list}
              categories={categories}
              filter={filter}
              setFilter={pickFilter}
              p={page}
              go={go}
              caseOpen={caseOpen}
              setCaseOpen={setCaseOpen}
              videoOpen={videoOpen}
              setVideoOpen={setVideoOpen}
            />
          </group>
          <CasePanel open={caseOpen} project={project} />
          <VideoPanel open={videoOpen} project={project} />
        </XR>
      </Canvas>

      {status === 'loading' && <div className="vr_state">Loading projects…</div>}
      {status === 'error' && (
        <div className="vr_state">
          <div>
            Could not load projects
            <small>{error}</small>
          </div>
        </div>
      )}
      {status === 'ready' && projects.length === 0 && (
        <div className="vr_state">
          <div>
            No projects found
            <small>Check the read policy (RLS) on the projects table.</small>
          </div>
        </div>
      )}

      <p className="vr_hint">Drag to look around. Click a page or use the arrows (or ← →) to flip.</p>
    </div>
  );
}
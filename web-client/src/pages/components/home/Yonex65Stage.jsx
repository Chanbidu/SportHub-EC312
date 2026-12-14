import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";

const HERO_GLB_URL = "/models/yonex-shb-65z4-wide.glb?v=20261214";
const DRACO_DECODER_PATH = "/draco/";

useGLTF.preload(HERO_GLB_URL, DRACO_DECODER_PATH);

/* ============================================================
   ERROR BOUNDARIES
   ============================================================ */
class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}

class PostFXBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/* ============================================================
   1. HIGH-RES SCULPTED VOLCANIC BASALT MONOLITHS
   Indexed 96x72 SphereGeometry + 4-octave ridged domain-warped fBm
   -> silky-sharp sculpted obsidian stone (0 flat-triangle artifacts!)
   ============================================================ */
function hash3(x, y, z) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function ridgedFbm3(x, y, z, seed = 1) {
  let sum = 0;
  let amp = 0.52;
  let freq = 1.65;
  let weight = 1.0;
  for (let o = 0; o < 4; o += 1) {
    const n = noise3(x * freq + seed * 3.1, y * freq - seed * 2.3, z * freq + seed * 1.7);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal = signal * signal * weight;
    weight = Math.min(1.0, Math.max(0.25, signal * 1.6));
    sum += signal * amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return sum;
}

function createSculptedBasaltGeometry(seed = 1, radius = 1.5) {
  // Indexed sphere guarantees shared smooth normals along every sculpted ridge (no faceted PS1 triangles!)
  const geo = new THREE.SphereGeometry(radius, 96, 72);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;

    // Domain warp for realistic natural volcanic obsidian cleavage & layered strata
    const wx = nx + (noise3(nx * 2.1 + seed, ny * 2.1, nz * 2.1) - 0.5) * 0.42;
    const wy = ny + (noise3(nx * 2.1, ny * 2.1 + seed * 1.5, nz * 2.1) - 0.5) * 0.42;
    const wz = nz + (noise3(nx * 2.1, ny * 2.1, nz * 2.1 - seed) - 0.5) * 0.42;

    const ridge = ridgedFbm3(wx, wy, wz, seed);
    const strata = Math.sin(wy * 7.5 + wx * 3.2 + seed) * 0.045;
    const micro = (noise3(nx * 14 + seed, ny * 14, nz * 14) - 0.5) * 0.025;

    const scale = 0.72 + ridge * 0.42 + strata + micro;
    v.set(nx * radius * scale * 1.12, ny * radius * scale * 0.94, nz * radius * scale * 0.68);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

let cachedBasaltMaps = null;
function getBasaltPBRTextures() {
  if (cachedBasaltMaps) return cachedBasaltMaps;
  if (typeof document === "undefined") return null;

  const S = 512;
  const height = new Float32Array(S * S);

  // Seamless periodic heightfield for tactile volcanic basalt pores, veins & mineral grain
  for (let y = 0; y < S; y += 1) {
    const v = (y / S) * Math.PI * 2;
    for (let x = 0; x < S; x += 1) {
      const u = (x / S) * Math.PI * 2;
      const sx = Math.cos(u);
      const sy = Math.sin(u);
      const sz = Math.cos(v);
      const sw = Math.sin(v);
      const base = ridgedFbm3(sx * 1.6 + 2.0, sy * 1.6 + sz * 0.9, sw * 1.6 - 1.2, 7.3);
      const fine = noise3(sx * 9.5 + sz * 4.2, sy * 9.5, sw * 9.5);
      const pores = Math.pow(noise3(sx * 24 + 5, sy * 24 - 3, sw * 24 + sz * 11), 3.0);
      height[y * S + x] = Math.max(0, Math.min(1, base * 0.65 + fine * 0.28 - pores * 0.24));
    }
  }

  const albedoCanvas = document.createElement("canvas");
  const normalCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  albedoCanvas.width = normalCanvas.width = roughCanvas.width = S;
  albedoCanvas.height = normalCanvas.height = roughCanvas.height = S;

  const aCtx = albedoCanvas.getContext("2d");
  const nCtx = normalCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");
  if (!aCtx || !nCtx || !rCtx) return null;

  const aImg = aCtx.createImageData(S, S);
  const nImg = nCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);

  const strength = 4.6;
  for (let y = 0; y < S; y += 1) {
    const ym = (y - 1 + S) % S;
    const yp = (y + 1) % S;
    for (let x = 0; x < S; x += 1) {
      const xm = (x - 1 + S) % S;
      const xp = (x + 1) % S;
      const h = height[y * S + x];
      const idx = (y * S + x) * 4;

      // Rich deep volcanic obsidian-slate albedo with subtle mineral flecks & warm quartz ridge highlights
      const ridgeGlow = Math.max(0, h - 0.56) * 2.1;
      const r = Math.min(255, Math.round(22 + h * 34 + ridgeGlow * 28));
      const g = Math.min(255, Math.round(20 + h * 30 + ridgeGlow * 22));
      const b = Math.min(255, Math.round(25 + h * 35 + ridgeGlow * 20));
      aImg.data[idx] = r;
      aImg.data[idx + 1] = g;
      aImg.data[idx + 2] = b;
      aImg.data[idx + 3] = 255;

      // Crisp tangent-space normal map
      const dx = (height[y * S + xp] - height[y * S + xm]) * strength;
      const dy = (height[yp * S + x] - height[ym * S + x]) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      nImg.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Varied volcanic mineral roughness (matte basalt cavities ~0.88, polished obsidian ridges ~0.42)
      const roughVal = Math.max(92, Math.min(238, Math.round(226 - h * 92 - ridgeGlow * 42)));
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const prep = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 2.5);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  cachedBasaltMaps = {
    map: prep(albedoCanvas, true),
    normalMap: prep(normalCanvas, false),
    roughnessMap: prep(roughCanvas, false),
  };
  return cachedBasaltMaps;
}

/* ============================================================
   2. PRECISION-BEVELED OPTICAL CRYSTAL LENS GEOMETRY
   Smooth LatheGeometry double-convex optical glass lens (no blurry flat coin!)
   ============================================================ */
function createOpticalLensGeometry(radius = 0.56, halfThick = 0.085) {
  const pts = [];
  const steps = 20;
  // Front convex optical surface (from center axis r=0 -> bevel shoulder r=0.92*R)
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const r = t * radius * 0.94;
    const y = halfThick * Math.cos(t * Math.PI * 0.44);
    pts.push(new THREE.Vector2(r, y));
  }
  // Crisp chamfered outer optical rim
  pts.push(new THREE.Vector2(radius, halfThick * 0.24));
  pts.push(new THREE.Vector2(radius, -halfThick * 0.24));
  // Back convex optical surface
  for (let i = steps; i >= 0; i -= 1) {
    const t = i / steps;
    const r = t * radius * 0.94;
    const y = -halfThick * Math.cos(t * Math.PI * 0.44);
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.computeVertexNormals();
  return geo;
}

/* ============================================================
   3. SOFT RADIAL ATMOSPHERIC SPARK SPRITE + FLOATING DUST
   ============================================================ */
function createSparkSprite() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255, 248, 232, 1)");
  grad.addColorStop(0.35, "rgba(255, 214, 165, 0.65)");
  grad.addColorStop(1, "rgba(255, 190, 140, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ============================================================
   4. CRISP MONUMENTAL BACKDROP WORDMARK ("65Z4")
   2560x768 razor-sharp athletic typography with warm sunset glow
   ============================================================ */
function createWordmarkTexture(text = "65Z4") {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 2560;
  canvas.height = 768;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const fontSpec = '800 510px "Barlow Condensed", "Oswald", "Be Vietnam Pro", Impact, sans-serif';
  ctx.font = fontSpec;

  const chars = text.split("");
  const totalSpan = 1760;
  const step = chars.length > 1 ? totalSpan / (chars.length - 1) : 0;
  const startX = canvas.width / 2 - totalSpan / 2;

  // Soft volumetric rose-cream glow behind the crisp letterforms
  ctx.save();
  ctx.shadowColor = "rgba(255, 224, 200, 0.62)";
  ctx.shadowBlur = 54;
  const grad = ctx.createLinearGradient(0, 120, 0, 648);
  grad.addColorStop(0, "rgba(255, 252, 248, 0.94)");
  grad.addColorStop(0.58, "rgba(255, 240, 228, 0.84)");
  grad.addColorStop(1, "rgba(255, 226, 206, 0.45)");
  ctx.fillStyle = grad;
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, startX + idx * step, canvas.height / 2 + 16);
  });
  ctx.restore();

  // Subtle architectural outline rim for crisp macro definition
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
  chars.forEach((ch, idx) => {
    ctx.strokeText(ch, startX + idx * step, canvas.height / 2 + 16);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================
   5. PERFECTED REAL 3D YONEX SHB 65Z4 WIDE 2025 GLB MODEL
   Preserves ALL 37 handcrafted PBR maps without blowing out leather
   ============================================================ */
function Yonex65ShoeModel({ isLight }) {
  const { scene } = useGLTF(HERO_GLB_URL, DRACO_DECODER_PATH);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = 3.32 / maxDim;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

    clone.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        if ("envMapIntensity" in mat) {
          // Balanced studio environment intensity so ivory leather & velvety navy logo stay crisp, never washed out!
          mat.envMapIntensity = isLight ? 0.78 : 0.88;
        }
        mat.needsUpdate = true;
      });
    });

    return clone;
  }, [scene, isLight]);

  return <primitive object={normalized} />;
}

/* ============================================================
   6. 5-CHAPTER MACRO-TO-WIDE CHOREOGRAPHY RIG
   ============================================================ */
function sampleKeyframeTrack(keys, t) {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      const local = (clamped - a.t) / Math.max(0.0001, b.t - a.t);
      const eased = local * local * (3 - 2 * local);
      return { a, b, eased };
    }
  }
  const last = keys[keys.length - 1];
  return { a: last, b: last, eased: 0 };
}

function Yonex65ChoreographyRig({
  isLight,
  scrollStateRef,
  mouseRef,
  dragRef,
  reducedMotion,
}) {
  const { camera, size } = useThree();
  const isMobile = size.width < 820;

  const shoeGroupRef = useRef(null);
  const topRockRef = useRef(null);
  const botRockRef = useRef(null);
  const leftLensRef = useRef(null);
  const rightLensRef = useRef(null);
  const sparksRef = useRef(null);
  const wordmarkRef = useRef(null);

  const smoothCamPos = useRef(new THREE.Vector3(0, 0.12, isMobile ? 9.6 : 7.25));
  const smoothLookAt = useRef(new THREE.Vector3(0, 0, 0));
  const targetCamPos = useMemo(() => new THREE.Vector3(), []);
  const targetLookAt = useMemo(() => new THREE.Vector3(), []);
  const targetShoePos = useMemo(() => new THREE.Vector3(), []);

  const topRockGeo = useMemo(() => createSculptedBasaltGeometry(1.7, 1.52), []);
  const botRockGeo = useMemo(() => createSculptedBasaltGeometry(4.9, 1.46), []);
  const basaltMaps = useMemo(() => getBasaltPBRTextures(), []);
  const lensGeo = useMemo(() => createOpticalLensGeometry(isMobile ? 0.42 : 0.56, 0.082), [isMobile]);
  const sparkTex = useMemo(() => createSparkSprite(), []);
  const wordmarkTex = useMemo(() => createWordmarkTexture("65Z4"), []);

  const sparkPositions = useMemo(() => {
    const count = 42;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + (i % 5) * 0.4;
      const rad = 1.9 + hash3(i, 1.3, 2.7) * 3.1;
      arr[i * 3] = Math.cos(a) * rad * 1.35;
      arr[i * 3 + 1] = (hash3(i, 4.1, 0.9) - 0.5) * 3.8;
      arr[i * 3 + 2] = (hash3(i, 7.2, 3.3) - 0.5) * 2.8 - 0.3;
    }
    return arr;
  }, []);

  useEffect(() => {
    return () => {
      topRockGeo.dispose();
      botRockGeo.dispose();
      lensGeo.dispose();
      sparkTex?.dispose();
      wordmarkTex?.dispose();
    };
  }, [topRockGeo, botRockGeo, lensGeo, sparkTex, wordmarkTex]);

  // 5 Calibrated Cinematic Keyframes showcasing EVERY perfected detail of Yonex SHB 65Z4 Wide 2025
  const keyframes = useMemo(() => {
    const zMul = isMobile ? 1.34 : 1.0;
    const xShift = isMobile ? 0.24 : 1.0;
    return [
      {
        // Ch 1 (0%): Clean wide Hero — FULL unobstructed shoe angled heroically between obsidian monoliths & optical lenses
        t: 0.0,
        camPos: [0.0, 0.08, 7.25 * zMul],
        lookAt: [0.0, -0.02, 0.0],
        shoePos: [0.06, 0.14, 0.0],
        shoeRot: [0.09, 0.16, -0.22],
      },
      {
        // Ch 2 (25%): Low-angle Macro of 3D Radial Blade Gum Outsole + Power Graphite Arch + YONEX embossed sole
        t: 0.25,
        camPos: [0.85 * xShift, -1.12, 4.1 * zMul],
        lookAt: [0.2 * xShift, -0.14, 0.0],
        shoePos: [-0.55 * xShift, 0.24, 0.0],
        shoeRot: [-0.9, 0.48, -0.12],
      },
      {
        // Ch 3 (50%): Crisp Outer Lateral Macro — Curved-Blade Yonex Logo, Razor-Straight Stripes & Power Cushion+
        t: 0.5,
        camPos: [-0.52 * xShift, 0.12, 4.05 * zMul],
        lookAt: [-0.1 * xShift, 0.0, 0.0],
        shoePos: [0.56 * xShift, 0.12, 0.0],
        shoeRot: [0.04, -0.1, 0.04],
      },
      {
        // Ch 4 (75%): Dramatic 3/4 Back Heel & Collar Macro — Dome Tab, Condensed YONEX, Chisel '65' & Arched Gum Bumper
        t: 0.75,
        camPos: [0.68 * xShift, 0.36, 4.25 * zMul],
        lookAt: [0.15 * xShift, 0.04, 0.0],
        shoePos: [-0.6 * xShift, 0.22, 0.0],
        shoeRot: [0.12, -2.32, -0.05],
      },
      {
        // Ch 5 (100%): Full-Length Elevated Finale — Clean space underneath for "SỞ HỮU NGAY HÔM NAY." & CTA
        t: 1.0,
        camPos: [0.0, 0.08, 6.55 * zMul],
        lookAt: [0.0, -0.08, 0.0],
        shoePos: [0.22 * xShift, 0.38, 0.0],
        shoeRot: [0.05, 0.14, 0.02],
      },
    ];
  }, [isMobile]);

  useFrame((state, delta) => {
    const elapsed = state.clock.getElapsedTime();
    const p = THREE.MathUtils.clamp(scrollStateRef.current.progress, 0, 1);
    const smooth = Math.min(delta * 5.4, 1);

    const { a, b, eased } = sampleKeyframeTrack(keyframes, p);

    const parX = reducedMotion ? 0 : mouseRef.current.x * 0.22;
    const parY = reducedMotion ? 0 : mouseRef.current.y * 0.12;

    targetCamPos.set(
      THREE.MathUtils.lerp(a.camPos[0], b.camPos[0], eased) + parX,
      THREE.MathUtils.lerp(a.camPos[1], b.camPos[1], eased) + parY,
      THREE.MathUtils.lerp(a.camPos[2], b.camPos[2], eased),
    );
    targetLookAt.set(
      THREE.MathUtils.lerp(a.lookAt[0], b.lookAt[0], eased),
      THREE.MathUtils.lerp(a.lookAt[1], b.lookAt[1], eased),
      THREE.MathUtils.lerp(a.lookAt[2], b.lookAt[2], eased),
    );

    smoothCamPos.current.lerp(targetCamPos, smooth);
    smoothLookAt.current.lerp(targetLookAt, smooth);
    camera.position.copy(smoothCamPos.current);
    camera.lookAt(smoothLookAt.current);

    // Hero Shoe smooth pose + delicate anti-gravity float + pointer drag
    if (shoeGroupRef.current) {
      const floatY = reducedMotion ? 0 : Math.sin(elapsed * 1.35) * 0.055;
      const floatRot = reducedMotion ? 0 : Math.cos(elapsed * 1.05) * 0.022;

      const sx = THREE.MathUtils.lerp(a.shoePos[0], b.shoePos[0], eased);
      const sy = THREE.MathUtils.lerp(a.shoePos[1], b.shoePos[1], eased) + floatY;
      const sz = THREE.MathUtils.lerp(a.shoePos[2], b.shoePos[2], eased);

      const rx = THREE.MathUtils.lerp(a.shoeRot[0], b.shoeRot[0], eased) + dragRef.current.rotX;
      const ry =
        THREE.MathUtils.lerp(a.shoeRot[1], b.shoeRot[1], eased) +
        dragRef.current.rotY +
        (reducedMotion ? 0 : mouseRef.current.x * 0.09);
      const rz = THREE.MathUtils.lerp(a.shoeRot[2], b.shoeRot[2], eased) + floatRot;

      targetShoePos.set(sx, sy, sz);
      shoeGroupRef.current.position.lerp(targetShoePos, smooth);
      shoeGroupRef.current.rotation.x = THREE.MathUtils.lerp(shoeGroupRef.current.rotation.x, rx, smooth);
      shoeGroupRef.current.rotation.y = THREE.MathUtils.lerp(shoeGroupRef.current.rotation.y, ry, smooth);
      shoeGroupRef.current.rotation.z = THREE.MathUtils.lerp(shoeGroupRef.current.rotation.z, rz, smooth);
    }

    // Sculpted basalt monoliths frame outer corners cleanly (never covering shoe!) and sweep out on scroll
    const heroOut = THREE.MathUtils.smoothstep(p, 0.02, 0.2);
    if (topRockRef.current) {
      topRockRef.current.position.set(
        THREE.MathUtils.lerp(isMobile ? -2.4 : -3.28, -7.8, heroOut),
        THREE.MathUtils.lerp(isMobile ? 2.65 : 2.02, 5.8, heroOut),
        -0.88,
      );
      if (!reducedMotion) {
        topRockRef.current.rotation.y = 0.35 + elapsed * 0.028;
        topRockRef.current.rotation.x = 0.28 + Math.sin(elapsed * 0.45) * 0.03;
      }
    }
    if (botRockRef.current) {
      botRockRef.current.position.set(
        THREE.MathUtils.lerp(isMobile ? 2.45 : 3.3, 8.0, heroOut),
        THREE.MathUtils.lerp(isMobile ? -2.45 : -1.72, -5.6, heroOut),
        -0.42,
      );
      if (!reducedMotion) {
        botRockRef.current.rotation.y = -0.45 - elapsed * 0.024;
        botRockRef.current.rotation.z = 0.25 + Math.cos(elapsed * 0.4) * 0.03;
      }
    }

    // Giant glowing "65Z4" backdrop fades cleanly for macros, returns gracefully at finale
    const finaleIn = THREE.MathUtils.smoothstep(p, 0.82, 0.98);
    if (wordmarkRef.current) {
      const targetOp = Math.max(1 - heroOut * 1.15, finaleIn * 0.55);
      wordmarkRef.current.material.opacity = THREE.MathUtils.lerp(
        wordmarkRef.current.material.opacity,
        targetOp,
        smooth,
      );
      wordmarkRef.current.position.y = THREE.MathUtils.lerp(0.16, 0.36, finaleIn);
    }

    // 2 Precision-Beveled Optical Crystal Lenses framed cleanly beside the shoe (0% obstruction of TOEASSIST/Yonex/65!)
    if (leftLensRef.current) {
      const gx = THREE.MathUtils.lerp(isMobile ? -1.75 : -2.28, -7.2, heroOut);
      const gy = THREE.MathUtils.lerp(0.76, 3.1, heroOut) + (reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.045);
      leftLensRef.current.position.set(gx, gy, 0.56);
      leftLensRef.current.rotation.set(
        Math.PI / 2 + 0.16,
        0.1,
        -0.24 + (reducedMotion ? 0 : mouseRef.current.x * 0.14),
      );
    }
    if (rightLensRef.current) {
      const baseRx = THREE.MathUtils.lerp(isMobile ? 1.82 : 2.34, 7.1, heroOut);
      const rxFinal = THREE.MathUtils.lerp(baseRx, isMobile ? 1.75 : 2.32, finaleIn);
      const baseRy = THREE.MathUtils.lerp(-0.56, -3.2, heroOut);
      const ryFinal = THREE.MathUtils.lerp(baseRy, 0.42, finaleIn) + (reducedMotion ? 0 : Math.cos(elapsed * 1.05) * 0.045);
      rightLensRef.current.position.set(rxFinal, ryFinal, 0.62);
      rightLensRef.current.rotation.set(
        Math.PI / 2 - 0.14,
        -0.08,
        0.22 + (reducedMotion ? 0 : mouseRef.current.x * 0.14),
      );
    }

    if (sparksRef.current && !reducedMotion) {
      sparksRef.current.rotation.y = elapsed * 0.025 + p * 0.8;
      sparksRef.current.position.y = Math.sin(elapsed * 0.5) * 0.08;
    }
  });

  return (
    <>
      {/* Giant Crisp Glowing "65Z4" Wordmark Behind the Shoe */}
      {wordmarkTex && (
        <mesh ref={wordmarkRef} position={[0, 0.16, -2.2]}>
          <planeGeometry args={[isMobile ? 5.2 : 8.1, isMobile ? 1.56 : 2.43]} />
          <meshBasicMaterial
            map={wordmarkTex}
            transparent
            opacity={0.92}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Delicate Warm Sunset Atmospheric Dust Sparks */}
      {sparkTex && (
        <points ref={sparksRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={sparkPositions.length / 3}
              array={sparkPositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            map={sparkTex}
            size={0.075}
            transparent
            opacity={0.52}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            sizeAttenuation
          />
        </points>
      )}

      {/* Hero Perfected Real 3D Yonex SHB 65Z4 Wide 2025 Shoe */}
      <group ref={shoeGroupRef} position={[0.06, 0.14, 0]} rotation={[0.09, 0.16, -0.22]}>
        <Suspense fallback={null}>
          <Yonex65ShoeModel isLight={isLight} />
        </Suspense>
      </group>

      {/* High-Res Sculpted Volcanic Basalt Monoliths (Smooth Indexed Normals + 512 PBR Albedo/Normal/Roughness) */}
      <mesh
        ref={topRockRef}
        geometry={topRockGeo}
        position={[isMobile ? -2.4 : -3.28, isMobile ? 2.65 : 2.02, -0.88]}
        rotation={[0.28, 0.35, -0.2]}
      >
        <meshStandardMaterial
          color={isLight ? "#52464b" : "#3a3136"}
          map={basaltMaps?.map || null}
          normalMap={basaltMaps?.normalMap || null}
          normalScale={new THREE.Vector2(1.35, 1.35)}
          roughnessMap={basaltMaps?.roughnessMap || null}
          roughness={0.86}
          metalness={0.18}
          envMapIntensity={1.15}
        />
      </mesh>

      <mesh
        ref={botRockRef}
        geometry={botRockGeo}
        position={[isMobile ? 2.45 : 3.3, isMobile ? -2.45 : -1.72, -0.42]}
        rotation={[-0.22, -0.45, 0.25]}
      >
        <meshStandardMaterial
          color={isLight ? "#56484d" : "#3e3439"}
          map={basaltMaps?.map || null}
          normalMap={basaltMaps?.normalMap || null}
          normalScale={new THREE.Vector2(1.35, 1.35)}
          roughnessMap={basaltMaps?.roughnessMap || null}
          roughness={0.84}
          metalness={0.2}
          envMapIntensity={1.2}
        />
      </mesh>

      {/* 2 Precision-Beveled Optical Crystal Lenses with Fine Champagne-Titanium Bezel Rims */}
      <group
        ref={leftLensRef}
        position={[isMobile ? -1.75 : -2.28, 0.76, 0.56]}
        rotation={[Math.PI / 2 + 0.16, 0.1, -0.24]}
      >
        <mesh geometry={lensGeo}>
          <meshPhysicalMaterial
            transmission={0.94}
            thickness={0.55}
            ior={1.46}
            roughness={0.04}
            metalness={0.0}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            reflectivity={0.95}
            attenuationColor="#fff1e6"
            attenuationDistance={2.8}
            envMapIntensity={1.85}
            transparent
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[isMobile ? 0.422 : 0.562, 0.008, 16, 72]} />
          <meshStandardMaterial color="#f0d9c2" metalness={0.92} roughness={0.18} envMapIntensity={1.6} />
        </mesh>
      </group>

      <group
        ref={rightLensRef}
        position={[isMobile ? 1.82 : 2.34, -0.56, 0.62]}
        rotation={[Math.PI / 2 - 0.14, -0.08, 0.22]}
      >
        <mesh geometry={lensGeo}>
          <meshPhysicalMaterial
            transmission={0.94}
            thickness={0.58}
            ior={1.48}
            roughness={0.04}
            metalness={0.0}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            reflectivity={0.95}
            attenuationColor="#ffeedd"
            attenuationDistance={2.8}
            envMapIntensity={1.85}
            transparent
          />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[isMobile ? 0.422 : 0.562, 0.008, 16, 72]} />
          <meshStandardMaterial color="#f0d9c2" metalness={0.92} roughness={0.18} envMapIntensity={1.6} />
        </mesh>
      </group>
    </>
  );
}

/* ============================================================
   EXPORTED FULLSCREEN CINEMATIC 3D STAGE
   ============================================================ */
export default function Yonex65Stage({
  isLight = false,
  scrollStateRef,
  isActive = true,
  canvasOpacity = 1,
}) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const mouseRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    rotY: 0,
    rotX: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onMove = (e) => {
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        dragRef.current.startX = e.clientX;
        dragRef.current.startY = e.clientY;
        dragRef.current.rotY = THREE.MathUtils.clamp(dragRef.current.rotY + dx * 0.008, -1.6, 1.6);
        dragRef.current.rotX = THREE.MathUtils.clamp(dragRef.current.rotX + dy * 0.005, -0.5, 0.5);
      }
    };
    const onUp = () => {
      dragRef.current.active = false;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  const handlePointerDown = (e) => {
    dragRef.current.active = true;
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
  };

  return (
    <div
      className={`jordan-stage-fixed ${isLight ? "is-light" : "is-dark"} ${isActive ? "is-active" : "is-paused"}`}
      style={{ opacity: canvasOpacity }}
      onPointerDown={handlePointerDown}
      aria-hidden="true"
    >
      <div className="jordan-stage-sky" />
      <div className="jordan-stage-vignette" />

      <CanvasErrorBoundary fallback={null}>
        <Canvas
          frameloop={isActive ? "always" : "never"}
          dpr={[1, 2]}
          camera={{ position: [0, 0.08, 7.25], fov: 36, near: 0.1, far: 50 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: "high-performance",
          }}
        >
          {/* Calibrated Footwear Studio + Sunset Rim Lighting (Crisp Ivory Leather + Rich Navy + Amber Gum!) */}
          <ambientLight intensity={isLight ? 0.56 : 0.46} color="#fff7f0" />
          <directionalLight position={[3.8, 5.8, 5.2]} intensity={1.42} color="#fffaf4" />
          <directionalLight position={[-4.5, 2.2, 3.0]} intensity={0.68} color="#eef5ff" />
          <directionalLight position={[-5.2, 2.0, -4.2]} intensity={1.25} color="#ff8566" />
          <directionalLight position={[1.2, -4.5, 2.8]} intensity={0.85} color="#ffdfa8" />

          <Environment resolution={256} frames={1}>
            {/* Overhead crisp photographic softbox */}
            <Lightformer
              form="rect"
              intensity={1.75}
              color="#fffcf8"
              position={[0, 7, 3]}
              scale={[12, 3.5, 1]}
              target={[0, 0, 0]}
            />
            {/* Warm Sunset Horizon Accent (gives crisp rim catch on basalt ridges & crystal bezels) */}
            <Lightformer
              form="rect"
              intensity={2.2}
              color="#ff9268"
              position={[-6, 1.5, 2]}
              scale={[7, 3.5, 1]}
              target={[0, 0, 0]}
            />
            {/* Deep Rose Studio Rim */}
            <Lightformer
              form="ring"
              intensity={1.6}
              color="#e11d48"
              position={[6, 2, -2]}
              scale={5.5}
              target={[0, 0, 0]}
            />
            {/* Warm Cream Floor Bounce */}
            <Lightformer
              form="circle"
              intensity={1.25}
              color="#f9e4d0"
              position={[0, -6, 2]}
              scale={9}
              target={[0, 0, 0]}
            />
          </Environment>

          <Yonex65ChoreographyRig
            isLight={isLight}
            scrollStateRef={scrollStateRef}
            mouseRef={mouseRef}
            dragRef={dragRef}
            reducedMotion={reducedMotion}
          />

          <PostFXBoundary>
            <EffectComposer multisampling={0}>
              <Bloom
                mipmapBlur
                luminanceThreshold={1.18}
                intensity={0.28}
                radius={0.5}
              />
              <Vignette eskil={false} offset={0.28} darkness={0.32} />
              <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            </EffectComposer>
          </PostFXBoundary>
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}

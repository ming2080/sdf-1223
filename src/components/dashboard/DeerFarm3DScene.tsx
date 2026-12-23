import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BaseStationZone, CameraPoint, DeerRecord } from '../../types/deer';

export interface ProjectedPin {
  key: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ThreeCameraPreset {
  id: string;
  targetPct: { x: number; y: number };
  distance?: number;
  polarAngle?: number;
  azimuthAngle?: number;
  nonce: number;
}

export type SceneQualityMode = 'high' | 'low';

export interface PerformanceReport {
  fps: number;
  isLowSpecDevice: boolean;
  rendererName: string;
  reason?: string;
}

export interface PickedModelCoordinate {
  x: number;
  y: number;
  z: number;
  mapX: number;
  mapY: number;
}

interface DeerFarm3DSceneProps {
  baseStations: BaseStationZone[];
  cameras: CameraPoint[];
  deers: DeerRecord[];
  showDeerLayer: boolean;
  showRegionLayer: boolean;
  isPlayingTrack: boolean;
  trackProgress: number;
  cameraPreset: ThreeCameraPreset | null;
  autoCruise: boolean;
  qualityMode: SceneQualityMode;
  isDaytimeGrazing?: boolean;
  onAutoCruiseStop?: () => void;
  onPerformanceReport?: (report: PerformanceReport) => void;
  onProjectedUpdate: (positions: Record<string, ProjectedPin>) => void;
  onCanvasBackgroundClick: () => void;
  pickCoordinateMode?: boolean;
  pickedMarker?: { x: number; y: number; z: number } | null;
  onPickCoordinate?: (coord: PickedModelCoordinate) => void;
  focusMarker?: { x: number; y: number } | null;
}

/**
 * 将业务地图百分比坐标 (0-100) 映射至 Three.js 三维世界平面坐标
 */
export function mapPercentToWorldXZ(xPct: number, yPct: number): [number, number] {
  const wx = (xPct - 50) * 1.16;
  const wz = (yPct - 46) * 0.98;
  return [wx, wz];
}

/**
 * 将 Three.js 三维世界平面坐标逆映射至业务地图百分比坐标 (5-95)
 */
export function worldXZToMapPercent(wx: number, wz: number): [number, number] {
  const xPct = Math.max(5, Math.min(95, Number((wx / 1.16 + 50).toFixed(1))));
  const yPct = Math.max(5, Math.min(95, Number((wz / 0.98 + 46).toFixed(1))));
  return [xPct, yPct];
}

/**
 * 获取任意设备在三维模型上的世界坐标 (X, Y, Z)
 */
export function getEntityModelCoords(entity: {
  x?: number;
  y?: number;
  mapX?: number;
  mapY?: number;
  modelX?: number;
  modelY?: number;
  modelZ?: number;
}): { x: number; y: number; z: number } {
  if (
    typeof entity.modelX === 'number' &&
    typeof entity.modelY === 'number' &&
    typeof entity.modelZ === 'number'
  ) {
    return {
      x: Number(entity.modelX.toFixed(1)),
      y: Number(entity.modelY.toFixed(1)),
      z: Number(entity.modelZ.toFixed(1)),
    };
  }
  const pctX = entity.x ?? entity.mapX ?? 50;
  const pctY = entity.y ?? entity.mapY ?? 46;
  const [wx, wz] = mapPercentToWorldXZ(pctX, pctY);
  const wy = getTerrainHeight(wx, wz);
  return {
    x: Number(wx.toFixed(1)),
    y: Number(wy.toFixed(1)),
    z: Number(wz.toFixed(1)),
  };
}

/**
 * 获取基站在三维模型上的世界坐标 (X, Y, Z)
 */
export function getBaseStationModelCoords(
  bs: Pick<BaseStationZone, 'x' | 'y' | 'modelX' | 'modelY' | 'modelZ'>
): { x: number; y: number; z: number } {
  return getEntityModelCoords(bs);
}

/**
 * 连续地形高度函数：中心场区与道路保持平坦，北侧后山与东西两侧坡地平滑隆起，
 * 外围延伸至连绵青黛远山，与天空地平线无缝融合
 */
export function getTerrainHeight(wx: number, wz: number): number {
  const distFromCenter = Math.hypot(wx, wz);

  // 中心平坦场区包络（鹿舍庭院 + 通道 + 前门场地）
  const farmDistX = Math.max(0, Math.abs(wx) - 24);
  const farmDistZ = wz < -20 ? -20 - wz : wz > 26 ? wz - 26 : 0;
  const flatBlend = Math.min(1, Math.hypot(farmDistX * 0.08, farmDistZ * 0.075));

  // 北侧后山抬升（限制最大高度避免突兀尖峰，呈现柔和绵延山脊）
  const northDist = wz < -18 ? Math.min(95, -18 - wz) : 0;
  const northSlope = northDist > 0 ? Math.pow(northDist / 28, 1.2) * 11.2 : 0;

  // 东西山丘柔和起伏
  const hillNoise =
    Math.sin(wx * 0.085 + 0.4) * Math.cos(wz * 0.09 - 0.2) * 2.2 +
    Math.sin(wx * 0.17 - wz * 0.12) * 0.85;

  // 外围连绵远山层峦（距场区 72m 以外缓慢抬升形成环抱群山天际线，300m 后渐缓融入雾霭）
  let distantMountain = 0;
  if (distFromCenter > 68) {
    const ringFactor = Math.min(1, (distFromCenter - 68) / 85);
    const fadeEdge = distFromCenter > 240 ? Math.max(0.15, 1 - (distFromCenter - 240) / 140) : 1;
    const ridge1 = Math.sin(wx * 0.026 + 0.8) * Math.cos(wz * 0.024 - 0.5) * 0.5 + 0.5;
    const ridge2 = Math.sin(wx * 0.052 - wz * 0.044) * 0.5 + 0.5;
    // 北侧与东西侧群山更高，南侧略低保持通透视野
    const dirWeight = wz < 10 ? 1.15 : 0.65;
    distantMountain = (ridge1 * 24 + ridge2 * 9) * ringFactor * fadeEdge * dirWeight;
  }

  // 南侧国道附近压平
  const roadSuppress =
    wz > 22 && wz < 46 && Math.abs(wx) < 88
      ? Math.max(0.08, 1 - Math.sin(((wz - 22) / 24) * Math.PI) * 0.92)
      : 1;

  const coreHeight = Math.max(0, (northSlope + Math.max(0, hillNoise) * 2.1) * flatBlend * roadSuppress);
  return Math.max(0, coreHeight + distantMountain * roadSuppress);
}

const SOFTWARE_GL_REGEX = /swiftshader|llvmpipe|softpipe|mesa|microsoft basic render|lavapipe|vmware/i;
const LOW_END_GPU_REGEX = /intel\(r\)\s*(hd|uhd)\s*graphics\s*(400|500|510|520|530|600|605|610|620|630)|intel.*gma|mali-4|adreno\s*\(tm\)\s*(3|4|5)/i;

/**
 * 预检测客户端硬件配置（CPU 核数、内存、省电偏好）
 */
export function detectLowSpecEnvironment(): { isLowSpec: boolean; reason: string } {
  if (typeof navigator === 'undefined') {
    return { isLowSpec: false, reason: '' };
  }
  const cores = navigator.hardwareConcurrency || 8;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  if (cores <= 4) {
    return { isLowSpec: true, reason: `CPU核心数较低 (${cores}核)` };
  }
  if (mem <= 4) {
    return { isLowSpec: true, reason: `系统内存受限 (${mem}GB)` };
  }
  if (reducedMotion) {
    return { isLowSpec: true, reason: '系统已开启减弱动态效果' };
  }
  return { isLowSpec: false, reason: '' };
}

function detectWebGLCapability(gl: WebGLRenderingContext | WebGL2RenderingContext): {
  isSoftwareGl: boolean;
  isLowEndGpu: boolean;
  rendererName: string;
} {
  let rendererName = 'WebGL GPU';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const unmasked = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (unmasked) rendererName = unmasked;
    } else {
      rendererName = String(gl.getParameter(gl.RENDERER) || 'WebGL GPU');
    }
  } catch {
    // ignore
  }
  return {
    isSoftwareGl: SOFTWARE_GL_REGEX.test(rendererName),
    isLowEndGpu: LOW_END_GPU_REGEX.test(rendererName),
    rendererName,
  };
}

/**
 * 程序化生成柔和蓬松白云贴图（Canvas2D 多瓣羽化 + 日光顶亮底阴）
 */
function createFluffyCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 底层柔和淡灰蓝阴影云团（赋予体积厚度）
    const puffsShadow: Array<[number, number, number, number]> = [
      [128, 152, 74, 0.24],
      [82, 150, 54, 0.2],
      [174, 150, 56, 0.2],
    ];
    puffsShadow.forEach(([x, y, r, alpha]) => {
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, `rgba(182, 208, 232, ${alpha})`);
      g.addColorStop(0.6, `rgba(195, 218, 238, ${alpha * 0.55})`);
      g.addColorStop(1, 'rgba(205, 224, 240, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 主体晴日暖白蓬松云瓣
    const puffsMain: Array<[number, number, number, number]> = [
      [128, 122, 68, 0.72],
      [84, 134, 52, 0.62],
      [172, 134, 54, 0.62],
      [108, 102, 46, 0.64],
      [152, 106, 44, 0.6],
      [58, 144, 36, 0.42],
      [198, 144, 36, 0.42],
    ];
    puffsMain.forEach(([x, y, r, alpha]) => {
      const g = ctx.createRadialGradient(x, y - r * 0.18, r * 0.08, x, y, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(0.55, `rgba(246, 251, 255, ${alpha * 0.65})`);
      g.addColorStop(1, 'rgba(235, 246, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 构建 GLSL 晴朗蓝天白云穹顶（大气垂直渐变 + 太阳米氏光晕 + 柔和飘动高空卷云）
 */
function createSkyDomeMesh(sunDir: THREE.Vector3): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  geometry: THREE.SphereGeometry;
} {
  const geometry = new THREE.SphereGeometry(375, 40, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#1a6bc2') },
      uMidColor: { value: new THREE.Color('#5daee8') },
      uHorizonColor: { value: new THREE.Color('#d2eaf8') },
      uGroundColor: { value: new THREE.Color('#c2dfee') },
      uSunDirection: { value: sunDir.clone().normalize() },
      uTime: { value: 0 },
      uCloudIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDirection;
      uniform float uTime;
      uniform float uCloudIntensity;
      varying vec3 vWorldDir;

      // 轻量平滑二维值噪声（用于高空卷云丝带）
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += amp * noise(p);
          p = rot * p * 2.05 + vec2(3.1, 1.7);
          amp *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;

        // 1. 大气天穹三段自然渐变
        vec3 skyCol;
        if (h >= 0.0) {
          float t1 = pow(clamp(h * 2.35, 0.0, 1.0), 0.72);
          float t2 = pow(clamp((h - 0.14) / 0.86, 0.0, 1.0), 0.85);
          skyCol = mix(uHorizonColor, uMidColor, t1);
          skyCol = mix(skyCol, uTopColor, t2);
        } else {
          skyCol = mix(uHorizonColor, uGroundColor, clamp(-h * 4.5, 0.0, 1.0));
        }

        // 2. 晴日太阳光盘 + 柔和金色大气光晕
        float sunDot = max(dot(dir, uSunDirection), 0.0);
        float sunHalo = pow(sunDot, 10.0) * 0.24 + pow(sunDot, 64.0) * 0.35;
        float sunCore = smoothstep(0.9985, 0.9996, sunDot) * 0.9;
        skyCol += vec3(1.0, 0.95, 0.84) * sunHalo;
        skyCol += vec3(1.0, 0.98, 0.92) * sunCore;

        // 3. 高空柔和卷云与积云纹理（在天穹上方平滑投射，地平线柔和淡出）
        if (h > 0.03 && uCloudIntensity > 0.01) {
          vec2 uv = dir.xz / (h + 0.22);
          vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
          float c1 = fbm(uv * 1.15 + drift);
          float c2 = fbm(uv * 2.2 - drift * 0.6 + vec2(4.2, 1.8));
          float cloudShape = smoothstep(0.47, 0.78, c1 * 0.72 + c2 * 0.38);

          // 地平线淡出避免畸变，天顶略减密度留出清澈蓝天
          float horizonFade = smoothstep(0.03, 0.22, h);
          float zenithFade = 1.0 - smoothstep(0.68, 0.98, h) * 0.32;
          float cloudMask = cloudShape * horizonFade * zenithFade * 0.72 * uCloudIntensity;

          // 云层亮部暖白 + 暗部微蓝
          vec3 cloudLight = mix(vec3(0.90, 0.95, 0.99), vec3(1.0, 0.99, 0.96), pow(sunDot, 2.0) * 0.6 + 0.4);
          skyCol = mix(skyCol, cloudLight, clamp(cloudMask, 0.0, 0.85));
        }

        // 4. 地平线薄雾光带，确保与 Scene Fog 无缝融为一体
        float horizonMist = exp(-abs(h) * 14.0) * 0.36;
        skyCol = mix(skyCol, uHorizonColor, horizonMist);

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -10;
  return { mesh, material, geometry };
}

/**
 * 构建带屋脊与檐口的标准化养殖舍建筑
 */
function createBarnGroup(opts: {
  width: number;
  depth: number;
  wallHeight: number;
  roofHeight: number;
  wallMat: THREE.Material;
  roofMat: THREE.Material;
  trimMat: THREE.Material;
  windowMat: THREE.Material;
  ridgeAlongZ?: boolean;
}): THREE.Group {
  const group = new THREE.Group();
  const { width, depth, wallHeight, roofHeight, wallMat, roofMat, trimMat, windowMat, ridgeAlongZ } = opts;

  const plinthGeo = new THREE.BoxGeometry(width + 0.6, 0.35, depth + 0.6);
  const plinth = new THREE.Mesh(plinthGeo, trimMat);
  plinth.position.y = 0.175;
  plinth.receiveShadow = true;
  group.add(plinth);

  const wallGeo = new THREE.BoxGeometry(width, wallHeight, depth);
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 0.35 + wallHeight / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  const winCount = Math.max(2, Math.floor(width / 3.4));
  const winGeo = new THREE.BoxGeometry(1.1, 0.75, 0.12);
  for (let i = 0; i < winCount; i++) {
    const offset = -width / 2 + (width / (winCount + 1)) * (i + 1);
    const wFront = new THREE.Mesh(winGeo, windowMat);
    wFront.position.set(offset, 0.35 + wallHeight * 0.58, depth / 2 + 0.04);
    group.add(wFront);

    const wBack = new THREE.Mesh(winGeo, windowMat);
    wBack.position.set(offset, 0.35 + wallHeight * 0.58, -depth / 2 - 0.04);
    group.add(wBack);
  }

  const span = ridgeAlongZ ? width + 0.9 : depth + 0.9;
  const runLen = ridgeAlongZ ? depth + 0.8 : width + 0.8;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-span / 2, 0);
  roofShape.lineTo(0, roofHeight);
  roofShape.lineTo(span / 2, 0);
  roofShape.lineTo(span / 2 - 0.25, -0.18);
  roofShape.lineTo(0, roofHeight - 0.28);
  roofShape.lineTo(-span / 2 + 0.25, -0.18);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: runLen,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -runLen / 2);

  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  if (!ridgeAlongZ) {
    roofMesh.rotation.y = Math.PI / 2;
  }
  roofMesh.position.y = 0.32 + wallHeight;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  const ridgeGeo = ridgeAlongZ
    ? new THREE.BoxGeometry(0.32, 0.22, runLen + 0.15)
    : new THREE.BoxGeometry(runLen + 0.15, 0.22, 0.32);
  const ridge = new THREE.Mesh(ridgeGeo, trimMat);
  ridge.position.y = 0.32 + wallHeight + roofHeight;
  group.add(ridge);

  const ribCount = Math.max(4, Math.floor(runLen / 1.5));
  const ribLen = Math.hypot(span / 2, roofHeight);
  const slopeAngle = Math.atan2(roofHeight, span / 2);
  const ribGeo = new THREE.BoxGeometry(0.14, 0.08, ribLen);
  for (let i = 1; i < ribCount; i++) {
    const posAlong = -runLen / 2 + (runLen / ribCount) * i;
    [-1, 1].forEach((side) => {
      const rib = new THREE.Mesh(ribGeo, trimMat);
      if (ridgeAlongZ) {
        rib.position.set((side * span) / 4, 0.34 + wallHeight + roofHeight / 2, posAlong);
        rib.rotation.y = Math.PI / 2;
        rib.rotation.x = side * slopeAngle;
      } else {
        rib.position.set(posAlong, 0.34 + wallHeight + roofHeight / 2, (side * span) / 4);
        rib.rotation.x = -side * slopeAngle;
      }
      group.add(rib);
    });
  }

  return group;
}

/**
 * 构建复合多部件 3D 梅花鹿模型
 */
function createDeerModel(
  coatMat: THREE.Material,
  bellyMat: THREE.Material,
  antlerMat: THREE.Material,
  spotMat: THREE.Material,
  withAntlers: boolean
): THREE.Group {
  const deer = new THREE.Group();

  const bodyGeo = new THREE.CapsuleGeometry(0.36, 0.85, 6, 10);
  bodyGeo.rotateZ(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, coatMat);
  body.position.set(0, 0.92, 0);
  body.castShadow = true;
  deer.add(body);

  const bellyGeo = new THREE.BoxGeometry(0.75, 0.22, 0.44);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.position.set(0, 0.72, 0);
  deer.add(belly);

  const spotGeo = new THREE.SphereGeometry(0.065, 6, 6);
  [
    [-0.25, 1.08, 0.33],
    [0.05, 1.12, 0.34],
    [0.28, 1.04, 0.31],
    [-0.18, 1.1, -0.33],
    [0.16, 1.08, -0.34],
  ].forEach(([sx, sy, sz]) => {
    const sp = new THREE.Mesh(spotGeo, spotMat);
    sp.position.set(sx, sy, sz);
    sp.scale.set(1, 0.7, 0.4);
    deer.add(sp);
  });

  const headPivot = new THREE.Group();
  headPivot.name = 'headPivot';
  headPivot.position.set(0.48, 1.08, 0);

  const neckGeo = new THREE.CylinderGeometry(0.16, 0.23, 0.62, 8);
  const neck = new THREE.Mesh(neckGeo, coatMat);
  neck.position.set(0.14, 0.24, 0);
  neck.rotation.z = -0.38;
  neck.castShadow = true;
  headPivot.add(neck);

  const headGeo = new THREE.BoxGeometry(0.46, 0.26, 0.28);
  const head = new THREE.Mesh(headGeo, coatMat);
  head.position.set(0.34, 0.56, 0);
  head.rotation.z = -0.15;
  head.castShadow = true;
  headPivot.add(head);

  const muzzleGeo = new THREE.BoxGeometry(0.22, 0.16, 0.18);
  const muzzle = new THREE.Mesh(muzzleGeo, bellyMat);
  muzzle.position.set(0.56, 0.5, 0);
  headPivot.add(muzzle);

  const earGeo = new THREE.ConeGeometry(0.07, 0.22, 6);
  [-0.14, 0.14].forEach((ez) => {
    const ear = new THREE.Mesh(earGeo, coatMat);
    ear.position.set(0.2, 0.73, ez);
    ear.rotation.z = 0.25;
    ear.rotation.x = ez > 0 ? 0.35 : -0.35;
    headPivot.add(ear);
  });

  if (withAntlers) {
    const antlerStemGeo = new THREE.CylinderGeometry(0.025, 0.035, 0.44, 6);
    const antlerTineGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.24, 5);
    [-0.09, 0.09].forEach((az) => {
      const stem = new THREE.Mesh(antlerStemGeo, antlerMat);
      stem.position.set(0.24, 0.88, az);
      stem.rotation.z = 0.22;
      stem.rotation.x = az > 0 ? 0.22 : -0.22;
      headPivot.add(stem);

      const tine = new THREE.Mesh(antlerTineGeo, antlerMat);
      tine.position.set(0.34, 0.94, az * 1.15);
      tine.rotation.z = -0.45;
      headPivot.add(tine);
    });
  }

  deer.add(headPivot);

  const legGeo = new THREE.CylinderGeometry(0.06, 0.048, 0.72, 6);
  [
    [0.34, 0.36, 0.18],
    [0.34, 0.36, -0.18],
    [-0.36, 0.36, 0.18],
    [-0.36, 0.36, -0.18],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, coatMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    deer.add(leg);
  });

  return deer;
}

export const DeerFarm3DScene: React.FC<DeerFarm3DSceneProps> = ({
  baseStations,
  cameras,
  deers,
  showDeerLayer,
  showRegionLayer,
  isPlayingTrack,
  trackProgress,
  cameraPreset,
  autoCruise,
  qualityMode,
  isDaytimeGrazing = false,
  onAutoCruiseStop,
  onPerformanceReport,
  onProjectedUpdate,
  onCanvasBackgroundClick,
  pickCoordinateMode = false,
  pickedMarker = null,
  onPickCoordinate,
  focusMarker = null,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // 动态同步 refs（避免重建 WebGL 上下文）
  const propsRef = useRef({
    baseStations,
    cameras,
    deers,
    showDeerLayer,
    showRegionLayer,
    isPlayingTrack,
    trackProgress,
    autoCruise,
    qualityMode,
    isDaytimeGrazing,
    onAutoCruiseStop,
    onPerformanceReport,
    onProjectedUpdate,
    onCanvasBackgroundClick,
    pickCoordinateMode,
    pickedMarker,
    onPickCoordinate,
    focusMarker,
  });
  propsRef.current = {
    baseStations,
    cameras,
    deers,
    showDeerLayer,
    showRegionLayer,
    isPlayingTrack,
    trackProgress,
    autoCruise,
    qualityMode,
    isDaytimeGrazing,
    onAutoCruiseStop,
    onPerformanceReport,
    onProjectedUpdate,
    onCanvasBackgroundClick,
    pickCoordinateMode,
    pickedMarker,
    onPickCoordinate,
    focusMarker,
  };

  // 运行时画质热切换句柄
  const applyQualityRef = useRef<((mode: SceneQualityMode) => void) | null>(null);

  // 相机平滑聚焦控制 ref
  const cameraGoalRef = useRef<{
    active: boolean;
    target: THREE.Vector3;
    position: THREE.Vector3;
  }>({
    active: false,
    target: new THREE.Vector3(0, 1.5, -4),
    position: new THREE.Vector3(0, 38, 56),
  });

  useEffect(() => {
    applyQualityRef.current?.(qualityMode);
  }, [qualityMode]);

  useEffect(() => {
    if (!cameraPreset) return;
    if (cameraPreset.id === 'reset') {
      // 全景航拍：略低仰角让蓝天白云与鹿场建筑完美同框融合
      cameraGoalRef.current = {
        active: true,
        target: new THREE.Vector3(0, 1.5, -4),
        position: new THREE.Vector3(0, 38, 56),
      };
      return;
    }
    if (cameraPreset.id === 'topdown') {
      cameraGoalRef.current = {
        active: true,
        target: new THREE.Vector3(0, 0, -3),
        position: new THREE.Vector3(0, 72, 16),
      };
      return;
    }
    if (cameraPreset.id === 'mountain') {
      cameraGoalRef.current = {
        active: true,
        target: new THREE.Vector3(0, 5.5, -28),
        position: new THREE.Vector3(-12, 26, 16),
      };
      return;
    }

    const [wx, wz] = mapPercentToWorldXZ(cameraPreset.targetPct.x, cameraPreset.targetPct.y);
    const wy = getTerrainHeight(wx, wz);
    const dist = cameraPreset.distance ?? 26;
    cameraGoalRef.current = {
      active: true,
      target: new THREE.Vector3(wx, wy + 1.5, wz),
      position: new THREE.Vector3(wx + dist * 0.25, wy + dist * 0.78, wz + dist * 0.95),
    };
  }, [cameraPreset]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const envHint = detectLowSpecEnvironment();
    const initialLow = propsRef.current.qualityMode === 'low';

    // 1. 初始化 WebGLRenderer（含低配/软件 GL 降级检测）
    const renderer = new THREE.WebGLRenderer({
      antialias: !initialLow,
      powerPreference: initialLow ? 'low-power' : 'high-performance',
      alpha: false,
    });
    const gl = renderer.getContext();
    const glCap = detectWebGLCapability(gl);
    const isSoftwareGl = glCap.isSoftwareGl;
    const isLowSpecDevice = envHint.isLowSpec || glCap.isSoftwareGl || glCap.isLowEndGpu;

    const getEffectivePixelRatio = (mode: SceneQualityMode) => {
      if (isSoftwareGl || mode === 'low') return 1;
      return Math.min(window.devicePixelRatio || 1, 2);
    };

    renderer.setPixelRatio(getEffectivePixelRatio(propsRef.current.qualityMode));
    renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl && !initialLow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    // 2. 场景、蓝天白云穹顶与天际融合雾效
    const scene = new THREE.Scene();
    const horizonFogColor = new THREE.Color('#d2eaf8');
    scene.background = horizonFogColor;
    // 线性雾：105m 内生态场区清澈锐利，105~335m 远山平滑消融于蓝天地平线薄雾中
    scene.fog = new THREE.Fog('#d2eaf8', 108, 335);

    const sunDir = new THREE.Vector3(48, 56, 36).normalize();
    const { mesh: skyDome, material: skyMat, geometry: skyGeo } = createSkyDomeMesh(sunDir);
    scene.add(skyDome);

    // PMREM 环境贴图（仅标准高画质启用，低配模式自动卸载以降低显卡带宽消耗）
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = initialLow || isSoftwareGl ? null : envRT.texture;

    // 资源释放跟踪列表
    const disposables: Array<{ dispose: () => void }> = [envRT, pmrem, skyMat, skyGeo];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // 3. 相机与 OrbitControls（根据视口宽高比自动协调默认视距，确保与四周 HUD 黄金比例契合）
    const getResponsiveFov = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      if (aspect < 1.35) return 50;
      if (aspect > 2.1) return 40;
      return 45;
    };

    const width = mount.clientWidth || 1280;
    const height = mount.clientHeight || 720;
    const camera = new THREE.PerspectiveCamera(getResponsiveFov(width, height), width / height, 0.6, 520);
    // 初始优雅俯仰角：既完整展示养殖场核心布局，又在画面上方呈现约 1/3 的通透蓝天白云
    camera.position.set(0, 38, 56);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.5, -4);
    controls.enableDamping = !isSoftwareGl && !initialLow;
    controls.dampingFactor = 0.065;
    controls.minDistance = 18;
    controls.maxDistance = 115;
    controls.minPolarAngle = 0.22;
    // 允许低角度平视蓝天白云与远山融合天际线，同时防止穿地
    controls.maxPolarAngle = Math.PI / 2.09;
    controls.panSpeed = 0.85;
    controls.rotateSpeed = 0.68;
    controls.update();

    // 自动巡航闭合样条轨迹（丝滑环绕：南门全景 → 东南天际线 → 东侧茶山 → 后山放牧群 → 西南隔离舍）
    const cruisePosCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 38, 56),
        new THREE.Vector3(44, 27, 38),
        new THREE.Vector3(54, 29, -8),
        new THREE.Vector3(32, 33, -44),
        new THREE.Vector3(-28, 31, -40),
        new THREE.Vector3(-48, 26, 18),
      ],
      true,
      'centripetal'
    );
    const cruiseTargetCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.5, -4),
        new THREE.Vector3(-2, 3.0, -7),
        new THREE.Vector3(-4, 3.5, -12),
        new THREE.Vector3(-2, 2.5, -4),
        new THREE.Vector3(2, 2.5, -6),
        new THREE.Vector3(0, 2.0, -3),
      ],
      true,
      'centripetal'
    );
    let cruiseT = 0;
    const cruisePosTmp = new THREE.Vector3();
    const cruiseTargetTmp = new THREE.Vector3();

    // 用户拖拽/滚轮时自动停止巡航与预设插值，绝不抢占操作权
    let pointerDownPos = { x: 0, y: 0 };
    const stopAutoNavigation = () => {
      cameraGoalRef.current.active = false;
      if (propsRef.current.autoCruise) {
        propsRef.current.onAutoCruiseStop?.();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      stopAutoNavigation();
    };
    const onWheel = () => {
      stopAutoNavigation();
    };
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const pickTargets: THREE.Object3D[] = [];

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 5) {
        if (propsRef.current.pickCoordinateMode && propsRef.current.onPickCoordinate) {
          const rect = renderer.domElement.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          const hits = raycaster.intersectObjects(pickTargets, false);
          if (hits.length > 0) {
            const pt = hits[0].point;
            const x = Number(pt.x.toFixed(1));
            const y = Number(pt.y.toFixed(1));
            const z = Number(pt.z.toFixed(1));
            const [mapX, mapY] = worldXZToMapPercent(x, z);
            propsRef.current.onPickCoordinate({ x, y, z, mapX, mapY });
            return;
          }
        }
        propsRef.current.onCanvasBackgroundClick();
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    // WebGL 上下文丢失恢复监听
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // 4. 晴日自然照明系统（蓝天半球补光 + 明媚暖阳主光 + 山林背光轮廓）
    const hemiLight = new THREE.HemisphereLight('#bfe4ff', '#4b683b', 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff7e8', 2.15);
    sunLight.position.set(48, 56, 36);
    if (!isSoftwareGl) {
      sunLight.castShadow = !initialLow;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 175;
      sunLight.shadow.camera.left = -56;
      sunLight.shadow.camera.right = 56;
      sunLight.shadow.camera.top = 56;
      sunLight.shadow.camera.bottom = -56;
      sunLight.shadow.bias = -0.0007;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#93d5ff', 0.42);
    rimLight.position.set(-46, 26, -42);
    scene.add(rimLight);

    // 5. 构建一体化广域连绵山地地形（从核心鹿场无缝延伸至 340m 远山天际，彻底消除矩形边角）
    const buildTerrainMesh = (size: number, segs: number) => {
      const geo = track(new THREE.PlaneGeometry(size, size, segs, segs));
      geo.rotateX(-Math.PI / 2);

      const posAttr = geo.attributes.position;
      const colors = new Float32Array(posAttr.count * 3);
      const colForest = new THREE.Color('#47752e');
      const colDeepForest = new THREE.Color('#2f551f');
      const colTeaTerrace = new THREE.Color('#5a8a38');
      const colYardSand = new THREE.Color('#d9c0b0');
      const colCourtyardGrass = new THREE.Color('#779b47');
      const colDistantRidge = new THREE.Color('#5f8772');
      const colHorizonMist = new THREE.Color('#a8cce0');
      const colTemp = new THREE.Color();

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const vy = getTerrainHeight(vx, vz);
        posAttr.setY(i, vy);

        const dist = Math.hypot(vx, vz);
        const inSandPlateau =
          vx > -27.5 &&
          vx < 27.5 &&
          vz > -22 &&
          vz < 25.5 &&
          !(vx > 11 && vz < -10) &&
          !(vx < -14 && vz > 14);

        if (inSandPlateau) {
          const grain = Math.sin(vx * 0.9) * Math.cos(vz * 0.9) * 0.025;
          colTemp.copy(colYardSand).offsetHSL(0, 0, grain);
        } else {
          const terraceBand = Math.sin(vy * 1.15 + vx * 0.065) * 0.5 + 0.5;
          colTemp.copy(colForest).lerp(colDeepForest, terraceBand * 0.48);
          if (vz < -15 && Math.abs(vx) < 34 && dist < 82) {
            colTemp.lerp(colTeaTerrace, 0.42);
          }
          if (vy < 1.0 && dist < 44) {
            colTemp.lerp(colCourtyardGrass, 0.35);
          }
          // 空气透视着色：随距离由翠绿渐变为青黛远山与晴雾蓝，与地平线天光融为一体
          if (dist > 78) {
            const ridgeBlend = Math.min(1, (dist - 78) / 110);
            colTemp.lerp(colDistantRidge, ridgeBlend * 0.65);
          }
          if (dist > 175) {
            const mistBlend = Math.min(1, (dist - 175) / 145);
            colTemp.lerp(colHorizonMist, mistBlend * 0.72);
          }
        }
        colors[i * 3] = colTemp.r;
        colors[i * 3 + 1] = colTemp.g;
        colors[i * 3 + 2] = colTemp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = track(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          metalness: 0.02,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      return mesh;
    };

    // 核心精细地形（164x164 高细节）+ 广域延展群山地形（640x640 低细分无缝承接外围）
    const coreTerrain = buildTerrainMesh(164, isLowSpecDevice ? 72 : 112);
    scene.add(coreTerrain);
    pickTargets.push(coreTerrain);

    const outerTerrain = buildTerrainMesh(640, isLowSpecDevice ? 48 : 76);
    outerTerrain.position.y = -0.18;
    outerTerrain.receiveShadow = false;
    scene.add(outerTerrain);
    pickTargets.push(outerTerrain);

    // 5.5 立体漂浮白云群（多组蓬松云团环绕高空，自然微风飘动）
    const cloudGroup = new THREE.Group();
    scene.add(cloudGroup);
    const cloudTex = track(createFluffyCloudTexture());

    const cloudClusters: Array<{
      group: THREE.Group;
      speed: number;
      baseY: number;
      phase: number;
      highOnly: boolean;
    }> = [];

    let cloudSeed = 919;
    const cloudRand = () => {
      cloudSeed = (cloudSeed * 16807) % 2147483647;
      return (cloudSeed - 1) / 2147483646;
    };

    const cloudDefinitions = 20;
    for (let i = 0; i < cloudDefinitions; i++) {
      const cluster = new THREE.Group();
      const angle = (i / cloudDefinitions) * Math.PI * 2 + (cloudRand() - 0.5) * 0.25;
      const radius = 82 + cloudRand() * 145;
      const cx = Math.cos(angle) * radius;
      const cz = Math.sin(angle) * radius - 18; // 稍微偏北让默认前景能看见丰富白云
      const cy = 36 + cloudRand() * 32;

      const puffCount = 3 + Math.floor(cloudRand() * 3);
      for (let p = 0; p < puffCount; p++) {
        const spriteMat = track(
          new THREE.SpriteMaterial({
            map: cloudTex,
            color: new THREE.Color('#ffffff'),
            transparent: true,
            opacity: 0.68 + cloudRand() * 0.22,
            depthWrite: false,
            fog: true,
          })
        );
        const sprite = new THREE.Sprite(spriteMat);
        const scaleW = 24 + cloudRand() * 28;
        const scaleH = scaleW * (0.48 + cloudRand() * 0.16);
        sprite.scale.set(scaleW, scaleH, 1);
        sprite.position.set(
          (p - (puffCount - 1) / 2) * (9 + cloudRand() * 6),
          (cloudRand() - 0.35) * 4.5,
          (cloudRand() - 0.5) * 10
        );
        cluster.add(sprite);
      }

      cluster.position.set(cx, cy, cz);
      const highOnly = i % 2 === 1;
      cluster.visible = !(initialLow && highOnly);
      cloudGroup.add(cluster);
      cloudClusters.push({
        group: cluster,
        speed: 0.55 + cloudRand() * 0.85,
        baseY: cy,
        phase: cloudRand() * Math.PI * 2,
        highOnly,
      });
    }

    // 6. 场内硬化路网、草坪垫块、主走道与南侧322国道
    const roadMat = track(new THREE.MeshStandardMaterial({ color: '#a8b0ba', roughness: 0.85 }));
    const asphaltMat = track(new THREE.MeshStandardMaterial({ color: '#3b495c', roughness: 0.82 }));
    const yellowLineMat = track(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 }));
    const lawnMat = track(new THREE.MeshStandardMaterial({ color: '#759a47', roughness: 0.88 }));
    const pathMat = track(new THREE.MeshStandardMaterial({ color: '#e5d8ca', roughness: 0.86 }));

    const innerLawnGeo = track(new THREE.BoxGeometry(10.5, 0.08, 12.5));
    const innerLawn = new THREE.Mesh(innerLawnGeo, lawnMat);
    innerLawn.position.set(3.2, 0.05, -0.5);
    innerLawn.receiveShadow = true;
    scene.add(innerLawn);

    const ringPathParts: Array<[number, number, number, number]> = [
      [-1.5, -16.8, 28, 1.8],
      [-15, -2.5, 1.8, 28],
      [12.5, -2.5, 1.8, 28],
      [-1.5, 11.2, 28, 1.8],
      [-4.6, -20.5, 3.0, 9.5],
    ];
    ringPathParts.forEach(([px, pz, pw, pd]) => {
      const geo = track(new THREE.BoxGeometry(pw, 0.09, pd));
      const mesh = new THREE.Mesh(geo, pathMat);
      mesh.position.set(px, 0.055, pz);
      mesh.receiveShadow = true;
      scene.add(mesh);
    });

    const gateRoadGeo = track(new THREE.BoxGeometry(4.2, 0.1, 18));
    const gateRoad = new THREE.Mesh(gateRoadGeo, roadMat);
    gateRoad.position.set(-4.6, 0.06, 20.5);
    gateRoad.receiveShadow = true;
    scene.add(gateRoad);

    const g322Curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-82, 0.14, 33.4),
      new THREE.Vector3(-25, 0.14, 31.2),
      new THREE.Vector3(20, 0.14, 29.8),
      new THREE.Vector3(82, 0.14, 27.6),
    ]);
    const g322Geo = track(new THREE.TubeGeometry(g322Curve, 44, 2.2, 4, false));
    g322Geo.scale(1, 0.06, 1);
    const g322Mesh = new THREE.Mesh(g322Geo, asphaltMat);
    g322Mesh.receiveShadow = true;
    scene.add(g322Mesh);

    const g322CenterGeo = track(new THREE.TubeGeometry(g322Curve, 44, 0.14, 4, false));
    g322CenterGeo.scale(1, 0.15, 1);
    const g322Center = new THREE.Mesh(g322CenterGeo, yellowLineMat);
    g322Center.position.y = 0.08;
    scene.add(g322Center);

    // 7. 养殖场标准化建筑群（1-4号鹿舍 + 饲料/办公楼 + 围墙 + 通道识别龙门架）
    const wallMat = track(new THREE.MeshStandardMaterial({ color: '#ebe2d8', roughness: 0.76 }));
    const roofMat = track(new THREE.MeshStandardMaterial({ color: '#6b2c26', roughness: 0.62, metalness: 0.12 }));
    const trimMat = track(new THREE.MeshStandardMaterial({ color: '#4d3932', roughness: 0.72 }));
    const windowMat = track(new THREE.MeshStandardMaterial({ color: '#1f446e', roughness: 0.26, metalness: 0.45 }));
    const fenceWallMat = track(new THREE.MeshStandardMaterial({ color: '#cfc3b6', roughness: 0.82 }));

    const barn1 = createBarnGroup({
      width: 11.2,
      depth: 4.4,
      wallHeight: 2.3,
      roofHeight: 1.5,
      wallMat,
      roofMat,
      trimMat,
      windowMat,
    });
    barn1.position.set(-10.2, 0, -11.5);
    scene.add(barn1);

    const barn2 = createBarnGroup({
      width: 12.2,
      depth: 4.4,
      wallHeight: 2.3,
      roofHeight: 1.5,
      wallMat,
      roofMat,
      trimMat,
      windowMat,
    });
    barn2.position.set(3.8, 0, -11.5);
    scene.add(barn2);

    const barn3 = createBarnGroup({
      width: 9.2,
      depth: 4.2,
      wallHeight: 2.2,
      roofHeight: 1.4,
      wallMat,
      roofMat,
      trimMat,
      windowMat,
    });
    barn3.position.set(-9.5, 0, -1.8);
    scene.add(barn3);

    const barn4 = createBarnGroup({
      width: 8.6,
      depth: 3.8,
      wallHeight: 2.1,
      roofHeight: 1.35,
      wallMat,
      roofMat,
      trimMat,
      windowMat,
    });
    barn4.position.set(2.5, 0, 5.2);
    scene.add(barn4);

    const officeBarn = createBarnGroup({
      width: 9.8,
      depth: 3.8,
      wallHeight: 2.4,
      roofHeight: 1.4,
      wallMat,
      roofMat,
      trimMat,
      windowMat,
    });
    officeBarn.position.set(5.2, 0, 14.5);
    scene.add(officeBarn);

    const fenceSegments: Array<[number, number, number, number, number]> = [
      [-15.8, -5.0, 0.28, 12.5, 0.9],
      [-4.2, -5.0, 0.28, 12.5, 0.9],
      [10.2, -5.0, 0.28, 12.5, 0.9],
      [-9.5, 4.8, 9.6, 0.28, 0.9],
      [-9.5, 11.0, 9.6, 0.28, 0.9],
      [-14.2, 7.9, 0.28, 6.4, 0.9],
      [-4.8, 7.9, 0.28, 6.4, 0.9],
    ];
    fenceSegments.forEach(([fx, fz, fw, fd, fh]) => {
      const fGeo = track(new THREE.BoxGeometry(fw, fh, fd));
      const fMesh = new THREE.Mesh(fGeo, fenceWallMat);
      fMesh.position.set(fx, fh / 2, fz);
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      scene.add(fMesh);
    });

    // 通道识别器龙门架
    const gantryGroup = new THREE.Group();
    const [gx, gz] = mapPercentToWorldXZ(46, 26.5);
    const gantryMat = track(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.55 }));
    const gantryScreenMat = track(
      new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#0891b2', emissiveIntensity: 0.65 })
    );
    const pillarGeo = track(new THREE.BoxGeometry(0.28, 3.2, 0.28));
    [-1.4, 1.4].forEach((offsetX) => {
      const p = new THREE.Mesh(pillarGeo, gantryMat);
      p.position.set(offsetX, 1.6, 0);
      p.castShadow = true;
      gantryGroup.add(p);
    });
    const beamGeo = track(new THREE.BoxGeometry(3.2, 0.42, 0.45));
    const beam = new THREE.Mesh(beamGeo, gantryMat);
    beam.position.set(0, 3.2, 0);
    gantryGroup.add(beam);
    const signGeo = track(new THREE.BoxGeometry(2.2, 0.32, 0.5));
    const sign = new THREE.Mesh(signGeo, gantryScreenMat);
    sign.position.set(0, 3.22, 0);
    gantryGroup.add(sign);
    gantryGroup.position.set(gx, getTerrainHeight(gx, gz), gz);
    scene.add(gantryGroup);

    // 8. 实例化松树林（支持低配模式即时减少渲染实例数，无缝过渡至远山林海）
    const treePositions: Array<{ x: number; y: number; z: number; scale: number; shade: number }> = [];
    let seed = 137;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 480; i++) {
      const tx = (rand() - 0.5) * 162;
      const tz = (rand() - 0.5) * 136;

      const inCentralCompound = tx > -28 && tx < 28 && tz > -23 && tz < 25;
      const onG322Road = tz > 26 && tz < 36;
      const onWestRoad = tx < -36 && tx > -43 && tz > 5;
      if (inCentralCompound || onG322Road || onWestRoad) continue;

      const ty = getTerrainHeight(tx, tz);
      treePositions.push({
        x: tx,
        y: ty,
        z: tz,
        scale: 0.72 + rand() * 0.75,
        shade: rand(),
      });
    }

    const trunkGeo = track(new THREE.CylinderGeometry(0.14, 0.22, 1.3, 6));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#4d3826', roughness: 0.9 }));
    const foliageLowerGeo = track(new THREE.ConeGeometry(1.18, 2.5, 7));
    const foliageUpperGeo = track(new THREE.ConeGeometry(0.84, 2.0, 7));
    const foliageMat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }));

    const maxTreeCount = treePositions.length;
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTreeCount);
    const foliageLowerInst = new THREE.InstancedMesh(foliageLowerGeo, foliageMat, maxTreeCount);
    const foliageUpperInst = new THREE.InstancedMesh(foliageUpperGeo, foliageMat, maxTreeCount);
    if (!isSoftwareGl) {
      foliageLowerInst.castShadow = !initialLow;
      foliageUpperInst.castShadow = !initialLow;
    }

    const dummy = new THREE.Object3D();
    const treeColor = new THREE.Color();
    treePositions.forEach((tp, idx) => {
      dummy.position.set(tp.x, tp.y + 0.65 * tp.scale, tp.z);
      dummy.rotation.set(0, tp.shade * Math.PI * 2, 0);
      dummy.scale.setScalar(tp.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, tp.y + 2.0 * tp.scale, tp.z);
      dummy.updateMatrix();
      foliageLowerInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, tp.y + 3.2 * tp.scale, tp.z);
      dummy.updateMatrix();
      foliageUpperInst.setMatrixAt(idx, dummy.matrix);

      treeColor.setHSL(0.28 + tp.shade * 0.05, 0.54, 0.23 + tp.shade * 0.11);
      foliageLowerInst.setColorAt(idx, treeColor);
      foliageUpperInst.setColorAt(idx, treeColor.clone().offsetHSL(0, 0, 0.06));
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    foliageLowerInst.instanceMatrix.needsUpdate = true;
    foliageUpperInst.instanceMatrix.needsUpdate = true;
    if (foliageLowerInst.instanceColor) foliageLowerInst.instanceColor.needsUpdate = true;
    if (foliageUpperInst.instanceColor) foliageUpperInst.instanceColor.needsUpdate = true;

    const initialTreeCount = initialLow ? Math.floor(maxTreeCount * 0.45) : maxTreeCount;
    trunkInst.count = initialTreeCount;
    foliageLowerInst.count = initialTreeCount;
    foliageUpperInst.count = initialTreeCount;
    scene.add(trunkInst, foliageLowerInst, foliageUpperInst);

    // 9. 区域层：基站半透明覆盖圈 + 4号隔离舍红色立体线框 + 后山边界围栏
    const regionGroup = new THREE.Group();
    scene.add(regionGroup);

    const discGeo = track(new THREE.CircleGeometry(1, 36));
    discGeo.rotateX(-Math.PI / 2);
    const ringGeo = track(new THREE.RingGeometry(0.95, 1.0, 36));
    ringGeo.rotateX(-Math.PI / 2);

    const statusColorHex: Record<BaseStationZone['statusColor'], string> = {
      cyan: '#06b6d4',
      emerald: '#10b981',
      amber: '#f59e0b',
      rose: '#f43f5e',
    };

    const pulseRings: THREE.Mesh[] = [];
    propsRef.current.baseStations.forEach((bs) => {
      const coords = getBaseStationModelCoords(bs);
      const bx = coords.x;
      const by = coords.y;
      const bz = coords.z;
      const radius = bs.zoneType === 'mountain' ? 9.5 : 7.6;
      const colorHex = statusColorHex[bs.statusColor];

      const discMat = track(
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.set(bx, by + 0.08, bz);
      disc.scale.setScalar(radius);
      regionGroup.add(disc);

      const borderMat = track(
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      );
      const border = new THREE.Mesh(ringGeo, borderMat);
      border.position.set(bx, by + 0.1, bz);
      border.scale.setScalar(radius);
      regionGroup.add(border);
      pulseRings.push(border);
    });

    const alertBoxGeo = track(new THREE.BoxGeometry(9.4, 3.2, 6.2));
    const alertEdges = track(new THREE.EdgesGeometry(alertBoxGeo));
    const alertLineMat = track(new THREE.LineBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.92 }));
    const alertWireframe = new THREE.LineSegments(alertEdges, alertLineMat);
    alertWireframe.position.set(-9.5, 1.65, 7.9);
    regionGroup.add(alertWireframe);

    const mountainFencePts = [
      mapPercentToWorldXZ(22, 27),
      mapPercentToWorldXZ(33, 12),
      mapPercentToWorldXZ(50, 8),
      mapPercentToWorldXZ(68, 13),
      mapPercentToWorldXZ(77, 28),
      mapPercentToWorldXZ(64, 26),
      mapPercentToWorldXZ(46, 24),
      mapPercentToWorldXZ(29, 27),
    ].map(([mx, mz]) => new THREE.Vector3(mx, getTerrainHeight(mx, mz) + 0.35, mz));
    const mountainFenceGeo = track(new THREE.BufferGeometry().setFromPoints(mountainFencePts));
    const mountainFenceMat = track(
      new THREE.LineBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.85 })
    );
    const mountainFenceLine = new THREE.LineLoop(mountainFenceGeo, mountainFenceMat);
    regionGroup.add(mountainFenceLine);

    // 10. 物理 3D 基站立柱与摄像头立杆
    const poleGeo = track(new THREE.CylinderGeometry(0.1, 0.14, 3.6, 8));
    const poleMat = track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.55, roughness: 0.35 }));
    const beaconGeo = track(new THREE.SphereGeometry(0.24, 10, 10));
    const bsBeaconMat = track(
      new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.7 })
    );
    const camBeaconMat = track(
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.65 })
    );

    const deviceAnchors = new Map<string, THREE.Vector3>();
    propsRef.current.baseStations.forEach((bs) => {
      const coords = getBaseStationModelCoords(bs);
      const bx = coords.x;
      const by = coords.y;
      const bz = coords.z;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(bx, by + 1.8, bz);
      scene.add(pole);

      const beacon = new THREE.Mesh(beaconGeo, bsBeaconMat);
      beacon.position.set(bx, by + 3.65, bz);
      scene.add(beacon);

      deviceAnchors.set(`bs:${bs.id}`, new THREE.Vector3(bx, by + 3.9, bz));
    });

    // 坐标拾取高亮标杆（供管理页点击地图选点时实时可视化展示）
    const pickMarkerGroup = new THREE.Group();
    const pickPoleGeo = track(new THREE.CylinderGeometry(0.16, 0.22, 5.2, 12));
    const pickPoleMat = track(
      new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.65,
        roughness: 0.25,
      })
    );
    const pickPole = new THREE.Mesh(pickPoleGeo, pickPoleMat);
    pickPole.position.y = 2.6;
    pickMarkerGroup.add(pickPole);

    const pickOrbGeo = track(new THREE.SphereGeometry(0.55, 16, 16));
    const pickOrbMat = track(
      new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 1.0,
      })
    );
    const pickOrb = new THREE.Mesh(pickOrbGeo, pickOrbMat);
    pickOrb.position.y = 5.4;
    pickMarkerGroup.add(pickOrb);

    const pickRingGeo = track(new THREE.RingGeometry(1.4, 2.0, 32));
    pickRingGeo.rotateX(-Math.PI / 2);
    const pickRingMat = track(
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const pickRing = new THREE.Mesh(pickRingGeo, pickRingMat);
    pickRing.position.y = 0.16;
    pickMarkerGroup.add(pickRing);

    pickMarkerGroup.visible = false;
    scene.add(pickMarkerGroup);

    propsRef.current.cameras.forEach((cam) => {
      const coords = getEntityModelCoords(cam);
      const cx = coords.x;
      const cy = coords.y;
      const cz = coords.z;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(cx, cy + 1.4, cz);
      pole.scale.set(0.75, 0.75, 0.75);
      scene.add(pole);

      const beacon = new THREE.Mesh(beaconGeo, camBeaconMat);
      beacon.position.set(cx, cy + 2.8, cz);
      beacon.scale.setScalar(0.8);
      scene.add(beacon);

      deviceAnchors.set(`cam:${cam.id}`, new THREE.Vector3(cx, cy + 3.1, cz));
    });

    deviceAnchors.set('passage', new THREE.Vector3(gx, getTerrainHeight(gx, gz) + 3.8, gz));

    // 11. 鹿群三维模型组
    const deerLayerGroup = new THREE.Group();
    scene.add(deerLayerGroup);

    const coatMat = track(new THREE.MeshStandardMaterial({ color: '#b9784c', roughness: 0.8 }));
    const bellyMat = track(new THREE.MeshStandardMaterial({ color: '#efe0ce', roughness: 0.85 }));
    const antlerMat = track(new THREE.MeshStandardMaterial({ color: '#d8c5a8', roughness: 0.6 }));
    const spotMat = track(new THREE.MeshStandardMaterial({ color: '#fbf3e8', roughness: 0.8 }));

    const animatedDeerNodes: Array<{
      id?: string;
      group: THREE.Group;
      basePos: THREE.Vector3;
      phase: number;
      yaw: number;
      isExtraGrazing?: boolean;
    }> = [];

    const deerAnchors = new Map<string, THREE.Vector3>();
    const visibleDeers = propsRef.current.deers.slice(0, 14);

    visibleDeers.forEach((d, idx) => {
      const [dx, dz] = mapPercentToWorldXZ(d.posX, d.posY);
      const dy = getTerrainHeight(dx, dz);
      const model = createDeerModel(coatMat, bellyMat, antlerMat, spotMat, d.gender === '公');
      model.scale.setScalar(0.84);
      model.position.set(dx, dy, dz);
      const yaw = (idx * 1.15) % (Math.PI * 2);
      model.rotation.y = yaw;
      deerLayerGroup.add(model);

      animatedDeerNodes.push({
        id: d.id,
        group: model,
        basePos: new THREE.Vector3(dx, dy, dz),
        phase: idx * 0.9,
        yaw,
      });
      deerAnchors.set(`deer:${d.id}`, new THREE.Vector3(dx, dy + 1.5, dz));
    });

    const mountainHerdSpots: Array<[number, number, boolean, number]> = [
      [48, 12.5, true, 0.3],
      [49.5, 13.6, false, -0.5],
      [46.8, 13.8, false, 0.9],
      [71.5, 29.5, true, 2.2],
      [73.2, 30.8, false, 1.4],
      [70.2, 31.2, false, 2.8],
    ];
    mountainHerdSpots.forEach(([mxPct, myPct, hasAntler, yaw], idx) => {
      const [mx, mz] = mapPercentToWorldXZ(mxPct, myPct);
      const my = getTerrainHeight(mx, mz);
      const model = createDeerModel(coatMat, bellyMat, antlerMat, spotMat, hasAntler);
      model.scale.setScalar(1.02);
      model.position.set(mx, my, mz);
      model.rotation.y = yaw;
      deerLayerGroup.add(model);
      animatedDeerNodes.push({
        group: model,
        basePos: new THREE.Vector3(mx, my, mz),
        phase: idx * 1.3 + 2.0,
        yaw,
      });
    });

    // 白天出栏放牧扩展鹿群（覆盖后山 6 大放牧区与通道出坡口，随 isDaytimeGrazing 动态显隐）
    const daytimeExtraHerdGroup = new THREE.Group();
    daytimeExtraHerdGroup.visible = Boolean(propsRef.current.isDaytimeGrazing);
    const daytimeExtraSpots: Array<[number, number, boolean, number]> = [
      [23.8, 26.8, true, 0.6],
      [26.2, 23.6, false, -0.4],
      [30.2, 20.5, false, 1.1],
      [34.8, 13.8, true, 0.2],
      [36.8, 15.2, false, -0.8],
      [41.5, 15.0, true, 0.5],
      [45.8, 21.8, false, 0.1], // 刚通过通道进入后山坡道
      [47.4, 24.4, true, -0.2], // 正沿通道向北上坡出栏
      [50.8, 11.2, true, 1.9],
      [53.4, 13.8, false, 2.3],
      [58.8, 16.4, false, -1.2],
      [63.2, 14.8, true, 2.6],
      [66.4, 17.6, false, 1.8],
      [74.2, 26.4, false, -2.1],
    ];
    daytimeExtraSpots.forEach(([mxPct, myPct, hasAntler, yaw], idx) => {
      const [mx, mz] = mapPercentToWorldXZ(mxPct, myPct);
      const my = getTerrainHeight(mx, mz);
      const model = createDeerModel(coatMat, bellyMat, antlerMat, spotMat, hasAntler);
      model.scale.setScalar(0.98);
      model.position.set(mx, my, mz);
      model.rotation.y = yaw;
      daytimeExtraHerdGroup.add(model);
      animatedDeerNodes.push({
        group: model,
        basePos: new THREE.Vector3(mx, my, mz),
        phase: idx * 0.85 + 3.7,
        yaw,
        isExtraGrazing: true,
      });
    });
    deerLayerGroup.add(daytimeExtraHerdGroup);

    // 12. 放牧轨迹回放三维路径线与移动光球
    const trackCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...(() => { const [x, z] = mapPercentToWorldXZ(38, 35); return [x, getTerrainHeight(x, z) + 0.45, z] as const; })()),
      new THREE.Vector3(...(() => { const [x, z] = mapPercentToWorldXZ(44, 32); return [x, getTerrainHeight(x, z) + 0.45, z] as const; })()),
      new THREE.Vector3(...(() => { const [x, z] = mapPercentToWorldXZ(46, 26); return [x, getTerrainHeight(x, z) + 0.45, z] as const; })()),
      new THREE.Vector3(...(() => { const [x, z] = mapPercentToWorldXZ(49, 15); return [x, getTerrainHeight(x, z) + 0.45, z] as const; })()),
    ]);
    const trackTubeGeo = track(new THREE.TubeGeometry(trackCurve, 36, 0.22, 6, false));
    const trackTubeMat = track(
      new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.88 })
    );
    const trackMesh = new THREE.Mesh(trackTubeGeo, trackTubeMat);
    trackMesh.visible = false;
    scene.add(trackMesh);

    const trackerGeo = track(new THREE.SphereGeometry(0.55, 12, 12));
    const trackerMat = track(
      new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.0 })
    );
    const trackerBall = new THREE.Mesh(trackerGeo, trackerMat);
    trackerBall.visible = false;
    scene.add(trackerBall);

    // 实时画质热切换函数（无需重启 WebGL）
    const applyQualityMode = (mode: SceneQualityMode) => {
      const isLow = mode === 'low';
      renderer.setPixelRatio(getEffectivePixelRatio(mode));
      renderer.shadowMap.enabled = !isSoftwareGl && !isLow;
      sunLight.castShadow = !isSoftwareGl && !isLow;
      scene.environment = isLow || isSoftwareGl ? null : envRT.texture;
      controls.enableDamping = !isSoftwareGl && !isLow;
      skyMat.uniforms.uCloudIntensity.value = isLow ? 0.55 : 1.0;

      const targetTreeCount = isLow ? Math.floor(maxTreeCount * 0.45) : maxTreeCount;
      trunkInst.count = targetTreeCount;
      foliageLowerInst.count = targetTreeCount;
      foliageUpperInst.count = targetTreeCount;
      foliageLowerInst.castShadow = !isSoftwareGl && !isLow;
      foliageUpperInst.castShadow = !isSoftwareGl && !isLow;

      cloudClusters.forEach((c) => {
        c.group.visible = !(isLow && c.highOnly);
      });

      if (mount) {
        renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
      }
    };
    applyQualityRef.current = applyQualityMode;

    // 首次汇报设备硬件能力检测结果
    propsRef.current.onPerformanceReport?.({
      fps: 60,
      isLowSpecDevice,
      rendererName: glCap.rendererName,
      reason: glCap.isSoftwareGl
        ? '检测到软件渲染器'
        : glCap.isLowEndGpu
        ? '检测到集成低功耗显卡'
        : envHint.reason,
    });

    // ResizeObserver 自适应画布尺寸与视场角
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 1280;
      const h = mount.clientHeight || 720;
      camera.fov = getResponsiveFov(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    // 预分配投影矢量避免每帧 GC
    const projVec = new THREE.Vector3();
    const projectedMap: Record<string, ProjectedPin> = {};

    const projectAnchor = (key: string, worldPos: THREE.Vector3, vw: number, vh: number) => {
      projVec.copy(worldPos).project(camera);
      const visible = projVec.z > -1 && projVec.z < 1;
      projectedMap[key] = {
        key,
        x: (projVec.x * 0.5 + 0.5) * vw,
        y: (-projVec.y * 0.5 + 0.5) * vh,
        visible,
      };
    };

    // 13. 渲染循环（支持低配限帧降耗、自动巡航、白云漂浮、实时 FPS 监测）
    let rafId = 0;
    let disposed = false;
    let simTime = 0;
    let lastRenderTime = performance.now();
    let lastUiSync = 0;
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();

    const scheduleNext = (cb: () => void) => {
      if (isSoftwareGl && typeof (gl as WebGL2RenderingContext).fenceSync === 'function') {
        const gl2 = gl as WebGL2RenderingContext;
        const fence = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) return;
          if (fence && gl2.clientWaitSync(fence, 0, 0) !== gl2.TIMEOUT_EXPIRED) {
            gl2.deleteSync(fence);
            setTimeout(() => {
              if (!disposed) cb();
            }, 64);
          } else {
            setTimeout(poll, 16);
          }
        };
        setTimeout(poll, 32);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const cur = propsRef.current;
      const isLow = cur.qualityMode === 'low';

      // 低配流畅模式限流 ~30fps，显著降低核显/老旧电脑 CPU 与 GPU 负载
      const minInterval = isLow ? 32 : 0;
      if (minInterval > 0 && now - lastRenderTime < minInterval) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.1, (now - lastRenderTime) / 1000);
      lastRenderTime = now;
      simTime += dt;

      // 实时 FPS 滑动采样（每 2 秒向外部同步一次）
      fpsFrames += 1;
      if (now - fpsWindowStart >= 2000) {
        const measuredFps = Math.round((fpsFrames * 1000) / (now - fpsWindowStart));
        fpsFrames = 0;
        fpsWindowStart = now;
        cur.onPerformanceReport?.({
          fps: measuredFps,
          isLowSpecDevice,
          rendererName: glCap.rendererName,
        });
      }

      // 天空卷云时间推进 + 立体白云缓速飘动
      skyMat.uniforms.uTime.value = simTime;
      for (let i = 0; i < cloudClusters.length; i++) {
        const c = cloudClusters[i];
        if (!c.group.visible) continue;
        c.group.position.x += c.speed * dt;
        c.group.position.y = c.baseY + Math.sin(simTime * 0.28 + c.phase) * 0.65;
        if (c.group.position.x > 250) {
          c.group.position.x = -250;
        }
      }

      // 图层显隐联动
      deerLayerGroup.visible = cur.showDeerLayer;
      regionGroup.visible = cur.showRegionLayer;
      daytimeExtraHerdGroup.visible = Boolean(cur.isDaytimeGrazing);

      // 动态同步前 14 只追踪鹿只坐标（支持白天出栏 / 傍晚回栏平滑迁徙）
      const deerLookup = new Map<string, DeerRecord>();
      const curVisibleDeers = cur.deers.slice(0, 14);
      for (let i = 0; i < curVisibleDeers.length; i++) {
        deerLookup.set(curVisibleDeers[i].id, curVisibleDeers[i]);
      }

      for (let i = 0; i < animatedDeerNodes.length; i++) {
        const item = animatedDeerNodes[i];
        if (item.id) {
          const rec = deerLookup.get(item.id);
          if (rec) {
            const [tx, tz] = mapPercentToWorldXZ(rec.posX, rec.posY);
            const dxMove = tx - item.group.position.x;
            const dzMove = tz - item.group.position.z;
            const distSq = dxMove * dxMove + dzMove * dzMove;
            if (distSq > 0.04) {
              const stepAlpha = Math.min(1, dt * 2.2);
              const nx = item.group.position.x + dxMove * stepAlpha;
              const nz = item.group.position.z + dzMove * stepAlpha;
              const ny = getTerrainHeight(nx, nz);
              item.group.position.set(nx, ny, nz);
              item.basePos.set(nx, ny, nz);
              item.yaw = Math.atan2(-dzMove, dxMove);
              item.group.rotation.y = item.yaw;
              const anchor = deerAnchors.get(`deer:${item.id}`);
              if (anchor) anchor.set(nx, ny + 1.5, nz);
            }
          }
        } else if (item.isExtraGrazing && cur.isDaytimeGrazing && !isLow) {
          // 白天放牧鹿群沿山坡轻缓踱步采食
          const roamX = item.basePos.x + Math.sin(simTime * 0.22 + item.phase) * 1.1;
          const roamZ = item.basePos.z + Math.cos(simTime * 0.18 + item.phase * 1.1) * 0.85;
          item.group.position.set(roamX, getTerrainHeight(roamX, roamZ), roamZ);
        }
      }

      // 轨迹回放联动
      trackMesh.visible = cur.isPlayingTrack;
      trackerBall.visible = cur.isPlayingTrack;
      if (cur.isPlayingTrack) {
        const t = Math.max(0, Math.min(1, cur.trackProgress / 100));
        trackCurve.getPointAt(t, trackerBall.position);
      }

      // 相机自动巡航 vs 预设平滑聚焦
      if (cameraGoalRef.current.active) {
        camera.position.lerp(cameraGoalRef.current.position, 0.085);
        controls.target.lerp(cameraGoalRef.current.target, 0.085);
        if (
          camera.position.distanceTo(cameraGoalRef.current.position) < 0.25 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.25
        ) {
          cameraGoalRef.current.active = false;
        }
      } else if (cur.autoCruise) {
        // 电影级平滑自动巡航（约 72 秒环绕全园一周）
        cruiseT = (cruiseT + dt * 0.0138) % 1;
        cruisePosCurve.getPointAt(cruiseT, cruisePosTmp);
        cruiseTargetCurve.getPointAt(cruiseT, cruiseTargetTmp);
        const lerpAlpha = Math.min(1, dt * 1.9);
        camera.position.lerp(cruisePosTmp, lerpAlpha);
        controls.target.lerp(cruiseTargetTmp, lerpAlpha);
      }

      // 鹿群自然低头吃草/微微晃动动画（低配模式跳过次要头部插值节省 CPU）
      if (!isLow) {
        for (let i = 0; i < animatedDeerNodes.length; i++) {
          const item = animatedDeerNodes[i];
          const headPivot = item.group.getObjectByName('headPivot');
          if (headPivot) {
            headPivot.rotation.z = -0.15 + Math.sin(simTime * 1.6 + item.phase) * 0.24;
          }
          item.group.rotation.y = item.yaw + Math.sin(simTime * 0.45 + item.phase) * 0.12;
        }
      }

      // 基站信号波纹呼吸
      for (let i = 0; i < pulseRings.length; i++) {
        const ring = pulseRings[i];
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.38 + Math.sin(simTime * 2.2 + i) * 0.18;
      }

      // 坐标拾取标杆实时同步
      if (cur.pickedMarker) {
        pickMarkerGroup.visible = true;
        pickMarkerGroup.position.set(cur.pickedMarker.x, cur.pickedMarker.y, cur.pickedMarker.z);
        pickOrb.position.y = 5.4 + Math.sin(simTime * 3.2) * 0.35;
        const ringScale = 1 + Math.sin(simTime * 3.0) * 0.25;
        pickRing.scale.setScalar(ringScale);
      } else {
        pickMarkerGroup.visible = false;
      }

      controls.update();
      renderer.render(scene, camera);

      // 同步 3D->2D 屏幕点位投影（标准 ~30fps，低配 ~16fps）
      const uiSyncInterval = isLow ? 62 : 30;
      if (now - lastUiSync > uiSyncInterval) {
        lastUiSync = now;
        const vw = mount.clientWidth || 1280;
        const vh = mount.clientHeight || 720;
        deviceAnchors.forEach((vec, key) => projectAnchor(key, vec, vw, vh));
        deerAnchors.forEach((vec, key) => projectAnchor(key, vec, vw, vh));
        if (cur.focusMarker) {
          const [fx, fz] = mapPercentToWorldXZ(cur.focusMarker.x, cur.focusMarker.y);
          const fy = getTerrainHeight(fx, fz);
          projectAnchor('focus:location', new THREE.Vector3(fx, fy + 1.8, fz), vw, vh);
        } else if (projectedMap['focus:location']) {
          delete projectedMap['focus:location'];
        }
        cur.onProjectedUpdate({ ...projectedMap });
      }

      scheduleNext(tick);
    };

    tick();

    return () => {
      disposed = true;
      applyQualityRef.current = null;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className={`w-full h-full ${
          pickCoordinateMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />
      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#16344d]/90 text-sky-100 text-sm">
          <span>三维渲染上下文正在恢复中，请稍候...</span>
          <span className="text-xs text-sky-300/80">如电脑配置较低，建议切换至「低配流畅」模式</span>
        </div>
      )}
    </div>
  );
};

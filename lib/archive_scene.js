import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  FogExp2,
  FrontSide,
  Frustum,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer
} from 'three';

import { ABOUT_PHOTOS, ABOUT_STATIONS, ABOUT_TUNNEL_PHOTOS } from './about_content';
const CAMERA_PROGRESS_STIFFNESS = 90;
const CAMERA_PROGRESS_DAMPING = 19;
const EXIT_PROGRESS_STIFFNESS = 72;
const EXIT_PROGRESS_DAMPING = 17;
const EXIT_CORNER_Z = -35;
const EXIT_PAGE_X = -12;
const EXIT_TIMING = {
  turnEnd: 0.32,
  cornerEnd: 0.48,
  pageRevealStart: 0.78,
  pageRevealEnd: 0.86,
  fragmentAppearStart: 0.26,
  fragmentAppearRange: 0.22,
  fragmentAppearDuration: 0.16,
  fragmentAppearDurationJitter: 0.08,
  fragmentAppearApproachDelay: 0.08,
  fragmentGatherStart: 0.34,
  fragmentGatherStartEdgeRange: 0.16,
  fragmentGatherStartJitter: 0.08,
  fragmentGatherApproachDelay: 0.05,
  fragmentGatherEnd: 0.82,
  fragmentGatherEndEdgeRange: 0.1,
  fragmentGatherEndJitter: 0.03
};
const EXIT_PAGE_DESKTOP_HEIGHT = 6.6;
const EXIT_PAGE_MOBILE_HEIGHT = 8;
const CJK_SERIF_FONT = '"Noto Serif TC", Georgia, serif';
const STATION_TEXT_WIDTH = 2.82;
const STATION_PORTRAIT_REFERENCE_ASPECT = 390 / 844;

const CAMERA_STOPS = [
  { progress: 0, x: 0, y: 0, z: 8, roll: 0, targetX: 0, targetY: 0 },
  { progress: 0.16, x: 0.08, y: -0.04, z: 0.25, roll: -0.018, targetX: 0, targetY: 0 },
  { progress: 0.29, x: 0.16, y: 0.08, z: -4.05, roll: 0.018, targetX: 0.08, targetY: 0 },
  { progress: 0.325, x: 0, y: 0.04, z: -4.45, roll: 0.008, targetX: 0, targetY: 0 },
  { progress: 0.36, x: -0.12, y: 0, z: -4.8, roll: -0.012, targetX: -0.05, targetY: 0 },
  { progress: 0.45, x: -0.38, y: -0.12, z: -9.4, roll: -0.035, targetX: -0.1, targetY: 0.04 },
  { progress: 0.56, x: -0.12, y: 0.08, z: -11.75, roll: -0.014, targetX: -0.04, targetY: 0 },
  { progress: 0.595, x: 0, y: 0.04, z: -12.15, roll: -0.008, targetX: 0, targetY: 0 },
  { progress: 0.63, x: 0.14, y: 0, z: -12.55, roll: 0.014, targetX: 0.05, targetY: 0 },
  { progress: 0.72, x: 0.42, y: 0.14, z: -17.2, roll: 0.04, targetX: 0.12, targetY: -0.04 },
  { progress: 0.82, x: 0.12, y: -0.06, z: -19.8, roll: 0.014, targetX: 0.04, targetY: 0 },
  { progress: 0.855, x: 0, y: -0.04, z: -20.15, roll: 0.008, targetX: 0, targetY: 0 },
  { progress: 0.89, x: -0.12, y: 0, z: -20.55, roll: -0.014, targetX: -0.04, targetY: 0 },
  // 第二站停駐後只保留短距離離場，避免相機穿過文字平面後才開始左轉。
  { progress: 1, x: -0.25, y: 0.04, z: -22, roll: -0.025, targetX: 0, targetY: 0 }
];

const STATION_LAYOUTS = [
  {
    z: -8.1,
    textX: -1.24,
    photoX: 1.45,
    mainWidth: 0.98,
    mainHeight: 1.47,
    satellites: [
      { x: -3.15, y: 1.65, z: -0.65, width: 0.58, height: 0.39, rotation: -0.12 },
      { x: 3.15, y: 1.58, z: -0.9, width: 0.58, height: 0.39, rotation: 0.1 },
      { x: -3.08, y: -1.65, z: 0.3, width: 0.42, height: 0.63, rotation: 0.08 },
      { x: 3.14, y: -1.62, z: -0.35, width: 0.42, height: 0.63, rotation: -0.08 }
    ],
    mobile: { textX: 0, textY: 0.92, photoX: 0.1, photoY: -0.94, satelliteY: -1.52, scale: 0.66 }
  },
  {
    // 第二站為出口前的最後停駐位置，保留完整的轉動進場。
    z: -23.8,
    textX: -1.24,
    photoX: 1.45,
    mainWidth: 1.35,
    mainHeight: 0.9,
    satellites: [
      { x: -2.25, y: 2.15, z: -3.05, width: 0.28, height: 0.47, rotation: -0.12 },
      { x: 2.95, y: 2.4, z: -2.1, width: 0.42, height: 0.63, rotation: 0.1 },
      { x: -2.18, y: -2.15, z: -2.1, width: 0.42, height: 0.63, rotation: 0.08 },
      { x: 2.75, y: -1.9, z: -1.85, width: 0.48, height: 0.6, rotation: -0.08 }
    ],
    mobile: { textX: 0, textY: 0.64, photoX: 0.08, photoY: -0.86, satelliteY: -1.86, scale: 0.68 }
  },
];

function smoothStep(value) {
  return value * value * (3 - 2 * value);
}

function smootherStep(value) {
  return value * value * value * (value * (value * 6 - 15) + 10);
}

// 相鄰段共用同一速度，只有端點或該軸折返時才歸零。調和平均避免越過原構圖。
const CAMERA_TANGENTS = CAMERA_STOPS.map((stop, index) => {
  const previous = CAMERA_STOPS[index - 1];
  const next = CAMERA_STOPS[index + 1];
  function slope(axis) {
    if (!previous || !next) return 0;
    const incoming = (stop[axis] - previous[axis]) / (stop.progress - previous.progress);
    const outgoing = (next[axis] - stop[axis]) / (next.progress - stop.progress);
    return incoming * outgoing > 0 ? 2 * incoming * outgoing / (incoming + outgoing) : 0;
  }
  return { x: slope('x'), y: slope('y'), z: slope('z'), roll: slope('roll') };
});

function interpolateCamera(progress) {
  const endIndex = Math.max(1, CAMERA_STOPS.findIndex((stop) => stop.progress >= progress));
  const start = CAMERA_STOPS[endIndex - 1];
  const end = CAMERA_STOPS[endIndex];
  const range = end.progress - start.progress;
  const t = (progress - start.progress) / range;
  const amount = smoothStep(t);
  const tangentIn = range * t * (1 - t) ** 2;
  const tangentOut = -range * t ** 2 * (1 - t);
  function value(axis) {
    return MathUtils.lerp(start[axis], end[axis], amount)
      + tangentIn * CAMERA_TANGENTS[endIndex - 1][axis]
      + tangentOut * CAMERA_TANGENTS[endIndex][axis];
  }
  return { x: value('x'), y: value('y'), z: value('z'), roll: value('roll') };
}

function createPortalTexture(image) {
  const canvas = document.createElement('canvas');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.userData.image = image;
  texture.userData.canvas = canvas;
  return texture;
}

function updatePortalTexture(texture, width, height) {
  const canvas = texture.userData.canvas;
  const image = texture.userData.image;
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const drawX = (width - drawWidth) * 0.5;
  const drawY = (height - drawHeight) * 0.62;
  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  texture.needsUpdate = true;
}

function createPortal(texture) {
  const portal = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ map: texture, side: FrontSide })
  );
  portal.position.z = 1.5;
  return portal;
}

// Pointer parallax and camera roll can expose a sliver of tunnel even before the turn.
// Intersect all four near-plane rays with the axis-aligned portal, not just its bounding box.
function portalCoversView(portal, camera, ray) {
  const depth = camera.position.z - portal.position.z;
  // At rest the projected corners coincide with the viewport up to floating-point roundoff.
  const halfWidth = portal.scale.x * (0.5 + Number.EPSILON);
  const halfHeight = portal.scale.y * (0.5 + Number.EPSILON);
  for (let x = -1; x <= 1; x += 2) {
    for (let y = -1; y <= 1; y += 2) {
      ray.set(x, y, -1).applyMatrix4(camera.projectionMatrixInverse).applyQuaternion(camera.quaternion);
      if (depth < -ray.z || ray.z >= 0) return false;
      const distance = depth / -ray.z;
      if (Math.abs(camera.position.x + ray.x * distance) > halfWidth ||
          Math.abs(camera.position.y + ray.y * distance) > halfHeight) return false;
    }
  }
  return true;
}

// Flat cards have no overlapping front/back surfaces. Wireframe fragments still need both passes.
function createCardMaterial(options) {
  return new MeshBasicMaterial({
    transparent: true,
    fog: false,
    side: DoubleSide,
    forceSinglePass: true,
    ...options
  });
}

function createPhotoCard(texture, width, height) {
  const group = new Group();
  const border = 0.035;
  const paper = new Mesh(
    new PlaneGeometry(width + border * 2, height + border * 2),
    createCardMaterial({ color: 0xdedbd2 })
  );
  group.add(paper);

  const photo = new Mesh(
    new PlaneGeometry(width, height),
    createCardMaterial({ map: texture })
  );
  photo.position.z = 0.018;
  group.add(photo);

  return group;
}

function createTunnelPhotoCard(sourceTexture, width, height) {
  const frameWidth = width + 0.035;
  const frameHeight = height + 0.035;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(1, Math.round(canvas.width * frameHeight / frameWidth));
  const context = canvas.getContext('2d');
  context.fillStyle = '#dedbd2';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const inset = 8;
  const photoWidth = canvas.width - inset * 2;
  const photoHeight = canvas.height - inset * 2;
  const image = sourceTexture.image;
  const imageScale = Math.min(photoWidth / image.width, photoHeight / image.height);
  const drawWidth = image.width * imageScale;
  const drawHeight = image.height * imageScale;
  const drawX = inset + (photoWidth - drawWidth) * 0.5;
  const drawY = inset + (photoHeight - drawHeight) * 0.5;
  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const card = new Mesh(
    new PlaneGeometry(frameWidth, frameHeight),
    createCardMaterial({ map: texture })
  );
  card.userData.disposableTextures = [texture];
  return card;
}

function wrapCanvasText(context, phrases, maxWidth) {
  const lines = [];
  let line = '';
  for (const phrase of phrases) {
    const nextLine = line + phrase;
    if (line && context.measureText(nextLine).width > maxWidth) {
      lines.push(line.trimEnd());
      line = phrase.trimStart();
    } else {
      line = nextLine;
    }
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

function createTextTexture(layout, portrait, compact) {
  const canvas = document.createElement('canvas');
  canvas.width = compact ? 768 : 1800;
  canvas.height = compact ? 570 : 1100;
  const context = canvas.getContext('2d');
  const headingSize = compact ? 58 : 104;
  const headingTop = compact ? 137 : 285;
  const headingLineHeight = compact ? 70 : 122;
  context.font = `${headingSize}px ${CJK_SERIF_FONT}`;
  // The live archive wraps at character boundaries; short viewports still use phrase breaks.
  const heading = compact ? layout.headingPhrases : layout.headingPhrases.join('');
  const headingLines = wrapCanvasText(context, heading, compact ? 714 : 1220);

  const longestHeading = Math.max(...headingLines.map((line) => context.measureText(line).width));
  let textX = canvas.width - 210 - longestHeading;
  if (compact) textX = 24;
  else if (portrait) textX = 90;
  context.fillStyle = 'rgba(255, 255, 255, 0.58)';
  context.font = `${compact ? 37 : 64}px ${CJK_SERIF_FONT}`;
  context.letterSpacing = compact ? '3px' : '8px';
  context.fillText(layout.eyebrow, textX, compact ? 48 : 110);
  context.fillStyle = '#f5f3ed';
  context.font = `${headingSize}px ${CJK_SERIF_FONT}`;
  context.letterSpacing = compact ? '0px' : '8px';
  headingLines.forEach((line, index) => context.fillText(line, textX, headingTop + index * headingLineHeight));
  context.fillStyle = compact ? 'rgba(255, 255, 255, 0.8)' : 'rgba(255, 255, 255, 0.68)';
  context.font = `${compact ? 43 : 58}px ${CJK_SERIF_FONT}`;
  context.letterSpacing = '2px';
  const bodyTop = compact ? headingTop + (headingLines.length - 1) * headingLineHeight + 76 : 800;
  const body = compact ? layout.bodyPhrases : layout.bodyPhrases.join('');
  wrapCanvasText(context, body, compact ? 714 : 1160).forEach((line, index) => {
    context.fillText(line, textX + 4, bodyTop + index * (compact ? 56 : 54));
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createTextPanel() {
  const panel = new Mesh(
    new PlaneGeometry(1, 1),
    createCardMaterial({ depthTest: false, depthWrite: false })
  );
  // 文字必須維持在所有相框之前，避免前景小照片切斷標題造成無法閱讀。
  panel.renderOrder = 20;
  return panel;
}

function setObjectOpacity(object, opacity) {
  if (Math.abs((object.userData.renderOpacity ?? -1) - opacity) < 0.004) return;
  object.userData.renderOpacity = opacity;
  object.visible = opacity > 0;
  object.traverse((child) => {
    if (!child.material) return;
    child.material.opacity = opacity;
    child.material.depthWrite = opacity > 0.9;
  });
}

function createStation(layout, textures) {
  const station = new Group();
  station.position.z = layout.z;
  const textPanel = createTextPanel();
  const mainTexture = textures.get(layout.photo);
  const mainPhoto = createPhotoCard(mainTexture, layout.mainWidth ?? 1.12, layout.mainHeight ?? 0.86);
  mainPhoto.rotation.y = layout.photoX > 0 ? -0.08 : 0.08;

  // 周邊照片不淡出後可能在透視上穿過主內容，因此主照片停用深度測試並提高繪製順序。
  // 這只改變前後遮擋關係，不會隱藏或降低任何隧道照片與粒子的透明度。
  mainPhoto.traverse((child) => {
    if (!child.material) return;
    child.material.depthTest = false;
    child.renderOrder = 3;
  });
  station.add(textPanel, mainPhoto);
  station.userData.sourceLayout = layout;
  station.userData.baseChildren = [];
  return station;
}

function createTunnelGallery(textures, isMobile) {
  const gallery = new Group();
  const photoCount = isMobile ? 10 : 24;
  for (let index = 0; index < photoCount; index += 1) {
    const galleryScale = isMobile ? 0.48 : 0.58;
    const width = (0.18 + seededRandom(index + 101) * 0.28) * galleryScale;
    const texture = textures[index % textures.length];
    const height = width / (texture.image.width / texture.image.height);
    const photo = createTunnelPhotoCard(texture, width, height);
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const horizontalSide = index % 4 < 2;
    const side = index % 2 === 0 ? -1 : 1;
    // 背景相片固定在左右側廊與上下外圈，中央閱讀軸永遠留給站點文字和主照片。
    const baseX = isMobile
      ? side * (4.4 + seededRandom(index + 131) * 1.2)
      : horizontalSide
        ? side * (9.5 + seededRandom(index + 131) * 2)
        : side * (7.5 + seededRandom(index + 136) * 2.5);
    const baseY = isMobile
      ? (seededRandom(index + 136) - 0.5) * 5.5
      : horizontalSide
        ? (seededRandom(index + 136) - 0.5) * 7.4
        : side * (6.2 + seededRandom(index + 141) * 1.8);
    const baseZ = -2.3 - index * (28 / photoCount) - seededRandom(index + 141) * 0.45;
    photo.position.set(baseX, baseY, baseZ);
    photo.rotation.set(
      Math.sin(angle) * 0.16 + (seededRandom(index + 151) - 0.5) * 0.08,
      -Math.cos(angle) * 0.22 + (seededRandom(index + 161) - 0.5) * 0.08,
      Math.sin(angle + 0.7) * 0.18 + (seededRandom(index + 171) - 0.5) * 0.12
    );
    photo.userData.tunnelBase = {
      angle,
      x: baseX,
      y: baseY,
      rotationX: photo.rotation.x,
      rotationY: photo.rotation.y,
      rotationZ: photo.rotation.z,
      speed: 0.16 + seededRandom(index + 181) * 0.22
    };
    gallery.add(photo);
  }
  return gallery;
}

function createDustField(isMobile) {
  const pointCount = isMobile ? 90 : 225;
  const exitPointCount = isMobile ? 70 : 160;
  const positions = [];
  for (let index = 0; index < pointCount; index += 1) {
    positions.push(
      (seededRandom(index + 201) - 0.5) * (isMobile ? 5.5 : 9),
      (seededRandom(index + 211) - 0.5) * 6,
      -1 - seededRandom(index + 221) * 31
    );
  }

  // 隧道末端的粒子沿 Z 軸繼續向前，並隨深度逐步向左彎曲。
  // 相機左轉時，近粒子會比遠粒子移動更快，直接提供轉角後空間仍在延伸的視差。
  for (let index = 0; index < exitPointCount; index += 1) {
    const depth = seededRandom(index + 301);
    const angle = depth * Math.PI / 2;
    const bendRadius = isMobile ? 6.5 : 8;
    positions.push(
      -bendRadius * (1 - Math.cos(angle)) + (seededRandom(index + 311) - 0.5) * (isMobile ? 2.4 : 4.2),
      depth * 0.7 + (seededRandom(index + 321) - 0.5) * (isMobile ? 3.8 : 5.5),
      -27 - bendRadius * Math.sin(angle)
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const points = new Points(
    geometry,
    new PointsMaterial({
      color: 0xd9d4c8,
      size: isMobile ? 0.02 : 0.017,
      opacity: 0.24,
      transparent: true,
      fog: false,
      depthWrite: false,
      blending: AdditiveBlending,
      sizeAttenuation: true
    })
  );
  return points;
}

function seededRandom(seed) {
  const value = Math.sin(seed * 9283.17) * 43758.5453;
  return value - Math.floor(value);
}

function getAvifUrl(url) {
  return url.replace(/\.webp$/, '.avif');
}

function supportsAvif(url) {
  return new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = (isSupported) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(isSupported);
    };
    const timeout = window.setTimeout(() => finish(false), 1500);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = url;
  });
}

const AVIF_CACHE_KEY = 'about-avif-support';
let cachedAvifSupport = null;

function readCachedAvifSupport() {
  if (cachedAvifSupport !== null) return cachedAvifSupport;
  try {
    const stored = window.sessionStorage?.getItem(AVIF_CACHE_KEY);
    if (stored === '1') cachedAvifSupport = true;
    else if (stored === '0') cachedAvifSupport = false;
  } catch {
    // sessionStorage 不可用時忽略快取。
  }
  return cachedAvifSupport;
}

function writeCachedAvifSupport(value) {
  cachedAvifSupport = value;
  try {
    window.sessionStorage?.setItem(AVIF_CACHE_KEY, value ? '1' : '0');
  } catch {
    // sessionStorage 不可用時忽略快取。
  }
}

export async function createArchiveScene(canvas, onExitPageFrame, signal) {
  const isMobile = window.matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)').matches;
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: !isMobile,
    powerPreference: 'high-performance'
  });
  if (!context) return null;
  const criticalNames = [...new Set([...ABOUT_TUNNEL_PHOTOS, ...ABOUT_STATIONS.map((station) => station.photo)])];
  // AVIF 探測與 renderer 初始化並行：先啟動探測（快取命中直接 resolve），再做同步初始化，最後才 await。
  const cachedAvif = readCachedAvifSupport();
  const avifProbe = cachedAvif !== null
    ? Promise.resolve(cachedAvif)
    : supportsAvif(getAvifUrl(ABOUT_PHOTOS.focus)).then((supported) => {
      writeCachedAvifSupport(supported);
      return supported;
    });
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.2 : 1.5));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x070808, 1);

  const scene = new Scene();
  scene.fog = new FogExp2(0x070808, isMobile ? 0.082 : 0.068);
  const camera = new PerspectiveCamera(isMobile ? 55 : 46, 1, 0.1, 70);
  camera.position.set(0, 0, 8);

  const textureLoader = new TextureLoader();
  const photoTextures = new Map();
  async function loadTexture(url) {
    const useAvif = await avifProbe;
    signal.throwIfAborted();
    const preferredUrl = useAvif ? getAvifUrl(url) : url;
    try {
      return await textureLoader.loadAsync(preferredUrl);
    } catch (error) {
      if (preferredUrl === url || signal.aborted) throw error;
      return textureLoader.loadAsync(url);
    }
  }
  function trackTexture(name, texture) {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    photoTextures.set(name, texture);
  }
  let disposed = false;
  function disposeLoadingScene() {
    if (disposed) return;
    disposed = true;
    photoTextures.forEach((texture) => texture.dispose());
    renderer.dispose();
  }
  signal.addEventListener('abort', disposeLoadingScene, { once: true });
  try {
    await Promise.all(criticalNames.map(async (name) => {
      const texture = await loadTexture(ABOUT_PHOTOS[name]);
      if (disposed) texture.dispose();
      else trackTexture(name, texture);
    }));
    signal.throwIfAborted();
  } catch (error) {
    disposeLoadingScene();
    throw error;
  } finally {
    signal.removeEventListener('abort', disposeLoadingScene);
  }

  const portalTexture = createPortalTexture(photoTextures.get('focus').image);
  const portal = createPortal(portalTexture);
  const portalRay = new Vector3();
  const tunnel = new Group();
  // The DOM is the exit page; only its projection plane belongs to the scene math.
  const exitPage = new Object3D();
  exitPage.position.set(EXIT_PAGE_X, 0, EXIT_CORNER_Z);
  exitPage.rotation.y = Math.PI / 2;
  scene.add(portal, tunnel);

  const stations = STATION_LAYOUTS.map((layout, index) => {
    const station = createStation({ ...layout, ...ABOUT_STATIONS[index] }, photoTextures);
    // Text and main photos ignore depth and start fading in before the portal clears.
    scene.add(station);
    return station;
  });

  const tunnelGallery = createTunnelGallery(ABOUT_TUNNEL_PHOTOS.map((photo) => photoTextures.get(photo)), isMobile);
  const tunnelPhotos = tunnelGallery.children;
  const dustField = createDustField(isMobile);
  tunnel.add(tunnelGallery, dustField);

  const baseFragmentCount = isMobile ? 66 : 170;
  const approachFragmentStart = isMobile ? 108 : 220;
  const gatherOnlyStart = isMobile ? 144 : 280;
  const exitFragmentCount = Math.round(gatherOnlyStart * 1.35);
  const exitPageHeight = isMobile ? EXIT_PAGE_MOBILE_HEIGHT : EXIT_PAGE_DESKTOP_HEIGHT;
  // 手機直式紙面需要較長的顯現與推進距離，避免在出口末段才突然跳入畫面。
  const exitPageRevealStart = isMobile ? 0.64 : EXIT_TIMING.pageRevealStart;
  const exitPageRevealEnd = isMobile ? 0.82 : EXIT_TIMING.pageRevealEnd;
  let exitPageWidth = exitPageHeight;
  let exitPageCameraDistance = 8;
  const exitPageCorners = [
    new Vector3(-0.5, -0.5, 0),
    new Vector3(0.5, -0.5, 0),
    new Vector3(-0.5, 0.5, 0),
    new Vector3(0.5, 0.5, 0)
  ];
  function createFragmentMesh(count) {
    const mesh = new InstancedMesh(
      new PlaneGeometry(0.09, 0.065),
      new MeshBasicMaterial({
        color: 0xc8c4ba,
        opacity: 0.18,
        transparent: true,
        fog: false,
        wireframe: true,
        depthWrite: false,
        side: DoubleSide
      }),
      count
    );
    // 碎片每幀沿整條隧道與出口移動；停用依賴過期 bounding sphere 的整批視錐剔除。
    // Apple GPU / Safari 對臨界視錐較敏感，錯誤剔除時會讓所有線框碎片同時消失。
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return mesh;
  }

  const baseFragments = createFragmentMesh(baseFragmentCount);
  const exitFragments = createFragmentMesh(exitFragmentCount);
  const fragmentTransform = new Object3D();
  const fragmentStates = [];
  const fragmentCount = baseFragmentCount + exitFragmentCount;
  for (let index = 0; index < fragmentCount; index += 1) {
    const isExitFragment = index >= baseFragmentCount;
    const exitIndex = index - baseFragmentCount;
    const isApproachFragment = isExitFragment && exitIndex >= approachFragmentStart;
    // 新增碎片建立固定的負 X 軸接近走廊；既有碎片維持原本完整彎道分布。
    const exitDepth = isExitFragment
      ? seededRandom(exitIndex + 401) * (isApproachFragment ? 0.42 : 1)
      : 0;
    // 前兩站沿深度切成等量區間，每區只加入少量隨機偏移，避免純隨機造成大片空洞。
    const baseDepth = isExitFragment
      ? 0
      : (index + seededRandom(index + 21)) / baseFragmentCount;
    const exitAngle = exitDepth * Math.PI / 2;
    const exitBendRadius = isMobile ? 6.5 : 8;
    const fragmentIndex = isExitFragment ? exitIndex : index;
    const fragmentAngle = fragmentIndex * Math.PI * (3 - Math.sqrt(5))
      + (seededRandom(fragmentIndex + 1) - 0.5) * 0.34;
    const fragmentRadius = isApproachFragment
      ? (isMobile ? 1.2 : 2) + seededRandom(fragmentIndex + 11) * (isMobile ? 1.8 : 3.5)
      : isExitFragment
      ? (isMobile ? 2.6 : 5) + seededRandom(fragmentIndex + 11) * (isMobile ? 2.4 : 5)
      : ((isMobile ? 2.2 : 4.4) + seededRandom(fragmentIndex + 11) * (isMobile ? 1.8 : 3.8))
        * (1 + baseDepth * (isMobile ? 0.18 : 0.3));
    // 建立時將碎片固定在隧道軸外圍的橢圓環殼；最小半徑會保留中央閱讀通道。
    // 座標寫入後不再跟隨相機重算，因此前進時仍保有真實近大遠小與穿越感。
    const approachDepth = seededRandom(fragmentIndex + 481);
    const baseX = isApproachFragment
      ? MathUtils.lerp(-2.2, EXIT_PAGE_X + 1.2, approachDepth)
      : isExitFragment
      ? -exitBendRadius * (1 - Math.cos(exitAngle)) + Math.cos(fragmentAngle) * fragmentRadius
      : Math.cos(fragmentAngle) * fragmentRadius;
    const baseY = isApproachFragment
      ? Math.sin(fragmentAngle) * fragmentRadius * 0.72
      : isExitFragment
      ? exitDepth * 0.7 + Math.sin(fragmentAngle) * fragmentRadius * (isMobile ? 0.88 : 0.72)
      : Math.sin(fragmentAngle) * fragmentRadius * (isMobile ? 0.9 : 0.72);
    const baseZ = isApproachFragment
      ? EXIT_CORNER_Z + Math.cos(fragmentAngle) * fragmentRadius
      : isExitFragment
      ? -27 - exitBendRadius * Math.sin(exitAngle)
      : -0.8 - baseDepth * 25.8;
    let normalizedX = seededRandom(exitIndex + 431);
    let normalizedY = seededRandom(exitIndex + 441);
    if (isExitFragment && exitIndex % 3 === 0) {
      const edge = Math.floor(seededRandom(exitIndex + 451) * 4);
      if (edge === 0) normalizedX = 0;
      else if (edge === 1) normalizedX = 1;
      else if (edge === 2) normalizedY = 0;
      else normalizedY = 1;
    }
    const targetEdgeDistance = Math.min(
      normalizedX,
      1 - normalizedX,
      normalizedY,
      1 - normalizedY
    );
    const appearStart = EXIT_TIMING.fragmentAppearStart
      + seededRandom(index + 491) * EXIT_TIMING.fragmentAppearRange
      + (isApproachFragment ? EXIT_TIMING.fragmentAppearApproachDelay : 0);
    const state = {
      isExitFragment,
      x: baseX,
      y: baseY,
      z: baseZ,
      targetX: EXIT_PAGE_X + 0.11,
      targetY: (0.5 - normalizedY) * exitPageHeight,
      targetOffsetZ: 0.5 - normalizedX,
      rotationX: seededRandom(index + 31) * Math.PI,
      rotationY: seededRandom(index + 41) * Math.PI,
      rotationZ: seededRandom(index + 51) * Math.PI,
      speed: 0.2 + seededRandom(index + 61) * 0.35,
      scale: 0.8 + seededRandom(index + 71) * 1.5,
      targetScale: 0.9 + seededRandom(index + 81) * 1.4,
      // 出口區保留少量常駐碎片，其餘在轉彎後逐批長出，避免底部完全變空。
      basePresence: isExitFragment && exitIndex < gatherOnlyStart && seededRandom(index + 511) < 0.24 ? 1 : 0,
      appearStart,
      appearEnd: appearStart + EXIT_TIMING.fragmentAppearDuration
        + seededRandom(index + 501) * EXIT_TIMING.fragmentAppearDurationJitter,
      // 邊框先穩定、內部後補齊；每個碎片的微幅錯開可避免整片同時吸附。
      gatherStart: EXIT_TIMING.fragmentGatherStart
        + targetEdgeDistance * EXIT_TIMING.fragmentGatherStartEdgeRange
        + seededRandom(index + 461) * EXIT_TIMING.fragmentGatherStartJitter
        + (isApproachFragment ? EXIT_TIMING.fragmentGatherApproachDelay : 0),
      gatherEnd: EXIT_TIMING.fragmentGatherEnd
        + targetEdgeDistance * EXIT_TIMING.fragmentGatherEndEdgeRange
        + seededRandom(index + 471) * EXIT_TIMING.fragmentGatherEndJitter
    };
    fragmentStates.push(state);
  }
  tunnel.add(baseFragments, exitFragments);

  let progress = 0;
  let targetProgress = 0;
  let progressVelocity = 0;
  let exitProgress = 0;
  let targetExitProgress = 0;
  let exitProgressVelocity = 0;
  let isExitPageFrameActive = false;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerOffsetX = 0;
  let pointerOffsetY = 0;
  let previousRenderTime = null;
  let elapsed = 0;
  let animationFrame = null;
  let renderFrame = 0;
  let pendingBaseTime = null;
  let isPageVisible = !document.hidden;
  let isSceneInView = true;
  let isRenderingPaused = false;
  let isPortalTextureDirty = true;
  let portrait = null;
  let compactText = null;
  let lastWidth = 0;
  let lastHeight = 0;

  function handlePointerMove(event) {
    if (event.pointerType === 'touch') return;
    const x = MathUtils.clamp(event.clientX / window.innerWidth * 2 - 1, -1, 1);
    const y = MathUtils.clamp(event.clientY / window.innerHeight * 2 - 1, -1, 1);
    if (x === pointerTargetX && y === pointerTargetY) return;
    pointerTargetX = x;
    pointerTargetY = y;
    scheduleRender();
  }

  function resetPointerOffset() {
    pointerTargetX = 0;
    pointerTargetY = 0;
    scheduleRender();
  }

  // 只有具備精準游標的桌面版註冊事件；手機不建立 listener，也不執行游標視差。
  if (!isMobile) {
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', resetPointerOffset, { passive: true });
  }

  function layoutStation(station) {
    const layout = station.userData.sourceLayout;
    const [text, mainPhoto, ...satellites] = station.children;
    if (text.userData.compact !== compactText || text.userData.portrait !== portrait) {
      text.material.map?.dispose();
      text.material.map = createTextTexture(layout, portrait, compactText);
      text.material.needsUpdate = true;
      text.userData.compact = compactText;
      text.userData.portrait = portrait;
    }
    const texture = text.material.map;
    const stationScale = portrait ? layout.mobile.scale : 1;
    station.scale.setScalar(stationScale);
    // Preserve the live portrait framing at the reference aspect; scale down for taller, narrower screens.
    const portraitFit = portrait ? Math.min(1, camera.aspect / STATION_PORTRAIT_REFERENCE_ASPECT) : 1;
    const textWidth = STATION_TEXT_WIDTH * portraitFit;
    text.scale.set(textWidth, textWidth * texture.image.height / texture.image.width, 1);
    text.position.set(portrait ? layout.mobile.textX : layout.textX, portrait ? layout.mobile.textY : 0.05, 0);
    mainPhoto.position.set(portrait ? layout.mobile.photoX : layout.photoX, portrait ? layout.mobile.photoY : -0.02, 0);
    for (const photo of satellites) {
      const index = photo.userData.satelliteIndex;
      const item = layout.satellites[index];
      if (portrait) {
        const direction = index % 2 === 0 ? -1 : 1;
        photo.position.set(
          direction * 1.18 * portraitFit,
          layout.mobile.satelliteY - Math.floor(index / 2) * 0.72,
          -0.65 - index * 0.06
        );
      } else {
        photo.position.set(item.x, item.y, item.z);
      }
      photo.rotation.z = item.rotation;
    }
    station.userData.baseChildren = station.children.map((object) => ({
      object,
      x: object.position.x,
      y: object.position.y,
      rotationZ: object.rotation.z
    }));
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    portrait = width < 768 && camera.aspect < 1;
    compactText = height <= 520;
    camera.updateProjectionMatrix();
    stations.forEach(layoutStation);
    if (portal.visible) {
      updatePortalTexture(portalTexture, width, height);
      isPortalTextureDirty = false;
    } else {
      isPortalTextureDirty = true;
    }
    const portalHeight = 2 * (8 - portal.position.z) * Math.tan(MathUtils.degToRad(camera.fov / 2));
    portal.scale.set(portalHeight * camera.aspect, portalHeight, 1);
    exitPageWidth = exitPageHeight * camera.aspect;
    exitPage.scale.set(exitPageWidth, exitPageHeight, 1);
    const halfVerticalFov = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const verticalCoverDistance = exitPageHeight / (2 * halfVerticalFov);
    const horizontalCoverDistance = exitPageWidth / (2 * halfVerticalFov * camera.aspect);
    exitPageCameraDistance = Math.min(verticalCoverDistance, horizontalCoverDistance);
    scheduleRender();
  }

  function render(time = performance.now()) {
    if (disposed) return;
    const deltaSeconds = previousRenderTime === null
      ? 1 / 60
      : Math.min((time - previousRenderTime) * 0.001, 1 / 30);
    previousRenderTime = time;
    elapsed += deltaSeconds;
    const seconds = elapsed;

    // 游標只提供目標值，相機用與幀率無關的阻尼緩慢追隨，避免直接綁定座標造成抖動。
    // 進入左轉出口時逐步降低游標影響，確保既定相機路徑不被使用者輸入扭曲。
    const pointerBlend = 1 - Math.exp(-deltaSeconds * 3.6);
    pointerOffsetX += (pointerTargetX - pointerOffsetX) * pointerBlend;
    pointerOffsetY += (pointerTargetY - pointerOffsetY) * pointerBlend;

    // 捲動只更新目標進度，相機則以接近臨界阻尼的速度曲線追趕目標。
    // 距離大時彈簧力提高而加速，接近時由阻尼平順煞車；時間差上限可避免
    // 分頁切回前景後因單幀間隔過大而瞬間跳過照片或觀看點。
    const progressDistance = targetProgress - progress;
    const progressAcceleration = progressDistance * CAMERA_PROGRESS_STIFFNESS
      - progressVelocity * CAMERA_PROGRESS_DAMPING;
    progressVelocity += progressAcceleration * deltaSeconds;
    progress += progressVelocity * deltaSeconds;

    // 在極小誤差內直接落在目標，避免浮點尾差讓相機於吸附觀看點持續微動。
    if (Math.abs(progressDistance) < 0.00005 && Math.abs(progressVelocity) < 0.0005) {
      progress = targetProgress;
      progressVelocity = 0;
    }
    progress = MathUtils.clamp(progress, 0, 1);
    if ((progress === 0 && progressVelocity < 0) || (progress === 1 && progressVelocity > 0)) {
      progressVelocity = 0;
    }

    // 出口同樣以物理阻尼追隨捲動目標，保留碎片匯聚與轉彎的收束感；
    // 目標抵達終點時則在接近完成後直接收斂，讓 DOM 最終頁能穩定交接。
    const exitDistance = targetExitProgress - exitProgress;
    const exitAcceleration = exitDistance * EXIT_PROGRESS_STIFFNESS
      - exitProgressVelocity * EXIT_PROGRESS_DAMPING;
    exitProgressVelocity += exitAcceleration * deltaSeconds;
    exitProgress += exitProgressVelocity * deltaSeconds;
    if (
      (Math.abs(exitDistance) < 0.00005 && Math.abs(exitProgressVelocity) < 0.0005)
      || (targetExitProgress === 1 && exitProgress >= 0.995)
    ) {
      exitProgress = targetExitProgress;
      exitProgressVelocity = 0;
    }
    exitProgress = MathUtils.clamp(exitProgress, 0, 1);
    if ((exitProgress === 0 && exitProgressVelocity < 0) || (exitProgress === 1 && exitProgressVelocity > 0)) {
      exitProgressVelocity = 0;
    }

    const cameraState = interpolateCamera(progress);
    const turnProgress = MathUtils.clamp(exitProgress / EXIT_TIMING.turnEnd, 0, 1);
    const turnAmount = smoothStep(turnProgress);
    const cornerProgress = MathUtils.clamp(exitProgress / EXIT_TIMING.cornerEnd, 0, 1);
    const cornerAmount = smoothStep(cornerProgress);
    const approachProgress = MathUtils.clamp(
      (exitProgress - exitPageRevealStart) / (1 - exitPageRevealStart),
      0,
      1
    );
    const approachAmount = smootherStep(approachProgress);
    const exitPageReveal = smootherStep(MathUtils.clamp(
      (exitProgress - exitPageRevealStart) / (exitPageRevealEnd - exitPageRevealStart),
      0,
      1
    ));

    // 第三頁轉場直接改變 PerspectiveCamera 的世界座標與觀看方向。
    // 前 32% 完成精確 90 度左轉，48% 抵達彎角後等待碎片匯聚；頁面開始顯現時，
    // 相機才沿負 X 軸持續靠近，直到實體紙面自然覆蓋視野後再交接 DOM。
    const pointerInfluence = isMobile ? 0 : 1 - turnAmount;
    const exitCameraZ = MathUtils.lerp(cameraState.z, EXIT_CORNER_Z, cornerAmount);
    const cornerCameraX = cameraState.x - cornerAmount * (isMobile ? 0.5 : 1.2);
    const finalExitCameraX = EXIT_PAGE_X + exitPageCameraDistance;
    const exitCameraX = MathUtils.lerp(cornerCameraX, finalExitCameraX, approachAmount);
    const exitCameraY = MathUtils.lerp(cameraState.y, 0, cornerAmount);
    camera.position.set(
      exitCameraX + pointerOffsetX * 0.025 * pointerInfluence,
      exitCameraY - pointerOffsetY * 0.018 * pointerInfluence,
      exitCameraZ
    );
    const turnAngle = turnAmount * Math.PI / 2;
    const lookDirectionX = -Math.sin(turnAngle);
    const lookDirectionZ = -Math.cos(turnAngle);
    const turnPitch = Math.sin(turnAmount * Math.PI) * (isMobile ? 0.16 : 0.24);
    camera.lookAt(
      exitCameraX + lookDirectionX * 6 + pointerOffsetX * 0.04 * pointerInfluence,
      exitCameraY + turnPitch - pointerOffsetY * 0.025 * pointerInfluence,
      exitCameraZ + lookDirectionZ * 6
    );
    camera.rotation.z += cameraState.roll * (1 - turnAmount);
    portal.visible = camera.position.z > portal.position.z + 0.03;
    if (portal.visible && isPortalTextureDirty) {
      updatePortalTexture(portalTexture, canvas.clientWidth, canvas.clientHeight);
      isPortalTextureDirty = false;
    }
    tunnel.visible = !portal.visible || !portalCoversView(portal, camera, portalRay);

    if (onExitPageFrame && exitPageReveal > 0) {
      isExitPageFrameActive = true;
      camera.updateMatrixWorld();
      exitPage.updateMatrixWorld();
      const projectedCorners = exitPageCorners.map((corner) => (
        corner.clone().applyMatrix4(exitPage.matrixWorld).project(camera)
      ));
      const projectedX = projectedCorners.map((corner) => (corner.x * 0.5 + 0.5) * canvas.clientWidth);
      const projectedY = projectedCorners.map((corner) => (-corner.y * 0.5 + 0.5) * canvas.clientHeight);
      const left = Math.min(...projectedX);
      const right = Math.max(...projectedX);
      const top = Math.min(...projectedY);
      const bottom = Math.max(...projectedY);
      onExitPageFrame({
        left,
        top,
        width: right - left,
        height: bottom - top,
        approach: approachAmount,
        opacity: exitPageReveal,
        progress: exitProgress
      });
    } else if (onExitPageFrame && isExitPageFrameActive) {
      isExitPageFrameActive = false;
      onExitPageFrame({ opacity: 0, progress: exitProgress });
    }

    for (let stationIndex = 0; stationIndex < stations.length; stationIndex += 1) {
      const station = stations[stationIndex];
      const idealCameraZ = station.position.z + 4;
      const distance = Math.abs(camera.position.z - idealCameraZ);
      const hasPassedStation = camera.position.z < idealCameraZ;
      const fadeDistance = hasPassedStation ? 4.2 : 5.5;
      const opacity = smoothStep(1 - MathUtils.clamp((distance - 0.6) / fadeDistance, 0, 1));

      // 每站只有主文字與主照片負責章節切換。周邊照片維持完整不透明，
      // 避免滑動時整個空間一起淡出，讓使用者持續感受到相片隧道的深度。
      setObjectOpacity(station.children[0], opacity);
      setObjectOpacity(station.children[1], opacity);
      const baseChildren = station.userData.baseChildren;
      for (let childIndex = 0; childIndex < baseChildren.length; childIndex += 1) {
        const item = baseChildren[childIndex];
        if (childIndex >= 2) item.object.visible = tunnel.visible;
        if (!item.object.visible) continue;
        const amplitude = childIndex < 2 ? 0.012 : 0.035;
        item.object.position.x = item.x + Math.sin(seconds * 0.32 + stationIndex + childIndex) * amplitude;
        item.object.position.y = item.y + Math.cos(seconds * 0.27 + stationIndex * 1.7 + childIndex) * amplitude;
        item.object.rotation.z = item.rotationZ + Math.sin(seconds * 0.2 + childIndex) * amplitude * 0.22;
      }
    }

    // Keep the original three-frame cadence even when the portal hides several updates.
    if (renderFrame++ % 3 === 0) pendingBaseTime = seconds;
    if (!tunnel.visible) {
      renderer.render(scene, camera);
      return;
    }

    for (let index = 0; index < tunnelPhotos.length; index += 1) {
      const photo = tunnelPhotos[index];
      const base = photo.userData.tunnelBase;
      photo.position.x = base.x + Math.sin(seconds * base.speed + index) * 0.025;
      photo.position.y = base.y + Math.cos(seconds * base.speed + index) * 0.025;
      photo.rotation.x = base.rotationX + Math.sin(seconds * base.speed * 0.62 + index) * 0.012;
      photo.rotation.y = base.rotationY + Math.cos(seconds * base.speed * 0.55 + index) * 0.016;
      photo.rotation.z = base.rotationZ + Math.sin(seconds * base.speed * 0.48 + index) * 0.01;
    }
    // 隧道照片、灰塵與線框碎片只做位置和旋轉變化，不再依捲動進度淡化。
    // 其材質同時停用場景霧化，確保穿越觀看點時亮度保持穩定。
    dustField.rotation.z = Math.sin(seconds * 0.055) * 0.035;
    dustField.position.y = Math.sin(seconds * 0.11) * 0.05;

    const updateBaseFragments = pendingBaseTime !== null;
    let visibleExitCount = 0;
    for (let index = updateBaseFragments ? 0 : baseFragmentCount; index < fragmentStates.length; index += 1) {
      const state = fragmentStates[index];
      if (state.isExitFragment && !state.basePresence && exitProgress <= state.appearStart) continue;
      const fragmentReveal = state.isExitFragment
        ? smootherStep(MathUtils.clamp(
          (exitProgress - state.appearStart) / (state.appearEnd - state.appearStart),
          0,
          1
        ))
        : 1;
      const fragmentPresence = state.isExitFragment
        ? MathUtils.lerp(state.basePresence, 1, fragmentReveal)
        : 1;
      const fragmentGather = state.isExitFragment
        ? smootherStep(MathUtils.clamp(
          (exitProgress - state.gatherStart) / (state.gatherEnd - state.gatherStart),
          0,
          1
        ))
        : 0;
      const driftAmount = state.isExitFragment ? 1 - fragmentGather : 1;
      const fragmentTime = state.isExitFragment ? seconds : pendingBaseTime;
      let fragmentX = state.x + Math.sin(fragmentTime * state.speed + index) * 0.12 * driftAmount;
      let fragmentY = state.y + Math.cos(fragmentTime * state.speed * 0.8 + index) * 0.1 * driftAmount;
      let fragmentZ = state.z;
      let rotationX = state.rotationX + fragmentTime * state.speed * 0.2 * driftAmount;
      let rotationY = state.rotationY + fragmentTime * state.speed * 0.28 * driftAmount;
      let rotationZ = state.rotationZ + fragmentTime * state.speed * 0.16 * driftAmount;
      let fragmentScale = state.scale;

      // 使用者所指的粒子是線框長方形。左轉開始後，末端實例會逐步移到頁面表面、
      // 轉成與紙面平行並形成輪廓；小點灰塵不再參與頁面匯聚。
      if (state.isExitFragment) {
        fragmentX = MathUtils.lerp(fragmentX, state.targetX, fragmentGather);
        fragmentY = MathUtils.lerp(fragmentY, state.targetY, fragmentGather);
        fragmentZ = MathUtils.lerp(fragmentZ, EXIT_CORNER_Z + state.targetOffsetZ * exitPageWidth, fragmentGather);
        rotationX = MathUtils.lerp(rotationX, 0, fragmentGather);
        rotationY = MathUtils.lerp(rotationY, Math.PI / 2, fragmentGather);
        rotationZ = MathUtils.lerp(rotationZ, 0, fragmentGather);
        fragmentScale = MathUtils.lerp(fragmentScale, state.targetScale, fragmentGather);
      }

      fragmentTransform.position.set(
        fragmentX,
        fragmentY,
        fragmentZ
      );
      fragmentTransform.rotation.set(
        rotationX,
        rotationY,
        rotationZ
      );
      fragmentTransform.scale.setScalar(fragmentScale * fragmentPresence);
      fragmentTransform.updateMatrix();
      if (state.isExitFragment) exitFragments.setMatrixAt(visibleExitCount++, fragmentTransform.matrix);
      else baseFragments.setMatrixAt(index, fragmentTransform.matrix);
    }
    if (updateBaseFragments) baseFragments.instanceMatrix.needsUpdate = true;
    pendingBaseTime = null;
    // Pack in the original blend order; shrinking count also hides fragments on reverse scroll.
    exitFragments.count = visibleExitCount;
    exitFragments.instanceMatrix.clearUpdateRanges();
    exitFragments.instanceMatrix.addUpdateRange(0, visibleExitCount * exitFragments.instanceMatrix.itemSize);
    exitFragments.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function scheduleRender() {
    if (disposed || animationFrame !== null || !isPageVisible || !isSceneInView || isRenderingPaused) return;
    animationFrame = window.requestAnimationFrame(animate);
  }

  function animate(time) {
    animationFrame = null;
    if (disposed || !isPageVisible || !isSceneInView || isRenderingPaused) return;
    render(time);
    const cameraMoving = progress !== targetProgress || exitProgress !== targetExitProgress;
    const pointerMoving = !isMobile && exitProgress < EXIT_TIMING.turnEnd &&
      (Math.abs(pointerTargetX - pointerOffsetX) > 0.001 || Math.abs(pointerTargetY - pointerOffsetY) > 0.001);
    if (cameraMoving || pointerMoving) scheduleRender();
    else previousRenderTime = null;
  }

  function setProgress(nextProgress, immediate = false) {
    targetProgress = MathUtils.clamp(nextProgress, 0, 1);
    if (immediate) {
      progress = targetProgress;
      progressVelocity = 0;
    }
    scheduleRender();
  }

  function setExitProgress(nextProgress, immediate = false) {
    targetExitProgress = MathUtils.clamp(nextProgress, 0, 1);
    if (immediate) {
      exitProgress = targetExitProgress;
      exitProgressVelocity = 0;
    }
    scheduleRender();
  }

  function setRenderingPaused(shouldPause) {
    if (isRenderingPaused === shouldPause) return;
    isRenderingPaused = shouldPause;
    if (shouldPause && animationFrame !== null) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = null;
      return;
    }
    if (!shouldPause) resumeRendering();
  }

  function resumeRendering() {
    previousRenderTime = null;
    scheduleWarmup();
    scheduleRender();
  }

  function handleVisibilityChange() {
    isPageVisible = !document.hidden;
    if (isPageVisible) resumeRendering();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const sceneObserver = new IntersectionObserver(([entry]) => {
    isSceneInView = entry.isIntersecting;
    if (isSceneInView) resumeRendering();
  });
  sceneObserver.observe(canvas.closest('.obscura') ?? canvas);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  // Upload in small batches while the entrance is on screen. Keep meshes, not maps:
  // a resize can replace a text texture before its turn. A fast scroll still renders normally.
  const pendingUploads = [];
  let warmupFrame = null;
  function canWarmTextures() {
    return !disposed && isPageVisible && isSceneInView && portal.visible && pendingUploads.length > 0;
  }

  function scheduleWarmup() {
    if (canWarmTextures()) warmupFrame ??= window.requestAnimationFrame(warmTextures);
  }

  function queueUpload(mesh) {
    if (disposed || !portal.visible) return;
    pendingUploads.push(mesh);
    scheduleWarmup();
  }

  function preparePhoto(photo) {
    if (!portal.visible) return;
    const mesh = photo.children[1];
    // Keep the original image as the upload source. See lib/about-texture-warmup.adr.md.
    mesh.material.map.image.decode().then(() => queueUpload(mesh), () => {});
  }

  function warmTextures() {
    warmupFrame = null;
    if (!canWarmTextures()) return;
    const deadline = performance.now() + 4;
    do {
      renderer.initTexture(pendingUploads.shift().material.map);
    } while (pendingUploads.length && performance.now() < deadline);
    scheduleWarmup();
  }

  try {
    resize();
    renderer.compile(scene, camera);
  } catch (error) {
    destroy();
    throw error;
  }
  camera.updateMatrixWorld();
  tunnelGallery.updateMatrixWorld();
  const view = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  );
  queueUpload(portal);
  for (const photo of tunnelPhotos) {
    if (view.intersectsObject(photo)) queueUpload(photo);
  }
  for (const station of stations) {
    queueUpload(station.children[0]);
    preparePhoto(station.children[1]);
    const layout = station.userData.sourceLayout;
    layout.satellitePhotos.forEach((name, index) => {
      void loadTexture(ABOUT_PHOTOS[name]).then((texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        trackTexture(name, texture);
        const item = layout.satellites[index];
        const photo = createPhotoCard(texture, item.width, item.height);
        photo.userData.satelliteIndex = index;
        photo.scale.setScalar(isMobile ? 0.6 : 0.52);
        station.add(photo);
        layoutStation(station);
        preparePhoto(photo);
        scheduleRender();
      }, () => {
        // Satellites are decorative; a failed image leaves its position empty.
      });
    });
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
    if (warmupFrame !== null) window.cancelAnimationFrame(warmupFrame);
    resizeObserver.disconnect();
    sceneObserver.disconnect();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    if (!isMobile) {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', resetPointerOffset);
    }
    scene.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
      object.geometry?.dispose();
      object.material?.dispose();
      object.userData.disposableTextures?.forEach((texture) => texture.dispose());
    });
    stations.forEach((station) => station.children[0].material.map?.dispose());
    portalTexture.dispose();
    photoTextures.forEach((texture) => texture.dispose());
    renderer.dispose();
  }

  return { setProgress, setExitProgress, setRenderingPaused, destroy };
}

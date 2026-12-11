import * as THREE from '/vendor/three/three.module.js';

const RITUAL_MOODS = {
  aromatherapy: {
    label: 'Aromatherapy journey',
    bg: 0x162d2a,
    fog: 0x162d2a,
    keyColor: 0xffd9a0,
    fillColor: 0x89b3a3,
    rimColor: 0xc2d4c0,
    particleColor: 0xf4cf8b,
    speed: 0.35,
  },
  herbal: {
    label: 'Herbal leaf healing',
    bg: 0x1a332a,
    fog: 0x1a332a,
    keyColor: 0xdbe9b8,
    fillColor: 0x6ea07e,
    rimColor: 0xb08d57,
    particleColor: 0xb8e0a8,
    speed: 0.45,
  },
  evening: {
    label: 'Evening relax flow',
    bg: 0x111f21,
    fog: 0x111f21,
    keyColor: 0xffb978,
    fillColor: 0x5c7f8a,
    rimColor: 0xd4a96a,
    particleColor: 0xffc88a,
    speed: 0.22,
  },
};

export function initSanctuary3D() {
  const container = document.getElementById('sanctuaryStage');
  const fallbackImg = document.getElementById('sanctuaryFallback');
  const moodLabel = document.getElementById('sanctuaryMoodLabel');
  const buttons = Array.from(document.querySelectorAll('.ritual-btn'));
  if (!container) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return;
  }

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || 600, container.clientHeight || 400);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  let currentMood = RITUAL_MOODS.aromatherapy;
  scene.background = new THREE.Color(currentMood.bg);
  scene.fog = new THREE.FogExp2(currentMood.fog, 0.085);

  const camera = new THREE.PerspectiveCamera(
    42,
    (container.clientWidth || 600) / (container.clientHeight || 400),
    0.1,
    50
  );
  camera.position.set(0, 2.35, 5.4);
  camera.lookAt(0, 0.55, 0);

  // Three-point studio lighting
  const ambientLight = new THREE.AmbientLight(0xdbe7e0, 0.45);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(currentMood.keyColor, 2.2);
  keyLight.position.set(3.5, 5.0, 3.2);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(currentMood.fillColor, 0.9);
  fillLight.position.set(-4.0, 2.5, 2.0);
  scene.add(fillLight);

  const rimLight = new THREE.PointLight(currentMood.rimColor, 3.0, 12);
  rimLight.position.set(0, 2.2, -3.2);
  scene.add(rimLight);

  // Sanctuary group
  const group = new THREE.Group();
  scene.add(group);

  // Calm water/stone basin mirror
  const basinGeo = new THREE.CylinderGeometry(2.65, 2.75, 0.16, 48);
  const basinMat = new THREE.MeshStandardMaterial({
    color: 0x162b28,
    roughness: 0.18,
    metalness: 0.35,
  });
  const basin = new THREE.Mesh(basinGeo, basinMat);
  basin.position.y = -0.1;
  group.add(basin);

  const ringGeo = new THREE.TorusGeometry(2.65, 0.045, 16, 64);
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb08d57,
    roughness: 0.28,
    metalness: 0.82,
  });
  const basinRim = new THREE.Mesh(ringGeo, brassMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = -0.02;
  group.add(basinRim);

  // Stacked basalt massage stones
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x2a312e,
    roughness: 0.52,
    metalness: 0.08,
  });

  function createStone(radius, scaleY, yPos, xOffset = 0, zOffset = 0, rotY = 0) {
    const geo = new THREE.SphereGeometry(radius, 36, 24);
    const mesh = new THREE.Mesh(geo, stoneMat);
    mesh.scale.set(1.18, scaleY, 0.96);
    mesh.position.set(xOffset, yPos, zOffset);
    mesh.rotation.y = rotY;
    return mesh;
  }

  group.add(createStone(0.86, 0.44, 0.32, -0.35, 0.1, 0.25));
  group.add(createStone(0.62, 0.45, 0.85, -0.34, 0.08, -0.4));
  group.add(createStone(0.42, 0.48, 1.24, -0.32, 0.09, 0.6));
  group.add(createStone(0.32, 0.44, 1.54, -0.32, 0.09, 0.15));

  // Brass aromatherapy oil vessel beside the stones
  const vesselGeo = new THREE.CylinderGeometry(0.28, 0.38, 0.56, 32);
  const vessel = new THREE.Mesh(vesselGeo, brassMat);
  vessel.position.set(0.95, 0.26, 0.42);
  group.add(vessel);

  const neckGeo = new THREE.CylinderGeometry(0.11, 0.17, 0.2, 24);
  const neck = new THREE.Mesh(neckGeo, brassMat);
  neck.position.set(0.95, 0.62, 0.42);
  group.add(neck);

  // Floating botanical aroma motes
  const particleCount = 65;
  const positions = new Float32Array(particleCount * 3);
  const phases = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.4 + Math.random() * 2.1;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 0.1 + Math.random() * 2.6;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    phases[i] = Math.random() * Math.PI * 2;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: currentMood.particleColor,
    size: 0.065,
    transparent: true,
    opacity: 0.8,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  group.add(particles);

  // Subtle concentric ripple ring on water
  const rippleGeo = new THREE.RingGeometry(1.1, 1.13, 48);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xc2d4c0,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });
  const ripple = new THREE.Mesh(rippleGeo, rippleMat);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.005;
  group.add(ripple);

  // Pointer orbit interaction
  let dragging = false;
  let lastX = 0;
  let targetRotY = 0.2;
  let currentRotY = 0.2;

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    targetRotY += dx * 0.008;
  });

  // Mood switcher
  let targetBg = new THREE.Color(currentMood.bg);
  let targetKey = new THREE.Color(currentMood.keyColor);
  let targetFill = new THREE.Color(currentMood.fillColor);
  let targetParticle = new THREE.Color(currentMood.particleColor);

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-ritual');
      const next = RITUAL_MOODS[key];
      if (!next) return;
      currentMood = next;
      targetBg = new THREE.Color(next.bg);
      targetKey = new THREE.Color(next.keyColor);
      targetFill = new THREE.Color(next.fillColor);
      targetParticle = new THREE.Color(next.particleColor);
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (moodLabel) moodLabel.textContent = next.label;
    });
  });

  // Mount canvas & hide static fallback smoothly
  container.insertBefore(canvas, container.firstChild);
  if (fallbackImg) fallbackImg.hidden = true;

  let rafId = null;
  let contextLost = false;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (fallbackImg) fallbackImg.hidden = false;
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    if (fallbackImg) fallbackImg.hidden = true;
    animate();
  });

  const resizeObserver = new ResizeObserver(() => {
    const w = container.clientWidth || 600;
    const h = container.clientHeight || 400;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(container);

  const clock = new THREE.Clock();
  function animate() {
    if (contextLost) return;
    rafId = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    if (!dragging) {
      targetRotY += 0.0018 * currentMood.speed * 2;
    }
    currentRotY += (targetRotY - currentRotY) * 0.06;
    group.rotation.y = currentRotY;

    // Smooth mood color transitions
    scene.background.lerp(targetBg, 0.04);
    scene.fog.color.lerp(targetBg, 0.04);
    keyLight.color.lerp(targetKey, 0.04);
    fillLight.color.lerp(targetFill, 0.04);
    particleMat.color.lerp(targetParticle, 0.04);

    // Floating essence particles
    const posAttr = particleGeo.getAttribute('position');
    for (let i = 0; i < particleCount; i++) {
      let y = posAttr.getY(i) + 0.0045 * currentMood.speed;
      if (y > 2.8) y = 0.12;
      posAttr.setY(i, y);
      const x = posAttr.getX(i) + Math.sin(t + phases[i]) * 0.0015;
      posAttr.setX(i, x);
    }
    posAttr.needsUpdate = true;

    // Breathing water ripple
    const rScale = 0.8 + ((t * 0.35) % 1) * 1.15;
    ripple.scale.set(rScale, rScale, 1);
    rippleMat.opacity = Math.max(0, 0.36 * (1 - ((t * 0.35) % 1)));

    renderer.render(scene, camera);
  }

  animate();
}

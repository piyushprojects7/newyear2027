import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface MidnightSceneProps {
  scrollProgressRef: React.MutableRefObject<number>;
  pulseRef: React.MutableRefObject<number>;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uScroll;
  uniform float uPulse;
  uniform vec2 uPointer;
  uniform vec2 uResolution;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      val += amp * noise(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec2 uv = vUv;
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 p = (uv - 0.5) * aspect;
    p += uPointer * 0.08;

    float t = uTime * 0.09;

    // Deep royal midnight base
    vec3 abyss = vec3(0.018, 0.036, 0.095);
    vec3 midnight = vec3(0.045, 0.095, 0.235);
    vec3 cobalt = vec3(0.16, 0.34, 0.78);
    vec3 auroraGold = vec3(0.92, 0.74, 0.42);
    vec3 roseWarm = vec3(0.68, 0.32, 0.52);

    vec3 col = mix(abyss, midnight, smoothstep(0.0, 1.0, uv.y * 0.85 + 0.1));

    // Domain-warped flowing aurora ribbons
    vec2 q = vec2(
      fbm(p * 1.45 + vec2(t, uScroll * 1.1)),
      fbm(p * 1.45 + vec2(5.2, 1.3) - t * 0.7)
    );
    float n = fbm(p * 1.9 + 2.2 * q + vec2(-t * 0.4, uScroll * 1.6));

    // Upper cobalt silk glow
    float ribbon1 = smoothstep(0.28, 0.82, n) * smoothstep(-0.65, 0.45, p.y);
    col += cobalt * ribbon1 * (0.36 + 0.14 * sin(uScroll * 3.14159));

    // Warm champagne & twilight glow behind center/horizon
    float radial = exp(-dot(p * vec2(0.85, 1.15), p * vec2(0.85, 1.15)) * 2.2);
    col += auroraGold * radial * (0.14 + 0.08 * smoothstep(0.2, 0.9, uScroll) + uPulse * 0.24);

    // Subtle dusk violet-rose silk accent drifting with scroll
    float ribbon2 = smoothstep(0.45, 0.92, fbm(p * 1.6 - q * 1.8 + vec2(t * 0.6, -uScroll * 1.4)));
    col += roseWarm * ribbon2 * (0.14 + 0.08 * cos(uScroll * 4.0));

    // Gentle vignette darkening right near corners for legibility
    float vig = smoothstep(1.35, 0.25, length((uv - 0.5) * vec2(1.45, 1.25)));
    col *= mix(0.62, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  precision highp float;

  attribute vec3 aBurst;
  attribute vec3 aSpiral;
  attribute vec3 aInfinity;
  attribute vec3 aBokeh;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;

  uniform float uTime;
  uniform float uScroll;
  uniform float uPulse;
  uniform float uPixelRatio;
  uniform vec2 uPointer;

  varying vec3 vColor;
  varying float vAlpha;

  vec3 rotateY(vec3 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
  }

  vec3 rotateX(vec3 v, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
  }

  void main() {
    // 4-stage smooth morphing driven by scroll progress (0..1)
    float s = clamp(uScroll, 0.0, 1.0);
    float w1 = smoothstep(0.06, 0.34, s);
    float w2 = smoothstep(0.36, 0.66, s);
    float w3 = smoothstep(0.68, 0.96, s);

    vec3 pos = mix(aBurst, aSpiral, w1);
    pos = mix(pos, aInfinity, w2);
    pos = mix(pos, aBokeh, w3);

    // Subtle organic breathing & firework drift
    float burstBreath = 1.0 + 0.07 * sin(uTime * 0.85 + aSeed * 6.2831);
    pos *= mix(burstBreath, 1.0, w1);
    pos *= 1.0 + uPulse * 0.16;

    // Gentle upward float in bokeh/celebration stage
    pos.y += w3 * sin(uTime * 0.55 + aSeed * 12.0) * 0.25;
    pos.x += cos(uTime * 0.4 + aSeed * 15.0) * 0.04;

    // Cinematic continuous rotation shaped per stage
    float rotYAngle = uTime * 0.11 + s * 2.4 + uPointer.x * 0.32;
    float rotXAngle = 0.16 * sin(uTime * 0.22) + (w2 - w3) * 0.35 + uPointer.y * 0.22;
    pos = rotateY(pos, rotYAngle);
    pos = rotateX(pos, rotXAngle);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float dist = max(-mvPosition.z, 1.2);
    float twinkle = 0.68 + 0.32 * sin(uTime * (2.2 + aSeed * 2.6) + aSeed * 40.0);
    float baseSize = aSize * (1.0 + w3 * 0.45);
    gl_PointSize = clamp(baseSize * uPixelRatio * (185.0 / dist) * (0.85 + 0.25 * twinkle), 1.5, 42.0);

    vColor = aColor * (0.9 + 0.35 * twinkle + uPulse * 0.65);
    vAlpha = (0.48 + 0.46 * twinkle) * smoothstep(22.0, 4.0, dist);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    // Smooth HDR bokeh glow + crisp bright star core
    float halo = exp(-r * r * 14.0);
    float core = exp(-r * r * 68.0);
    float alpha = (halo * 0.72 + core * 0.95) * vAlpha;

    vec3 finalColor = mix(vColor, vec3(1.0, 0.98, 0.93), core * 0.65);
    gl_FragColor = vec4(finalColor * (1.0 + core * 0.55), alpha);
  }
`;

const TRAIL_VERTEX_SHADER = /* glsl */ `
  precision highp float;
  attribute float aProgress;
  uniform float uTime;
  uniform float uScroll;
  varying float vProgress;
  varying float vFade;

  void main() {
    vProgress = aProgress;
    // Fade firework light-trails gracefully as user scrolls past the hero
    vFade = smoothstep(0.62, 0.04, uScroll);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const TRAIL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uPhase;
  varying float vProgress;
  varying float vFade;

  void main() {
    // Traveling spark head moving outward along each curved firework ray
    float head = fract(uTime * 0.22 + uPhase);
    float trail = smoothstep(0.42, 0.0, head - vProgress) * step(vProgress, head);
    float glow = (0.14 + trail * 0.9) * sin(vProgress * 3.14159);
    vec3 col = mix(uColorA, uColorB, vProgress);
    gl_FragColor = vec4(col * (1.0 + trail * 0.9), glow * vFade * 0.78);
  }
`;

export function MidnightScene({ scrollProgressRef, pulseRef }: MidnightSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setFallback(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    const getSize = () => ({
      width: window.innerWidth,
      height: window.innerHeight,
    });

    const initialSize = getSize();
    const isMobile = initialSize.width < 640;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75);

    renderer.setPixelRatio(dpr);
    renderer.setSize(initialSize.width, initialSize.height);
    renderer.setClearColor(0x050b1c, 1);
    renderer.domElement.className = 'scene-canvas';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, initialSize.width / initialSize.height, 0.1, 80);
    camera.position.set(0, 0.1, isMobile ? 9.4 : 7.8);

    // ---- 1. Flowing Midnight Aurora Sky Quad ----
    const skyGeo = new THREE.PlaneGeometry(2, 2);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uPulse: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uResolution: { value: new THREE.Vector2(initialSize.width, initialSize.height) },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      depthWrite: false,
      depthTest: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.frustumCulled = false;
    skyMesh.renderOrder = -10;
    scene.add(skyMesh);

    // ---- 2. Morphing 4-Stage GPU Particle System ----
    const count = isMobile ? 1800 : 3200;
    const burstPos = new Float32Array(count * 3);
    const spiralPos = new Float32Array(count * 3);
    const infinityPos = new Float32Array(count * 3);
    const bokehPos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);

    const cChampagne = new THREE.Color(0xf3cf84);
    const cWarmGold = new THREE.Color(0xffb961);
    const cPearl = new THREE.Color(0xfff6e5);
    const cCobalt = new THREE.Color(0x5b8cff);
    const cIce = new THREE.Color(0x9bc0ff);

    const rayCount = isMobile ? 48 : 72;
    const rayDirs: THREE.Vector3[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let r = 0; r < rayCount; r++) {
      const y = 1 - (r / (rayCount - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * r;
      rayDirs.push(new THREE.Vector3(Math.cos(theta) * rad, y, Math.sin(theta) * rad));
    }

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const seed = Math.random();
      seeds[i] = seed;

      // Stage 1: Slow-shutter Champagne Firework Crown Burst
      const dir = rayDirs[i % rayCount];
      const along = Math.pow(Math.random(), 0.72); // denser near spark outer halo
      const rBurst = 0.55 + along * 3.85;
      const gravityDrop = along * along * 0.82;
      const jitter = (1 - along) * 0.08 + 0.05;
      const isAmbientStar = i > count * 0.82;

      if (isAmbientStar) {
        const sr = 3.8 + Math.random() * 6.5;
        const st = Math.random() * Math.PI * 2;
        const sp = Math.acos(2 * Math.random() - 1);
        burstPos[i3] = sr * Math.sin(sp) * Math.cos(st);
        burstPos[i3 + 1] = sr * Math.sin(sp) * Math.sin(st);
        burstPos[i3 + 2] = sr * Math.cos(sp) - 1.5;
      } else {
        burstPos[i3] = dir.x * rBurst + (Math.random() - 0.5) * jitter;
        burstPos[i3 + 1] = dir.y * rBurst - gravityDrop + 0.45 + (Math.random() - 0.5) * jitter;
        burstPos[i3 + 2] = dir.z * rBurst * 0.82 + (Math.random() - 0.5) * jitter;
      }

      // Stage 2: Rising Golden Double-Helix Ribbon Spiral
      const strand = i % 2 === 0 ? 0 : Math.PI;
      const tSpiral = (i / count) * Math.PI * 7.5;
      const sHeight = ((i / count) - 0.5) * 7.8;
      const sRad = 1.65 + Math.sin(tSpiral * 0.65) * 0.85 + (Math.random() - 0.5) * 0.45;
      spiralPos[i3] = Math.cos(tSpiral + strand) * sRad;
      spiralPos[i3 + 1] = sHeight + (Math.random() - 0.5) * 0.28;
      spiralPos[i3 + 2] = Math.sin(tSpiral + strand) * sRad;

      // Stage 3: Interlocking 3D Infinity Chain Loop (Lemniscate ribbon)
      const u = (i / count) * Math.PI * 2;
      const denom = 1 + Math.sin(u) * Math.sin(u);
      const scaleInf = 3.55;
      const xInf = (scaleInf * Math.cos(u)) / denom;
      const yInf = (scaleInf * Math.sin(u) * Math.cos(u)) / denom;
      const zInf = Math.sin(u * 2.0) * 0.65;
      const tubeSpread = (Math.random() - 0.5) * 0.58;
      const tubeAngle = Math.random() * Math.PI * 2;
      infinityPos[i3] = xInf + Math.cos(tubeAngle) * tubeSpread;
      infinityPos[i3 + 1] = yInf + Math.sin(tubeAngle) * tubeSpread;
      infinityPos[i3 + 2] = zInf + Math.sin(tubeAngle * 1.7) * tubeSpread * 0.9;

      // Stage 4: Celebratory Expansive Bokeh Halo
      const bAngle = Math.random() * Math.PI * 2;
      const bRad = 1.9 + Math.pow(Math.random(), 0.7) * 5.6;
      bokehPos[i3] = Math.cos(bAngle) * bRad;
      bokehPos[i3 + 1] = (Math.random() - 0.5) * 6.8;
      bokehPos[i3 + 2] = Math.sin(bAngle) * bRad * 0.65 - 0.8;

      // Color curation: warm champagne sparks + crisp pearl cores + cobalt accents
      const pick = Math.random();
      const chosen =
        pick < 0.36
          ? cChampagne
          : pick < 0.56
            ? cWarmGold
            : pick < 0.74
              ? cPearl
              : pick < 0.9
                ? cCobalt
                : cIce;

      colors[i3] = chosen.r;
      colors[i3 + 1] = chosen.g;
      colors[i3 + 2] = chosen.b;

      sizes[i] = isAmbientStar
        ? 0.08 + Math.random() * 0.12
        : 0.12 + Math.pow(Math.random(), 2.2) * 0.42;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
    particleGeo.setAttribute('aBurst', new THREE.BufferAttribute(burstPos, 3));
    particleGeo.setAttribute('aSpiral', new THREE.BufferAttribute(spiralPos, 3));
    particleGeo.setAttribute('aInfinity', new THREE.BufferAttribute(infinityPos, 3));
    particleGeo.setAttribute('aBokeh', new THREE.BufferAttribute(bokehPos, 3));
    particleGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    particleGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const particleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uPulse: { value: 0 },
        uPixelRatio: { value: dpr },
        uPointer: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // ---- 3. Luminous Curved Firework Light-Trails (Hero depth) ----
    const trailGroup = new THREE.Group();
    const trailGeos: THREE.BufferGeometry[] = [];
    const trailMats: THREE.ShaderMaterial[] = [];
    const segments = 24;

    for (let r = 0; r < rayCount; r++) {
      const dir = rayDirs[r];
      const positions = new Float32Array((segments + 1) * 3);
      const progress = new Float32Array(segments + 1);
      const rayLength = 2.9 + (r % 5) * 0.38;

      for (let s = 0; s <= segments; s++) {
        const p = s / segments;
        const idx = s * 3;
        const dist = 0.25 + p * rayLength;
        const drop = p * p * 0.78;
        positions[idx] = dir.x * dist;
        positions[idx + 1] = dir.y * dist - drop + 0.45;
        positions[idx + 2] = dir.z * dist * 0.82;
        progress[s] = p;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
      trailGeos.push(geo);

      const isCobaltRay = r % 4 === 0;
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uScroll: { value: 0 },
          uPhase: { value: (r / rayCount) * 1.4 },
          uColorA: { value: new THREE.Color(isCobaltRay ? 0x4c7dff : 0xe8c67d) },
          uColorB: { value: new THREE.Color(isCobaltRay ? 0xa6c8ff : 0xfff3d1) },
        },
        vertexShader: TRAIL_VERTEX_SHADER,
        fragmentShader: TRAIL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      trailMats.push(mat);

      trailGroup.add(new THREE.Line(geo, mat));
    }
    scene.add(trailGroup);

    // ---- 4. Pointer & Resize Handling ----
    const targetPointer = new THREE.Vector2(0, 0);
    const currentPointer = new THREE.Vector2(0, 0);

    const handlePointerMove = (e: PointerEvent) => {
      targetPointer.x = (e.clientX / window.innerWidth - 0.5) * 2.0;
      targetPointer.y = -(e.clientY / window.innerHeight - 0.5) * 2.0;
    };

    const handleResize = () => {
      const { width, height } = getSize();
      const mobile = width < 640;
      const nextDpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
      camera.aspect = width / height;
      camera.position.z = mobile ? 9.4 : 7.8;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      renderer.setPixelRatio(nextDpr);
      skyMat.uniforms.uResolution.value.set(width, height);
      particleMat.uniforms.uPixelRatio.value = nextDpr;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    // ---- Animation Loop ----
    let rafId = 0;
    const clock = new THREE.Clock();
    let smoothedScroll = 0;
    let smoothedPulse = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      const targetScroll = Math.min(Math.max(scrollProgressRef.current, 0), 1);
      smoothedScroll += (targetScroll - smoothedScroll) * 0.065;

      // Decay any triggered celebratory spark pulse smoothly
      if (pulseRef.current > 0.001) {
        pulseRef.current *= 0.92;
      } else {
        pulseRef.current = 0;
      }
      smoothedPulse += (pulseRef.current - smoothedPulse) * 0.18;

      currentPointer.lerp(targetPointer, 0.045);

      skyMat.uniforms.uTime.value = elapsed;
      skyMat.uniforms.uScroll.value = smoothedScroll;
      skyMat.uniforms.uPulse.value = smoothedPulse;
      skyMat.uniforms.uPointer.value.copy(currentPointer);

      particleMat.uniforms.uTime.value = elapsed;
      particleMat.uniforms.uScroll.value = smoothedScroll;
      particleMat.uniforms.uPulse.value = smoothedPulse;
      particleMat.uniforms.uPointer.value.copy(currentPointer);

      trailGroup.rotation.y = elapsed * 0.11 + smoothedScroll * 2.4 + currentPointer.x * 0.32;
      trailGroup.rotation.x = 0.16 * Math.sin(elapsed * 0.22) + currentPointer.y * 0.22;
      const trailScale = 1.0 + 0.07 * Math.sin(elapsed * 0.85) + smoothedScroll * 0.35;
      trailGroup.scale.setScalar(trailScale);

      for (let i = 0; i < trailMats.length; i++) {
        trailMats[i].uniforms.uTime.value = elapsed;
        trailMats[i].uniforms.uScroll.value = smoothedScroll;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);

      skyGeo.dispose();
      skyMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      trailGeos.forEach((g) => g.dispose());
      trailMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef, pulseRef]);

  return (
    <div className="scene-backdrop" aria-hidden="true">
      {fallback ? (
        <div className="scene-fallback">
          <div className="scene-fallback-ring" />
        </div>
      ) : (
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      )}
      <div className="scene-vignette" />
    </div>
  );
}

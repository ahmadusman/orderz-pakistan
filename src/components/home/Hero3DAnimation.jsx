import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { ShoppingCart, Check } from 'lucide-react';

/**
 * 3D hero animation with true depth layering.
 *
 * Two WebGL canvases share one scene:
 *  - BACK canvas sits BEHIND the phone frame (negative z-index)
 *  - FRONT canvas sits IN FRONT of the phone frame (z-30)
 *
 * Each frame, every sprite's world-space Z is evaluated: objects with
 * Z > 0 (toward camera) render on the front canvas (in front of the phone),
 * objects with Z < 0 (away from camera) render on the back canvas (behind
 * the phone). The phone frame (opaque DOM) naturally occludes the burger
 * while it's behind, creating a real "orbiting around the phone" effect.
 *
 * Sequence: burger starts in FRONT, orbits at a 30° inclination leaving a
 * glowing trail, passes BEHIND the phone, re-emerges in front, completes one
 * full circle, flies to the centre, bursts into fireworks, and shows an
 * "Added to Cart!" badge. Loops continuously.
 */
export default function Hero3DAnimation() {
  const backMountRef = useRef(null);
  const frontMountRef = useRef(null);
  const [showCart, setShowCart] = useState(false);

  useEffect(() => {
    const backMount = backMountRef.current;
    const frontMount = frontMountRef.current;
    if (!backMount || !frontMount) return;

    const getW = (el) => el.clientWidth || 400;
    const getH = (el) => el.clientHeight || 600;

    // Shared scene + camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      50,
      getW(frontMount) / getH(frontMount),
      0.1,
      100
    );
    camera.position.set(0, 0, 7);

    // Tilt the orbit 30° on X so the circle reads as 3D
    const group = new THREE.Group();
    group.rotation.x = THREE.MathUtils.degToRad(30);
    scene.add(group);

    // Two renderers — one per canvas
    function makeRenderer(mount) {
      const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      r.setSize(getW(mount), getH(mount));
      r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      mount.appendChild(r.domElement);
      return r;
    }
    const frontRenderer = makeRenderer(frontMount);
    const backRenderer = makeRenderer(backMount);

    // --- Texture helpers ---
    function emojiTexture(emoji, size = 256) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.font = `${size * 0.72}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emoji, size / 2, size / 2 + size * 0.02);
      return new THREE.CanvasTexture(c);
    }

    function glowTexture(hex) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      const color = '#' + hex.toString(16).padStart(6, '0');
      g.addColorStop(0, color);
      g.addColorStop(0.35, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    }

    // --- Burger ---
    const burgerTex = emojiTexture('🍔');
    const burger = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: burgerTex, transparent: true })
    );
    burger.scale.set(0.78, 0.78, 0.78);
    burger.renderOrder = 10;
    group.add(burger);

    // --- Glowing neon orbit ring (replaces comet trail) ---
    // A tilted, multi-filament halo of light following the burger's orbit,
    // with a magenta → white → neon-green gradient and four-pointed sparkle
    // stars along the brightest edges.
    const radius = 1.95; // shared with the orbit state machine below
    const ring = [];      // light filament sprites
    const ringStars = []; // four-pointed sparkle sprites
    let ringOpacity = 1;

    const ringGlowTex = glowTexture(0xffffff); // single shared white glow

    function ringColorAt(angle) {
      const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const stops = [
        { a: 0,               c: new THREE.Color('#39ff14') }, // neon green (right)
        { a: Math.PI / 2,     c: new THREE.Color('#ffffff') }, // white (top)
        { a: Math.PI,         c: new THREE.Color('#ff1493') }, // hot magenta (left)
        { a: 3 * Math.PI / 2, c: new THREE.Color('#ffffff') }, // white (bottom)
        { a: Math.PI * 2,     c: new THREE.Color('#39ff14') },
      ];
      let prev = stops[0], next = stops[1];
      for (let i = 0; i < stops.length - 1; i++) {
        if (a >= stops[i].a && a <= stops[i + 1].a) {
          prev = stops[i]; next = stops[i + 1]; break;
        }
      }
      const t = (a - prev.a) / (next.a - prev.a);
      return prev.c.clone().lerp(next.c, t);
    }

    function starTexture() {
      const s = 128;
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d');
      const cx = s / 2, cy = s / 2;
      // soft outer bloom
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // four-pointed star
      ctx.translate(cx, cy);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      const outer = s * 0.44, inner = s * 0.09;
      for (let i = 0; i < 4; i++) {
        const a1 = (i / 4) * Math.PI * 2;
        const a2 = a1 + Math.PI / 4;
        ctx.lineTo(Math.cos(a1) * outer, Math.sin(a1) * outer);
        ctx.lineTo(Math.cos(a2) * inner, Math.sin(a2) * inner);
      }
      ctx.closePath();
      ctx.fill();
      return new THREE.CanvasTexture(c);
    }
    const ringStarTex = starTexture();

    function buildRing() {
      const FILAMENTS = 80;
      for (let layer = 0; layer < 2; layer++) {
        const rOff = layer === 0 ? 0 : 0.07;
        for (let i = 0; i < FILAMENTS; i++) {
          const angle = (i / FILAMENTS) * Math.PI * 2;
          const color = ringColorAt(angle);
          const p = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: ringGlowTex,
              transparent: true,
              opacity: 0.5,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              color,
            })
          );
          p.position.set(
            Math.cos(angle) * (radius + rOff),
            Math.sin(angle) * (radius + rOff),
            Math.sin(angle * 2) * 0.18
          );
          const sz = 0.24 + Math.random() * 0.1;
          p.scale.set(sz * 1.8, sz * 0.8, 1);
          p.userData.baseOpacity = 0.4 + Math.random() * 0.35;
          p.userData.twinkle = Math.random() * Math.PI * 2;
          group.add(p);
          ring.push(p);
        }
      }
      const STARS = 16;
      for (let i = 0; i < STARS; i++) {
        const angle = (i / STARS) * Math.PI * 2 + Math.random() * 0.12;
        const p = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: ringStarTex,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        p.position.set(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius,
          Math.sin(angle * 2) * 0.18
        );
        const sz = 0.3 + Math.random() * 0.2;
        p.scale.set(sz, sz, 1);
        p.userData.twinkle = Math.random() * Math.PI * 2;
        p.userData.twinkleSpeed = 0.04 + Math.random() * 0.08;
        group.add(p);
        ringStars.push(p);
      }
    }
    buildRing();

    // --- Fireworks ---
    const fireworks = [];
    const fwColors = [0xff6b6b, 0xfeca57, 0x48dbfb, 0xff9ff3, 0x54a0ff, 0x5f27cd, 0x1dd1a1, 0xfff200];
    function spawnFireworks() {
      for (let i = 0; i < 110; i++) {
        const color = fwColors[i % fwColors.length];
        const p = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTexture(color),
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        p.scale.set(0.32, 0.32, 0.32);
        p.position.set(0, 0, 0.25);
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.028 + Math.random() * 0.055;
        p.userData = {
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1.0,
        };
        group.add(p);
        fireworks.push(p);
      }
    }

    // --- Depth-based visibility for dual-canvas layering ---
    // The phone plane is at world Z = 0.
    // Front canvas (in front of phone): show sprites with Z > -0.03
    // Back canvas  (behind phone):      show sprites with Z <= 0.03
    // The small overlap prevents a 1-frame pop exactly at Z = 0.
    const _v = new THREE.Vector3();
    function applyVisibility(isFrontPass) {
      burger.getWorldPosition(_v);
      burger.visible = isFrontPass ? _v.z > -0.03 : _v.z <= 0.03;

      for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        p.getWorldPosition(_v);
        p.visible = isFrontPass ? _v.z > -0.03 : _v.z <= 0.03;
      }
      for (let i = 0; i < ringStars.length; i++) {
        const p = ringStars[i];
        p.getWorldPosition(_v);
        p.visible = isFrontPass ? _v.z > -0.03 : _v.z <= 0.03;
      }
      for (let i = 0; i < fireworks.length; i++) {
        const p = fireworks[i];
        p.getWorldPosition(_v);
        p.visible = isFrontPass ? _v.z > -0.03 : _v.z <= 0.03;
      }
    }

    // --- Animation state machine ---
    let phase = 'orbit'; // orbit -> center -> fireworks -> pause -> orbit
    const startProgress = 0.25; // begin at the TOP (clearly in front)
    let progress = startProgress;
    let timer = 0;
    let frame = 0;
    const orbitSpeed = 0.011;
    let animId;

    function setBurgerFromProgress() {
      const angle = progress * Math.PI * 2;
      burger.position.x = Math.cos(angle) * radius;
      burger.position.y = Math.sin(angle) * radius;
      burger.position.z = Math.sin(angle * 2) * 0.18;
    }

    function animate() {
      animId = requestAnimationFrame(animate);
      frame++;

      // Twinkle ring filaments + sparkle stars, fade with phase
      const ringTarget = phase === 'orbit' ? 1 : 0;
      ringOpacity += (ringTarget - ringOpacity) * 0.08;
      group.rotation.z += 0.0015; // gentle in-plane spin of the halo
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        p.userData.twinkle += 0.16;
        const tw = 0.7 + Math.sin(p.userData.twinkle) * 0.3;
        p.material.opacity = p.userData.baseOpacity * tw * ringOpacity;
      }
      for (let i = 0; i < ringStars.length; i++) {
        const p = ringStars[i];
        p.userData.twinkle += p.userData.twinkleSpeed;
        const tw = 0.45 + Math.sin(p.userData.twinkle) * 0.55;
        p.material.opacity = tw * ringOpacity;
      }

      // Update firework particles
      for (let i = fireworks.length - 1; i >= 0; i--) {
        const p = fireworks[i];
        p.position.x += p.userData.vx;
        p.position.y += p.userData.vy;
        p.userData.vy -= 0.0014; // gravity
        p.userData.life -= 0.017;
        p.material.opacity = p.userData.life;
        p.scale.multiplyScalar(0.984);
        if (p.userData.life <= 0) {
          group.remove(p);
          p.material.dispose();
          fireworks.splice(i, 1);
        }
      }

      if (phase === 'orbit') {
        progress += orbitSpeed;
        setBurgerFromProgress();
        // One full revolution from the start position
        if (progress >= startProgress + 1) {
          phase = 'center';
        }
      } else if (phase === 'center') {
        burger.position.x *= 0.8;
        burger.position.y *= 0.8;
        burger.position.z *= 0.8;
        burger.scale.multiplyScalar(1.04);
        burger.material.rotation += 0.15;
        if (Math.abs(burger.position.x) < 0.04) {
          burger.position.set(0, 0, 0.25);
          burger.material.rotation = 0;
          spawnFireworks();
          setShowCart(true);
          phase = 'fireworks';
          timer = 0;
        }
      } else if (phase === 'fireworks') {
        timer++;
        if (fireworks.length === 0 && timer > 40) {
          phase = 'pause';
          timer = 0;
        }
      } else if (phase === 'pause') {
        timer++;
        burger.scale.multiplyScalar(0.95);
        burger.material.opacity = Math.max(0, burger.material.opacity - 0.06);
        if (timer > 55) {
          setShowCart(false);
          progress = startProgress;
          burger.scale.set(0.78, 0.78, 0.78);
          burger.material.opacity = 1;
          burger.material.rotation = 0;
          setBurgerFromProgress();
          phase = 'orbit';
        }
      }

      // Render BACK canvas (behind phone): sprites with Z <= 0.03
      applyVisibility(false);
      backRenderer.render(scene, camera);

      // Render FRONT canvas (in front of phone): sprites with Z > -0.03
      applyVisibility(true);
      frontRenderer.render(scene, camera);
    }

    setBurgerFromProgress();
    animate();

    const onResize = () => {
      const w = getW(frontMount);
      const h = getH(frontMount);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      frontRenderer.setSize(w, h);
      backRenderer.setSize(getW(backMount), getH(backMount));
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      ring.forEach((p) => { group.remove(p); p.material.dispose(); });
      ringStars.forEach((p) => { group.remove(p); p.material.dispose(); });
      ringGlowTex.dispose();
      ringStarTex.dispose();
      fireworks.forEach((p) => { group.remove(p); p.material.dispose(); });
      burger.material.dispose();
      burgerTex.dispose();
      frontRenderer.dispose();
      backRenderer.dispose();
      if (frontRenderer.domElement.parentNode === frontMount) {
        frontMount.removeChild(frontRenderer.domElement);
      }
      if (backRenderer.domElement.parentNode === backMount) {
        backMount.removeChild(backRenderer.domElement);
      }
    };
  }, []);

  return (
    <>
      {/* Behind the phone frame */}
      <div ref={backMountRef} className="absolute -inset-10 -z-10 pointer-events-none" />
      {/* In front of the phone frame */}
      <div ref={frontMountRef} className="absolute -inset-10 z-30 pointer-events-none" />
      <AnimatePresence>
        {showCart && (
          <motion.div
            initial={{ opacity: 0, scale: 0.4, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7, y: -8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 pointer-events-none"
          >
            <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white px-4 py-2.5 rounded-full shadow-2xl shadow-emerald-500/50 border border-white/20">
              <div className="w-6 h-6 rounded-full bg-white/30 flex items-center justify-center">
                <Check className="w-4 h-4 text-white" strokeWidth={3} />
              </div>
              <span className="font-bold text-sm">Added to Cart!</span>
              <ShoppingCart className="w-5 h-5" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
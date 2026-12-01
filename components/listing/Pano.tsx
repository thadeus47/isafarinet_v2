"use client";
// A drag-to-look panorama. The image wraps as much of a sphere as its aspect
// ratio covers, so a wide frame reads correctly instead of being stretched to 360°.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export default function Pano({ src, label }: { src: string; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [span, setSpan] = useState<number | null>(null);

  useEffect(() => {
    const el = host.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
    let mesh: THREE.Mesh | null = null, yaw = 0, pitch = 0, raf = 0, drag: { x: number; y: number } | null = null, phi = Math.PI * 2, theta = Math.PI / 2;
    let idle = 0;

    new THREE.TextureLoader().load(src, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const img = tex.image as HTMLImageElement;
      const aspect = img.width / img.height;
      // Equirectangular is 2:1 = 360° × 180°. Narrower frames cover less, at the same angular scale.
      phi = Math.min(Math.PI * 2, Math.PI * aspect / 1.15);
      theta = Math.min(Math.PI, phi / aspect);
      setSpan(Math.round(phi * 180 / Math.PI));
      const g = new THREE.SphereGeometry(10, 64, 32, Math.PI / 2 - phi / 2 + Math.PI, phi, Math.PI / 2 - theta / 2, theta);
      g.scale(-1, 1, 1);
      mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex }));
      scene.add(mesh);
    });

    const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    size();
    const ro = new ResizeObserver(size); ro.observe(el);
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!drag && !reduce && t - idle > 2500) yaw += 0.0006;
      const vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
      const ymax = Math.max(0, phi / 2 - hf / 2), pmax = Math.max(0, theta / 2 - vf / 2);
      if (phi < Math.PI * 2) { if (yaw > ymax || yaw < -ymax) yaw = Math.max(-ymax, Math.min(ymax, yaw)); }
      pitch = Math.max(-pmax, Math.min(pmax, pitch));
      cam.lookAt(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      renderer.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      yaw -= (e.clientX - drag.x) * 0.004; pitch += (e.clientY - drag.y) * 0.004;
      drag = { x: e.clientX, y: e.clientY }; idle = performance.now();
    };
    const up = () => { drag = null; idle = performance.now(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") yaw -= 0.08; else if (e.key === "ArrowRight") yaw += 0.08;
      else if (e.key === "ArrowUp") pitch += 0.06; else if (e.key === "ArrowDown") pitch -= 0.06; else return;
      e.preventDefault(); idle = performance.now();
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("keydown", key);
      if (mesh) { mesh.geometry.dispose(); const m = mesh.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); }
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [src]);

  return (
    <figure className="pano">
      <div ref={host} className="pano__view" tabIndex={0} role="img" aria-label={`${label}. Drag or use the arrow keys to look around.`} />
      <figcaption>{span && span < 360 ? `${span}° panorama` : "360° photo"} · drag to look around · sample imagery</figcaption>
    </figure>
  );
}

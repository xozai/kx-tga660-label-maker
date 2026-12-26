// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import {
  AmbientLight, BufferAttribute, BufferGeometry, DirectionalLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { TriMesh } from '../geometry/mesh.ts';

function mesh({ vertices, triangles }: TriMesh, color: string) {
  const indexed = new BufferGeometry();
  indexed.setAttribute('position', new BufferAttribute(Float32Array.from(vertices), 3));
  indexed.setIndex(new BufferAttribute(triangles, 1));
  return new Mesh(indexed, new MeshStandardMaterial({ color, flatShading: true }));
}

export function createPreview3d(host: HTMLElement) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 1, 2000);
  camera.position.set(0, -60, 190);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.append(renderer.domElement);
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(-1, -1, 2);
  scene.add(sun, new AmbientLight(0xffffff, 1.2));
  const controls = new OrbitControls(camera, renderer.domElement);
  let parts: Mesh[] = [];

  const render = () => renderer.render(scene, camera);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  };
  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(host);

  return {
    /** The label is turned over so the printed face is toward the viewer. */
    show(body: TriMesh, text: TriMesh, sleeve: TriMesh, bodyColor: string, textColor: string) {
      for (const part of parts) {
        scene.remove(part);
        part.geometry.dispose();
        (part.material as MeshStandardMaterial).dispose();
      }
      parts = [mesh(body, bodyColor), mesh(text, textColor), mesh(sleeve, '#444444')];
      for (const label of parts.slice(0, 2)) {
        label.rotation.y = Math.PI;
        label.position.x = 30;
      }
      parts[2]!.rotation.x = -Math.PI / 2;
      parts[2]!.position.set(-30, -36, 0);
      scene.add(...parts);
      resize();
    },
  };
}

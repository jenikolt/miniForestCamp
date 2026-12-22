// miniForestCamp · js/app/hotspots.js
// Проекция 3D-точек интереса в экранные метки. Метки — обычные кнопки поверх canvas.
import * as THREE from 'three';
import { HOTSPOTS } from './content.js';

export function createHotspots({ container, camera, onSelect }) {
  const items = [];
  const v = new THREE.Vector3();
  let activeId = null;
  let visible = true;

  for (const h of HOTSPOTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot';
    btn.dataset.id = h.id;
    btn.setAttribute('aria-label', 'Точка ' + h.num + ': ' + h.title);
    btn.style.setProperty('--dx', (h.offset?.[0] || 0) + 'px');
    btn.style.setProperty('--dy', (h.offset?.[1] || 0) + 'px');
    btn.innerHTML = '<span class="hotspot-pin"><span class="hotspot-num">' + h.num + '</span><span class="hotspot-dot" aria-hidden="true"></span></span><span class="hotspot-label">' + h.short + '</span>';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect(h.id);
    });
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    container.appendChild(btn);
    items.push({ h, el: btn, world: new THREE.Vector3(...h.pin), shown: true, x: 0, y: 0 });
  }

  function update(cameraObj = camera) {
    if (!visible) return;
    const w = container.clientWidth || window.innerWidth;
    const hgt = container.clientHeight || window.innerHeight;
    cameraObj.updateMatrixWorld();
    const compact = hgt <= 500 && w > hgt;
    const topGuard = compact ? 62 : w <= 760 ? 116 : 76;
    const bottomGuard = compact ? 64 : w <= 760 ? 86 : 80;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      v.copy(it.world).project(cameraObj);
      const x = (v.x * 0.5 + 0.5) * w;
      let y = (-v.y * 0.5 + 0.5) * hgt;
      // На телефоне раздвигаем соседние кнопки у причала и развилки.
      if (w <= 1020) {
        for (let j = 0; j < i; j++) {
          const prev = items[j];
          if (!prev.shown) continue;
          const dx = x - prev.x;
          if (dx * dx + (y - prev.y) ** 2 >= 36 ** 2) continue;
          const offset = Math.sqrt(36 ** 2 - dx * dx);
          const below = prev.y + offset;
          y = y >= prev.y && below <= hgt - bottomGuard ? below : prev.y - offset;
        }
      }
      const off = v.z > 1 || v.z < -1 || x < 14 || x > w - 14 || y < topGuard || y > hgt - bottomGuard;
      if (off) {
        if (it.shown) { it.el.classList.add('is-off'); it.shown = false; }
        continue;
      }
      if (!it.shown) { it.el.classList.remove('is-off'); it.shown = true; }
      if (it.x === x && it.y === y) continue;
      it.x = x; it.y = y;
      it.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      it.el.classList.toggle('flip', x > w - 150);
    }
  }

  function setActive(id) {
    activeId = id;
    for (const it of items) it.el.classList.toggle('is-active', it.h.id === id);
  }
  function refresh() { for (const it of items) it.el.classList.toggle('is-active', it.h.id === activeId); }
  function setVisible(v2) {
    visible = !!v2;
    container.classList.toggle('is-hidden', !visible);
  }

  return { update, setActive, setVisible, refresh, items };
}

// miniForestCamp · js/core/materials.js
// Общая палитра материалов. Модули могут брать готовые материалы отсюда,
// а для уникальных вещей (стёкла окон, угли, ткань) создавать локальные.
import * as THREE from 'three';
import { std, glowMat, glassMat, matte } from './kit.js';

export const PALETTE = {
  ink: '#1e2c22',
  inkSoft: '#3d4a3a',
  forest: '#1b3025',
  moss: '#5e6c42',
  mossLight: '#869266',
  cream: '#f3ead7',
  paper: '#eee3ca',
  amber: '#e0a352',
  amberDeep: '#b96d2f',
  rust: '#b4542d',
  ember: '#ff8a3d',
  sky: '#a9c5c6',
  water: '#4d7772',
};

export function createMaterials(tex) {
  const M = {
    // --- Дерево -------------------------------------------------------------
    wood: std({ map: tex.woodPlanks, color: 0xffffff, roughness: 0.82 }),
    woodWarm: std({ map: tex.woodPlanks, color: 0xffd3a2, roughness: 0.8 }),
    woodDark: std({ map: tex.woodPlanks, color: 0x87664b, roughness: 0.86 }),
    woodDeep: std({ map: tex.woodPlanks, color: 0x5b4331, roughness: 0.88 }),
    woodFine: std({ map: tex.woodFine, color: 0xffffff, roughness: 0.82 }),
    woodLight: std({ map: tex.woodFine, color: 0xffe8c9, roughness: 0.82 }),
    woodRaw: std({ map: tex.woodFine, color: 0xfff2d2, roughness: 0.88 }),
    woodGreen: std({ map: tex.woodPlanks, color: 0x93a081, roughness: 0.88 }),
    woodRed: std({ map: tex.woodPlanks, color: 0xc78662, roughness: 0.84 }),
    // --- Кора и кровля -------------------------------------------------------
    bark: std({ map: tex.barkPine, color: 0xf2dfc9, roughness: 1 }),
    barkDark: std({ map: tex.barkPine, color: 0xad9a86, roughness: 1 }),
    birch: std({ map: tex.barkBirch, color: 0xffffff, roughness: 0.9 }),
    roof: std({ map: tex.roofShingle, color: 0xffffff, roughness: 0.95 }),
    roofMetal: std({ map: tex.roofMetal, color: 0xffffff, roughness: 0.62, metalness: 0.32 }),
    // --- Камень и земля ------------------------------------------------------
    stone: std({ map: tex.stone, color: 0xffffff, roughness: 1 }),
    stoneDark: std({ map: tex.stone, color: 0x8a8880, roughness: 1 }),
    stoneLight: std({ map: tex.stone, color: 0xdad1bd, roughness: 0.95 }),
    stoneWarm: std({ map: tex.stone, color: 0xd3b18b, roughness: 0.95 }),
    soil: std({ map: tex.soil, color: 0xffffff, roughness: 1 }),
    dirt: std({ map: tex.dirt, color: 0xffffff, roughness: 1 }),
    // --- Ткани и бумага ------------------------------------------------------
    canvas: std({ map: tex.canvas, color: 0xffffff, roughness: 0.96 }),
    canvasGreen: std({ map: tex.canvas, color: 0x93a078, roughness: 0.96 }),
    canvasRed: std({ map: tex.canvas, color: 0xc08a6d, roughness: 0.96 }),
    canvasBlue: std({ map: tex.canvas, color: 0x8ca4af, roughness: 0.96 }),
    plaid: std({ map: tex.plaid, color: 0xffffff, roughness: 0.98 }),
    linen: std({ map: tex.linen, color: 0xfff8ea, roughness: 0.96 }),
    paper: std({ map: tex.paper, color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide }),
    // --- Металлы и прочее ----------------------------------------------------
    iron: std({ color: 0x25282a, metalness: 0.68, roughness: 0.58 }),
    ironRough: std({ color: 0x363b3a, metalness: 0.5, roughness: 0.8 }),
    steel: std({ color: 0xbcc4c2, metalness: 0.85, roughness: 0.32 }),
    brass: std({ color: 0xc29a56, metalness: 0.78, roughness: 0.34 }),
    copper: std({ color: 0xb26e44, metalness: 0.72, roughness: 0.44 }),
    rope: std({ color: 0xb7a37c, roughness: 1 }),
    leather: std({ color: 0x6b452b, roughness: 0.78 }),
    leatherDark: std({ color: 0x3b2a1d, roughness: 0.82 }),
    black: matte(0x131514),
    dark: std({ color: 0x2e2a24, roughness: 0.9 }),
    white: matte(0xf0eadb),
    cream: matte(0xe8d9bb),
    moss: matte(0x5c6e41, { roughness: 1 }),
    // --- Свет ----------------------------------------------------------------
    lampWarm: glowMat(0xffc777, 2.5, { emissive: 0xffb560 }),
    ember: glowMat(0xff7a2a, 2.4),
    windowWarm: std({ color: 0x3a2a17, emissive: 0xffb45e, emissiveIntensity: 1.35, roughness: 0.5 }),
    glass: glassMat(),
  };
  M.tex = tex;
  M.palette = PALETTE;
  return M;
}

// Плоская краска для мелких цветных деталей (кружки, поплавки, одежда).
export function paint(hex, opts = {}) {
  return matte(hex, opts);
}

// Маленький набор «бытовых» цветов — можно использовать в модулях.
export const COLORS = {
  enamelBlue: 0x385766,
  enamelWhite: 0xe7e0cf,
  enamelGreen: 0x4c6444,
  rubber: 0x292a28,
  fish: 0xc2b38e,
  fishBelly: 0xe6dcc0,
  orange: 0xd67a2f,
  red: 0xa93c2d,
  ochre: 0xc9973e,
  denim: 0x4c6172,
  wool: 0xa95a43,
  petrol: 0x3b6068,
};

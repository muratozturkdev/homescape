import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/*
 * Merged geometries: heavily repeated parts (leaves, boards, logs, balls) become one cached geometry with vertex colors, one
 * draw call and one shell for the selection outline (which is measured from mesh geometry, so no InstancedMesh).
 */

export type V3 = [number, number, number]

/** Part to merge: geometry, position, rotation (Euler or quaternion), scale, vertex color. */
export type Part = { g: THREE.BufferGeometry; p?: V3; r?: V3; q?: THREE.Quaternion; s?: V3 | number; c?: string }

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const _col = new THREE.Color()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
export const UP = new THREE.Vector3(0, 1, 0)

/**
 * Merges parts into one geometry (one draw call, one shell for the selection). Parts with a color get vertex colors
 * (material uses vertexColors); uv is kept only for merges that use a texture.
 */
export function merge(parts: Part[], uv = false) {
  const colored = parts.some((x) => x.c || x.g.attributes.color)
  const list = parts.map(({ g, p = [0, 0, 0], r = [0, 0, 0], q, s = 1, c }) => {
    const x = g.index ? g.toNonIndexed() : g.clone()
    for (const name of Object.keys(x.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color' && !(uv && name === 'uv')) x.deleteAttribute(name)
    if (typeof s === 'number') _s.setScalar(s)
    else _s.set(...s)
    x.applyMatrix4(_m.compose(_p.set(...p), q ?? _q.setFromEuler(_e.set(...r)), _s))
    // A part that already has colors (merged earlier) keeps them
    if (colored && (c || !x.attributes.color)) {
      _col.set(c ?? '#ffffff')
      const n = x.attributes.position.count
      const arr = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        arr[i * 3] = _col.r
        arr[i * 3 + 1] = _col.g
        arr[i * 3 + 2] = _col.b
      }
      x.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    }
    return x
  })
  const out = mergeGeometries(list, false)!
  for (const x of list) x.dispose()
  out.computeBoundingBox()
  out.computeBoundingSphere()
  return out
}

export const boxG = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
export const rboxG = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2))
export const cylG = (r: number, h: number, seg = 12, rTop = r) => new THREE.CylinderGeometry(rTop, r, h, seg)
export const icoG = (r: number, detail = 1) => new THREE.IcosahedronGeometry(r, detail)

/** Rod (cylinder) part of radius r from a to b. */
export function rod(a: V3, b: V3, r: number, c?: string, seg = 8): Part {
  _a.set(...a)
  _b.set(...b)
  const len = _a.distanceTo(_b)
  const q = new THREE.Quaternion().setFromUnitVectors(UP, _b.sub(_a).normalize())
  return { g: cylG(r, len, seg), p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q, c }
}

/** Cached geometries (built once per size or kind, never disposed). */
const geos = new Map<string, unknown>()
export function cached<T>(key: string, make: () => T): T {
  let g = geos.get(key) as T | undefined
  if (g === undefined) {
    g = make()
    geos.set(key, g)
  }
  return g
}

/** Shared material for the vertex colored merged geometries (built once, like the mat() cache). */
const vcMats = new Map<string, THREE.MeshStandardMaterial>()
export function vcMat(roughness = 0.8, flat = false, double = false, metalness = 0) {
  const key = `${roughness}-${flat}-${double}-${metalness}`
  let m = vcMats.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, flatShading: flat, side: double ? THREE.DoubleSide : THREE.FrontSide })
    vcMats.set(key, m)
  }
  return m
}

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { WALL_H } from '@/model/geometry'
import { FOV, useView } from './camera'
import { ENERGY_COLOR, type EnergyLink, useEnergyMap } from './energyMap'
import { useAmbient } from './kit/effects'
import { useNight } from './useNight'

/*
 * Energy view: an arc for every flow, from where the power comes to where it goes. Comets run along it in that direction,
 * also readable while they stand still (lite mode, reduced motion): bright head, fading tail. A thicker arc carries more
 * power. The arcs are drawn over the home, so a wall never hides a flow.
 */

// The tube keeps its width on the screen: from afar a real cable would be thinner than a pixel
const VERT = `uniform float uWide;
varying float vAt;
void main() {
  vAt = uv.x;
  vec4 at = modelViewMatrix * vec4(position - normal * THIN, 1.0);
  at.xyz += normalize(normalMatrix * normal) * uWide * max(1.0, -at.z);
  gl_Position = projectionMatrix * at;
}`
const THIN = 0.01
const FRAG = `uniform vec3 uColor;
uniform float uTime;
uniform float uLength;
uniform float uSpeed;
uniform float uNight;
varying float vAt;
void main() {
  float p = fract((vAt * uLength - uTime * uSpeed) / 1.5);
  float comet = pow(p, 3.0) * smoothstep(1.0, 0.94, p);
  float ends = smoothstep(0.0, 0.04, vAt) * smoothstep(1.0, 0.97, vAt);
  gl_FragColor = vec4(mix(uColor, vec3(uNight), comet * mix(0.12, 0.35, uNight)), (mix(0.55, 0.4, uNight) + 0.45 * comet) * ends);
  #include <colorspace_fragment>
}`

/** Width and speed by power: 10 W is a thread, 10 kW a rope */
const load = (w: number) => Math.max(0, Math.min(1, Math.log10(Math.max(10, w) / 10) / 3))

function drive({ uniforms: u }: THREE.ShaderMaterial, o: { color: string; length: number; speed: number; night: boolean; wide: number; time: number }) {
  u.uColor.value.set(o.color)
  u.uLength.value = o.length
  u.uSpeed.value = o.speed
  u.uNight.value = o.night ? 1 : 0
  u.uWide.value = o.wide
  u.uTime.value = o.time
}

function Arc({ link, night, animate }: { link: EnergyLink; night: boolean; animate: boolean }) {
  const { kind, w } = link
  // Quantized: a meter that flickers by a watt does not rebuild the arc
  const size = Math.round(load(w) * 12) / 12
  const [ax, ay, az] = link.from
  const [bx, by, bz] = link.to
  const { geometry, length } = useMemo(() => {
    const a = new THREE.Vector3(ax, ay, az)
    const b = new THREE.Vector3(bx, by, bz)
    const reach = Math.hypot(bx - ax, bz - az)
    // Up, across above the walls and down again; neighbors on the same wall only need a small bow
    const peak = Math.max(ay, by, reach > 1.2 ? WALL_H : 0) + 0.3 + reach * 0.16
    const curve = new THREE.CubicBezierCurve3(a, new THREE.Vector3(ax, peak, az).lerp(new THREE.Vector3(bx, peak, bz), 0.12), new THREE.Vector3(bx, peak, bz).lerp(new THREE.Vector3(ax, peak, az), 0.12), b)
    return { geometry: new THREE.TubeGeometry(curve, 56, THIN, 6), length: curve.getLength() }
  }, [ax, ay, az, bx, by, bz])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        defines: { THIN: THIN.toFixed(3) },
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uLength: { value: 1 }, uSpeed: { value: 1 }, uNight: { value: 0 }, uWide: { value: 0 } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    [],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  const color = ENERGY_COLOR[kind][night ? 1 : 0]
  useFrame(({ clock, camera, size: screen }) => {
    drive(material, {
      color, length, night,
      speed: 0.7 + size * 1.3,
      // 1.2 to 3.6 pixels from the middle to the edge
      wide: ((1.2 + size * 2.4) * 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov ?? FOV) / 2)) / screen.height,
      time: animate ? clock.elapsedTime : 0,
    })
  })
  return <mesh geometry={geometry} material={material} renderOrder={30} frustumCulled={false} raycast={() => null} userData={{ selectionAid: true, energyLink: link.id, watts: w }} />
}

export function EnergyFlow() {
  const { links } = useEnergyMap()
  const night = useNight()
  const lite = useView((s) => s.lite)
  const still = lite || matchMedia('(prefers-reduced-motion: reduce)').matches
  useAmbient(links.length > 0 && !still)
  return links.map((l) => <Arc key={l.id} link={l} night={night} animate={!still} />)
}

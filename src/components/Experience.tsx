import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import {
  Environment,
  Float,
  Html,
  Lightformer,
  Line,
  Sparkles,
  useCursor,
  useScroll,
} from '@react-three/drei'
import { EffectComposer, Bloom, Noise, Vignette } from '@react-three/postprocessing'
import { easing } from '../lib/easing'
import { PAGES, setScrollEl } from '../scrollBus'

const CYAN = '#41e8ff'
const ORANGE = '#ff7a1a'
const GUNMETAL = '#222933'
const DARKMETAL = '#161b22'

const smooth = (t: number) => t * t * (3 - 2 * t)

/* ------------------------------------------------------------------ */
/* Section wrapper — fades/scales/rotates its content as it enters     */
/* and leaves the viewport while we scroll through the 3D world.       */
/* ------------------------------------------------------------------ */

function Section({ index, z = 0, children }: { index: number; z?: number; children: ReactNode }) {
  const inner = useRef<THREE.Group>(null!)
  const scroll = useScroll()
  const vh = useThree((s) => s.viewport.height)

  useFrame((_, delta) => {
    const progress = scroll.offset * (PAGES - 1) - index // 0 when section centered
    const visibility = Math.max(0, 1 - Math.abs(progress)) // 1 visible → 0 offscreen
    easing.damp3(inner.current.scale, 0.75 + visibility * 0.25, 0.2, delta)
    inner.current.rotation.y = progress * 0.3
    inner.current.position.z = z - (1 - visibility) * 1.8
  })

  return (
    <group position={[0, -index * vh, 0]}>
      <group ref={inner}>{children}</group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Drone — the AERO A-1 built from primitives. One global actor that   */
/* flies through every section: hovers + tilts toward the cursor in    */
/* the hero, banks past the mission targets, explodes its airframe,    */
/* presents its gimbal, draws the autonomy flight path, then lands.    */
/* ------------------------------------------------------------------ */

type Fx = {
  explode: number // 0 assembled → 1 exploded airframe
  spin: number // prop angular velocity (rad/s)
  callout: number // exploded-view label visibility
  reticle: number // gimbal HUD reticle visibility
}

type ArmSpec = {
  dir: [number, number] // diagonal on the XZ plane
  ccw: boolean // prop spin direction
  nav: string // navigation light colour
  callout: string
}

const ARMS: ArmSpec[] = [
  { dir: [1, 1], ccw: false, nav: ORANGE, callout: 'ARM-01 · CF MONOCOQUE' },
  { dir: [-1, 1], ccw: true, nav: ORANGE, callout: 'MTR-02 · 920KV BRUSHLESS' },
  { dir: [-1, -1], ccw: false, nav: CYAN, callout: 'PROP-03 · 9IN QUICK-LOCK' },
  { dir: [1, -1], ccw: true, nav: CYAN, callout: 'ESC-04 · 45A FOC DRIVE' },
]

function ArmUnit({ spec, fx }: { spec: ArmSpec; fx: RefObject<Fx> }) {
  const slide = useRef<THREE.Group>(null!)
  const prop = useRef<THREE.Group>(null!)
  const disc = useRef<THREE.MeshBasicMaterial>(null!)
  const label = useRef<HTMLDivElement>(null)
  const scroll = useScroll()
  const [dx, dz] = spec.dir
  const angle = -Math.atan2(dz, dx)

  useFrame((_, delta) => {
    const f = fx.current
    // exploded view: each unit slides outward along its own arm + lifts
    slide.current.position.x = f.explode * 0.95
    slide.current.position.y = f.explode * 0.34
    prop.current.rotation.y += delta * f.spin * (spec.ccw ? -1 : 1)
    // blur disc fades in with rotor speed — the classic prop-blur trick
    disc.current.opacity = Math.min(0.4, f.spin / 90)
    if (label.current) {
      const v = f.callout
      label.current.style.opacity = v.toFixed(3)
      label.current.style.display = v < 0.04 ? 'none' : ''
    }
  })

  return (
    <group rotation-y={angle}>
      <group ref={slide}>
        {/* arm */}
        <mesh position={[0.62, 0, 0]}>
          <boxGeometry args={[0.82, 0.06, 0.09]} />
          <meshStandardMaterial color={GUNMETAL} metalness={0.85} roughness={0.35} />
        </mesh>
        {/* motor */}
        <mesh position={[1.04, 0.09, 0]}>
          <cylinderGeometry args={[0.09, 0.11, 0.15, 20]} />
          <meshStandardMaterial color={DARKMETAL} metalness={0.9} roughness={0.25} />
        </mesh>
        {/* navigation light under the motor */}
        <mesh position={[1.04, -0.02, 0]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color={spec.nav} emissive={spec.nav} emissiveIntensity={2.4} />
        </mesh>
        {/* prop: physical blade + speed-dependent blur disc */}
        <group ref={prop} position={[1.04, 0.19, 0]}>
          <mesh>
            <boxGeometry args={[0.88, 0.014, 0.055]} />
            <meshStandardMaterial color="#0d1117" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.45, 0.45, 0.008, 32, 1, true]} />
            <meshBasicMaterial ref={disc} color={CYAN} transparent opacity={0.1} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
        {/* exploded-view engineering callout — portal into scroll.fixed: the
            default target is the scrolled element, which shifts the label
            offscreen by scrollTop on pages > 0 */}
        <Html center position={[1.04, 0.72, 0]} className="pin-html" zIndexRange={[20, 0]} portal={{ current: scroll.fixed }}>
          <div ref={label} className="callout" style={{ opacity: 0, display: 'none' }}>
            {spec.callout}
          </div>
        </Html>
      </group>
    </group>
  )
}

function GimbalReticle({ fx }: { fx: RefObject<Fx> }) {
  const group = useRef<THREE.Group>(null!)
  const ringA = useRef<THREE.Mesh>(null!)
  const ringB = useRef<THREE.Mesh>(null!)
  const matA = useRef<THREE.MeshBasicMaterial>(null!)
  const matB = useRef<THREE.MeshBasicMaterial>(null!)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const v = fx.current.reticle
    group.current.scale.setScalar(0.001 + v)
    ringA.current.rotation.z = t * 0.8
    ringB.current.rotation.z = -t * 0.5
    matA.current.opacity = v * 0.9
    matB.current.opacity = v * 0.5
  })

  return (
    <group ref={group} position={[0, -0.38, 0.55]}>
      <mesh ref={ringA}>
        <torusGeometry args={[0.34, 0.006, 8, 64]} />
        <meshBasicMaterial ref={matA} color={CYAN} transparent opacity={0} toneMapped={false} />
      </mesh>
      <mesh ref={ringB} scale={1.35}>
        <torusGeometry args={[0.34, 0.004, 8, 64]} />
        <meshBasicMaterial ref={matB} color={ORANGE} transparent opacity={0} toneMapped={false} />
      </mesh>
    </group>
  )
}

type Pose = { x: number; y: number; z: number; rx: number; ry: number; rz: number }

// One pose per page; x is a viewport-width factor, y an offset inside the section.
const KEYS: Pose[] = [
  { x: 0, y: 0.75, z: 1.2, rx: 0, ry: 0.55, rz: 0 }, // 0 hero hover
  { x: 0.24, y: 0.25, z: 0.4, rx: 0.1, ry: -0.9, rz: -0.3 }, // 1 mission bank
  { x: 0.17, y: 0.05, z: 2.0, rx: 0.45, ry: 0.8, rz: 0 }, // 2 exploded airframe
  { x: -0.18, y: -0.05, z: 3.6, rx: -0.55, ry: 0.35, rz: 0 }, // 3 gimbal close-up
  { x: 0, y: 0.4, z: -1.6, rx: 0.05, ry: -0.6, rz: 0.25 }, // 4 autonomy (path overrides)
  { x: 0.26, y: 0.15, z: 0.2, rx: 0.08, ry: 0.9, rz: -0.12 }, // 5 specs station-keep
  { x: -0.27, y: -1.15, z: -1.2, rx: 0, ry: 0.25, rz: 0 }, // 6 touchdown on the pad (left of the CTA)
]

function Drone({ curve }: { curve: THREE.CatmullRomCurve3 }) {
  const group = useRef<THREE.Group>(null!)
  const fx = useRef<Fx>({ explode: 0, spin: 18, callout: 0, reticle: 0 })
  const scroll = useScroll()
  const vw = useThree((s) => s.viewport.width)
  const vh = useThree((s) => s.viewport.height)
  const [hovered, setHovered] = useState(false)
  useCursor(hovered)

  const pathPos = useMemo(() => new THREE.Vector3(), [])
  const pathTan = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    const sec = THREE.MathUtils.clamp(scroll.offset, 0, 1) * (PAGES - 1)
    const i = Math.min(PAGES - 2, Math.floor(sec))
    const f = smooth(THREE.MathUtils.clamp(sec - i, 0, 1))
    const a = KEYS[i]
    const b = KEYS[i + 1]

    let px = THREE.MathUtils.lerp(a.x, b.x, f) * vw
    let py = THREE.MathUtils.lerp(-i * vh + a.y, -(i + 1) * vh + b.y, f)
    let pz = THREE.MathUtils.lerp(a.z, b.z, f)
    let rx = THREE.MathUtils.lerp(a.rx, b.rx, f)
    let ry = THREE.MathUtils.lerp(a.ry, b.ry, f)
    let rz = THREE.MathUtils.lerp(a.rz, b.rz, f)

    // --- section 4: the drone flies (and draws) its own planned route ---
    const w = smooth(THREE.MathUtils.clamp(1 - Math.abs(sec - 4) / 0.62, 0, 1))
    if (w > 0) {
      const p = THREE.MathUtils.clamp((sec - 3.4) / 1.2, 0, 1)
      curve.getPoint(p, pathPos)
      curve.getTangent(p, pathTan)
      px = THREE.MathUtils.lerp(px, pathPos.x, w)
      py = THREE.MathUtils.lerp(py, pathPos.y + 0.18, w)
      pz = THREE.MathUtils.lerp(pz, pathPos.z, w)
      ry = THREE.MathUtils.lerp(ry, Math.atan2(pathTan.x, pathTan.z), w)
      rz = THREE.MathUtils.lerp(rz, -pathTan.y * 0.9, w)
      rx = THREE.MathUtils.lerp(rx, 0.12, w)
    }

    // --- hero: tilt toward the cursor like a pilot leaning on the sticks ---
    const heroW = THREE.MathUtils.clamp(1 - sec * 1.3, 0, 1)
    px += state.pointer.x * 0.55 * heroW
    rx += -state.pointer.y * 0.38 * heroW
    rz += -state.pointer.x * 0.32 * heroW

    // --- landing: settle on the pad, rotors wind down ---
    const landP = THREE.MathUtils.clamp((sec - 5.45) / 0.55, 0, 1)

    // hover bob, damped to zero as it touches down
    py += Math.sin(state.clock.elapsedTime * 1.9) * 0.07 * (1 - landP)

    easing.damp3(group.current.position, [px, py, pz], 0.3, delta)
    easing.dampE(group.current.rotation, [rx, ry, rz], 0.3, delta)

    // shared FX state read by sub-components
    const explodeT = THREE.MathUtils.clamp(1 - Math.abs(sec - 2) * 1.5, 0, 1)
    easing.damp(fx.current, 'explode', smooth(explodeT), 0.25, delta)
    fx.current.callout = THREE.MathUtils.clamp(1 - Math.abs(sec - 2) * 1.8, 0, 1)
    fx.current.reticle = THREE.MathUtils.clamp(1 - Math.abs(sec - 3) * 1.7, 0, 1)

    const spinT =
      (16 + (hovered ? 28 : 0) + Math.min(36, Math.abs(scroll.delta) * 700)) * (1 - landP * 0.97) + 0.4
    easing.damp(fx.current, 'spin', spinT, 0.3, delta)
  })

  return (
    <group
      ref={group}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* hull — capsule laid along the flight axis */}
      <mesh rotation-x={Math.PI / 2}>
        <capsuleGeometry args={[0.26, 0.55, 6, 18]} />
        <meshStandardMaterial color={GUNMETAL} metalness={0.85} roughness={0.3} />
      </mesh>
      {/* top deck + GPS puck */}
      <mesh position={[0, 0.18, 0]}>
        <boxGeometry args={[0.34, 0.08, 0.58]} />
        <meshStandardMaterial color={DARKMETAL} metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.26, -0.1]}>
        <cylinderGeometry args={[0.09, 0.09, 0.05, 20]} />
        <meshStandardMaterial color="#2c3540" metalness={0.7} roughness={0.4} />
      </mesh>
      {/* nose + tail strobes */}
      <mesh position={[0, 0, 0.46]}>
        <boxGeometry args={[0.1, 0.05, 0.05]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={hovered ? 3.2 : 1.6} />
      </mesh>
      <mesh position={[0, 0, -0.46]}>
        <boxGeometry args={[0.1, 0.05, 0.05]} />
        <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={hovered ? 3.2 : 1.6} />
      </mesh>
      {/* landing skids */}
      {[-0.22, 0.22].map((sx) => (
        <group key={sx}>
          <mesh position={[sx, -0.34, 0]}>
            <boxGeometry args={[0.05, 0.04, 0.72]} />
            <meshStandardMaterial color={DARKMETAL} metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[sx, -0.24, 0.18]} rotation-x={0.2}>
            <boxGeometry args={[0.035, 0.2, 0.035]} />
            <meshStandardMaterial color={DARKMETAL} metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[sx, -0.24, -0.18]} rotation-x={-0.2}>
            <boxGeometry args={[0.035, 0.2, 0.035]} />
            <meshStandardMaterial color={DARKMETAL} metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* gimbal camera under the nose */}
      <group position={[0, -0.28, 0.18]}>
        <mesh>
          <cylinderGeometry args={[0.05, 0.05, 0.12, 12]} />
          <meshStandardMaterial color={DARKMETAL} metalness={0.85} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.1, 0]}>
          <sphereGeometry args={[0.15, 24, 24]} />
          <meshStandardMaterial color="#0e1218" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, -0.1, 0.13]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.06, 0.07, 0.09, 16]} />
          <meshStandardMaterial color="#05070a" metalness={0.95} roughness={0.15} />
        </mesh>
        <mesh position={[0, -0.1, 0.18]} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.045, 16]} />
          <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={1.8} />
        </mesh>
      </group>
      {/* HUD reticle that locks around the lens in the sensors section */}
      <GimbalReticle fx={fx} />
      {/* four arm + motor + prop units */}
      {ARMS.map((spec) => (
        <ArmUnit key={spec.callout} spec={spec} fx={fx} />
      ))}
      {/* belly light so the drone reads against the dark world */}
      <pointLight position={[0, -0.6, 0]} intensity={6} distance={5} color={CYAN} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* TargetReticle — HUD lock-on marker over an inspection target.       */
/* Mono label fades with the scroll (terranova label-fade fix).        */
/* ------------------------------------------------------------------ */

function TargetReticle({
  position,
  code,
  name,
  page,
}: {
  position: [number, number, number]
  code: string
  name: string
  page: number
}) {
  const group = useRef<THREE.Group>(null!)
  const ringA = useRef<THREE.Mesh>(null!)
  const ringB = useRef<THREE.Mesh>(null!)
  const label = useRef<HTMLDivElement>(null)
  const scroll = useScroll()
  const [hovered, setHovered] = useState(false)
  useCursor(hovered)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    ringA.current.rotation.z = t * 0.6
    ringB.current.rotation.z = -t * 0.42
    easing.damp3(group.current.scale, hovered ? 1.28 : 1, 0.18, delta)

    // HTML labels ignore fog/depth — fade them in/out with the scroll
    if (label.current) {
      const sec = scroll.offset * (PAGES - 1)
      const visibility = Math.max(0, 1 - Math.abs(sec - page) * 1.6)
      label.current.style.opacity = visibility.toFixed(3)
      label.current.style.display = visibility < 0.04 ? 'none' : ''
    }
  })

  return (
    <group
      ref={group}
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh ref={ringA}>
        <torusGeometry args={[0.5, 0.008, 8, 64]} />
        <meshBasicMaterial color={hovered ? ORANGE : CYAN} transparent opacity={0.9} toneMapped={false} />
      </mesh>
      <mesh ref={ringB} scale={0.7}>
        <torusGeometry args={[0.5, 0.006, 8, 64]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.45} toneMapped={false} />
      </mesh>
      {/* crosshair ticks */}
      {[0, 1, 2, 3].map((k) => (
        <group key={k} rotation-z={(k * Math.PI) / 2}>
          <mesh position={[0.6, 0, 0]}>
            <boxGeometry args={[0.12, 0.014, 0.014]} />
            <meshBasicMaterial color={ORANGE} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh>
        <sphereGeometry args={[0.035, 12, 12]} />
        <meshBasicMaterial color={hovered ? ORANGE : CYAN} toneMapped={false} />
      </mesh>
      <Html center position={[0, -0.85, 0]} className="pin-html" zIndexRange={[20, 0]} portal={{ current: scroll.fixed }}>
        <div ref={label} className={`hud-pin ${hovered ? 'hud-pin--hot' : ''}`} style={{ opacity: 0, display: 'none' }}>
          <strong>{code}</strong>
          <span>{name}</span>
        </div>
      </Html>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* WaypointPin — diamond marker on the autonomy flight route.          */
/* ------------------------------------------------------------------ */

function WaypointPin({
  position,
  code,
  name,
  page,
}: {
  position: [number, number, number]
  code: string
  name: string
  page: number
}) {
  const core = useRef<THREE.Mesh>(null!)
  const group = useRef<THREE.Group>(null!)
  const label = useRef<HTMLDivElement>(null)
  const scroll = useScroll()
  const [hovered, setHovered] = useState(false)
  useCursor(hovered)

  useFrame((state, delta) => {
    core.current.rotation.y = state.clock.elapsedTime * 1.4
    easing.damp3(group.current.scale, hovered ? 1.4 : 1, 0.18, delta)
    if (label.current) {
      const sec = scroll.offset * (PAGES - 1)
      const visibility = Math.max(0, 1 - Math.abs(sec - page) * 1.6)
      label.current.style.opacity = visibility.toFixed(3)
      label.current.style.display = visibility < 0.04 ? 'none' : ''
    }
  })

  return (
    <group
      ref={group}
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
      }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh ref={core}>
        <octahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial
          color={ORANGE}
          emissive={ORANGE}
          emissiveIntensity={hovered ? 2.6 : 1.2}
          metalness={0.6}
          roughness={0.3}
        />
      </mesh>
      <Html center position={[0, 0.5, 0]} className="pin-html" zIndexRange={[20, 0]} portal={{ current: scroll.fixed }}>
        <div ref={label} className={`hud-pin ${hovered ? 'hud-pin--hot' : ''}`} style={{ opacity: 0, display: 'none' }}>
          <strong>{code}</strong>
          <span>{name}</span>
        </div>
      </Html>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* FlightPath — the planned route as a faint dashed line, plus a       */
/* bright dashed segment that DRAWS ITSELF as the drone flies it.      */
/* Native THREE.Line + setDrawRange = cheap scroll-driven reveal.      */
/* ------------------------------------------------------------------ */

function FlightPath({ curve }: { curve: THREE.CatmullRomCurve3 }) {
  const scroll = useScroll()

  const hintPoints = useMemo(() => curve.getPoints(120), [curve])

  const { line, count } = useMemo(() => {
    const points = curve.getPoints(180)
    const geo = new THREE.BufferGeometry().setFromPoints(points)
    const mat = new THREE.LineDashedMaterial({
      color: CYAN,
      dashSize: 0.16,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.9,
    })
    const l = new THREE.Line(geo, mat)
    l.computeLineDistances()
    return { line: l, count: points.length }
  }, [curve])

  useEffect(
    () => () => {
      line.geometry.dispose()
      ;(line.material as THREE.Material).dispose()
    },
    [line],
  )

  useFrame(() => {
    const sec = scroll.offset * (PAGES - 1)
    const p = THREE.MathUtils.clamp((sec - 3.4) / 1.2, 0, 1)
    line.geometry.setDrawRange(0, Math.max(2, Math.floor(count * p)))
    const fade = THREE.MathUtils.clamp(1 - Math.abs(sec - 4.2) * 0.9, 0, 1)
    ;(line.material as THREE.LineDashedMaterial).opacity = 0.9 * fade
  })

  return (
    <group>
      {/* faint hint of the full planned route */}
      <Line points={hintPoints} color={CYAN} transparent opacity={0.1} lineWidth={1} dashed dashSize={0.1} gapSize={0.16} />
      {/* the portion actually flown, revealed by scroll */}
      <primitive object={line} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* LandingPad — H-pad built from a cylinder + boxes, beacons blinking  */
/* in sequence around the rim.                                         */
/* ------------------------------------------------------------------ */

function LandingPad({ position }: { position: [number, number, number] }) {
  const beacons = useRef<THREE.Group>(null!)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    beacons.current.children.forEach((b, i) => {
      const m = (b as THREE.Mesh).material as THREE.MeshStandardMaterial
      m.emissiveIntensity = 1.6 + Math.sin(t * 3 + i * (Math.PI / 2)) * 1.4
    })
  })

  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[1.7, 1.82, 0.12, 48]} />
        <meshStandardMaterial color="#151a22" metalness={0.75} roughness={0.4} />
      </mesh>
      {/* glowing rim ring */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.065, 0]}>
        <ringGeometry args={[1.5, 1.58, 64]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.7} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* H marking */}
      <group position={[0, 0.07, 0]}>
        <mesh position={[-0.34, 0, 0]}>
          <boxGeometry args={[0.14, 0.012, 1.0]} />
          <meshBasicMaterial color={ORANGE} toneMapped={false} />
        </mesh>
        <mesh position={[0.34, 0, 0]}>
          <boxGeometry args={[0.14, 0.012, 1.0]} />
          <meshBasicMaterial color={ORANGE} toneMapped={false} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.54, 0.012, 0.14]} />
          <meshBasicMaterial color={ORANGE} toneMapped={false} />
        </mesh>
      </group>
      {/* sequenced rim beacons */}
      <group ref={beacons}>
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2 + Math.PI / 4
          return (
            <mesh key={i} position={[Math.cos(a) * 1.64, 0.12, Math.sin(a) * 1.64]}>
              <sphereGeometry args={[0.05, 12, 12]} />
              <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={2} />
            </mesh>
          )
        })}
      </group>
      <pointLight position={[0, 1.4, 0]} intensity={10} distance={7} color={CYAN} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Experience root — camera rig + drone + sections + lights + post FX  */
/* ------------------------------------------------------------------ */

export default function Experience() {
  const scroll = useScroll()
  const vh = useThree((s) => s.viewport.height)
  const vw = useThree((s) => s.viewport.width)
  const lightRig = useRef<THREE.Group>(null!)

  useEffect(() => {
    setScrollEl(scroll.el)
  }, [scroll.el])

  useFrame((state, delta) => {
    const o = scroll.offset
    const y = -o * vh * (PAGES - 1)
    // travel down the world + mouse parallax
    easing.damp3(state.camera.position, [state.pointer.x * 0.7, y - state.pointer.y * 0.35, 10], 0.28, delta)
    state.camera.lookAt(0, y, 0)
    if (lightRig.current) lightRig.current.position.y = y
    // feed the DOM progress bar
    document.documentElement.style.setProperty('--scroll', o.toFixed(4))
  })

  // autonomy flight route through section 4 — the drone flies it as the
  // bright dashed line draws itself underneath
  const curve = useMemo(() => {
    const y4 = -4 * vh
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(-vw * 0.34, y4 + 1.1, -3),
      new THREE.Vector3(-vw * 0.12, y4 + 0.35, -1.2),
      new THREE.Vector3(vw * 0.08, y4 + 1.3, -2.4),
      new THREE.Vector3(vw * 0.24, y4 + 0.15, -1.6),
      new THREE.Vector3(vw * 0.36, y4 + 0.9, -3),
    ])
  }, [vh, vw])

  const wp = (u: number): [number, number, number] => {
    const p = curve.getPoint(u)
    return [p.x, p.y, p.z]
  }

  const x = (f: number) => vw * f
  const padY = -6 * vh - 1.55

  return (
    <>
      <ambientLight intensity={0.35} />
      <group ref={lightRig}>
        <pointLight position={[6, 2, 6]} intensity={55} color={CYAN} />
        <pointLight position={[-6, -2, 4]} intensity={40} color={ORANGE} />
      </group>

      {/* studio-style reflections without any network fetch */}
      <Environment resolution={64}>
        <group rotation={[-Math.PI / 3, 0, 0]}>
          <Lightformer intensity={4} rotation-x={Math.PI / 2} position={[0, 5, -9]} scale={[10, 10, 1]} />
          <Lightformer color={CYAN} intensity={2} position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
          <Lightformer color={ORANGE} intensity={1.4} position={[10, 1, 0]} rotation-y={-Math.PI / 2} scale={[20, 1, 1]} />
        </group>
      </Environment>

      {/* blueprint grid backdrop spanning the whole scroll */}
      <mesh position={[0, (-vh * (PAGES - 1)) / 2, -8]}>
        <planeGeometry args={[vw * 2.4, vh * PAGES * 1.15, 48, 110]} />
        <meshBasicMaterial color={CYAN} wireframe transparent opacity={0.04} />
      </mesh>

      {/* ambient dust across the whole scroll length */}
      <Sparkles
        count={240}
        scale={[vw * 1.6, vh * PAGES, 10]}
        position={[0, (-vh * (PAGES - 1)) / 2, -2]}
        size={1.5}
        speed={0.25}
        color={CYAN}
        opacity={0.4}
      />

      {/* THE drone — one actor, seven scenes */}
      <Drone curve={curve} />

      {/* 0 — Hero: prop wash under the hover */}
      <Section index={0}>
        <Sparkles count={90} scale={[2.8, 1.4, 2.8]} position={[0, -0.4, 1.2]} size={2.6} speed={1.6} color={CYAN} opacity={0.55} />
        <Sparkles count={60} scale={[8, 5, 5]} size={1.8} speed={0.3} color={ORANGE} opacity={0.3} />
      </Section>

      {/* 1 — Mission: lock-on reticles over the things people rope up for */}
      <Section index={1}>
        <Float speed={1.4} rotationIntensity={0.1} floatIntensity={0.5}>
          <TargetReticle position={[-x(0.24), 1.2, -1]} code="TGT-A" name="BRIDGE DECK" page={1} />
        </Float>
        <Float speed={1.1} rotationIntensity={0.1} floatIntensity={0.4}>
          <TargetReticle position={[-x(0.1), -1.1, -0.4]} code="TGT-B" name="TURBINE BLADE" page={1} />
        </Float>
        <Float speed={1.6} rotationIntensity={0.1} floatIntensity={0.6}>
          <TargetReticle position={[x(0.07), 0.6, -1.6]} code="TGT-C" name="FLARE STACK" page={1} />
        </Float>
      </Section>

      {/* 4 — Autonomy: the route + its waypoints (world-space, not Section) */}
      <FlightPath curve={curve} />
      <WaypointPin position={wp(0)} code="WP-01" name="INGRESS" page={4} />
      <WaypointPin position={wp(0.52)} code="WP-02" name="SCAN ORBIT" page={4} />
      <WaypointPin position={wp(1)} code="WP-03" name="EGRESS" page={4} />

      {/* 6 — Touchdown (offset left so the REQUEST A DEMO CTA never hides it) */}
      <LandingPad position={[-x(0.27), padY, -1.2]} />
      <gridHelper args={[14, 28, '#2a5a68', '#17222b']} position={[-x(0.27), padY - 0.08, -1.2]} />

      <EffectComposer>
        <Bloom intensity={0.55} luminanceThreshold={0.25} luminanceSmoothing={0.7} mipmapBlur />
        <Noise opacity={0.05} />
        <Vignette offset={0.15} darkness={0.85} />
      </EffectComposer>
    </>
  )
}

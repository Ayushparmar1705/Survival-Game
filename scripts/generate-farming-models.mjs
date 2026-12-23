import fs from 'fs'
import path from 'path'
import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

// Node.js FileReader polyfill for GLTFExporter binary (.glb) serialization
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((ab) => {
        this.result = ab
        this.onloadend?.({ target: this })
        this.onload?.({ target: this })
      })
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((ab) => {
        const b64 = Buffer.from(ab).toString('base64')
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`
        this.onloadend?.({ target: this })
        this.onload?.({ target: this })
      })
    }
  }
}

const ROOT_OUT = path.resolve(process.cwd(), 'public', 'assets', 'farming')

function seededRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function groundAndCenter(group) {
  group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(group)
  const center = box.getCenter(new THREE.Vector3())
  group.position.set(-center.x, -box.min.y, -center.z)
  const wrapper = new THREE.Group()
  wrapper.name = group.name || 'farming-asset'
  wrapper.add(group)
  wrapper.updateMatrixWorld(true)
  return wrapper
}

function makeMat(color, roughness = 0.85, metalness = 0.03) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

// Shared PBR materials
const MATS = {
  soil: makeMat('#4d3826', 0.96, 0.0),
  soilDark: makeMat('#3b291a', 0.98, 0.0),
  straw: makeMat('#cfb15b', 0.88, 0.02),
  wheatGold: makeMat('#d9b44a', 0.84, 0.03),
  barleyGold: makeMat('#c79b3c', 0.85, 0.03),
  stalkGreen: makeMat('#768f3a', 0.86, 0.02),
  leafGreen: makeMat('#45752a', 0.82, 0.02),
  leafLight: makeMat('#66993d', 0.8, 0.02),
  leafDark: makeMat('#2d541c', 0.86, 0.02),
  carrotOrange: makeMat('#e36d1c', 0.65, 0.02),
  potatoBrown: makeMat('#9c774a', 0.88, 0.02),
  cabbageOuter: makeMat('#4e8238', 0.78, 0.02),
  cabbageHeart: makeMat('#8db860', 0.72, 0.02),
  beanPod: makeMat('#5a9435', 0.72, 0.02),
  blossom: makeMat('#efe9d8', 0.75, 0.0),
  appleRed: makeMat('#b82d28', 0.42, 0.05),
  pearGold: makeMat('#b3ba42', 0.48, 0.04),
  berryPurple: makeMat('#4a2968', 0.45, 0.06),
  wood: makeMat('#855f3c', 0.88, 0.02),
  darkWood: makeMat('#573d26', 0.9, 0.02),
  ashWood: makeMat('#a88459', 0.82, 0.02),
  burlap: makeMat('#b3956a', 0.94, 0.0),
  rope: makeMat('#8f7045', 0.95, 0.0),
  flour: makeMat('#e8dfd0', 0.96, 0.0),
  iron: makeMat('#3a3d42', 0.45, 0.82),
  steel: makeMat('#8e959c', 0.34, 0.88),
  tunicRed: makeMat('#853d2e', 0.92, 0.0),
  water: new THREE.MeshStandardMaterial({
    color: '#236e7d',
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.88,
  }),
}

function buildGrainPatch({ isBarley = false, seed = 101 }) {
  const rng = seededRng(seed)
  const g = new THREE.Group()
  g.name = isBarley ? 'crop_barley' : 'crop_wheat'
  const headMat = isBarley ? MATS.barleyGold : MATS.wheatGold

  // Subtle earthen base tuft
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.06, 10), MATS.soil)
  mound.position.y = 0.03
  g.add(mound)

  const stalkCount = 15
  for (let i = 0; i < stalkCount; i++) {
    const ang = (i / stalkCount) * Math.PI * 2 + (rng() - 0.5) * 0.45
    const rad = Math.sqrt(rng()) * 0.26
    const sx = Math.cos(ang) * rad
    const sz = Math.sin(ang) * rad
    const h = (isBarley ? 0.68 : 0.82) + rng() * 0.24
    const lean = 0.08 + rng() * 0.18

    const stalkGrp = new THREE.Group()
    stalkGrp.position.set(sx, 0.04, sz)
    stalkGrp.rotation.set(Math.sin(ang) * lean, ang, Math.cos(ang) * lean)

    // Two-segment tapered culm stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.017, h, 5), MATS.stalkGreen)
    stem.position.y = h * 0.5
    stalkGrp.add(stem)

    // Drooping ribbon leaves
    for (let l = 0; l < 2; l++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.22, 4), MATS.stalkGreen)
      leaf.position.set(0.04, h * (0.34 + l * 0.24), 0)
      leaf.rotation.z = -1.05 - l * 0.2
      leaf.rotation.y = l * 2.4
      stalkGrp.add(leaf)
    }

    // Bearded grain ear composed of 4 plump kernels + tip awns
    const earBaseY = h
    const earTilt = isBarley ? 0.28 : 0.22
    const earGrp = new THREE.Group()
    earGrp.position.set(0, earBaseY, 0)
    earGrp.rotation.z = -earTilt

    for (let k = 0; k < 4; k++) {
      const kernel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), headMat)
      kernel.scale.set(0.82, 1.55, 0.82)
      kernel.position.set((k % 2 === 0 ? 1 : -1) * 0.012, k * 0.042, 0)
      earGrp.add(kernel)
    }
    if (isBarley) {
      // Distinctive long barley bristle awns
      for (let a = -1; a <= 1; a++) {
        const awn = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.004, 0.16, 4), MATS.straw)
        awn.position.set(a * 0.014, 0.19, 0)
        awn.rotation.z = a * 0.14
        earGrp.add(awn)
      }
    }
    stalkGrp.add(earGrp)
    g.add(stalkGrp)
  }

  return groundAndCenter(g)
}

function buildCarrotsPatch() {
  const rng = seededRng(202)
  const g = new THREE.Group()
  g.name = 'crop_carrots'

  // Tilled earth ridge
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.92, 10), MATS.soil)
  ridge.rotation.z = Math.PI / 2
  ridge.scale.set(0.55, 1, 1.15)
  ridge.position.y = 0.09
  g.add(ridge)

  for (let i = -2; i <= 2; i++) {
    const cx = i * 0.17 + (rng() - 0.5) * 0.03
    const cz = (rng() - 0.5) * 0.08
    const carrotGrp = new THREE.Group()
    carrotGrp.position.set(cx, 0.14, cz)

    // Exposed tapered orange carrot root crown
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18, 8), MATS.carrotOrange)
    root.rotation.x = Math.PI
    root.position.y = -0.02
    carrotGrp.add(root)

    // Feathery green carrot tops (5 fanning stems)
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + rng() * 0.4
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.32, 5), f % 2 === 0 ? MATS.leafLight : MATS.leafGreen)
      frond.position.set(Math.cos(a) * 0.05, 0.16, Math.sin(a) * 0.05)
      frond.rotation.set(Math.sin(a) * 0.45, a, -Math.cos(a) * 0.45)
      carrotGrp.add(frond)
    }
    g.add(carrotGrp)
  }

  return groundAndCenter(g)
}

function buildCabbagePatch() {
  const rng = seededRng(303)
  const g = new THREE.Group()
  g.name = 'crop_cabbage'

  const baseSoil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.08, 12), MATS.soil)
  baseSoil.position.y = 0.04
  g.add(baseSoil)

  const positions = [
    [-0.18, -0.06],
    [0.18, 0.08],
  ]
  for (const [px, pz] of positions) {
    const cab = new THREE.Group()
    cab.position.set(px, 0.08, pz)

    // Layered round cabbage heart
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), MATS.cabbageHeart)
    head.scale.set(1.08, 0.88, 1.08)
    head.position.y = 0.12
    cab.add(head)

    // 7 cupping outer rosette leaves
    for (let l = 0; l < 7; l++) {
      const a = (l / 7) * Math.PI * 2 + rng() * 0.3
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 6), MATS.cabbageOuter)
      leaf.scale.set(0.95, 0.38, 1.2)
      leaf.position.set(Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13)
      leaf.rotation.set(Math.sin(a) * 0.45, -a, -Math.cos(a) * 0.45)
      cab.add(leaf)
    }
    g.add(cab)
  }

  return groundAndCenter(g)
}

function buildPotatoesPatch() {
  const rng = seededRng(404)
  const g = new THREE.Group()
  g.name = 'crop_potatoes'

  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 7), MATS.soil)
  mound.scale.set(1.3, 0.36, 0.95)
  mound.position.y = 0.06
  g.add(mound)

  // Exposed brown potatoes nestled in the soil ridge
  for (let p = 0; p < 4; p++) {
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), MATS.potatoBrown)
    pot.scale.set(1.25, 0.82, 0.95)
    pot.position.set((p - 1.5) * 0.17, 0.12, (p % 2 === 0 ? 1 : -1) * 0.14)
    pot.rotation.y = rng() * Math.PI
    g.add(pot)
  }

  // Leafy potato stems + white blossoms
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2
    const r = 0.08 + rng() * 0.14
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.34, 5), MATS.stalkGreen)
    stem.position.set(Math.cos(a) * r, 0.24, Math.sin(a) * r)
    stem.rotation.set(Math.sin(a) * 0.25, a, -Math.cos(a) * 0.25)
    g.add(stem)

    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), s % 2 === 0 ? MATS.leafGreen : MATS.leafLight)
    bush.position.set(Math.cos(a) * (r + 0.04), 0.38, Math.sin(a) * (r + 0.04))
    g.add(bush)

    if (s % 2 === 0) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), MATS.blossom)
      flower.position.set(Math.cos(a) * (r + 0.05), 0.47, Math.sin(a) * (r + 0.05))
      g.add(flower)
    }
  }

  return groundAndCenter(g)
}

function buildBeansTrellis() {
  const g = new THREE.Group()
  g.name = 'crop_beans'

  // Timber A-frame pole bean trellis
  for (const x of [-0.36, 0.36]) {
    for (const side of [-1, 1]) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 1.08, 6), MATS.wood)
      stake.position.set(x, 0.52, side * 0.14)
      stake.rotation.x = -side * 0.26
      g.add(stake)
    }
  }
  const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.96, 6), MATS.darkWood)
  ridgePole.rotation.z = Math.PI / 2
  ridgePole.position.y = 0.96
  g.add(ridgePole)

  // Climbing green bean foliage + hanging runner bean pods
  for (let i = 0; i < 10; i++) {
    const t = i / 9
    const x = -0.34 + t * 0.68
    const y = 0.24 + Math.sin(t * Math.PI) * 0.56
    const side = i % 2 === 0 ? 1 : -1
    const vineCluster = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), i % 2 === 0 ? MATS.leafGreen : MATS.leafLight)
    vineCluster.position.set(x, y, side * 0.11)
    g.add(vineCluster)

    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.12, 4, 6), MATS.beanPod)
    pod.position.set(x + 0.03, y - 0.1, side * 0.15)
    pod.rotation.z = 0.12
    g.add(pod)
  }

  return groundAndCenter(g)
}

function buildWheatSheaf() {
  const rng = seededRng(505)
  const g = new THREE.Group()
  g.name = 'grain_wheat_sheaf'

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.2
    const r = 0.03 + rng() * 0.06
    const s = new THREE.Group()
    s.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
    s.rotation.set(Math.sin(a) * 0.14, a, -Math.cos(a) * 0.14)

    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.85, 5), MATS.straw)
    straw.position.y = 0.42
    s.add(straw)

    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.13, 4, 6), MATS.wheatGold)
    ear.position.y = 0.88
    s.add(ear)
    g.add(s)
  }

  // Tightly cinched hemp twine band around waist
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 6, 16), MATS.rope)
  band.rotation.x = Math.PI / 2
  band.position.y = 0.36
  g.add(band)

  return groundAndCenter(g)
}

function buildGrainSack() {
  const g = new THREE.Group()
  g.name = 'grain_sack'

  // Bulging burlap sack silhouette via LatheGeometry
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.02),
    new THREE.Vector2(0.28, 0.18),
    new THREE.Vector2(0.25, 0.38),
    new THREE.Vector2(0.11, 0.5),
    new THREE.Vector2(0.16, 0.6),
    new THREE.Vector2(0.13, 0.62),
    new THREE.Vector2(0.0, 0.56),
  ]
  const sackMesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), MATS.burlap)
  sackMesh.scale.set(1.0, 1.0, 0.84)
  g.add(sackMesh)

  // Hemp drawstring tie around sack neck
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.022, 6, 14), MATS.rope)
  tie.rotation.x = Math.PI / 2
  tie.position.y = 0.5
  g.add(tie)

  // Peek of golden grain inside collar
  const grain = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), MATS.wheatGold)
  grain.scale.set(1, 0.45, 0.85)
  grain.position.y = 0.57
  g.add(grain)

  return groundAndCenter(g)
}

function buildFlourBarrel() {
  const g = new THREE.Group()
  g.name = 'grain_flour_barrel'

  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.3, 0.22),
    new THREE.Vector2(0.32, 0.38),
    new THREE.Vector2(0.3, 0.54),
    new THREE.Vector2(0.25, 0.72),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.21, 0.64),
    new THREE.Vector2(0.0, 0.64),
  ]
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), MATS.wood)
  g.add(body)

  for (const [hy, hr] of [
    [0.12, 0.285],
    [0.38, 0.325],
    [0.64, 0.275],
  ]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.015, 6, 16), MATS.iron)
    hoop.rotation.x = Math.PI / 2
    hoop.position.y = hy
    g.add(hoop)
  }

  const flourMound = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6), MATS.flour)
  flourMound.scale.set(1, 0.35, 1)
  flourMound.position.y = 0.66
  g.add(flourMound)

  return groundAndCenter(g)
}

function buildHayBale() {
  const rng = seededRng(606)
  const g = new THREE.Group()
  g.name = 'grain_hay_bale'

  const block = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 0.52), MATS.straw)
  block.position.y = 0.23
  g.add(block)

  for (const tx of [-0.24, 0.24]) {
    const twine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.475, 0.535), MATS.rope)
    twine.position.set(tx, 0.23, 0)
    g.add(twine)
  }

  // Stray golden wisps around ends for organic silhouette
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const wisp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.22, 4), MATS.wheatGold)
    wisp.position.set(side * 0.49, 0.12 + rng() * 0.24, (rng() - 0.5) * 0.42)
    wisp.rotation.set((rng() - 0.5) * 0.5, rng(), side * (1.2 + rng() * 0.3))
    g.add(wisp)
  }

  return groundAndCenter(g)
}

function buildOrchardTree({ isPear = false, seed = 707 }) {
  const rng = seededRng(seed)
  const g = new THREE.Group()
  g.name = isPear ? 'orchard_pear_tree' : 'orchard_apple_tree'

  // Tapered gnarly bark trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.55, 8), MATS.darkWood)
  trunk.position.y = 0.77
  g.add(trunk)

  // Three angled boughs
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2 + 0.3
    const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.9, 6), MATS.darkWood)
    bough.position.set(Math.cos(a) * 0.26, 1.58, Math.sin(a) * 0.26)
    bough.rotation.set(Math.sin(a) * 0.55, a, -Math.cos(a) * 0.55)
    g.add(bough)
  }

  // Multi-lobed lush crown
  const lobes = isPear
    ? [
        [0, 2.55, 0, 0.85, 1.15],
        [-0.45, 2.15, 0.25, 0.62, 0.82],
        [0.45, 2.2, -0.25, 0.6, 0.8],
        [0.05, 2.15, 0.48, 0.58, 0.78],
      ]
    : [
        [0, 2.35, 0, 0.96, 0.78],
        [-0.58, 2.05, 0.35, 0.68, 0.62],
        [0.56, 2.08, 0.28, 0.65, 0.6],
        [0.05, 2.05, -0.56, 0.68, 0.62],
      ]
  lobes.forEach(([lx, ly, lz, r, sy], idx) => {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), idx % 2 === 0 ? MATS.leafGreen : MATS.leafLight)
    crown.scale.set(1, sy, 1)
    crown.position.set(lx, ly, lz)
    g.add(crown)
  })

  // Hanging ripe apples / pears
  const fruitMat = isPear ? MATS.pearGold : MATS.appleRed
  for (let f = 0; f < 14; f++) {
    const a = (f / 14) * Math.PI * 2 + rng() * 0.4
    const rad = 0.55 + rng() * 0.42
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(isPear ? 0.07 : 0.075, 7, 6), fruitMat)
    if (isPear) fruit.scale.set(0.85, 1.32, 0.85)
    fruit.position.set(Math.cos(a) * rad, 1.72 + rng() * 0.58, Math.sin(a) * rad)
    g.add(fruit)
  }

  return groundAndCenter(g)
}

function buildBerryBush() {
  const rng = seededRng(808)
  const g = new THREE.Group()
  g.name = 'orchard_berry_bush'

  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2
    const r = b === 0 ? 0 : 0.24
    const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(b === 0 ? 0.36 : 0.26, 1), b % 2 === 0 ? MATS.leafDark : MATS.leafGreen)
    mound.position.set(Math.cos(a) * r, b === 0 ? 0.38 : 0.26, Math.sin(a) * r)
    g.add(mound)
  }

  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2
    const r = 0.26 + rng() * 0.2
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), MATS.berryPurple)
    berry.position.set(Math.cos(a) * r, 0.2 + rng() * 0.34, Math.sin(a) * r)
    g.add(berry)
  }

  return groundAndCenter(g)
}

function buildRaisedPlot() {
  const g = new THREE.Group()
  g.name = 'infra_raised_plot'

  const w = 2.2
  const d = 1.4
  const soil = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.24, d - 0.16), MATS.soilDark)
  soil.position.y = 0.12
  g.add(soil)

  // Three plowed furrow ridges
  for (const fz of [-0.36, 0, 0.36]) {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, w - 0.28, 6), MATS.soil)
    ridge.rotation.z = Math.PI / 2
    ridge.position.set(0, 0.24, fz)
    g.add(ridge)
  }

  // Timber frame boards & corner stakes
  for (const z of [-d / 2, d / 2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.28, 0.08), MATS.wood)
    rail.position.set(0, 0.14, z)
    g.add(rail)
  }
  for (const x of [-w / 2, w / 2]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, d), MATS.wood)
    end.position.set(x, 0.14, 0)
    g.add(end)
    for (const z of [-d / 2, d / 2]) {
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.11), MATS.darkWood)
      stake.position.set(x, 0.19, z)
      g.add(stake)
    }
  }

  return groundAndCenter(g)
}

function buildScarecrow() {
  const g = new THREE.Group()
  g.name = 'infra_scarecrow'

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.75, 7), MATS.darkWood)
  post.position.y = 0.87
  g.add(post)

  const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.15, 6), MATS.darkWood)
  crossArm.rotation.z = Math.PI / 2
  crossArm.position.y = 1.28
  g.add(crossArm)

  // Tattered tunic torso + sleeves + hemp belt
  const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.62, 8), MATS.tunicRed)
  tunic.position.y = 1.12
  g.add(tunic)

  const sleeves = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.88, 7), MATS.tunicRed)
  sleeves.rotation.z = Math.PI / 2
  sleeves.position.y = 1.28
  g.add(sleeves)

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 6, 12), MATS.rope)
  belt.rotation.x = Math.PI / 2
  belt.position.y = 0.96
  g.add(belt)

  // Straw cuffs
  for (const sx of [-0.48, 0.48]) {
    const strawCuff = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), MATS.straw)
    strawCuff.rotation.z = sx < 0 ? Math.PI / 2 : -Math.PI / 2
    strawCuff.position.set(sx, 1.28, 0)
    g.add(strawCuff)
  }

  // Burlap sack head + wide straw hat
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), MATS.burlap)
  head.position.y = 1.56
  g.add(head)

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.03, 14), MATS.straw)
  brim.position.y = 1.68
  brim.rotation.z = 0.08
  g.add(brim)

  const hatCrown = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.22, 12), MATS.straw)
  hatCrown.position.y = 1.79
  hatCrown.rotation.z = 0.08
  g.add(hatCrown)

  return groundAndCenter(g)
}

function buildWoodenCrate() {
  const g = new THREE.Group()
  g.name = 'tool_wooden_crate'

  const w = 0.68
  const h = 0.44
  const d = 0.52

  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.04, d - 0.04), MATS.darkWood)
  floor.position.y = 0.02
  g.add(floor)

  for (const rowY of [0.1, 0.24, 0.38]) {
    for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.035), MATS.wood)
      slat.position.set(0, rowY, z)
      g.add(slat)
    }
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, d), MATS.wood)
      slat.position.set(x, rowY, 0)
      g.add(slat)
    }
  }
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) {
    for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), MATS.darkWood)
      post.position.set(x, h / 2, z)
      g.add(post)
    }
  }

  // Produce inside crate (carrots, cabbages & apples)
  for (let i = 0; i < 6; i++) {
    const prod = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 7, 6),
      i % 3 === 0 ? MATS.appleRed : i % 3 === 1 ? MATS.cabbageHeart : MATS.carrotOrange
    )
    prod.position.set(-0.18 + (i % 3) * 0.18, 0.32, i < 3 ? -0.1 : 0.1)
    g.add(prod)
  }

  return groundAndCenter(g)
}

function buildWheelbarrow() {
  const g = new THREE.Group()
  g.name = 'tool_wheelbarrow'

  // Iron-rimmed wooden wheel
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 16), MATS.iron)
  rim.rotation.y = Math.PI / 2
  rim.position.set(0, 0.25, 0.56)
  g.add(rim)

  for (let s = 0; s < 4; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 5), MATS.wood)
    spoke.rotation.x = (s * Math.PI) / 4
    spoke.position.set(0, 0.25, 0.56)
    g.add(spoke)
  }

  // Twin handles + rear legs
  for (const x of [-0.22, 0.22]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 1.48), MATS.darkWood)
    handle.position.set(x, 0.42, -0.02)
    handle.rotation.x = -0.18
    g.add(handle)

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), MATS.darkWood)
    leg.position.set(x, 0.17, -0.36)
    g.add(leg)
  }

  // Slanted wooden hopper bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.78), MATS.wood)
  bed.position.set(0, 0.5, 0.06)
  bed.rotation.x = -0.1
  g.add(bed)

  return groundAndCenter(g)
}

function buildWateringTrough() {
  const g = new THREE.Group()
  g.name = 'tool_watering_trough'

  // Timber cradles
  for (const x of [-0.45, 0.45]) {
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.62), MATS.darkWood)
    cradle.position.set(x, 0.11, 0)
    g.add(cradle)
  }

  // Trough box walls & floor
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.56), MATS.wood)
  bottom.position.y = 0.23
  g.add(bottom)

  for (const z of [-0.25, 0.25]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.26, 0.06), MATS.wood)
    wall.position.set(0, 0.36, z)
    g.add(wall)
  }
  for (const x of [-0.59, 0.59]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.56), MATS.wood)
    end.position.set(x, 0.36, 0)
    g.add(end)
  }

  // Iron reinforcing bands + clear water surface
  for (const x of [-0.42, 0.42]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.58), MATS.iron)
    strap.position.set(x, 0.36, 0)
    g.add(strap)
  }

  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.44), MATS.water)
  water.rotation.x = -Math.PI / 2
  water.position.y = 0.44
  g.add(water)

  return groundAndCenter(g)
}

function buildScythe() {
  const g = new THREE.Group()
  g.name = 'tool_scythe'

  const snath = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 1.52, 7), MATS.ashWood)
  snath.position.y = 0.76
  snath.rotation.z = 0.06
  g.add(snath)

  for (const hy of [0.65, 1.08]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 6), MATS.darkWood)
    grip.rotation.z = Math.PI / 2
    grip.position.set(0.07, hy, 0)
    g.add(grip)
  }

  // Curved steel crescent blade
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065 - i * 0.012, 0.014), MATS.steel)
    seg.position.set(-0.08 - i * 0.15, 1.44 - i * 0.03, 0)
    seg.rotation.z = 0.22 + i * 0.14
    g.add(seg)
  }

  return groundAndCenter(g)
}

function buildPitchfork() {
  const g = new THREE.Group()
  g.name = 'tool_pitchfork'

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.35, 7), MATS.ashWood)
  shaft.position.y = 0.675
  g.add(shaft)

  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.1, 7), MATS.iron)
  socket.position.y = 1.35
  g.add(socket)

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.025), MATS.iron)
  crossbar.position.y = 1.4
  g.add(crossbar)

  for (const tx of [-0.11, 0, 0.11]) {
    const tine = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.28, 5), MATS.steel)
    tine.position.set(tx, 1.54, 0.02)
    tine.rotation.x = 0.15
    g.add(tine)
  }

  return groundAndCenter(g)
}

const ASSETS = [
  // Crops
  { category: 'crops', file: 'wheat.glb', label: 'Wheat Crop Cluster', build: () => buildGrainPatch({ isBarley: false, seed: 101 }) },
  { category: 'crops', file: 'barley.glb', label: 'Barley Crop Cluster', build: () => buildGrainPatch({ isBarley: true, seed: 155 }) },
  { category: 'crops', file: 'carrots.glb', label: 'Carrot Ridge & Tops', build: buildCarrotsPatch },
  { category: 'crops', file: 'cabbage.glb', label: 'Layered Cabbage Rosettes', build: buildCabbagePatch },
  { category: 'crops', file: 'potatoes.glb', label: 'Potato Hillock & Tubers', build: buildPotatoesPatch },
  { category: 'crops', file: 'beans.glb', label: 'Climbing Bean Trellis', build: buildBeansTrellis },
  // Grain ("gren") & Harvested Storage
  { category: 'grain', file: 'wheat_sheaf.glb', label: 'Tied Wheat Sheaf', build: buildWheatSheaf },
  { category: 'grain', file: 'grain_sack.glb', label: 'Burlap Grain Sack', build: buildGrainSack },
  { category: 'grain', file: 'flour_barrel.glb', label: 'Cooped Flour Barrel', build: buildFlourBarrel },
  { category: 'grain', file: 'hay_bale.glb', label: 'Bound Straw Hay Bale', build: buildHayBale },
  // Orchards
  { category: 'orchards', file: 'apple_tree.glb', label: 'Orchard Apple Tree', build: () => buildOrchardTree({ isPear: false, seed: 707 }) },
  { category: 'orchards', file: 'pear_tree.glb', label: 'Orchard Pear Tree', build: () => buildOrchardTree({ isPear: true, seed: 755 }) },
  { category: 'orchards', file: 'berry_bush.glb', label: 'Fruiting Berry Bush', build: buildBerryBush },
  // Infrastructure
  { category: 'infrastructure', file: 'raised_plot.glb', label: 'Timber Raised Farm Plot', build: buildRaisedPlot },
  { category: 'infrastructure', file: 'scarecrow.glb', label: 'Field Scarecrow', build: buildScarecrow },
  // Tools & Containers
  { category: 'tools', file: 'wooden_crate.glb', label: 'Harvest Produce Crate', build: buildWoodenCrate },
  { category: 'tools', file: 'wheelbarrow.glb', label: 'Timber Farm Wheelbarrow', build: buildWheelbarrow },
  { category: 'tools', file: 'watering_trough.glb', label: 'Oak Watering Trough', build: buildWateringTrough },
  { category: 'tools', file: 'scythe.glb', label: 'Forged Grain Scythe', build: buildScythe },
  { category: 'tools', file: 'pitchfork.glb', label: 'Iron 3-Tine Pitchfork', build: buildPitchfork },
]

async function main() {
  const exporter = new GLTFExporter()
  const manifest = {
    generatedAt: new Date().toISOString(),
    rootUrl: '/assets/farming',
    categories: {},
    assets: [],
  }

  for (const item of ASSETS) {
    const dir = path.join(ROOT_OUT, item.category)
    fs.mkdirSync(dir, { recursive: true })
    const outPath = path.join(dir, item.file)

    const sceneGroup = item.build()
    const glb = await exporter.parseAsync(sceneGroup, { binary: true })
    const buf = Buffer.from(glb)
    fs.writeFileSync(outPath, buf)

    const box = new THREE.Box3().setFromObject(sceneGroup)
    const size = box.getSize(new THREE.Vector3())
    const url = `/assets/farming/${item.category}/${item.file}`

    manifest.categories[item.category] = (manifest.categories[item.category] || 0) + 1
    manifest.assets.push({
      id: `${item.category}/${item.file.replace('.glb', '')}`,
      category: item.category,
      label: item.label,
      url,
      bytes: buf.length,
      dimensionsMeters: {
        x: Number(size.x.toFixed(3)),
        y: Number(size.y.toFixed(3)),
        z: Number(size.z.toFixed(3)),
      },
    })
    console.log(`Generated ${url} (${buf.length} bytes)`)
  }

  fs.writeFileSync(path.join(ROOT_OUT, 'manifest.json'), JSON.stringify(manifest, null, 2))
  console.log(`\nDone! Generated ${manifest.assets.length} farming GLB models under public/assets/farming/`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Water } from 'three/examples/jsm/objects/Water.js'
import { getTextureLibrary } from './systems/textures'
import { useModelAvailable } from './systems/useOptionalGLTF'
import { useStore } from './store'
import { WATER_LEVEL } from './Terrain'

/**
 * Realistic reflective Three.js Water shader (three/examples/jsm/objects/Water.js)
 * with real-time planar sky/island reflections, sun specular glints, and animated ripples.
 * Automatically uses /textures/waternormals.jpg if placed in public/textures/,
 * otherwise seamlessly uses the procedural scrolling water normal map.
 */
export function RealisticWater() {
  const timeOfDay = useStore((s) => s.timeOfDay)
  const season = useStore((s) => s.season)
  const { scene } = useThree()
  const hasExternalNormal = useModelAvailable('/textures/waternormals.jpg')
  const fallbackNormal = useMemo(() => getTextureLibrary().waterNormal, [])
  const waterRef = useRef<Water | null>(null)

  const waterNormals = useMemo(() => {
    if (hasExternalNormal) {
      const loader = new THREE.TextureLoader()
      const tex = loader.load('/textures/waternormals.jpg', (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping
      })
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping
      return tex
    }
    const clone = fallbackNormal.clone()
    clone.wrapS = clone.wrapT = THREE.RepeatWrapping
    clone.repeat.set(1, 1)
    clone.needsUpdate = true
    return clone
  }, [hasExternalNormal, fallbackNormal])

  const waterObject = useMemo(() => {
    const geo = new THREE.PlaneGeometry(520, 520, 1, 1)
    const water = new Water(geo, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals,
      sunDirection: new THREE.Vector3(0.55, 0.72, 0.42).normalize(),
      sunColor: 0xffe6b8,
      waterColor: 0x106a7c,
      distortionScale: 3.0,
      fog: true,
      alpha: 0.96,
    })
    const mat = water.material as THREE.ShaderMaterial
    if (mat.uniforms.size) mat.uniforms.size.value = 3.5
    water.rotation.x = -Math.PI / 2
    water.position.y = WATER_LEVEL
    water.receiveShadow = true
    waterRef.current = water
    return water
  }, [waterNormals])

  useEffect(() => {
    return () => {
      waterObject.geometry.dispose()
    }
  }, [waterObject])

  useFrame((_, rawDelta) => {
    const w = waterRef.current
    if (!w) return
    const dt = Math.min(rawDelta, 0.05)
    const mat = w.material as THREE.ShaderMaterial
    if (mat.uniforms.time) {
      mat.uniforms.time.value += dt * 0.45
    }
    if (mat.uniforms.sunDirection) {
      const t = ((timeOfDay % 24) + 24) % 24
      const angle = ((t - 6.0) / 12.6) * Math.PI
      mat.uniforms.sunDirection.value
        .set(Math.cos(angle) * 0.78, Math.max(Math.sin(angle), 0.14), 0.55)
        .normalize()
    }
    if (mat.uniforms.waterColor) {
      mat.uniforms.waterColor.value.set(season === 'Winter' ? '#2c5a6c' : '#106a7c')
    }
    void scene
  })

  return <primitive object={waterObject} />
}

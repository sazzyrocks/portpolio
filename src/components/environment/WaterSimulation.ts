import * as THREE from "three"
import { waterSimVertexShader, waterSimFragmentShader } from "../../shaders/waterSim.glsl"

interface SplashRequest {
  u: number
  v: number
  radius: number
  strength: number
}

export class WaterSimulation {
  public readonly size: number
  private fboA: THREE.WebGLRenderTarget
  private fboB: THREE.WebGLRenderTarget
  private current: THREE.WebGLRenderTarget
  private next: THREE.WebGLRenderTarget

  private simScene: THREE.Scene
  private simCamera: THREE.OrthographicCamera
  private simMesh: THREE.Mesh
  private simMaterial: THREE.ShaderMaterial

  private prevPointerUV = new THREE.Vector2(-10, -10)
  private currPointerUV = new THREE.Vector2(-10, -10)
  private hasPointer = false
  private pointerIdleFrames = 0
  private pendingSplashes: SplashRequest[] = []

  constructor(size = 256) {
    this.size = size

    const targetOptions: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    }

    this.fboA = new THREE.WebGLRenderTarget(size, size, targetOptions)
    this.fboB = new THREE.WebGLRenderTarget(size, size, targetOptions)
    this.current = this.fboA
    this.next = this.fboB

    this.simScene = new THREE.Scene()
    this.simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    this.simMaterial = new THREE.ShaderMaterial({
      vertexShader: waterSimVertexShader,
      fragmentShader: waterSimFragmentShader,
      uniforms: {
        uStateTex: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / size, 1 / size) },
        uPrevDrop: { value: new THREE.Vector2(-10, -10) },
        uCurrDrop: { value: new THREE.Vector2(-10, -10) },
        uDropActive: { value: 0 },
        uDropRadius: { value: 0.022 },
        uDropStrength: { value: 0.045 },
        uSplashPos: { value: new THREE.Vector2(-10, -10) },
        uSplashActive: { value: 0 },
        uSplashRadius: { value: 0.045 },
        uSplashStrength: { value: 0.28 },
      },
      depthTest: false,
      depthWrite: false,
    })

    const quadGeo = new THREE.PlaneGeometry(2, 2)
    this.simMesh = new THREE.Mesh(quadGeo, this.simMaterial)
    this.simScene.add(this.simMesh)
  }

  public updatePointerUV(u: number, v: number): void {
    if (!this.hasPointer) {
      this.prevPointerUV.set(u, v)
      this.currPointerUV.set(u, v)
      this.hasPointer = true
    } else {
      this.prevPointerUV.copy(this.currPointerUV)
      this.currPointerUV.set(u, v)
    }
    this.pointerIdleFrames = 0
  }

  public clearPointer(): void {
    this.hasPointer = false
  }

  public injectSplash(u: number, v: number, radius = 0.045, strength = 0.28): void {
    if (u < 0 || u > 1 || v < 0 || v > 1) return
    this.pendingSplashes.push({ u, v, radius, strength })
  }

  public step(gl: THREE.WebGLRenderer): THREE.Texture {
    const uniforms = this.simMaterial.uniforms
    uniforms.uStateTex.value = this.current.texture

    // Smooth pointer trail when pointer recently moved
    const moved = this.hasPointer && this.pointerIdleFrames < 3
    if (moved) {
      const dist = this.prevPointerUV.distanceTo(this.currPointerUV)
      uniforms.uPrevDrop.value.copy(this.prevPointerUV)
      uniforms.uCurrDrop.value.copy(this.currPointerUV)
      uniforms.uDropActive.value = dist > 0.0004 ? 1 : 0
      uniforms.uDropRadius.value = 0.022
      uniforms.uDropStrength.value = Math.min(0.08, 0.025 + dist * 0.9)
      this.prevPointerUV.copy(this.currPointerUV)
      this.pointerIdleFrames++
    } else {
      uniforms.uDropActive.value = 0
    }

    // Consume queued discrete splash (click or Koi jump)
    const splash = this.pendingSplashes.shift()
    if (splash) {
      uniforms.uSplashPos.value.set(splash.u, splash.v)
      uniforms.uSplashRadius.value = splash.radius
      uniforms.uSplashStrength.value = splash.strength
      uniforms.uSplashActive.value = 1
    } else {
      uniforms.uSplashActive.value = 0
    }

    const prevTarget = gl.getRenderTarget()
    const prevShadowAuto = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(this.next)
    gl.render(this.simScene, this.simCamera)
    gl.setRenderTarget(prevTarget)
    gl.shadowMap.autoUpdate = prevShadowAuto

    // Swap ping-pong FBOs
    const temp = this.current
    this.current = this.next
    this.next = temp

    return this.current.texture
  }

  public get texture(): THREE.Texture {
    return this.current.texture
  }

  public dispose(): void {
    this.fboA.dispose()
    this.fboB.dispose()
    this.simMesh.geometry.dispose()
    this.simMaterial.dispose()
  }
}

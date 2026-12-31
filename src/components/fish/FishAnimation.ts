import * as THREE from "three"

export type KoiPhase = "peaceful" | "approach" | "breach" | "greet" | "submerged"

export interface KoiPose {
  position: THREE.Vector3
  rotation: THREE.Euler
  phase: KoiPhase
  clip: "Swim" | "Jump"
  clipSpeed: number
  justBreached: boolean
  justLanded: boolean
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return a + diff * t
}

export class FishAnimationController {
  private elapsed = 0
  private lastY = -1.1
  private breachedTriggered = false
  private landedTriggered = false
  private currentPos = new THREE.Vector3(-4.5, -1.1, -3.5)
  private currentPitch = 0
  private currentYaw = 0
  private currentRoll = 0

  // Reusable scratch objects (zero per-frame allocations)
  private readonly targetPos = new THREE.Vector3()
  private readonly nextPos = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private readonly poseRot = new THREE.Euler()
  private readonly pose: KoiPose = {
    position: this.currentPos,
    rotation: this.poseRot,
    phase: "peaceful",
    clip: "Swim",
    clipSpeed: 1.0,
    justBreached: false,
    justLanded: false,
  }

  public reset(): void {
    this.elapsed = 0
    this.lastY = -1.1
    this.breachedTriggered = false
    this.landedTriggered = false
    this.currentPos.set(-4.5, -1.1, -3.5)
    this.currentPitch = 0
    this.currentYaw = 0
    this.currentRoll = 0
  }

  public update(delta: number, isDivingOrPortfolio: boolean, reducedMotion: boolean): KoiPose {
    const dt = Math.min(Math.max(delta, 0), 0.05)
    this.elapsed += dt

    let phase: KoiPhase = "peaceful"
    let clip: "Swim" | "Jump" = "Swim"
    let clipSpeed = 1.0
    let justBreached = false
    let justLanded = false

    let targetPitch = 0
    let targetYaw = 0
    let targetRoll = 0

    if (isDivingOrPortfolio) {
      if (this.elapsed < 5.1) {
        this.elapsed = 5.1
      }
      phase = "submerged"
      const t = this.elapsed * 0.42
      this.targetPos.set(
        Math.sin(t) * 4.8,
        -1.95 + Math.sin(t * 1.35) * 0.42,
        -3.4 + Math.cos(t * 0.8) * 3.1
      )
      this.nextPos.set(
        Math.sin(t + 0.05) * 4.8,
        -1.95 + Math.sin((t + 0.05) * 1.35) * 0.42,
        -3.4 + Math.cos((t + 0.05) * 0.8) * 3.1
      )
      this.dir.subVectors(this.nextPos, this.targetPos).normalize()
      targetYaw = Math.atan2(this.dir.x, this.dir.z)
      targetPitch = -Math.asin(THREE.MathUtils.clamp(this.dir.y, -0.8, 0.8))
      // Gentle natural banking roll along curved underwater path
      targetRoll = Math.sin(t * 0.9) * 0.14
      clip = "Swim"
      clipSpeed = 0.85
    } else if (reducedMotion) {
      phase = "greet"
      this.targetPos.set(-0.4, 0.15, 7.6)
      targetYaw = 0.35
      targetPitch = -0.15
      targetRoll = 0
      clip = "Swim"
      clipSpeed = 0.5
    } else if (this.elapsed < 2.2) {
      phase = "peaceful"
      const t = this.elapsed / 2.2
      const angle = -1.9 + t * 1.1
      this.targetPos.set(
        Math.sin(angle) * 5.2,
        -1.05 + Math.sin(t * Math.PI) * 0.25,
        1.5 + Math.cos(angle) * 3.8
      )
      targetYaw = Math.atan2(Math.cos(angle) * 5.2, -Math.sin(angle) * 3.8)
      targetPitch = -0.05
      targetRoll = Math.sin(t * Math.PI) * -0.08
      clip = "Swim"
      clipSpeed = 0.95
    } else if (this.elapsed < 3.7) {
      phase = "approach"
      const u = (this.elapsed - 2.2) / 1.5
      const smooth = u * u * (3 - 2 * u)
      this.targetPos.set(
        THREE.MathUtils.lerp(-3.4, -0.35, smooth),
        THREE.MathUtils.lerp(-0.85, -0.18, smooth),
        THREE.MathUtils.lerp(4.2, 7.3, smooth)
      )
      targetYaw = THREE.MathUtils.lerp(0.85, 0.28, smooth)
      targetPitch = THREE.MathUtils.lerp(-0.1, -0.52, smooth)
      targetRoll = Math.sin(u * Math.PI) * 0.08
      clip = "Swim"
      clipSpeed = 1.35
    } else if (this.elapsed < 5.05) {
      phase = "breach"
      const u = (this.elapsed - 3.7) / 1.35
      const arc = Math.sin(u * Math.PI)
      const y = -0.18 + arc * 2.25
      const z = THREE.MathUtils.lerp(7.3, 8.2, u)
      const x = THREE.MathUtils.lerp(-0.35, 0.15, u)
      this.targetPos.set(x, y, z)

      const dy = Math.cos(u * Math.PI) * 2.25
      targetPitch = -Math.atan2(dy, 1.9)
      targetYaw = THREE.MathUtils.lerp(0.28, 0.55, u)
      targetRoll = Math.sin(u * Math.PI) * 0.18
      clip = "Jump"
      clipSpeed = 1.25

      if (!this.breachedTriggered && this.lastY <= 0 && y > 0) {
        this.breachedTriggered = true
        justBreached = true
      }
      if (!this.landedTriggered && this.lastY > 0.08 && y <= 0.08 && u > 0.65) {
        this.landedTriggered = true
        justLanded = true
      }
    } else {
      phase = "greet"
      const g = this.elapsed - 5.05
      const rise = Math.min(1, g / 0.65)
      const bob = Math.sin(g * 2.2) * 0.07
      const circle = Math.sin(g * 0.7) * 0.35
      this.targetPos.set(
        0.15 + circle * 0.5,
        THREE.MathUtils.lerp(-0.12, 0.16, rise) + bob,
        7.8 + Math.cos(g * 0.7) * 0.25
      )
      targetYaw = 0.42 + Math.sin(g * 0.7) * 0.22
      targetPitch = -0.24 + Math.cos(g * 2.2) * 0.06
      targetRoll = Math.sin(g * 1.4) * 0.06
      clip = "Swim"
      clipSpeed = 0.9
    }

    // Frame-rate-independent exponential smoothing keeps jump arc silky across jittery frames
    const posLerp = 1 - Math.exp(-(phase === "breach" ? 16 : 6.5) * dt)
    const rotLerp = 1 - Math.exp(-(phase === "breach" ? 14 : 7.0) * dt)

    this.currentPos.lerp(this.targetPos, posLerp)
    this.lastY = this.currentPos.y

    this.currentPitch = THREE.MathUtils.lerp(this.currentPitch, targetPitch, rotLerp)
    this.currentYaw = lerpAngle(this.currentYaw, targetYaw, rotLerp)
    this.currentRoll = THREE.MathUtils.lerp(this.currentRoll, targetRoll, rotLerp)
    this.poseRot.set(this.currentPitch, this.currentYaw, this.currentRoll)

    this.pose.phase = phase
    this.pose.clip = clip
    this.pose.clipSpeed = clipSpeed
    this.pose.justBreached = justBreached
    this.pose.justLanded = justLanded

    return this.pose
  }
}

export type Vec3 = [number, number, number]
export type Mat3 = [Vec3, Vec3, Vec3]

/** Rotation: yaw about the vertical (y) axis, then pitch about x. Rows are screen x, screen y, depth. */
export function rotationMatrix(yaw: number, pitch: number): Mat3 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  // Rx(pitch) * Ry(yaw)
  return [
    [cy, 0, sy],
    [sy * sp, cp, -cy * sp],
    [-sy * cp, sp, cy * cp],
  ]
}

export function project(R: Mat3, p: Vec3, scale: number, w: number, h: number): { x: number; y: number; d: number } {
  const x = R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2]
  const y = R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2]
  const d = R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2]
  return { x: w / 2 + x * scale, y: h / 2 - y * scale, d }
}

export const clampPitch = (p: number) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, p))

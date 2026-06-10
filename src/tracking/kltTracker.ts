export interface FeaturePoint {
  x: number
  y: number
  prevX?: number
  prevY?: number
  status: number
  error?: number
}

export interface TrackedRegion {
  x: number
  y: number
  width: number
  height: number
  confidence: number
}

export interface KLTConfig {
  maxCorners: number
  qualityLevel: number
  minDistance: number
  blockSize: number
  windowSize: number
  maxLevel: number
  maxIterations: number
  epsilon: number
  minEigThreshold: number
}

const DEFAULT_CONFIG: KLTConfig = {
  maxCorners: 100,
  qualityLevel: 0.01,
  minDistance: 7,
  blockSize: 7,
  windowSize: 21,
  maxLevel: 3,
  maxIterations: 30,
  epsilon: 0.03,
  minEigThreshold: 1e-4,
}

export class KLTTracker {
  private config: KLTConfig
  private prevPyramid: Float32Array[] = []
  private prevGradX: Float32Array[] = []
  private prevGradY: Float32Array[] = []
  private features: FeaturePoint[] = []
  private width: number = 0
  private height: number = 0

  constructor(config?: Partial<KLTConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  setFeatures(features: { x: number; y: number }[]) {
    this.features = features.map((f) => ({
      x: f.x,
      y: f.y,
      status: 1,
    }))
  }

  getFeatures(): FeaturePoint[] {
    return this.features.filter((f) => f.status === 1)
  }

  detectFeatures(imageData: ImageData) {
    const { width, height } = imageData
    this.width = width
    this.height = height

    const gray = this.rgbToGray(imageData)
    const corners = this.shiTomasiCorners(
      gray,
      width,
      height,
      this.config.maxCorners,
      this.config.qualityLevel,
      this.config.minDistance,
      this.config.blockSize
    )

    this.features = corners.map((c) => ({
      x: c.x,
      y: c.y,
      status: 1,
    }))

    this.buildPyramid(gray)
    this.computeGradients()
  }

  track(imageData: ImageData): FeaturePoint[] {
    const { width, height } = imageData
    this.width = width
    this.height = height

    const gray = this.rgbToGray(imageData)
    const currPyramid = this.buildPyramid(gray)
    const currGradX: Float32Array[] = []
    const currGradY: Float32Array[] = []

    for (let level = 0; level < currPyramid.length; level++) {
      const levelWidth = Math.max(1, width >> level)
      const levelHeight = Math.max(1, height >> level)
      const { gradX, gradY } = this.sobelGradients(currPyramid[level], levelWidth, levelHeight)
      currGradX.push(gradX)
      currGradY.push(gradY)
    }

    const winSize = this.config.windowSize
    const halfWin = (winSize - 1) / 2

    for (let i = 0; i < this.features.length; i++) {
      const feature = this.features[i]
      if (feature.status !== 1) continue

      let x = feature.x
      let y = feature.y
      let status = 1
      let error = 0

      for (let level = this.config.maxLevel; level >= 0; level--) {
        const levelWidth = Math.max(1, width >> level)
        const levelHeight = Math.max(1, height >> level)
        const scale = 1 / (1 << level)

        const levelX = x * scale
        const levelY = y * scale

        const result = this.lucasKanadeStep(
          this.prevPyramid[level] || currPyramid[level],
          currPyramid[level],
          this.prevGradX[level] || currGradX[level],
          this.prevGradY[level] || currGradY[level],
          levelX,
          levelY,
          levelWidth,
          levelHeight,
          halfWin,
          this.config.maxIterations,
          this.config.epsilon
        )

        if (!result.success) {
          status = 0
          break
        }

        x = (levelX + result.dx) * (1 << level)
        y = (levelY + result.dy) * (1 << level)
        error = result.error
      }

      if (status === 1) {
        if (x < 0 || x >= width || y < 0 || y >= height) {
          status = 0
        }
      }

      feature.prevX = feature.x
      feature.prevY = feature.y
      feature.x = x
      feature.y = y
      feature.status = status
      feature.error = error
    }

    this.prevPyramid = currPyramid
    this.prevGradX = currGradX
    this.prevGradY = currGradY

    return this.features.filter((f) => f.status === 1)
  }

  private rgbToGray(imageData: ImageData): Float32Array {
    const { data, width, height } = imageData
    const gray = new Float32Array(width * height)

    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      gray[j] = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
    }

    return gray
  }

  private buildPyramid(image: Float32Array): Float32Array[] {
    const pyramid: Float32Array[] = [image]
    let current = image
    let w = this.width
    let h = this.height

    for (let level = 1; level <= this.config.maxLevel; level++) {
      const newW = Math.max(1, w >> 1)
      const newH = Math.max(1, h >> 1)
      const downsampled = new Float32Array(newW * newH)

      for (let y = 0; y < newH; y++) {
        for (let x = 0; x < newW; x++) {
          const srcX = x * 2
          const srcY = y * 2

          let sum = 0
          let count = 0

          for (let dy = -1; dy <= 2; dy++) {
            for (let dx = -1; dx <= 2; dx++) {
              const sy = srcY + dy
              const sx = srcX + dx
              if (sy >= 0 && sy < h && sx >= 0 && sx < w) {
                sum += current[sy * w + sx]
                count++
              }
            }
          }

          downsampled[y * newW + x] = sum / count
        }
      }

      pyramid.push(downsampled)
      current = downsampled
      w = newW
      h = newH
    }

    return pyramid
  }

  private sobelGradients(image: Float32Array, width: number, height: number) {
    const gradX = new Float32Array(width * height)
    const gradY = new Float32Array(width * height)

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x

        const gx =
          -image[idx - width - 1] + image[idx - width + 1] +
          -2 * image[idx - 1] + 2 * image[idx + 1] +
          -image[idx + width - 1] + image[idx + width + 1]

        const gy =
          -image[idx - width - 1] + -2 * image[idx - width] + -image[idx - width + 1] +
          image[idx + width - 1] + 2 * image[idx + width] + image[idx + width + 1]

        gradX[idx] = gx * 0.25
        gradY[idx] = gy * 0.25
      }
    }

    return { gradX, gradY }
  }

  private computeGradients() {
    this.prevGradX = []
    this.prevGradY = []

    let w = this.width
    let h = this.height

    for (let level = 0; level <= this.config.maxLevel; level++) {
      const { gradX, gradY } = this.sobelGradients(this.prevPyramid[level], w, h)
      this.prevGradX.push(gradX)
      this.prevGradY.push(gradY)
      w = Math.max(1, w >> 1)
      h = Math.max(1, h >> 1)
    }
  }

  private lucasKanadeStep(
    prevImg: Float32Array,
    currImg: Float32Array,
    gradX: Float32Array,
    gradY: Float32Array,
    x: number,
    y: number,
    width: number,
    height: number,
    halfWin: number,
    maxIter: number,
    epsilon: number
  ): { success: boolean; dx: number; dy: number; error: number } {
    const ix = Math.floor(x)
    const iy = Math.floor(y)

    if (
      ix - halfWin < 1 ||
      ix + halfWin >= width - 1 ||
      iy - halfWin < 1 ||
      iy + halfWin >= height - 1
    ) {
      return { success: false, dx: 0, dy: 0, error: Infinity }
    }

    let dx = 0
    let dy = 0
    const winSize = halfWin * 2 + 1
    const numPixels = winSize * winSize

    let gxx = 0
    let gxy = 0
    let gyy = 0

    const subX = x - ix
    const subY = y - iy

    for (let wy = -halfWin; wy <= halfWin; wy++) {
      for (let wx = -halfWin; wx <= halfWin; wx++) {
        const px = ix + wx
        const py = iy + wy
        const idx = py * width + px

        const gx = this.bilinearSample(gradX, width, height, px + subX, py + subY)
        const gy = this.bilinearSample(gradY, width, height, px + subX, py + subY)

        gxx += gx * gx
        gxy += gx * gy
        gyy += gy * gy
      }
    }

    const det = gxx * gyy - gxy * gxy
    if (det < this.config.minEigThreshold * numPixels) {
      return { success: false, dx: 0, dy: 0, error: Infinity }
    }

    const invGxx = gyy / det
    const invGxy = -gxy / det
    const invGyy = gxx / det

    for (let iter = 0; iter < maxIter; iter++) {
      let b1 = 0
      let b2 = 0
      let error = 0

      for (let wy = -halfWin; wy <= halfWin; wy++) {
        for (let wx = -halfWin; wx <= halfWin; wx++) {
          const px = x + wx + dx
          const py = y + wy + dy

          const prevVal = this.bilinearSample(prevImg, width, height, x + wx, y + wy)
          const currVal = this.bilinearSample(currImg, width, height, px, py)

          const diff = prevVal - currVal
          error += diff * diff

          const gx = this.bilinearSample(gradX, width, height, px, py)
          const gy = this.bilinearSample(gradY, width, height, px, py)

          b1 += gx * diff
          b2 += gy * diff
        }
      }

      const deltaX = invGxx * b1 + invGxy * b2
      const deltaY = invGxy * b1 + invGyy * b2

      dx += deltaX
      dy += deltaY

      if (deltaX * deltaX + deltaY * deltaY < epsilon * epsilon) {
        return { success: true, dx, dy, error: error / numPixels }
      }
    }

    return { success: true, dx, dy, error: 0 }
  }

  private bilinearSample(image: Float32Array, width: number, height: number, x: number, y: number): number {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const x1 = x0 + 1
    const y1 = y0 + 1

    const fx = x - x0
    const fy = y - y0

    if (x0 < 0 || x1 >= width || y0 < 0 || y1 >= height) {
      if (x >= 0 && x < width && y >= 0 && y < height) {
        return image[Math.floor(y) * width + Math.floor(x)]
      }
      return 0
    }

    const idx00 = y0 * width + x0
    const idx10 = y0 * width + x1
    const idx01 = y1 * width + x0
    const idx11 = y1 * width + x1

    const v00 = image[idx00]
    const v10 = image[idx10]
    const v01 = image[idx01]
    const v11 = image[idx11]

    const v0 = v00 * (1 - fx) + v10 * fx
    const v1 = v01 * (1 - fx) + v11 * fx

    return v0 * (1 - fy) + v1 * fy
  }

  private shiTomasiCorners(
    gray: Float32Array,
    width: number,
    height: number,
    maxCorners: number,
    qualityLevel: number,
    minDistance: number,
    blockSize: number
  ): { x: number; y: number; quality: number }[] {
    const halfBlock = Math.floor(blockSize / 2)
    const scores: { x: number; y: number; quality: number }[] = []

    const { gradX, gradY } = this.sobelGradients(gray, width, height)

    let maxQuality = 0

    for (let y = halfBlock; y < height - halfBlock; y++) {
      for (let x = halfBlock; x < width - halfBlock; x++) {
        let gxx = 0
        let gxy = 0
        let gyy = 0

        for (let by = -halfBlock; by <= halfBlock; by++) {
          for (let bx = -halfBlock; bx <= halfBlock; bx++) {
            const idx = (y + by) * width + (x + bx)
            const gx = gradX[idx]
            const gy = gradY[idx]
            gxx += gx * gx
            gxy += gx * gy
            gyy += gy * gy
          }
        }

        const trace = gxx + gyy
        const det = gxx * gyy - gxy * gxy
        const eigMin = (trace - Math.sqrt(trace * trace - 4 * det)) / 2

        if (eigMin > maxQuality) {
          maxQuality = eigMin
        }

        scores.push({ x, y, quality: eigMin })
      }
    }

    const threshold = maxQuality * qualityLevel
    const goodCorners = scores.filter((c) => c.quality > threshold)

    goodCorners.sort((a, b) => b.quality - a.quality)

    const selected: { x: number; y: number; quality: number }[] = []
    const minDistSq = minDistance * minDistance

    for (const corner of goodCorners) {
      let tooClose = false

      for (const s of selected) {
        const dx = corner.x - s.x
        const dy = corner.y - s.y
        if (dx * dx + dy * dy < minDistSq) {
          tooClose = true
          break
        }
      }

      if (!tooClose) {
        selected.push(corner)
        if (selected.length >= maxCorners) break
      }
    }

    return selected
  }

  computeTrackedRegion(
    initialRegion: { x: number; y: number; width: number; height: number }
  ): TrackedRegion | null {
    const activeFeatures = this.features.filter(
      (f) =>
        f.status === 1 &&
        f.prevX !== undefined &&
        f.prevY !== undefined &&
        f.x >= initialRegion.x &&
        f.x <= initialRegion.x + initialRegion.width &&
        f.y >= initialRegion.y &&
        f.y <= initialRegion.y + initialRegion.height
    )

    if (activeFeatures.length < 4) return null

    let avgDx = 0
    let avgDy = 0
    let totalWeight = 0

    for (const f of activeFeatures) {
      if (f.prevX === undefined || f.prevY === undefined) continue
      const dx = f.x - f.prevX
      const dy = f.y - f.prevY
      const weight = 1 / (1 + (f.error || 0))
      avgDx += dx * weight
      avgDy += dy * weight
      totalWeight += weight
    }

    avgDx /= totalWeight
    avgDy /= totalWeight

    const inlierFeatures = activeFeatures.filter((f) => {
      if (f.prevX === undefined || f.prevY === undefined) return false
      const dx = f.x - f.prevX
      const dy = f.y - f.prevY
      const residual = (dx - avgDx) * (dx - avgDx) + (dy - avgDy) * (dy - avgDy)
      return residual < 4
    })

    if (inlierFeatures.length < 4) return null

    let finalDx = 0
    let finalDy = 0
    let finalWeight = 0

    for (const f of inlierFeatures) {
      if (f.prevX === undefined || f.prevY === undefined) continue
      const dx = f.x - f.prevX
      const dy = f.y - f.prevY
      const weight = 1 / (1 + (f.error || 0))
      finalDx += dx * weight
      finalDy += dy * weight
      finalWeight += weight
    }

    finalDx /= finalWeight
    finalDy /= finalWeight

    const confidence = Math.min(1, inlierFeatures.length / 10)

    return {
      x: initialRegion.x + finalDx,
      y: initialRegion.y + finalDy,
      width: initialRegion.width,
      height: initialRegion.height,
      confidence,
    }
  }

  reset() {
    this.prevPyramid = []
    this.prevGradX = []
    this.prevGradY = []
    this.features = []
    this.width = 0
    this.height = 0
  }
}

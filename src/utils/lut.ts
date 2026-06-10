export interface LUTData {
  id: string
  name: string
  size: number
  data: Float32Array
  domainMin: [number, number, number]
  domainMax: [number, number, number]
  intensity: number
  enabled: boolean
}

export const parseCubeLUT = (content: string, name: string): LUTData => {
  const lines = content.split(/\r?\n/)
  let size = 0
  let domainMin: [number, number, number] = [0, 0, 0]
  let domainMax: [number, number, number] = [1, 1, 1]
  const values: number[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    if (trimmed.toUpperCase().startsWith('LUT_3D_SIZE')) {
      const parts = trimmed.split(/\s+/)
      size = parseInt(parts[1], 10)
      continue
    }

    if (trimmed.toUpperCase().startsWith('DOMAIN_MIN')) {
      const parts = trimmed.split(/\s+/)
      domainMin = [parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]
      continue
    }

    if (trimmed.toUpperCase().startsWith('DOMAIN_MAX')) {
      const parts = trimmed.split(/\s+/)
      domainMax = [parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]
      continue
    }

    if (trimmed.toUpperCase().startsWith('LUT_1D_SIZE')) {
      continue
    }

    const parts = trimmed.split(/\s+/)
    if (parts.length >= 3) {
      const r = parseFloat(parts[0])
      const g = parseFloat(parts[1])
      const b = parseFloat(parts[2])
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
        values.push(r, g, b)
      }
    }
  }

  if (size <= 0) {
    const cubeRoot = Math.round(Math.cbrt(values.length / 3))
    if (cubeRoot * cubeRoot * cubeRoot * 3 === values.length) {
      size = cubeRoot
    } else {
      size = 33
    }
  }

  const expectedSize = size * size * size * 3
  const data = new Float32Array(Math.max(values.length, expectedSize))
  
  for (let i = 0; i < values.length && i < expectedSize; i++) {
    data[i] = values[i]
  }

  return {
    id: `lut_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    name,
    size,
    data,
    domainMin,
    domainMax,
    intensity: 1.0,
    enabled: true,
  }
}

export const generateIdentityLUT = (size: number = 33): LUTData => {
  const data = new Float32Array(size * size * size * 3)
  let idx = 0

  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        data[idx++] = r / (size - 1)
        data[idx++] = g / (size - 1)
        data[idx++] = b / (size - 1)
      }
    }
  }

  return {
    id: `lut_identity_${Date.now()}`,
    name: 'Identity',
    size,
    data,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    intensity: 1.0,
    enabled: true,
  }
}

export const lerpLUT = (
  lut: LUTData,
  intensity: number
): Float32Array => {
  const identity = generateIdentityLUT(lut.size)
  const result = new Float32Array(lut.data.length)

  for (let i = 0; i < lut.data.length; i++) {
    result[i] = identity.data[i] + (lut.data[i] - identity.data[i]) * intensity
  }

  return result
}

export const createLUTTexture3D = (
  gl: WebGL2RenderingContext,
  lut: LUTData
): WebGLTexture | null => {
  const texture = gl.createTexture()
  if (!texture) return null

  gl.bindTexture(gl.TEXTURE_3D, texture)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)

  gl.texImage3D(
    gl.TEXTURE_3D,
    0,
    gl.RGB32F,
    lut.size,
    lut.size,
    lut.size,
    0,
    gl.RGB,
    gl.FLOAT,
    lut.data
  )

  return texture
}

export const createLUTTexture2D = (
  gl: WebGLRenderingContext,
  lut: LUTData
): WebGLTexture | null => {
  const texture = gl.createTexture()
  if (!texture) return null

  const size = lut.size
  const width = size * size
  const height = size

  const packedData = new Float32Array(width * height * 3)
  let srcIdx = 0
  let dstIdx = 0

  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const x = r + b * size
        const y = g
        const pixelIdx = (y * width + x) * 3
        packedData[pixelIdx] = lut.data[srcIdx]
        packedData[pixelIdx + 1] = lut.data[srcIdx + 1]
        packedData[pixelIdx + 2] = lut.data[srcIdx + 2]
        srcIdx += 3
      }
    }
  }

  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  const ext = gl.getExtension('OES_texture_float')
  if (ext) {
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGB,
      width,
      height,
      0,
      gl.RGB,
      gl.FLOAT,
      packedData
    )
  } else {
    const byteData = new Uint8Array(packedData.length)
    for (let i = 0; i < packedData.length; i++) {
      byteData[i] = Math.max(0, Math.min(255, Math.round(packedData[i] * 255)))
    }
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGB,
      width,
      height,
      0,
      gl.RGB,
      gl.UNSIGNED_BYTE,
      byteData
    )
  }

  return texture
}

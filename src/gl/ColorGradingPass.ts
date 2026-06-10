import { colorGradingVertexShader, colorGradingFragmentShader } from './shaders/colorGrading'
import { createLUTTexture2D } from '@/utils/lut'
import type { LUTData } from '@/utils/lut'

export interface ColorGradingSettings {
  brightness: number
  contrast: number
  saturation: number
  exposure: number
  gamma: number
  gain: [number, number, number]
  lift: [number, number, number]
  luts: LUTData[]
}

export class ColorGradingPass {
  private gl: WebGLRenderingContext
  private program: WebGLProgram | null = null
  private positionBuffer: WebGLBuffer | null = null
  private texCoordBuffer: WebGLBuffer | null = null
  private lutTextures: Map<string, WebGLTexture> = new Map()
  private framebuffer: WebGLFramebuffer | null = null
  private renderTexture: WebGLTexture | null = null
  private width: number = 0
  private height: number = 0

  constructor(gl: WebGLRenderingContext, width: number, height: number) {
    this.gl = gl
    this.width = width
    this.height = height
    this.init()
  }

  private init() {
    const gl = this.gl

    const vertexShader = this.createShader(gl.VERTEX_SHADER, colorGradingVertexShader)
    const fragmentShader = this.createShader(gl.FRAGMENT_SHADER, colorGradingFragmentShader)

    if (!vertexShader || !fragmentShader) {
      throw new Error('Failed to create color grading shaders')
    }

    this.program = gl.createProgram()
    if (!this.program) {
      throw new Error('Failed to create color grading program')
    }

    gl.attachShader(this.program, vertexShader)
    gl.attachShader(this.program, fragmentShader)
    gl.linkProgram(this.program)

    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      console.error('Color grading program link error:', gl.getProgramInfoLog(this.program))
      throw new Error('Failed to link color grading program')
    }

    this.positionBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer)
    const positions = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)

    this.texCoordBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer)
    const texCoords = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])
    gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW)

    this.createFramebuffer()
  }

  private createShader(type: number, source: string): WebGLShader | null {
    const gl = this.gl
    const shader = gl.createShader(type)
    if (!shader) return null

    gl.shaderSource(shader, source)
    gl.compileShader(shader)

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader))
      gl.deleteShader(shader)
      return null
    }

    return shader
  }

  private createFramebuffer() {
    const gl = this.gl

    this.framebuffer = gl.createFramebuffer()
    this.renderTexture = gl.createTexture()

    gl.bindTexture(gl.TEXTURE_2D, this.renderTexture)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      this.width,
      this.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.renderTexture,
      0
    )
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  resize(width: number, height: number) {
    this.width = width
    this.height = height

    const gl = this.gl
    if (this.renderTexture) {
      gl.bindTexture(gl.TEXTURE_2D, this.renderTexture)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      )
    }
  }

  updateLUTs(luts: LUTData[]) {
    const gl = this.gl

    this.lutTextures.forEach((tex) => {
      gl.deleteTexture(tex)
    })
    this.lutTextures.clear()

    for (const lut of luts) {
      if (lut.enabled && lut.intensity > 0) {
        const texture = createLUTTexture2D(gl, lut)
        if (texture) {
          this.lutTextures.set(lut.id, texture)
        }
      }
    }
  }

  getFramebuffer(): WebGLFramebuffer | null {
    return this.framebuffer
  }

  getRenderTexture(): WebGLTexture | null {
    return this.renderTexture
  }

  render(inputTexture: WebGLTexture | null, settings: ColorGradingSettings) {
    const gl = this.gl
    const program = this.program

    if (!program || !inputTexture) return

    gl.useProgram(program)

    const positionLoc = gl.getAttribLocation(program, 'a_position')
    const texCoordLoc = gl.getAttribLocation(program, 'a_texCoord')

    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer)
    gl.enableVertexAttribArray(positionLoc)
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0)

    gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer)
    gl.enableVertexAttribArray(texCoordLoc)
    gl.vertexAttribPointer(texCoordLoc, 2, gl.FLOAT, false, 0, 0)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, inputTexture)
    gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0)

    const enabledLuts = settings.luts.filter((l) => l.enabled && l.intensity > 0)
    const lutCount = Math.min(enabledLuts.length, 3)
    gl.uniform1i(gl.getUniformLocation(program, 'u_lutCount'), lutCount)

    for (let i = 0; i < lutCount; i++) {
      const lut = enabledLuts[i]
      const texture = this.lutTextures.get(lut.id)

      if (texture) {
        gl.activeTexture(gl.TEXTURE1 + i)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(gl.getUniformLocation(program, `u_lut${i + 1}`), i + 1)
        gl.uniform1f(gl.getUniformLocation(program, `u_lut${i + 1}Intensity`), lut.intensity)
        gl.uniform1f(gl.getUniformLocation(program, `u_lut${i + 1}Size`), lut.size)
      }
    }

    gl.uniform1f(gl.getUniformLocation(program, 'u_brightness'), settings.brightness)
    gl.uniform1f(gl.getUniformLocation(program, 'u_contrast'), settings.contrast)
    gl.uniform1f(gl.getUniformLocation(program, 'u_saturation'), settings.saturation)
    gl.uniform1f(gl.getUniformLocation(program, 'u_exposure'), settings.exposure)
    gl.uniform1f(gl.getUniformLocation(program, 'u_gamma'), settings.gamma)
    gl.uniform3fv(gl.getUniformLocation(program, 'u_gain'), settings.gain)
    gl.uniform3fv(gl.getUniformLocation(program, 'u_lift'), settings.lift)

    gl.viewport(0, 0, this.width, this.height)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  destroy() {
    const gl = this.gl

    if (this.program) {
      gl.deleteProgram(this.program)
      this.program = null
    }
    if (this.positionBuffer) {
      gl.deleteBuffer(this.positionBuffer)
      this.positionBuffer = null
    }
    if (this.texCoordBuffer) {
      gl.deleteBuffer(this.texCoordBuffer)
      this.texCoordBuffer = null
    }
    this.lutTextures.forEach((tex) => {
      gl.deleteTexture(tex)
    })
    this.lutTextures.clear()
    if (this.framebuffer) {
      gl.deleteFramebuffer(this.framebuffer)
      this.framebuffer = null
    }
    if (this.renderTexture) {
      gl.deleteTexture(this.renderTexture)
      this.renderTexture = null
    }
  }
}

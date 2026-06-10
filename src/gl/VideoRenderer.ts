import {
  vertexShaderSource,
  simpleFragmentShader,
  fadeFragmentShader,
  wipeFragmentShader,
  slideFragmentShader,
  zoomFragmentShader,
  flip3DFragmentShader,
  dissolveFragmentShader,
} from './shaders/transitions'
import { ColorGradingPass } from './ColorGradingPass'
import type { ColorGradingSettings } from './ColorGradingPass'
import type { TransitionType } from '@/types'

export type GLContextLostCallback = (lost: boolean) => void

export class GLVideoRenderer {
  private canvas: HTMLCanvasElement | null = null
  private gl: WebGLRenderingContext | null = null
  private program: WebGLProgram | null = null
  private transitionPrograms: Map<TransitionType, WebGLProgram> = new Map()
  private fromTexture: WebGLTexture | null = null
  private toTexture: WebGLTexture | null = null
  private currentTransition: TransitionType | null = null
  private transitionProgress: number = 0
  private width: number = 0
  private height: number = 0
  private positionBuffer: WebGLBuffer | null = null
  private texCoordBuffer: WebGLBuffer | null = null
  private isContextLost: boolean = false
  private contextLostCallbacks: Set<GLContextLostCallback> = new Set()
  private restoreAttempts: number = 0
  private maxRestoreAttempts: number = 10
  private colorGradingPass: ColorGradingPass | null = null
  private colorGradingEnabled: boolean = false
  private colorGradingSettings: ColorGradingSettings = {
    brightness: 0,
    contrast: 1,
    saturation: 1,
    exposure: 0,
    gamma: 1,
    gain: [1, 1, 1],
    lift: [0, 0, 0],
    luts: [],
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.init()
    this.setupContextListeners()
  }

  private init() {
    const canvas = this.canvas!
    const gl = canvas.getContext('webgl', {
      preserveDrawingBuffer: false,
      antialias: false,
      premultipliedAlpha: true,
      alpha: false,
      depth: false,
      stencil: false,
    })
    
    if (!gl) {
      throw new Error('WebGL not supported')
    }

    this.gl = gl
    this.width = canvas.width
    this.height = canvas.height
    this.isContextLost = false
    this.restoreAttempts = 0

    this.setupGLState()
    this.createBuffers()
    this.createPrograms()
    this.createTextures()
  }

  private setupGLState() {
    const gl = this.gl!
    
    gl.viewport(0, 0, this.width, this.height)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.CULL_FACE)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }

  private setupContextListeners() {
    const canvas = this.canvas!

    canvas.addEventListener('webglcontextlost', this.handleContextLost as EventListener)
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored as EventListener)
    
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
  }

  private handleContextLost = (event: WebGLContextEvent) => {
    event.preventDefault()
    this.isContextLost = true
    this.notifyContextLost(true)
    console.warn('WebGL context lost')
  }

  private handleContextRestored = (event: Event) => {
    console.log('WebGL context restored, reinitializing...')
    
    try {
      this.cleanupGLResources()
      this.init()
      this.notifyContextLost(false)
      console.log('WebGL context successfully restored')
    } catch (error) {
      console.error('Failed to restore WebGL context:', error)
      this.scheduleRestore()
    }
  }

  private scheduleRestore() {
    if (this.restoreAttempts >= this.maxRestoreAttempts) {
      console.error('Max WebGL restore attempts reached')
      return
    }

    this.restoreAttempts++
    const delay = Math.min(100 * Math.pow(2, this.restoreAttempts), 5000)
    
    setTimeout(() => {
      if (this.isContextLost && this.canvas) {
        try {
          this.cleanupGLResources()
          this.init()
          this.notifyContextLost(false)
        } catch {
          this.scheduleRestore()
        }
      }
    }, delay)
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      if (this.isContextLost) {
        console.log('Page visible, attempting WebGL restore')
        try {
          this.cleanupGLResources()
          this.init()
          this.notifyContextLost(false)
        } catch (error) {
          console.warn('WebGL restore on visibility change failed:', error)
        }
      }
    }
  }

  private cleanupGLResources() {
    const gl = this.gl
    if (!gl) return

    if (this.positionBuffer) {
      try { gl.deleteBuffer(this.positionBuffer) } catch {}
      this.positionBuffer = null
    }
    if (this.texCoordBuffer) {
      try { gl.deleteBuffer(this.texCoordBuffer) } catch {}
      this.texCoordBuffer = null
    }
    if (this.fromTexture) {
      try { gl.deleteTexture(this.fromTexture) } catch {}
      this.fromTexture = null
    }
    if (this.toTexture) {
      try { gl.deleteTexture(this.toTexture) } catch {}
      this.toTexture = null
    }
    
    this.transitionPrograms.forEach((program) => {
      try { gl.deleteProgram(program) } catch {}
    })
    this.transitionPrograms.clear()
    
    if (this.program) {
      try { gl.deleteProgram(this.program) } catch {}
      this.program = null
    }

    if (this.colorGradingPass) {
      try { this.colorGradingPass.destroy() } catch {}
      this.colorGradingPass = null
    }
  }

  private createBuffers() {
    const gl = this.gl!

    this.positionBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer)
    const positions = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
       1,  1,
    ])
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)

    this.texCoordBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer)
    const texCoords = new Float32Array([
      0, 1,
      1, 1,
      0, 0,
      1, 0,
    ])
    gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW)
  }

  private createPrograms() {
    this.program = this.createProgram(vertexShaderSource, simpleFragmentShader)
    this.transitionPrograms.set('fade', this.createProgram(vertexShaderSource, fadeFragmentShader))
    this.transitionPrograms.set('wipe', this.createProgram(vertexShaderSource, wipeFragmentShader))
    this.transitionPrograms.set('slide', this.createProgram(vertexShaderSource, slideFragmentShader))
    this.transitionPrograms.set('zoom', this.createProgram(vertexShaderSource, zoomFragmentShader))
    this.transitionPrograms.set('flip3d', this.createProgram(vertexShaderSource, flip3DFragmentShader))
    this.transitionPrograms.set('dissolve', this.createProgram(vertexShaderSource, dissolveFragmentShader))
  }

  private createProgram(vertexSource: string, fragmentSource: string): WebGLProgram {
    const gl = this.gl!
    
    const vertexShader = this.createShader(gl.VERTEX_SHADER, vertexSource)
    const fragmentShader = this.createShader(gl.FRAGMENT_SHADER, fragmentSource)
    
    const program = gl.createProgram()!
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program)
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      throw new Error(`Program link error: ${error}`)
    }
    
    return program
  }

  private createShader(type: number, source: string): WebGLShader {
    const gl = this.gl!
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader)
      gl.deleteShader(shader)
      throw new Error(`Shader compile error: ${error}`)
    }
    
    return shader
  }

  private createTextures() {
    this.fromTexture = this.createSingleTexture()
    this.toTexture = this.createSingleTexture()
  }

  private createSingleTexture(): WebGLTexture {
    const gl = this.gl!
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255])
    )
    
    return texture
  }

  public updateTexture(source: HTMLVideoElement | HTMLImageElement | ImageData, isFrom: boolean = true) {
    if (this.isContextLost) {
      console.warn('WebGL context lost, skipping texture update')
      return
    }

    const gl = this.gl
    if (!gl) return

    const texture = isFrom ? this.fromTexture : this.toTexture
    if (!texture) return
    
    gl.bindTexture(gl.TEXTURE_2D, texture)
    
    try {
      if (source instanceof ImageData) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          source.width,
          source.height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          source.data
        )
      } else {
        if ('readyState' in source && source.readyState < 2) {
          return
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource)
      }
    } catch (error) {
      console.warn('Failed to update texture:', error)
    }
  }

  public setTransition(transition: TransitionType | null, progress: number = 0) {
    this.currentTransition = transition
    this.transitionProgress = progress
  }

  public render() {
    if (this.isContextLost || !this.gl) {
      return
    }

    const gl = this.gl
    
    try {
      const useColorGrading = this.colorGradingEnabled && this.colorGradingPass
      
      if (useColorGrading) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.colorGradingPass!.getFramebuffer())
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }

      gl.clear(gl.COLOR_BUFFER_BIT)
      
      let program = this.program
      if (this.currentTransition && this.transitionPrograms.has(this.currentTransition)) {
        program = this.transitionPrograms.get(this.currentTransition)!
      }
      
      if (!program) return
      
      gl.useProgram(program)
      
      const positionLocation = gl.getAttribLocation(program, 'a_position')
      if (positionLocation >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer)
        gl.enableVertexAttribArray(positionLocation)
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)
      }
      
      const texCoordLocation = gl.getAttribLocation(program, 'a_texCoord')
      if (texCoordLocation >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer)
        gl.enableVertexAttribArray(texCoordLocation)
        gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0)
      }
      
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.fromTexture)
      const fromTexLocation = gl.getUniformLocation(program, 'u_fromTexture')
      if (fromTexLocation !== null) {
        gl.uniform1i(fromTexLocation, 0)
      }
      
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, this.toTexture)
      const toTexLocation = gl.getUniformLocation(program, 'u_toTexture')
      if (toTexLocation !== null) {
        gl.uniform1i(toTexLocation, 1)
      }
      
      const textureLocation = gl.getUniformLocation(program, 'u_texture')
      if (textureLocation !== null) {
        gl.uniform1i(textureLocation, 0)
      }
      
      const progressLocation = gl.getUniformLocation(program, 'u_progress')
      if (progressLocation !== null) {
        gl.uniform1f(progressLocation, this.transitionProgress)
      }
      
      const directionLocation = gl.getUniformLocation(program, 'u_direction')
      if (directionLocation !== null) {
        gl.uniform2f(directionLocation, 1.0, 0.0)
      }
      
      const axisLocation = gl.getUniformLocation(program, 'u_axis')
      if (axisLocation !== null) {
        gl.uniform2f(axisLocation, 1.0, 0.0)
      }
      
      const noiseScaleLocation = gl.getUniformLocation(program, 'u_noiseScale')
      if (noiseScaleLocation !== null) {
        gl.uniform1f(noiseScaleLocation, 10.0)
      }
      
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      
      if (useColorGrading) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.clear(gl.COLOR_BUFFER_BIT)
        this.colorGradingPass!.render(
          this.colorGradingPass!.getRenderTexture(),
          this.colorGradingSettings
        )
      }
      
      const error = gl.getError()
      if (error !== gl.NO_ERROR) {
        console.warn(`WebGL error after render: ${error}`)
      }
    } catch (error) {
      console.error('WebGL render error:', error)
    }
  }

  public resize(width: number, height: number) {
    if (this.isContextLost || !this.gl) return

    this.width = width
    this.height = height
    this.gl.viewport(0, 0, width, height)

    if (this.canvas) {
      this.canvas.width = width
      this.canvas.height = height
    }

    if (this.colorGradingPass) {
      this.colorGradingPass.resize(width, height)
    }
  }

  public getContext(): WebGLRenderingContext | null {
    return this.gl
  }

  public getIsContextLost(): boolean {
    return this.isContextLost
  }

  public setColorGradingEnabled(enabled: boolean) {
    if (this.isContextLost || !this.gl) return

    this.colorGradingEnabled = enabled

    if (enabled && !this.colorGradingPass) {
      try {
        this.colorGradingPass = new ColorGradingPass(this.gl, this.width, this.height)
        this.colorGradingPass.updateLUTs(this.colorGradingSettings.luts)
      } catch (error) {
        console.error('Failed to create color grading pass:', error)
        this.colorGradingEnabled = false
      }
    }
  }

  public getColorGradingEnabled(): boolean {
    return this.colorGradingEnabled
  }

  public setColorGradingSettings(settings: Partial<ColorGradingSettings>) {
    this.colorGradingSettings = { ...this.colorGradingSettings, ...settings }

    if (settings.luts && this.colorGradingPass) {
      this.colorGradingPass.updateLUTs(settings.luts)
    }
  }

  public getColorGradingSettings(): ColorGradingSettings {
    return { ...this.colorGradingSettings }
  }

  public addLUT(lut: import('@/utils/lut').LUTData) {
    const luts = [...this.colorGradingSettings.luts, lut]
    this.setColorGradingSettings({ luts })
  }

  public removeLUT(lutId: string) {
    const luts = this.colorGradingSettings.luts.filter((l) => l.id !== lutId)
    this.setColorGradingSettings({ luts })
  }

  public updateLUTIntensity(lutId: string, intensity: number) {
    const luts = this.colorGradingSettings.luts.map((l) =>
      l.id === lutId ? { ...l, intensity } : l
    )
    this.setColorGradingSettings({ luts })
  }

  public toggleLUT(lutId: string, enabled: boolean) {
    const luts = this.colorGradingSettings.luts.map((l) =>
      l.id === lutId ? { ...l, enabled } : l
    )
    this.setColorGradingSettings({ luts })
  }

  public addContextLostCallback(callback: GLContextLostCallback) {
    this.contextLostCallbacks.add(callback)
  }

  public removeContextLostCallback(callback: GLContextLostCallback) {
    this.contextLostCallbacks.delete(callback)
  }

  private notifyContextLost(lost: boolean) {
    this.contextLostCallbacks.forEach((callback) => {
      try {
        callback(lost)
      } catch (error) {
        console.error('Error in context lost callback:', error)
      }
    })
  }

  public captureFrame(): ImageData | null {
    if (this.isContextLost || !this.gl) {
      return null
    }

    try {
      const gl = this.gl
      const pixels = new Uint8Array(this.width * this.height * 4)
      gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      
      const imageData = new ImageData(this.width, this.height)
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          const srcIdx = ((this.height - 1 - y) * this.width + x) * 4
          const dstIdx = (y * this.width + x) * 4
          imageData.data[dstIdx] = pixels[srcIdx]
          imageData.data[dstIdx + 1] = pixels[srcIdx + 1]
          imageData.data[dstIdx + 2] = pixels[srcIdx + 2]
          imageData.data[dstIdx + 3] = pixels[srcIdx + 3]
        }
      }
      return imageData
    } catch (error) {
      console.error('Failed to capture frame:', error)
      return null
    }
  }

  public destroy() {
    this.cleanupGLResources()
    this.gl = null

    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost as EventListener)
      this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored as EventListener)
      this.canvas = null
    }

    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    
    this.contextLostCallbacks.clear()
    this.transitionPrograms.clear()
  }
}

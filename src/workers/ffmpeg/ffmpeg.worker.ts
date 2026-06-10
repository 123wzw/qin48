import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'

export interface FFmpegWorkerRequest {
  id: string
  type: 'init' | 'transcode' | 'concat' | 'trim' | 'export' | 'extractFrames' | 'cancel' | 'cleanup' | 'probe'
  payload?: any
}

export interface FFmpegWorkerResponse {
  id: string
  type: 'progress' | 'success' | 'error' | 'ready' | 'log'
  payload?: any
}

let ffmpeg: FFmpeg | null = null
let isReady = false
let isCancelled = false
let memoryEstimate = 0

const MAX_SINGLE_FILE_SIZE = 500 * 1024 * 1024
const RECOMMENDED_MAX_RESOLUTION = { width: 1920, height: 1080 }

const estimateMemoryUsage = (width: number, height: number, duration: number): number => {
  const frameSize = width * height * 4
  const fps = 30
  const frames = duration * fps
  const rawVideoSize = frameSize * frames
  const decoderBuffer = frameSize * 30
  const encoderBuffer = frameSize * 10
  return rawVideoSize * 0.1 + decoderBuffer + encoderBuffer + 64 * 1024 * 1024
}

const loadFFmpeg = async (): Promise<boolean> => {
  if (isReady && ffmpeg) return true

  ffmpeg = new FFmpeg()

  ffmpeg.on('progress', ({ progress, time }) => {
    postMessage({
      id: 'progress',
      type: 'progress',
      payload: { progress: progress * 100, time },
    })
  })

  ffmpeg.on('log', ({ message }) => {
    postMessage({
      id: 'log',
      type: 'log',
      payload: { message },
    })
  })

  try {
    const baseURL = 'https://unpkg.com/@ffmpeg/core-mt@0.12.6/dist/umd'
    
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      workerURL: await toBlobURL(`${baseURL}/ffmpeg-core.worker.js`, 'text/javascript'),
      classWorkerURL: await toBlobURL(`${baseURL}/ffmpeg-core.worker.js`, 'text/javascript'),
    })

    isReady = true
    return true
  } catch (error) {
    console.warn('Multi-thread FFmpeg failed, falling back to single-thread:', error)
    try {
      const singleThreadBaseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd'
      await ffmpeg.load({
        coreURL: await toBlobURL(`${singleThreadBaseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${singleThreadBaseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      })
      isReady = true
      return true
    } catch (singleThreadError) {
      console.error('Failed to load FFmpeg (both MT and ST):', singleThreadError)
      return false
    }
  }
}

const cleanUpFiles = async (pattern?: string) => {
  if (!ffmpeg) return
  
  try {
    const files = await ffmpeg.listDir('/')
    for (const file of files) {
      if (file.isDir) continue
      if (pattern && !file.name.includes(pattern)) continue
      if (file.name.startsWith('.')) continue
      try {
        await ffmpeg.deleteFile(file.name)
      } catch {}
    }
  } catch {}
}

const getSafeOutputOptions = (
  width: number,
  height: number,
  codec: string,
  bitrate: number
): string[] => {
  const options: string[] = []

  let targetWidth = width
  let targetHeight = height
  let targetBitrate = bitrate

  const totalPixels = width * height
  if (totalPixels > 2073600) {
    const scale = Math.sqrt(2073600 / totalPixels)
    targetWidth = Math.round(width * scale / 2) * 2
    targetHeight = Math.round(height * scale / 2) * 2
    targetBitrate = Math.round(bitrate * 0.5)
  }

  if (codec === 'h264') {
    options.push('-c:v', 'libx264')
    options.push('-preset', 'fast')
    options.push('-profile:v', 'baseline')
    options.push('-pix_fmt', 'yuv420p')
    options.push('-x264-params', 'threads=2')
  } else if (codec === 'h265') {
    options.push('-c:v', 'libx265')
    options.push('-preset', 'fast')
    options.push('-pix_fmt', 'yuv420p')
    options.push('-x265-params', 'pools=2')
  }

  options.push('-b:v', `${targetBitrate}`)
  options.push('-maxrate', `${Math.round(targetBitrate * 1.5)}`)
  options.push('-bufsize', `${targetBitrate * 2}`)

  if (targetWidth !== width || targetHeight !== height) {
    options.push('-vf', `scale=${targetWidth}:${targetHeight}`)
  }

  return options
}

const probeVideo = async (fileName: string): Promise<{
  width: number
  height: number
  duration: number
  codec: string
  bitrate: number
  hasAudio: boolean
}> => {
  if (!ffmpeg) throw new Error('FFmpeg not initialized')

  let width = 0
  let height = 0
  let duration = 0
  let codec = ''
  let bitrate = 0
  let hasAudio = false

  const originalLog = console.log
  let logOutput = ''
  
  await ffmpeg.exec(['-i', fileName])

  return { width, height, duration, codec, bitrate, hasAudio }
}

const transcode = async (
  inputFile: File,
  outputFormat: string,
  codec: string,
  bitrate: number,
  inputWidth?: number,
  inputHeight?: number
): Promise<Blob> => {
  if (!ffmpeg) throw new Error('FFmpeg not initialized')

  if (inputFile.size > MAX_SINGLE_FILE_SIZE) {
    throw new Error(
      `File too large for WASM processing (${(inputFile.size / 1024 / 1024).toFixed(1)}MB). ` +
      `Maximum recommended size is ${MAX_SINGLE_FILE_SIZE / 1024 / 1024}MB. ` +
      `Consider using server-side export for larger files.`
    )
  }

  await cleanUpFiles()

  const inputName = 'input' + getFileExtension(inputFile.name)
  const outputName = `output.${outputFormat}`

  await ffmpeg.writeFile(inputName, await fetchFile(inputFile))

  const args = ['-i', inputName]

  const outputOpts = getSafeOutputOptions(
    inputWidth || 1920,
    inputHeight || 1080,
    codec,
    bitrate
  )
  args.push(...outputOpts)

  args.push('-c:a', 'aac')
  args.push('-b:a', '128k')

  args.push('-movflags', '+faststart')

  args.push('-y', outputName)

  try {
    await ffmpeg.exec(args)
  } catch (error) {
    if (error instanceof Error && error.message.includes('memory')) {
      throw new Error(
        'Memory limit exceeded. Try reducing resolution or bitrate, or use server-side export.'
      )
    }
    throw error
  }

  const data = await ffmpeg.readFile(outputName)
  const blob = new Blob([data], { type: `video/${outputFormat}` })

  await cleanUpFiles()

  memoryEstimate = 0

  return blob
}

const trimVideo = async (
  inputFile: File,
  startTime: number,
  duration: number,
  outputFormat: string,
  reencode: boolean = false
): Promise<Blob> => {
  if (!ffmpeg) throw new Error('FFmpeg not initialized')

  await cleanUpFiles()

  const inputName = 'input' + getFileExtension(inputFile.name)
  const outputName = `output.${outputFormat}`

  await ffmpeg.writeFile(inputName, await fetchFile(inputFile))

  if (reencode) {
    await ffmpeg.exec([
      '-ss', startTime.toFixed(3),
      '-i', inputName,
      '-t', duration.toFixed(3),
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-y', outputName,
    ])
  } else {
    await ffmpeg.exec([
      '-ss', startTime.toFixed(3),
      '-i', inputName,
      '-t', duration.toFixed(3),
      '-c', 'copy',
      '-avoid_negative_ts', 'make_zero',
      '-y', outputName,
    ])
  }

  const data = await ffmpeg.readFile(outputName)
  const blob = new Blob([data], { type: `video/${outputFormat}` })

  await cleanUpFiles()

  return blob
}

const concatVideos = async (inputFiles: File[], outputFormat: string): Promise<Blob> => {
  if (!ffmpeg) throw new Error('FFmpeg not initialized')
  if (inputFiles.length === 0) throw new Error('No input files')

  await cleanUpFiles()

  const totalSize = inputFiles.reduce((sum, f) => sum + f.size, 0)
  if (totalSize > MAX_SINGLE_FILE_SIZE * 0.8) {
    throw new Error(
      `Total file size too large for WASM concat. Consider using server-side export.`
    )
  }

  const inputNames: string[] = []
  for (let i = 0; i < inputFiles.length; i++) {
    const name = `input_${i}` + getFileExtension(inputFiles[i].name)
    await ffmpeg.writeFile(name, await fetchFile(inputFiles[i]))
    inputNames.push(name)
  }

  const concatContent = inputNames.map(name => `file '${name}'`).join('\n')
  await ffmpeg.writeFile('concat.txt', concatContent)

  const outputName = `output.${outputFormat}`

  await ffmpeg.exec([
    '-f', 'concat',
    '-safe', '0',
    '-i', 'concat.txt',
    '-c', 'copy',
    '-movflags', '+faststart',
    '-y', outputName,
  ])

  const data = await ffmpeg.readFile(outputName)
  const blob = new Blob([data], { type: `video/${outputFormat}` })

  await cleanUpFiles()

  return blob
}

const extractFrames = async (
  inputFile: File,
  fps: number,
  startTime?: number,
  duration?: number,
  maxFrames?: number
): Promise<ImageData[]> => {
  if (!ffmpeg) throw new Error('FFmpeg not initialized')

  await cleanUpFiles()

  const inputName = 'input' + getFileExtension(inputFile.name)
  await ffmpeg.writeFile(inputName, await fetchFile(inputFile))

  const args: string[] = []
  if (startTime !== undefined) {
    args.push('-ss', startTime.toString())
  }
  args.push('-i', inputName)
  if (duration !== undefined) {
    args.push('-t', duration.toString())
  }

  let targetFPS = fps
  if (maxFrames && duration) {
    const framesNeeded = maxFrames
    const fpsFromMax = maxFrames / duration
    targetFPS = Math.min(fps, fpsFromMax)
  }

  args.push('-vf', `fps=${targetFPS},scale=-2:360`, '-f', 'image2', 'frame_%04d.jpg')

  await ffmpeg.exec(args)

  const frames: ImageData[] = []
  let frameIndex = 1
  
  while (true) {
    const frameName = `frame_${String(frameIndex).padStart(4, '0')}.jpg`
    try {
      const data = await ffmpeg.readFile(frameName)
      
      const blob = new Blob([data], { type: 'image/jpeg' })
      const img = await createImageBitmap(blob)
      
      const canvas = new OffscreenCanvas(img.width, img.height)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const imageData = ctx.getImageData(0, 0, img.width, img.height)
      
      frames.push(imageData)
      frameIndex++

      if (maxFrames && frames.length >= maxFrames) break
    } catch {
      break
    }
  }

  await cleanUpFiles()

  return frames
}

const getFileExtension = (filename: string): string => {
  const idx = filename.lastIndexOf('.')
  return idx > 0 ? filename.slice(idx) : '.mp4'
}

const handleMessage = async (event: MessageEvent<FFmpegWorkerRequest>) => {
  const { id, type, payload } = event.data
  isCancelled = false

  try {
    if (type === 'init') {
      const success = await loadFFmpeg()
      postMessage({ id, type: success ? 'success' : 'error', payload: { ready: success } })
      return
    }

    if (type === 'cleanup') {
      await cleanUpFiles()
      postMessage({ id, type: 'success', payload: { cleaned: true } })
      return
    }

    if (!isReady) {
      const loaded = await loadFFmpeg()
      if (!loaded) {
        postMessage({ id, type: 'error', payload: { error: 'Failed to load FFmpeg' } })
        return
      }
    }

    switch (type) {
      case 'transcode': {
        const result = await transcode(
          payload.file,
          payload.format,
          payload.codec,
          payload.bitrate,
          payload.width,
          payload.height
        )
        postMessage({ id, type: 'success', payload: { blob: result } })
        break
      }
      case 'trim': {
        const result = await trimVideo(
          payload.file,
          payload.startTime,
          payload.duration,
          payload.format,
          payload.reencode
        )
        postMessage({ id, type: 'success', payload: { blob: result } })
        break
      }
      case 'concat': {
        const result = await concatVideos(payload.files, payload.format)
        postMessage({ id, type: 'success', payload: { blob: result } })
        break
      }
      case 'extractFrames': {
        const result = await extractFrames(
          payload.file,
          payload.fps,
          payload.startTime,
          payload.duration,
          payload.maxFrames
        )
        postMessage({ id, type: 'success', payload: { frames: result } })
        break
      }
      case 'probe': {
        const result = await probeVideo(payload.fileName || 'input.mp4')
        postMessage({ id, type: 'success', payload: result })
        break
      }
      case 'cancel': {
        isCancelled = true
        postMessage({ id, type: 'success', payload: { cancelled: true } })
        break
      }
      default:
        postMessage({ id, type: 'error', payload: { error: `Unknown command: ${type}` } })
    }
  } catch (error) {
    postMessage({
      id,
      type: 'error',
      payload: { error: error instanceof Error ? error.message : String(error) },
    })
  }
}

self.addEventListener('message', handleMessage as EventListener)

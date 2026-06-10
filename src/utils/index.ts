export const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const ms = Math.floor((seconds % 1) * 100)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`
}

export const formatTimeShort = (seconds: number): string => {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
}

export const generateId = (): string => {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

export const clamp = (value: number, min: number, max: number): number => {
  return Math.max(min, Math.min(max, value))
}

export const lerp = (a: number, b: number, t: number): number => {
  return a + (b - a) * t
}

export const getFileExtension = (filename: string): string => {
  const idx = filename.lastIndexOf('.')
  return idx > 0 ? filename.slice(idx + 1).toLowerCase() : ''
}

export const getFileName = (filepath: string): string => {
  const parts = filepath.split(/[\\/]/)
  return parts[parts.length - 1]
}

export const parseTimeString = (timeStr: string): number => {
  const parts = timeStr.split(':')
  if (parts.length === 2) {
    return parseInt(parts[0]) * 60 + parseFloat(parts[1])
  }
  if (parts.length === 3) {
    return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseFloat(parts[2])
  }
  return parseFloat(timeStr) || 0
}

export const debounce = <T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): ((...args: Parameters<T>) => void) => {
  let timer: NodeJS.Timeout | null = null
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn(...args), delay)
  }
}

export const throttle = <T extends (...args: any[]) => any>(
  fn: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle = false
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      fn(...args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsText(file)
  })
}

export const readFileAsDataURL = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export const getVideoMetadata = (file: File): Promise<{
  width: number
  height: number
  duration: number
  hasAudio: boolean
  hasVideo: boolean
}> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'

    video.onloadedmetadata = () => {
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration,
        hasAudio: video.mozHasAudio || Boolean(video.webkitAudioDecodedByteCount),
        hasVideo: video.videoWidth > 0,
      })
      URL.revokeObjectURL(video.src)
    }

    video.onerror = () => {
      reject(new Error('Failed to load video metadata'))
      URL.revokeObjectURL(video.src)
    }

    video.src = URL.createObjectURL(file)
  })
}

export const createThumbnail = (
  videoUrl: string,
  time: number = 0,
  width: number = 320
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.crossOrigin = 'anonymous'
    video.preload = 'auto'

    video.onloadeddata = () => {
      video.currentTime = time
    }

    video.onseeked = () => {
      const canvas = document.createElement('canvas')
      const scale = width / video.videoWidth
      canvas.width = width
      canvas.height = video.videoHeight * scale

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Failed to get canvas context'))
        return
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.8))
      video.src = ''
    }

    video.onerror = () => {
      reject(new Error('Failed to create thumbnail'))
    }

    video.src = videoUrl
  })
}

export const getProxyTimeOffset = (
  originalDuration: number,
  proxyDuration: number,
  timeOffset: number = 0,
  timeScale: number = 1.0
): number => {
  if (originalDuration <= 0 || proxyDuration <= 0) return 0
  if (Math.abs(originalDuration - proxyDuration) < 0.05) return timeOffset

  const scale = proxyDuration / originalDuration
  return timeOffset * scale
}

export const originalTimeToProxyTime = (
  originalTime: number,
  originalDuration: number,
  proxyDuration: number,
  timeOffset: number = 0,
  timeScale: number = 1.0
): number => {
  if (originalDuration <= 0 || proxyDuration <= 0) return originalTime

  if (Math.abs(originalDuration - proxyDuration) < 0.05 && Math.abs(timeScale - 1.0) < 0.001) {
    return Math.max(0, originalTime + timeOffset)
  }

  const durationRatio = proxyDuration / originalDuration
  const scaledTime = originalTime * durationRatio * timeScale
  return Math.max(0, Math.min(scaledTime + timeOffset, proxyDuration))
}

export const proxyTimeToOriginalTime = (
  proxyTime: number,
  originalDuration: number,
  proxyDuration: number,
  timeOffset: number = 0,
  timeScale: number = 1.0
): number => {
  if (originalDuration <= 0 || proxyDuration <= 0) return proxyTime

  if (Math.abs(originalDuration - proxyDuration) < 0.05 && Math.abs(timeScale - 1.0) < 0.001) {
    return Math.max(0, proxyTime - timeOffset)
  }

  const durationRatio = originalDuration / proxyDuration
  const adjustedTime = (proxyTime - timeOffset) * durationRatio / timeScale
  return Math.max(0, Math.min(adjustedTime, originalDuration))
}

export const detectBrowserVideoSupport = async (): Promise<{
  h264: boolean
  h265: boolean
  vp9: boolean
  av1: boolean
}> => {
  const video = document.createElement('video')
  
  const checkCodec = (codec: string): boolean => {
    if (!video.canPlayType) return false
    const result = video.canPlayType(`video/mp4; codecs="${codec}"`)
    return result !== '' && result !== 'no'
  }

  return {
    h264: checkCodec('avc1.42E01E'),
    h265: checkCodec('hvc1.1.6.L93.B0') || checkCodec('hev1.1.6.L93.B0'),
    vp9: checkCodec('vp09.00.10.08'),
    av1: checkCodec('av01.0.01M.08'),
  }
}

export const isSafari = (): boolean => {
  const ua = navigator.userAgent.toLowerCase()
  return ua.includes('safari') && !ua.includes('chrome') && !ua.includes('chromium')
}

export const isIOS = (): boolean => {
  const ua = navigator.userAgent.toLowerCase()
  return /iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export const getRecommendedCodec = (): 'h264' | 'h265' => {
  const video = document.createElement('video')
  
  const canPlayH265 = 
    video.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"') !== '' ||
    video.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"') !== ''
  
  const canPlayH264 = 
    video.canPlayType('video/mp4; codecs="avc1.42E01E"') !== ''
  
  if (canPlayH265) {
    return 'h265'
  }
  if (canPlayH264) {
    return 'h264'
  }
  
  return 'h264'
}

export const normalizeAudioVideoSync = (
  videoElement: HTMLVideoElement,
  targetTime: number,
  tolerance: number = 0.05
): number => {
  if (!videoElement || isNaN(targetTime)) return targetTime

  const duration = videoElement.duration
  if (!duration || isNaN(duration)) return targetTime

  const clampedTime = Math.max(0, Math.min(targetTime, duration))
  const currentTime = videoElement.currentTime

  if (Math.abs(currentTime - clampedTime) > tolerance) {
    return clampedTime
  }

  return currentTime
}

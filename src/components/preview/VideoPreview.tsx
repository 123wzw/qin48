import React, { useRef, useEffect, useCallback, useState, useMemo } from 'react'
import { GLVideoRenderer } from '@/gl/VideoRenderer'
import { useEditorStore } from '@/store/editor'
import { originalTimeToProxyTime, proxyTimeToOriginalTime } from '@/utils'
import { MotionTracker } from '@/workers/tracking/MotionTracker'
import type { TransitionType, Asset, FeaturePoint, TrackedRegion } from '@/types'

interface VideoPreviewProps {
  width?: number
  height?: number
  className?: string
}

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  width = 640,
  height = 360,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<GLVideoRenderer | null>(null)
  const videoElementsRef = useRef<Map<string, HTMLVideoElement>>(new Map())
  const animationRef = useRef<number>(0)
  const lastTimeRef = useRef<number>(0)
  const [isContextLost, setIsContextLost] = useState(false)
  const [isPageVisible, setIsPageVisible] = useState(true)

  const motionTrackerRef = useRef<MotionTracker | null>(null)
  const [selectionStart, setSelectionStart] = useState<{ x: number; y: number } | null>(null)
  const [selectionEnd, setSelectionEnd] = useState<{ x: number; y: number } | null>(null)
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null)
  const lastTrackedFrameTime = useRef<number>(0)

  const {
    timeline,
    currentTime,
    isPlaying,
    setCurrentTime,
    setIsPlaying,
    useProxy,
    assets,
    colorGrading,
    tracking,
    setTrackingFeaturePoints,
    setTrackingCurrentRegion,
    setTrackingInitialRegion,
    setIsTracking,
    setIsSelectingRegion,
  } = useEditorStore()

  useEffect(() => {
    if (!canvasRef.current) return

    try {
      rendererRef.current = new GLVideoRenderer(canvasRef.current)
      rendererRef.current.resize(width, height)
      
      rendererRef.current.addContextLostCallback((lost) => {
        setIsContextLost(lost)
        if (lost) {
          console.warn('WebGL context lost in VideoPreview')
        } else {
          console.log('WebGL context restored in VideoPreview')
        }
      })
    } catch (error) {
      console.error('Failed to initialize WebGL renderer:', error)
    }

    return () => {
      if (rendererRef.current) {
        rendererRef.current.destroy()
        rendererRef.current = null
      }
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = 0
      }
      cleanupAllVideos()
    }
  }, [])

  useEffect(() => {
    if (!rendererRef.current) return

    try {
      rendererRef.current.setColorGradingEnabled(colorGrading.enabled)
      rendererRef.current.setColorGradingSettings({
        brightness: colorGrading.brightness,
        contrast: colorGrading.contrast,
        saturation: colorGrading.saturation,
        exposure: colorGrading.exposure,
        gamma: colorGrading.gamma,
        gain: colorGrading.gain,
        lift: colorGrading.lift,
        luts: colorGrading.luts,
      })
    } catch (error) {
      console.warn('Failed to update color grading:', error)
    }
  }, [
    colorGrading.enabled,
    colorGrading.brightness,
    colorGrading.contrast,
    colorGrading.saturation,
    colorGrading.exposure,
    colorGrading.gamma,
    colorGrading.gain,
    colorGrading.lift,
    colorGrading.luts,
  ])

  useEffect(() => {
    if (!tracking.enabled) {
      if (motionTrackerRef.current) {
        motionTrackerRef.current.destroy()
        motionTrackerRef.current = null
      }
      return
    }

    const initTracker = async () => {
      try {
        const tracker = new MotionTracker({
          onTrackComplete: (features, region) => {
            setTrackingFeaturePoints(features)
            if (region) {
              setTrackingCurrentRegion(region)
            }
          },
          onError: (msg) => {
            console.warn('Motion tracking error:', msg)
          },
        })
        await tracker.init()
        motionTrackerRef.current = tracker
      } catch (error) {
        console.error('Failed to init motion tracker:', error)
      }
    }

    initTracker()

    return () => {
      if (motionTrackerRef.current) {
        motionTrackerRef.current.destroy()
        motionTrackerRef.current = null
      }
    }
  }, [tracking.enabled, setTrackingFeaturePoints, setTrackingCurrentRegion])

  useEffect(() => {
    if (rendererRef.current) {
      rendererRef.current.resize(width, height)
    }
  }, [width, height])

  useEffect(() => {
    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible'
      setIsPageVisible(visible)
      
      if (visible) {
        const videos = videoElementsRef.current
        videos.forEach((video) => {
          if (video.paused && isPlaying) {
            video.play().catch(() => {})
          }
        })
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [isPlaying])

  const cleanupAllVideos = () => {
    videoElementsRef.current.forEach((video) => {
      video.pause()
      video.src = ''
      video.load()
    })
    videoElementsRef.current.clear()
  }

  const getAssetVideoUrl = (asset: Asset): string | null => {
    if (useProxy && asset.has_proxy && asset.proxy_url) {
      return asset.proxy_url
    }
    return asset.original_url || null
  }

  const getAdjustedClipTime = useCallback((
    clip: any,
    timelineTime: number,
    asset: Asset | undefined
  ): number => {
    const clipTime = (timelineTime - clip.start) * clip.speed + clip.offset
    const clampedTime = Math.max(0, Math.min(clipTime, clip.duration))

    if (!useProxy || !asset || !asset.has_proxy) {
      return clampedTime
    }

    const proxyDuration = asset.proxy_duration || asset.duration
    const originalDuration = asset.duration
    const timeOffset = asset.time_offset || 0
    const timeScale = asset.proxy_time_scale || 1.0

    return originalTimeToProxyTime(
      clampedTime,
      originalDuration,
      proxyDuration,
      timeOffset,
      timeScale
    )
  }, [useProxy])

  const getVideoElement = useCallback((assetId: string): HTMLVideoElement | null => {
    const asset = assets.find((a) => a.id === assetId)
    if (!asset) return null

    const videoUrl = getAssetVideoUrl(asset)
    if (!videoUrl) return null

    let video = videoElementsRef.current.get(assetId)
    
    if (!video) {
      video = document.createElement('video')
      video.crossOrigin = 'anonymous'
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      video.setAttribute('webkit-playsinline', '')
      
      video.addEventListener('error', (e) => {
        console.warn(`Video error for asset ${assetId}:`, e)
      })
      
      video.addEventListener('stalled', () => {
        console.warn(`Video stalled for asset ${assetId}`)
      })
      
      videoElementsRef.current.set(assetId, video)
    }

    if (video.src !== videoUrl) {
      video.src = videoUrl
      video.load()
    }

    return video
  }, [assets, useProxy])

  const findActiveClips = useCallback(() => {
    const videoTracks = timeline.tracks.filter((t) => t.type === 'video')
    if (videoTracks.length === 0) {
      return { primaryClip: null, nextClip: null, transitionProgress: 0, transitionType: null as TransitionType | null }
    }

    let primaryClip = null
    let nextClip = null
    let transitionProgress = 0
    let transitionType: TransitionType | null = null

    for (const track of videoTracks) {
      for (let i = 0; i < track.clips.length; i++) {
        const clip = track.clips[i]
        const clipEnd = clip.start + clip.duration

        if (currentTime >= clip.start && currentTime < clipEnd) {
          primaryClip = clip

          if (i < track.clips.length - 1) {
            const next = track.clips[i + 1]
            const transitionDuration =
              clip.transitions.find((t) => t.type)?.duration || 0.5
            const transitionStart = clipEnd - transitionDuration

            if (currentTime >= transitionStart && currentTime < clipEnd) {
              nextClip = next
              transitionProgress =
                (currentTime - transitionStart) / transitionDuration
              transitionType =
                (clip.transitions[0]?.type as TransitionType) || 'fade'
            }
          }

          break
        }
      }
      if (primaryClip) break
    }

    return { primaryClip, nextClip, transitionProgress, transitionType }
  }, [timeline, currentTime])

  const captureAndTrackFrame = useCallback(() => {
    if (!rendererRef.current || !motionTrackerRef.current) return

    try {
      const frame = rendererRef.current.captureFrame()
      if (frame && frame.data.length > 0) {
        motionTrackerRef.current.trackFrame(frame)
      }
    } catch (error) {
      console.warn('Failed to capture track frame:', error)
    }
  }, [])

  const drawMosaic = useCallback((ctx: CanvasRenderingContext2D, region: TrackedRegion) => {
    const mosaicSize = tracking.mosaicSize
    const { x, y, width, height } = region
    const canvas = overlayCanvasRef.current
    if (!canvas) return

    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, width, height)
    ctx.clip()

    const tempCanvas = document.createElement('canvas')
    tempCanvas.width = Math.max(1, Math.ceil(width / mosaicSize))
    tempCanvas.height = Math.max(1, Math.ceil(height / mosaicSize))
    const tempCtx = tempCanvas.getContext('2d')

    if (tempCtx) {
      tempCtx.drawImage(canvas, x, y, width, height, 0, 0, tempCanvas.width, tempCanvas.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(tempCanvas, x, y, width, height)
    }

    ctx.restore()
  }, [tracking.mosaicSize])

  const drawOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (tracking.showFeaturePoints && tracking.featurePoints.length > 0) {
      ctx.fillStyle = '#00ff00'
      for (const point of tracking.featurePoints) {
        if (point.status === 1) {
          ctx.beginPath()
          ctx.arc(point.x, point.y, 2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    if (tracking.currentRegion && tracking.isTracking) {
      const region = tracking.currentRegion
      const confidence = region.confidence

      ctx.strokeStyle = confidence > 0.6 ? '#00ff00' : confidence > 0.3 ? '#ffff00' : '#ff0000'
      ctx.lineWidth = 2
      ctx.strokeRect(region.x, region.y, region.width, region.height)

      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
      ctx.fillRect(region.x, region.y - 20, 60, 18)
      ctx.fillStyle = '#ffffff'
      ctx.font = '11px monospace'
      ctx.fillText(`${Math.round(confidence * 100)}%`, region.x + 4, region.y - 6)

      if (tracking.mode === 'mosaic') {
        drawMosaic(ctx, region)
      }
    }

    if (tracking.initialRegion && !tracking.isTracking) {
      const region = tracking.initialRegion
      ctx.strokeStyle = '#4ade80'
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.strokeRect(region.x, region.y, region.width, region.height)
      ctx.setLineDash([])
    }

    if (tracking.isSelectingRegion && selectionStart && selectionEnd) {
      const x = Math.min(selectionStart.x, selectionEnd.x)
      const y = Math.min(selectionStart.y, selectionEnd.y)
      const w = Math.abs(selectionEnd.x - selectionStart.x)
      const h = Math.abs(selectionEnd.y - selectionStart.y)

      ctx.strokeStyle = '#3b82f6'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, w, h)

      ctx.fillStyle = 'rgba(59, 130, 246, 0.1)'
      ctx.fillRect(x, y, w, h)
    }
  }, [tracking, selectionStart, selectionEnd, drawMosaic])

  const renderFrame = useCallback(() => {
    if (!rendererRef.current) return
    if (isContextLost) return

    const { primaryClip, nextClip, transitionProgress, transitionType } = findActiveClips()

    if (primaryClip) {
      const primaryVideo = getVideoElement(primaryClip.asset_id)
      const primaryAsset = assets.find(a => a.id === primaryClip.asset_id)
      if (primaryVideo) {
        const adjustedTime = getAdjustedClipTime(primaryClip, currentTime, primaryAsset)
        
        if (Math.abs(primaryVideo.currentTime - adjustedTime) > 0.03) {
          primaryVideo.currentTime = adjustedTime
        }
        
        if (primaryVideo.readyState >= 2) {
          rendererRef.current.updateTexture(primaryVideo, true)
        }
      }
    }

    if (nextClip && transitionType) {
      const nextVideo = getVideoElement(nextClip.asset_id)
      const nextAsset = assets.find(a => a.id === nextClip.asset_id)
      if (nextVideo) {
        const adjustedTime = getAdjustedClipTime(nextClip, currentTime, nextAsset)
        
        if (Math.abs(nextVideo.currentTime - adjustedTime) > 0.03) {
          nextVideo.currentTime = adjustedTime
        }
        
        if (nextVideo.readyState >= 2) {
          rendererRef.current.updateTexture(nextVideo, false)
        }
      }
      rendererRef.current.setTransition(transitionType, transitionProgress)
    } else {
      rendererRef.current.setTransition(null, 0)
    }

    rendererRef.current.render()

    if (tracking.enabled && tracking.isTracking && motionTrackerRef.current) {
      const now = performance.now()
      if (now - lastTrackedFrameTime.current > 33) {
        lastTrackedFrameTime.current = now
        captureAndTrackFrame()
      }
    }

    drawOverlay()
  }, [findActiveClips, getVideoElement, getAdjustedClipTime, currentTime, isContextLost, assets, tracking, captureAndTrackFrame, drawOverlay])

  const handleOverlayMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!tracking.isSelectingRegion || !tracking.enabled) return

    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    setSelectionStart({ x, y })
    setSelectionEnd({ x, y })
  }

  const handleOverlayMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!tracking.isSelectingRegion || !selectionStart) return

    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    setSelectionEnd({ x, y })
  }

  const handleOverlayMouseUp = () => {
    if (!tracking.isSelectingRegion || !selectionStart || !selectionEnd) {
      setIsSelectingRegion(false)
      return
    }

    const x = Math.min(selectionStart.x, selectionEnd.x)
    const y = Math.min(selectionStart.y, selectionEnd.y)
    const w = Math.abs(selectionEnd.x - selectionStart.x)
    const h = Math.abs(selectionEnd.y - selectionStart.y)

    if (w > 20 && h > 20) {
      setTrackingInitialRegion({ x, y, width: w, height: h })
      
      if (motionTrackerRef.current && rendererRef.current) {
        const frame = rendererRef.current.captureFrame()
        if (frame) {
          motionTrackerRef.current.setRegion({ x, y, width: w, height: h })
        }
      }
    }

    setIsSelectingRegion(false)
    setSelectionStart(null)
    setSelectionEnd(null)
  }

  useEffect(() => {
    if (!isPlaying || !isPageVisible) {
      renderFrame()
      return
    }

    const animate = (timestamp: number) => {
      if (!lastTimeRef.current) {
        lastTimeRef.current = timestamp
      }

      const deltaTime = (timestamp - lastTimeRef.current) / 1000
      lastTimeRef.current = timestamp

      const newTime = currentTime + deltaTime
      const duration = useEditorStore.getState().getTimelineDuration()

      if (newTime >= duration) {
        setCurrentTime(duration)
        setIsPlaying(false)
        return
      } else {
        setCurrentTime(newTime)
      }

      animationRef.current = requestAnimationFrame(animate)
    }

    animationRef.current = requestAnimationFrame(animate)

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = 0
      }
    }
  }, [isPlaying, isPageVisible, currentTime, setCurrentTime, setIsPlaying])

  useEffect(() => {
    if (!isPlaying || !isPageVisible) {
      requestAnimationFrame(renderFrame)
    }
  }, [currentTime, isPlaying, isPageVisible, renderFrame])

  const handlePlayPause = () => {
    const duration = useEditorStore.getState().getTimelineDuration()
    if (currentTime >= duration) {
      setCurrentTime(0)
    }
    setIsPlaying(!isPlaying)
  }

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const ratio = x / rect.width
    const duration = useEditorStore.getState().getTimelineDuration()
    setCurrentTime(Math.max(0, Math.min(ratio * duration, duration)))
  }

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    const ms = Math.floor((seconds % 1) * 100)
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`
  }

  return (
    <div className={`flex flex-col bg-black rounded-lg overflow-hidden ${className}`}>
      <div className="relative" style={{ width, height }}>
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="w-full h-full"
        />
        
        {tracking.enabled && (
          <canvas
            ref={overlayCanvasRef}
            width={width}
            height={height}
            className="absolute inset-0 w-full h-full"
            style={{ cursor: tracking.isSelectingRegion ? 'crosshair' : 'default' }}
            onMouseDown={handleOverlayMouseDown}
            onMouseMove={handleOverlayMouseMove}
            onMouseUp={handleOverlayMouseUp}
            onMouseLeave={handleOverlayMouseUp}
          />
        )}
        
        {isContextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70 z-10">
            <div className="text-center">
              <div className="text-yellow-500 text-lg mb-2">⚠️ 渲染上下文丢失</div>
              <p className="text-gray-400 text-sm">正在尝试恢复...</p>
            </div>
          </div>
        )}
        
        <div className="absolute inset-0 flex items-center justify-center">
          <button
            onClick={handlePlayPause}
            disabled={isContextLost}
            className="w-16 h-16 bg-white/20 hover:bg-white/30 disabled:opacity-50 rounded-full flex items-center justify-center transition-colors backdrop-blur-sm"
          >
            {isPlaying ? (
              <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            ) : (
              <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                <polygon points="5,3 19,12 5,21" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="p-3 bg-gray-900">
        <div
          className="h-2 bg-gray-700 rounded-full cursor-pointer mb-2"
          onClick={handleSeek}
        >
          <div
            className="h-full bg-blue-500 rounded-full relative transition-all"
            style={{ width: `${(currentTime / Math.max(useEditorStore.getState().getTimelineDuration(), 0.01)) * 100}%` }}
          >
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-lg" />
          </div>
        </div>

        <div className="flex justify-between text-sm text-gray-400 font-mono">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(useEditorStore.getState().getTimelineDuration())}</span>
        </div>
      </div>
    </div>
  )
}

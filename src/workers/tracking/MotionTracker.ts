import type { FeaturePoint, TrackedRegion, KLTConfig } from '@/tracking/kltTracker'

type TrackingWorkerMessage =
  | { type: 'init-complete' }
  | { type: 'features-detected'; features: FeaturePoint[]; count: number }
  | { type: 'track-complete'; features: FeaturePoint[]; region?: TrackedRegion; fps: number }
  | { type: 'features'; features: FeaturePoint[] }
  | { type: 'region'; region: TrackedRegion | null }
  | { type: 'reset-complete' }
  | { type: 'error'; message: string }

export interface MotionTrackerCallbacks {
  onFeaturesDetected?: (features: FeaturePoint[], count: number) => void
  onTrackComplete?: (features: FeaturePoint[], region?: TrackedRegion, fps?: number) => void
  onRegionUpdate?: (region: TrackedRegion | null) => void
  onError?: (message: string) => void
}

export class MotionTracker {
  private worker: Worker | null = null
  private isInitialized: boolean = false
  private callbacks: MotionTrackerCallbacks = {}
  private pendingFrames: ImageData[] = []
  private isProcessing: boolean = false
  private maxPendingFrames: number = 2

  constructor(callbacks?: MotionTrackerCallbacks) {
    if (callbacks) {
      this.callbacks = callbacks
    }
  }

  async init(config?: Partial<KLTConfig>): Promise<void> {
    if (this.isInitialized && this.worker) {
      return
    }

    const WorkerModule = await import('./tracking.worker?worker')
    this.worker = new WorkerModule.default()

    this.worker.onmessage = (event: MessageEvent<TrackingWorkerMessage>) => {
      this.handleMessage(event.data)
    }

    this.worker.postMessage({ type: 'init', config })

    return new Promise((resolve, reject) => {
      const initHandler = (event: MessageEvent<TrackingWorkerMessage>) => {
        if (event.data.type === 'init-complete') {
          this.isInitialized = true
          this.worker?.removeEventListener('message', initHandler as any)
          resolve()
        } else if (event.data.type === 'error') {
          reject(new Error(event.data.message))
        }
      }
      this.worker?.addEventListener('message', initHandler as any)
    })
  }

  private handleMessage(msg: TrackingWorkerMessage) {
    switch (msg.type) {
      case 'features-detected':
        this.isProcessing = false
        this.callbacks.onFeaturesDetected?.(msg.features, msg.count)
        this.processNextFrame()
        break

      case 'track-complete':
        this.isProcessing = false
        this.callbacks.onTrackComplete?.(msg.features, msg.region, msg.fps)
        this.processNextFrame()
        break

      case 'features':
        break

      case 'region':
        this.callbacks.onRegionUpdate?.(msg.region)
        break

      case 'error':
        this.isProcessing = false
        console.error('Motion tracker error:', msg.message)
        this.callbacks.onError?.(msg.message)
        this.processNextFrame()
        break
    }
  }

  detectFeatures(imageData: ImageData) {
    if (!this.worker || !this.isInitialized) return

    if (this.isProcessing) {
      if (this.pendingFrames.length < this.maxPendingFrames) {
        this.pendingFrames.push(imageData)
      }
      return
    }

    this.isProcessing = true
    this.worker.postMessage({ type: 'detect', imageData }, [imageData.data.buffer])
  }

  trackFrame(imageData: ImageData) {
    if (!this.worker || !this.isInitialized) return

    if (this.isProcessing) {
      if (this.pendingFrames.length < this.maxPendingFrames) {
        this.pendingFrames.push(imageData)
      }
      return
    }

    this.isProcessing = true
    this.worker.postMessage({ type: 'track', imageData }, [imageData.data.buffer])
  }

  private processNextFrame() {
    if (this.pendingFrames.length === 0 || !this.worker) return

    const nextFrame = this.pendingFrames.shift()
    if (nextFrame) {
      this.isProcessing = true
      this.worker.postMessage({ type: 'track', imageData: nextFrame }, [nextFrame.data.buffer])
    }
  }

  setFeatures(features: { x: number; y: number }[]) {
    if (!this.worker || !this.isInitialized) return
    this.worker.postMessage({ type: 'setFeatures', features })
  }

  setRegion(region: { x: number; y: number; width: number; height: number }) {
    if (!this.worker || !this.isInitialized) return
    this.worker.postMessage({ type: 'getRegion', region })
  }

  reset() {
    if (!this.worker || !this.isInitialized) return
    this.pendingFrames = []
    this.isProcessing = false
    this.worker.postMessage({ type: 'reset' })
  }

  setCallbacks(callbacks: MotionTrackerCallbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks }
  }

  destroy() {
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
    this.isInitialized = false
    this.pendingFrames = []
    this.isProcessing = false
  }
}

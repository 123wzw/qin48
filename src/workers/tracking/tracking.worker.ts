import { KLTTracker } from '@/tracking/kltTracker'
import type { FeaturePoint, TrackedRegion, KLTConfig } from '@/tracking/kltTracker'

type WorkerMessage =
  | { type: 'init'; config?: Partial<KLTConfig> }
  | { type: 'detect'; imageData: ImageData }
  | { type: 'track'; imageData: ImageData }
  | { type: 'setFeatures'; features: { x: number; y: number }[] }
  | { type: 'getFeatures' }
  | { type: 'getRegion'; region: { x: number; y: number; width: number; height: number } }
  | { type: 'reset' }

type WorkerResponse =
  | { type: 'init-complete' }
  | { type: 'features-detected'; features: FeaturePoint[]; count: number }
  | { type: 'track-complete'; features: FeaturePoint[]; region?: TrackedRegion; fps: number }
  | { type: 'features'; features: FeaturePoint[] }
  | { type: 'region'; region: TrackedRegion | null }
  | { type: 'reset-complete' }
  | { type: 'error'; message: string }

let tracker: KLTTracker | null = null
let initialRegion: { x: number; y: number; width: number; height: number } | null = null
let lastFrameTime = 0
let frameCount = 0

const ctx: Worker = self as any

ctx.onmessage = (event: MessageEvent<WorkerMessage>) => {
  try {
    const msg = event.data

    switch (msg.type) {
      case 'init':
        tracker = new KLTTracker(msg.config)
        initialRegion = null
        postMessage({ type: 'init-complete' } as WorkerResponse)
        break

      case 'detect':
        if (!tracker) {
          postMessage({ type: 'error', message: 'Tracker not initialized' } as WorkerResponse)
          return
        }
        tracker.detectFeatures(msg.imageData)
        const detected = tracker.getFeatures()
        postMessage({
          type: 'features-detected',
          features: detected,
          count: detected.length,
        } as WorkerResponse)
        break

      case 'track':
        if (!tracker) {
          postMessage({ type: 'error', message: 'Tracker not initialized' } as WorkerResponse)
          return
        }

        const now = performance.now()
        const features = tracker.track(msg.imageData)
        
        frameCount++
        if (now - lastFrameTime >= 1000) {
          lastFrameTime = now
          frameCount = 0
        }

        let region: TrackedRegion | undefined
        if (initialRegion) {
          const r = tracker.computeTrackedRegion(initialRegion)
          if (r) {
            initialRegion = r
            region = r
          }
        }

        postMessage({
          type: 'track-complete',
          features,
          region,
          fps: 0,
        } as WorkerResponse, [msg.imageData.data.buffer])
        break

      case 'setFeatures':
        if (!tracker) {
          postMessage({ type: 'error', message: 'Tracker not initialized' } as WorkerResponse)
          return
        }
        tracker.setFeatures(msg.features)
        postMessage({ type: 'features', features: tracker.getFeatures() } as WorkerResponse)
        break

      case 'getFeatures':
        if (!tracker) {
          postMessage({ type: 'error', message: 'Tracker not initialized' } as WorkerResponse)
          return
        }
        postMessage({ type: 'features', features: tracker.getFeatures() } as WorkerResponse)
        break

      case 'getRegion':
        if (!tracker) {
          postMessage({ type: 'error', message: 'Tracker not initialized' } as WorkerResponse)
          return
        }
        initialRegion = msg.region
        const trackedRegion = tracker.computeTrackedRegion(msg.region)
        postMessage({ type: 'region', region: trackedRegion } as WorkerResponse)
        break

      case 'reset':
        if (tracker) {
          tracker.reset()
        }
        initialRegion = null
        frameCount = 0
        lastFrameTime = 0
        postMessage({ type: 'reset-complete' } as WorkerResponse)
        break
    }
  } catch (error) {
    postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    } as WorkerResponse)
  }
}

export {}

export interface Project {
  id: string
  name: string
  description: string
  user_id: string
  width: number
  height: number
  fps: number
  duration: number
  thumbnail: string
  created_at: string
  updated_at: string
  timeline: TimelineData
  assets?: Asset[]
}

export interface Asset {
  id: string
  project_id: string
  user_id: string
  name: string
  type: AssetType
  status: AssetStatus
  original_url: string
  original_size: number
  proxy_url: string
  proxy_size: number
  width: number
  height: number
  duration: number
  proxy_duration: number
  fps: number
  proxy_fps: number
  codec: string
  file_format: string
  has_proxy: boolean
  proxy_job_id: string
  time_offset: number
  proxy_time_scale: number
  storage_bucket: string
  storage_path: string
  audio_codec: string
  audio_sample_rate: number
  audio_channels: number
  created_at: string
  updated_at: string
}

export type AssetType = 'video' | 'audio' | 'image' | 'proxy'
export type AssetStatus = 'uploading' | 'ready' | 'processing' | 'failed'

export interface TimelineData {
  tracks: Track[]
  duration: number
}

export interface Track {
  id: string
  type: TrackType
  clips: Clip[]
  muted: boolean
  locked: boolean
}

export type TrackType = 'video' | 'audio'

export interface Clip {
  id: string
  asset_id: string
  name: string
  start: number
  duration: number
  offset: number
  speed: number
  volume: number
  effects: Effect[]
  transitions: Transition[]
}

export interface Effect {
  id: string
  type: EffectType
  params: Record<string, any>
}

export type EffectType = 'brightness' | 'contrast' | 'saturation' | 'filter'

export interface Transition {
  id: string
  type: TransitionType
  duration: number
  params: Record<string, any>
}

export type TransitionType = 'fade' | 'wipe' | 'slide' | 'zoom' | 'flip3d' | 'dissolve'

export interface ExportTask {
  id: string
  project_id: string
  user_id: string
  status: TaskStatus
  task_type: TaskType
  format: string
  codec: string
  bitrate: number
  width: number
  height: number
  fps: number
  output_url: string
  output_size: number
  progress: number
  error_msg: string
  timeline_data: string
  use_gpu: boolean
  priority: number
  created_at: string
  updated_at: string
}

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'canceled'
export type TaskType = 'proxy_generate' | 'export' | 'transcode'

export interface ProxyStatus {
  status: TaskStatus
  progress: number
  error_msg: string
  has_proxy: boolean
  proxy_url: string
}

export interface VideoFrame {
  data: ImageData | null
  timestamp: number
  width: number
  height: number
}

export interface DecoderConfig {
  videoUrl: string
  isProxy?: boolean
  onFrame?: (frame: VideoFrame) => void
  onReady?: () => void
  onError?: (error: Error) => void
}

export interface FFmpegWorkerMessage {
  type: FFmpegCommand
  id: string
  payload?: any
}

export type FFmpegCommand = 
  | 'init'
  | 'load'
  | 'transcode'
  | 'concat'
  | 'export'
  | 'progress'
  | 'success'
  | 'error'
  | 'cancel'

export interface ExportConfig {
  format: 'mp4' | 'webm'
  codec: 'h264' | 'h265'
  bitrate: number
  width: number
  height: number
  fps: number
  useProxy?: boolean
}

export interface GLTransition {
  name: string
  vertexShader: string
  fragmentShader: string
  params: Record<string, any>
}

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

export type TrackingMode = 'off' | 'mosaic' | 'attach'

export interface TrackingState {
  enabled: boolean
  mode: TrackingMode
  initialRegion: { x: number; y: number; width: number; height: number } | null
  currentRegion: TrackedRegion | null
  isTracking: boolean
  isSelectingRegion: boolean
  featurePoints: FeaturePoint[]
  showFeaturePoints: boolean
  mosaicSize: number
  attachedClipId: string | null
}

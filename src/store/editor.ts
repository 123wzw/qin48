import { create } from 'zustand'
import type {
  Project,
  Asset,
  TimelineData,
  Track,
  Clip,
  Transition,
  TransitionType,
} from '@/types'
import type { LUTData } from '@/utils/lut'
import type { TrackingState, TrackedRegion, FeaturePoint, TrackingMode } from '@/types'

export interface ColorGradingState {
  enabled: boolean
  brightness: number
  contrast: number
  saturation: number
  exposure: number
  gamma: number
  gain: [number, number, number]
  lift: [number, number, number]
  luts: LUTData[]
}

interface EditorState {
  project: Project | null
  assets: Asset[]
  timeline: TimelineData
  currentTime: number
  isPlaying: boolean
  selectedClipId: string | null
  selectedTrackId: string | null
  zoom: number
  useProxy: boolean
  colorGrading: ColorGradingState
  tracking: TrackingState
  
  setProject: (project: Project | null) => void
  setAssets: (assets: Asset[]) => void
  addAsset: (asset: Asset) => void
  removeAsset: (assetId: string) => void
  
  setCurrentTime: (time: number) => void
  setIsPlaying: (playing: boolean) => void
  togglePlay: () => void
  
  setSelectedClip: (clipId: string | null) => void
  setSelectedTrack: (trackId: string | null) => void
  
  setZoom: (zoom: number) => void
  setUseProxy: (useProxy: boolean) => void
  
  addTrack: (type: 'video' | 'audio') => void
  removeTrack: (trackId: string) => void
  
  addClip: (trackId: string, clip: Clip) => void
  removeClip: (trackId: string, clipId: string) => void
  updateClip: (trackId: string, clipId: string, updates: Partial<Clip>) => void
  
  addTransition: (trackId: string, clipId: string, transition: Transition) => void
  removeTransition: (trackId: string, clipId: string, transitionId: string) => void
  
  splitClip: (trackId: string, clipId: string, time: number) => void
  moveClip: (trackId: string, clipId: string, newStart: number) => void
  
  loadTimeline: (timeline: TimelineData) => void
  getTimelineDuration: () => number
  
  getCurrentClips: () => Clip[]
  getClipAtTime: (trackId: string, time: number) => Clip | null

  setColorGradingEnabled: (enabled: boolean) => void
  setColorGradingSetting: (key: keyof ColorGradingState, value: any) => void
  addLUT: (lut: LUTData) => void
  removeLUT: (lutId: string) => void
  updateLUTIntensity: (lutId: string, intensity: number) => void
  toggleLUT: (lutId: string, enabled: boolean) => void
  moveLUT: (lutId: string, direction: 'up' | 'down') => void
  resetColorGrading: () => void

  setTrackingEnabled: (enabled: boolean) => void
  setTrackingMode: (mode: TrackingMode) => void
  setTrackingInitialRegion: (region: { x: number; y: number; width: number; height: number } | null) => void
  setTrackingCurrentRegion: (region: TrackedRegion | null) => void
  setIsTracking: (isTracking: boolean) => void
  setIsSelectingRegion: (isSelecting: boolean) => void
  setTrackingFeaturePoints: (points: FeaturePoint[]) => void
  setShowFeaturePoints: (show: boolean) => void
  setMosaicSize: (size: number) => void
  setAttachedClipId: (clipId: string | null) => void
  resetTracking: () => void
}

const createInitialTimeline = (): TimelineData => ({
  tracks: [
    {
      id: 'video_1',
      type: 'video',
      clips: [],
      muted: false,
      locked: false,
    },
    {
      id: 'audio_1',
      type: 'audio',
      clips: [],
      muted: false,
      locked: false,
    },
  ],
  duration: 0,
})

const generateId = () => `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

export const useEditorStore = create<EditorState>((set, get) => ({
  project: null,
  assets: [],
  timeline: createInitialTimeline(),
  currentTime: 0,
  isPlaying: false,
  selectedClipId: null,
  selectedTrackId: null,
  zoom: 1,
  useProxy: true,
  colorGrading: {
    enabled: false,
    brightness: 0,
    contrast: 1,
    saturation: 1,
    exposure: 0,
    gamma: 1,
    gain: [1, 1, 1],
    lift: [0, 0, 0],
    luts: [],
  },
  tracking: {
    enabled: false,
    mode: 'off',
    initialRegion: null,
    currentRegion: null,
    isTracking: false,
    isSelectingRegion: false,
    featurePoints: [],
    showFeaturePoints: false,
    mosaicSize: 15,
    attachedClipId: null,
  },

  setProject: (project) => set({ project }),
  setAssets: (assets) => set({ assets }),
  
  addAsset: (asset) =>
    set((state) => ({ assets: [...state.assets, asset] })),
  
  removeAsset: (assetId) =>
    set((state) => ({
      assets: state.assets.filter((a) => a.id !== assetId),
    })),

  setCurrentTime: (time) => {
    const duration = get().getTimelineDuration()
    set({ currentTime: Math.max(0, Math.min(time, duration)) })
  },
  
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  
  togglePlay: () =>
    set((state) => ({ isPlaying: !state.isPlaying })),

  setSelectedClip: (clipId) => set({ selectedClipId: clipId }),
  setSelectedTrack: (trackId) => set({ selectedTrackId: trackId }),

  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(zoom, 10)) }),
  setUseProxy: (useProxy) => set({ useProxy }),

  addTrack: (type) =>
    set((state) => {
      const newTrack: Track = {
        id: generateId(),
        type,
        clips: [],
        muted: false,
        locked: false,
      }
      return {
        timeline: {
          ...state.timeline,
          tracks: [...state.timeline.tracks, newTrack],
        },
      }
    }),

  removeTrack: (trackId) =>
    set((state) => ({
      timeline: {
        ...state.timeline,
        tracks: state.timeline.tracks.filter((t) => t.id !== trackId),
      },
    })),

  addClip: (trackId, clip) =>
    set((state) => ({
      timeline: {
        ...state.timeline,
        tracks: state.timeline.tracks.map((track) =>
          track.id === trackId
            ? { ...track, clips: [...track.clips, clip].sort((a, b) => a.start - b.start) }
            : track
        ),
      },
    })),

  removeClip: (trackId, clipId) =>
    set((state) => ({
      timeline: {
        ...state.timeline,
        tracks: state.timeline.tracks.map((track) =>
          track.id === trackId
            ? { ...track, clips: track.clips.filter((c) => c.id !== clipId) }
            : track
        ),
      },
    })),

  updateClip: (trackId, clipId, updates) =>
    set((state) => ({
      timeline: {
        ...state.timeline,
        tracks: state.timeline.tracks.map((track) =>
          track.id === trackId
            ? {
                ...track,
                clips: track.clips.map((clip) =>
                  clip.id === clipId ? { ...clip, ...updates } : clip
                ),
              }
            : track
        ),
      },
    })),

  addTransition: (trackId, clipId, transition) =>
    set((state) => ({
      timeline: {
        ...state.timeline,
        tracks: state.timeline.tracks.map((track) =>
          track.id === trackId
            ? {
                ...track,
                clips: track.clips.map((clip) =>
                  clip.id === clipId
                    ? { ...clip, transitions: [...clip.transitions, transition] }
                    : clip
                ),
              }
            : track
        ),
      },
    })),

  removeTransition: (trackId, clipId, transitionId) =>
    set((state) => ({
      timeline: {
        ...state.timeline,
        tracks: state.timeline.tracks.map((track) =>
          track.id === trackId
            ? {
                ...track,
                clips: track.clips.map((clip) =>
                  clip.id === clipId
                    ? {
                        ...clip,
                        transitions: clip.transitions.filter((t) => t.id !== transitionId),
                      }
                    : clip
                ),
              }
            : track
        ),
      },
    })),

  splitClip: (trackId, clipId, time) => {
    const state = get()
    const track = state.timeline.tracks.find((t) => t.id === trackId)
    const clip = track?.clips.find((c) => c.id === clipId)
    
    if (!clip || time <= clip.start || time >= clip.start + clip.duration) return

    const leftDuration = time - clip.start
    const rightDuration = clip.duration - leftDuration

    const leftClip: Clip = {
      ...clip,
      id: generateId(),
      duration: leftDuration,
    }

    const rightClip: Clip = {
      ...clip,
      id: generateId(),
      start: time,
      duration: rightDuration,
      offset: clip.offset + leftDuration * clip.speed,
    }

    set((s) => ({
      timeline: {
        ...s.timeline,
        tracks: s.timeline.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                clips: t.clips
                  .filter((c) => c.id !== clipId)
                  .concat(leftClip, rightClip)
                  .sort((a, b) => a.start - b.start),
              }
            : t
        ),
      },
    }))
  },

  moveClip: (trackId, clipId, newStart) => {
    const state = get()
    const track = state.timeline.tracks.find((t) => t.id === trackId)
    const clip = track?.clips.find((c) => c.id === clipId)
    
    if (!clip) return

    const clampedStart = Math.max(0, newStart)

    set((s) => ({
      timeline: {
        ...s.timeline,
        tracks: s.timeline.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                clips: t.clips
                  .map((c) => (c.id === clipId ? { ...c, start: clampedStart } : c))
                  .sort((a, b) => a.start - b.start),
              }
            : t
        ),
      },
    }))
  },

  loadTimeline: (timeline) => set({ timeline }),

  getTimelineDuration: () => {
    const state = get()
    let maxEnd = 0
    state.timeline.tracks.forEach((track) => {
      track.clips.forEach((clip) => {
        const end = clip.start + clip.duration
        if (end > maxEnd) maxEnd = end
      })
    })
    return maxEnd
  },

  getCurrentClips: () => {
    const state = get()
    const clips: Clip[] = []
    const time = state.currentTime

    state.timeline.tracks.forEach((track) => {
      track.clips.forEach((clip) => {
        if (time >= clip.start && time < clip.start + clip.duration) {
          clips.push(clip)
        }
      })
    })

    return clips
  },

  getClipAtTime: (trackId, time) => {
    const state = get()
    const track = state.timeline.tracks.find((t) => t.id === trackId)
    
    if (!track) return null
    
    return (
      track.clips.find(
        (clip) => time >= clip.start && time < clip.start + clip.duration
      ) || null
    )
  },

  setColorGradingEnabled: (enabled) =>
    set((state) => ({
      colorGrading: { ...state.colorGrading, enabled },
    })),

  setColorGradingSetting: (key, value) =>
    set((state) => ({
      colorGrading: { ...state.colorGrading, [key]: value },
    })),

  addLUT: (lut) =>
    set((state) => ({
      colorGrading: {
        ...state.colorGrading,
        luts: [...state.colorGrading.luts, lut],
      },
    })),

  removeLUT: (lutId) =>
    set((state) => ({
      colorGrading: {
        ...state.colorGrading,
        luts: state.colorGrading.luts.filter((l) => l.id !== lutId),
      },
    })),

  updateLUTIntensity: (lutId, intensity) =>
    set((state) => ({
      colorGrading: {
        ...state.colorGrading,
        luts: state.colorGrading.luts.map((l) =>
          l.id === lutId ? { ...l, intensity } : l
        ),
      },
    })),

  toggleLUT: (lutId, enabled) =>
    set((state) => ({
      colorGrading: {
        ...state.colorGrading,
        luts: state.colorGrading.luts.map((l) =>
          l.id === lutId ? { ...l, enabled } : l
        ),
      },
    })),

  moveLUT: (lutId, direction) =>
    set((state) => {
      const luts = [...state.colorGrading.luts]
      const index = luts.findIndex((l) => l.id === lutId)
      if (index === -1) return state

      const newIndex = direction === 'up' ? index - 1 : index + 1
      if (newIndex < 0 || newIndex >= luts.length) return state

      ;[luts[index], luts[newIndex]] = [luts[newIndex], luts[index]]
      return { colorGrading: { ...state.colorGrading, luts } }
    }),

  resetColorGrading: () =>
    set(() => ({
      colorGrading: {
        enabled: false,
        brightness: 0,
        contrast: 1,
        saturation: 1,
        exposure: 0,
        gamma: 1,
        gain: [1, 1, 1],
        lift: [0, 0, 0],
        luts: [],
      },
    })),

  setTrackingEnabled: (enabled) =>
    set((state) => ({
      tracking: { ...state.tracking, enabled },
    })),

  setTrackingMode: (mode) =>
    set((state) => ({
      tracking: { ...state.tracking, mode },
    })),

  setTrackingInitialRegion: (region) =>
    set((state) => ({
      tracking: { ...state.tracking, initialRegion: region },
    })),

  setTrackingCurrentRegion: (region) =>
    set((state) => ({
      tracking: { ...state.tracking, currentRegion: region },
    })),

  setIsTracking: (isTracking) =>
    set((state) => ({
      tracking: { ...state.tracking, isTracking },
    })),

  setIsSelectingRegion: (isSelectingRegion) =>
    set((state) => ({
      tracking: { ...state.tracking, isSelectingRegion },
    })),

  setTrackingFeaturePoints: (featurePoints) =>
    set((state) => ({
      tracking: { ...state.tracking, featurePoints },
    })),

  setShowFeaturePoints: (showFeaturePoints) =>
    set((state) => ({
      tracking: { ...state.tracking, showFeaturePoints },
    })),

  setMosaicSize: (mosaicSize) =>
    set((state) => ({
      tracking: { ...state.tracking, mosaicSize },
    })),

  setAttachedClipId: (attachedClipId) =>
    set((state) => ({
      tracking: { ...state.tracking, attachedClipId },
    })),

  resetTracking: () =>
    set(() => ({
      tracking: {
        enabled: false,
        mode: 'off',
        initialRegion: null,
        currentRegion: null,
        isTracking: false,
        isSelectingRegion: false,
        featurePoints: [],
        showFeaturePoints: false,
        mosaicSize: 15,
        attachedClipId: null,
      },
    })),
}))

export const createClipFromAsset = (asset: Asset, start: number = 0): Clip => ({
  id: generateId(),
  asset_id: asset.id,
  name: asset.name,
  start,
  duration: asset.duration,
  offset: 0,
  speed: 1,
  volume: 1,
  effects: [],
  transitions: [],
})

export const createTransition = (
  type: TransitionType,
  duration: number = 0.5
): Transition => ({
  id: generateId(),
  type,
  duration,
  params: {},
})

import React, { useRef, useState, useCallback, useEffect } from 'react'
import { useEditorStore, createClipFromAsset } from '@/store/editor'
import type { Clip, Track, TransitionType } from '@/types'
import { Scissors, Plus, Trash2, Move } from 'lucide-react'

interface TimelineProps {
  className?: string
}

const PIXELS_PER_SECOND = 100
const TRACK_HEIGHT = 60
const RULER_HEIGHT = 30

export const Timeline: React.FC<TimelineProps> = ({ className = '' }) => {
  const {
    timeline,
    currentTime,
    setCurrentTime,
    selectedClipId,
    setSelectedClip,
    zoom,
    assets,
    addClip,
    removeClip,
    splitClip,
    moveClip,
    addTransition,
  } = useEditorStore()

  const scrollRef = useRef<HTMLDivElement>(null)
  const [draggingClip, setDraggingClip] = useState<{
    clipId: string
    trackId: string
    startX: number
    originalStart: number
  } | null>(null)

  const [showTransitionMenu, setShowTransitionMenu] = useState<{
    clipId: string
    trackId: string
    x: number
    y: number
  } | null>(null)

  const pixelsPerSecond = PIXELS_PER_SECOND * zoom

  const totalDuration = useEditorStore.getState().getTimelineDuration()
  const totalWidth = Math.max(totalDuration * pixelsPerSecond, 1000)

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left + scrollRef.current!.scrollLeft
    const time = x / pixelsPerSecond
    setCurrentTime(Math.max(0, time))
  }

  const handleClipMouseDown = (
    e: React.MouseEvent,
    clip: Clip,
    track: Track
  ) => {
    e.stopPropagation()
    setSelectedClip(clip.id)
    setDraggingClip({
      clipId: clip.id,
      trackId: track.id,
      startX: e.clientX,
      originalStart: clip.start,
    })
  }

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!draggingClip) return

      const deltaX = e.clientX - draggingClip.startX
      const deltaTime = deltaX / pixelsPerSecond
      const newStart = Math.max(0, draggingClip.originalStart + deltaTime)

      moveClip(draggingClip.trackId, draggingClip.clipId, newStart)
    },
    [draggingClip, pixelsPerSecond, moveClip]
  )

  const handleMouseUp = useCallback(() => {
    setDraggingClip(null)
  }, [])

  useEffect(() => {
    if (draggingClip) {
      window.addEventListener('mousemove', handleMouseMove)
      window.addEventListener('mouseup', handleMouseUp)
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [draggingClip, handleMouseMove, handleMouseUp])

  const handleSplit = () => {
    if (!selectedClipId) return

    const track = timeline.tracks.find((t) =>
      t.clips.some((c) => c.id === selectedClipId)
    )
    if (!track) return

    const clip = track.clips.find((c) => c.id === selectedClipId)
    if (!clip) return

    if (currentTime > clip.start && currentTime < clip.start + clip.duration) {
      splitClip(track.id, clip.id, currentTime)
    }
  }

  const handleAddTransition = (
    trackId: string,
    clipId: string,
    e: React.MouseEvent
  ) => {
    e.stopPropagation()
    setShowTransitionMenu({
      clipId,
      trackId,
      x: e.clientX,
      y: e.clientY,
    })
  }

  const transitionTypes: { type: TransitionType; name: string }[] = [
    { type: 'fade', name: '淡入淡出' },
    { type: 'wipe', name: '划像' },
    { type: 'slide', name: '滑动' },
    { type: 'zoom', name: '缩放' },
    { type: 'flip3d', name: '三维翻转' },
    { type: 'dissolve', name: '溶解' },
  ]

  const handleSelectTransition = (type: TransitionType) => {
    if (!showTransitionMenu) return

    addTransition(showTransitionMenu.trackId, showTransitionMenu.clipId, {
      id: Date.now().toString(),
      type,
      duration: 0.5,
      params: {},
    })

    setShowTransitionMenu(null)
  }

  const handleDeleteClip = () => {
    if (!selectedClipId) return

    const track = timeline.tracks.find((t) =>
      t.clips.some((c) => c.id === selectedClipId)
    )
    if (!track) return

    removeClip(track.id, selectedClipId)
    setSelectedClip(null)
  }

  const handleAddClipFromAsset = (trackId: string) => {
    if (assets.length === 0) return

    const videoAssets = assets.filter((a) => a.type === 'video')
    if (videoAssets.length === 0) return

    const track = timeline.tracks.find((t) => t.id === trackId)
    if (!track) return

    const lastClipEnd = track.clips.length > 0
      ? Math.max(...track.clips.map((c) => c.start + c.duration))
      : 0

    const clip = createClipFromAsset(videoAssets[0], lastClipEnd)
    addClip(trackId, clip)
  }

  const videoTracks = timeline.tracks.filter((t) => t.type === 'video')
  const audioTracks = timeline.tracks.filter((t) => t.type === 'audio')

  return (
    <div className={`flex flex-col bg-gray-900 rounded-lg overflow-hidden ${className}`}>
      <div className="flex items-center justify-between px-4 py-2 bg-gray-800 border-b border-gray-700">
        <div className="flex items-center gap-2">
          <button
            onClick={handleSplit}
            disabled={!selectedClipId}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed rounded"
          >
            <Scissors className="w-4 h-4" />
            分割
          </button>
          <button
            onClick={handleDeleteClip}
            disabled={!selectedClipId}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed rounded"
          >
            <Trash2 className="w-4 h-4" />
            删除
          </button>
        </div>
        <div className="text-sm text-gray-400">
          缩放: {Math.round(zoom * 100)}%
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-32 bg-gray-800 border-r border-gray-700 flex-shrink-0">
          <div
            className="border-b border-gray-700 flex items-center justify-center"
            style={{ height: RULER_HEIGHT }}
          >
            <span className="text-xs text-gray-500">轨道</span>
          </div>
          {videoTracks.map((track, index) => (
            <div
              key={track.id}
              className="border-b border-gray-700 flex items-center justify-between px-2"
              style={{ height: TRACK_HEIGHT }}
            >
              <span className="text-sm text-gray-300">V{index + 1}</span>
              <button
                onClick={() => handleAddClipFromAsset(track.id)}
                className="p-1 hover:bg-gray-700 rounded"
              >
                <Plus className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          ))}
          {audioTracks.map((track, index) => (
            <div
              key={track.id}
              className="border-b border-gray-700 flex items-center justify-between px-2"
              style={{ height: TRACK_HEIGHT }}
            >
              <span className="text-sm text-gray-300">A{index + 1}</span>
              <button className="p-1 hover:bg-gray-700 rounded">
                <Plus className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex-1 overflow-x-auto overflow-y-hidden" ref={scrollRef}>
          <div style={{ width: totalWidth, minWidth: '100%' }}>
            <div
              className="border-b border-gray-700 relative"
              style={{ height: RULER_HEIGHT }}
            >
              {Array.from({
                length: Math.ceil(totalWidth / pixelsPerSecond / 5) + 1,
              }).map((_, i) => (
                <div
                  key={i}
                  className="absolute top-0 h-full flex flex-col items-center"
                  style={{ left: i * 5 * pixelsPerSecond }}
                >
                  <span className="text-xs text-gray-500 mt-1">
                    {formatTime(i * 5)}
                  </span>
                  <div className="w-px h-2 bg-gray-600 mt-auto" />
                </div>
              ))}
            </div>

            <div onClick={handleTimelineClick}>
              {videoTracks.map((track) => (
                <div
                  key={track.id}
                  className="border-b border-gray-700 relative"
                  style={{ height: TRACK_HEIGHT }}
                >
                  {track.clips.map((clip) => {
                    const asset = assets.find((a) => a.id === clip.asset_id)
                    const isSelected = selectedClipId === clip.id

                    return (
                      <div
                        key={clip.id}
                        className={`absolute top-1 bottom-1 rounded cursor-move flex items-center px-2 overflow-hidden transition-shadow ${
                          isSelected
                            ? 'bg-blue-600 ring-2 ring-blue-400 shadow-lg'
                            : 'bg-blue-800 hover:bg-blue-700'
                        }`}
                        style={{
                          left: clip.start * pixelsPerSecond,
                          width: Math.max(
                            clip.duration * pixelsPerSecond,
                            20
                          ),
                        }}
                        onMouseDown={(e) => handleClipMouseDown(e, clip, track)}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          handleAddTransition(track.id, clip.id, e)
                        }}
                      >
                        <span className="text-xs text-white truncate whitespace-nowrap">
                          {clip.name || asset?.name || 'Clip'}
                        </span>

                        {clip.transitions.length > 0 && (
                          <div className="absolute right-0 top-0 bottom-0 w-4 bg-gradient-to-l from-yellow-500 to-transparent" />
                        )}

                        <div className="absolute left-1 bottom-1 text-xs text-blue-200 font-mono opacity-75">
                          {clip.duration.toFixed(2)}s
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}

              {audioTracks.map((track) => (
                <div
                  key={track.id}
                  className="border-b border-gray-700 relative"
                  style={{ height: TRACK_HEIGHT }}
                >
                  {track.clips.map((clip) => (
                    <div
                      key={clip.id}
                      className="absolute top-1 bottom-1 rounded bg-green-800 hover:bg-green-700 cursor-move"
                      style={{
                        left: clip.start * pixelsPerSecond,
                        width: Math.max(clip.duration * pixelsPerSecond, 20),
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>

            <div
              className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none z-10"
              style={{
                left: currentTime * pixelsPerSecond,
                marginTop: RULER_HEIGHT,
              }}
            >
              <div className="absolute -top-1 -left-2 w-4 h-3 bg-red-500 rounded-t" />
            </div>
          </div>
        </div>
      </div>

      {showTransitionMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowTransitionMenu(null)}
          />
          <div
            className="fixed z-50 bg-gray-800 border border-gray-600 rounded-lg shadow-xl py-2"
            style={{ left: showTransitionMenu.x, top: showTransitionMenu.y }}
          >
            <div className="px-3 py-1 text-xs text-gray-400 border-b border-gray-700 mb-1">
              转场效果
            </div>
            {transitionTypes.map(({ type, name }) => (
              <button
                key={type}
                onClick={() => handleSelectTransition(type)}
                className="w-full px-3 py-2 text-left text-sm text-gray-200 hover:bg-gray-700"
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

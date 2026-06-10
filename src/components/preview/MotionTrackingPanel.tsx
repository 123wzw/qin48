import React from 'react'
import { useEditorStore } from '@/store/editor'
import {
  Play,
  Pause,
  Square,
  Crosshair,
  Grid3X3,
  Link,
  Eye,
  EyeOff,
  RotateCcw,
  Zap,
} from 'lucide-react'

interface MotionTrackingPanelProps {
  className?: string
}

export const MotionTrackingPanel: React.FC<MotionTrackingPanelProps> = ({ className = '' }) => {
  const {
    tracking,
    setTrackingEnabled,
    setTrackingMode,
    setTrackingInitialRegion,
    setTrackingCurrentRegion,
    setIsTracking,
    setIsSelectingRegion,
    setShowFeaturePoints,
    setMosaicSize,
    setAttachedClipId,
    resetTracking,
  } = useEditorStore()

  const handleToggleTracking = () => {
    if (!tracking.initialRegion) {
      setIsSelectingRegion(true)
      setTrackingEnabled(true)
      return
    }

    if (tracking.isTracking) {
      setIsTracking(false)
    } else {
      setTrackingEnabled(true)
      setIsTracking(true)
    }
  }

  const handleReset = () => {
    resetTracking()
  }

  const handleModeChange = (mode: 'off' | 'mosaic' | 'attach') => {
    setTrackingMode(mode)
    if (mode !== 'off') {
      setTrackingEnabled(true)
    }
  }

  const handleToggleSelect = () => {
    setIsSelectingRegion(!tracking.isSelectingRegion)
  }

  return (
    <div className={`flex flex-col h-full bg-gray-900 ${className}`}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-green-400" />
          <h3 className="font-medium text-white text-sm">运动跟踪</h3>
        </div>
        <button
          onClick={handleReset}
          className="p-1.5 rounded bg-gray-700 text-gray-400 hover:bg-gray-600 transition-colors"
          title="重置"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="flex border-b border-gray-800">
        <button
          onClick={() => handleModeChange('off')}
          className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
            tracking.mode === 'off'
              ? 'text-gray-300 border-b-2 border-gray-500'
              : 'text-gray-500 hover:text-gray-400'
          }`}
        >
          关闭
        </button>
        <button
          onClick={() => handleModeChange('mosaic')}
          className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
            tracking.mode === 'mosaic'
              ? 'text-green-400 border-b-2 border-green-400'
              : 'text-gray-500 hover:text-gray-400'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5 inline mr-1" />
          马赛克
        </button>
        <button
          onClick={() => handleModeChange('attach')}
          className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
            tracking.mode === 'attach'
              ? 'text-blue-400 border-b-2 border-blue-400'
              : 'text-gray-500 hover:text-gray-400'
          }`}
        >
          <Link className="w-3.5 h-3.5 inline mr-1" />
          附着
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <label className="text-xs text-gray-400 mb-2 block">跟踪区域</label>
          <div className="flex gap-2">
            <button
              onClick={handleToggleSelect}
              className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                tracking.isSelectingRegion
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              {tracking.isSelectingRegion ? '取消选择' : '框选区域'}
            </button>
          </div>

          {tracking.initialRegion && (
            <div className="mt-2 p-2 bg-gray-800 rounded text-xs text-gray-400">
              <div>位置: ({Math.round(tracking.initialRegion.x)}, {Math.round(tracking.initialRegion.y)})</div>
              <div>大小: {Math.round(tracking.initialRegion.width)} × {Math.round(tracking.initialRegion.height)}</div>
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-400">跟踪状态</span>
            <span
              className={`text-xs px-2 py-0.5 rounded ${
                tracking.isTracking
                  ? 'bg-green-900 text-green-300'
                  : 'bg-gray-700 text-gray-400'
              }`}
            >
              {tracking.isTracking ? '跟踪中' : '未开始'}
            </span>
          </div>

          {tracking.currentRegion && (
            <div className="p-2 bg-gray-800 rounded text-xs text-gray-400 space-y-1">
              <div>
                置信度:{' '}
                <span
                  className={
                    tracking.currentRegion.confidence > 0.7
                      ? 'text-green-400'
                      : tracking.currentRegion.confidence > 0.4
                      ? 'text-yellow-400'
                      : 'text-red-400'
                  }
                >
                  {Math.round(tracking.currentRegion.confidence * 100)}%
                </span>
              </div>
              <div>
                特征点: {tracking.featurePoints.filter((f) => f.status === 1).length} 个
              </div>
            </div>
          )}
        </div>

        <button
          onClick={handleToggleTracking}
          disabled={!tracking.initialRegion && !tracking.isSelectingRegion}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded font-medium text-sm transition-colors ${
            tracking.isTracking
              ? 'bg-yellow-600 hover:bg-yellow-500 text-white'
              : 'bg-green-600 hover:bg-green-500 text-white disabled:bg-gray-700 disabled:text-gray-500'
          }`}
        >
          {tracking.isTracking ? (
            <>
              <Pause className="w-4 h-4" />
              暂停跟踪
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              开始跟踪
            </>
          )}
        </button>

        {tracking.mode === 'mosaic' && (
          <div className="pt-3 border-t border-gray-800">
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs text-gray-400">马赛克大小</label>
              <span className="text-xs text-gray-500 font-mono">
                {tracking.mosaicSize}px
              </span>
            </div>
            <input
              type="range"
              min="5"
              max="50"
              step="1"
              value={tracking.mosaicSize}
              onChange={(e) => setMosaicSize(parseInt(e.target.value))}
              className="w-full accent-green-500"
            />
          </div>
        )}

        <div className="pt-3 border-t border-gray-800">
          <button
            onClick={() => setShowFeaturePoints(!tracking.showFeaturePoints)}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
              tracking.showFeaturePoints
                ? 'bg-blue-600/20 text-blue-400 border border-blue-600/50'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {tracking.showFeaturePoints ? (
              <Eye className="w-4 h-4" />
            ) : (
              <EyeOff className="w-4 h-4" />
            )}
            {tracking.showFeaturePoints ? '隐藏特征点' : '显示特征点'}
          </button>
        </div>

        <div className="pt-3 border-t border-gray-800">
          <div className="flex items-start gap-2 p-2 bg-blue-900/20 border border-blue-800/50 rounded">
            <Zap className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-blue-300">
              使用 KLT 光流法进行特征点跟踪。在视频画面上框选要跟踪的区域，然后点击开始跟踪。
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

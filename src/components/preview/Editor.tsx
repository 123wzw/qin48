import React, { useState, useEffect, useRef } from 'react'
import { VideoPreview } from '@/components/preview/VideoPreview'
import { AssetLibrary } from '@/components/preview/AssetLibrary'
import { ColorGradingPanel } from '@/components/preview/ColorGradingPanel'
import { MotionTrackingPanel } from '@/components/preview/MotionTrackingPanel'
import { Timeline } from '@/components/timeline/Timeline'
import { useEditorStore } from '@/store/editor'
import { projectApi, exportApi } from '@/services/api'
import { getRecommendedCodec, detectBrowserVideoSupport, isSafari, isIOS } from '@/utils'
import type { ExportConfig, ExportTask } from '@/types'
import { Download, Settings, Save, Play, Pause, AlertTriangle, Palette, History, Crosshair } from 'lucide-react'

interface EditorProps {
  projectId: string
}

export const Editor: React.FC<EditorProps> = ({ projectId }) => {
  const { project, setProject, isPlaying, setIsPlaying, currentTime, useProxy, setUseProxy, timeline } = useEditorStore()
  const [showExportModal, setShowExportModal] = useState(false)
  const [exportConfig, setExportConfig] = useState<ExportConfig>({
    format: 'mp4',
    codec: 'h264',
    bitrate: 5000000,
    width: 1920,
    height: 1080,
    fps: 30,
    useProxy: false,
  })
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportTasks, setExportTasks] = useState<ExportTask[]>([])
  const [videoSupport, setVideoSupport] = useState<{
    h264: boolean
    h265: boolean
    vp9: boolean
    av1: boolean
  } | null>(null)
  const [codecFallbackMessage, setCodecFallbackMessage] = useState<string | null>(null)
  const hasInitializedCodec = useRef(false)
  const [rightPanel, setRightPanel] = useState<'color' | 'tracking' | 'export'>('color')

  useEffect(() => {
    loadProject()
    loadExportTasks()
    initCodecDetection()
  }, [projectId])

  const initCodecDetection = async () => {
    if (hasInitializedCodec.current) return
    hasInitializedCodec.current = true

    try {
      const support = await detectBrowserVideoSupport()
      setVideoSupport(support)

      if (!support.h265 && exportConfig.codec === 'h265') {
        setExportConfig(prev => ({ ...prev, codec: 'h264' }))
        if (isSafari() || isIOS()) {
          setCodecFallbackMessage('Safari 不完全支持 H.265 导出，已自动降级为 H.264')
        } else {
          setCodecFallbackMessage('当前浏览器不支持 H.265 解码预览，建议使用 H.264 导出')
        }
      }

      if (!support.h264) {
        console.warn('浏览器不支持 H.264，视频功能可能受限')
      }
    } catch (error) {
      console.warn('Codec detection failed:', error)
    }
  }

  const loadProject = async () => {
    try {
      const data = await projectApi.get(projectId)
      setProject(data)
      if (data.timeline) {
        useEditorStore.getState().loadTimeline(typeof data.timeline === 'string' ? JSON.parse(data.timeline) : data.timeline)
      }
    } catch (error) {
      console.error('Failed to load project:', error)
    }
  }

  const loadExportTasks = async () => {
    try {
      const response = await exportApi.list(projectId)
      setExportTasks(response.exports)
    } catch (error) {
      console.error('Failed to load export tasks:', error)
    }
  }

  const handleSave = async () => {
    try {
      await projectApi.update(projectId, {
        timeline: JSON.stringify(timeline),
      })
      alert('项目已保存')
    } catch (error) {
      console.error('Failed to save project:', error)
    }
  }

  const handleExport = async () => {
    let finalConfig = { ...exportConfig }

    if (videoSupport && !videoSupport.h265 && finalConfig.codec === 'h265') {
      finalConfig.codec = 'h264'
      setExportConfig(prev => ({ ...prev, codec: 'h264' }))
      if (isSafari() || isIOS()) {
        setCodecFallbackMessage('Safari 不支持 H.265 编码导出，已自动降级为 H.264')
      }
    }

    if (finalConfig.format === 'webm' && finalConfig.codec === 'h265') {
      finalConfig.codec = 'h264'
    }

    setIsExporting(true)
    setExportProgress(0)

    try {
      const task = await exportApi.create({
        project_id: projectId,
        format: finalConfig.format,
        codec: finalConfig.codec,
        bitrate: finalConfig.bitrate,
        width: finalConfig.width,
        height: finalConfig.height,
        fps: finalConfig.fps,
        use_gpu: false,
        timeline_data: JSON.stringify(timeline),
      })

      const checkProgress = setInterval(async () => {
        try {
          const updatedTask = await exportApi.get(task.id)
          setExportProgress(updatedTask.progress)

          if (updatedTask.status === 'completed' || updatedTask.status === 'failed') {
            clearInterval(checkProgress)
            setIsExporting(false)
            loadExportTasks()

            if (updatedTask.status === 'completed' && updatedTask.output_url) {
              const link = document.createElement('a')
              link.href = updatedTask.output_url
              link.download = `export_${Date.now()}.${exportConfig.format}`
              link.click()
            }
          }
        } catch (error) {
          console.error('Failed to check export progress:', error)
        }
      }, 2000)
    } catch (error) {
      console.error('Export failed:', error)
      setIsExporting(false)
    }
  }

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-gray-100">
      <header className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-800">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold text-white">{project?.name || '视频编辑器'}</h1>
          <span className="text-sm text-gray-500">
            {project?.width}×{project?.height} @ {project?.fps}fps
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-gray-400">
            <input
              type="checkbox"
              checked={useProxy}
              onChange={(e) => setUseProxy(e.target.checked)}
              className="rounded"
            />
            使用代理文件
          </label>

          <button
            onClick={handleSave}
            className="flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-700 hover:bg-gray-600 rounded"
          >
            <Save className="w-4 h-4" />
            保存
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            className="flex items-center gap-1 px-4 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 rounded font-medium"
          >
            <Download className="w-4 h-4" />
            导出
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-72 flex-shrink-0 border-r border-gray-800">
          <AssetLibrary projectId={projectId} className="h-full rounded-none" />
        </aside>

        <main className="flex-1 flex flex-col p-4 gap-4 overflow-hidden">
          <div className="flex justify-center">
            <VideoPreview width={720} height={405} />
          </div>

          <div className="flex-1 min-h-0">
            <Timeline className="h-full" />
          </div>
        </main>

        <aside className="w-72 flex-shrink-0 border-l border-gray-800 flex flex-col">
          <div className="flex border-b border-gray-800">
            <button
              onClick={() => setRightPanel('color')}
              className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
                rightPanel === 'color'
                  ? 'text-purple-400 border-b-2 border-purple-400'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              <Palette className="w-3.5 h-3.5 inline mr-1" />
              色彩
            </button>
            <button
              onClick={() => setRightPanel('tracking')}
              className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
                rightPanel === 'tracking'
                  ? 'text-green-400 border-b-2 border-green-400'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5 inline mr-1" />
              跟踪
            </button>
            <button
              onClick={() => setRightPanel('export')}
              className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${
                rightPanel === 'export'
                  ? 'text-blue-400 border-b-2 border-blue-400'
                  : 'text-gray-400 hover:text-gray-300'
              }`}
            >
              <History className="w-3.5 h-3.5 inline mr-1" />
              导出
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {rightPanel === 'color' && (
              <ColorGradingPanel className="h-full" />
            )}

            {rightPanel === 'tracking' && (
              <MotionTrackingPanel className="h-full" />
            )}

            {rightPanel === 'export' && (
              <div className="p-3 h-full overflow-y-auto">
                <h3 className="font-medium text-gray-200 mb-3 text-sm">导出历史</h3>
                <div className="space-y-2">
                  {exportTasks.slice(0, 5).map((task) => (
                    <div
                      key={task.id}
                      className="p-2 bg-gray-800 rounded text-sm"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-gray-300 truncate">
                          {task.codec.toUpperCase()}
                        </span>
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded ${
                            task.status === 'completed'
                              ? 'bg-green-900 text-green-300'
                              : task.status === 'failed'
                              ? 'bg-red-900 text-red-300'
                              : 'bg-yellow-900 text-yellow-300'
                          }`}
                        >
                          {task.status === 'completed'
                            ? '完成'
                            : task.status === 'running'
                            ? '进行中'
                            : task.status === 'failed'
                            ? '失败'
                            : '等待中'}
                        </span>
                      </div>
                      {task.status === 'running' && (
                        <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500"
                            style={{ width: `${task.progress}%` }}
                          />
                        </div>
                      )}
                      {task.status === 'completed' && task.output_url && (
                        <a
                          href={task.output_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-400 hover:text-blue-300"
                        >
                          下载
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <div className="bg-gray-900 rounded-xl shadow-2xl w-96 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">导出视频</h2>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">格式</label>
                <select
                  value={exportConfig.format}
                  onChange={(e) =>
                    setExportConfig({ ...exportConfig, format: e.target.value as any })
                  }
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
                >
                  <option value="mp4">MP4</option>
                  <option value="webm">WebM</option>
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">编码</label>
                <select
                  value={exportConfig.codec}
                  onChange={(e) => {
                    const newCodec = e.target.value as any
                    setExportConfig({ ...exportConfig, codec: newCodec })
                    if (newCodec === 'h265' && videoSupport && !videoSupport.h265) {
                      if (isSafari() || isIOS()) {
                        setCodecFallbackMessage('Safari 对 H.265 支持有限，导出后可能无法在本地预览')
                      } else {
                        setCodecFallbackMessage('当前浏览器可能无法预览 H.265 视频，但仍可导出')
                      }
                    } else {
                      setCodecFallbackMessage(null)
                    }
                  }}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
                >
                  <option value="h264">H.264 (推荐)</option>
                  <option value="h265" disabled={videoSupport && !videoSupport.h265 && isSafari()}>
                    H.265 / HEVC {videoSupport && !videoSupport.h265 && (isSafari() ? '(Safari 不支持)' : '(预览受限)')}
                  </option>
                </select>
              </div>

              {codecFallbackMessage && (
                <div className="flex items-start gap-2 p-3 bg-yellow-900/30 border border-yellow-800 rounded-lg">
                  <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-yellow-400">{codecFallbackMessage}</p>
                </div>
              )}

              <div>
                <label className="block text-sm text-gray-400 mb-1">
                  码率: {(exportConfig.bitrate / 1000000).toFixed(1)} Mbps
                </label>
                <input
                  type="range"
                  min="1000000"
                  max="20000000"
                  step="500000"
                  value={exportConfig.bitrate}
                  onChange={(e) =>
                    setExportConfig({
                      ...exportConfig,
                      bitrate: parseInt(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">宽度</label>
                  <input
                    type="number"
                    value={exportConfig.width}
                    onChange={(e) =>
                      setExportConfig({
                        ...exportConfig,
                        width: parseInt(e.target.value) || 1920,
                      })
                    }
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">高度</label>
                  <input
                    type="number"
                    value={exportConfig.height}
                    onChange={(e) =>
                      setExportConfig({
                        ...exportConfig,
                        height: parseInt(e.target.value) || 1080,
                      })
                    }
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">帧率</label>
                <select
                  value={exportConfig.fps}
                  onChange={(e) =>
                    setExportConfig({ ...exportConfig, fps: parseFloat(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
                >
                  <option value="24">24 fps</option>
                  <option value="30">30 fps</option>
                  <option value="60">60 fps</option>
                </select>
              </div>

              {isExporting && (
                <div className="p-3 bg-blue-900/30 border border-blue-800 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm text-blue-300">正在导出...</span>
                  </div>
                  <div className="h-2 bg-blue-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-blue-400 mt-1 text-right">
                    {exportProgress}%
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-gray-800/50 flex justify-end gap-3">
              <button
                onClick={() => setShowExportModal(false)}
                disabled={isExporting}
                className="px-4 py-2 text-sm text-gray-300 hover:text-white disabled:opacity-50"
              >
                取消
              </button>
              <button
                onClick={handleExport}
                disabled={isExporting}
                className="px-6 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded font-medium disabled:opacity-50"
              >
                {isExporting ? '导出中...' : '开始导出'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

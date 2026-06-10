import React, { useState, useCallback, useEffect } from 'react'
import { useEditorStore, createClipFromAsset } from '@/store/editor'
import { assetApi } from '@/services/api'
import type { Asset } from '@/types'
import { Upload, FileVideo, Film, Clock, Loader2 } from 'lucide-react'

interface AssetLibraryProps {
  projectId: string
  className?: string
}

export const AssetLibrary: React.FC<AssetLibraryProps> = ({
  projectId,
  className = '',
}) => {
  const { assets, setAssets, addClip, timeline, useProxy } = useEditorStore()
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadingFileName, setUploadingFileName] = useState('')

  useEffect(() => {
    loadAssets()
  }, [projectId])

  const loadAssets = async () => {
    try {
      const response = await assetApi.list(projectId)
      setAssets(response.assets)
    } catch (error) {
      console.error('Failed to load assets:', error)
    }
  }

  const handleFileUpload = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return

      const videoFiles = Array.from(files).filter((f) =>
        f.type.startsWith('video/')
      )

      for (const file of videoFiles) {
        setIsUploading(true)
        setUploadingFileName(file.name)
        setUploadProgress(0)

        try {
          const initResponse = await assetApi.initUpload({
            project_id: projectId,
            filename: file.name,
            file_size: file.size,
            file_type: 'video',
          })

          await assetApi.uploadFile(
            initResponse.upload_url,
            file,
            (progress) => setUploadProgress(progress)
          )

          const asset = await assetApi.completeUpload(initResponse.asset_id)
          setAssets([...useEditorStore.getState().assets, asset])

          await analyzeVideo(file, asset.id)
        } catch (error) {
          console.error('Upload failed:', error)
        } finally {
          setIsUploading(false)
          setUploadingFileName('')
          setUploadProgress(0)
        }
      }
    },
    [projectId, setAssets]
  )

  const analyzeVideo = async (file: File, assetId: string) => {
    const video = document.createElement('video')
    video.preload = 'metadata'

    return new Promise<void>((resolve) => {
      video.onloadedmetadata = async () => {
        try {
          await assetApi.updateMetadata(assetId, {
            width: video.videoWidth,
            height: video.videoHeight,
            duration: video.duration,
            fps: 30,
          })

          const updatedAssets = useEditorStore.getState().assets.map((a) =>
            a.id === assetId
              ? {
                  ...a,
                  width: video.videoWidth,
                  height: video.videoHeight,
                  duration: video.duration,
                  status: 'ready' as const,
                }
              : a
          )
          setAssets(updatedAssets)
        } catch (error) {
          console.error('Failed to update metadata:', error)
        }
        resolve()
      }

      video.onerror = () => resolve()
      video.src = URL.createObjectURL(file)
    })
  }

  const handleDragStart = (e: React.DragEvent, asset: Asset) => {
    e.dataTransfer.setData('asset_id', asset.id)
    e.dataTransfer.effectAllowed = 'copy'
  }

  const handleAddToTimeline = (asset: Asset) => {
    if (asset.type !== 'video') return

    const videoTracks = timeline.tracks.filter((t) => t.type === 'video')
    if (videoTracks.length === 0) return

    const track = videoTracks[0]
    const lastClipEnd =
      track.clips.length > 0
        ? Math.max(...track.clips.map((c) => c.start + c.duration))
        : 0

    const clip = createClipFromAsset(asset, lastClipEnd)
    addClip(track.id, clip)
  }

  const videoAssets = assets.filter((a) => a.type === 'video')

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  }

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div
      className={`flex flex-col bg-gray-900 rounded-lg overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between px-4 py-3 bg-gray-800 border-b border-gray-700">
        <h3 className="font-medium text-gray-200">素材库</h3>
        <label className="cursor-pointer">
          <input
            type="file"
            accept="video/*"
            multiple
            className="hidden"
            onChange={(e) => handleFileUpload(e.target.files)}
            disabled={isUploading}
          />
          <div className="flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 rounded transition-colors">
            <Upload className="w-4 h-4" />
            上传
          </div>
        </label>
      </div>

      {isUploading && (
        <div className="px-4 py-3 bg-blue-900/30 border-b border-blue-800">
          <div className="flex items-center gap-2 mb-2">
            <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
            <span className="text-sm text-blue-300 truncate">
              正在上传: {uploadingFileName}
            </span>
          </div>
          <div className="h-1.5 bg-blue-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <div className="text-right text-xs text-blue-400 mt-1">
            {uploadProgress.toFixed(0)}%
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3">
        {videoAssets.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <Film className="w-12 h-12 mb-3 opacity-50" />
            <p className="text-sm">暂无素材</p>
            <p className="text-xs mt-1">点击上传按钮添加视频</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {videoAssets.map((asset) => (
              <div
                key={asset.id}
                draggable
                onDragStart={(e) => handleDragStart(e, asset)}
                onClick={() => handleAddToTimeline(asset)}
                className={`group cursor-pointer rounded-lg overflow-hidden border-2 transition-all ${
                  asset.status === 'ready'
                    ? 'border-transparent hover:border-blue-500'
                    : 'border-transparent opacity-60'
                }`}
              >
                <div className="relative aspect-video bg-gray-800">
                  <video
                    src={useProxy && asset.has_proxy ? asset.proxy_url : asset.original_url}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                    onMouseEnter={(e) => e.currentTarget.play()}
                    onMouseLeave={(e) => e.currentTarget.pause()}
                  />
                  
                  {asset.status !== 'ready' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                      <Loader2 className="w-6 h-6 text-white animate-spin" />
                    </div>
                  )}

                  {asset.has_proxy && (
                    <div className="absolute top-1 right-1 px-1.5 py-0.5 bg-green-500 text-white text-xs rounded">
                      代理
                    </div>
                  )}

                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-black/70 text-white text-xs rounded flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {asset.duration ? formatDuration(asset.duration) : '--:--'}
                  </div>
                </div>

                <div className="p-2 bg-gray-800">
                  <p className="text-sm text-gray-200 truncate">{asset.name}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-gray-500">
                      {formatFileSize(asset.original_size)}
                    </span>
                    {asset.width && asset.height && (
                      <span className="text-xs text-gray-500">
                        {asset.width}×{asset.height}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

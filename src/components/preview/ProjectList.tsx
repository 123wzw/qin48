import React, { useState, useEffect } from 'react'
import { projectApi } from '@/services/api'
import type { Project } from '@/types'
import { Plus, Film, Calendar, Clock, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export const ProjectList: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([])
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newProject, setNewProject] = useState({
    name: '',
    width: 1920,
    height: 1080,
    fps: 30,
  })
  const navigate = useNavigate()

  useEffect(() => {
    loadProjects()
  }, [])

  const loadProjects = async () => {
    try {
      const response = await projectApi.list()
      setProjects(response.projects)
    } catch (error) {
      console.error('Failed to load projects:', error)
    }
  }

  const handleCreate = async () => {
    if (!newProject.name.trim()) return

    try {
      const project = await projectApi.create(newProject)
      setShowCreateModal(false)
      setNewProject({ name: '', width: 1920, height: 1080, fps: 30 })
      navigate(`/editor/${project.id}`)
    } catch (error) {
      console.error('Failed to create project:', error)
    }
  }

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('确定要删除这个项目吗？')) return

    try {
      await projectApi.delete(id)
      setProjects(projects.filter((p) => p.id !== id))
    } catch (error) {
      console.error('Failed to delete project:', error)
    }
  }

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="border-b border-gray-800 bg-gray-900">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Film className="w-8 h-8 text-blue-500" />
            <h1 className="text-xl font-bold">Qin48 视频编辑器</h1>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-medium transition-colors"
          >
            <Plus className="w-5 h-5" />
            新建项目
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <h2 className="text-lg font-semibold mb-6">我的项目</h2>

        {projects.length === 0 ? (
          <div className="text-center py-16">
            <Film className="w-16 h-16 mx-auto mb-4 text-gray-700" />
            <p className="text-gray-500 mb-6">还没有任何项目</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-lg font-medium"
            >
              创建第一个项目
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {projects.map((project) => (
              <div
                key={project.id}
                onClick={() => navigate(`/editor/${project.id}`)}
                className="group bg-gray-900 rounded-xl overflow-hidden border border-gray-800 hover:border-blue-500 cursor-pointer transition-all"
              >
                <div className="aspect-video bg-gray-800 relative">
                  {project.thumbnail ? (
                    <img
                      src={project.thumbnail}
                      alt={project.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Film className="w-12 h-12 text-gray-700" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                  
                  <button
                    onClick={(e) => handleDelete(project.id, e)}
                    className="absolute top-2 right-2 p-2 bg-red-600/80 hover:bg-red-500 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4">
                  <h3 className="font-medium text-white truncate mb-2">
                    {project.name}
                  </h3>
                  <div className="flex items-center gap-4 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {formatDate(project.updated_at)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-4 h-4" />
                      {formatDuration(project.duration)}
                    </span>
                  </div>
                  <div className="text-xs text-gray-600 mt-2">
                    {project.width}×{project.height} @ {project.fps}fps
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <div className="bg-gray-900 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-800">
              <h2 className="text-lg font-semibold text-white">新建项目</h2>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">项目名称</label>
                <input
                  type="text"
                  value={newProject.name}
                  onChange={(e) =>
                    setNewProject({ ...newProject, name: e.target.value })
                  }
                  placeholder="输入项目名称"
                  className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">宽度</label>
                  <input
                    type="number"
                    value={newProject.width}
                    onChange={(e) =>
                      setNewProject({
                        ...newProject,
                        width: parseInt(e.target.value) || 1920,
                      })
                    }
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">高度</label>
                  <input
                    type="number"
                    value={newProject.height}
                    onChange={(e) =>
                      setNewProject({
                        ...newProject,
                        height: parseInt(e.target.value) || 1080,
                      })
                    }
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">帧率</label>
                <select
                  value={newProject.fps}
                  onChange={(e) =>
                    setNewProject({
                      ...newProject,
                      fps: parseFloat(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                >
                  <option value={24}>24 fps (电影)</option>
                  <option value={30}>30 fps (标准)</option>
                  <option value={60}>60 fps (流畅)</option>
                </select>
              </div>

              <div className="pt-2">
                <label className="block text-sm text-gray-400 mb-2">快捷预设</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { name: '1080p', w: 1920, h: 1080, fps: 30 },
                    { name: '4K', w: 3840, h: 2160, fps: 30 },
                    { name: '720p', w: 1280, h: 720, fps: 30 },
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      onClick={() =>
                        setNewProject({
                          ...newProject,
                          width: preset.w,
                          height: preset.h,
                          fps: preset.fps,
                        })
                      }
                      className="px-3 py-2 text-sm bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg"
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-gray-800/50 flex justify-end gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm text-gray-300 hover:text-white"
              >
                取消
              </button>
              <button
                onClick={handleCreate}
                disabled={!newProject.name.trim()}
                className="px-6 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

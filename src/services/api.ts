import axios from 'axios'
import type { Project, Asset, ExportTask, ProxyStatus } from '@/types'

const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const userId = localStorage.getItem('user_id')
  if (userId) {
    config.headers['X-User-ID'] = userId
  }
  return config
})

export const projectApi = {
  list: (): Promise<{ projects: Project[] }> =>
    api.get('/projects').then((r) => r.data),

  get: (id: string): Promise<Project> =>
    api.get(`/projects/${id}`).then((r) => r.data),

  create: (data: {
    name: string
    description?: string
    width?: number
    height?: number
    fps?: number
  }): Promise<Project> =>
    api.post('/projects', data).then((r) => r.data),

  update: (id: string, data: Partial<Project>): Promise<Project> =>
    api.put(`/projects/${id}`, data).then((r) => r.data),

  delete: (id: string): Promise<void> =>
    api.delete(`/projects/${id}`).then((r) => r.data),
}

export const assetApi = {
  list: (projectId?: string): Promise<{ assets: Asset[] }> =>
    api.get('/assets', { params: { project_id: projectId } }).then((r) => r.data),

  get: (id: string): Promise<Asset> =>
    api.get(`/assets/${id}`).then((r) => r.data),

  initUpload: (data: {
    project_id: string
    filename: string
    file_size: number
    file_type: string
  }): Promise<{ asset_id: string; upload_url: string; storage_path: string }> =>
    api.post('/assets/upload/init', data).then((r) => r.data),

  completeUpload: (id: string): Promise<Asset> =>
    api.post(`/assets/${id}/upload/complete`).then((r) => r.data),

  delete: (id: string): Promise<void> =>
    api.delete(`/assets/${id}`).then((r) => r.data),

  getProxyStatus: (id: string): Promise<ProxyStatus> =>
    api.get(`/assets/${id}/proxy-status`).then((r) => r.data),

  generateProxy: (id: string, data?: {
    width?: number
    height?: number
    bitrate?: number
  }): Promise<{ task_id: string; status: string }> =>
    api.post(`/assets/${id}/generate-proxy`, data).then((r) => r.data),

  updateMetadata: (id: string, data: {
    width?: number
    height?: number
    duration?: number
    fps?: number
    codec?: string
  }): Promise<Asset> =>
    api.put(`/assets/${id}/metadata`, data).then((r) => r.data),

  uploadFile: async (
    uploadUrl: string,
    file: File,
    onProgress?: (progress: number) => void
  ): Promise<void> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress((event.loaded / event.total) * 100)
        }
      })
      
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve()
        } else {
          reject(new Error(`Upload failed: ${xhr.status}`)
        }
      })
      
      xhr.addEventListener('error', () => {
        reject(new Error('Upload failed'))
      })
      
      xhr.open('PUT', uploadUrl)
      xhr.send(file)
    })
  },
}

export const exportApi = {
  list: (projectId?: string): Promise<{ exports: ExportTask[] }> =>
    api.get('/exports', { params: { project_id: projectId } }).then((r) => r.data),

  get: (id: string): Promise<ExportTask> =>
    api.get(`/exports/${id}`).then((r) => r.data),

  create: (data: {
    project_id: string
    format?: string
    codec?: string
    bitrate?: number
    width?: number
    height?: number
    fps?: number
    use_gpu?: boolean
    timeline_data?: string
  }): Promise<ExportTask> =>
    api.post('/exports', data).then((r) => r.data),

  cancel: (id: string): Promise<void> =>
    api.post(`/exports/${id}/cancel`).then((r) => r.data),

  delete: (id: string): Promise<void> =>
    api.delete(`/exports/${id}`).then((r) => r.data),
}

export default api

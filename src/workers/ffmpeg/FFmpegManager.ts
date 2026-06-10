import type { ExportConfig } from '@/types'

interface Task {
  id: string
  type: string
  payload: any
  resolve: (value: any) => void
  reject: (reason: any) => void
  progressCallback?: (progress: number) => void
}

interface WorkerInfo {
  worker: Worker
  busy: boolean
  currentTaskId: string | null
}

export class FFmpegManager {
  private workers: WorkerInfo[] = []
  private taskQueue: Task[] = []
  private maxWorkers: number
  private initialized: boolean = false
  private initPromise: Promise<void> | null = null

  constructor(maxWorkers: number = 4) {
    this.maxWorkers = Math.min(maxWorkers, navigator.hardwareConcurrency || 4)
  }

  async init(): Promise<void> {
    if (this.initialized) return
    if (this.initPromise) return this.initPromise

    this.initPromise = this.initializeWorkers()
    return this.initPromise
  }

  private async initializeWorkers(): Promise<void> {
    const initPromises: Promise<void>[] = []

    for (let i = 0; i < this.maxWorkers; i++) {
      const worker = new Worker(
        new URL('./ffmpeg.worker.ts', import.meta.url),
        { type: 'module' }
      )

      const workerInfo: WorkerInfo = {
        worker,
        busy: false,
        currentTaskId: null,
      }

      this.workers.push(workerInfo)

      const initPromise = new Promise<void>((resolve) => {
        const handleInit = (event: MessageEvent) => {
          if (event.data.type === 'success' || event.data.type === 'error') {
            worker.removeEventListener('message', handleInit)
            resolve()
          }
        }
        worker.addEventListener('message', handleInit)
        worker.postMessage({ id: `init_${i}`, type: 'init' })
      })

      initPromises.push(initPromise)
    }

    await Promise.all(initPromises)
    this.initialized = true
  }

  private getAvailableWorker(): WorkerInfo | null {
    return this.workers.find((w) => !w.busy) || null
  }

  private executeTask(workerInfo: WorkerInfo, task: Task) {
    workerInfo.busy = true
    workerInfo.currentTaskId = task.id

    const handleMessage = (event: MessageEvent) => {
      const { type, payload } = event.data

      if (type === 'progress' && task.progressCallback) {
        task.progressCallback(payload.progress)
      } else if (type === 'success') {
        cleanup()
        task.resolve(payload)
        this.processNextTask()
      } else if (type === 'error') {
        cleanup()
        task.reject(new Error(payload?.error || 'Unknown error'))
        this.processNextTask()
      }
    }

    const cleanup = () => {
      workerInfo.worker.removeEventListener('message', handleMessage)
      workerInfo.busy = false
      workerInfo.currentTaskId = null
    }

    workerInfo.worker.addEventListener('message', handleMessage)
    workerInfo.worker.postMessage(
      { id: task.id, type: task.type, payload: task.payload },
      task.payload?.file ? [task.payload.file] : undefined
    )
  }

  private processNextTask() {
    if (this.taskQueue.length === 0) return

    const worker = this.getAvailableWorker()
    if (!worker) return

    const task = this.taskQueue.shift()!
    this.executeTask(worker, task)
  }

  private addTask(task: Task): void {
    const worker = this.getAvailableWorker()
    if (worker) {
      this.executeTask(worker, task)
    } else {
      this.taskQueue.push(task)
    }
  }

  async transcode(
    file: File,
    config: ExportConfig,
    onProgress?: (progress: number) => void
  ): Promise<Blob> {
    await this.init()

    return new Promise((resolve, reject) => {
      const task: Task = {
        id: `transcode_${Date.now()}_${Math.random()}`,
        type: 'transcode',
        payload: {
          file,
          format: config.format,
          codec: config.codec,
          bitrate: config.bitrate,
        },
        resolve,
        reject,
        progressCallback: onProgress,
      }

      this.addTask(task)
    })
  }

  async trimVideo(
    file: File,
    startTime: number,
    duration: number,
    format: string = 'mp4',
    onProgress?: (progress: number) => void
  ): Promise<Blob> {
    await this.init()

    return new Promise((resolve, reject) => {
      const task: Task = {
        id: `trim_${Date.now()}_${Math.random()}`,
        type: 'trim',
        payload: { file, startTime, duration, format },
        resolve,
        reject,
        progressCallback: onProgress,
      }

      this.addTask(task)
    })
  }

  async concatVideos(
    files: File[],
    format: string = 'mp4',
    onProgress?: (progress: number) => void
  ): Promise<Blob> {
    await this.init()

    return new Promise((resolve, reject) => {
      const task: Task = {
        id: `concat_${Date.now()}_${Math.random()}`,
        type: 'concat',
        payload: { files, format },
        resolve,
        reject,
        progressCallback: onProgress,
      }

      this.addTask(task)
    })
  }

  async extractFrames(
    file: File,
    fps: number,
    startTime?: number,
    duration?: number,
    onProgress?: (progress: number) => void
  ): Promise<ImageData[]> {
    await this.init()

    return new Promise((resolve, reject) => {
      const task: Task = {
        id: `frames_${Date.now()}_${Math.random()}`,
        type: 'extractFrames',
        payload: { file, fps, startTime, duration },
        resolve: (payload) => resolve(payload.frames),
        reject,
        progressCallback: onProgress,
      }

      this.addTask(task)
    })
  }

  getWorkerCount(): number {
    return this.workers.length
  }

  getActiveTasks(): number {
    return this.workers.filter((w) => w.busy).length
  }

  getQueuedTasks(): number {
    return this.taskQueue.length
  }

  destroy() {
    this.workers.forEach((w) => {
      w.worker.terminate()
    })
    this.workers = []
    this.taskQueue = []
    this.initialized = false
    this.initPromise = null
  }
}

let ffmpegManagerInstance: FFmpegManager | null = null

export const getFFmpegManager = (): FFmpegManager => {
  if (!ffmpegManagerInstance) {
    ffmpegManagerInstance = new FFmpegManager()
  }
  return ffmpegManagerInstance
}

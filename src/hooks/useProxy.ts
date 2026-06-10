import { useState, useEffect, useCallback } from 'react'
import { assetApi } from '@/services/api'
import type { ProxyStatus, Asset } from '@/types'

export function useProxyStatus(assetId: string | undefined) {
  const [status, setStatus] = useState<ProxyStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const fetchStatus = useCallback(async () => {
    if (!assetId) return

    try {
      setLoading(true)
      const data = await assetApi.getProxyStatus(assetId)
      setStatus(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch proxy status'))
    } finally {
      setLoading(false)
    }
  }, [assetId])

  useEffect(() => {
    fetchStatus()
  }, [fetchStatus])

  const startPolling = useCallback((intervalMs: number = 2000) => {
    if (!assetId) return () => {}

    const interval = setInterval(() => {
      fetchStatus()
    }, intervalMs)

    return () => clearInterval(interval)
  }, [assetId, fetchStatus])

  const generateProxy = useCallback(async (options?: {
    width?: number
    height?: number
    bitrate?: number
  }) => {
    if (!assetId) throw new Error('No asset ID')

    const result = await assetApi.generateProxy(assetId, options)
    await fetchStatus()
    return result
  }, [assetId, fetchStatus])

  return {
    status,
    loading,
    error,
    refresh: fetchStatus,
    startPolling,
    generateProxy,
  }
}

export function useAssetProxy(asset: Asset | undefined, useProxy: boolean = true) {
  const { status, startPolling } = useProxyStatus(asset?.id)

  useEffect(() => {
    if (asset && !asset.has_proxy && asset.status === 'ready') {
      const cleanup = startPolling(3000)
      return cleanup
    }
  }, [asset, startPolling])

  const getVideoUrl = useCallback((): string | null => {
    if (!asset) return null

    if (useProxy && asset.has_proxy && asset.proxy_url) {
      return asset.proxy_url
    }

    return asset.original_url || null
  }, [asset, useProxy])

  return {
    videoUrl: getVideoUrl(),
    isProxy: useProxy && asset?.has_proxy === true,
    proxyStatus: status,
    hasProxy: asset?.has_proxy || false,
    isProcessing: status?.status === 'pending' || status?.status === 'running',
  }
}

import React, { useRef, useState } from 'react'
import { useEditorStore } from '@/store/editor'
import { parseCubeLUT } from '@/utils/lut'
import {
  Upload,
  Trash2,
  ChevronUp,
  ChevronDown,
  Power,
  RotateCcw,
  Sliders,
  Palette,
} from 'lucide-react'

interface ColorGradingPanelProps {
  className?: string
}

export const ColorGradingPanel: React.FC<ColorGradingPanelProps> = ({ className = '' }) => {
  const {
    colorGrading,
    setColorGradingEnabled,
    setColorGradingSetting,
    addLUT,
    removeLUT,
    updateLUTIntensity,
    toggleLUT,
    moveLUT,
    resetColorGrading,
  } = useEditorStore()

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [activeTab, setActiveTab] = useState<'basic' | 'lut'>('basic')

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const reader = new FileReader()

      reader.onload = (event) => {
        const content = event.target?.result as string
        try {
          const lut = parseCubeLUT(content, file.name.replace(/\.cube$/i, ''))
          addLUT(lut)
        } catch (error) {
          console.error('Failed to parse LUT file:', file.name, error)
          alert(`LUT文件解析失败: ${file.name}`)
        }
      }

      reader.readAsText(file)
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleToggleEnabled = () => {
    setColorGradingEnabled(!colorGrading.enabled)
  }

  return (
    <div className={`flex flex-col h-full bg-gray-900 ${className}`}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-purple-400" />
          <h3 className="font-medium text-white text-sm">色彩分级</h3>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleToggleEnabled}
            className={`p-1.5 rounded transition-colors ${
              colorGrading.enabled
                ? 'bg-purple-600 text-white'
                : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
            }`}
            title={colorGrading.enabled ? '禁用色彩分级' : '启用色彩分级'}
          >
            <Power className="w-4 h-4" />
          </button>
          <button
            onClick={resetColorGrading}
            className="p-1.5 rounded bg-gray-700 text-gray-400 hover:bg-gray-600 transition-colors"
            title="重置"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex border-b border-gray-800">
        <button
          onClick={() => setActiveTab('basic')}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === 'basic'
              ? 'text-purple-400 border-b-2 border-purple-400'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 inline mr-1" />
          基础调整
        </button>
        <button
          onClick={() => setActiveTab('lut')}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === 'lut'
              ? 'text-purple-400 border-b-2 border-purple-400'
              : 'text-gray-400 hover:text-gray-300'
          }`}
        >
          <Palette className="w-3.5 h-3.5 inline mr-1" />
          LUT
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === 'basic' && (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-gray-400">亮度</label>
                <span className="text-xs text-gray-500 font-mono">
                  {colorGrading.brightness.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="-0.5"
                max="0.5"
                step="0.01"
                value={colorGrading.brightness}
                onChange={(e) => setColorGradingSetting('brightness', parseFloat(e.target.value))}
                className="w-full accent-purple-500"
                disabled={!colorGrading.enabled}
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-gray-400">对比度</label>
                <span className="text-xs text-gray-500 font-mono">
                  {colorGrading.contrast.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.01"
                value={colorGrading.contrast}
                onChange={(e) => setColorGradingSetting('contrast', parseFloat(e.target.value))}
                className="w-full accent-purple-500"
                disabled={!colorGrading.enabled}
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-gray-400">饱和度</label>
                <span className="text-xs text-gray-500 font-mono">
                  {colorGrading.saturation.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="2"
                step="0.01"
                value={colorGrading.saturation}
                onChange={(e) => setColorGradingSetting('saturation', parseFloat(e.target.value))}
                className="w-full accent-purple-500"
                disabled={!colorGrading.enabled}
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-gray-400">曝光</label>
                <span className="text-xs text-gray-500 font-mono">
                  {colorGrading.exposure.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="-3"
                max="3"
                step="0.1"
                value={colorGrading.exposure}
                onChange={(e) => setColorGradingSetting('exposure', parseFloat(e.target.value))}
                className="w-full accent-purple-500"
                disabled={!colorGrading.enabled}
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-gray-400">Gamma</label>
                <span className="text-xs text-gray-500 font-mono">
                  {colorGrading.gamma.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="3"
                step="0.01"
                value={colorGrading.gamma}
                onChange={(e) => setColorGradingSetting('gamma', parseFloat(e.target.value))}
                className="w-full accent-purple-500"
                disabled={!colorGrading.enabled}
              />
            </div>

            <div className="pt-2 border-t border-gray-800">
              <label className="text-xs text-gray-400 mb-2 block">Gain (RGB)</label>
              <div className="space-y-2">
                {['R', 'G', 'B'].map((channel, idx) => (
                  <div key={channel} className="flex items-center gap-2">
                    <span
                      className={`text-xs w-4 font-mono ${
                        idx === 0
                          ? 'text-red-400'
                          : idx === 1
                          ? 'text-green-400'
                          : 'text-blue-400'
                      }`}
                    >
                      {channel}
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="2"
                      step="0.01"
                      value={colorGrading.gain[idx]}
                      onChange={(e) => {
                        const newGain = [...colorGrading.gain] as [number, number, number]
                        newGain[idx] = parseFloat(e.target.value)
                        setColorGradingSetting('gain', newGain)
                      }}
                      className="flex-1 accent-purple-500"
                      disabled={!colorGrading.enabled}
                    />
                    <span className="text-xs text-gray-500 font-mono w-10 text-right">
                      {colorGrading.gain[idx].toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-gray-800">
              <label className="text-xs text-gray-400 mb-2 block">Lift (RGB)</label>
              <div className="space-y-2">
                {['R', 'G', 'B'].map((channel, idx) => (
                  <div key={channel} className="flex items-center gap-2">
                    <span
                      className={`text-xs w-4 font-mono ${
                        idx === 0
                          ? 'text-red-400'
                          : idx === 1
                          ? 'text-green-400'
                          : 'text-blue-400'
                      }`}
                    >
                      {channel}
                    </span>
                    <input
                      type="range"
                      min="-0.5"
                      max="0.5"
                      step="0.01"
                      value={colorGrading.lift[idx]}
                      onChange={(e) => {
                        const newLift = [...colorGrading.lift] as [number, number, number]
                        newLift[idx] = parseFloat(e.target.value)
                        setColorGradingSetting('lift', newLift)
                      }}
                      className="flex-1 accent-purple-500"
                      disabled={!colorGrading.enabled}
                    />
                    <span className="text-xs text-gray-500 font-mono w-10 text-right">
                      {colorGrading.lift[idx].toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'lut' && (
          <div className="space-y-3">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".cube"
                multiple
                onChange={handleFileUpload}
                className="hidden"
                disabled={!colorGrading.enabled}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={!colorGrading.enabled}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:text-gray-500 text-white text-sm rounded transition-colors"
              >
                <Upload className="w-4 h-4" />
                导入 LUT 文件
              </button>
              <p className="text-xs text-gray-500 mt-1 text-center">
                支持 .cube 格式，最多叠加 3 个 LUT
              </p>
            </div>

            <div className="space-y-2">
              {colorGrading.luts.length === 0 ? (
                <div className="py-8 text-center text-gray-500 text-xs">
                  暂无 LUT
                  <br />
                  导入 .cube 文件开始使用
                </div>
              ) : (
                colorGrading.luts.map((lut, index) => (
                  <div
                    key={lut.id}
                    className={`p-2 rounded-lg border transition-colors ${
                      lut.enabled
                        ? 'bg-gray-800/50 border-gray-700'
                        : 'bg-gray-800/30 border-gray-800 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <button
                          onClick={() => toggleLUT(lut.id, !lut.enabled)}
                          className={`p-1 rounded transition-colors flex-shrink-0 ${
                            lut.enabled
                              ? 'text-purple-400 hover:bg-purple-900/30'
                              : 'text-gray-500 hover:bg-gray-700'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs text-white truncate">{lut.name}</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => moveLUT(lut.id, 'up')}
                          disabled={index === 0}
                          className="p-1 text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => moveLUT(lut.id, 'down')}
                          disabled={index === colorGrading.luts.length - 1}
                          className="p-1 text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => removeLUT(lut.id)}
                          className="p-1 text-gray-400 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={lut.intensity}
                        onChange={(e) => updateLUTIntensity(lut.id, parseFloat(e.target.value))}
                        className="flex-1 accent-purple-500"
                        disabled={!colorGrading.enabled || !lut.enabled}
                      />
                      <span className="text-xs text-gray-500 font-mono w-10 text-right">
                        {Math.round(lut.intensity * 100)}%
                      </span>
                    </div>

                    <div className="mt-1 text-xs text-gray-500">
                      大小: {lut.size}×{lut.size}×{lut.size}
                    </div>
                  </div>
                ))
              )}
            </div>

            {colorGrading.luts.length >= 3 && (
              <p className="text-xs text-yellow-500 text-center">
                最多支持 3 个 LUT 叠加
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

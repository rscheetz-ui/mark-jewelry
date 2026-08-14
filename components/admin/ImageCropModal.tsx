'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Cropper, { Area } from 'react-easy-crop'
import { CROP_ASPECT_OPTIONS, DEFAULT_CROP_ASPECT } from '@/lib/crop-aspect'
import { getCroppedImageBlob, getFullImageBlob } from '@/lib/crop-image'

type Props = {
  imageSrc: string
  title?: string
  confirmLabel?: string
  uploading?: boolean
  /** Hide ratio pills and lock the crop window to this ratio. */
  lockedAspect?: number
  defaultAspect?: number
  onCancel: () => void
  onConfirm: (blob: Blob) => void | Promise<void>
}

export default function ImageCropModal({
  imageSrc,
  title,
  confirmLabel = 'Crop & Upload',
  uploading = false,
  lockedAspect,
  defaultAspect = DEFAULT_CROP_ASPECT,
  onCancel,
  onConfirm,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [aspect, setAspect] = useState(lockedAspect ?? defaultAspect)
  const [cropSize, setCropSize] = useState<{ width: number; height: number } | undefined>()
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [busy, setBusy] = useState<'crop' | 'full' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const disabled = uploading || busy !== null

  const updateCropSize = useCallback(() => {
    const el = frameRef.current
    if (!el) return
    const maxW = el.clientWidth * 0.82
    const maxH = el.clientHeight * 0.82
    let width = maxW
    let height = width / aspect
    if (height > maxH) {
      height = maxH
      width = height * aspect
    }
    setCropSize({
      width: Math.max(80, Math.round(width)),
      height: Math.max(80, Math.round(height)),
    })
  }, [aspect])

  useEffect(() => {
    updateCropSize()
    const el = frameRef.current
    if (!el) return
    const observer = new ResizeObserver(updateCropSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [updateCropSize])

  useEffect(() => {
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setCroppedAreaPixels(null)
    setError(null)
  }, [imageSrc, aspect])

  const submit = async (kind: 'crop' | 'full') => {
    if (kind === 'crop' && !croppedAreaPixels) {
      setError('Drag the photo to frame it, then crop.')
      return
    }
    setBusy(kind)
    setError(null)
    try {
      const blob =
        kind === 'full'
          ? await getFullImageBlob(imageSrc)
          : await getCroppedImageBlob(imageSrc, croppedAreaPixels!)
      await onConfirm(blob)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare the image.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[110] bg-black/90 flex flex-col items-center justify-center p-4 sm:p-6">
      {title && (
        <h3 className="display-font text-xl text-white mb-3 text-center">{title}</h3>
      )}
      <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#14B8A6] mb-3 text-center">
        Drag the photo to frame it · pinch or zoom to crop tighter
      </p>
      <div
        ref={frameRef}
        className="relative w-full max-w-4xl h-[50vh] sm:h-[60vh] bg-[#0A0C10] border border-[#27272A] mb-4 overflow-hidden touch-none"
      >
        {cropSize ? (
          <Cropper
            key={String(aspect)}
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            minZoom={1}
            maxZoom={4}
            aspect={aspect}
            cropSize={cropSize}
            objectFit="cover"
            showGrid
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_area, pixels) => setCroppedAreaPixels(pixels)}
            style={{
              containerStyle: { cursor: 'grab' },
              cropAreaStyle: { border: '2px solid #00F2FE' },
            }}
          />
        ) : null}
      </div>

      {!lockedAspect && (
        <div className="flex flex-wrap justify-center gap-2 mb-3">
          {CROP_ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setAspect(opt.value)}
              disabled={disabled}
              className={`px-3 py-2 text-[10px] font-bold tracking-widest uppercase border ${
                aspect === opt.value
                  ? 'bg-[#14B8A6] text-black border-[#14B8A6]'
                  : 'bg-[#0A0C10] text-[#A1A1AA] border-[#27272A] hover:border-[#14B8A6] hover:text-white'
              } disabled:opacity-50`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      <label className="w-full max-w-4xl flex items-center gap-3 text-[10px] font-bold tracking-widest uppercase text-[#71717A] mb-4">
        Zoom
        <input
          type="range"
          min={1}
          max={4}
          step={0.05}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          disabled={disabled}
          className="w-full accent-[#B59A54]"
        />
      </label>

      {error && (
        <p className="mb-3 max-w-4xl text-sm text-red-300 text-center">{error}</p>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={disabled}
          className="px-6 py-3 bg-[#0A0C10] border border-[#27272A] text-white text-[10px] font-bold tracking-widest uppercase disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => submit('full')}
          disabled={disabled}
          className="px-6 py-3 border border-[#14B8A6] text-[#14B8A6] text-[10px] font-bold tracking-widest uppercase disabled:opacity-50"
        >
          {busy === 'full' ? 'Uploading…' : 'Full size'}
        </button>
        <button
          type="button"
          onClick={() => submit('crop')}
          disabled={disabled || !croppedAreaPixels}
          className="px-6 py-3 bg-[#B59A54] text-black text-[10px] font-bold tracking-widest uppercase disabled:opacity-50"
        >
          {busy === 'crop' ? 'Uploading…' : confirmLabel}
        </button>
      </div>
    </div>
  )
}

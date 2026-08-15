'use client'

import { useRef, useState } from 'react'
import ReactCrop, {
  centerCrop,
  makeAspectCrop,
  type Crop,
} from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'
import { CROP_ASPECT_OPTIONS } from '@/lib/crop-aspect'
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

function makeBox(width: number, height: number, aspect: number | undefined): Crop {
  if (aspect) {
    return centerCrop(
      makeAspectCrop({ unit: '%', width: 80 }, aspect, width, height),
      width,
      height
    )
  }
  return centerCrop({ unit: '%', x: 0, y: 0, width: 80, height: 80 }, width, height)
}

export default function ImageCropModal({
  imageSrc,
  title,
  confirmLabel = 'Crop & Upload',
  uploading = false,
  lockedAspect,
  defaultAspect,
  onCancel,
  onConfirm,
}: Props) {
  const imgRef = useRef<HTMLImageElement>(null)
  const [crop, setCrop] = useState<Crop>()
  const [aspect, setAspect] = useState<number | undefined>(lockedAspect ?? defaultAspect)
  const [busy, setBusy] = useState<'crop' | 'full' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const disabled = uploading || busy !== null
  const hasCrop = Boolean(crop && crop.width >= 1 && crop.height >= 1)

  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    setCrop(makeBox(img.width, img.height, aspect))
  }

  const applyAspect = (next: number | undefined) => {
    setAspect(next)
    const img = imgRef.current
    if (!img) return
    if (next == null && crop && crop.width >= 1) return
    setCrop(makeBox(img.width, img.height, next))
  }

  const submit = async (kind: 'crop' | 'full') => {
    if (kind === 'crop' && (!hasCrop || !crop)) {
      setError('Drag the corners of the box to set the crop.')
      return
    }
    setBusy(kind)
    setError(null)
    try {
      const blob =
        kind === 'full'
          ? await getFullImageBlob(imageSrc)
          : await getCroppedImageBlob(imageSrc, crop!)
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
      <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#14B8A6] mb-3 text-center px-2">
        Pull a cyan edge in or out to resize · drag inside the box to move it
      </p>
      <div className="image-crop-modal w-full max-w-4xl flex items-center justify-center bg-[#0A0C10] border border-[#27272A] mb-4 p-8 overflow-hidden max-h-[60vh] touch-none">
        <ReactCrop
          crop={crop}
          aspect={aspect}
          keepSelection
          ruleOfThirds
          minWidth={40}
          minHeight={40}
          disabled={disabled}
          onChange={(_pixel, percent) => setCrop(percent)}
          onDragStart={(e) => {
            if (e.cancelable) e.preventDefault()
          }}
          className="max-h-[55vh]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={imageSrc}
            alt=""
            onLoad={onImageLoad}
            className="max-h-[55vh] max-w-full"
          />
        </ReactCrop>
      </div>

      {!lockedAspect && (
        <div className="flex flex-wrap justify-center gap-2 mb-4">
          {CROP_ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => applyAspect(opt.value)}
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
          disabled={disabled || !hasCrop}
          className="px-6 py-3 bg-[#B59A54] text-black text-[10px] font-bold tracking-widest uppercase disabled:opacity-50"
        >
          {busy === 'crop' ? 'Uploading…' : confirmLabel}
        </button>
      </div>
    </div>
  )
}

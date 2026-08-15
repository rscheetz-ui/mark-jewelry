export type PixelCrop = {
  x: number
  y: number
  width: number
  height: number
  unit?: '%' | 'px'
}

/** Map a % or displayed-px crop onto the image's natural pixel grid. */
export function cropToNaturalPixels(
  image: HTMLImageElement,
  crop: PixelCrop
): PixelCrop {
  if (crop.unit === '%') {
    return {
      x: (crop.x / 100) * image.naturalWidth,
      y: (crop.y / 100) * image.naturalHeight,
      width: (crop.width / 100) * image.naturalWidth,
      height: (crop.height / 100) * image.naturalHeight,
    }
  }

  const scaleX = image.naturalWidth / image.width
  const scaleY = image.naturalHeight / image.height
  return {
    x: crop.x * scaleX,
    y: crop.y * scaleY,
    width: crop.width * scaleX,
    height: crop.height * scaleY,
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.addEventListener('load', () => resolve(image))
    image.addEventListener('error', (error) => reject(error))
    image.crossOrigin = 'anonymous'
    image.src = src
  })
}

/** Original file bytes — no crop, no re-encode. Works with blob: object URLs. */
export async function getFullImageBlob(imageSrc: string): Promise<Blob> {
  const response = await fetch(imageSrc)
  if (!response.ok) {
    throw new Error('Could not read the original image.')
  }
  const blob = await response.blob()
  if (!blob.size) {
    throw new Error('Original image was empty.')
  }
  return blob
}

/** Render a crop region into a JPEG Blob. Percent crops map to the image's natural size. */
export async function getCroppedImageBlob(
  imageSrc: string,
  pixelCrop: PixelCrop,
  mimeType: string = 'image/jpeg',
  quality = 0.92
): Promise<Blob> {
  const image = await loadImage(imageSrc)
  const region = cropToNaturalPixels(image, pixelCrop)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  if (!ctx) {
    throw new Error('Could not create canvas context for cropping.')
  }

  const width = Math.max(1, Math.round(region.width))
  const height = Math.max(1, Math.round(region.height))

  canvas.width = width
  canvas.height = height

  ctx.drawImage(
    image,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    width,
    height
  )

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas produced an empty image blob.'))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality
    )
  })
}

'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PencilButton, SortableList } from '@/components/admin/SortableList'
import { deleteCategory, deletePiece, reorderPieces, updateCategory } from '@/lib/actions'
import { createClient } from '@/lib/supabase/client'
import { SHOP_INVENTORY_BUCKET, uploadImageBlob } from '@/lib/upload-image'
import ImageCropModal from '@/components/admin/ImageCropModal'
import type { Category, ShopPiece } from '@/lib/types'

const supabase = createClient()

type Props = {
  category: Category
  pieces: ShopPiece[]
}

export default function CategoryEditor({ category: initial, pieces: initialPieces }: Props) {
  const router = useRouter()
  const [category, setCategory] = useState(initial)
  const [pieces, setPieces] = useState(initialPieces)
  const [title, setTitle] = useState(initial.title)
  const [shortName, setShortName] = useState(initial.short_name)
  const [description, setDescription] = useState(initial.description)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const flash = (msg: string, isError = false) => {
    if (isError) {
      setError(msg)
      setStatus(null)
    } else {
      setStatus(msg)
      setError(null)
    }
  }

  const saveMeta = () => {
    startTransition(async () => {
      const result = await updateCategory({
        id: category.id,
        title,
        short_name: shortName,
        description,
      })
      if (!result.ok) {
        flash(result.error, true)
        return
      }
      router.push(`/admin?saved=${encodeURIComponent('Category details saved.')}`)
    })
  }

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageSrc(URL.createObjectURL(file))
    e.target.value = ''
  }

  const closeCropper = () => {
    if (imageSrc) URL.revokeObjectURL(imageSrc)
    setImageSrc(null)
  }

  const uploadCover = async (blob: Blob) => {
    setUploading(true)
    try {
      const url = await uploadImageBlob(
        supabase,
        SHOP_INVENTORY_BUCKET,
        'categories',
        blob,
        `cover-${category.slug}-${Date.now()}`
      )
      const result = await updateCategory({ id: category.id, image_url: url })
      if (!result.ok) {
        flash(result.error, true)
        return
      }
      setCategory(result.data!)
      closeCropper()
      flash('Cover photo updated.')
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Upload failed.', true)
    } finally {
      setUploading(false)
    }
  }

  const available = pieces.filter((p) => !p.sold)
  const sold = pieces.filter((p) => p.sold)

  const persistAvailableOrder = (next: ShopPiece[]) => {
    setPieces([...next, ...sold])
    startTransition(async () => {
      const result = await reorderPieces(next.map((p) => p.id))
      if (!result.ok) flash(result.error, true)
      else flash('Available order saved.')
    })
  }

  const removePiece = (piece: ShopPiece) => {
    if (
      !confirm(
        `Delete "${piece.title}" from the vault? It leaves the shop. This does not mark it sold.`
      )
    ) {
      return
    }
    startTransition(async () => {
      const result = await deletePiece(piece.id)
      if (!result.ok) {
        flash(result.error, true)
        return
      }
      setPieces((prev) => prev.filter((p) => p.id !== piece.id))
      flash(`${piece.title} deleted from the vault.`)
    })
  }

  const removeCategory = () => {
    if (
      !confirm(
        `Delete the "${category.title}" category? This only works when no pieces are still filed under it.`
      )
    ) {
      return
    }
    startTransition(async () => {
      const result = await deleteCategory(category.id)
      if (!result.ok) {
        flash(result.error, true)
        return
      }
      router.push(`/admin?saved=${encodeURIComponent('Category deleted.')}`)
    })
  }

  const persistSoldOrder = (next: ShopPiece[]) => {
    setPieces([...available, ...next])
    startTransition(async () => {
      const result = await reorderPieces(next.map((p) => p.id))
      if (!result.ok) flash(result.error, true)
      else flash('Sold order saved.')
    })
  }

  return (
    <div className="min-h-screen bg-[#05070A] text-white font-sans">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&display=swap');
            .display-font { font-family: 'Oswald', sans-serif; text-transform: uppercase; letter-spacing: 0.05em; }
          `,
        }}
      />

      <div className="sticky top-0 z-40 bg-[#14B8A6] text-black px-6 py-3 flex flex-wrap justify-between gap-3">
        <p className="text-[11px] font-bold tracking-[0.2em] uppercase">
          Editing category · {category.title}
          {pending ? ' · Saving…' : ''}
        </p>
        <Link href="/admin" className="text-[10px] font-bold tracking-widest uppercase">
          ← Back to homepage editor
        </Link>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-12 space-y-12">
        {(error || status) && (
          <div
            className={`border p-4 text-sm ${
              error
                ? 'border-red-900/50 bg-red-950/30 text-red-300'
                : 'border-emerald-900/50 bg-emerald-950/30 text-emerald-300'
            }`}
          >
            {error || status}
          </div>
        )}

        <div>
          <p className="text-[#71717A] text-[10px] font-bold tracking-[0.3em] uppercase mb-2">
            The Vault · {category.slug}
          </p>
          <h1 className="text-5xl display-font mb-2">{category.title}</h1>
          <p className="text-[#A1A1AA] text-sm">
            Edit the cover photo visitors see on the homepage. Available pieces sit in the main
            grid; sold pieces drop to a thumbnail strip below — same idea as the homepage.
          </p>
        </div>

        {/* Cover + meta */}
        <div className="grid md:grid-cols-2 gap-8">
          <div className="bg-[#0A0C10] border border-[#27272A] p-6">
            <h2 className="display-font text-xl mb-4">Cover photo</h2>
            <div className="aspect-square bg-[#111419] border border-[#27272A] mb-4 overflow-hidden flex items-center justify-center">
              {category.image_url ? (
                <img src={category.image_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs text-white/20 display-font">
                  [{category.slug.toUpperCase()} IMAGE]
                </span>
              )}
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              id="cover-upload"
              className="hidden"
              onChange={onFile}
            />
            <button
              type="button"
              onClick={() => document.getElementById('cover-upload')?.click()}
              className="w-full py-3 border border-[#14B8A6] text-[#14B8A6] text-[10px] font-bold tracking-widest uppercase hover:bg-[#14B8A6] hover:text-black"
            >
              Edit cover photo
            </button>
          </div>

          <div className="bg-[#0A0C10] border border-[#27272A] p-6 space-y-4">
            <h2 className="display-font text-xl mb-2">Details</h2>
            <label className="block text-[10px] text-[#14B8A6] font-bold tracking-widest uppercase">
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-2 w-full bg-[#05070A] border border-[#27272A] p-3 text-white outline-none focus:border-[#B59A54]"
              />
            </label>
            <label className="block text-[10px] text-[#14B8A6] font-bold tracking-widest uppercase">
              Short name (shop filter)
              <input
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                className="mt-2 w-full bg-[#05070A] border border-[#27272A] p-3 text-white outline-none focus:border-[#B59A54]"
              />
            </label>
            <label className="block text-[10px] text-[#14B8A6] font-bold tracking-widest uppercase">
              Description
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-2 w-full bg-[#05070A] border border-[#27272A] p-3 text-white outline-none focus:border-[#B59A54] resize-none"
              />
            </label>
            <button
              type="button"
              onClick={saveMeta}
              className="w-full py-4 bg-[#B59A54] text-black display-font tracking-widest"
            >
              Save details
            </button>
            <button
              type="button"
              onClick={removeCategory}
              disabled={pending}
              className="w-full py-3 border border-[#27272A] text-[#A1A1AA] text-[10px] font-bold tracking-widest uppercase hover:border-red-500 hover:text-red-400 disabled:opacity-50"
            >
              Delete category
            </button>
          </div>
        </div>

        {/* Available pieces */}
        <div>
          <div className="flex items-end justify-between mb-8 border-b border-white/10 pb-4">
            <h2 className="text-3xl display-font">
              Available {category.short_name || category.title}
            </h2>
            <span className="text-[#71717A] text-xs font-bold tracking-widest uppercase">
              {available.length} for sale · drag to reorder · pencil to edit · delete to remove
            </span>
          </div>

          {available.length === 0 ? (
            <p className="text-[#71717A] text-sm py-12 text-center border border-dashed border-[#27272A]">
              No available pieces in this category
              {sold.length > 0 ? ' — sold ones are below.' : ' yet.'}
            </p>
          ) : (
            <SortableList
              items={available}
              onReorder={persistAvailableOrder}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
              renderItem={(piece, { isDragging, dragHandleProps }) => (
                <div
                  {...dragHandleProps}
                  className={`relative bg-[#0A0C10] border cursor-grab active:cursor-grabbing ${
                    isDragging
                      ? 'border-[#00F2FE] opacity-60'
                      : 'border-[#27272A] hover:border-[#14B8A6]'
                  }`}
                >
                  <PencilButton
                    href={`/admin/homepage/pieces/${piece.id}`}
                    label={`Edit ${piece.title}`}
                  />
                  <div className="aspect-[4/5] bg-[#111419] relative overflow-hidden flex items-center justify-center">
                    {piece.photos[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={piece.photos[0]}
                        alt={piece.title}
                        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                      />
                    ) : (
                      <span className="text-xs text-white/20 display-font">[No Photo]</span>
                    )}
                    <span className="absolute top-3 left-3 bg-black/70 text-[9px] tracking-widest uppercase px-2 py-1">
                      {piece.piece_type || 'Piece'}
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="display-font text-lg">{piece.title}</h3>
                    <p className="text-[#B59A54] text-sm mt-1">
                      {piece.inquire_for_price ? 'Inquire' : `$${piece.price.toFixed(2)}`}
                    </p>
                    <button
                      type="button"
                      draggable={false}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        e.preventDefault()
                        removePiece(piece)
                      }}
                      className="mt-3 text-[10px] font-bold tracking-widest uppercase text-[#71717A] hover:text-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            />
          )}
        </div>

        {/* Sold strip — same idea as homepage */}
        {sold.length > 0 && (
          <div>
            <div className="flex items-end justify-between mb-8 border-b border-white/10 pb-4">
              <div>
                <h2 className="text-3xl display-font">Sold in this category</h2>
                <p className="text-[#71717A] text-sm mt-2">
                  Drag thumbnails to reorder · pencil opens the piece editor
                </p>
              </div>
              <span className="text-[#71717A] text-xs font-bold tracking-widest uppercase">
                {sold.length} sold
              </span>
            </div>
            <SortableList
              items={sold}
              onReorder={persistSoldOrder}
              className="flex flex-wrap gap-4"
              itemClassName="shrink-0"
              renderItem={(piece, { isDragging, dragHandleProps }) => (
                <div
                  {...dragHandleProps}
                  className={`relative w-28 h-28 bg-[#111419] border cursor-grab active:cursor-grabbing overflow-hidden ${
                    isDragging
                      ? 'border-[#00F2FE] opacity-60'
                      : 'border-[#B59A54]/60 hover:border-[#B59A54]'
                  }`}
                >
                  <PencilButton
                    href={`/admin/homepage/pieces/${piece.id}`}
                    label={`Edit ${piece.title}`}
                  />
                  <button
                    type="button"
                    draggable={false}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      removePiece(piece)
                    }}
                    className="absolute top-1 left-1 z-20 bg-black/80 border border-[#27272A] text-[8px] font-bold uppercase tracking-wide text-[#A1A1AA] px-1.5 py-0.5 hover:border-red-500 hover:text-red-400"
                  >
                    Delete
                  </button>
                  {piece.photos[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={piece.photos[0]}
                      alt={piece.title}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-[8px] text-white/20 display-font pointer-events-none">
                      SOLD
                    </span>
                  )}
                  <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[8px] text-center py-1 tracking-widest uppercase text-[#B59A54] pointer-events-none">
                    Sold
                  </span>
                </div>
              )}
            />
          </div>
        )}
      </div>

      {imageSrc && (
        <ImageCropModal
          imageSrc={imageSrc}
          confirmLabel="Save cover"
          defaultAspect={1}
          uploading={uploading}
          onCancel={closeCropper}
          onConfirm={uploadCover}
        />
      )}
    </div>
  )
}

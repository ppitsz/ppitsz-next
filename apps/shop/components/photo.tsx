"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { MagnifyingGlassPlusIcon } from "@phosphor-icons/react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@ppitsz/ui/components/dialog"
import { cn } from "@ppitsz/ui/lib/utils"

/** How much bigger a tap on the large photo makes it. */
const ZOOM = 2.5

/**
 * A catalog photo. Tap it to see it big; tap the big one to zoom in where
 * you tapped, drag or scroll to look around, and tap again to zoom out.
 */
export function Photo({ url, name, className }: { url: string; name: string; className?: string }) {
  return (
    <Dialog>
      <DialogTrigger className={cn("relative block overflow-hidden rounded-xl bg-surface", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- served by /media, already sized */}
        <img src={url} alt="" className="aspect-square w-full object-cover" />
        <span aria-hidden className="absolute end-1.5 bottom-1.5 rounded-full bg-bg p-1 text-text">
          <MagnifyingGlassPlusIcon className="size-4" />
        </span>
        <span className="sr-only">See a larger photo of {name}</span>
      </DialogTrigger>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>Tap the photo to zoom in, and tap again to zoom out.</DialogDescription>
        </DialogHeader>
        <ZoomablePhoto url={url} name={name} />
      </DialogContent>
    </Dialog>
  )
}

/** Where the zoom centers, as a fraction of the photo, and the zoomed width in px. */
interface Zoom {
  x: number
  y: number
  width: number
}

function ZoomablePhoto({ url, name }: { url: string; name: string }) {
  const frame = useRef<HTMLDivElement>(null)
  const photo = useRef<HTMLImageElement>(null)
  const [zoom, setZoom] = useState<Zoom | null>(null)

  // Scroll so the tapped spot sits in the middle of the frame.
  useLayoutEffect(() => {
    const el = frame.current
    if (!el || !zoom) return
    el.scrollLeft = zoom.x * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = zoom.y * el.scrollHeight - el.clientHeight / 2
  }, [zoom])

  function toggle(event: React.MouseEvent) {
    if (zoom) return setZoom(null)
    const box = photo.current?.getBoundingClientRect()
    if (!box) return
    // A keyboard press has no pointer position: zoom into the middle.
    const keyboard = event.detail === 0
    const x = keyboard ? 0.5 : (event.clientX - box.left) / box.width
    const y = keyboard ? 0.5 : (event.clientY - box.top) / box.height
    setZoom({ x: clamp(x), y: clamp(y), width: box.width * ZOOM })
  }

  return (
    <div ref={frame} className="max-h-[70dvh] overflow-auto overscroll-contain rounded-xl bg-surface">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={zoom !== null}
        aria-label={zoom ? `Zoom out of ${name}` : `Zoom in on ${name}`}
        className={cn("mx-auto block", zoom ? "cursor-zoom-out" : "cursor-zoom-in")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- served by /media, already sized */}
        <img
          ref={photo}
          src={url}
          alt={`Photo of ${name}`}
          className={zoom ? "block max-h-none max-w-none" : "block max-h-[70dvh] max-w-full"}
          style={zoom ? { width: zoom.width } : undefined}
        />
      </button>
    </div>
  )
}

function clamp(n: number) {
  return Math.min(1, Math.max(0, n))
}

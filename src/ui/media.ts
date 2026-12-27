import type { Media } from '../engine/features'

export interface Attachment extends Media {
  url: string
}

export const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm'
export const MAX_MEDIA = 4

/** Reads size, duration and contrast locally. The file is never uploaded anywhere. */
export async function readFile(file: File): Promise<Attachment> {
  if (!ACCEPT.split(',').includes(file.type)) throw new Error(`Unsupported type: ${file.type}`)
  const url = URL.createObjectURL(file)
  try {
    return file.type.startsWith('video/') ? await readVideo(url) : await readImage(url, file.type === 'image/gif')
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

async function readImage(url: string, gif: boolean): Promise<Attachment> {
  const img = new Image()
  img.src = url
  await img.decode()
  const { naturalWidth: width, naturalHeight: height } = img
  return gif ? { kind: 'gif', url, width, height } : { kind: 'image', url, width, height, contrast: contrastOf(img) }
}

function contrastOf(img: HTMLImageElement): number {
  const side = 64
  const ctx = Object.assign(document.createElement('canvas'), { width: side, height: side }).getContext('2d', { willReadFrequently: true })
  if (!ctx) return 50
  ctx.fillStyle = '#fff' // transparent images sit on a light card
  ctx.fillRect(0, 0, side, side)
  ctx.drawImage(img, 0, 0, side, side)
  const { data } = ctx.getImageData(0, 0, side, side)
  let sum = 0
  let squares = 0
  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!
    sum += luma
    squares += luma * luma
  }
  const n = side * side
  return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2))
}

function readVideo(url: string): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => {
      const seconds = Number.isFinite(video.duration) ? video.duration : 6
      resolve({ kind: 'video', url, width: video.videoWidth, height: video.videoHeight, seconds })
    }
    video.onerror = () => reject(new Error('Video could not be read'))
    video.src = url
  })
}

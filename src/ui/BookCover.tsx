import { BookOpen } from 'lucide-react'
import type { StoredBook } from '../storage/db'
import { LocalImage } from './common'

export function BookCover({
  id,
  title,
  book,
  previewImage,
}: {
  id: string
  title: string
  book?: StoredBook
  previewImage?: string
}) {
  const cover = book?.manifest.cover
  const image = cover && book.images[cover]
  const motif =
    Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4
  return (
    <div className={`book-cover cover-${motif}`} aria-hidden="true">
      {image ? (
        <LocalImage blob={image} className="cover-image" />
      ) : (
        previewImage && (
          <img src={previewImage} className="cover-image" alt="" />
        )
      )}
      <div className="cover-type">
        <BookOpen size={19} strokeWidth={1.5} />
        <span>{title}</span>
      </div>
    </div>
  )
}

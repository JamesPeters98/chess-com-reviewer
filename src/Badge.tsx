import { BookOpen, Check, Star, ThumbsUp } from 'lucide-react'
import type { Quality } from './scoring.ts'

const symbols = {
  Brilliant: '!!',
  Great: '!',
  Best: <Star fill="currentColor" />,
  Excellent: <ThumbsUp fill="currentColor" />,
  Good: <Check strokeWidth={3.5} />,
  Book: <BookOpen strokeWidth={2.6} />,
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
}

export function Badge({ quality }: { quality: Quality }) {
  return <span className={'badge ' + quality} aria-label={quality} title={quality}>{symbols[quality]}</span>
}

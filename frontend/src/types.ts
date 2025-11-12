export type Column = {
  id: string
  name: string
  color?: string
}

export type KanbanConfig = {
  columns: Column[]
}

export type CardData = {
  title: string
  description?: string
  columnId: string
  order?: number
  tags?: string[]
  due?: string
  priority?: 'low' | 'medium' | 'high'
}

export type CommentData = {
  cardId: string
  content: string
  authorId?: string
  authorName?: string
}

export type RecordItem<T=any> = {
  id: string
  doc_id: string
  kind: string
  data: T
  created_at?: string
  updated_at?: string
}

export type ActivityData = {
  cardId: string
  type: 'created' | 'moved' | 'edited'
  at?: string
  from?: any
  to?: any
  fields?: string[]
}

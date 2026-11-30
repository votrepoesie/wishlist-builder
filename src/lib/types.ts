export type Priority = "love" | "like" | "nice"

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "love", label: "Really want" },
  { value: "like", label: "Would like" },
  { value: "nice", label: "Nice to have" },
]

export const PRIORITY_RANK: Record<Priority, number> = { love: 0, like: 1, nice: 2 }

export type Item = {
  id: string
  title: string
  url: string | null
  image_url: string | null
  image_bg: string | null
  price_text: string | null
  notes: string | null
  priority: Priority
}

export type OwnerItem = Item & { position: number }

export type PublicClaim = {
  id: string
  gifter_name: string
  purchased: boolean
}

export type PublicItem = Item & {
  archived: boolean
  claim: PublicClaim | null
}

export type PublicList = {
  id: string
  title: string
  note: string | null
  is_owner: boolean
  items: PublicItem[]
}

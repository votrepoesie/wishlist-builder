import { Heart } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { PRIORITIES, type Priority } from "@/lib/types"

export function PriorityBadge({ priority }: { priority: Priority }) {
  const label = PRIORITIES.find((p) => p.value === priority)?.label
  if (priority === "love") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Heart className="size-3 fill-current" />
        {label}
      </Badge>
    )
  }
  if (priority === "nice") {
    return <Badge variant="outline" className="text-muted-foreground">{label}</Badge>
  }
  return null
}

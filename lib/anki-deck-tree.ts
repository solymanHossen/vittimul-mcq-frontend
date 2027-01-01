import type { StudyDeckSummary } from "@/types/study-deck"

export interface DeckTreeNode {
  /** Full canonical path joined with "::", e.g. "বাংলা::বাংলা ব্যাকরণ::উপসর্গ" */
  path: string
  /** Leaf display segment, e.g. "উপসর্গ" */
  label: string
  depth: number
  /** Present when an actual DB StudyDeck matches this exact path */
  deck: StudyDeckSummary | null
  children: DeckTreeNode[]
  /** Rolled-up counts including descendants */
  newCount: number
  learningCount: number
  dueCount: number
  totalCards: number
}

export interface FlattenedDeckRow {
  node: DeckTreeNode
  hasChildren: boolean
  isExpanded: boolean
}

export function splitDeckPath(name: string): string[] {
  const parts = name
    .split("::")
    .map((p) => p.trim())
    .filter(Boolean)
  return parts.length > 0 ? parts : [name.trim() || "Untitled"]
}

export function normalizeDeckPath(name: string): string {
  return name
    .split("::")
    .map((p) => p.trim())
    .filter(Boolean)
    .join("::")
}

/**
 * Builds an Anki-style collapsible nested deck tree from flat StudyDeck rows
 * using the standard "::" path separator (zero schema migration required).
 */
export function buildDeckTree(decks: StudyDeckSummary[]): DeckTreeNode[] {
  const rootNodes: DeckTreeNode[] = []
  const nodeByPath = new Map<string, DeckTreeNode>()

  const sorted = [...decks].sort((a, b) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  )

  for (const deck of sorted) {
    const segments = splitDeckPath(deck.name)
    let parentChildren = rootNodes
    let currentPath = ""

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!
      currentPath = currentPath ? `${currentPath}::${seg}` : seg
      let node = nodeByPath.get(currentPath)
      if (!node) {
        node = {
          path: currentPath,
          label: seg,
          depth: i,
          deck: null,
          children: [],
          newCount: 0,
          learningCount: 0,
          dueCount: 0,
          totalCards: 0,
        }
        nodeByPath.set(currentPath, node)
        parentChildren.push(node)
      }
      if (i === segments.length - 1) {
        node.deck = deck
      }
      parentChildren = node.children
    }
  }

  const rollup = (node: DeckTreeNode) => {
    let n = node.deck?.newCount ?? 0
    let l = node.deck?.learningCount ?? 0
    let du = node.deck?.dueCount ?? 0
    let total = node.deck?.totalCards ?? 0

    for (const child of node.children) {
      rollup(child)
      n += child.newCount
      l += child.learningCount
      du += child.dueCount
      total += child.totalCards
    }

    node.newCount = n
    node.learningCount = l
    node.dueCount = du
    node.totalCards = total
  }

  for (const root of rootNodes) {
    rollup(root)
  }

  return rootNodes
}

export function flattenDeckTree(
  nodes: DeckTreeNode[],
  expandedPaths: ReadonlySet<string>
): FlattenedDeckRow[] {
  const out: FlattenedDeckRow[] = []
  const walk = (list: DeckTreeNode[]) => {
    for (const node of list) {
      const hasChildren = node.children.length > 0
      const isExpanded = hasChildren && expandedPaths.has(node.path)
      out.push({ node, hasChildren, isExpanded })
      if (isExpanded) {
        walk(node.children)
      }
    }
  }
  walk(nodes)
  return out
}

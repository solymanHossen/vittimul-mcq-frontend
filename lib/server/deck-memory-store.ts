import "server-only"
import { randomUUID } from "node:crypto"
import {
  FSRS_SCHEDULER_VERSION,
  previewFsrsIntervals,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import { getPlatformState, getUserProgressMap } from "@/lib/server/platform-store"
import { normalizeHexColor, DEFAULT_BRAND_COLOR } from "@/lib/brand-colors"
import { normalizeBrandIcon } from "@/lib/category-icons"
import type { FsrsRating, UserQuestionProgress } from "@/types/domain"
import type {
  DeckCardState,
  StudyDeckCardItem,
  StudyDeckSummary,
} from "@/types/study-deck"

export interface MemoryDeckRecord {
  id: string
  userId: string
  categoryId: string | null
  categoryName: string | null
  categoryCode: string | null
  name: string
  description: string
  accentColor: string
  iconKey: string
  createdAtMs: number
  updatedAtMs: number
}

export interface MemoryDeckCardRecord {
  id: string
  deckId: string
  userId: string
  questionId: string | null
  front: string | null
  back: string | null
  note: string | null
  repetitions: number
  intervalDays: number
  easeFactor: number
  stability: number
  difficulty: number
  mistakeCount: number
  nextReviewAtMs: number
  lastReviewedAtMs: number | null
  createdAtMs: number
  updatedAtMs: number
}

const g = globalThis as unknown as {
  __vittimulMemoryDecks?: MemoryDeckRecord[]
  __vittimulMemoryDeckCards?: MemoryDeckCardRecord[]
}

function getDeckStore() {
  if (!g.__vittimulMemoryDecks) g.__vittimulMemoryDecks = []
  if (!g.__vittimulMemoryDeckCards) g.__vittimulMemoryDeckCards = []
  return {
    decks: g.__vittimulMemoryDecks,
    cards: g.__vittimulMemoryDeckCards,
  }
}

export function resetMemoryDecks(): void {
  g.__vittimulMemoryDecks = []
  g.__vittimulMemoryDeckCards = []
}

export function classifyMemoryDeckCardState(
  c: MemoryDeckCardRecord,
  nowMs: number
): DeckCardState {
  const reviewed =
    c.lastReviewedAtMs !== null || c.repetitions > 0 || c.mistakeCount > 0
  if (!reviewed) return "NEW"
  if (c.mistakeCount > 0 && c.repetitions === 0) return "RELEARN"
  if (c.nextReviewAtMs <= nowMs) return "DUE"
  return "MASTERED"
}

export function getMemoryDeckIdsByQuestion(
  userId: string
): Map<string, string[]> {
  const { cards } = getDeckStore()
  const map = new Map<string, string[]>()
  for (const c of cards) {
    if (c.userId !== userId || !c.questionId) continue
    const list = map.get(c.questionId) ?? []
    list.push(c.deckId)
    map.set(c.questionId, list)
  }
  return map
}

export function hasMemoryActiveRankedExam(userId: string, nowMs: number) {
  const state = getPlatformState()
  const activeAttempts = state.attempts.filter(
    (a) =>
      a.userId === userId &&
      a.status === "IN_PROGRESS" &&
      a.expiresAtMs > nowMs
  )
  const hasActiveRankedOrLive = activeAttempts.some(
    (a) =>
      a.examType === "LIVE_MODEL_TEST" || a.examType === "FRIEND_CHALLENGE"
  )
  const lockedQuestionIds = new Set(
    activeAttempts.flatMap((a) =>
      (a.liveQuestions ?? []).map((q) => q.questionId)
    )
  )
  return { hasActiveRankedOrLive, lockedQuestionIds }
}

export function listMemoryDecks(
  userId: string,
  category?: string
): StudyDeckSummary[] {
  const { decks, cards } = getDeckStore()
  const nowMs = Date.now()
  const catUpper = (category ?? "").trim().toUpperCase()
  const hasCategory = Boolean(catUpper && catUpper !== "ALL")

  return decks
    .filter((d) => {
      if (d.userId !== userId) return false
      if (!hasCategory) return true
      return (
        d.categoryId === category ||
        (d.categoryCode ?? "").toUpperCase() === catUpper
      )
    })
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .map((d) => {
      const deckCards = cards.filter((c) => c.deckId === d.id)
      let newCount = 0
      let learningCount = 0
      let dueCount = 0
      for (const c of deckCards) {
        const s = classifyMemoryDeckCardState(c, nowMs)
        if (s === "NEW") newCount += 1
        else if (s === "RELEARN") learningCount += 1
        else if (s === "DUE") dueCount += 1
      }
      return {
        id: d.id,
        name: d.name,
        description: d.description,
        accentColor: d.accentColor,
        iconKey: d.iconKey,
        categoryId: d.categoryId,
        categoryName: d.categoryName,
        categoryCode: d.categoryCode,
        newCount,
        learningCount,
        dueCount,
        totalCards: deckCards.length,
        updatedAt: new Date(d.updatedAtMs).toISOString(),
      }
    })
}

export function getMemoryDeckMemberships(userId: string) {
  const { decks, cards } = getDeckStore()
  const userDecks = decks
    .filter((d) => d.userId === userId)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .map((d) => ({
      id: d.id,
      name: d.name,
      accentColor: d.accentColor,
      iconKey: d.iconKey,
      totalCards: cards.filter((c) => c.deckId === d.id).length,
    }))

  const memberships: Record<string, string[]> = {}
  for (const c of cards) {
    if (c.userId !== userId || !c.questionId) continue
    const list = memberships[c.questionId] ?? []
    list.push(c.deckId)
    memberships[c.questionId] = list
  }
  return { decks: userDecks, memberships }
}

export function createMemoryDeck(
  userId: string,
  input: {
    name: string
    description?: string
    categoryId?: string | null
    accentColor?: string
    iconKey?: string
  }
): { ok: true; deck: StudyDeckSummary } | { ok: false; code: string; status: number; message: string } {
  const { decks } = getDeckStore()
  const dup = decks.find((d) => d.userId === userId && d.name === input.name)
  if (dup) {
    return {
      ok: false,
      code: "DECK_NAME_EXISTS",
      status: 409,
      message: "You already have a deck with this name.",
    }
  }

  let resolvedCatId: string | null = null
  let resolvedCatName: string | null = null
  let resolvedCatCode: string | null = null
  if (input.categoryId) {
    const state = getPlatformState()
    const matchedExam = state.exams.find(
      (e) =>
        e.categoryId === input.categoryId ||
        e.targetTrack === input.categoryId
    )
    if (matchedExam) {
      resolvedCatId = input.categoryId
      resolvedCatName = matchedExam.targetTrack
      resolvedCatCode = matchedExam.targetTrack
    } else {
      return {
        ok: false,
        code: "INVALID_CATEGORY",
        status: 400,
        message: "Selected category does not exist.",
      }
    }
  }

  const nowMs = Date.now()
  const record: MemoryDeckRecord = {
    id: `deck_${randomUUID().slice(0, 10)}`,
    userId,
    categoryId: resolvedCatId,
    categoryName: resolvedCatName,
    categoryCode: resolvedCatCode,
    name: input.name,
    description: input.description ?? "",
    accentColor: normalizeHexColor(input.accentColor, DEFAULT_BRAND_COLOR),
    iconKey: normalizeBrandIcon(input.iconKey),
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  }
  decks.push(record)

  return {
    ok: true,
    deck: {
      id: record.id,
      name: record.name,
      description: record.description,
      accentColor: record.accentColor,
      iconKey: record.iconKey,
      categoryId: record.categoryId,
      categoryName: record.categoryName,
      categoryCode: record.categoryCode,
      newCount: 0,
      learningCount: 0,
      dueCount: 0,
      totalCards: 0,
      updatedAt: new Date(nowMs).toISOString(),
    },
  }
}

export function getMemoryDeckDetail(
  userId: string,
  deckId: string,
  options: { view: "cards" | "study"; q?: string; includeAllStudy?: boolean }
):
  | { ok: true; deck: StudyDeckSummary; cards: StudyDeckCardItem[] }
  | { ok: false; status: number; code: string; message: string } {
  const { decks, cards } = getDeckStore()
  const nowMs = Date.now()
  const deckRow = decks.find((d) => d.id === deckId && d.userId === userId)
  if (!deckRow) {
    return { ok: false, status: 404, code: "DECK_NOT_FOUND", message: "Deck not found." }
  }

  const { hasActiveRankedOrLive, lockedQuestionIds } =
    hasMemoryActiveRankedExam(userId, nowMs)

  const state = getPlatformState()
  const progressMap = getUserProgressMap(userId)
  const qById = new Map(state.questions.map((q) => [q.id, q]))
  const topicById = new Map(state.topics.map((t) => [t.id, t]))
  const subjectById = new Map(state.subjects.map((s) => [s.id, s]))

  const allUserDeckCards = cards.filter(
    (c) => c.deckId === deckRow.id && c.userId === userId
  )

  if (hasActiveRankedOrLive && allUserDeckCards.some((c) => c.questionId !== null)) {
    return {
      ok: false,
      status: 403,
      code: "LIVE_EXAM_IN_PROGRESS",
      message:
        "MCQ decks are paused while a live exam or friend challenge is in progress.",
    }
  }

  const deckCards = allUserDeckCards.filter(
    (c) => !c.questionId || !lockedQuestionIds.has(c.questionId)
  )

  let newCount = 0
  let learningCount = 0
  let dueCount = 0

  const mapped: StudyDeckCardItem[] = deckCards.map((c) => {
    const cardState = classifyMemoryDeckCardState(c, nowMs)
    if (cardState === "NEW") newCount += 1
    else if (cardState === "RELEARN") learningCount += 1
    else if (cardState === "DUE") dueCount += 1

    const q = c.questionId ? qById.get(c.questionId) : undefined
    const topic = q ? topicById.get(q.topicId) : undefined
    const subject = topic ? subjectById.get(topic.subjectId) : undefined
    const correctOpt = q?.options.find((o) => o.isCorrect)
    const isMcq = Boolean(q)

    const progressLike: UserQuestionProgress = {
      questionId: c.questionId ?? c.id,
      schedulerVersion: FSRS_SCHEDULER_VERSION,
      repetitions: c.repetitions,
      intervalDays: c.intervalDays,
      easeFactor: c.easeFactor,
      stability: c.stability,
      difficulty: c.difficulty,
      mistakeCount: c.mistakeCount,
      isBookmarked: c.questionId
        ? Boolean(progressMap[c.questionId]?.isBookmarked)
        : false,
      personalNote: c.note ?? "",
      nextReviewAtMs: c.nextReviewAtMs,
      lastReviewedAtMs: c.lastReviewedAtMs,
    }

    return {
      id: c.id,
      deckId: c.deckId,
      kind: isMcq ? "MCQ" : "CUSTOM",
      questionId: c.questionId,
      front: isMcq ? q!.statement : (c.front ?? ""),
      back: isMcq
        ? correctOpt
          ? `${correctOpt.optionKey} — ${correctOpt.label}`
          : ""
        : (c.back ?? ""),
      note: isMcq ? q!.explanation : (c.note ?? ""),
      repetitions: c.repetitions,
      intervalDays: c.intervalDays,
      mistakeCount: c.mistakeCount,
      nextReviewAtMs: c.nextReviewAtMs,
      lastReviewedAtMs: c.lastReviewedAtMs,
      cardState,
      intervalPreviews: previewFsrsIntervals(progressLike, nowMs),
      isBookmarked: progressLike.isBookmarked,
      question: q
        ? {
            id: q.id,
            topicId: q.topicId,
            topicName: topic?.name ?? "",
            subjectId: subject?.id ?? "",
            subjectName: subject?.name ?? "",
            statement: q.statement,
            explanation: q.explanation,
            difficulty: q.difficulty,
            examSourceNames: q.examSourceNames,
            options: q.options,
          }
        : null,
    }
  })

  let filtered = mapped
  if (options.view === "study") {
    const priority: Record<DeckCardState, number> = {
      RELEARN: 0,
      DUE: 1,
      NEW: 2,
      MASTERED: 3,
    }
    const ordered = [...mapped].sort((a, b) =>
      priority[a.cardState] !== priority[b.cardState]
        ? priority[a.cardState] - priority[b.cardState]
        : a.nextReviewAtMs - b.nextReviewAtMs
    )
    filtered = options.includeAllStudy
      ? ordered.slice(0, 30)
      : ordered.filter((c) => c.cardState !== "MASTERED").slice(0, 20)
  } else if (options.q) {
    const lower = options.q.toLowerCase()
    filtered = mapped.filter(
      (c) =>
        c.front.toLowerCase().includes(lower) ||
        c.back.toLowerCase().includes(lower) ||
        c.note.toLowerCase().includes(lower)
    )
  }

  return {
    ok: true,
    deck: {
      id: deckRow.id,
      name: deckRow.name,
      description: deckRow.description,
      accentColor: deckRow.accentColor,
      iconKey: deckRow.iconKey,
      categoryId: deckRow.categoryId,
      categoryName: deckRow.categoryName,
      categoryCode: deckRow.categoryCode,
      newCount,
      learningCount,
      dueCount,
      totalCards: deckCards.length,
      updatedAt: new Date(deckRow.updatedAtMs).toISOString(),
    },
    cards: filtered,
  }
}

export function updateMemoryDeck(
  userId: string,
  deckId: string,
  input: {
    name?: string
    description?: string
    categoryId?: string | null
    accentColor?: string
    iconKey?: string
  }
) {
  const { decks } = getDeckStore()
  const deck = decks.find((d) => d.id === deckId && d.userId === userId)
  if (!deck) {
    return {
      ok: false as const,
      status: 404,
      code: "DECK_NOT_FOUND",
      message: "Deck not found.",
    }
  }
  if (input.name && input.name !== deck.name) {
    const dup = decks.find((d) => d.userId === userId && d.name === input.name)
    if (dup) {
      return {
        ok: false as const,
        status: 409,
        code: "DECK_NAME_EXISTS",
        message: "You already have a deck with this name.",
      }
    }
    deck.name = input.name
  }
  if (input.description !== undefined) deck.description = input.description
  if (input.categoryId !== undefined) {
    deck.categoryId = input.categoryId
  }
  if (input.accentColor !== undefined) {
    deck.accentColor = normalizeHexColor(input.accentColor, DEFAULT_BRAND_COLOR)
  }
  if (input.iconKey !== undefined) {
    deck.iconKey = normalizeBrandIcon(input.iconKey)
  }
  deck.updatedAtMs = Date.now()
  return { ok: true as const, deck }
}

export function deleteMemoryDeck(userId: string, deckId: string): boolean {
  const store = getDeckStore()
  const idx = store.decks.findIndex(
    (d) => d.id === deckId && d.userId === userId
  )
  if (idx < 0) return false
  store.decks.splice(idx, 1)
  g.__vittimulMemoryDeckCards = store.cards.filter((c) => c.deckId !== deckId)
  return true
}

export function addMemoryDeckCard(
  userId: string,
  deckId: string,
  payload:
    | { mode: "MANUAL"; front: string; back: string; note?: string }
    | { mode: "QUESTION"; questionId: string; remove?: boolean }
    | {
        mode: "IMPORT"
        subjectId?: string
        topicId?: string
        categoryId?: string
        onlyMistakes?: boolean
        onlyFavorites?: boolean
        limit: number
      }
) {
  const { decks, cards } = getDeckStore()
  const deck = decks.find((d) => d.id === deckId && d.userId === userId)
  if (!deck) {
    return {
      ok: false as const,
      status: 404,
      code: "DECK_NOT_FOUND",
      message: "Deck not found.",
    }
  }

  const nowMs = Date.now()
  if (payload.mode === "MANUAL") {
    const card: MemoryDeckCardRecord = {
      id: `card_${randomUUID().slice(0, 10)}`,
      deckId: deck.id,
      userId,
      questionId: null,
      front: payload.front,
      back: payload.back,
      note: payload.note || null,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      stability: 0.4,
      difficulty: 5.0,
      mistakeCount: 0,
      nextReviewAtMs: nowMs,
      lastReviewedAtMs: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    }
    cards.push(card)
    deck.updatedAtMs = nowMs
    return {
      ok: true as const,
      status: 201,
      data: { card, addedCount: 1 },
      message: "Flashcard added.",
    }
  }

  const state = getPlatformState()

  if (payload.mode === "QUESTION") {
    if (payload.remove) {
      g.__vittimulMemoryDeckCards = cards.filter(
        (c) =>
          !(
            c.deckId === deck.id &&
            c.userId === userId &&
            c.questionId === payload.questionId
          )
      )
      return {
        ok: true as const,
        status: 200,
        data: { deckId: deck.id, questionId: payload.questionId, added: false },
        message: `Removed from ${deck.name}.`,
      }
    }

    const q = state.questions.find(
      (item) => item.id === payload.questionId && item.status === "PUBLISHED"
    )
    if (!q) {
      return {
        ok: false as const,
        status: 404,
        code: "QUESTION_NOT_FOUND",
        message: "Question not found.",
      }
    }

    const existing = cards.find(
      (c) => c.deckId === deck.id && c.questionId === q.id
    )
    if (existing) {
      return {
        ok: true as const,
        status: 201,
        data: { card: existing, deckId: deck.id, questionId: q.id, added: true },
        message: `Added to ${deck.name}.`,
      }
    }

    const card: MemoryDeckCardRecord = {
      id: `card_${randomUUID().slice(0, 10)}`,
      deckId: deck.id,
      userId,
      questionId: q.id,
      front: null,
      back: null,
      note: null,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      stability: 0.4,
      difficulty: 5.0,
      mistakeCount: 0,
      nextReviewAtMs: nowMs,
      lastReviewedAtMs: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    }
    cards.push(card)
    deck.updatedAtMs = nowMs
    return {
      ok: true as const,
      status: 201,
      data: { card, deckId: deck.id, questionId: q.id, added: true },
      message: `Added to ${deck.name}.`,
    }
  }

  // IMPORT mode
  const progressMap = getUserProgressMap(userId)
  const topicById = new Map(state.topics.map((t) => [t.id, t]))
  const existingQIds = new Set(
    cards.filter((c) => c.deckId === deck.id).map((c) => c.questionId)
  )

  const candidates = state.questions
    .filter((q) => {
      if (q.status !== "PUBLISHED" || existingQIds.has(q.id)) return false
      if (payload.topicId && q.topicId !== payload.topicId) return false
      if (payload.subjectId) {
        const t = topicById.get(q.topicId)
        if (!t || t.subjectId !== payload.subjectId) return false
      }
      if (payload.onlyFavorites && !progressMap[q.id]?.isBookmarked) return false
      if (payload.onlyMistakes && (progressMap[q.id]?.mistakeCount ?? 0) <= 0) {
        return false
      }
      return true
    })
    .slice(0, payload.limit)

  for (const q of candidates) {
    cards.push({
      id: `card_${randomUUID().slice(0, 10)}`,
      deckId: deck.id,
      userId,
      questionId: q.id,
      front: null,
      back: null,
      note: null,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      stability: 0.4,
      difficulty: 5.0,
      mistakeCount: 0,
      nextReviewAtMs: nowMs,
      lastReviewedAtMs: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    })
  }
  if (candidates.length > 0) deck.updatedAtMs = nowMs

  return {
    ok: true as const,
    status: candidates.length > 0 ? 201 : 200,
    data: { addedCount: candidates.length, deckId: deck.id },
    message:
      candidates.length > 0
        ? `Imported ${candidates.length} questions into ${deck.name}.`
        : "No new matching questions to import.",
  }
}

export function updateMemoryDeckCard(
  userId: string,
  deckId: string,
  cardId: string,
  input: {
    front?: string
    back?: string
    note?: string
    targetDeckId?: string
    rating?: FsrsRating
  }
) {
  const { decks, cards } = getDeckStore()
  const card = cards.find(
    (c) => c.id === cardId && c.deckId === deckId && c.userId === userId
  )
  if (!card) {
    return {
      ok: false as const,
      status: 404,
      code: "CARD_NOT_FOUND",
      message: "Card not found.",
    }
  }

  if (input.targetDeckId && input.targetDeckId !== deckId) {
    const targetDeck = decks.find(
      (d) => d.id === input.targetDeckId && d.userId === userId
    )
    if (!targetDeck) {
      return {
        ok: false as const,
        status: 404,
        code: "DECK_NOT_FOUND",
        message: "Target deck not found.",
      }
    }
    if (card.questionId) {
      const dup = cards.find(
        (c) => c.deckId === targetDeck.id && c.questionId === card.questionId
      )
      if (dup) {
        g.__vittimulMemoryDeckCards = cards.filter((c) => c.id !== card.id)
        return {
          ok: true as const,
          data: { moved: true, deduplicated: true, targetDeckId: targetDeck.id },
          message: `Already in ${targetDeck.name}; removed duplicate.`,
        }
      }
    }
    card.deckId = targetDeck.id
    card.updatedAtMs = Date.now()
    return {
      ok: true as const,
      data: { card, moved: true, targetDeckId: targetDeck.id },
      message: `Moved to ${targetDeck.name}.`,
    }
  }

  if (input.rating) {
    const now = Date.now()
    if (card.questionId) {
      const { hasActiveRankedOrLive } = hasMemoryActiveRankedExam(userId, now)
      if (hasActiveRankedOrLive) {
        return {
          ok: false as const,
          status: 403,
          code: "LIVE_EXAM_IN_PROGRESS",
          message:
            "MCQ review ratings are paused while a live exam is in progress.",
        }
      }
    }
    const current: UserQuestionProgress = {
      questionId: card.questionId ?? card.id,
      schedulerVersion: FSRS_SCHEDULER_VERSION,
      repetitions: card.repetitions,
      intervalDays: card.intervalDays,
      easeFactor: card.easeFactor,
      stability: card.stability,
      difficulty: card.difficulty,
      mistakeCount: card.mistakeCount,
      isBookmarked: false,
      personalNote: card.note ?? "",
      nextReviewAtMs: card.nextReviewAtMs,
      lastReviewedAtMs: card.lastReviewedAtMs,
    }
    const updated = scheduleFsrsReview(current, input.rating, now)
    card.repetitions = updated.repetitions
    card.intervalDays = updated.intervalDays
    card.easeFactor = updated.easeFactor
    card.stability = updated.stability
    card.difficulty = updated.difficulty
    card.mistakeCount = updated.mistakeCount
    card.nextReviewAtMs = updated.nextReviewAtMs
    card.lastReviewedAtMs = now
    card.updatedAtMs = now

    if (card.questionId) {
      const progressMap = getUserProgressMap(userId)
      const prevGlobal = progressMap[card.questionId]
      progressMap[card.questionId] = {
        ...updated,
        questionId: card.questionId,
        isBookmarked: prevGlobal?.isBookmarked ?? false,
        personalNote: prevGlobal?.personalNote ?? "",
      }
    }

    return {
      ok: true as const,
      data: { progress: updated },
      message: "Card review saved.",
    }
  }

  if (card.questionId !== null) {
    return {
      ok: false as const,
      status: 400,
      code: "IMMUTABLE_MCQ_CARD",
      message: "Platform MCQ text cannot be edited directly.",
    }
  }

  if (input.front !== undefined) card.front = input.front
  if (input.back !== undefined) card.back = input.back
  if (input.note !== undefined) card.note = input.note || null
  card.updatedAtMs = Date.now()

  return {
    ok: true as const,
    data: { card },
    message: "Flashcard updated.",
  }
}

export function deleteMemoryDeckCard(
  userId: string,
  deckId: string,
  cardId: string
): boolean {
  const { cards } = getDeckStore()
  const idx = cards.findIndex(
    (c) => c.id === cardId && c.deckId === deckId && c.userId === userId
  )
  if (idx < 0) return false
  cards.splice(idx, 1)
  return true
}

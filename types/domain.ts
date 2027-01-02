export type TargetTrack = "BCS" | "NTRCA" | "BANK" | "PRIMARY" | "GENERAL"
export type ContentStatus =
  | "DRAFT"
  | "IN_REVIEW"
  | "SCHEDULED"
  | "LIVE"
  | "PUBLISHED"
  | "REJECTED"
  | "ARCHIVED"
export type ExamArchiveAction = "ARCHIVED" | "RESTORED" | "AUTO_ARCHIVED"
export type ArchiveSortOption =
  | "newest"
  | "oldest"
  | "most_attempted"
  | "popular"
  | "highest_score"
export type ArchiveAttemptFilter = "ALL" | "ATTEMPTED" | "UNATTEMPTED"
export type ExamType =
  | "PRACTICE"
  | "LIVE_MODEL_TEST"
  | "FIX_IT_CUSTOM"
  | "FRIEND_CHALLENGE"
  | "MICRO_DRILL"
export type ExamVisibility = "PUBLIC" | "PRIVATE"
export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED"
export type ConfidenceLevel = "SURE" | "GUESSED"
export type ReportReason =
  | "WRONG_ANSWER"
  | "TYPO"
  | "OUTDATED_INFO"
  | "BROKEN_TIMESTAMP"
  | "UNCLEAR_EXPLANATION"
export type ReportStatus = "PENDING" | "RESOLVED" | "REJECTED"
export type ChallengeStatus = "OPEN" | "CLOSED" | "CANCELLED"
export type FsrsRating = 1 | 2 | 3 | 4 // 1=Again, 2=Hard, 3=Good, 4=Easy
export type OptionKey = "A" | "B" | "C" | "D"

export interface Subject {
  id: string
  name: string
  slug: string
  order: number
}

export interface Topic {
  id: string
  subjectId: string
  parentId?: string | null
  name: string
  slug: string
  description: string
  order: number
}

export interface TopicPrerequisite {
  topicId: string
  prerequisiteId: string
}

export interface VideoLesson {
  id: string
  youtubeVideoId: string
  title: string
  durationSec: number
  topicId: string | null
}

export interface StudyMaterialExamOption {
  id: string
  title: string
  type: ExamType
  categoryName: string
  categoryColor?: string | null
  subjectId: string | null
  subjectName: string | null
  videoLessonId: string | null
  requireVideoBeforeExam: boolean
  minVideoWatchPercent: number
  startsAtMs: number | null
  endsAtMs: number | null
}

export interface StudyMaterialVideoItem extends VideoLesson {
  subjectId: string | null
  subjectName: string | null
  topicName: string | null
  linkedExams: Array<{
    id: string
    title: string
    requireVideoBeforeExam: boolean
    minVideoWatchPercent: number
  }>
}

export interface StudyMaterialAttemptSummary {
  attemptCount: number
  inProgressCount: number
  bestScoreCenti: number | null
  lastAttemptAtMs: number | null
  lastAttemptId: string | null
  hasSealedResult: boolean
}

export interface StudyMaterialOverviewStats {
  totalCompletedAttempts: number
  uniqueExamsTaken: number
  videosWatched: number
  totalVideos: number
}

export interface UserVideoProgressSummary {
  videoLessonId: string
  watchedSec: number
  durationSec: number
  lastPositionSec: number
  maxReachedSec: number
  watchPercent: number
  completedAtMs: number | null
}

export interface ExamVideoGateInfo {
  examId: string
  examTitle: string
  durationMin: number
  supportsOmr?: boolean
  omrExtraMin?: number
  questionCount: number
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  hasActiveAttempt: boolean
  requireVideoBeforeExam: boolean
  minVideoWatchPercent: number
  videoLesson: VideoLesson | null
  progress: UserVideoProgressSummary | null
  canStartExam: boolean
}

export interface ConfusionGroup {
  id: string
  title: string
  comparisonNote: string
  questionIds: string[]
}

export interface QuestionOption {
  optionKey: OptionKey
  label: string
  explanation?: string
  isCorrect: boolean
  order: number
}

/** Anti-cheat DTO sent during IN_PROGRESS live exams (strips isCorrect & explanation). */
export interface PublicQuestionOption {
  optionKey: OptionKey
  label: string
  order: number
}

export interface QuestionRevision {
  id: string
  questionId: string
  version: number
  statement: string
  explanation: string
  options: QuestionOption[]
  createdAt: string
}

export interface Question {
  id: string
  topicId: string
  videoId?: string | null
  videoStartSec?: number | null
  videoEndSec?: number | null
  isVideoCheckpoint: boolean
  confusionGroupId?: string | null
  statement: string
  explanation: string
  difficulty: number
  contentHash: string
  status: ContentStatus
  latestVersion: number
  createdById: string
  reviewedById?: string | null
  examSourceNames: string[]
  options: QuestionOption[]
  revisions: QuestionRevision[]
  stats: {
    totalAttempts: number
    totalCorrect: number
    totalSkipped?: number
    optionCounts?: Partial<Record<OptionKey, number>>
    avgTimeSec: number
  }
}

export interface ExamCategory {
  id: string
  name: string
  slug: string
  code: string
  brandColor: string
  brandIcon: string
  description: string
  order: number
  isActive: boolean
  folderCount?: number
  examCount?: number
}

export interface ExamUserAttemptSummary {
  attemptCount: number
  inProgressAttemptId: string | null
  inProgressExpiresAtMs: number | null
  latestAttemptId: string | null
  latestSubmittedAtMs: number | null
  bestScoreCenti: number | null
  latestScoreCenti: number | null
  bestAccuracyPct: number | null
  totalCorrect: number | null
  totalWrong: number | null
  totalSkipped: number | null
  passedCutoff: boolean | null
  resultSealed: boolean
}

export interface Exam {
  id: string
  title: string
  slug?: string | null
  type: ExamType
  targetTrack: TargetTrack
  categoryId?: string | null
  categoryCode?: string
  categoryName?: string
  categoryColor?: string | null
  subjectId?: string | null
  subjectName?: string | null
  visibility: ExamVisibility
  ownerId?: string | null
  status: ContentStatus
  latestVersion: number
  durationMin: number
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  cutoffMarkCenti?: number | null
  syllabusSummary?: string | null
  supportsOmr?: boolean
  omrExtraMin?: number
  seasonTag?: string | null
  studyResourceCount?: number
  difficulty?: number
  archiveYear?: number | null
  archiveSession?: string | null
  archivedAtMs?: number | null
  archivedById?: string | null
  archiveReason?: string | null
  questionCount?: number
  totalAttempts?: number
  rankedAttempts?: number
  avgScoreCenti?: number
  topScoreCenti?: number
  bookmarkCount?: number
  hasSolutions?: boolean
  shuffleQuestions: boolean
  shuffleOptions: boolean
  startsAtMs?: number | null
  endsAtMs?: number | null
  videoLessonId?: string | null
  videoLesson?: VideoLesson | null
  videoWatchedPercent?: number | null
  studyMaterialVideoCount?: number
  requireVideoBeforeExam?: boolean
  minVideoWatchPercent?: number
  userAttempt?: ExamUserAttemptSummary | null
  questionIds: string[]
}

export interface ExamMeritEntry {
  rank: number
  userId: string
  name: string
  finalScoreCenti: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
  durationSec: number
  submittedAtMs: number | null
  isCurrentUser: boolean
}

export interface ExamMeritList {
  totalParticipants: number
  userRank: number | null
  percentile: number | null
  avgScoreCenti: number
  topScoreCenti: number
  cutoffMarkCenti?: number | null
  passedCount?: number
  userPassed?: boolean | null
  hypotheticalRank?: number | null
  isHypothetical?: boolean
  topScorers: ExamMeritEntry[]
}

export interface SubjectMarkSheetRow {
  subjectId: string
  subjectName: string
  totalQuestions: number
  correct: number
  wrong: number
  skipped: number
  marksCenti: number
  accuracyPct: number
}

export interface QuestionCrowdStats {
  totalRespondents: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
  correctPct: number
  wrongPct: number
  skippedPct: number
  optionCounts: Record<OptionKey, number>
}

export type ExamModeType = "IN_APP" | "OMR"
export type StudyResourceKind =
  | "PDF_LECTURE"
  | "SYLLABUS"
  | "OMR_SHEET"
  | "STUDY_NOTE"
export type KnowledgeEntryKind =
  | "DYNAMIC_INFO"
  | "CURRENT_AFFAIRS"
  | "ENCYCLOPEDIA"
  | "CORRECTION"

export interface StudyResourceDto {
  id: string
  title: string
  description: string | null
  kind: StudyResourceKind
  fileUrl: string | null
  contentMd: string | null
  pageCount: number
  isFree: boolean
  isLocked?: boolean
  categoryId: string | null
  categoryName: string | null
  subjectId: string | null
  subjectName: string | null
  topicId: string | null
  topicName: string | null
  examId: string | null
  examTitle: string | null
  order: number
  createdAtMs: number
}

export interface KnowledgeEntryDto {
  id: string
  kind: KnowledgeEntryKind
  title: string
  summary: string | null
  content: string
  categoryTag: string | null
  subjectId: string | null
  subjectName: string | null
  linkedQuestionId: string | null
  linkedExamId: string | null
  effectiveDateMs: number | null
  verifiedAtMs: number | null
  isPinned: boolean
  createdAtMs: number
}

export interface TodayAgendaSummary {
  dateIso: string
  totalLiveExams: number
  remainingLiveExams: number
  totalMarks: number
  totalDurationMin: number
  totalVideoClasses: number
}

export interface RoutineExamItem {
  id: string
  title: string
  type: ExamType
  status: ContentStatus
  scheduleStatus: "LIVE" | "UPCOMING" | "COMPLETED"
  dateIso: string
  startsAtMs: number | null
  endsAtMs: number | null
  durationMin: number
  totalMarks: number
  questionCount: number
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  categoryId: string | null
  categoryCode: string
  categoryName: string
  subjectId: string | null
  subjectName: string | null
  syllabusSummary: string | null
  seasonTag: string | null
  supportsOmr: boolean
  omrExtraMin: number
  studyMaterialCount: number
  hasVideo: boolean
  userAttempted: boolean
  userInProgress: boolean
}

export interface WrongUnansweredItem {
  questionId: string
  outcome: "WRONG" | "UNANSWERED" | "CORRECT"
  statement: string
  explanation: string
  options: Array<{ optionKey: OptionKey; label: string; isCorrect: boolean }>
  selectedOptionKey: OptionKey | null
  correctOptionKey: OptionKey
  subjectId: string
  subjectName: string
  topicId: string
  topicName: string
  examId: string
  examTitle: string
  examType: ExamType
  examSourceNames: string[]
  attemptedAtMs: number
  crowdStats: QuestionCrowdStats
}

export interface CentralResultItem {
  attemptId: string
  examId: string
  examTitle: string
  examType: ExamType
  categoryName: string
  submittedAtMs: number
  durationSec: number
  totalQuestions: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
  finalScoreCenti: number
  accuracyPct: number
  cutoffMarkCenti: number | null
  passed: boolean | null
  rank: number | null
  totalParticipants: number
  isHypothetical: boolean
  isArchivePractice: boolean
  examMode: ExamModeType
  subjectPreview: Array<{
    subjectName: string
    marksCenti: number
    correct: number
    wrong: number
  }>
}

export interface GlobalSearchResponse {
  query: string
  solutionsLocked?: boolean
  questions: Array<{
    id: string
    statement: string
    explanation: string
    subjectName: string
    topicName: string
    examSourceNames: string[]
    options: Array<{ optionKey: OptionKey; label: string; isCorrect: boolean }>
    crowdStats: QuestionCrowdStats
  }>
  exams: Array<{
    id: string
    title: string
    type: ExamType
    status: ContentStatus
    categoryName: string
    durationMin: number
    questionCount: number
  }>
  resources: StudyResourceDto[]
  knowledge: KnowledgeEntryDto[]
}

export interface SealedAttemptReceipt {
  id: string
  userId: string
  examId: string
  examTitle: string
  examType: ExamType
  status: AttemptStatus
  startedAtMs: number
  expiresAtMs: number
  submittedAtMs: number | null
  durationSec: number
  totalAnswered: number
  totalSkipped: number
  totalQuestions: number
  tabSwitchCount: number
}

export interface ArchivedExamUserState {
  attempted: boolean
  attemptCount: number
  bestScoreCenti: number | null
  lastAttemptedAtMs: number | null
  inProgressAttemptId: string | null
  isBookmarked: boolean
  isChecked?: boolean
}

export interface ArchivedExamItem {
  id: string
  title: string
  slug: string
  type: ExamType
  targetTrack: TargetTrack
  categoryId: string | null
  categoryCode: string
  categoryName: string
  categoryColor: string
  subjectId: string | null
  subjectName: string | null
  status: ContentStatus
  difficulty: number
  archiveYear: number | null
  archiveSession: string | null
  archivedAtMs: number
  archiveReason: string | null
  durationMin: number
  supportsOmr?: boolean
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  questionCount: number
  totalAttempts: number
  rankedAttempts: number
  avgScoreCenti: number
  topScoreCenti: number
  bookmarkCount: number
  hasSolutions: boolean
  startsAtMs: number | null
  endsAtMs: number | null
  userState: ArchivedExamUserState
}

export interface ArchiveFacets {
  categories: Array<{ code: string; name: string; count: number }>
  subjects: Array<{ id: string; name: string; count: number }>
  years: Array<{ year: number; count: number }>
  sessions: Array<{ session: string; count: number }>
  totalArchived: number
  attemptedByUser: number
  bookmarkedByUser: number
}

export interface ExamArchiveEventDto {
  id: string
  examId: string
  action: ExamArchiveAction
  fromStatus: ContentStatus
  toStatus: ContentStatus
  reason: string | null
  actorId: string | null
  actorName: string | null
  snapshotStats: Record<string, unknown> | null
  createdAtMs: number
}

export interface LiveAttemptQuestion {
  position: number
  questionId: string
  statement: string
  topicId: string
  difficulty: number
  examSourceNames: string[]
  optionOrder: PublicQuestionOption[]
  selectedOptionKey: OptionKey | null
  firstSelectedOptionKey: OptionKey | null
  eliminatedOptionKeys: OptionKey[]
  confidence: ConfidenceLevel
  timeSpentSec: number
  changedCount: number
}

export interface GradedAttemptQuestion {
  position: number
  questionId: string
  selectedOptionKey: OptionKey | null
  firstSelectedOptionKey: OptionKey | null
  correctOptionKey: OptionKey
  confidence: ConfidenceLevel
  isCorrect: boolean | null
  awardedMarksCenti: number
  secondThoughtDeltaCenti: number
  timeSpentSec: number
  changedCount: number
}

export interface ExamAttempt {
  id: string
  userId: string
  examId: string
  examTitle: string
  examType: ExamType
  examRevisionVersion: number
  challengeId?: string | null
  isRanked?: boolean
  isArchivePractice?: boolean
  examMode?: ExamModeType
  status: AttemptStatus
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  startedAtMs: number
  expiresAtMs: number
  submittedAtMs: number | null
  durationSec: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
  finalScoreCenti: number
  whatIfNoGuessScoreCenti: number
  secondThoughtLossCenti: number
  tabSwitchCount: number
  liveQuestions?: LiveAttemptQuestion[]
  gradedQuestions: GradedAttemptQuestion[]
}

export interface UserQuestionProgress {
  questionId: string
  schedulerVersion: string
  repetitions: number
  intervalDays: number
  easeFactor: number
  stability: number
  difficulty: number
  mistakeCount: number
  isBookmarked: boolean
  personalNote: string
  nextReviewAtMs: number
  lastReviewedAtMs?: number | null
}

export interface ReviewEvent {
  id: string
  userId: string
  eventKey: string
  questionId: string
  rating: FsrsRating
  schedulerVersion: string
  reviewedAtMs: number
  beforeIntervalDays: number
  afterIntervalDays: number
}

export interface TopicMastery {
  topicId: string
  topicName: string
  subjectName: string
  totalAnswered: number
  totalCorrect: number
  masteryScore: number
}

export interface FriendChallengeEntry {
  userId: string
  displayName: string
  finalScoreCenti: number
  durationSec: number
  submittedAtMs: number
}

export interface FriendChallenge {
  id: string
  hostId: string
  hostName: string
  examId: string
  examTitle: string
  examRevisionVersion: number
  inviteCode: string
  status: ChallengeStatus
  expiresAtMs: number
  createdAtMs: number
  participantIds: string[]
  entries: FriendChallengeEntry[]
}

export interface QuestionMnemonic {
  id: string
  questionId: string
  authorId: string
  authorName: string
  content: string
  upvotesCount: number
  voterIds: string[]
  status: ContentStatus
  createdAtMs: number
}

export interface QuestionReport {
  id: string
  questionId: string
  reportedById: string
  reportedByName: string
  resolvedById?: string | null
  reason: ReportReason
  details: string
  status: ReportStatus
  resolutionNote: string
  createdAtMs: number
  resolvedAtMs?: number | null
}

export interface QuestionBankPaper {
  id: string
  folderId: string
  examId?: string | null
  title: string
  subtitle: string
  unitCode: string
  year: string
  questionCount: number
  durationMin: number
  sourceTag: string
  subjectIds: string[]
  isPracticeExam?: boolean
}

export interface QuestionBankBreadcrumb {
  id: string
  name: string
  shortCode: string
  slug?: string
}

export interface QuestionBankFolder {
  id: string
  parentId?: string | null
  categoryId?: string | null
  categoryName?: string
  slug?: string
  name: string
  shortCode: string
  category: string
  subtitle: string
  path?: string
  depth?: number
  childFolderCount?: number
  paperCount: number
  totalQuestions: number
  papers: QuestionBankPaper[]
  children?: QuestionBankFolder[]
}

export interface QuestionBankFolderView {
  folder: QuestionBankFolder
  breadcrumbs: QuestionBankBreadcrumb[]
  childFolders: QuestionBankFolder[]
  papers: QuestionBankPaper[]
}

export interface BattleMatch {
  id: string
  userId: string
  userName: string
  opponentName: string
  opponentHandle: string
  subjectName: string
  topicName: string
  questionCount: number
  userScore: number
  opponentScore: number
  outcome: "WIN" | "LOSS" | "DRAW"
  xpEarned: number
  playedAtMs: number
}

export interface AiTutorMessage {
  id: string
  role: "user" | "assistant"
  content: string
  createdAtMs: number
  relatedTopic?: string
}

export interface AiTutorSession {
  id: string
  userId: string
  title: string
  messages: AiTutorMessage[]
  createdAtMs: number
  updatedAtMs: number
}

export interface CommunityComment {
  id: string
  authorId: string
  authorName: string
  content: string
  createdAtMs: number
}

export interface CommunityPost {
  id: string
  authorId: string
  authorName: string
  authorHandle: string
  authorBadge: string
  content: string
  tags: string[]
  likedBy: string[]
  likeCount?: number
  likedByMe?: boolean
  bookmarkedBy: string[]
  bookmarkedByMe?: boolean
  comments: CommunityComment[]
  createdAtMs: number
}

export interface StudyReel {
  id: string
  authorName: string
  subject: string
  title: string
  tip: string
  durationLabel: string
  views: number
  createdAtMs: number
}

export interface RisingStar {
  id: string
  name: string
  handle: string
  badge: string
  points: number
  track: string
}

export interface ChatMessage {
  id: string
  senderId: string
  senderName: string
  content: string
  createdAtMs: number
}

export interface ChatThread {
  id: string
  participantName: string
  participantHandle: string
  participantBadge: string
  online: boolean
  isGroup?: boolean
  lastMessagePreview: string
  unreadCount: number
  messages: ChatMessage[]
}

export interface LeaderboardEntry {
  userId: string
  name: string
  handle: string
  track: string
  points: number
  accuracy: number
  examsTaken: number
  battlesWon: number
  streakDays: number
}

export interface DailyOutputPoint {
  dayLabel: string
  dateIso: string
  questionsSolved: number
  accuracy: number
  minutesStudied: number
}

export type NotificationCategory = "EXAMS" | "STUDY" | "SOCIAL" | "SYSTEM"

export interface WorkspaceNotification {
  id: string
  type: string
  category: NotificationCategory
  title: string
  body: string
  href: string
  read: boolean
  readAtMs: number | null
  createdAtMs: number
}

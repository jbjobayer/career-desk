export type Language = 'en' | 'bn';
export type ThemeMode = 'light' | 'dark' | 'system';

/**
 * Marks whether a record belongs to preview sample data or user-created data.
 * Keeping this explicit makes future Supabase migration straightforward.
 */
export type DataOrigin = 'sample' | 'user';

export interface BaseRecord {
  id: string;
  origin: DataOrigin;
  createdAt: string;
  updatedAt: string;
}

export type JobStage =
  | 'not_applied'
  | 'in_progress'
  | 'applied'
  | 'waiting_exam'
  | 'exam_attended'
  | 'selected'
  | 'rejected';

export type JobCategory =
  | 'bcs'
  | 'government'
  | 'bank'
  | 'ntrca'
  | 'primary'
  | 'operator'
  | 'other';

export interface JobApplication extends BaseRecord {
  role: string;
  company: string;
  jobCategory: JobCategory;
  grade?: string;
  location: string;
  workType: 'remote' | 'hybrid' | 'onsite';
  stage: JobStage;
  appliedDate?: string;
  deadline?: string;
  salaryRange?: string;
  source: string;
  notes?: string;
}

export type TaskPriority = 'high' | 'medium' | 'low';

export type StudyTaskStatus = 'pending' | 'in_progress' | 'completed' | 'missed';

export type StudyRoutineType = 'daily' | 'weekly';

export interface StudyTask extends BaseRecord {
  title: string;
  subject: string;
  topic?: string;
  routineType: StudyRoutineType;
  dueDate: string;
  startTime?: string;
  endTime?: string;
  durationMinutes: number;
  priority: TaskPriority;
  status: StudyTaskStatus;
  completed: boolean;
  notes?: string;
}

export interface StudySettings {
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
  subjectTargets: Record<string, number>;
}

export interface TypingSession extends BaseRecord {
  language: Language;
  passageTitle: string;
  wpm: number;
  accuracy: number;
  durationSeconds: number;
  errors: number;
  date: string;
}

export interface ExamQuestion extends BaseRecord {
  subject: string;
  difficulty: 'easy' | 'medium' | 'hard';
  language: Language;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionSourceType = 'manual' | 'ai_text' | 'ai_pdf' | 'bulk_import';
export type QuestionStatus = 'draft' | 'published';

export interface ExamSubject {
  id: string;
  userId: string | null;
  name: string;
  description: string;
  isShared: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExamTopic {
  id: string;
  userId: string | null;
  subjectId: string;
  name: string;
  isShared: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface BankQuestion {
  id: string;
  userId: string | null;
  subjectId: string;
  topicId: string | null;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: QuestionDifficulty;
  source: string;
  examName: string;
  sourceType: QuestionSourceType;
  sourcePage: string;
  isShared: boolean;
  status: QuestionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DraftMCQ {
  tempId: string;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: QuestionDifficulty;
  source: string;
  examName: string;
  sourceType: QuestionSourceType;
  sourcePage: string;
  subjectId: string;
  topicId: string | null;
  errors?: string[];
  isDuplicate?: boolean;
  duplicateReason?: string;
}

export interface ExamConfig {
  title: string;
  subjectId: string;
  topicIds: string[];
  questionCount: number;
  durationMinutes: number;
  difficulty: QuestionDifficulty | 'all';
}

export interface ExamQuestionSnapshot {
  questionText: string;
  options: [string, string, string, string];
  explanation: string;
  subjectName: string;
  topicName: string;
  difficulty: QuestionDifficulty;
  source: string;
  examName: string;
}

export interface ExamAnswerRecord {
  id: string;
  userId: string;
  attemptId: string;
  questionId: string | null;
  questionSnapshot: ExamQuestionSnapshot;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  createdAt: string;
}

export interface ExamAttemptRecord {
  id: string;
  userId: string;
  examId: string | null;
  title: string;
  subjectId: string | null;
  subjectName: string;
  topicNames: string[];
  difficulty: QuestionDifficulty | 'all';
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score: number;
  percentage: number;
  durationSeconds: number;
  allowedMinutes: number;
  startedAt: string;
  submittedAt: string;
}

export interface NoteTopic {
  id: string;
  label: string;
  createdAt: string;
}

export type SupportedAttachmentMime =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

export type NoteType = 'text' | 'image' | 'pdf';

export interface NoteAttachment {
  id: string;
  userId: string;
  noteId: string;
  subjectId?: string | null;
  topicId: string;
  topicLabel: string;
  fileName: string;
  storagePath: string;
  fileType: SupportedAttachmentMime;
  fileSize: number;
  pageCount?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteSubjectItem {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteTopicItem {
  id: string;
  userId: string;
  subjectId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem extends BaseRecord {
  subjectId?: string | null;
  topicId?: string | null;
  noteType?: NoteType;
  title: string;
  category: string;
  content: string;
  contentHtml?: string;
  isFavorite?: boolean;
  pinned: boolean;
  topics?: NoteTopic[];
}

export type VaultCategory =
  | 'resume'
  | 'certificate'
  | 'identity'
  | 'transcript'
  | 'offer_letter'
  | 'other';

export interface VaultFolderItem {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultTopicItem {
  id: string;
  userId: string;
  folderId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultItem extends BaseRecord {
  folderId?: string | null;
  topicId?: string | null;
  itemType: NoteType;
  title: string;
  category: string;
  content: string;
  contentHtml?: string;
  isFavorite?: boolean;
  expiryDate?: string;
  topics?: NoteTopic[];
}

export interface VaultAttachment {
  id: string;
  userId: string;
  itemId: string;
  folderId?: string | null;
  topicId: string;
  topicLabel: string;
  fileName: string;
  storagePath: string;
  fileType: SupportedAttachmentMime;
  fileSize: number;
  pageCount?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface VaultDocument extends BaseRecord {
  name: string;
  category: VaultCategory;
  fileType: string;
  fileSize: string;
  issuedDate: string;
  expiryDate?: string;
  notes?: string;
}

export interface KnowledgeArticle extends BaseRecord {
  title: string;
  topic: string;
  summary: string;
  content: string;
  bookmarked: boolean;
  readMinutes: number;
}

export interface CalendarReminder extends BaseRecord {
  title: string;
  date: string;
  time: string;
  type: 'interview' | 'exam' | 'deadline' | 'study' | 'personal';
  completed: boolean;
  details?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  origin: DataOrigin;
}

export interface UserProfile {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  targetRole: string;
  experienceYears: string;
  bio: string;
  skills: string[];
  education: {
    id: string;
    degree: string;
    institution: string;
    period: string;
    grade: string;
  }[];
  experience: {
    id: string;
    role: string;
    company: string;
    period: string;
    summary: string;
  }[];
  avatarUrl: string;
  origin: DataOrigin;
}

export interface CareerWorkspaceData {
  jobs: JobApplication[];
  studyTasks: StudyTask[];
  typingSessions: TypingSession[];
  examQuestions: ExamQuestion[];
  notes: NoteItem[];
  vaultDocuments: VaultDocument[];
  knowledgeArticles: KnowledgeArticle[];
  reminders: CalendarReminder[];
  chatMessages: ChatMessage[];
  profile: UserProfile;
}

export type CircularCategory =
  | 'government'
  | 'bank'
  | 'private'
  | 'teacher'
  | 'university'
  | 'ngo'
  | 'defense'
  | 'other';

export type CircularVerificationStatus =
  | 'verified'
  | 'needs_review'
  | 'rejected'
  | 'published'
  | 'expired';

export type JobSourceSector = 'government' | 'private';
export type JobSourceType = 'api' | 'rss' | 'sitemap' | 'public_html';
export type JobSourcePriorityTier = 'priority_govt' | 'govt' | 'private';
export type JobScanStatus = 'idle' | 'running' | 'success' | 'partial' | 'blocked' | 'failed';

export type JobNotificationType =
  | 'new_government'
  | 'new_bank'
  | 'new_private'
  | 'deadline_soon'
  | 'revised_circular'
  | 'exam_date';

export interface JobSource {
  id: string;
  name: string;
  nameBn: string;
  sector: JobSourceSector;
  sourceGroup: string;
  categoryHint: CircularCategory;
  baseUrl: string;
  feedUrl: string;
  sourceType: JobSourceType;
  priorityTier: JobSourcePriorityTier;
  scanIntervalMinutes: number;
  adapterKey: string;
  respectRobotsTxt: boolean;
  isOfficialSource: boolean;
  isActive: boolean;
  lastScanAt: string | null;
  nextScanAt: string;
  lastStatus: JobScanStatus;
  lastError: string;
  consecutiveFailures: number;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface JobSourceScanLog {
  id: string;
  sourceId: string;
  startedAt: string;
  finishedAt: string | null;
  status: Exclude<JobScanStatus, 'idle'>;
  triggerType: 'scheduled' | 'manual' | 'edge_cron';
  itemsFound: number;
  newCirculars: number;
  duplicatesFound: number;
  revisedFound: number;
  httpStatus: number | null;
  robotsAllowed: boolean;
  errorMessage: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface CircularVerificationNotes {
  organization_verified?: boolean;
  post_vacancy_consistent?: boolean;
  deadline_valid?: boolean;
  pdf_webpage_mismatch?: boolean;
  is_already_expired?: boolean;
  duplicate_risk?: boolean;
  official_domain_verified?: boolean;
  issues?: string[];
  checked_at?: string;
}

export interface JobCircular {
  id: string;
  primarySourceId: string | null;
  sourceType: 'automatic' | 'manual';
  sector: JobSourceSector;
  category: CircularCategory;

  organizationName: string;
  postTitle: string;
  vacancyCount: string;
  jobType: string;
  educationalQualification: string;
  experienceRequirement: string;
  ageLimit: string;
  genderRequirement: string;
  salaryGrade: string;
  applicationStartDate: string | null;
  applicationStartText: string;
  applicationDeadline: string | null;
  applicationDeadlineText: string;
  applicationFee: string;
  applicationProcess: string;
  organizationAddress: string;
  circularFileUrl: string;
  circularFileStoragePath: string;
  circularFileType: 'pdf' | 'image' | 'html';
  officialCircularUrl: string;
  officialApplicationUrl: string;
  publishedDate: string | null;
  publishedDateText: string;

  circularNumber: string;
  organizationLogoUrl: string;
  division: string;
  district: string;
  educationLevel: string;
  salaryMin: number | null;
  salaryMax: number | null;
  examDate: string | null;
  examDateText: string;
  summary: string;

  confidenceScore: number;
  verificationStatus: CircularVerificationStatus;
  verificationNotes: CircularVerificationNotes;
  isOfficialVerified: boolean;
  isRevised: boolean;
  duplicateOfId: string | null;

  collectedAt: string;
  publishedAt: string | null;
  expiryCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobCircularSourceRef {
  id: string;
  circularId: string;
  sourceId: string | null;
  sourceName: string;
  referenceUrl: string;
  fileUrl: string;
  isPrimary: boolean;
  detectedAt: string;
}

export interface JobCircularExtractionLog {
  id: string;
  circularId: string | null;
  sourceId: string | null;
  sourceUrl: string;
  extractionMethod: 'html_ai' | 'pdf_text_ai' | 'pdf_ocr_ai' | 'image_ocr_ai' | 'rss_ai';
  aiModel: string;
  pagesProcessed: number;
  confidenceScore: number;
  verificationStatus: string;
  rawExcerpt: string;
  verificationChecks: Record<string, unknown>;
  errorMessage: string;
  createdAt: string;
}

export interface JobCircularUpdateHistoryItem {
  id: string;
  circularId: string;
  changeType:
    | 'revised_circular'
    | 'deadline_extended'
    | 'exam_date_updated'
    | 'admin_edited'
    | 'status_changed';
  changeSummary: string;
  previousSnapshot: Record<string, unknown>;
  newSnapshot: Record<string, unknown>;
  sourceUrl: string;
  createdAt: string;
}

export interface JobNotification {
  id: string;
  userId: string | null;
  circularId: string | null;
  notificationType: JobNotificationType;
  title: string;
  message: string;
  targetUrl: string;
  isRead: boolean;
  createdAt: string;
}

export interface JobNotificationPreferences {
  newGovernment: boolean;
  newBank: boolean;
  newPrivate: boolean;
  deadlineSoon: boolean;
  revisedCircular: boolean;
  examDate: boolean;
}


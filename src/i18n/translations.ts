import type {
  Language,
  JobStage,
  JobCategory,
  VaultCategory,
  TaskPriority,
} from '../types/career';
import type { ModuleId, NavGroupId } from '../types/navigation';

export interface Dictionary {
  appName: string;
  navGroups: Record<NavGroupId, string>;
  modules: Record<ModuleId, { label: string; title: string; subtitle: string }>;
  common: {
    search: string;
    add: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    close: string;
    all: string;
    filter: string;
    more: string;
    menu: string;
    collapseSidebar: string;
    expandSidebar: string;
    viewAll: string;
    sampleDataNote: string;
    sampleCircularDisclaimer: string;
    sampleLabel: string;
    sampleUnverifiedTag: string;
    userLabel: string;
    reset: string;
    clear: string;
    back: string;
    next: string;
    previous: string;
    today: string;
    completed: string;
    pending: string;
    noResults: string;
    noResultsDesc: string;
    lightMode: string;
    darkMode: string;
    systemMode: string;
    language: string;
    theme: string;
    actions: string;
    date: string;
    category: string;
    status: string;
    notes: string;
    title: string;
    minutesShort: string;
    hoursShort: string;
    bookmarks: string;
    saved: string;
    copied: string;
  };
  stages: Record<JobStage, string>;
  jobCategories: Record<JobCategory, string>;
  priorities: Record<TaskPriority, string>;
  vaultCategories: Record<VaultCategory, string>;
  workTypes: { remote: string; hybrid: string; onsite: string };
  reminderTypes: {
    interview: string;
    exam: string;
    deadline: string;
    study: string;
    personal: string;
  };
  dashboard: {
    welcome: string;
    overviewHint: string;
    metrics: {
      pendingApplications: string;
      upcomingDeadlines: string;
      upcomingExams: string;
      bestTypingSpeed: string;
    };
    upcomingDeadlinesTitle: string;
    todayRoutineTitle: string;
    upcomingExamsTitle: string;
    pendingApplicationsTitle: string;
    typingProgressTitle: string;
    recentNotesDocsTitle: string;
    recentNotesSub: string;
    recentDocsSub: string;
    avgAccuracy: string;
    bestBanglaWpm: string;
    bestEnglishWpm: string;
    sessionsLabel: string;
    quickModules: string;
    noDeadlines: string;
    noTasksToday: string;
    noExams: string;
    noPendingJobs: string;
    noNotesDocs: string;
    addFirstJob: string;
    addFirstTask: string;
    deadlineLabel: string;
    practiceTypingCta: string;
  };
  jobs: {
    addJob: string;
    editJob: string;
    role: string;
    company: string;
    jobCategory: string;
    grade: string;
    location: string;
    workType: string;
    stage: string;
    appliedDate: string;
    deadline: string;
    salaryRange: string;
    source: string;
    emptyTitle: string;
    emptyDesc: string;
    sortBy: string;
    sortDeadlineAsc: string;
    sortDeadlineDesc: string;
    sortNewest: string;
    loadingJobs: string;
    savingJob: string;
    deletingJob: string;
    retry: string;
    missingTableTitle: string;
    missingTableHint: string;
    deleteConfirmTitle: string;
    deleteConfirmDesc: string;
    createdSuccess: string;
    updatedSuccess: string;
    statusUpdatedSuccess: string;
    deletedSuccess: string;
    roleRequired: string;
    companyRequired: string;
    resetFilters: string;
    noDeadline: string;
  };
  planner: {
    addTask: string;
    editTask: string;
    subject: string;
    topic: string;
    routineType: string;
    dailyRoutine: string;
    weeklyRoutine: string;
    dueDate: string;
    startTime: string;
    duration: string;
    priority: string;
    status: string;
    statuses: {
      pending: string;
      in_progress: string;
      completed: string;
      missed: string;
    };
    completionRate: string;
    totalPlanned: string;
    completedTime: string;
    remainingTasks: string;
    dailyTargetTitle: string;
    dailyTargetLabel: string;
    saveTarget: string;
    savingTarget: string;
    targetSaved: string;
    todayProgressLabel: string;
    listView: string;
    calendarView: string;
    allSubjects: string;
    allRoutines: string;
    filterDate: string;
    resetFilters: string;
    loadingTasks: string;
    savingTask: string;
    deletingTask: string;
    retry: string;
    missingTableTitle: string;
    missingTableHint: string;
    deleteConfirmTitle: string;
    deleteConfirmDesc: string;
    createdSuccess: string;
    updatedSuccess: string;
    statusUpdatedSuccess: string;
    deletedSuccess: string;
    titleRequired: string;
    dateRequired: string;
    noTasksOnDay: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  typing: {
    wpm: string;
    accuracy: string;
    time: string;
    errors: string;
    startTyping: string;
    restart: string;
    finished: string;
    recentSessions: string;
    passageLabel: string;
    placeholder: string;
    savedToHistory: string;
    targetSpeed: string;
  };
  exams: {
    questionOf: string;
    checkAnswer: string;
    nextQuestion: string;
    explanation: string;
    correct: string;
    incorrect: string;
    scoreSummary: string;
    restartQuiz: string;
    difficulty: string;
    easy: string;
    medium: string;
    hard: string;
    practiceMode: string;
    emptyTitle: string;
  };
  notesModule: {
    newNote: string;
    untitled: string;
    pinNote: string;
    unpinNote: string;
    pinned: string;
    allNotes: string;
    contentPlaceholder: string;
    categoryPlaceholder: string;
    selectNote: string;
    selectNoteDesc: string;
  };
  vault: {
    addDocument: string;
    documentName: string;
    fileType: string;
    fileSize: string;
    issuedDate: string;
    expiryDate: string;
    previewNotice: string;
    emptyTitle: string;
    emptyDesc: string;
  };
  knowledge: {
    readTime: string;
    bookmark: string;
    bookmarked: string;
    allTopics: string;
    bookmarkedOnly: string;
    emptyTitle: string;
  };
  assistant: {
    previewBanner: string;
    inputPlaceholder: string;
    send: string;
    clearChat: string;
    suggestedPromptsTitle: string;
    suggestedPrompts: string[];
    you: string;
    assistantName: string;
  };
  progress: {
    weeklyStudyTitle: string;
    typingTrendTitle: string;
    applicationFunnelTitle: string;
    summaryTotalStudy: string;
    summaryAvgAccuracy: string;
    summaryApplications: string;
    summaryNotes: string;
    weekDays: string[];
  };
  calendar: {
    addReminder: string;
    reminderTitle: string;
    time: string;
    type: string;
    selectedDay: string;
    noRemindersOnDay: string;
    upcomingList: string;
    monthNames: string[];
    dayNamesShort: string[];
  };
  profile: {
    editProfile: string;
    saveProfile: string;
    personalInfo: string;
    fullName: string;
    headline: string;
    email: string;
    phone: string;
    location: string;
    targetRole: string;
    experienceYears: string;
    bio: string;
    skills: string;
    addSkillPlaceholder: string;
    education: string;
    experience: string;
    savedNotice: string;
  };
  settings: {
    appearanceTitle: string;
    appearanceDesc: string;
    languageTitle: string;
    languageDesc: string;
    dataTitle: string;
    dataDesc: string;
    sampleCountLabel: string;
    userCountLabel: string;
    resetSampleBtn: string;
    clearAllBtn: string;
    resetConfirm: string;
    clearConfirm: string;
    actionDone: string;
    backendTitle: string;
    backendDesc: string;
    storageEngineLabel: string;
    storageEngineValue: string;
    supabaseStatusLabel: string;
    supabaseStatusValue: string;
    adapterNote: string;
  };
}

export const TRANSLATIONS: Record<Language, Dictionary> = {
  bn: {
    appName: 'ক্যারিয়ার ডেস্ক',
    navGroups: {
      workspace: 'মূল কাজ',
      preparation: 'প্রস্তুতি',
      archive: 'নথি ও আর্কাইভ',
      account: 'অ্যাকাউন্ট',
    },
    modules: {
      dashboard: {
        label: 'ড্যাশবোর্ড',
        title: 'ড্যাশবোর্ড',
        subtitle: 'আসন্ন আবেদনের শেষ তারিখ, আজকের রুটিন, পরীক্ষা ও প্রস্তুতির সারসংক্ষেপ।',
      },
      jobs: {
        label: 'জব সেন্টার',
        title: 'জব সেন্টার',
        subtitle: 'সরকারি, বিসিএস, ব্যাংক, এনটিআরসিএ, প্রাথমিক শিক্ষক ও অফিস সহকারী চাকরির আবেদন ট্র্যাকার।',
      },
      planner: {
        label: 'স্টাডি প্ল্যানার',
        title: 'স্টাডি প্ল্যানার',
        subtitle: 'দৈনিক পড়ার রুটিন, বিষয়ভিত্তিক লক্ষ্য ও পরীক্ষার প্রস্তুতির সময় সাজান।',
      },
      typing: {
        label: 'টাইপিং ল্যাব',
        title: 'টাইপিং ল্যাব',
        subtitle: 'বাংলা ও ইংরেজি অনুচ্ছেদে ব্যবহারিক পরীক্ষার উপযোগী টাইপিং গতি ও নির্ভুলতা অনুশীলন।',
      },
      exams: {
        label: 'পরীক্ষা ও প্রশ্নব্যাংক',
        title: 'পরীক্ষা ও প্রশ্নব্যাংক',
        subtitle: 'বাংলা, ইংরেজি, গণিত, সাধারণ জ্ঞান ও কম্পিউটার বিষয়ে অনুশীলন ও ব্যাখ্যা।',
      },
      notes: {
        label: 'আমার নোটস',
        title: 'আমার নোটস',
        subtitle: 'পড়ার সারসংক্ষেপ, ভাইভা নোট ও গুরুত্বপূর্ণ তথ্য সংরক্ষণ করুন।',
      },
      vault: {
        label: 'আমার প্রয়োজনীয় তথ্য',
        title: 'আমার প্রয়োজনীয় তথ্য',
        subtitle: 'জাতীয় পরিচয়পত্র, সনদপত্র, সিভি, ছবি, PDF এবং প্রয়োজনীয় লেখা নিরাপদে সংরক্ষণ ও পড়ুন।',
      },
      knowledge: {
        label: 'নলেজ বেস',
        title: 'ব্যক্তিগত নলেজ বেস',
        subtitle: 'সরকারি আবেদন নিয়মাবলি, ভাইভা গাইড ও প্রস্তুতি কৌশল।',
      },
      assistant: {
        label: 'এআই অ্যাসিস্ট্যান্ট',
        title: 'এআই অ্যাসিস্ট্যান্ট',
        subtitle: 'প্রিভিউ মোডে পড়ার রুটিন, ভাইভা প্রস্তুতি ও আবেদন সহায়ক পরামর্শ।',
      },
      progress: {
        label: 'অগ্রগতির রিপোর্ট',
        title: 'অগ্রগতির রিপোর্ট',
        subtitle: 'সাপ্তাহিক পড়ার সময়, টাইপিং গতির উন্নতি ও আবেদনের অবস্থান দেখুন।',
      },
      calendar: {
        label: 'ক্যালেন্ডার ও রিমাইন্ডার',
        title: 'ক্যালেন্ডার ও রিমাইন্ডার',
        subtitle: 'আবেদনের শেষ তারিখ, পরীক্ষা ও ভাইভা সময়সূচি মনে রাখুন।',
      },
      tools: {
        label: 'টুলস হাব',
        title: 'টুলস হাব',
        subtitle: 'ডকুমেন্ট স্ক্যানার, ছবি, PDF, টেক্সট, OCR ও চাকরি-প্রস্তুতির ৯১টি কার্যকর টুলস।',
      },
      profile: {
        label: 'প্রোফাইল',
        title: 'প্রোফাইল',
        subtitle: 'ব্যক্তিগত তথ্য, লক্ষ্য পদ, দক্ষতা ও শিক্ষাগত যোগ্যতা হালনাগাদ রাখুন।',
      },
      settings: {
        label: 'সেটিংস',
        title: 'সেটিংস',
        subtitle: 'থিম, ভাষা, প্রিভিউ ডেটা ও ভবিষ্যৎ ব্যাকএন্ড সংযোগ সেটিংস।',
      },
    },
    common: {
      search: 'খুঁজুন...',
      add: 'যোগ করুন',
      save: 'সংরক্ষণ করুন',
      cancel: 'বাতিল',
      delete: 'মুছুন',
      edit: 'সম্পাদনা',
      close: 'বন্ধ করুন',
      all: 'সব',
      filter: 'ফিল্টার',
      more: 'আরও',
      menu: 'মেনু',
      collapseSidebar: 'সাইডবার ছোট করুন',
      expandSidebar: 'সাইডবার বড় করুন',
      viewAll: 'সব দেখুন',
      sampleDataNote: 'এখানে দেখানো নমুনা ডেটা শুধু UI প্রিভিউর জন্য। আপনার যোগ করা আসল তথ্য আলাদাভাবে সংরক্ষিত হয়।',
      sampleCircularDisclaimer:
        'গুরুত্বপূর্ণ দ্রষ্টব্য: নিচের নমুনা চাকরির বিজ্ঞপ্তি, তারিখ ও গ্রেডসমূহ কেবল ড্যাশবোর্ড প্রিভিউর জন্য তৈরি—এগুলো প্রকৃত বা যাচাইকৃত নিয়োগ বিজ্ঞপ্তি নয়। প্রকৃত আবেদনের আগে সংশ্লিষ্ট সরকারি বা অফিসিয়াল পোর্টাল থেকে তথ্য যাচাই করুন।',
      sampleLabel: 'নমুনা',
      sampleUnverifiedTag: 'নমুনা (প্রকৃত বিজ্ঞপ্তি নয়)',
      userLabel: 'আমার তথ্য',
      reset: 'রিসেট',
      clear: 'মুছে ফেলুন',
      back: 'পেছনে',
      next: 'পরবর্তী',
      previous: 'পূর্ববর্তী',
      today: 'আজ',
      completed: 'সম্পন্ন',
      pending: 'বাকি',
      noResults: 'কোনো ফলাফল পাওয়া যায়নি',
      noResultsDesc: 'খোঁজার শব্দ বা ফিল্টার পরিবর্তন করুন অথবা নতুন তথ্য যোগ করুন।',
      lightMode: 'লাইট',
      darkMode: 'ডার্ক',
      systemMode: 'সিস্টেম',
      language: 'ভাষা',
      theme: 'থিম',
      actions: 'পদক্ষেপ',
      date: 'তারিখ',
      category: 'বিভাগ',
      status: 'অবস্থা',
      notes: 'নোট',
      title: 'শিরোনাম',
      minutesShort: ' মি.',
      hoursShort: ' ঘণ্টা',
      bookmarks: 'বুকমার্ক',
      saved: 'সংরক্ষিত',
      copied: 'কপি হয়েছে',
    },
    stages: {
      not_applied: 'আবেদন করা হয়নি',
      in_progress: 'আবেদন চলছে',
      applied: 'আবেদন সম্পন্ন',
      waiting_exam: 'পরীক্ষার অপেক্ষায়',
      exam_attended: 'পরীক্ষায় অংশগ্রহণ',
      selected: 'নির্বাচিত',
      rejected: 'বাতিল',
    },
    jobCategories: {
      bcs: 'বিসিএস',
      government: 'সরকারি চাকরি',
      bank: 'ব্যাংক চাকরি',
      ntrca: 'এনটিআরসিএ',
      primary: 'প্রাথমিক শিক্ষক',
      operator: 'কম্পিউটার অপারেটর / অফিস সহকারী',
      other: 'অন্যান্য',
    },
    priorities: {
      high: 'জরুরি',
      medium: 'মাঝারি',
      low: 'সাধারণ',
    },
    vaultCategories: {
      resume: 'সিভি / বায়োডাটা',
      certificate: 'প্রশিক্ষণ ও সনদপত্র',
      identity: 'জাতীয় পরিচয়পত্র (NID)',
      transcript: 'মার্কশিট / ট্রান্সক্রিপ্ট',
      offer_letter: 'নিয়োগ / সুপারিশপত্র',
      other: 'অন্যান্য কাগজপত্র',
    },
    workTypes: {
      remote: 'রিমোট',
      hybrid: 'হাইব্রিড',
      onsite: 'কর্মস্থলে',
    },
    reminderTypes: {
      interview: 'ভাইভা / মৌখিক',
      exam: 'পরীক্ষা',
      deadline: 'আবেদনের শেষ তারিখ',
      study: 'পড়াশোনা',
      personal: 'ব্যক্তিগত',
    },
    dashboard: {
      welcome: 'স্বাগতম',
      overviewHint: 'আপনার আজকের প্রস্তুতি, আবেদনের সময়সীমা ও গুরুত্বপূর্ণ কাজের তালিকা।',
      metrics: {
        pendingApplications: 'চলমান ও বাকি আবেদন',
        upcomingDeadlines: 'আসন্ন সময়সীমা',
        upcomingExams: 'আসন্ন পরীক্ষা',
        bestTypingSpeed: 'সেরা টাইপিং গতি',
      },
      upcomingDeadlinesTitle: 'আসন্ন আবেদনের শেষ তারিখ',
      todayRoutineTitle: 'আজকের পড়ার রুটিন',
      upcomingExamsTitle: 'আসন্ন পরীক্ষাসমূহ',
      pendingApplicationsTitle: 'চলমান ও অপেক্ষমাণ আবেদন',
      typingProgressTitle: 'টাইপিং অনুশীলনের অগ্রগতি',
      recentNotesDocsTitle: 'সাম্প্রতিক নোট ও প্রয়োজনীয় তথ্য',
      recentNotesSub: 'সাম্প্রতিক নোট',
      recentDocsSub: 'আমার প্রয়োজনীয় তথ্য',
      avgAccuracy: 'গড় নির্ভুলতা',
      bestBanglaWpm: 'বাংলা সেরা',
      bestEnglishWpm: 'ইংরেজি সেরা',
      sessionsLabel: 'মোট সেশন',
      quickModules: 'সকল মডিউল',
      noDeadlines: 'কোনো আসন্ন আবেদনের শেষ তারিখ নেই।',
      noTasksToday: 'আজকের কোনো বাকি পড়ার কাজ নেই।',
      noExams: 'কোনো আসন্ন পরীক্ষা নির্ধারিত নেই।',
      noPendingJobs: 'কোনো চলমান আবেদন নেই।',
      noNotesDocs: 'এখনো কোনো নোট বা নথি যোগ করা হয়নি।',
      addFirstJob: 'আবেদন যোগ করুন',
      addFirstTask: 'রুটিন যোগ করুন',
      deadlineLabel: 'শেষ তারিখ',
      practiceTypingCta: 'অনুশীলন শুরু করুন',
    },
    jobs: {
      addJob: 'নতুন সার্কুলার যোগ করুন',
      editJob: 'সার্কুলার সম্পাদনা',
      role: 'পদের নাম',
      company: 'প্রতিষ্ঠান / দপ্তর',
      jobCategory: 'চাকরির খাত',
      grade: 'গ্রেড',
      location: 'কর্মস্থল / জেলা',
      workType: 'কাজের ধরন',
      stage: 'আবেদনের অবস্থা',
      appliedDate: 'আবেদনের তারিখ',
      deadline: 'আবেদনের শেষ তারিখ',
      salaryRange: 'বেতন স্কেল',
      source: 'উৎস / পোর্টাল',
      emptyTitle: 'এখনো কোনো চাকরির সার্কুলার নেই',
      emptyDesc: 'সময়সীমা ও আবেদনের অবস্থা ট্র্যাক করতে আপনার প্রথম চাকরির সার্কুলারটি যোগ করুন।',
      sortBy: 'সাজান',
      sortDeadlineAsc: 'শেষ তারিখ (নিকটতম আগে)',
      sortDeadlineDesc: 'শেষ তারিখ (দূরতম আগে)',
      sortNewest: 'সর্বশেষ যোগ করা',
      loadingJobs: 'Supabase থেকে চাকরির তথ্য লোড হচ্ছে...',
      savingJob: 'সংরক্ষণ হচ্ছে...',
      deletingJob: 'মুছে ফেলা হচ্ছে...',
      retry: 'আবার চেষ্টা করুন',
      missingTableTitle: 'job_applications টেবিল প্রস্তুত নয়',
      missingTableHint: 'Supabase Dashboard → SQL Editor-এ supabase/migrations/20261231000000_create_job_applications.sql ফাইলটি রান করে পুনরায় চেষ্টা করুন।',
      deleteConfirmTitle: 'সার্কুলার মুছে ফেলবেন?',
      deleteConfirmDesc: 'এই চাকরির তথ্য Supabase ডাটাবেস থেকে স্থায়ীভাবে মুছে যাবে।',
      createdSuccess: 'নতুন চাকরির সার্কুলার সফলভাবে সংরক্ষিত হয়েছে।',
      updatedSuccess: 'চাকরির তথ্য সফলভাবে হালনাগাদ হয়েছে।',
      statusUpdatedSuccess: 'আবেদনের অবস্থা আপডেট হয়েছে।',
      deletedSuccess: 'চাকরির সার্কুলারটি মুছে ফেলা হয়েছে।',
      roleRequired: 'পদের নাম লিখুন।',
      companyRequired: 'প্রতিষ্ঠান বা দপ্তরের নাম লিখুন।',
      resetFilters: 'ফিল্টার রিসেট করুন',
      noDeadline: 'তারিখ নির্ধারিত নয়',
    },
    planner: {
      addTask: 'পড়ার কাজ যোগ করুন',
      editTask: 'পড়ার কাজ সম্পাদনা',
      subject: 'বিষয়',
      topic: 'টপিক / অধ্যায়',
      routineType: 'রুটিনের ধরন',
      dailyRoutine: 'দৈনিক',
      weeklyRoutine: 'সাপ্তাহিক',
      dueDate: 'তারিখ',
      startTime: 'শুরুর সময়',
      duration: 'সময়কাল (মিনিট)',
      priority: 'অগ্রাধিকার',
      status: 'অবস্থা',
      statuses: {
        pending: 'Pending',
        in_progress: 'In Progress',
        completed: 'Completed',
        missed: 'Missed',
      },
      completionRate: 'সম্পন্ন হার',
      totalPlanned: 'মোট পরিকল্পনা',
      completedTime: 'সম্পন্ন সময়',
      remainingTasks: 'বাকি কাজ',
      dailyTargetTitle: 'দৈনিক Study Target',
      dailyTargetLabel: 'প্রতিদিনের লক্ষ্য (মিনিট)',
      saveTarget: 'লক্ষ্য সংরক্ষণ',
      savingTarget: 'সংরক্ষণ হচ্ছে...',
      targetSaved: 'দৈনিক Study Target সংরক্ষিত হয়েছে।',
      todayProgressLabel: 'আজকের অর্জন',
      listView: 'তালিকা',
      calendarView: 'ক্যালেন্ডার',
      allSubjects: 'সব বিষয়',
      allRoutines: 'সব রুটিন',
      filterDate: 'তারিখ অনুযায়ী ফিল্টার',
      resetFilters: 'ফিল্টার রিসেট',
      loadingTasks: 'Supabase থেকে স্টাডি রুটিন লোড হচ্ছে...',
      savingTask: 'সংরক্ষণ হচ্ছে...',
      deletingTask: 'মুছে ফেলা হচ্ছে...',
      retry: 'আবার চেষ্টা করুন',
      missingTableTitle: 'study_tasks / study_settings টেবিল প্রস্তুত নয়',
      missingTableHint: 'Supabase Dashboard → SQL Editor-এ supabase/migrations/20261231120000_create_study_planner.sql ফাইলটি রান করে পুনরায় চেষ্টা করুন।',
      deleteConfirmTitle: 'পড়ার কাজ মুছে ফেলবেন?',
      deleteConfirmDesc: 'এই পড়ার রুটিনটি Supabase ডাটাবেস থেকে স্থায়ীভাবে মুছে যাবে।',
      createdSuccess: 'নতুন পড়ার কাজ সফলভাবে সংরক্ষিত হয়েছে।',
      updatedSuccess: 'পড়ার কাজ সফলভাবে হালনাগাদ হয়েছে।',
      statusUpdatedSuccess: 'কাজের স্ট্যাটাস আপডেট হয়েছে।',
      deletedSuccess: 'পড়ার কাজটি মুছে ফেলা হয়েছে।',
      titleRequired: 'পড়ার কাজের শিরোনাম লিখুন।',
      dateRequired: 'তারিখ নির্বাচন করুন।',
      noTasksOnDay: 'এই তারিখে কোনো পড়ার কাজ নির্ধারিত নেই।',
      emptyTitle: 'আপনার স্টাডি রুটিন খালি',
      emptyDesc: 'নিয়মিত প্রস্তুতির জন্য দৈনিক বা সাপ্তাহিক পড়ার কাজ যোগ করুন।',
    },
    typing: {
      wpm: 'WPM',
      accuracy: 'নির্ভুলতা',
      time: 'সময়',
      errors: 'ভুল',
      startTyping: 'টাইমার শুরু করতে নিচে টাইপ করুন।',
      restart: 'আবার শুরু',
      finished: 'অনুশীলন সম্পন্ন',
      recentSessions: 'সাম্প্রতিক অনুশীলন',
      passageLabel: 'অনুশীলন অনুচ্ছেদ',
      placeholder: 'উপরের লেখাটি এখানে টাইপ করুন...',
      savedToHistory: 'আপনার লোকাল ইতিহাসে সংরক্ষিত হয়েছে।',
      targetSpeed: 'সরকারি পরীক্ষার লক্ষ্য: বাংলা ২৫ / ইংরেজি ৩০ WPM',
    },
    exams: {
      questionOf: 'প্রশ্ন',
      checkAnswer: 'উত্তর যাচাই করুন',
      nextQuestion: 'পরবর্তী প্রশ্ন',
      explanation: 'ব্যাখ্যা',
      correct: 'সঠিক উত্তর',
      incorrect: 'ব্যাখ্যা দেখে নিন',
      scoreSummary: 'মোট স্কোর',
      restartQuiz: 'আবার শুরু করুন',
      difficulty: 'স্তর',
      easy: 'সহজ',
      medium: 'মাঝারি',
      hard: 'কঠিন',
      practiceMode: 'অনুশীলন মোড',
      emptyTitle: 'এই ফিল্টারে কোনো প্রশ্ন নেই।',
    },
    notesModule: {
      newNote: 'নতুন নোট',
      untitled: 'শিরোনামহীন নোট',
      pinNote: 'পিন করুন',
      unpinNote: 'আনপিন করুন',
      pinned: 'পিন করা',
      allNotes: 'সব নোট',
      contentPlaceholder: 'এখানে আপনার নোট লিখুন...',
      categoryPlaceholder: 'বিভাগ (যেমন: বাংলা, গণিত, ভাইভা)',
      selectNote: 'দেখতে বা সম্পাদনা করতে একটি নোট বেছে নিন',
      selectNoteDesc: 'তালিকা থেকে একটি নোট নির্বাচন করুন অথবা নতুন নোট তৈরি করুন।',
    },
    vault: {
      addDocument: 'তথ্য যুক্ত করুন',
      documentName: 'শিরোনাম বা ফাইলের নাম',
      fileType: 'ধরন',
      fileSize: 'আকার',
      issuedDate: 'যুক্ত করার তারিখ',
      expiryDate: 'মেয়াদ শেষ',
      previewNotice: 'আপনার ব্যক্তিগত তথ্য, ছবি ও PDF নিরাপদে আপনার অ্যাকাউন্টে সংরক্ষিত থাকে।',
      emptyTitle: 'এখনো কোনো প্রয়োজনীয় তথ্য যুক্ত করা হয়নি',
      emptyDesc: 'উপরের "+ তথ্য যুক্ত করুন" বাটনে ক্লিক করে লেখা, ছবি অথবা PDF নিরাপদে সংরক্ষণ করুন।',
    },
    knowledge: {
      readTime: 'মিনিট পাঠ',
      bookmark: 'বুকমার্ক',
      bookmarked: 'বুকমার্ক করা',
      allTopics: 'সব বিষয়',
      bookmarkedOnly: 'বুকমার্ককৃত',
      emptyTitle: 'আপনার ফিল্টার অনুযায়ী কোনো গাইড নেই।',
    },
    assistant: {
      previewBanner: 'প্রিভিউ মোড — এখানে লোকাল টেমপ্লেট থেকে সহায়ক উত্তর দেখানো হচ্ছে। পরবর্তীতে নিরাপদ ব্যাকএন্ড API যুক্ত করা যাবে।',
      inputPlaceholder: 'বিসিএস, ব্যাংক, প্রাথমিক শিক্ষক বা টাইপিং প্রস্তুতি নিয়ে জিজ্ঞেস করুন...',
      send: 'পাঠান',
      clearChat: 'চ্যাট মুছুন',
      suggestedPromptsTitle: 'দ্রুত প্রশ্ন',
      suggestedPrompts: [
        'প্রাথমিক শিক্ষক ও সরকারি চাকরির দৈনিক পড়ার রুটিন দিন',
        'বিসিএস ও ব্যাংক প্রিলিমিনারির সংক্ষিপ্ত প্রস্তুতি পরিকল্পনা',
        'কম্পিউটার অপারেটর ব্যবহারিক ও টাইপিং পরীক্ষার নিয়মাবলি',
        'ভাইভা পরীক্ষার আগে করণীয় চেকলিস্ট',
      ],
      you: 'আপনি',
      assistantName: 'ক্যারিয়ার অ্যাসিস্ট্যান্ট',
    },
    progress: {
      weeklyStudyTitle: 'সাপ্তাহিক পড়ার সময়',
      typingTrendTitle: 'টাইপিং গতির ইতিহাস (WPM)',
      applicationFunnelTitle: 'আবেদনের ধাপসমূহ',
      summaryTotalStudy: 'পড়ার সময় (৭ দিন)',
      summaryAvgAccuracy: 'গড় টাইপিং নির্ভুলতা',
      summaryApplications: 'মোট আবেদন',
      summaryNotes: 'সংরক্ষিত নোট',
      weekDays: ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র'],
    },
    calendar: {
      addReminder: 'রিমাইন্ডার যোগ করুন',
      reminderTitle: 'রিমাইন্ডার শিরোনাম',
      time: 'সময়',
      type: 'ধরন',
      selectedDay: 'নির্বাচিত তারিখ',
      noRemindersOnDay: 'এই তারিখে কোনো রিমাইন্ডার নেই।',
      upcomingList: 'সকল আসন্ন রিমাইন্ডার ও তারিখ',
      monthNames: [
        'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
        'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
      ],
      dayNamesShort: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'],
    },
    profile: {
      editProfile: 'প্রোফাইল সম্পাদনা',
      saveProfile: 'প্রোফাইল সংরক্ষণ',
      personalInfo: 'ব্যক্তিগত তথ্য',
      fullName: 'পূর্ণ নাম',
      headline: 'পরিচিতি',
      email: 'ইমেইল ঠিকানা',
      phone: 'মোবাইল নম্বর',
      location: 'ঠিকানা / জেলা',
      targetRole: 'লক্ষ্য পদ / খাত',
      experienceYears: 'অভিজ্ঞতা',
      bio: 'সংক্ষিপ্ত বিবরণ',
      skills: 'মূল দক্ষতা',
      addSkillPlaceholder: 'দক্ষতা লিখে Enter চাপুন',
      education: 'শিক্ষাগত যোগ্যতা',
      experience: 'অভিজ্ঞতা',
      savedNotice: 'প্রোফাইল পরিবর্তন লোকালি সংরক্ষিত হয়েছে।',
    },
    settings: {
      appearanceTitle: 'চেহারা ও থিম',
      appearanceDesc: 'লাইট, ডার্ক অথবা ডিভাইসের সেটিং অনুযায়ী থিম বেছে নিন।',
      languageTitle: 'ভাষা',
      languageDesc: 'ইন্টারফেসের ভাষা বাংলা ও ইংরেজির মধ্যে পরিবর্তন করুন।',
      dataTitle: 'প্রিভিউ ও লোকাল ডেটা',
      dataDesc: 'নমুনা প্রিভিউ ডেটা ও আপনার তৈরি আসল ডেটা আলাদাভাবে রাখা হয়েছে।',
      sampleCountLabel: 'নমুনা রেকর্ড',
      userCountLabel: 'আপনার রেকর্ড',
      resetSampleBtn: 'নমুনা ডেটা ফিরিয়ে আনুন',
      clearAllBtn: 'নমুনা ডেটা মুছুন',
      resetConfirm: 'আপনার সংরক্ষিত তথ্যের সাথে নমুনা ডেটা পুনরায় যুক্ত হয়েছে।',
      clearConfirm: 'নমুনা প্রিভিউ ডেটা মুছে ফেলা হয়েছে। আপনার ব্যক্তিগত তথ্য অক্ষত রয়েছে।',
      actionDone: 'হালনাগাদ হয়েছে',
      backendTitle: 'ভবিষ্যৎ ব্যাকএন্ড সংযোগ',
      backendDesc: 'সহজে স্থানান্তরের জন্য ডেটা অ্যাডাপ্টার UI থেকে আলাদা রাখা হয়েছে।',
      storageEngineLabel: 'বর্তমান অ্যাডাপ্টার',
      storageEngineValue: 'ব্রাউজার localStorage (প্রিভিউ মোড)',
      supabaseStatusLabel: 'Supabase সংযোগ',
      supabaseStatusValue: 'এখনো যুক্ত নয় (কাঠামো প্রস্তুত)',
      adapterNote: 'ভবিষ্যতে Supabase যুক্ত করতে চাইলে src/services/storageAdapter.ts ফাইলে নতুন অ্যাডাপ্টার যোগ করলেই সব মডিউল কাজ করবে।',
    },
  },
  en: {
    appName: 'Career Desk',
    navGroups: {
      workspace: 'Workspace',
      preparation: 'Preparation',
      archive: 'Archive',
      account: 'Account',
    },
    modules: {
      dashboard: {
        label: 'Dashboard',
        title: 'Dashboard',
        subtitle: 'Upcoming deadlines, today’s study routine, exams, and preparation overview.',
      },
      jobs: {
        label: 'Job Center',
        title: 'Job Center',
        subtitle: 'Track Govt, BCS, Bank, NTRCA, Primary Teacher, and Computer Operator applications.',
      },
      planner: {
        label: 'Study Planner',
        title: 'Study Planner',
        subtitle: 'Organize daily study targets, subjects, and exam preparation hours.',
      },
      typing: {
        label: 'Typing Lab',
        title: 'Typing Lab',
        subtitle: 'Practice Bengali and English typing speed for practical recruitment tests.',
      },
      exams: {
        label: 'Exam & Question Bank',
        title: 'Exam & Question Bank',
        subtitle: 'Practice Bangla, English, Math, GK, and Computer ICT questions.',
      },
      notes: {
        label: 'My Notes',
        title: 'My Notes',
        subtitle: 'Keep study summaries, viva notes, and quick references.',
      },
      vault: {
        label: 'My Important Info',
        title: 'My Important Info',
        subtitle: 'Securely store and read NID, certificates, CVs, images, PDFs, and essential records.',
      },
      knowledge: {
        label: 'Knowledge Base',
        title: 'Personal Knowledge Base',
        subtitle: 'Application checklists, viva guides, and study routines.',
      },
      assistant: {
        label: 'AI Assistant',
        title: 'AI Assistant',
        subtitle: 'Draft study plans and viva checklists in local preview mode.',
      },
      progress: {
        label: 'Progress Report',
        title: 'Progress Report',
        subtitle: 'Review weekly study hours, typing trends, and application pipeline.',
      },
      calendar: {
        label: 'Calendar & Reminders',
        title: 'Calendar & Reminders',
        subtitle: 'Manage application deadlines, exams, and viva dates.',
      },
      tools: {
        label: 'Tools Hub',
        title: 'Tools Hub',
        subtitle: '91 utilities across document scanning, images, PDF, text, OCR, and career calculators.',
      },
      profile: {
        label: 'Profile',
        title: 'Profile',
        subtitle: 'Maintain your target sectors, skills, and academic profile.',
      },
      settings: {
        label: 'Settings',
        title: 'Settings',
        subtitle: 'Adjust appearance, language, preview data, and backend readiness.',
      },
    },
    common: {
      search: 'Search...',
      add: 'Add',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      all: 'All',
      filter: 'Filter',
      more: 'More',
      menu: 'Menu',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      viewAll: 'View all',
      sampleDataNote: 'Sample preview records are shown locally. Real records you add are stored separately.',
      sampleCircularDisclaimer:
        'Notice: Sample job circulars, dates, and pay grades shown below are strictly for UI preview and are NOT real or verified recruitment announcements. Always verify against official portals before applying.',
      sampleLabel: 'Sample',
      sampleUnverifiedTag: 'Sample (not verified)',
      userLabel: 'My record',
      reset: 'Reset',
      clear: 'Clear',
      back: 'Back',
      next: 'Next',
      previous: 'Previous',
      today: 'Today',
      completed: 'Completed',
      pending: 'Pending',
      noResults: 'No matching items',
      noResultsDesc: 'Try adjusting your search or filter, or add a new record.',
      lightMode: 'Light',
      darkMode: 'Dark',
      systemMode: 'System',
      language: 'Language',
      theme: 'Theme',
      actions: 'Actions',
      date: 'Date',
      category: 'Category',
      status: 'Status',
      notes: 'Notes',
      title: 'Title',
      minutesShort: 'm',
      hoursShort: 'h',
      bookmarks: 'Bookmarks',
      saved: 'Saved',
      copied: 'Copied',
    },
    stages: {
      not_applied: 'Not applied',
      in_progress: 'In progress',
      applied: 'Applied',
      waiting_exam: 'Waiting for exam',
      exam_attended: 'Attended exam',
      selected: 'Selected',
      rejected: 'Cancelled',
    },
    jobCategories: {
      bcs: 'BCS',
      government: 'Government',
      bank: 'Bank',
      ntrca: 'NTRCA',
      primary: 'Primary Teacher',
      operator: 'Computer Operator / Office Asst.',
      other: 'Other',
    },
    priorities: {
      high: 'High',
      medium: 'Medium',
      low: 'Low',
    },
    vaultCategories: {
      resume: 'CV / Biodata',
      certificate: 'Certificates',
      identity: 'NID Document',
      transcript: 'Transcript / Marksheet',
      offer_letter: 'Appointment / Recommendation',
      other: 'Other Papers',
    },
    workTypes: {
      remote: 'Remote',
      hybrid: 'Hybrid',
      onsite: 'On-site',
    },
    reminderTypes: {
      interview: 'Viva / Oral',
      exam: 'Exam',
      deadline: 'Application Deadline',
      study: 'Study',
      personal: 'Personal',
    },
    dashboard: {
      welcome: 'Welcome',
      overviewHint: 'Your upcoming deadlines, daily study routine, exams, and applications.',
      metrics: {
        pendingApplications: 'Active & pending apps',
        upcomingDeadlines: 'Upcoming deadlines',
        upcomingExams: 'Upcoming exams',
        bestTypingSpeed: 'Best typing speed',
      },
      upcomingDeadlinesTitle: 'Upcoming application deadlines',
      todayRoutineTitle: 'Today’s study routine',
      upcomingExamsTitle: 'Upcoming exams',
      pendingApplicationsTitle: 'Pending & active applications',
      typingProgressTitle: 'Typing practice progress',
      recentNotesDocsTitle: 'Recent notes & important info',
      recentNotesSub: 'Recent notes',
      recentDocsSub: 'My Important Info',
      avgAccuracy: 'Avg accuracy',
      bestBanglaWpm: 'Bangla best',
      bestEnglishWpm: 'English best',
      sessionsLabel: 'Sessions',
      quickModules: 'All modules',
      noDeadlines: 'No upcoming application deadlines.',
      noTasksToday: 'No pending study tasks for today.',
      noExams: 'No upcoming exams scheduled.',
      noPendingJobs: 'No active or pending applications.',
      noNotesDocs: 'No notes or documents added yet.',
      addFirstJob: 'Add application',
      addFirstTask: 'Add study task',
      deadlineLabel: 'Deadline',
      practiceTypingCta: 'Start practice',
    },
    jobs: {
      addJob: 'Add circular',
      editJob: 'Edit circular',
      role: 'Post / Role',
      company: 'Organization / Office',
      jobCategory: 'Sector',
      grade: 'Grade',
      location: 'Location / District',
      workType: 'Work type',
      stage: 'Application status',
      appliedDate: 'Applied date',
      deadline: 'Application deadline',
      salaryRange: 'Pay scale',
      source: 'Source / Portal',
      emptyTitle: 'No job circulars yet',
      emptyDesc: 'Add your first job circular to track deadlines and application status in Supabase.',
      sortBy: 'Sort by',
      sortDeadlineAsc: 'Deadline (soonest first)',
      sortDeadlineDesc: 'Deadline (latest first)',
      sortNewest: 'Recently added',
      loadingJobs: 'Loading job data from Supabase...',
      savingJob: 'Saving...',
      deletingJob: 'Deleting...',
      retry: 'Retry',
      missingTableTitle: 'job_applications table not ready',
      missingTableHint: 'Run supabase/migrations/20261231000000_create_job_applications.sql in Supabase Dashboard → SQL Editor and retry.',
      deleteConfirmTitle: 'Delete circular?',
      deleteConfirmDesc: 'This job record will be permanently removed from Supabase.',
      createdSuccess: 'Job circular saved to Supabase.',
      updatedSuccess: 'Job circular updated successfully.',
      statusUpdatedSuccess: 'Application status updated.',
      deletedSuccess: 'Job circular deleted.',
      roleRequired: 'Please enter the post / role name.',
      companyRequired: 'Please enter the organization name.',
      resetFilters: 'Reset filters',
      noDeadline: 'No deadline',
    },
    planner: {
      addTask: 'Add study task',
      editTask: 'Edit study task',
      subject: 'Subject',
      topic: 'Topic / Chapter',
      routineType: 'Routine type',
      dailyRoutine: 'Daily',
      weeklyRoutine: 'Weekly',
      dueDate: 'Date',
      startTime: 'Start time',
      duration: 'Duration (minutes)',
      priority: 'Priority',
      status: 'Status',
      statuses: {
        pending: 'Pending',
        in_progress: 'In Progress',
        completed: 'Completed',
        missed: 'Missed',
      },
      completionRate: 'Completion',
      totalPlanned: 'Total planned',
      completedTime: 'Completed time',
      remainingTasks: 'Remaining',
      dailyTargetTitle: 'Daily Study Target',
      dailyTargetLabel: 'Target per day (minutes)',
      saveTarget: 'Save target',
      savingTarget: 'Saving...',
      targetSaved: 'Daily study target saved.',
      todayProgressLabel: 'Today’s progress',
      listView: 'List',
      calendarView: 'Calendar',
      allSubjects: 'All subjects',
      allRoutines: 'All routines',
      filterDate: 'Filter by date',
      resetFilters: 'Reset filters',
      loadingTasks: 'Loading study routine from Supabase...',
      savingTask: 'Saving...',
      deletingTask: 'Deleting...',
      retry: 'Retry',
      missingTableTitle: 'study_tasks / study_settings tables not ready',
      missingTableHint: 'Run supabase/migrations/20261231120000_create_study_planner.sql in Supabase Dashboard → SQL Editor and retry.',
      deleteConfirmTitle: 'Delete study task?',
      deleteConfirmDesc: 'This study task will be permanently removed from Supabase.',
      createdSuccess: 'Study task saved to Supabase.',
      updatedSuccess: 'Study task updated successfully.',
      statusUpdatedSuccess: 'Task status updated.',
      deletedSuccess: 'Study task deleted.',
      titleRequired: 'Please enter a study task title.',
      dateRequired: 'Please choose a date.',
      noTasksOnDay: 'No study tasks scheduled for this date.',
      emptyTitle: 'Your study routine is empty',
      emptyDesc: 'Create daily or weekly study tasks with topics, durations, and priorities.',
    },
    typing: {
      wpm: 'WPM',
      accuracy: 'Accuracy',
      time: 'Time',
      errors: 'Errors',
      startTyping: 'Start typing below to begin the timer.',
      restart: 'Restart',
      finished: 'Session complete',
      recentSessions: 'Recent sessions',
      passageLabel: 'Practice passage',
      placeholder: 'Type the text shown above here...',
      savedToHistory: 'Saved to your local session history.',
      targetSpeed: 'Govt exam target: Bangla 25 / English 30 WPM',
    },
    exams: {
      questionOf: 'Question',
      checkAnswer: 'Check answer',
      nextQuestion: 'Next question',
      explanation: 'Explanation',
      correct: 'Correct answer',
      incorrect: 'Review explanation',
      scoreSummary: 'Score',
      restartQuiz: 'Restart set',
      difficulty: 'Difficulty',
      easy: 'Easy',
      medium: 'Medium',
      hard: 'Hard',
      practiceMode: 'Practice mode',
      emptyTitle: 'No questions match this filter.',
    },
    notesModule: {
      newNote: 'New note',
      untitled: 'Untitled note',
      pinNote: 'Pin',
      unpinNote: 'Unpin',
      pinned: 'Pinned',
      allNotes: 'All notes',
      contentPlaceholder: 'Write your notes here...',
      categoryPlaceholder: 'Category (e.g. Bangla, Math, Viva)',
      selectNote: 'Select a note to view or edit',
      selectNoteDesc: 'Choose a note from the list or create a new one.',
    },
    vault: {
      addDocument: 'Add Info',
      documentName: 'Title or file name',
      fileType: 'Format',
      fileSize: 'Size',
      issuedDate: 'Added date',
      expiryDate: 'Expiry date',
      previewNotice: 'Your personal notes, images, and PDFs are stored privately in your account.',
      emptyTitle: 'No important info added yet',
      emptyDesc: 'Click "+ Add Info" above to save rich-text records, images, or PDF documents.',
    },
    knowledge: {
      readTime: 'min read',
      bookmark: 'Bookmark',
      bookmarked: 'Bookmarked',
      allTopics: 'All topics',
      bookmarkedOnly: 'Bookmarked',
      emptyTitle: 'No guides match your filter.',
    },
    assistant: {
      previewBanner: 'Preview mode — responses use local structured templates. Ready to connect to a secure server API later.',
      inputPlaceholder: 'Ask about BCS, Bank, Primary Teacher, or Typing prep...',
      send: 'Send',
      clearChat: 'Clear chat',
      suggestedPromptsTitle: 'Quick prompts',
      suggestedPrompts: [
        'Give me a daily study routine for Primary & Govt jobs',
        'Short prep plan for BCS & Bank preliminary exams',
        'Computer operator practical and typing exam tips',
        'Checklist before attending a viva board',
      ],
      you: 'You',
      assistantName: 'Career Assistant',
    },
    progress: {
      weeklyStudyTitle: 'Weekly study hours',
      typingTrendTitle: 'Typing speed history (WPM)',
      applicationFunnelTitle: 'Application pipeline',
      summaryTotalStudy: 'Study hours (7d)',
      summaryAvgAccuracy: 'Avg typing accuracy',
      summaryApplications: 'Total applications',
      summaryNotes: 'Saved notes',
      weekDays: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    },
    calendar: {
      addReminder: 'Add reminder',
      reminderTitle: 'Reminder title',
      time: 'Time',
      type: 'Type',
      selectedDay: 'Selected date',
      noRemindersOnDay: 'No reminders scheduled for this date.',
      upcomingList: 'All upcoming reminders & dates',
      monthNames: [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ],
      dayNamesShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    },
    profile: {
      editProfile: 'Edit profile',
      saveProfile: 'Save profile',
      personalInfo: 'Personal details',
      fullName: 'Full name',
      headline: 'Headline',
      email: 'Email address',
      phone: 'Mobile number',
      location: 'Location / District',
      targetRole: 'Target post / sector',
      experienceYears: 'Experience',
      bio: 'Summary',
      skills: 'Core skills',
      addSkillPlaceholder: 'Add a skill and press Enter',
      education: 'Education',
      experience: 'Experience',
      savedNotice: 'Profile changes saved locally.',
    },
    settings: {
      appearanceTitle: 'Appearance',
      appearanceDesc: 'Choose light, dark, or match your device setting.',
      languageTitle: 'Language',
      languageDesc: 'Switch interface labels between Bengali and English.',
      dataTitle: 'Preview & local data',
      dataDesc: 'Sample preview records are separated from records you create.',
      sampleCountLabel: 'Sample records',
      userCountLabel: 'Your records',
      resetSampleBtn: 'Restore sample data',
      clearAllBtn: 'Clear sample data',
      resetConfirm: 'Sample data restored alongside your saved records.',
      clearConfirm: 'Sample preview records removed. Your personal records remain intact.',
      actionDone: 'Updated',
      backendTitle: 'Future backend integration',
      backendDesc: 'Repository interfaces are separated from UI components for clean migration.',
      storageEngineLabel: 'Current adapter',
      storageEngineValue: 'Browser localStorage (preview mode)',
      supabaseStatusLabel: 'Supabase connection',
      supabaseStatusValue: 'Not connected yet (architecture ready)',
      adapterNote: 'Replace the localStorage adapter in src/services/storageAdapter.ts with a Supabase client adapter when ready.',
    },
  },
};

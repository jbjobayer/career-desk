import type { CareerWorkspaceData, Language } from '../types/career';

export function createRecordId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function countRecordsByOrigin(data: CareerWorkspaceData): {
  sampleCount: number;
  userCount: number;
} {
  const collections = [
    data.jobs,
    data.studyTasks,
    data.typingSessions,
    data.examQuestions,
    data.notes,
    data.vaultDocuments,
    data.knowledgeArticles,
    data.reminders,
  ];

  let sampleCount = 0;
  let userCount = 0;

  for (const list of collections) {
    for (const item of list) {
      if (item.origin === 'sample') sampleCount += 1;
      else userCount += 1;
    }
  }

  return { sampleCount, userCount };
}

/**
 * Local preview reply generator tailored for Bangladeshi job seekers.
 * Replace this helper with a real backend API / Supabase Edge Function call later.
 */
export function generatePreviewAssistantReply(prompt: string, language: Language): string {
  const lower = prompt.toLowerCase();

  if (language === 'bn') {
    if (lower.includes('প্রাথমিক') || lower.includes('রুটিন') || lower.includes('primary')) {
      return 'প্রাথমিক শিক্ষক ও সরকারি চাকরির দৈনিক ৩ ঘণ্টার রুটিন:\n\n• ৪৫ মিনিট: বাংলা ব্যাকরণ ও সাহিত্য (প্রতিদিন ১টি অধ্যায়)।\n• ৪৫ মিনিট: ইংরেজি গ্রামার, ভোকাবুলারি ও অনুবাদ।\n• ৪৫ মিনিট: পাটিগণিত ও সাধারণ গণিত হাতে লিখে অনুশীলন।\n• ৩০ মিনিট: বাংলাদেশ বিষয়াবলি ও সাম্প্রতিক সাধারণ জ্ঞান।\n• ১৫ মিনিট: প্রশ্নব্যাংক থেকে ২০টি MCQ অনুশীলন অথবা টাইপিং।';
    }
    if (lower.includes('বিসিএস') || lower.includes('ব্যাংক') || lower.includes('bcs') || lower.includes('bank')) {
      return 'বিসিএস ও ব্যাংক প্রিলিমিনারির সংক্ষিপ্ত প্রস্তুতি পরিকল্পনা:\n\n১. বিগত ৫–৭ বছরের প্রশ্নপত্র বিশ্লেষণ করে কোন অধ্যায় থেকে বেশি প্রশ্ন আসে তা চিহ্নিত করুন।\n২. প্রতিদিন গণিত ও ইংরেজির জন্য নির্দিষ্ট সময় রাখুন — এ দুটি বিষয়ে নম্বর তোলা সহজ ও স্থায়ী।\n৩. প্রতি সপ্তাহে শুক্রবার অন্তত ১টি সময়বদ্ধ পূর্ণাঙ্গ মডেল টেস্ট দিন ও ভুলগুলো নোটে লিখে রাখুন।\n৪. লিখিত পরীক্ষার জন্য সংক্ষিপ্ত অনুচ্ছেদ ও ফোকাস রাইটিং সপ্তাহে ২ দিন অনুশীলন করুন।';
    }
    if (lower.includes('কম্পিউটার') || lower.includes('টাইপিং') || lower.includes('operator') || lower.includes('typing')) {
      return 'কম্পিউটার অপারেটর ব্যবহারিক ও টাইপিং পরীক্ষার প্রস্তুতি:\n\n• বাংলা টাইপিং লক্ষ্য: ২০–২৫ WPM (যুক্তাক্ষর ও বিরামচিহ্নে সতর্ক থাকুন)।\n• ইংরেজি টাইপিং লক্ষ্য: ২৫–৩০+ WPM (৯৫%+ নির্ভুলতা)।\n• MS Word: মার্জিন, লাইন স্পেসিং, টেবিল তৈরি ও অফিসিয়াল চিঠির ফরম্যাটিং।\n• MS Excel: SUM, AVERAGE, IF, শতাংশ হিসাব ও প্রিন্ট সেটআপ।';
    }
    if (lower.includes('ভাইভা') || lower.includes('viva') || lower.includes('চেকলিস্ট')) {
      return 'ভাইভা পরীক্ষার আগে করণীয় চেকলিস্ট:\n\n• মূল সনদপত্র, মার্কশিট, জাতীয় পরিচয়পত্র, নাগরিকত্ব সনদ ও প্রবেশপত্রের ফাইল গুছিয়ে নিন।\n• নিজের নাম, জেলা, শিক্ষাগত যোগ্যতা ও পঠিত বিষয়ের মৌলিক তথ্য রিভিশন দিন।\n• যে দপ্তরে ভাইভা দিচ্ছেন তার কাজ ও লক্ষ্য সম্পর্কে সংক্ষেপে জেনে রাখুন।\n• নির্ধারিত সময়ের কমপক্ষে ৩০ মিনিট আগে মার্জিত পোশাকে উপস্থিত হন।';
    }
    return 'প্রিভিউ মোডে আপনার প্রশ্নটি গ্রহণ করা হয়েছে। প্রস্তুতি আরও গোছাতে ৩টি ধাপ অনুসরণ করতে পারেন:\n\n১. স্টাডি প্ল্যানারে আজকের ২–৩টি মূল বিষয় নির্ধারণ করুন।\n২. প্রতিদিন ১৫ মিনিট বাংলা ও ইংরেজি টাইপিং বা প্রশ্নব্যাংক অনুশীলন করুন।\n৩. গুরুত্বপূর্ণ তারিখগুলো ক্যালেন্ডার ও রিমাইন্ডারে যুক্ত রাখুন।';
  }

  if (lower.includes('routine') || lower.includes('primary') || lower.includes('govt')) {
    return 'Balanced 3-hour daily routine for Primary & Govt job exams:\n\n• 45 min: Bangla grammar & literature.\n• 45 min: English grammar, vocabulary & idioms.\n• 45 min: Arithmetic and general math practice.\n• 30 min: Bangladesh Affairs & General Knowledge.\n• 15 min: 20 MCQ self-test or Bengali/English typing sprint.';
  }
  if (lower.includes('bcs') || lower.includes('bank')) {
    return 'BCS & Bank preliminary prep outline:\n\n1. Analyze past 5–7 years of question papers to prioritize high-weight chapters.\n2. Keep fixed daily slots for Math and English to build steady scoring speed.\n3. Take one timed full model test every Friday and log mistakes in My Notes.\n4. Practice concise focus writing twice a week for written exams.';
  }
  if (lower.includes('typing') || lower.includes('operator') || lower.includes('practical')) {
    return 'Computer Operator practical exam checklist:\n\n• Target Bangla 20–25 WPM and English 25–30+ WPM with 95%+ accuracy.\n• Practice official letter layout, tables, and margins in MS Word.\n• Review SUM, AVERAGE, IF formulas, and print setup in MS Excel.';
  }
  if (lower.includes('viva') || lower.includes('checklist')) {
    return 'Viva board checklist:\n\n• Organize original certificates, transcripts, NID, citizenship certificate, and admit card.\n• Review your home district facts, academic fundamentals, and target office mandate.\n• Arrive at least 30 minutes early in formal, neat attire.';
  }

  return 'Preview response recorded locally. Break your preparation into daily study blocks, practice MCQs or typing for 15 minutes, and log upcoming exam or application dates in your Calendar.';
}

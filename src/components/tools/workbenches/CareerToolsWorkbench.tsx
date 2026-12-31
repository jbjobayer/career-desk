import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { localizeDigits } from '../../../utils/formatters';
import {
  downloadUint8Array,
  renderStructuredDocumentToPdf,
} from '../../../utils/toolExportUtils';
import type {
  AdmitCardRecord,
  ExamCountdownRecord,
} from '../../../services/toolsPreferencesService';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Input, Select, Textarea } from '../../ui/Input';
import { TeletalkResizerSection } from './TeletalkResizerSection';

interface CareerToolsWorkbenchProps {
  toolId: string;
  admitCards: AdmitCardRecord[];
  onSaveAdmitCards: (next: AdmitCardRecord[]) => void;
  countdowns: ExamCountdownRecord[];
  onSaveCountdowns: (next: ExamCountdownRecord[]) => void;
}

interface EducationRow {
  id: string;
  exam: string;
  boardOrUni: string;
  year: string;
  result: string;
}

interface GpaSubjectRow {
  id: string;
  name: string;
  gradePoint: number;
  isFourthSubject: boolean;
}

interface CgpaCourseRow {
  id: string;
  course: string;
  credits: number;
  gradePoint: number;
}

interface ExperienceRow {
  id: string;
  organization: string;
  role: string;
  startDate: string;
  endDate: string;
}

interface RoutineRow {
  id: string;
  day: string;
  timeRange: string;
  subject: string;
  topic: string;
  hours: number;
}

interface FeeItemRow {
  id: string;
  label: string;
  baseFee: number;
  teletalkVatPct: number;
  extras: number;
}

const BD_GRADE_SCALE_2015: Array<{
  grade: number;
  labelBn: string;
  labelEn: string;
  minBasic: number;
  maxBasic: number;
  defaultBasic: number;
}> = [
  { grade: 1, labelBn: 'গ্রেড ১ (৭৮,০০০ নির্ধারিত)', labelEn: 'Grade 1 (78,000 Fixed)', minBasic: 78000, maxBasic: 78000, defaultBasic: 78000 },
  { grade: 2, labelBn: 'গ্রেড ২ (৬৬,০০০–৭৬,৪৯০)', labelEn: 'Grade 2 (66,000–76,490)', minBasic: 66000, maxBasic: 76490, defaultBasic: 66000 },
  { grade: 3, labelBn: 'গ্রেড ৩ (৫৬,৫০০–৭৪,৪০০)', labelEn: 'Grade 3 (56,500–74,400)', minBasic: 56500, maxBasic: 74400, defaultBasic: 56500 },
  { grade: 4, labelBn: 'গ্রেড ৪ (৫০,০০০–৭১,২০০)', labelEn: 'Grade 4 (50,000–71,200)', minBasic: 50000, maxBasic: 71200, defaultBasic: 50000 },
  { grade: 5, labelBn: 'গ্রেড ৫ (৪৩,০০০–৬৯,৮৫০)', labelEn: 'Grade 5 (43,000–69,850)', minBasic: 43000, maxBasic: 69850, defaultBasic: 43000 },
  { grade: 6, labelBn: 'গ্রেড ৬ (৩৫,৫০০–৬৭,০১০)', labelEn: 'Grade 6 (35,500–67,010)', minBasic: 35500, maxBasic: 67010, defaultBasic: 35500 },
  { grade: 7, labelBn: 'গ্রেড ৭ (২৯,০০০–৬৩,৪১০)', labelEn: 'Grade 7 (29,000–63,410)', minBasic: 29000, maxBasic: 63410, defaultBasic: 29000 },
  { grade: 8, labelBn: 'গ্রেড ৮ (২৩,০০০–৫৫,৪৭০)', labelEn: 'Grade 8 (23,000–55,470)', minBasic: 23000, maxBasic: 55470, defaultBasic: 23000 },
  { grade: 9, labelBn: 'গ্রেড ৯ (২২,০০০–৫৩,০৬০) — বিসিএস / প্রথম শ্রেণি', labelEn: 'Grade 9 (22,000–53,060) — BCS / 1st Class', minBasic: 22000, maxBasic: 53060, defaultBasic: 22000 },
  { grade: 10, labelBn: 'গ্রেড ১০ (১৬,০০০–৩৮,৬৪০) — দ্বিতীয় শ্রেণি', labelEn: 'Grade 10 (16,000–38,640) — 2nd Class', minBasic: 16000, maxBasic: 38640, defaultBasic: 16000 },
  { grade: 11, labelBn: 'গ্রেড ১১ (১২,৫০০–৩০,২৩০)', labelEn: 'Grade 11 (12,500–30,230)', minBasic: 12500, maxBasic: 30230, defaultBasic: 12500 },
  { grade: 12, labelBn: 'গ্রেড ১২ (১১,৩০০–২৭,৩০০)', labelEn: 'Grade 12 (11,300–27,300)', minBasic: 11300, maxBasic: 27300, defaultBasic: 11300 },
  { grade: 13, labelBn: 'গ্রেড ১৩ (১১,০০০–২৬,৫৯০) — প্রাথমিক শিক্ষক', labelEn: 'Grade 13 (11,000–26,590) — Primary Teacher', minBasic: 11000, maxBasic: 26590, defaultBasic: 11000 },
  { grade: 14, labelBn: 'গ্রেড ১৪ (১০,২০০–২৪,৬৮০)', labelEn: 'Grade 14 (10,200–24,680)', minBasic: 10200, maxBasic: 24680, defaultBasic: 10200 },
  { grade: 15, labelBn: 'গ্রেড ১৫ (৯,৭০০–২৩,৪৯০)', labelEn: 'Grade 15 (9,700–23,490)', minBasic: 9700, maxBasic: 23490, defaultBasic: 9700 },
  { grade: 16, labelBn: 'গ্রেড ১৬ (৯,৩০০–২২,৪৯০) — অফিস সহকারী', labelEn: 'Grade 16 (9,300–22,490) — Office Asst', minBasic: 9300, maxBasic: 22490, defaultBasic: 9300 },
  { grade: 17, labelBn: 'গ্রেড ১৭ (৯,০০০–২১,৮০০)', labelEn: 'Grade 17 (9,000–21,800)', minBasic: 9000, maxBasic: 21800, defaultBasic: 9000 },
  { grade: 18, labelBn: 'গ্রেড ১৮ (৮,৮০০–২১,৩১০)', labelEn: 'Grade 18 (8,800–21,310)', minBasic: 8800, maxBasic: 21310, defaultBasic: 8800 },
  { grade: 19, labelBn: 'গ্রেড ১৯ (৮,৫০০–২০,৫৭০)', labelEn: 'Grade 19 (8,500–20,570)', minBasic: 8500, maxBasic: 20570, defaultBasic: 8500 },
  { grade: 20, labelBn: 'গ্রেড ২০ (৮,২৫০–২০,০১০) — অফিস সহায়ক', labelEn: 'Grade 20 (8,250–20,010) — Office Support', minBasic: 8250, maxBasic: 20010, defaultBasic: 8250 },
];

const SSC_GRADE_POINTS: Array<{ label: string; point: number }> = [
  { label: 'A+ (5.00)', point: 5.0 },
  { label: 'A (4.00)', point: 4.0 },
  { label: 'A- (3.50)', point: 3.5 },
  { label: 'B (3.00)', point: 3.0 },
  { label: 'C (2.00)', point: 2.0 },
  { label: 'D (1.00)', point: 1.0 },
  { label: 'F (0.00)', point: 0.0 },
];

function computeCalendarDiff(startIso: string, endIso: string): {
  valid: boolean;
  years: number;
  months: number;
  days: number;
  totalDays: number;
} {
  if (!startIso || !endIso) {
    return { valid: false, years: 0, months: 0, days: 0, totalDays: 0 };
  }
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) {
    return { valid: false, years: 0, months: 0, days: 0, totalDays: 0 };
  }

  let years = e.getFullYear() - s.getFullYear();
  let months = e.getMonth() - s.getMonth();
  let days = e.getDate() - s.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(e.getFullYear(), e.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const totalDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return { valid: true, years, months, days, totalDays };
}

function estimateHouseRentPct(basic: number, area: 'dhaka' | 'city' | 'other'): number {
  if (area === 'dhaka') {
    if (basic <= 9700) return 65;
    if (basic <= 16000) return 60;
    if (basic <= 35500) return 55;
    return 50;
  }
  if (area === 'city') {
    if (basic <= 9700) return 55;
    if (basic <= 16000) return 50;
    if (basic <= 35500) return 45;
    return 40;
  }
  // Other areas
  if (basic <= 9700) return 50;
  if (basic <= 16000) return 45;
  if (basic <= 35500) return 40;
  return 35;
}

export function CareerToolsWorkbench({
  toolId,
  admitCards,
  onSaveAdmitCards,
  countdowns,
  onSaveCountdowns,
}: CareerToolsWorkbenchProps) {
  const { language } = useApp();
  const isBn = language === 'bn';
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyPdf, setBusyPdf] = useState(false);

  const markCopied = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(key);
    window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
  };

  // -------------------------------------------------------------------------
  // 1. Job Application Writer
  // -------------------------------------------------------------------------
  const [appLang, setAppLang] = useState<'bn' | 'en'>('bn');
  const [appTemplate, setAppTemplate] = useState<'govt' | 'private' | 'primary'>('govt');
  const [recipientTitle, setRecipientTitle] = useState('মহাপরিচালক');
  const [organizationName, setOrganizationName] = useState('বাংলাদেশ সরকারি কর্ম কমিশন / সংশ্লিষ্ট দপ্তর');
  const [orgAddress, setOrgAddress] = useState('আগারগাঁও, শেরেবাংলা নগর, ঢাকা-১২০৭');
  const [postName, setPostName] = useState('সহকারী পরিচালক / উপসহকারী প্রকৌশলী');
  const [circularMemo, setCircularMemo] = useState('বিজ্ঞপ্তি নং- ৫৪/২০২৬, তারিখ: ১৫/০১/২০২৬');
  const [applicantName, setApplicantName] = useState('মোঃ রাশেদুল ইসলাম');
  const [applicantPhone, setApplicantPhone] = useState('01700-000000');
  const [applicantEmail, setApplicantEmail] = useState('rashedul@example.com');
  const [applicantSummary, setApplicantSummary] = useState(
    'আমি স্বীকৃত বিশ্ববিদ্যালয় থেকে স্নাতক/স্নাতকোত্তর সম্পন্ন করেছি এবং কম্পিউটার দক্ষতা ও প্রশাসনিক কাজে আগ্রহী।',
  );

  const handleTemplateSwitch = (lang: 'bn' | 'en', tpl: 'govt' | 'private' | 'primary') => {
    setAppLang(lang);
    setAppTemplate(tpl);
    if (lang === 'en') {
      if (tpl === 'govt') {
        setRecipientTitle('The Director General / Chairman');
        setOrganizationName('Department of Public Administration');
        setOrgAddress('Dhaka-1000, Bangladesh');
        setPostName('Assistant Officer');
        setCircularMemo('Ref: Circular No. 12/2026');
        setApplicantSummary(
          'I have completed my graduation with strong analytical, administrative, and MS Office proficiency.',
        );
      } else {
        setRecipientTitle('Head of Human Resources');
        setOrganizationName('Acme Solutions Ltd.');
        setOrgAddress('Banani, Dhaka-1213');
        setPostName('Junior Executive');
        setCircularMemo('Job Posting: Career Portal');
        setApplicantSummary(
          'With solid academic background, teamwork ability, and problem-solving skills, I am eager to contribute to your organization.',
        );
      }
    } else {
      if (tpl === 'primary') {
        setRecipientTitle('জেলা প্রাথমিক শিক্ষা অফিসার');
        setOrganizationName('জেলা প্রাথমিক শিক্ষা অফিস');
        setOrgAddress('ঢাকা');
        setPostName('সহকারী শিক্ষক (রাজস্ব খাত)');
        setCircularMemo('স্মারক নং- ৩৮.০১.০০০০.১৪৩.১১.২০২৬');
        setApplicantSummary(
          'আমি স্বীকৃত বিশ্ববিদ্যালয় থেকে ২য় শ্রেণির স্নাতক (সম্মান) ডিগ্রি অর্জন করেছি এবং শিশুদের পাঠদানে অত্যন্ত আগ্রহী।',
        );
      } else if (tpl === 'private') {
        setRecipientTitle('মানবসম্পদ ব্যবস্থাপক (HR Manager)');
        setOrganizationName('প্রিমিয়ার কর্পোরেট লিমিটেড');
        setOrgAddress('গুলশান-২, ঢাকা-১২১২');
        setPostName('ম্যানেজমেন্ট ট্রেইনি অফিসার');
        setCircularMemo('অনলাইন নিয়োগ বিজ্ঞপ্তি');
        setApplicantSummary(
          'আমি সময়ানুবর্তিতা, কম্পিউটার দক্ষতা ও দলগত কাজের অভিজ্ঞতা নিয়ে আপনার প্রতিষ্ঠানে অবদান রাখতে চাই।',
        );
      } else {
        setRecipientTitle('মহাপরিচালক');
        setOrganizationName('সংশ্লিষ্ট সরকারি দপ্তর/অধিদপ্তর');
        setOrgAddress('ঢাকা-১০০০');
        setPostName('সহকারী কর্মকর্তা');
        setCircularMemo('বিজ্ঞপ্তি নং- ৫৪/২০২৬');
        setApplicantSummary(
          'আমি স্বীকৃত বিশ্ববিদ্যালয় থেকে স্নাতক/স্নাতকোত্তর সম্পন্ন করেছি এবং দাপ্তরিক কাজে দক্ষ।',
        );
      }
    }
  };

  const generatedLetterText = useMemo(() => {
    const todayStr = new Date().toLocaleDateString(appLang === 'bn' ? 'bn-BD' : 'en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    if (appLang === 'en') {
      return [
        `Date: ${todayStr}`,
        '',
        'To',
        recipientTitle,
        organizationName,
        orgAddress,
        '',
        `Subject: Application for the post of "${postName}" (${circularMemo}).`,
        '',
        'Dear Sir/Madam,',
        '',
        `With due respect, I would like to inform you that I came to know from your recent recruitment notice (${circularMemo}) that a vacancy exists for the position of ${postName} in your esteemed organization. As an eligible and dedicated candidate, I wish to apply for the said position.`,
        '',
        applicantSummary,
        '',
        'I have enclosed my Biodata/CV and copies of all required academic and national identity documents for your kind consideration. I assure you that if selected, I will discharge my duties with utmost sincerity and integrity.',
        '',
        'Yours faithfully,',
        '',
        applicantName,
        `Mobile: ${applicantPhone}`,
        `Email: ${applicantEmail}`,
      ].join('\n');
    }

    return [
      `তারিখ: ${todayStr}`,
      '',
      'বরাবর,',
      recipientTitle,
      organizationName,
      orgAddress,
      '',
      `বিষয়: "${postName}" পদে নিয়োগের জন্য আবেদন।`,
      `সূত্র: ${circularMemo}`,
      '',
      'জনাব,',
      `যথাবিহিত সম্মানপূর্বক বিনীত নিবেদন এই যে, ${circularMemo} অনুযায়ী আপনার অধীনস্থ প্রতিষ্ঠানে "${postName}" পদে জনবল নিয়োগের বিজ্ঞপ্তি প্রকাশিত হয়েছে। আমি উক্ত পদের একজন যোগ্য ও আগ্রহী প্রার্থী হিসেবে আমার আবেদনপত্র পেশ করছি।`,
      '',
      applicantSummary,
      '',
      'অতএব, মহোদয়ের নিকট আকুল আবেদন, আমাকে উক্ত পদের নিয়োগ পরীক্ষায় অংশগ্রহণের সুযোগ প্রদানে বাধিত করবেন। আবেদনপত্রের সাথে আমার জীবনবৃত্তান্ত ও প্রয়োজনীয় সনদপত্রের সত্যায়িত অনুলিপি সংযুক্ত করা হলো।',
      '',
      'বিনীত নিবেদক,',
      applicantName,
      `মোবাইল: ${applicantPhone}`,
      `ইমেইল: ${applicantEmail}`,
    ].join('\n');
  }, [
    appLang,
    recipientTitle,
    organizationName,
    orgAddress,
    postName,
    circularMemo,
    applicantSummary,
    applicantName,
    applicantPhone,
    applicantEmail,
  ]);

  const exportLetterPdf = async () => {
    setBusyPdf(true);
    try {
      const pdfBytes = await renderStructuredDocumentToPdf({
        title: appLang === 'bn' ? 'চাকরির আবেদনপত্র' : 'Job Application Letter',
        subtitle: postName,
        sections: [{ body: generatedLetterText }],
        footerText: applicantName,
      });
      downloadUint8Array(pdfBytes, `job-application-${Date.now()}.pdf`);
    } finally {
      setBusyPdf(false);
    }
  };

  // -------------------------------------------------------------------------
  // 2. Bio Data / CV Maker
  // -------------------------------------------------------------------------
  const [bioLang, setBioLang] = useState<'bn' | 'en'>('bn');
  const [bioName, setBioName] = useState('তানজিম আহমেদ');
  const [bioFather, setBioFather] = useState('মোঃ আবুল কালাম');
  const [bioMother, setBioMother] = useState('রোকসানা বেগম');
  const [bioDob, setBioDob] = useState('1998-06-15');
  const [bioGender, setBioGender] = useState('পুরুষ / Male');
  const [bioMarital, setBioMarital] = useState('অবিবাহিত / Unmarried');
  const [bioReligion, setBioReligion] = useState('ইসলাম / Islam');
  const [bioNationality, setBioNationality] = useState('বাংলাদেশি (জন্মসূত্রে)');
  const [bioNid, setBioNid] = useState('1998000000000');
  const [bioPhone, setBioPhone] = useState('01711-000000');
  const [bioEmail, setBioEmail] = useState('tanzim@example.com');
  const [bioPresentAddr, setBioPresentAddr] = useState('বাড়ি #১২, রোড #০৪, মিরপুর-১০, ঢাকা-১২১৬');
  const [bioPermanentAddr, setBioPermanentAddr] = useState('গ্রাম: শিমুলতলী, ডাকঘর: সদর, জেলা: কুমিল্লা');
  const [bioSkills, setBioSkills] = useState('MS Word, Excel, PowerPoint, বাংলা-ইংরেজি টাইপিং (৪০ WPM), তথ্য বিশ্লেষণ');
  const [bioObjective, setBioObjective] = useState(
    'সততা ও নিষ্ঠার সাথে দায়িত্ব পালন করে প্রতিষ্ঠানের লক্ষ্য অর্জনে অবদান রাখা।',
  );
  const [bioPhotoUrl, setBioPhotoUrl] = useState<string | null>(null);
  const bioPhotoRef = useRef<HTMLInputElement | null>(null);
  const [eduRows, setEduRows] = useState<EducationRow[]>([
    { id: '1', exam: 'Honours / স্নাতক', boardOrUni: 'ঢাকা বিশ্ববিদ্যালয়', year: '2021', result: 'CGPA 3.65 / 4.00' },
    { id: '2', exam: 'HSC / এইচএসসি', boardOrUni: 'কুমিল্লা বোর্ড', year: '2017', result: 'GPA 4.83 / 5.00' },
    { id: '3', exam: 'SSC / এসএসসি', boardOrUni: 'কুমিল্লা বোর্ড', year: '2015', result: 'GPA 5.00 / 5.00' },
  ]);

  const handleBioPhotoUpload = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBioPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const bioPreviewText = useMemo(() => {
    const personalBlock = [
      `${bioLang === 'bn' ? 'নাম' : 'Name'}: ${bioName}`,
      `${bioLang === 'bn' ? 'পিতার নাম' : "Father's Name"}: ${bioFather}`,
      `${bioLang === 'bn' ? 'মাতার নাম' : "Mother's Name"}: ${bioMother}`,
      `${bioLang === 'bn' ? 'জন্ম তারিখ' : 'Date of Birth'}: ${bioDob}`,
      `${bioLang === 'bn' ? 'লিঙ্গ' : 'Gender'}: ${bioGender}`,
      `${bioLang === 'bn' ? 'বৈবাহিক অবস্থা' : 'Marital Status'}: ${bioMarital}`,
      `${bioLang === 'bn' ? 'ধর্ম' : 'Religion'}: ${bioReligion}`,
      `${bioLang === 'bn' ? 'জাতীয়তা' : 'Nationality'}: ${bioNationality}`,
      `${bioLang === 'bn' ? 'এনআইডি নম্বর' : 'NID Number'}: ${bioNid}`,
      `${bioLang === 'bn' ? 'মোবাইল' : 'Phone'}: ${bioPhone}`,
      `${bioLang === 'bn' ? 'ইমেইল' : 'Email'}: ${bioEmail}`,
    ].join('\n');

    const eduLines = eduRows
      .map((r, i) => `${i + 1}. ${r.exam} | ${r.boardOrUni} | ${r.year} | ${r.result}`)
      .join('\n');

    return [
      personalBlock,
      '',
      `${bioLang === 'bn' ? 'বর্তমান ঠিকানা' : 'Present Address'}: ${bioPresentAddr}`,
      `${bioLang === 'bn' ? 'স্থায়ী ঠিকানা' : 'Permanent Address'}: ${bioPermanentAddr}`,
      '',
      `${bioLang === 'bn' ? 'শিক্ষাগত যোগ্যতা' : 'Academic Qualifications'}:\n${eduLines}`,
      '',
      `${bioLang === 'bn' ? 'দক্ষতা' : 'Skills'}: ${bioSkills}`,
    ].join('\n');
  }, [
    bioLang,
    bioName,
    bioFather,
    bioMother,
    bioDob,
    bioGender,
    bioMarital,
    bioReligion,
    bioNationality,
    bioNid,
    bioPhone,
    bioEmail,
    bioPresentAddr,
    bioPermanentAddr,
    eduRows,
    bioSkills,
  ]);

  const exportBiodataPdf = async () => {
    setBusyPdf(true);
    try {
      const pdfBytes = await renderStructuredDocumentToPdf({
        title: bioLang === 'bn' ? 'জীবনবৃত্তান্ত (Bio Data)' : 'CURRICULUM VITAE / BIO DATA',
        subtitle: `${bioName} · ${bioPhone} · ${bioEmail}`,
        photoDataUrl: bioPhotoUrl,
        footerText: bioName,
        sections: [
          {
            heading: bioLang === 'bn' ? 'ক্যারিয়ার উদ্দেশ্য' : 'Career Objective',
            body: bioObjective,
          },
          {
            heading: bioLang === 'bn' ? 'ব্যক্তিগত তথ্যাবলি' : 'Personal Information',
            body: [
              `${bioLang === 'bn' ? 'পিতার নাম' : "Father's Name"}: ${bioFather}`,
              `${bioLang === 'bn' ? 'মাতার নাম' : "Mother's Name"}: ${bioMother}`,
              `${bioLang === 'bn' ? 'জন্ম তারিখ' : 'Date of Birth'}: ${bioDob}`,
              `${bioLang === 'bn' ? 'লিঙ্গ ও বৈবাহিক অবস্থা' : 'Gender & Marital Status'}: ${bioGender} · ${bioMarital}`,
              `${bioLang === 'bn' ? 'ধর্ম ও জাতীয়তা' : 'Religion & Nationality'}: ${bioReligion} · ${bioNationality}`,
              `${bioLang === 'bn' ? 'জাতীয় পরিচয়পত্র (NID)' : 'NID Number'}: ${bioNid}`,
              `${bioLang === 'bn' ? 'বর্তমান ঠিকানা' : 'Present Address'}: ${bioPresentAddr}`,
              `${bioLang === 'bn' ? 'স্থায়ী ঠিকানা' : 'Permanent Address'}: ${bioPermanentAddr}`,
            ].join('\n'),
          },
          {
            heading: bioLang === 'bn' ? 'শিক্ষাগত যোগ্যতা' : 'Academic Qualifications',
            body: eduRows
              .map((r, i) => `${i + 1}. ${r.exam} — ${r.boardOrUni} (${r.year}) — ${r.result}`)
              .join('\n'),
          },
          {
            heading: bioLang === 'bn' ? 'দক্ষতা ও যোগ্যতা' : 'Skills & Competencies',
            body: bioSkills,
          },
          {
            heading: bioLang === 'bn' ? 'অঙ্গীকারনামা' : 'Declaration',
            body:
              bioLang === 'bn'
                ? `আমি এই মর্মে প্রত্যয়ন করছি যে, উপরে বর্ণিত সকল তথ্য সম্পূর্ণ সত্য ও নির্ভুল।\n\nস্বাক্ষর: ${bioName}`
                : `I hereby declare that all information stated above is true and accurate to the best of my knowledge.\n\nSignature: ${bioName}`,
          },
        ],
      });
      downloadUint8Array(pdfBytes, `biodata-${Date.now()}.pdf`);
    } finally {
      setBusyPdf(false);
    }
  };

  // -------------------------------------------------------------------------
  // 3. Age Calculator
  // -------------------------------------------------------------------------
  const [ageDob, setAgeDob] = useState('1997-04-12');
  const [ageCutoff, setAgeCutoff] = useState(() => new Date().toISOString().slice(0, 10));
  const [maxAgeLimit, setMaxAgeLimit] = useState(32);

  const ageDiff = useMemo(() => computeCalendarDiff(ageDob, ageCutoff), [ageDob, ageCutoff]);
  const isAgeEligible = useMemo(() => {
    if (!ageDiff.valid) return false;
    if (ageDiff.years < maxAgeLimit) return true;
    if (ageDiff.years === maxAgeLimit && ageDiff.months === 0 && ageDiff.days === 0) return true;
    return false;
  }, [ageDiff, maxAgeLimit]);

  // -------------------------------------------------------------------------
  // 4. Application Fee Calculator
  // -------------------------------------------------------------------------
  const [feeRows, setFeeRows] = useState<FeeItemRow[]>([
    { id: 'f1', label: 'গ্রেড ৯ / ১০ (টেলিটক প্রিলি + ফি)', baseFee: 200, teletalkVatPct: 11.5, extras: 25 },
    { id: 'f2', label: 'ব্যাংকার্স সিলেকশন / অন্যান্য আবেদন', baseFee: 200, teletalkVatPct: 0, extras: 20 },
  ]);

  const feeTotals = useMemo(() => {
    return feeRows.reduce(
      (acc, r) => {
        const vat = Math.round((r.baseFee * r.teletalkVatPct) / 100);
        const total = r.baseFee + vat + r.extras;
        return {
          base: acc.base + r.baseFee,
          vat: acc.vat + vat,
          extras: acc.extras + r.extras,
          grand: acc.grand + total,
        };
      },
      { base: 0, vat: 0, extras: 0, grand: 0 },
    );
  }, [feeRows]);

  // -------------------------------------------------------------------------
  // 5. Exam Marks Calculator
  // -------------------------------------------------------------------------
  const [totalMcq, setTotalMcq] = useState(100);
  const [rightAns, setRightAns] = useState(72);
  const [wrongAns, setWrongAns] = useState(16);
  const [marksPerRight, setMarksPerRight] = useState(1);
  const [negPenalty, setNegPenalty] = useState(0.25);
  const [passPercent, setPassPercent] = useState(40);

  const examMarksSummary = useMemo(() => {
    const answered = rightAns + wrongAns;
    const skipped = Math.max(0, totalMcq - answered);
    const gross = rightAns * marksPerRight;
    const deduction = wrongAns * negPenalty;
    const net = Number((gross - deduction).toFixed(2));
    const maxScore = totalMcq * marksPerRight;
    const pct = maxScore > 0 ? Number(((net / maxScore) * 100).toFixed(2)) : 0;
    const accuracy = answered > 0 ? Number(((rightAns / answered) * 100).toFixed(1)) : 0;
    return { answered, skipped, gross, deduction, net, maxScore, pct, accuracy, passed: pct >= passPercent };
  }, [totalMcq, rightAns, wrongAns, marksPerRight, negPenalty, passPercent]);

  // -------------------------------------------------------------------------
  // 6. GPA Calculator (BD 5.00 Scale)
  // -------------------------------------------------------------------------
  const [gpaSubjects, setGpaSubjects] = useState<GpaSubjectRow[]>([
    { id: 's1', name: 'বাংলা (Bangla)', gradePoint: 5.0, isFourthSubject: false },
    { id: 's2', name: 'ইংরেজি (English)', gradePoint: 4.0, isFourthSubject: false },
    { id: 's3', name: 'গণিত (Mathematics)', gradePoint: 5.0, isFourthSubject: false },
    { id: 's4', name: 'বিজ্ঞান / বিভাগীয় ১', gradePoint: 4.0, isFourthSubject: false },
    { id: 's5', name: 'বিভাগীয় ২', gradePoint: 5.0, isFourthSubject: false },
    { id: 's6', name: 'আইসিটি / চতুর্থ বিষয়', gradePoint: 5.0, isFourthSubject: true },
  ]);

  const gpaResult = useMemo(() => {
    const compulsory = gpaSubjects.filter((s) => !s.isFourthSubject);
    const fourth = gpaSubjects.find((s) => s.isFourthSubject);
    const hasFailedCompulsory = compulsory.some((s) => s.gradePoint === 0);
    if (compulsory.length === 0) {
      return { gpa: 0, withoutFourth: 0, bonus: 0, failed: false };
    }
    if (hasFailedCompulsory) {
      return { gpa: 0, withoutFourth: 0, bonus: 0, failed: true };
    }
    const compSum = compulsory.reduce((sum, s) => sum + s.gradePoint, 0);
    const bonus = fourth && fourth.gradePoint > 2 ? fourth.gradePoint - 2 : 0;
    const withoutFourth = Number((compSum / compulsory.length).toFixed(2));
    const gpa = Number(Math.min(5.0, (compSum + bonus) / compulsory.length).toFixed(2));
    return { gpa, withoutFourth, bonus, failed: false };
  }, [gpaSubjects]);

  // -------------------------------------------------------------------------
  // 7. CGPA Calculator (4.00 Scale)
  // -------------------------------------------------------------------------
  const [cgpaCourses, setCgpaCourses] = useState<CgpaCourseRow[]>([
    { id: 'c1', course: 'Course 101', credits: 3, gradePoint: 3.75 },
    { id: 'c2', course: 'Course 102', credits: 3, gradePoint: 3.5 },
    { id: 'c3', course: 'Course 103 Lab', credits: 1.5, gradePoint: 4.0 },
    { id: 'c4', course: 'Course 104', credits: 3, gradePoint: 3.25 },
  ]);
  const [prevCredits, setPrevCredits] = useState(0);
  const [prevCgpa, setPrevCgpa] = useState(0);

  const cgpaResult = useMemo(() => {
    const semCredits = cgpaCourses.reduce((s, c) => s + Math.max(0, c.credits), 0);
    const semPoints = cgpaCourses.reduce(
      (s, c) => s + Math.max(0, c.credits) * Math.min(4, Math.max(0, c.gradePoint)),
      0,
    );
    const semGpa = semCredits > 0 ? semPoints / semCredits : 0;
    const totalCredits = semCredits + Math.max(0, prevCredits);
    const totalPoints = semPoints + Math.max(0, prevCredits) * Math.min(4, Math.max(0, prevCgpa));
    const cumulative = totalCredits > 0 ? totalPoints / totalCredits : 0;
    return {
      semCredits: Number(semCredits.toFixed(2)),
      semGpa: Number(semGpa.toFixed(2)),
      totalCredits: Number(totalCredits.toFixed(2)),
      cumulative: Number(cumulative.toFixed(2)),
    };
  }, [cgpaCourses, prevCredits, prevCgpa]);

  // -------------------------------------------------------------------------
  // 8. Percentage Calculator
  // -------------------------------------------------------------------------
  const [pctX, setPctX] = useState(25);
  const [pctY, setPctY] = useState(400);
  const [pctFrom, setPctFrom] = useState(120);
  const [pctTo, setPctTo] = useState(150);
  const [pctObtained, setPctObtained] = useState(680);
  const [pctMax, setPctMax] = useState(800);

  // -------------------------------------------------------------------------
  // 9. Salary Calculator (BD Govt Pay Scale 2015 + Private)
  // -------------------------------------------------------------------------
  const [salaryMode, setSalaryMode] = useState<'govt' | 'private'>('govt');
  const [selectedGrade, setSelectedGrade] = useState(9);
  const [basicPay, setBasicPay] = useState(22000);
  const [postingArea, setPostingArea] = useState<'dhaka' | 'city' | 'other'>('dhaka');
  const [medicalAllowance, setMedicalAllowance] = useState(1500);
  const [educationAllowance, setEducationAllowance] = useState(0);
  const [tiffinConveyance, setTiffinConveyance] = useState(0);
  const [pfDeductionPct, setPfDeductionPct] = useState(10);
  const [otherDeduction, setOtherDeduction] = useState(500);

  const selectedGradeMeta = useMemo(
    () => BD_GRADE_SCALE_2015.find((g) => g.grade === selectedGrade) ?? BD_GRADE_SCALE_2015[8],
    [selectedGrade],
  );

  const handleGradeChange = (grade: number) => {
    setSelectedGrade(grade);
    const meta = BD_GRADE_SCALE_2015.find((g) => g.grade === grade);
    if (meta) {
      setBasicPay(meta.defaultBasic);
      setTiffinConveyance(grade >= 11 ? 200 : 0);
    }
  };

  const salaryBreakdown = useMemo(() => {
    const houseRentPct =
      salaryMode === 'govt' ? estimateHouseRentPct(basicPay, postingArea) : 50;
    const houseRent = Math.round((basicPay * houseRentPct) / 100);
    const gross =
      basicPay + houseRent + medicalAllowance + educationAllowance + tiffinConveyance;
    const pfAmount = Math.round((basicPay * pfDeductionPct) / 100);
    const net = Math.max(0, gross - pfAmount - otherDeduction);
    return { houseRentPct, houseRent, gross, pfAmount, net };
  }, [
    salaryMode,
    basicPay,
    postingArea,
    medicalAllowance,
    educationAllowance,
    tiffinConveyance,
    pfDeductionPct,
    otherDeduction,
  ]);

  // -------------------------------------------------------------------------
  // 10. Work Experience Calculator
  // -------------------------------------------------------------------------
  const [expRows, setExpRows] = useState<ExperienceRow[]>([
    {
      id: 'e1',
      organization: 'প্রতিষ্ঠান ক / Company A',
      role: 'Officer',
      startDate: '2021-01-01',
      endDate: '2023-06-30',
    },
    {
      id: 'e2',
      organization: 'প্রতিষ্ঠান খ / Company B',
      role: 'Senior Officer',
      startDate: '2023-08-01',
      endDate: new Date().toISOString().slice(0, 10),
    },
  ]);

  const totalExperience = useMemo(() => {
    let totalDays = 0;
    const details = expRows.map((row) => {
      const diff = computeCalendarDiff(row.startDate, row.endDate);
      if (diff.valid) totalDays += diff.totalDays;
      return { row, diff };
    });
    const years = Math.floor(totalDays / 365);
    const remAfterYears = totalDays % 365;
    const months = Math.floor(remAfterYears / 30);
    const days = remAfterYears % 30;
    return { details, years, months, days, totalDays };
  }, [expRows]);

  // -------------------------------------------------------------------------
  // 11. Study Routine Maker
  // -------------------------------------------------------------------------
  const [routineTitle, setRoutineTitle] = useState('বিসিএস ও সরকারি চাকরি প্রস্তুতি রুটিন');
  const [routineRows, setRoutineRows] = useState<RoutineRow[]>([
    { id: 'r1', day: 'প্রতিদিন (Daily)', timeRange: '06:30 – 08:30 AM', subject: 'বাংলা ও সাহিত্য', topic: 'ব্যাকরণ ও প্রাচীন যুগ', hours: 2 },
    { id: 'r2', day: 'প্রতিদিন (Daily)', timeRange: '10:00 – 12:30 PM', subject: 'ইংরেজি', topic: 'Grammar & Vocabulary', hours: 2.5 },
    { id: 'r3', day: 'প্রতিদিন (Daily)', timeRange: '04:00 – 06:00 PM', subject: 'গণিত ও মানসিক দক্ষতা', topic: 'পাটিগণিত ও জ্যামিতি', hours: 2 },
    { id: 'r4', day: 'প্রতিদিন (Daily)', timeRange: '08:30 – 10:30 PM', subject: 'সাধারণ জ্ঞান ও বিজ্ঞান', topic: 'বাংলাদেশ বিষয়াবলি ও সংবিধান', hours: 2 },
  ]);

  const totalRoutineHours = useMemo(
    () => Number(routineRows.reduce((s, r) => s + (Number.isFinite(r.hours) ? r.hours : 0), 0).toFixed(1)),
    [routineRows],
  );

  const exportRoutinePdf = async () => {
    setBusyPdf(true);
    try {
      const pdfBytes = await renderStructuredDocumentToPdf({
        title: routineTitle || 'Study Routine',
        subtitle: `${isBn ? 'মোট স্লট' : 'Slots'}: ${routineRows.length} · ${isBn ? 'মোট ঘণ্টা' : 'Total Hours'}: ${totalRoutineHours}`,
        footerText: 'Career Desk · Study Routine',
        sections: [
          {
            heading: isBn ? 'দৈনিক / সাপ্তাহিক সময়সূচি' : 'Study Schedule',
            body: routineRows
              .map(
                (r, idx) =>
                  `${idx + 1}. [${r.day}] ${r.timeRange} — ${r.subject} (${r.topic}) · ${r.hours} ঘন্টা`,
              )
              .join('\n'),
          },
        ],
      });
      downloadUint8Array(pdfBytes, `study-routine-${Date.now()}.pdf`);
    } finally {
      setBusyPdf(false);
    }
  };

  // -------------------------------------------------------------------------
  // 12. Live Exam Countdown
  // -------------------------------------------------------------------------
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [newCountdownTitle, setNewCountdownTitle] = useState('');
  const [newCountdownDate, setNewCountdownDate] = useState('');
  const [newCountdownNotes, setNewCountdownNotes] = useState('');

  useEffect(() => {
    if (toolId !== 'career-countdown') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [toolId]);

  const addCountdown = () => {
    if (!newCountdownTitle.trim() || !newCountdownDate) return;
    const next: ExamCountdownRecord[] = [
      ...countdowns,
      {
        id: crypto.randomUUID(),
        title: newCountdownTitle.trim(),
        targetIso: newCountdownDate,
        notes: newCountdownNotes.trim(),
      },
    ];
    onSaveCountdowns(next);
    setNewCountdownTitle('');
    setNewCountdownDate('');
    setNewCountdownNotes('');
  };

  // -------------------------------------------------------------------------
  // 13. Admit Card Organizer
  // -------------------------------------------------------------------------
  const [admitForm, setAdmitForm] = useState<Omit<AdmitCardRecord, 'id'>>({
    examName: '',
    organization: '',
    postName: '',
    rollNumber: '',
    regNumber: '',
    examDate: '',
    examTime: '',
    centerName: '',
    notes: '',
  });
  const [editingAdmitId, setEditingAdmitId] = useState<string | null>(null);

  const saveAdmitCard = () => {
    if (!admitForm.examName.trim() && !admitForm.rollNumber.trim()) return;
    if (editingAdmitId) {
      onSaveAdmitCards(
        admitCards.map((c) => (c.id === editingAdmitId ? { id: editingAdmitId, ...admitForm } : c)),
      );
      setEditingAdmitId(null);
    } else {
      onSaveAdmitCards([{ id: crypto.randomUUID(), ...admitForm }, ...admitCards]);
    }
    setAdmitForm({
      examName: '',
      organization: '',
      postName: '',
      rollNumber: '',
      regNumber: '',
      examDate: '',
      examTime: '',
      centerName: '',
      notes: '',
    });
  };

  const exportAdmitCardsPdf = async () => {
    if (admitCards.length === 0) return;
    setBusyPdf(true);
    try {
      const pdfBytes = await renderStructuredDocumentToPdf({
        title: isBn ? 'প্রবেশপত্রের তথ্য তালিকা' : 'Admit Card Summary Sheet',
        subtitle: `${isBn ? 'মোট সংরক্ষিত প্রবেশপত্র' : 'Saved Records'}: ${admitCards.length}`,
        footerText: 'Career Desk · Admit Card Organizer',
        sections: admitCards.map((c, idx) => ({
          heading: `${idx + 1}. ${c.examName || 'Exam'} ${c.postName ? `(${c.postName})` : ''}`,
          body: [
            c.organization ? `${isBn ? 'প্রতিষ্ঠান' : 'Organization'}: ${c.organization}` : '',
            `${isBn ? 'রোল নম্বর' : 'Roll'}: ${c.rollNumber || '—'} · ${isBn ? 'রেজিস্ট্রেশন' : 'Reg'}: ${c.regNumber || '—'}`,
            `${isBn ? 'তারিখ ও সময়' : 'Date & Time'}: ${c.examDate || '—'} ${c.examTime || ''}`,
            c.centerName ? `${isBn ? 'পরীক্ষার কেন্দ্র' : 'Center'}: ${c.centerName}` : '',
            c.notes ? `${isBn ? 'নোট' : 'Notes'}: ${c.notes}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        })),
      });
      downloadUint8Array(pdfBytes, `admit-cards-summary-${Date.now()}.pdf`);
    } finally {
      setBusyPdf(false);
    }
  };

  // =========================================================================
  // Render matching Career Tool
  // =========================================================================
  if (toolId === 'career-photo-signature-resizer') {
    return <TeletalkResizerSection />;
  }

  if (toolId === 'career-app-writer') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={isBn ? 'আবেদনের ভাষা' : 'Letter Language'}
              value={appLang}
              onChange={(e) => handleTemplateSwitch(e.target.value as 'bn' | 'en', appTemplate)}
            >
              <option value="bn">বাংলা</option>
              <option value="en">English</option>
            </Select>
            <Select
              label={isBn ? 'টেমপ্লেট ধরন' : 'Template Type'}
              value={appTemplate}
              onChange={(e) =>
                handleTemplateSwitch(appLang, e.target.value as 'govt' | 'private' | 'primary')
              }
            >
              <option value="govt">{isBn ? 'সরকারি চাকরি / বিসিএস' : 'Govt / Public Sector'}</option>
              <option value="primary">{isBn ? 'প্রাথমিক / শিক্ষক নিয়োগ' : 'Teaching / Education'}</option>
              <option value="private">{isBn ? 'বেসরকারি / কর্পোরেট' : 'Private / Corporate'}</option>
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={isBn ? 'প্রাপকের পদবি' : 'Recipient Title'}
              value={recipientTitle}
              onChange={(e) => setRecipientTitle(e.target.value)}
            />
            <Input
              label={isBn ? 'প্রতিষ্ঠানের নাম' : 'Organization Name'}
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
            />
          </div>
          <Input
            label={isBn ? 'প্রতিষ্ঠানের ঠিকানা' : 'Organization Address'}
            value={orgAddress}
            onChange={(e) => setOrgAddress(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={isBn ? 'পদের নাম' : 'Applied Post'}
              value={postName}
              onChange={(e) => setPostName(e.target.value)}
            />
            <Input
              label={isBn ? 'বিজ্ঞপ্তির স্মারক / সূত্র' : 'Circular Ref / Date'}
              value={circularMemo}
              onChange={(e) => setCircularMemo(e.target.value)}
            />
          </div>
          <Textarea
            label={isBn ? 'যোগ্যতা ও সারসংক্ষেপ' : 'Qualifications Summary'}
            rows={3}
            value={applicantSummary}
            onChange={(e) => setApplicantSummary(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={isBn ? 'আবেদনকারীর নাম' : 'Your Name'}
              value={applicantName}
              onChange={(e) => setApplicantName(e.target.value)}
            />
            <Input
              label={isBn ? 'মোবাইল' : 'Mobile'}
              value={applicantPhone}
              onChange={(e) => setApplicantPhone(e.target.value)}
            />
            <Input
              label={isBn ? 'ইমেইল' : 'Email'}
              value={applicantEmail}
              onChange={(e) => setApplicantEmail(e.target.value)}
            />
          </div>
        </Card>

        <Card className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'প্রস্তুতকৃত আবেদনপত্র' : 'Generated Application Letter'}
            </h3>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={copiedId === 'letter' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                onClick={() => void markCopied('letter', generatedLetterText)}
              >
                {copiedId === 'letter' ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}
              </Button>
              <Button
                size="sm"
                icon={busyPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                disabled={busyPdf}
                onClick={() => void exportLetterPdf()}
              >
                {isBn ? 'PDF ডাউনলোড' : 'Export PDF'}
              </Button>
            </div>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-4 text-[13.5px] leading-[1.7] text-[#0F172A] dark:text-[#F8FAFC] font-sans max-h-[540px] overflow-auto">
            {generatedLetterText}
          </pre>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-biodata') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <Select
              value={bioLang}
              onChange={(e) => setBioLang(e.target.value as 'bn' | 'en')}
              className="w-40"
            >
              <option value="bn">বাংলা বায়োডাটা</option>
              <option value="en">English Bio Data</option>
            </Select>
            <div className="flex items-center gap-2">
              <input
                ref={bioPhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleBioPhotoUpload(e.target.files)}
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<ImagePlus className="h-4 w-4" />}
                onClick={() => bioPhotoRef.current?.click()}
              >
                {bioPhotoUrl ? (isBn ? 'ছবি পরিবর্তন' : 'Change Photo') : isBn ? 'পাসপোর্ট ছবি যোগ' : 'Add Photo'}
              </Button>
              {bioPhotoUrl && (
                <Button variant="ghost" size="sm" onClick={() => setBioPhotoUrl(null)}>
                  {isBn ? 'সরান' : 'Remove'}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label={isBn ? 'নাম' : 'Full Name'} value={bioName} onChange={(e) => setBioName(e.target.value)} />
            <Input label={isBn ? 'পিতার নাম' : "Father's Name"} value={bioFather} onChange={(e) => setBioFather(e.target.value)} />
            <Input label={isBn ? 'মাতার নাম' : "Mother's Name"} value={bioMother} onChange={(e) => setBioMother(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input type="date" label={isBn ? 'জন্ম তারিখ' : 'Date of Birth'} value={bioDob} onChange={(e) => setBioDob(e.target.value)} />
            <Input label={isBn ? 'লিঙ্গ' : 'Gender'} value={bioGender} onChange={(e) => setBioGender(e.target.value)} />
            <Input label={isBn ? 'বৈবাহিক অবস্থা' : 'Marital'} value={bioMarital} onChange={(e) => setBioMarital(e.target.value)} />
            <Input label={isBn ? 'ধর্ম' : 'Religion'} value={bioReligion} onChange={(e) => setBioReligion(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input label={isBn ? 'জাতীয়তা' : 'Nationality'} value={bioNationality} onChange={(e) => setBioNationality(e.target.value)} />
            <Input label={isBn ? 'NID নম্বর' : 'NID Number'} value={bioNid} onChange={(e) => setBioNid(e.target.value)} />
            <Input label={isBn ? 'মোবাইল' : 'Phone'} value={bioPhone} onChange={(e) => setBioPhone(e.target.value)} />
            <Input label={isBn ? 'ইমেইল' : 'Email'} value={bioEmail} onChange={(e) => setBioEmail(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label={isBn ? 'বর্তমান ঠিকানা' : 'Present Address'} value={bioPresentAddr} onChange={(e) => setBioPresentAddr(e.target.value)} />
            <Input label={isBn ? 'স্থায়ী ঠিকানা' : 'Permanent Address'} value={bioPermanentAddr} onChange={(e) => setBioPermanentAddr(e.target.value)} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {isBn ? 'শিক্ষাগত যোগ্যতা' : 'Academic Qualifications'}
              </p>
              <Button
                variant="secondary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setEduRows((prev) => [
                    ...prev,
                    { id: crypto.randomUUID(), exam: 'Degree', boardOrUni: 'Board / University', year: '2024', result: 'GPA / CGPA' },
                  ])
                }
              >
                {isBn ? 'সারি যোগ' : 'Add Row'}
              </Button>
            </div>
            <div className="space-y-2">
              {eduRows.map((row) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    value={row.exam}
                    onChange={(e) =>
                      setEduRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, exam: e.target.value } : r)))
                    }
                    placeholder={isBn ? 'পরীক্ষা' : 'Exam'}
                    className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[12.5px]"
                  />
                  <input
                    value={row.boardOrUni}
                    onChange={(e) =>
                      setEduRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, boardOrUni: e.target.value } : r)),
                      )
                    }
                    placeholder={isBn ? 'বোর্ড/বিশ্ববিদ্যালয়' : 'Board/Uni'}
                    className="col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[12.5px]"
                  />
                  <input
                    value={row.year}
                    onChange={(e) =>
                      setEduRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, year: e.target.value } : r)))
                    }
                    placeholder={isBn ? 'সাল' : 'Year'}
                    className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[12.5px]"
                  />
                  <input
                    value={row.result}
                    onChange={(e) =>
                      setEduRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, result: e.target.value } : r)))
                    }
                    placeholder={isBn ? 'ফলাফল' : 'Result'}
                    className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => setEduRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg flex justify-center"
                    aria-label="Remove row"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <Input label={isBn ? 'ক্যারিয়ার উদ্দেশ্য' : 'Career Objective'} value={bioObjective} onChange={(e) => setBioObjective(e.target.value)} />
          <Input label={isBn ? 'দক্ষতা (Skills)' : 'Skills'} value={bioSkills} onChange={(e) => setBioSkills(e.target.value)} />
        </Card>

        <Card className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'বায়োডাটা প্রিভিউ' : 'Biodata Preview'}
            </h3>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={copiedId === 'bio' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                onClick={() => void markCopied('bio', bioPreviewText)}
              >
                {copiedId === 'bio' ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}
              </Button>
              <Button
                size="sm"
                icon={busyPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                disabled={busyPdf}
                onClick={() => void exportBiodataPdf()}
              >
                {isBn ? 'PDF তৈরি করুন' : 'Download PDF'}
              </Button>
            </div>
          </div>
          {bioPhotoUrl && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
              <img src={bioPhotoUrl} alt="Portrait" className="h-16 w-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700" />
              <div className="text-[12.5px] text-[#334155] dark:text-[#CBD5E1]">
                <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{bioName}</p>
                <p>{isBn ? 'ছবিটি PDF বায়োডাটার উপরের ডান কোণে যুক্ত হবে।' : 'Photo will be placed at top-right of the PDF.'}</p>
              </div>
            </div>
          )}
          <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-4 text-[13px] leading-[1.65] text-[#0F172A] dark:text-[#F8FAFC] font-sans max-h-[560px] overflow-auto">
            {bioPreviewText}
          </pre>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-age') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 space-y-4">
          <Input type="date" label={isBn ? 'জন্ম তারিখ (DOB)' : 'Date of Birth'} value={ageDob} onChange={(e) => setAgeDob(e.target.value)} />
          <Input type="date" label={isBn ? 'বিজ্ঞপ্তির নির্ধারিত তারিখ (Cutoff)' : 'Circular Cutoff Date'} value={ageCutoff} onChange={(e) => setAgeCutoff(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAgeCutoff(new Date().toISOString().slice(0, 10))}>
              {isBn ? 'আজকের তারিখ' : 'Today'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setAgeCutoff('2020-03-25')}>
              {isBn ? '২৫-০৩-২০২০ (কোভিড প্রজ্ঞাপন)' : '2020-03-25'}
            </Button>
          </div>
          <Input
            type="number"
            min={18}
            max={65}
            label={isBn ? 'সর্বোচ্চ বয়সসীমা (বছর)' : 'Max Age Limit (Years)'}
            value={maxAgeLimit}
            onChange={(e) => setMaxAgeLimit(Math.max(18, Number(e.target.value) || 32))}
          />
          <div className="flex gap-2">
            {[30, 32, 35].map((lim) => (
              <Button
                key={lim}
                variant={maxAgeLimit === lim ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setMaxAgeLimit(lim)}
              >
                {localizeDigits(lim, language)} {isBn ? 'বছর' : 'Yrs'}
              </Button>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7 flex flex-col justify-center space-y-4">
          {ageDiff.valid ? (
            <>
              <div>
                <p className="text-[13px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {isBn ? 'সঠিক বয়স' : 'Exact Age on Cutoff Date'}
                </p>
                <p className="mt-1 text-[28px] sm:text-[32px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                  {localizeDigits(ageDiff.years, language)} {isBn ? 'বছর' : 'Years'}{' '}
                  {localizeDigits(ageDiff.months, language)} {isBn ? 'মাস' : 'Months'}{' '}
                  {localizeDigits(ageDiff.days, language)} {isBn ? 'দিন' : 'Days'}
                </p>
                <p className="mt-1 text-[13.5px] text-[#475569] dark:text-[#CBD5E1] tabular-nums">
                  {isBn ? 'মোট দিন:' : 'Total days:'} {localizeDigits(ageDiff.totalDays.toLocaleString(), language)}
                </p>
              </div>
              <div
                className={`rounded-xl border p-4 text-[14px] font-semibold ${
                  isAgeEligible
                    ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300'
                }`}
              >
                {isAgeEligible
                  ? isBn
                    ? `আবেদনযোগ্য (সর্বোচ্চ ${localizeDigits(maxAgeLimit, language)} বছর সীমার মধ্যে)`
                    : `Eligible (within ${maxAgeLimit} years limit)`
                  : isBn
                    ? `বয়সসীমা অতিক্রম করেছে (${localizeDigits(maxAgeLimit, language)} বছরের বেশি)`
                    : `Exceeds maximum age limit (${maxAgeLimit} years)`}
              </div>
            </>
          ) : (
            <p className="text-[14px] text-rose-600 dark:text-rose-400">
              {isBn
                ? 'সঠিক জন্ম তারিখ ও কাটঅফ তারিখ নির্বাচন করুন (জন্ম তারিখ অবশ্যই আগের হতে হবে)।'
                : 'Select valid Date of Birth before Cutoff Date.'}
            </p>
          )}
        </Card>
      </div>
    );
  }

  if (toolId === 'career-fee') {
    const presets: Array<{ label: string; baseFee: number; vat: number }> = [
      { label: 'গ্রেড ৯ / প্রিলি (২০০ টাকা + টেলিটক ভ্যাট)', baseFee: 200, vat: 11.5 },
      { label: 'গ্রেড ১১–১৬ (১০০ টাকা + ভ্যাট)', baseFee: 100, vat: 12 },
      { label: 'গ্রেড ১৭–২০ (৫০ টাকা + ভ্যাট)', baseFee: 50, vat: 12 },
      { label: 'বিসিএস প্রিলি (৭০০ টাকা)', baseFee: 700, vat: 0 },
    ];
    return (
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'আবেদন ফি তালিকা' : 'Application Fee Items'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <Button
                  key={p.label}
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setFeeRows((prev) => [
                      ...prev,
                      { id: crypto.randomUUID(), label: p.label, baseFee: p.baseFee, teletalkVatPct: p.vat, extras: 15 },
                    ])
                  }
                >
                  + {p.baseFee}৳
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {feeRows.map((row) => {
              const rowTotal = row.baseFee + Math.round((row.baseFee * row.teletalkVatPct) / 100) + row.extras;
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-slate-200 dark:border-slate-700 p-3"
                >
                  <div className="sm:col-span-4">
                    <Input
                      label={isBn ? 'বিজ্ঞপ্তির নাম' : 'Circular / Grade'}
                      value={row.label}
                      onChange={(e) =>
                        setFeeRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r)))
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      min={0}
                      label={isBn ? 'মূল ফি (৳)' : 'Base Fee'}
                      value={row.baseFee}
                      onChange={(e) =>
                        setFeeRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, baseFee: Number(e.target.value) || 0 } : r)),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      min={0}
                      step={0.5}
                      label={isBn ? 'SMS চার্জ (%)' : 'SMS VAT (%)'}
                      value={row.teletalkVatPct}
                      onChange={(e) =>
                        setFeeRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, teletalkVatPct: Number(e.target.value) || 0 } : r,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      min={0}
                      label={isBn ? 'অতিরিক্ত (ছবি/কুরিয়ার)' : 'Extras (৳)'}
                      value={row.extras}
                      onChange={(e) =>
                        setFeeRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, extras: Number(e.target.value) || 0 } : r)),
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between gap-2 pb-1">
                    <span className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      ৳{localizeDigits(rowTotal, language)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFeeRows((prev) => prev.filter((r) => r.id !== row.id))}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{isBn ? 'মোট মূল ফি' : 'Base Fee'}</p>
            <p className="text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
              ৳{localizeDigits(feeTotals.base, language)}
            </p>
          </Card>
          <Card>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{isBn ? 'টেলিটক/SMS চার্জ' : 'SMS Charge'}</p>
            <p className="text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
              ৳{localizeDigits(feeTotals.vat, language)}
            </p>
          </Card>
          <Card>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{isBn ? 'অতিরিক্ত খরচ' : 'Extras'}</p>
            <p className="text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
              ৳{localizeDigits(feeTotals.extras, language)}
            </p>
          </Card>
          <Card className="border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10">
            <p className="text-[12px] font-semibold text-indigo-700 dark:text-indigo-300">
              {isBn ? 'সর্বমোট আবেদন খরচ' : 'Grand Total'}
            </p>
            <p className="text-[22px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
              ৳{localizeDigits(feeTotals.grand, language)}
            </p>
          </Card>
        </div>
      </div>
    );
  }

  if (toolId === 'career-marks') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              min={1}
              label={isBn ? 'মোট প্রশ্ন' : 'Total Questions'}
              value={totalMcq}
              onChange={(e) => setTotalMcq(Math.max(1, Number(e.target.value) || 1))}
            />
            <Input
              type="number"
              min={0.5}
              step={0.5}
              label={isBn ? 'প্রতি প্রশ্নের নম্বর' : 'Marks / Right'}
              value={marksPerRight}
              onChange={(e) => setMarksPerRight(Math.max(0.5, Number(e.target.value) || 1))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              min={0}
              label={isBn ? 'সঠিক উত্তর' : 'Correct Answers'}
              value={rightAns}
              onChange={(e) => setRightAns(Math.max(0, Number(e.target.value) || 0))}
            />
            <Input
              type="number"
              min={0}
              label={isBn ? 'ভুল উত্তর' : 'Wrong Answers'}
              value={wrongAns}
              onChange={(e) => setWrongAns(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label={isBn ? 'নেগেটিভ মার্কিং' : 'Negative Marking'}
              value={String(negPenalty)}
              onChange={(e) => setNegPenalty(Number(e.target.value))}
            >
              <option value="0">0 (No Negative)</option>
              <option value="0.25">-0.25 (Bank / 1:4)</option>
              <option value="0.5">-0.50 (BCS / 1:2)</option>
              <option value="1">-1.00</option>
            </Select>
            <Input
              type="number"
              min={1}
              max={100}
              label={isBn ? 'পাস নম্বর (%)' : 'Pass Mark (%)'}
              value={passPercent}
              onChange={(e) => setPassPercent(Math.max(1, Math.min(100, Number(e.target.value) || 40)))}
            />
          </div>
        </Card>

        <Card className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{isBn ? 'মোট প্রাপ্ত (কাটা বাদে আগে)' : 'Gross Score'}</p>
              <p className="text-[20px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                {localizeDigits(examMarksSummary.gross, language)}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 p-3">
              <p className="text-[12px] text-rose-600 dark:text-rose-400">{isBn ? 'নেগেটিভ কাটা' : 'Negative Deducted'}</p>
              <p className="text-[20px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                -{localizeDigits(examMarksSummary.deduction, language)}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10 p-3">
              <p className="text-[12px] font-semibold text-indigo-700 dark:text-indigo-300">{isBn ? 'চূড়ান্ত নিট নম্বর' : 'Net Marks'}</p>
              <p className="text-[24px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                {localizeDigits(examMarksSummary.net, language)} / {localizeDigits(examMarksSummary.maxScore, language)}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-[13px] text-[#475569] dark:text-[#CBD5E1] tabular-nums">
            <p>{isBn ? 'উত্তর দিয়েছেন:' : 'Answered:'} <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{localizeDigits(examMarksSummary.answered, language)}</strong></p>
            <p>{isBn ? 'সঠিকতার হার:' : 'Accuracy:'} <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{localizeDigits(examMarksSummary.accuracy, language)}%</strong></p>
            <p>{isBn ? 'শতকরা নম্বর:' : 'Score %:'} <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{localizeDigits(examMarksSummary.pct, language)}%</strong></p>
          </div>
          <div
            className={`rounded-xl border p-3.5 text-[14px] font-semibold ${
              examMarksSummary.passed
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            {examMarksSummary.passed
              ? isBn
                ? 'উত্তীর্ণ (পাস নম্বর অতিক্রম করেছে)'
                : 'Passed (Above threshold)'
              : isBn
                ? 'কাঙ্ক্ষিত পাস নম্বরের নিচে'
                : 'Below pass threshold'}
          </div>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-gpa') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'বিষয়ভিত্তিক গ্রেড (SSC / HSC ৫.০০ স্কেল)' : 'Subjects & Grades (5.00 Scale)'}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setGpaSubjects((prev) => [
                  ...prev,
                  { id: crypto.randomUUID(), name: `বিষয় ${prev.length + 1}`, gradePoint: 5.0, isFourthSubject: false },
                ])
              }
            >
              {isBn ? 'বিষয় যোগ' : 'Add Subject'}
            </Button>
          </div>
          <div className="space-y-2">
            {gpaSubjects.map((sub) => (
              <div key={sub.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  value={sub.name}
                  onChange={(e) =>
                    setGpaSubjects((prev) => prev.map((s) => (s.id === sub.id ? { ...s, name: e.target.value } : s)))
                  }
                  className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-[13px]"
                />
                <select
                  value={sub.gradePoint}
                  onChange={(e) =>
                    setGpaSubjects((prev) =>
                      prev.map((s) => (s.id === sub.id ? { ...s, gradePoint: Number(e.target.value) } : s)),
                    )
                  }
                  className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[13px]"
                >
                  {SSC_GRADE_POINTS.map((gp) => (
                    <option key={gp.label} value={gp.point}>
                      {gp.label}
                    </option>
                  ))}
                </select>
                <label className="col-span-3 flex items-center gap-1.5 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={sub.isFourthSubject}
                    onChange={(e) =>
                      setGpaSubjects((prev) =>
                        prev.map((s) =>
                          s.id === sub.id
                            ? { ...s, isFourthSubject: e.target.checked }
                            : e.target.checked
                              ? { ...s, isFourthSubject: false }
                              : s,
                        ),
                      )
                    }
                  />
                  {isBn ? '৪র্থ বিষয়' : '4th Sub'}
                </label>
                <button
                  type="button"
                  onClick={() => setGpaSubjects((prev) => prev.filter((s) => s.id !== sub.id))}
                  className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg flex justify-center"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-4 space-y-3 flex flex-col justify-center">
          <p className="text-[13px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            {isBn ? 'চূড়ান্ত GPA (৪র্থ বিষয়সহ)' : 'Final GPA (with 4th Subject)'}
          </p>
          <p className="text-[36px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {gpaResult.failed ? 'F (0.00)' : localizeDigits(gpaResult.gpa.toFixed(2), language)}
          </p>
          <div className="space-y-1 text-[13px] text-[#475569] dark:text-[#CBD5E1] tabular-nums">
            <p>
              {isBn ? '৪র্থ বিষয় ছাড়া GPA:' : 'Without 4th Subject:'}{' '}
              <strong>{localizeDigits(gpaResult.withoutFourth.toFixed(2), language)}</strong>
            </p>
            <p>
              {isBn ? '৪র্থ বিষয় বোনাস পয়েন্ট:' : '4th Subject Bonus:'}{' '}
              <strong>+{localizeDigits(gpaResult.bonus.toFixed(2), language)}</strong>
            </p>
          </div>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-cgpa') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-8 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              min={0}
              step={0.5}
              label={isBn ? 'আগের সম্পন্ন ক্রেডিট (ঐচ্ছিক)' : 'Previous Credits (Optional)'}
              value={prevCredits}
              onChange={(e) => setPrevCredits(Math.max(0, Number(e.target.value) || 0))}
            />
            <Input
              type="number"
              min={0}
              max={4}
              step={0.01}
              label={isBn ? 'আগের CGPA' : 'Previous CGPA'}
              value={prevCgpa}
              onChange={(e) => setPrevCgpa(Math.max(0, Math.min(4, Number(e.target.value) || 0)))}
            />
          </div>
          <div className="flex items-center justify-between pt-1">
            <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'বর্তমান সেমিস্টারের কোর্সসমূহ' : 'Current Semester Courses'}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setCgpaCourses((prev) => [
                  ...prev,
                  { id: crypto.randomUUID(), course: `Course ${prev.length + 1}`, credits: 3, gradePoint: 3.5 },
                ])
              }
            >
              {isBn ? 'কোর্স যোগ' : 'Add Course'}
            </Button>
          </div>
          <div className="space-y-2">
            {cgpaCourses.map((c) => (
              <div key={c.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  value={c.course}
                  onChange={(e) =>
                    setCgpaCourses((prev) => prev.map((x) => (x.id === c.id ? { ...x, course: e.target.value } : x)))
                  }
                  placeholder="Course"
                  className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-[13px]"
                />
                <input
                  type="number"
                  step={0.5}
                  min={0.5}
                  value={c.credits}
                  onChange={(e) =>
                    setCgpaCourses((prev) =>
                      prev.map((x) => (x.id === c.id ? { ...x, credits: Number(e.target.value) || 0 } : x)),
                    )
                  }
                  className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[13px]"
                />
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  max={4}
                  value={c.gradePoint}
                  onChange={(e) =>
                    setCgpaCourses((prev) =>
                      prev.map((x) => (x.id === c.id ? { ...x, gradePoint: Number(e.target.value) || 0 } : x)),
                    )
                  }
                  className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => setCgpaCourses((prev) => prev.filter((x) => x.id !== c.id))}
                  className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg flex justify-center"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-4 space-y-4 flex flex-col justify-center">
          <div>
            <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8]">
              {isBn ? 'সেমিস্টার GPA' : 'Semester GPA'}
            </p>
            <p className="text-[28px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
              {localizeDigits(cgpaResult.semGpa.toFixed(2), language)} / 4.00
            </p>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
            <p className="text-[12.5px] font-semibold text-indigo-700 dark:text-indigo-300">
              {isBn ? 'সর্বমোট Cumulative CGPA' : 'Cumulative CGPA'}
            </p>
            <p className="text-[36px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {localizeDigits(cgpaResult.cumulative.toFixed(2), language)}
            </p>
            <p className="text-[12.5px] text-[#475569] dark:text-[#CBD5E1] tabular-nums">
              {isBn ? 'মোট ক্রেডিট:' : 'Total Credits:'} {localizeDigits(cgpaResult.totalCredits, language)}
            </p>
          </div>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-percentage') {
    const pctResult1 = Number(((pctX / 100) * pctY).toFixed(2));
    const pctChange = pctFrom !== 0 ? Number((((pctTo - pctFrom) / pctFrom) * 100).toFixed(2)) : 0;
    const examPct = pctMax > 0 ? Number(((pctObtained / pctMax) * 100).toFixed(2)) : 0;
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="space-y-3">
          <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? '১. Y-এর X% কত?' : '1. What is X% of Y?'}
          </h3>
          <Input type="number" label="X (%)" value={pctX} onChange={(e) => setPctX(Number(e.target.value) || 0)} />
          <Input type="number" label="Y" value={pctY} onChange={(e) => setPctY(Number(e.target.value) || 0)} />
          <p className="text-[22px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
            = {localizeDigits(pctResult1, language)}
          </p>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? '২. শতকরা বৃদ্ধি বা হ্রাস' : '2. Percentage Change'}
          </h3>
          <Input type="number" label={isBn ? 'পূর্বের মান' : 'From'} value={pctFrom} onChange={(e) => setPctFrom(Number(e.target.value) || 0)} />
          <Input type="number" label={isBn ? 'নতুন মান' : 'To'} value={pctTo} onChange={(e) => setPctTo(Number(e.target.value) || 0)} />
          <p className="text-[22px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {pctChange >= 0 ? '+' : ''}
            {localizeDigits(pctChange, language)}%
          </p>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? '৩. প্রাপ্ত নম্বরের শতকরা হার' : '3. Marks Percentage'}
          </h3>
          <Input type="number" label={isBn ? 'প্রাপ্ত নম্বর' : 'Obtained'} value={pctObtained} onChange={(e) => setPctObtained(Number(e.target.value) || 0)} />
          <Input type="number" label={isBn ? 'মোট নম্বর' : 'Total Marks'} value={pctMax} onChange={(e) => setPctMax(Number(e.target.value) || 1)} />
          <p className="text-[22px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {localizeDigits(examPct, language)}%
          </p>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-salary') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-6 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={isBn ? 'হিসাবের ধরন' : 'Salary Mode'}
              value={salaryMode}
              onChange={(e) => setSalaryMode(e.target.value as 'govt' | 'private')}
            >
              <option value="govt">{isBn ? 'সরকারি জাতীয় বেতন স্কেল ২০১৫' : 'BD Govt Pay Scale 2015'}</option>
              <option value="private">{isBn ? 'বেসরকারি / কাস্টম বেতন' : 'Private / Custom'}</option>
            </Select>
            {salaryMode === 'govt' && (
              <Select
                label={isBn ? 'গ্রেড নির্বাচন (১–২০)' : 'Select Grade (1–20)'}
                value={String(selectedGrade)}
                onChange={(e) => handleGradeChange(Number(e.target.value))}
              >
                {BD_GRADE_SCALE_2015.map((g) => (
                  <option key={g.grade} value={g.grade}>
                    {isBn ? g.labelBn : g.labelEn}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              type="number"
              min={0}
              label={isBn ? 'মূল বেতন (Basic Pay ৳)' : 'Basic Pay (BDT)'}
              value={basicPay}
              onChange={(e) => setBasicPay(Math.max(0, Number(e.target.value) || 0))}
            />
            {salaryMode === 'govt' && (
              <Select
                label={isBn ? 'কর্মস্থল এলাকা (বাড়িভাড়া হার)' : 'Posting Area (House Rent %)'}
                value={postingArea}
                onChange={(e) => setPostingArea(e.target.value as 'dhaka' | 'city' | 'other')}
              >
                <option value="dhaka">{isBn ? 'ঢাকা মেট্রো' : 'Dhaka Metro'}</option>
                <option value="city">{isBn ? 'অন্যান্য সিটি কর্পোরেশন / সাভার-গাজীপুর' : 'Other City Corp'}</option>
                <option value="other">{isBn ? 'জেলা / উপজেলা পর্যায়' : 'District / Upazila'}</option>
              </Select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              type="number"
              min={0}
              label={isBn ? 'চিকিৎসা ভাতা (৳)' : 'Medical (৳)'}
              value={medicalAllowance}
              onChange={(e) => setMedicalAllowance(Math.max(0, Number(e.target.value) || 0))}
            />
            <Input
              type="number"
              min={0}
              label={isBn ? 'শিক্ষা সহায়ক (৳)' : 'Education (৳)'}
              value={educationAllowance}
              onChange={(e) => setEducationAllowance(Math.max(0, Number(e.target.value) || 0))}
            />
            <Input
              type="number"
              min={0}
              label={isBn ? 'টিফিন / যাতায়াত (৳)' : 'Tiffin / Conv (৳)'}
              value={tiffinConveyance}
              onChange={(e) => setTiffinConveyance(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              min={0}
              max={30}
              label={isBn ? 'ভবিষ্যৎ তহবিল (GPF/PF %)' : 'PF Deduction (%)'}
              value={pfDeductionPct}
              onChange={(e) => setPfDeductionPct(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
            />
            <Input
              type="number"
              min={0}
              label={isBn ? 'অন্যান্য কর্তন / কল্যাণ (৳)' : 'Other Deductions (৳)'}
              value={otherDeduction}
              onChange={(e) => setOtherDeduction(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
          {salaryMode === 'govt' && (
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              {isBn ? selectedGradeMeta.labelBn : selectedGradeMeta.labelEn}
            </p>
          )}
        </Card>

        <Card className="lg:col-span-6 space-y-3.5">
          <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? 'মাসিক বেতন বিবরণী' : 'Monthly Salary Breakdown'}
          </h3>
          <div className="space-y-2 text-[13.5px] text-[#334155] dark:text-[#CBD5E1] tabular-nums">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span>{isBn ? 'মূল বেতন' : 'Basic Pay'}</span>
              <span className="font-semibold">৳{localizeDigits(basicPay.toLocaleString(), language)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span>
                {isBn ? 'বাড়িভাড়া ভাতা' : 'House Rent'} ({localizeDigits(salaryBreakdown.houseRentPct, language)}%)
              </span>
              <span className="font-semibold">৳{localizeDigits(salaryBreakdown.houseRent.toLocaleString(), language)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span>{isBn ? 'চিকিৎসা + শিক্ষা + টিফিন/যাতায়াত' : 'Medical + Education + Tiffin'}</span>
              <span className="font-semibold">
                ৳{localizeDigits((medicalAllowance + educationAllowance + tiffinConveyance).toLocaleString(), language)}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-700 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              <span>{isBn ? 'মোট প্রাপ্য (Gross Salary)' : 'Gross Salary'}</span>
              <span>৳{localizeDigits(salaryBreakdown.gross.toLocaleString(), language)}</span>
            </div>
            <div className="flex justify-between py-1 text-rose-600 dark:text-rose-400">
              <span>{isBn ? 'কর্তন (GPF/PF ও অন্যান্য)' : 'Deductions (PF & Others)'}</span>
              <span>-৳{localizeDigits((salaryBreakdown.pfAmount + otherDeduction).toLocaleString(), language)}</span>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 flex items-center justify-between">
            <span className="text-[14px] font-bold text-emerald-700 dark:text-emerald-300">
              {isBn ? 'হাতে প্রাপ্য নিট বেতন (Net)' : 'Net Take-Home Salary'}
            </span>
            <span className="text-[24px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              ৳{localizeDigits(salaryBreakdown.net.toLocaleString(), language)}
            </span>
          </div>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-experience') {
    return (
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBn ? 'কর্মস্থল ও সময়কাল' : 'Employment History'}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setExpRows((prev) => [
                  ...prev,
                  {
                    id: crypto.randomUUID(),
                    organization: '',
                    role: '',
                    startDate: '2024-01-01',
                    endDate: new Date().toISOString().slice(0, 10),
                  },
                ])
              }
            >
              {isBn ? 'অভিজ্ঞতা যোগ' : 'Add Role'}
            </Button>
          </div>
          <div className="space-y-2.5">
            {totalExperience.details.map(({ row, diff }) => (
              <div
                key={row.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-slate-200 dark:border-slate-700 p-3"
              >
                <div className="sm:col-span-3">
                  <Input
                    label={isBn ? 'প্রতিষ্ঠান' : 'Organization'}
                    value={row.organization}
                    onChange={(e) =>
                      setExpRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, organization: e.target.value } : r)),
                      )
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label={isBn ? 'পদবি' : 'Designation'}
                    value={row.role}
                    onChange={(e) =>
                      setExpRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, role: e.target.value } : r)))
                    }
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    type="date"
                    label={isBn ? 'শুরুর তারিখ' : 'Start Date'}
                    value={row.startDate}
                    onChange={(e) =>
                      setExpRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, startDate: e.target.value } : r)),
                      )
                    }
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    type="date"
                    label={isBn ? 'শেষের তারিখ' : 'End Date'}
                    value={row.endDate}
                    onChange={(e) =>
                      setExpRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, endDate: e.target.value } : r)))
                    }
                  />
                </div>
                <div className="sm:col-span-1 flex items-center justify-between gap-1 pb-1">
                  <span className="text-[11.5px] font-semibold text-[#475569] dark:text-[#CBD5E1] tabular-nums">
                    {diff.valid ? `${diff.years}y ${diff.months}m` : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10">
          <p className="text-[13px] font-semibold text-indigo-700 dark:text-indigo-300">
            {isBn ? 'মোট চাকরির অভিজ্ঞতা' : 'Total Work Experience'}
          </p>
          <p className="mt-1 text-[28px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {localizeDigits(totalExperience.years, language)} {isBn ? 'বছর' : 'Years'}{' '}
            {localizeDigits(totalExperience.months, language)} {isBn ? 'মাস' : 'Months'}{' '}
            {localizeDigits(totalExperience.days, language)} {isBn ? 'দিন' : 'Days'}
          </p>
          <p className="text-[12.5px] text-[#475569] dark:text-[#CBD5E1] tabular-nums">
            ({localizeDigits(totalExperience.totalDays.toLocaleString(), language)} {isBn ? 'মোট দিন' : 'total days'})
          </p>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-routine') {
    const routineCopy = routineRows
      .map((r, i) => `${i + 1}. [${r.day}] ${r.timeRange} — ${r.subject}: ${r.topic} (${r.hours}h)`)
      .join('\n');

    return (
      <div className="space-y-4">
        <Card className="space-y-3.5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex-1 min-w-[220px]">
              <Input
                label={isBn ? 'রুটিনের শিরোনাম' : 'Routine Title'}
                value={routineTitle}
                onChange={(e) => setRoutineTitle(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setRoutineRows((prev) => [
                    ...prev,
                    { id: crypto.randomUUID(), day: 'প্রতিদিন', timeRange: '09:00 – 10:00 PM', subject: 'রিভিশন', topic: 'মডেল টেস্ট', hours: 1 },
                  ])
                }
              >
                {isBn ? 'স্লট যোগ' : 'Add Slot'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={copiedId === 'routine' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                onClick={() => void markCopied('routine', `${routineTitle}\n\n${routineCopy}`)}
              >
                {copiedId === 'routine' ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}
              </Button>
              <Button
                size="sm"
                icon={busyPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                disabled={busyPdf}
                onClick={() => void exportRoutinePdf()}
              >
                {isBn ? 'PDF তৈরি করুন' : 'Export PDF'}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {routineRows.map((row) => (
              <div key={row.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  value={row.day}
                  onChange={(e) =>
                    setRoutineRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, day: e.target.value } : r)))
                  }
                  placeholder={isBn ? 'দিন' : 'Day'}
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[12.5px]"
                />
                <input
                  value={row.timeRange}
                  onChange={(e) =>
                    setRoutineRows((prev) =>
                      prev.map((r) => (r.id === row.id ? { ...r, timeRange: e.target.value } : r)),
                    )
                  }
                  placeholder="06:30 - 08:30 AM"
                  className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[12.5px]"
                />
                <input
                  value={row.subject}
                  onChange={(e) =>
                    setRoutineRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, subject: e.target.value } : r)))
                  }
                  placeholder={isBn ? 'বিষয়' : 'Subject'}
                  className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[12.5px]"
                />
                <input
                  value={row.topic}
                  onChange={(e) =>
                    setRoutineRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, topic: e.target.value } : r)))
                  }
                  placeholder={isBn ? 'টপিক' : 'Topic'}
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-[12.5px]"
                />
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={row.hours}
                  onChange={(e) =>
                    setRoutineRows((prev) =>
                      prev.map((r) => (r.id === row.id ? { ...r, hours: Number(e.target.value) || 0 } : r)),
                    )
                  }
                  className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-[12.5px] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setRoutineRows((prev) => prev.filter((r) => r.id !== row.id))}
                  className="sm:col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg flex justify-center"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <p className="text-[13px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
            {isBn ? 'মোট পড়ার সময়:' : 'Total Study Hours:'} {localizeDigits(totalRoutineHours, language)}{' '}
            {isBn ? 'ঘণ্টা' : 'hours'}
          </p>
        </Card>
      </div>
    );
  }

  if (toolId === 'career-countdown') {
    return (
      <div className="space-y-4">
        <Card className="space-y-3">
          <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? 'নতুন পরীক্ষার কাউন্টডাউন যোগ করুন' : 'Add Exam Countdown'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <Input
                label={isBn ? 'পরীক্ষার নাম' : 'Exam Name'}
                placeholder={isBn ? 'যেমন: ৪৭তম বিসিএস প্রিলি' : 'e.g. 47th BCS Preliminary'}
                value={newCountdownTitle}
                onChange={(e) => setNewCountdownTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-4">
              <Input
                type="datetime-local"
                label={isBn ? 'তারিখ ও সময়' : 'Exam Date & Time'}
                value={newCountdownDate}
                onChange={(e) => setNewCountdownDate(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label={isBn ? 'নোট' : 'Note'}
                placeholder={isBn ? 'সিলেবাস / কেন্দ্র' : 'Optional'}
                value={newCountdownNotes}
                onChange={(e) => setNewCountdownNotes(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                className="w-full"
                icon={<Plus className="h-4 w-4" />}
                onClick={addCountdown}
                disabled={!newCountdownTitle.trim() || !newCountdownDate}
              >
                {isBn ? 'যোগ করুন' : 'Add'}
              </Button>
            </div>
          </div>
        </Card>

        {countdowns.length === 0 ? (
          <Card>
            <p className="text-[13.5px] text-[#64748B] dark:text-[#94A3B8]">
              {isBn
                ? 'এখনও কোনো পরীক্ষার কাউন্টডাউন যোগ করা হয়নি। উপরে আপনার আসন্ন পরীক্ষার তারিখ যোগ করুন।'
                : 'No countdowns yet. Add an upcoming exam above.'}
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {countdowns.map((item) => {
              const targetMs = new Date(item.targetIso).getTime();
              const diffMs = Math.max(0, targetMs - nowMs);
              const finished = Number.isNaN(targetMs) || targetMs <= nowMs;
              const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
              const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
              const mins = Math.floor((diffMs / (1000 * 60)) % 60);
              const secs = Math.floor((diffMs / 1000) % 60);

              return (
                <Card key={item.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.title}
                      </h4>
                      <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8]">
                        {new Date(item.targetIso).toLocaleString(isBn ? 'bn-BD' : 'en-GB')}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSaveCountdowns(countdowns.filter((c) => c.id !== item.id))}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {finished ? (
                    <p className="text-[14px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {isBn ? 'পরীক্ষার সময় হয়ে গেছে / সম্পন্ন' : 'Exam time reached'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 text-center">
                      {[
                        { val: days, lbl: isBn ? 'দিন' : 'Days' },
                        { val: hours, lbl: isBn ? 'ঘণ্টা' : 'Hrs' },
                        { val: mins, lbl: isBn ? 'মিনিট' : 'Min' },
                        { val: secs, lbl: isBn ? 'সেকেন্ড' : 'Sec' },
                      ].map((box) => (
                        <div
                          key={box.lbl}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 py-2.5"
                        >
                          <p className="text-[22px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums leading-tight">
                            {localizeDigits(String(box.val).padStart(2, '0'), language)}
                          </p>
                          <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                            {box.lbl}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default: 13. Admit Card Organizer ('career-admit-organizer')
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <Card className="lg:col-span-5 space-y-3">
        <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
          {editingAdmitId
            ? isBn
              ? 'প্রবেশপত্র তথ্য সম্পাদনা'
              : 'Edit Admit Record'
            : isBn
              ? 'নতুন প্রবেশপত্র যোগ করুন'
              : 'Add Admit Card Record'}
        </h3>
        <Input
          label={isBn ? 'পরীক্ষার নাম' : 'Exam Name'}
          placeholder={isBn ? 'যেমন: প্রাথমিক সহকারী শিক্ষক নিয়োগ' : 'e.g. Govt Primary Teacher'}
          value={admitForm.examName}
          onChange={(e) => setAdmitForm((p) => ({ ...p, examName: e.target.value }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={isBn ? 'প্রতিষ্ঠান' : 'Organization'}
            value={admitForm.organization}
            onChange={(e) => setAdmitForm((p) => ({ ...p, organization: e.target.value }))}
          />
          <Input
            label={isBn ? 'পদের নাম' : 'Post Name'}
            value={admitForm.postName}
            onChange={(e) => setAdmitForm((p) => ({ ...p, postName: e.target.value }))}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={isBn ? 'রোল নম্বর' : 'Roll Number'}
            value={admitForm.rollNumber}
            onChange={(e) => setAdmitForm((p) => ({ ...p, rollNumber: e.target.value }))}
          />
          <Input
            label={isBn ? 'রেজিস্ট্রেশন / User ID' : 'Reg / User ID'}
            value={admitForm.regNumber}
            onChange={(e) => setAdmitForm((p) => ({ ...p, regNumber: e.target.value }))}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="date"
            label={isBn ? 'পরীক্ষার তারিখ' : 'Exam Date'}
            value={admitForm.examDate}
            onChange={(e) => setAdmitForm((p) => ({ ...p, examDate: e.target.value }))}
          />
          <Input
            label={isBn ? 'সময়' : 'Time'}
            placeholder="10:00 AM"
            value={admitForm.examTime}
            onChange={(e) => setAdmitForm((p) => ({ ...p, examTime: e.target.value }))}
          />
        </div>
        <Input
          label={isBn ? 'পরীক্ষার কেন্দ্র' : 'Exam Center'}
          value={admitForm.centerName}
          onChange={(e) => setAdmitForm((p) => ({ ...p, centerName: e.target.value }))}
        />
        <Input
          label={isBn ? 'অতিরিক্ত নোট' : 'Notes'}
          value={admitForm.notes}
          onChange={(e) => setAdmitForm((p) => ({ ...p, notes: e.target.value }))}
        />
        <div className="flex gap-2">
          <Button
            className="flex-1"
            onClick={saveAdmitCard}
            disabled={!admitForm.examName.trim() && !admitForm.rollNumber.trim()}
          >
            {editingAdmitId ? (isBn ? 'আপডেট করুন' : 'Update') : isBn ? 'সংরক্ষণ করুন' : 'Save Admit Card'}
          </Button>
          {editingAdmitId && (
            <Button
              variant="secondary"
              onClick={() => {
                setEditingAdmitId(null);
                setAdmitForm({
                  examName: '',
                  organization: '',
                  postName: '',
                  rollNumber: '',
                  regNumber: '',
                  examDate: '',
                  examTime: '',
                  centerName: '',
                  notes: '',
                });
              }}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
          )}
        </div>
      </Card>

      <Card className="lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {isBn ? 'সংরক্ষিত প্রবেশপত্রসমূহ' : 'Saved Admit Cards'} ({localizeDigits(admitCards.length, language)})
          </h3>
          {admitCards.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              icon={busyPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              disabled={busyPdf}
              onClick={() => void exportAdmitCardsPdf()}
            >
              {isBn ? 'তালিকা PDF' : 'Export Summary PDF'}
            </Button>
          )}
        </div>

        {admitCards.length === 0 ? (
          <p className="text-[13.5px] text-[#64748B] dark:text-[#94A3B8] py-8 text-center">
            {isBn
              ? 'এখনও কোনো প্রবেশপত্রের তথ্য যোগ করা হয়নি।'
              : 'No admit card records saved yet.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {admitCards.map((card) => (
              <div
                key={card.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-[14.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {card.examName || card.postName}
                    </h4>
                    <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {[card.organization, card.postName].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        void markCopied(
                          card.id,
                          `${card.examName}\nRoll: ${card.rollNumber}\nReg: ${card.regNumber}\nDate: ${card.examDate} ${card.examTime}\nCenter: ${card.centerName}`,
                        )
                      }
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={isBn ? 'কপি করুন' : 'Copy'}
                    >
                      {copiedId === card.id ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAdmitId(card.id);
                        setAdmitForm({
                          examName: card.examName,
                          organization: card.organization,
                          postName: card.postName,
                          rollNumber: card.rollNumber,
                          regNumber: card.regNumber,
                          examDate: card.examDate,
                          examTime: card.examTime,
                          centerName: card.centerName,
                          notes: card.notes,
                        });
                      }}
                      className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                      title={isBn ? 'সম্পাদনা' : 'Edit'}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSaveAdmitCards(admitCards.filter((c) => c.id !== card.id))}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      title={isBn ? 'মুছুন' : 'Delete'}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[12.5px] text-[#334155] dark:text-[#CBD5E1] tabular-nums">
                  <p>
                    <strong>{isBn ? 'রোল:' : 'Roll:'}</strong> {card.rollNumber || '—'} ·{' '}
                    <strong>{isBn ? 'রেজি:' : 'Reg:'}</strong> {card.regNumber || '—'}
                  </p>
                  <p>
                    <strong>{isBn ? 'তারিখ:' : 'Date:'}</strong> {card.examDate || '—'} {card.examTime}
                  </p>
                </div>
                {card.centerName && (
                  <p className="text-[12.5px] text-[#475569] dark:text-[#94A3B8]">
                    <strong>{isBn ? 'কেন্দ্র:' : 'Center:'}</strong> {card.centerName}
                  </p>
                )}
                {card.notes && (
                  <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{card.notes}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

import type { Language } from '../types/career';

export interface AuthDictionary {
  tagline: string;
  loginTab: string;
  registerTab: string;
  forgotTitle: string;
  forgotSubtitle: string;
  resetTitle: string;
  resetSubtitle: string;
  loginTitle: string;
  loginSubtitle: string;
  registerTitle: string;
  registerSubtitle: string;
  fullNameLabel: string;
  fullNamePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  confirmPasswordLabel: string;
  confirmPasswordPlaceholder: string;
  newPasswordLabel: string;
  newPasswordPlaceholder: string;
  showPassword: string;
  hidePassword: string;
  loginBtn: string;
  registerBtn: string;
  sendResetBtn: string;
  updatePasswordBtn: string;
  loggingIn: string;
  registering: string;
  sendingReset: string;
  updatingPassword: string;
  forgotLink: string;
  backToLogin: string;
  noAccountPrompt: string;
  haveAccountPrompt: string;
  loadingSession: string;
  configMissingTitle: string;
  configEnvHint: string;
  logoutBtn: string;
  loggingOut: string;
  validation: {
    fullNameRequired: string;
    emailRequired: string;
    emailInvalid: string;
    passwordRequired: string;
    passwordMinLength: string;
    passwordMismatch: string;
  };
  profileSync: {
    loading: string;
    retry: string;
    missingTableTitle: string;
    missingTableHint: string;
    supabaseConnectedBadge: string;
    notCreatedYet: string;
    dateOfBirth: string;
    phone: string;
    emailReadonly: string;
    emailReadonlyHint: string;
    address: string;
    addressPlaceholder: string;
    careerTargets: string;
    careerTargetsPlaceholder: string;
    addEducation: string;
    removeEducation: string;
    degreeLabel: string;
    institutionLabel: string;
    periodLabel: string;
    gradeLabel: string;
    noEducation: string;
    saving: string;
    savedSuccess: string;
    lastUpdated: string;
    accountSecurityNote: string;
    signOutAccount: string;
    resetPasswordFromSettings: string;
    supabaseEnvReady: string;
    supabaseEnvMissing: string;
    signedInAs: string;
  };
}

export const AUTH_TRANSLATIONS: Record<Language, AuthDictionary> = {
  bn: {
    tagline: 'বাংলাদেশি চাকরিপ্রার্থীদের ব্যক্তিগত প্রস্তুতি ও আবেদন ব্যবস্থাপনা প্ল্যাটফর্ম',
    loginTab: 'লগইন',
    registerTab: 'নিবন্ধন',
    loginTitle: 'আপনার অ্যাকাউন্টে প্রবেশ করুন',
    loginSubtitle: 'আপনার প্রোফাইল ও প্রস্তুতির তথ্য দেখতে ইমেইল এবং পাসওয়ার্ড দিন।',
    registerTitle: 'নতুন অ্যাকাউন্ট তৈরি করুন',
    registerSubtitle: 'নিজের তথ্য নিরাপদে সংরক্ষণ করতে নিবন্ধন করুন।',
    forgotTitle: 'পাসওয়ার্ড রিসেট করুন',
    forgotSubtitle: 'আপনার নিবন্ধিত ইমেইল দিন — আমরা পাসওয়ার্ড পরিবর্তনের লিংক পাঠাবো।',
    resetTitle: 'নতুন পাসওয়ার্ড নির্ধারণ করুন',
    resetSubtitle: 'আপনার অ্যাকাউন্টের জন্য কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড লিখুন।',
    fullNameLabel: 'পূর্ণ নাম',
    fullNamePlaceholder: 'আপনার পূর্ণ নাম লিখুন',
    emailLabel: 'ইমেইল ঠিকানা',
    emailPlaceholder: 'example@email.com',
    passwordLabel: 'পাসওয়ার্ড',
    passwordPlaceholder: 'পাসওয়ার্ড লিখুন',
    confirmPasswordLabel: 'পাসওয়ার্ড নিশ্চিত করুন',
    confirmPasswordPlaceholder: 'পাসওয়ার্ড পুনরায় লিখুন',
    newPasswordLabel: 'নতুন পাসওয়ার্ড',
    newPasswordPlaceholder: 'কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড',
    showPassword: 'পাসওয়ার্ড দেখুন',
    hidePassword: 'পাসওয়ার্ড লুকান',
    loginBtn: 'লগইন করুন',
    registerBtn: 'নিবন্ধন করুন',
    sendResetBtn: 'রিসেট লিংক পাঠান',
    updatePasswordBtn: 'পাসওয়ার্ড আপডেট করুন',
    loggingIn: 'যাচাই হচ্ছে...',
    registering: 'অ্যাকাউন্ট তৈরি হচ্ছে...',
    sendingReset: 'লিংক পাঠানো হচ্ছে...',
    updatingPassword: 'আপডেট হচ্ছে...',
    forgotLink: 'পাসওয়ার্ড ভুলে গেছেন?',
    backToLogin: 'লগইন পেজে ফিরে যান',
    noAccountPrompt: 'নতুন ব্যবহারকারী?',
    haveAccountPrompt: 'ইতিমধ্যেই অ্যাকাউন্ট আছে?',
    loadingSession: 'আপনার সেশন যাচাই করা হচ্ছে...',
    configMissingTitle: 'Supabase সংযোগ কনফিগার করা নেই',
    configEnvHint: 'প্রজেক্ট এনভায়রনমেন্টে VITE_SUPABASE_URL এবং VITE_SUPABASE_ANON_KEY যুক্ত করে অ্যাপটি রিস্টার্ট করুন। নিরাপত্তার জন্য কখনো service_role কী ব্যবহার করবেন না।',
    logoutBtn: 'লগআউট',
    loggingOut: 'বের হচ্ছে...',
    validation: {
      fullNameRequired: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।',
      emailRequired: 'অনুগ্রহ করে আপনার ইমেইল ঠিকানা লিখুন।',
      emailInvalid: 'সঠিক একটি ইমেইল ঠিকানা দিন (যেমন: name@email.com)।',
      passwordRequired: 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।',
      passwordMinLength: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
      passwordMismatch: 'দুটি পাসওয়ার্ড এক নয়। আবার যাচাই করুন।',
    },
    profileSync: {
      loading: 'ডাটাবেস থেকে আপনার প্রোফাইল লোড হচ্ছে...',
      retry: 'আবার চেষ্টা করুন',
      missingTableTitle: 'ডাটাবেস টেবিল প্রস্তুত নয়',
      missingTableHint: 'Supabase Dashboard → SQL Editor-এ গিয়ে supabase/migrations/20261230000000_create_user_profiles.sql ফাইলের SQL রান করুন।',
      supabaseConnectedBadge: 'Supabase ডাটাবেসে সংরক্ষিত',
      notCreatedYet: 'প্রোফাইল এখনো সম্পূর্ণ হয়নি — নিচের ফর্ম পূরণ করে সংরক্ষণ করুন।',
      dateOfBirth: 'জন্মতারিখ',
      phone: 'মোবাইল নম্বর',
      emailReadonly: 'ইমেইল ঠিকানা (অ্যাকাউন্ট)',
      emailReadonlyHint: 'আপনার লগইন অ্যাকাউন্টের সাথে সংযুক্ত।',
      address: 'বর্তমান ও স্থায়ী ঠিকানা',
      addressPlaceholder: 'থানা, জেলা, বিভাগ লিখুন',
      careerTargets: 'লক্ষ্য পদ / চাকরির খাত',
      careerTargetsPlaceholder: 'যেমন: বিসিএস, সরকারি ব্যাংক, প্রাথমিক শিক্ষক, কম্পিউটার অপারেটর',
      addEducation: 'শিক্ষাগত যোগ্যতা যোগ করুন',
      removeEducation: 'মুছুন',
      degreeLabel: 'ডিগ্রি / পরীক্ষা',
      institutionLabel: 'প্রতিষ্ঠান / বোর্ড',
      periodLabel: 'পাসের সাল / সময়কাল',
      gradeLabel: 'জিপিএ / সিজিপিএ / শ্রেণি',
      noEducation: 'এখনো কোনো শিক্ষাগত যোগ্যতা যোগ করা হয়নি।',
      saving: 'সংরক্ষণ হচ্ছে...',
      savedSuccess: 'আপনার প্রোফাইল সফলভাবে Supabase ডাটাবেসে সংরক্ষিত হয়েছে।',
      lastUpdated: 'সর্বশেষ হালনাগাদ',
      accountSecurityNote: 'Row Level Security (RLS) সক্রিয় থাকলে শুধু আপনিই আপনার নিজের প্রোফাইল তথ্য দেখতে ও পরিবর্তন করতে পারবেন।',
      signOutAccount: 'অ্যাকাউন্ট থেকে লগআউট করুন',
      resetPasswordFromSettings: 'পাসওয়ার্ড পরিবর্তনের লিংক পাঠান',
      supabaseEnvReady: 'Supabase ক্লায়েন্ট সক্রিয়',
      supabaseEnvMissing: 'কনফিগারেশন প্রয়োজন (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)',
      signedInAs: 'লগইন করা অ্যাকাউন্ট',
    },
  },
  en: {
    tagline: 'Personal career & exam preparation workspace for Bangladeshi job seekers',
    loginTab: 'Sign In',
    registerTab: 'Register',
    loginTitle: 'Sign in to Career Desk',
    loginSubtitle: 'Enter your email and password to access your protected workspace and profile.',
    registerTitle: 'Create your account',
    registerSubtitle: 'Register with email and password to securely save your profile.',
    forgotTitle: 'Reset your password',
    forgotSubtitle: 'Enter your registered email and we will send a password reset link.',
    resetTitle: 'Set a new password',
    resetSubtitle: 'Choose a new password of at least 8 characters for your account.',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'Enter your full name',
    emailLabel: 'Email Address',
    emailPlaceholder: 'example@email.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    confirmPasswordLabel: 'Confirm Password',
    confirmPasswordPlaceholder: 'Re-enter your password',
    newPasswordLabel: 'New Password',
    newPasswordPlaceholder: 'At least 8 characters',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    loginBtn: 'Sign In',
    registerBtn: 'Create Account',
    sendResetBtn: 'Send Reset Link',
    updatePasswordBtn: 'Update Password',
    loggingIn: 'Signing in...',
    registering: 'Creating account...',
    sendingReset: 'Sending link...',
    updatingPassword: 'Updating...',
    forgotLink: 'Forgot password?',
    backToLogin: 'Back to sign in',
    noAccountPrompt: 'New to Career Desk?',
    haveAccountPrompt: 'Already have an account?',
    loadingSession: 'Verifying your session...',
    configMissingTitle: 'Supabase connection not configured',
    configEnvHint: 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment and restart the app. Never expose a service_role key in the browser.',
    logoutBtn: 'Log out',
    loggingOut: 'Signing out...',
    validation: {
      fullNameRequired: 'Please enter your full name.',
      emailRequired: 'Please enter your email address.',
      emailInvalid: 'Please enter a valid email address.',
      passwordRequired: 'Please enter your password.',
      passwordMinLength: 'Password must be at least 8 characters long.',
      passwordMismatch: 'Passwords do not match.',
    },
    profileSync: {
      loading: 'Loading your profile from Supabase...',
      retry: 'Try again',
      missingTableTitle: 'Database table not found',
      missingTableHint: 'Open Supabase Dashboard → SQL Editor and run supabase/migrations/20261230000000_create_user_profiles.sql.',
      supabaseConnectedBadge: 'Synced with Supabase',
      notCreatedYet: 'Your profile has not been saved yet. Fill in the details below and click Save.',
      dateOfBirth: 'Date of Birth',
      phone: 'Mobile Number',
      emailReadonly: 'Email Address (Account)',
      emailReadonlyHint: 'Linked to your authenticated account.',
      address: 'Address',
      addressPlaceholder: 'Upazila, District, Division',
      careerTargets: 'Career Targets / Target Posts',
      careerTargetsPlaceholder: 'e.g., BCS, Govt Bank, Primary Teacher, Computer Operator',
      addEducation: 'Add Education',
      removeEducation: 'Remove',
      degreeLabel: 'Degree / Exam',
      institutionLabel: 'Institution / Board',
      periodLabel: 'Passing Year / Period',
      gradeLabel: 'GPA / CGPA / Division',
      noEducation: 'No education entries added yet.',
      saving: 'Saving...',
      savedSuccess: 'Your profile has been saved to Supabase.',
      lastUpdated: 'Last updated',
      accountSecurityNote: 'With Row Level Security (RLS) enabled, only you can view and update your own profile record.',
      signOutAccount: 'Sign out of account',
      resetPasswordFromSettings: 'Send password reset email',
      supabaseEnvReady: 'Supabase client configured',
      supabaseEnvMissing: 'Configuration required (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)',
      signedInAs: 'Signed in as',
    },
  },
};

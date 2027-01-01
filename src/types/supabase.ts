import type {
  JobCategory,
  JobStage,
  StudyRoutineType,
  StudyTaskStatus,
  TaskPriority,
} from './career';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface EducationEntry {
  id: string;
  degree: string;
  institution: string;
  period: string;
  grade: string;
}

export interface UserProfileRow {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  phone: string;
  email: string;
  education: EducationEntry[];
  address: string;
  career_targets: string;
  avatar_bucket?: string;
  avatar_path?: string;
  created_at: string;
  updated_at: string;
}

export interface UserProfileInput {
  full_name: string;
  date_of_birth: string | null;
  phone: string;
  email: string;
  education: EducationEntry[];
  address: string;
  career_targets: string;
}

export interface JobApplicationInput {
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
  source?: string;
  notes?: string;
}

export interface StudyTaskInput {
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
  notes?: string;
}

export interface Database {
  public: {
    Tables: {
      user_profiles: {
        Row: {
          id: string;
          full_name: string;
          date_of_birth: string | null;
          phone: string;
          email: string;
          education: Json;
          address: string;
          career_targets: string;
          avatar_bucket?: string;
          avatar_path?: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          date_of_birth?: string | null;
          phone?: string;
          email?: string;
          education?: Json;
          address?: string;
          career_targets?: string;
          avatar_bucket?: string;
          avatar_path?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          date_of_birth?: string | null;
          phone?: string;
          email?: string;
          education?: Json;
          address?: string;
          career_targets?: string;
          avatar_bucket?: string;
          avatar_path?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      job_applications: {
        Row: {
          id: string;
          user_id: string;
          role: string;
          company: string;
          job_category: string;
          grade: string;
          location: string;
          work_type: string;
          status: string;
          applied_date: string | null;
          deadline: string | null;
          salary_range: string;
          source: string;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role: string;
          company: string;
          job_category?: string;
          grade?: string;
          location?: string;
          work_type?: string;
          status?: string;
          applied_date?: string | null;
          deadline?: string | null;
          salary_range?: string;
          source?: string;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: string;
          company?: string;
          job_category?: string;
          grade?: string;
          location?: string;
          work_type?: string;
          status?: string;
          applied_date?: string | null;
          deadline?: string | null;
          salary_range?: string;
          source?: string;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_tasks: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          subject: string;
          topic: string;
          routine_type: string;
          due_date: string;
          start_time: string;
          end_time: string;
          duration_minutes: number;
          priority: string;
          status: string;
          completed: boolean;
          notes: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          subject?: string;
          topic?: string;
          routine_type?: string;
          due_date: string;
          start_time?: string;
          end_time?: string;
          duration_minutes?: number;
          priority?: string;
          status?: string;
          completed?: boolean;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          subject?: string;
          topic?: string;
          routine_type?: string;
          due_date?: string;
          start_time?: string;
          end_time?: string;
          duration_minutes?: number;
          priority?: string;
          status?: string;
          completed?: boolean;
          notes?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      study_settings: {
        Row: {
          user_id: string;
          daily_target_minutes: number;
          weekly_target_minutes: number;
          subject_targets: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          daily_target_minutes?: number;
          weekly_target_minutes?: number;
          subject_targets?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          daily_target_minutes?: number;
          weekly_target_minutes?: number;
          subject_targets?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      note_attachments: {
        Row: {
          id: string;
          user_id: string;
          note_id: string;
          subject_id: string | null;
          topic_id: string;
          topic_label: string;
          file_name: string;
          storage_path: string;
          file_type: string;
          file_size: number;
          page_count: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          note_id: string;
          subject_id?: string | null;
          topic_id?: string;
          topic_label?: string;
          file_name: string;
          storage_path: string;
          file_type: string;
          file_size: number;
          page_count?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          note_id?: string;
          subject_id?: string | null;
          topic_id?: string;
          topic_label?: string;
          file_name?: string;
          storage_path?: string;
          file_type?: string;
          file_size?: number;
          page_count?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      note_subjects: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      note_topics: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subject_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          subject_id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notes: {
        Row: {
          id: string;
          user_id: string;
          subject_id: string | null;
          topic_id: string | null;
          note_type: string;
          title: string;
          category: string;
          content: string;
          content_html: string;
          is_favorite: boolean;
          pinned: boolean;
          topics: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          subject_id?: string | null;
          topic_id?: string | null;
          note_type?: string;
          title?: string;
          category?: string;
          content?: string;
          content_html?: string;
          is_favorite?: boolean;
          pinned?: boolean;
          topics?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          subject_id?: string | null;
          topic_id?: string | null;
          note_type?: string;
          title?: string;
          category?: string;
          content?: string;
          content_html?: string;
          is_favorite?: boolean;
          pinned?: boolean;
          topics?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      exam_admins: {
        Row: {
          user_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          id: string;
          user_id: string | null;
          name: string;
          description: string;
          is_shared: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          name: string;
          description?: string;
          is_shared?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          name?: string;
          description?: string;
          is_shared?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      topics: {
        Row: {
          id: string;
          user_id: string | null;
          subject_id: string;
          name: string;
          is_shared: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          subject_id: string;
          name: string;
          is_shared?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          subject_id?: string;
          name?: string;
          is_shared?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          id: string;
          user_id: string | null;
          subject_id: string;
          topic_id: string | null;
          question_text: string;
          options: Json;
          correct_index: number;
          explanation: string;
          difficulty: string;
          source: string;
          exam_name: string;
          source_type: string;
          source_page: string;
          is_shared: boolean;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          subject_id: string;
          topic_id?: string | null;
          question_text: string;
          options: Json;
          correct_index: number;
          explanation?: string;
          difficulty?: string;
          source?: string;
          exam_name?: string;
          source_type?: string;
          source_page?: string;
          is_shared?: boolean;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          subject_id?: string;
          topic_id?: string | null;
          question_text?: string;
          options?: Json;
          correct_index?: number;
          explanation?: string;
          difficulty?: string;
          source?: string;
          exam_name?: string;
          source_type?: string;
          source_page?: string;
          is_shared?: boolean;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      exams: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          subject_id: string | null;
          topic_ids: Json;
          question_ids: Json;
          difficulty: string;
          total_questions: number;
          duration_minutes: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          subject_id?: string | null;
          topic_ids?: Json;
          question_ids?: Json;
          difficulty?: string;
          total_questions: number;
          duration_minutes: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          subject_id?: string | null;
          topic_ids?: Json;
          question_ids?: Json;
          difficulty?: string;
          total_questions?: number;
          duration_minutes?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      exam_attempts: {
        Row: {
          id: string;
          user_id: string;
          exam_id: string | null;
          title: string;
          subject_id: string | null;
          subject_name: string;
          topic_names: Json;
          difficulty: string;
          total_questions: number;
          correct_count: number;
          wrong_count: number;
          unanswered_count: number;
          score: number;
          percentage: number;
          duration_seconds: number;
          allowed_minutes: number;
          started_at: string;
          submitted_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          exam_id?: string | null;
          title?: string;
          subject_id?: string | null;
          subject_name?: string;
          topic_names?: Json;
          difficulty?: string;
          total_questions: number;
          correct_count?: number;
          wrong_count?: number;
          unanswered_count?: number;
          score?: number;
          percentage?: number;
          duration_seconds?: number;
          allowed_minutes?: number;
          started_at?: string;
          submitted_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          exam_id?: string | null;
          title?: string;
          subject_id?: string | null;
          subject_name?: string;
          topic_names?: Json;
          difficulty?: string;
          total_questions?: number;
          correct_count?: number;
          wrong_count?: number;
          unanswered_count?: number;
          score?: number;
          percentage?: number;
          duration_seconds?: number;
          allowed_minutes?: number;
          started_at?: string;
          submitted_at?: string;
        };
        Relationships: [];
      };
      exam_answers: {
        Row: {
          id: string;
          user_id: string;
          attempt_id: string;
          question_id: string | null;
          question_snapshot: Json;
          selected_index: number | null;
          correct_index: number;
          is_correct: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          attempt_id: string;
          question_id?: string | null;
          question_snapshot?: Json;
          selected_index?: number | null;
          correct_index: number;
          is_correct?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          attempt_id?: string;
          question_id?: string | null;
          question_snapshot?: Json;
          selected_index?: number | null;
          correct_index?: number;
          is_correct?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      vault_folders: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      vault_topics: {
        Row: {
          id: string;
          user_id: string;
          folder_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          folder_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          folder_id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      vault_items: {
        Row: {
          id: string;
          user_id: string;
          folder_id: string | null;
          topic_id: string | null;
          item_type: string;
          title: string;
          category: string;
          content: string;
          content_html: string;
          is_favorite: boolean;
          expiry_date: string | null;
          topics: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          folder_id?: string | null;
          topic_id?: string | null;
          item_type?: string;
          title?: string;
          category?: string;
          content?: string;
          content_html?: string;
          is_favorite?: boolean;
          expiry_date?: string | null;
          topics?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          folder_id?: string | null;
          topic_id?: string | null;
          item_type?: string;
          title?: string;
          category?: string;
          content?: string;
          content_html?: string;
          is_favorite?: boolean;
          expiry_date?: string | null;
          topics?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      vault_attachments: {
        Row: {
          id: string;
          user_id: string;
          item_id: string;
          folder_id: string | null;
          topic_id: string;
          topic_label: string;
          file_name: string;
          storage_path: string;
          file_type: string;
          file_size: number;
          page_count: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          item_id: string;
          folder_id?: string | null;
          topic_id?: string;
          topic_label?: string;
          file_name: string;
          storage_path: string;
          file_type: string;
          file_size: number;
          page_count?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          item_id?: string;
          folder_id?: string | null;
          topic_id?: string;
          topic_label?: string;
          file_name?: string;
          storage_path?: string;
          file_type?: string;
          file_size?: number;
          page_count?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tool_preferences: {
        Row: {
          user_id: string;
          favorites: Json;
          recent_tools: Json;
          admit_cards: Json;
          countdowns: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          favorites?: Json;
          recent_tools?: Json;
          admit_cards?: Json;
          countdowns?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          favorites?: Json;
          recent_tools?: Json;
          admit_cards?: Json;
          countdowns?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

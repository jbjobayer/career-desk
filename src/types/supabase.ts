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
      job_admins: {
        Row: { user_id: string; role: string; created_at: string };
        Insert: { user_id: string; role?: string; created_at?: string };
        Update: { user_id?: string; role?: string; created_at?: string };
        Relationships: [];
      };
      job_sources: {
        Row: {
          id: string;
          name: string;
          name_bn: string;
          sector: string;
          source_group: string;
          category_hint: string;
          base_url: string;
          feed_url: string;
          source_type: string;
          priority_tier: string;
          scan_interval_minutes: number;
          adapter_key: string;
          respect_robots_txt: boolean;
          is_official_source: boolean;
          is_active: boolean;
          last_scan_at: string | null;
          next_scan_at: string;
          last_status: string;
          last_error: string;
          consecutive_failures: number;
          config: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          name_bn?: string;
          sector?: string;
          source_group?: string;
          category_hint?: string;
          base_url: string;
          feed_url?: string;
          source_type?: string;
          priority_tier?: string;
          scan_interval_minutes?: number;
          adapter_key?: string;
          respect_robots_txt?: boolean;
          is_official_source?: boolean;
          is_active?: boolean;
          last_scan_at?: string | null;
          next_scan_at?: string;
          last_status?: string;
          last_error?: string;
          consecutive_failures?: number;
          config?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          name_bn?: string;
          sector?: string;
          source_group?: string;
          category_hint?: string;
          base_url?: string;
          feed_url?: string;
          source_type?: string;
          priority_tier?: string;
          scan_interval_minutes?: number;
          adapter_key?: string;
          respect_robots_txt?: boolean;
          is_official_source?: boolean;
          is_active?: boolean;
          last_scan_at?: string | null;
          next_scan_at?: string;
          last_status?: string;
          last_error?: string;
          consecutive_failures?: number;
          config?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      job_source_scan_logs: {
        Row: {
          id: string;
          source_id: string;
          started_at: string;
          finished_at: string | null;
          status: string;
          trigger_type: string;
          items_found: number;
          new_circulars: number;
          duplicates_found: number;
          revised_found: number;
          http_status: number | null;
          robots_allowed: boolean;
          error_message: string;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          source_id: string;
          started_at?: string;
          finished_at?: string | null;
          status?: string;
          trigger_type?: string;
          items_found?: number;
          new_circulars?: number;
          duplicates_found?: number;
          revised_found?: number;
          http_status?: number | null;
          robots_allowed?: boolean;
          error_message?: string;
          details?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          source_id?: string;
          started_at?: string;
          finished_at?: string | null;
          status?: string;
          trigger_type?: string;
          items_found?: number;
          new_circulars?: number;
          duplicates_found?: number;
          revised_found?: number;
          http_status?: number | null;
          robots_allowed?: boolean;
          error_message?: string;
          details?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      job_circulars: {
        Row: {
          id: string;
          primary_source_id: string | null;
          source_type: string;
          sector: string;
          category: string;
          organization_name: string;
          post_title: string;
          vacancy_count: string;
          job_type: string;
          educational_qualification: string;
          experience_requirement: string;
          age_limit: string;
          gender_requirement: string;
          salary_grade: string;
          application_start_date: string | null;
          application_start_text: string;
          application_deadline: string | null;
          application_deadline_text: string;
          application_fee: string;
          application_process: string;
          organization_address: string;
          circular_file_url: string;
          circular_file_storage_path: string;
          circular_file_type: string;
          official_circular_url: string;
          official_application_url: string;
          published_date: string | null;
          published_date_text: string;
          circular_number: string;
          organization_logo_url: string;
          division: string;
          district: string;
          education_level: string;
          salary_min: number | null;
          salary_max: number | null;
          exam_date: string | null;
          exam_date_text: string;
          summary: string;
          dedup_fingerprint: string;
          canonical_url_hash: string;
          content_hash: string;
          confidence_score: number;
          verification_status: string;
          verification_notes: Json;
          is_official_verified: boolean;
          is_revised: boolean;
          duplicate_of_id: string | null;
          collected_at: string;
          published_at: string | null;
          expiry_checked_at: string | null;
          created_by: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          primary_source_id?: string | null;
          source_type?: string;
          sector?: string;
          category?: string;
          organization_name: string;
          post_title: string;
          vacancy_count?: string;
          job_type?: string;
          educational_qualification?: string;
          experience_requirement?: string;
          age_limit?: string;
          gender_requirement?: string;
          salary_grade?: string;
          application_start_date?: string | null;
          application_start_text?: string;
          application_deadline?: string | null;
          application_deadline_text?: string;
          application_fee?: string;
          application_process?: string;
          organization_address?: string;
          circular_file_url?: string;
          circular_file_storage_path?: string;
          circular_file_type?: string;
          official_circular_url?: string;
          official_application_url?: string;
          published_date?: string | null;
          published_date_text?: string;
          circular_number?: string;
          organization_logo_url?: string;
          division?: string;
          district?: string;
          education_level?: string;
          salary_min?: number | null;
          salary_max?: number | null;
          exam_date?: string | null;
          exam_date_text?: string;
          summary?: string;
          dedup_fingerprint?: string;
          canonical_url_hash?: string;
          content_hash?: string;
          confidence_score?: number;
          verification_status?: string;
          verification_notes?: Json;
          is_official_verified?: boolean;
          is_revised?: boolean;
          duplicate_of_id?: string | null;
          collected_at?: string;
          published_at?: string | null;
          expiry_checked_at?: string | null;
          created_by?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          primary_source_id?: string | null;
          source_type?: string;
          sector?: string;
          category?: string;
          organization_name?: string;
          post_title?: string;
          vacancy_count?: string;
          job_type?: string;
          educational_qualification?: string;
          experience_requirement?: string;
          age_limit?: string;
          gender_requirement?: string;
          salary_grade?: string;
          application_start_date?: string | null;
          application_start_text?: string;
          application_deadline?: string | null;
          application_deadline_text?: string;
          application_fee?: string;
          application_process?: string;
          organization_address?: string;
          circular_file_url?: string;
          circular_file_storage_path?: string;
          circular_file_type?: string;
          official_circular_url?: string;
          official_application_url?: string;
          published_date?: string | null;
          published_date_text?: string;
          circular_number?: string;
          organization_logo_url?: string;
          division?: string;
          district?: string;
          education_level?: string;
          salary_min?: number | null;
          salary_max?: number | null;
          exam_date?: string | null;
          exam_date_text?: string;
          summary?: string;
          dedup_fingerprint?: string;
          canonical_url_hash?: string;
          content_hash?: string;
          confidence_score?: number;
          verification_status?: string;
          verification_notes?: Json;
          is_official_verified?: boolean;
          is_revised?: boolean;
          duplicate_of_id?: string | null;
          collected_at?: string;
          published_at?: string | null;
          expiry_checked_at?: string | null;
          created_by?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      job_circular_sources: {
        Row: {
          id: string;
          circular_id: string;
          source_id: string | null;
          source_name: string;
          reference_url: string;
          file_url: string;
          content_hash: string;
          is_primary: boolean;
          detected_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          circular_id: string;
          source_id?: string | null;
          source_name: string;
          reference_url: string;
          file_url?: string;
          content_hash?: string;
          is_primary?: boolean;
          detected_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          circular_id?: string;
          source_id?: string | null;
          source_name?: string;
          reference_url?: string;
          file_url?: string;
          content_hash?: string;
          is_primary?: boolean;
          detected_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      job_circular_extraction_logs: {
        Row: {
          id: string;
          circular_id: string | null;
          source_id: string | null;
          source_url: string;
          extraction_method: string;
          ai_model: string;
          pages_processed: number;
          confidence_score: number;
          verification_status: string;
          raw_excerpt: string;
          verification_checks: Json;
          error_message: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          circular_id?: string | null;
          source_id?: string | null;
          source_url?: string;
          extraction_method?: string;
          ai_model?: string;
          pages_processed?: number;
          confidence_score?: number;
          verification_status?: string;
          raw_excerpt?: string;
          verification_checks?: Json;
          error_message?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          circular_id?: string | null;
          source_id?: string | null;
          source_url?: string;
          extraction_method?: string;
          ai_model?: string;
          pages_processed?: number;
          confidence_score?: number;
          verification_status?: string;
          raw_excerpt?: string;
          verification_checks?: Json;
          error_message?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      job_circular_update_history: {
        Row: {
          id: string;
          circular_id: string;
          change_type: string;
          change_summary: string;
          previous_snapshot: Json;
          new_snapshot: Json;
          source_url: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          circular_id: string;
          change_type?: string;
          change_summary?: string;
          previous_snapshot?: Json;
          new_snapshot?: Json;
          source_url?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          circular_id?: string;
          change_type?: string;
          change_summary?: string;
          previous_snapshot?: Json;
          new_snapshot?: Json;
          source_url?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      job_notifications: {
        Row: {
          id: string;
          user_id: string | null;
          circular_id: string | null;
          notification_type: string;
          title: string;
          message: string;
          target_url: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          circular_id?: string | null;
          notification_type: string;
          title: string;
          message?: string;
          target_url?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          circular_id?: string | null;
          notification_type?: string;
          title?: string;
          message?: string;
          target_url?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      job_notification_reads: {
        Row: { user_id: string; notification_id: string; read_at: string };
        Insert: { user_id: string; notification_id: string; read_at?: string };
        Update: { user_id?: string; notification_id?: string; read_at?: string };
        Relationships: [];
      };
      job_notification_preferences: {
        Row: {
          user_id: string;
          new_government: boolean;
          new_bank: boolean;
          new_private: boolean;
          deadline_soon: boolean;
          revised_circular: boolean;
          exam_date: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          new_government?: boolean;
          new_bank?: boolean;
          new_private?: boolean;
          deadline_soon?: boolean;
          revised_circular?: boolean;
          exam_date?: boolean;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          new_government?: boolean;
          new_bank?: boolean;
          new_private?: boolean;
          deadline_soon?: boolean;
          revised_circular?: boolean;
          exam_date?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_job_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      claim_initial_job_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      expire_past_deadline_job_circulars: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

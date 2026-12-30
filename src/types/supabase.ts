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

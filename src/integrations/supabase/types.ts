export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      clients: {
        Row: {
          assignee_id: string | null
          business_name: string
          category: string
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          instagram_url: string | null
          joined_on: string | null
          location: string | null
          phone: string | null
          status: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          business_name: string
          category?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          instagram_url?: string | null
          joined_on?: string | null
          location?: string | null
          phone?: string | null
          status?: string
          website_url?: string | null
        }
        Update: {
          assignee_id?: string | null
          business_name?: string
          category?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          instagram_url?: string | null
          joined_on?: string | null
          location?: string | null
          phone?: string | null
          status?: string
          website_url?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workspace_attendance: {
        Row: {
          clock_in_at: string | null
          clock_out_at: string | null
          id: string
          member_id: string
          notes: string | null
          recorded_at: string
          recorded_by: string | null
          status: string
          work_date: string
        }
        ComputedFields: never
        Insert: {
          clock_in_at?: string | null
          clock_out_at?: string | null
          id?: string
          member_id: string
          notes?: string | null
          recorded_at?: string
          recorded_by?: string | null
          status: string
          work_date: string
        }
        Update: {
          clock_in_at?: string | null
          clock_out_at?: string | null
          id?: string
          member_id?: string
          notes?: string | null
          recorded_at?: string
          recorded_by?: string | null
          status?: string
          work_date?: string
        }
        Relationships: []
      }
      workspace_client_assignees: {
        Row: {
          client_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          member_id: string
        }
        Update: {
          client_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_client_assignees_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_client_notes: {
        Row: {
          client_id: string
          info: string
          notes: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          info?: string
          notes?: string
        }
        Update: {
          client_id?: string
          info?: string
          notes?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_client_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_content: {
        Row: {
          assignee_id: string | null
          channel: string
          channels: string[]
          client_id: string
          content_kind: string
          created_at: string
          id: string
          is_graphic: boolean
          scheduled_on: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          channel: string
          channels?: string[]
          client_id: string
          content_kind?: string
          created_at?: string
          id?: string
          is_graphic?: boolean
          scheduled_on: string
          status?: string
          title: string
        }
        Update: {
          assignee_id?: string | null
          channel?: string
          channels?: string[]
          client_id?: string
          content_kind?: string
          created_at?: string
          id?: string
          is_graphic?: boolean
          scheduled_on?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_content_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_daily_plans: {
        Row: {
          member_id: string
          submitted_at: string
          tasks: NonNullable<Json>
          work_date: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          submitted_at?: string
          tasks: NonNullable<Json>
          work_date: string
        }
        Update: {
          member_id?: string
          submitted_at?: string
          tasks?: NonNullable<Json>
          work_date?: string
        }
        Relationships: []
      }
      workspace_daily_sales_reports: {
        Row: {
          details_shared: number
          follow_ups: NonNullable<Json>
          id: string
          interested: number
          member_id: string
          new_calls: number
          no_response: number
          not_interested: number
          report_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          details_shared?: number
          follow_ups?: NonNullable<Json>
          id?: string
          interested?: number
          member_id: string
          new_calls?: number
          no_response?: number
          not_interested?: number
          report_date: string
          updated_at?: string
        }
        Update: {
          details_shared?: number
          follow_ups?: NonNullable<Json>
          id?: string
          interested?: number
          member_id?: string
          new_calls?: number
          no_response?: number
          not_interested?: number
          report_date?: string
          updated_at?: string
        }
        Relationships: []
      }
      workspace_founder_submissions: {
        Row: {
          category: string
          created_at: string
          details: string
          id: string
          member_id: string | null
          reviewed_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          details: string
          id?: string
          member_id?: string | null
          reviewed_at?: string | null
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          details?: string
          id?: string
          member_id?: string | null
          reviewed_at?: string | null
          title?: string
        }
        Relationships: []
      }
      workspace_intern_identity_links: {
        Row: {
          agency_user_id: string
          created_at: string
          intern_user_id: string
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          agency_user_id: string
          created_at?: string
          intern_user_id: string
          verified_at?: string
          verified_by: string
        }
        Update: {
          agency_user_id?: string
          created_at?: string
          intern_user_id?: string
          verified_at?: string
          verified_by?: string
        }
        Relationships: []
      }
      workspace_leads: {
        Row: {
          assignee_id: string | null
          contact: string | null
          created_at: string
          follow_up: string | null
          id: string
          stage: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          contact?: string | null
          created_at?: string
          follow_up?: string | null
          id?: string
          stage?: string
          title: string
        }
        Update: {
          assignee_id?: string | null
          contact?: string | null
          created_at?: string
          follow_up?: string | null
          id?: string
          stage?: string
          title?: string
        }
        Relationships: []
      }
      workspace_leave_requests: {
        Row: {
          created_at: string
          end_date: string
          id: string
          member_id: string
          reason: string
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          member_id: string
          reason: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          member_id?: string
          reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: string
        }
        Relationships: []
      }
      workspace_member_classifications: {
        Row: {
          department: string
          member_id: string
          seniority: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          department: string
          member_id: string
          seniority: string
          updated_at?: string
        }
        Update: {
          department?: string
          member_id?: string
          seniority?: string
          updated_at?: string
        }
        Relationships: []
      }
      workspace_office_network: {
        Row: {
          public_ip: unknown
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          public_ip: unknown
          singleton?: boolean
        }
        Update: {
          public_ip?: unknown
          singleton?: boolean
        }
        Relationships: []
      }
      workspace_office_proof_uses: {
        Row: {
          created_at: string
          nonce: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          nonce: string
        }
        Update: {
          created_at?: string
          nonce?: string
        }
        Relationships: []
      }
      workspace_sales_activity: {
        Row: {
          activity: string
          activity_date: string
          contact: string | null
          created_at: string
          customer_name: string
          id: string
          member_id: string
          next_follow_up: string | null
          remarks: string | null
        }
        ComputedFields: never
        Insert: {
          activity: string
          activity_date: string
          contact?: string | null
          created_at?: string
          customer_name: string
          id?: string
          member_id: string
          next_follow_up?: string | null
          remarks?: string | null
        }
        Update: {
          activity?: string
          activity_date?: string
          contact?: string | null
          created_at?: string
          customer_name?: string
          id?: string
          member_id?: string
          next_follow_up?: string | null
          remarks?: string | null
        }
        Relationships: []
      }
      workspace_schedule: {
        Row: {
          assignee_id: string | null
          client_id: string | null
          created_at: string
          id: string
          kind: string
          location: string | null
          notes: string | null
          scheduled_on: string
          starts_at: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          kind: string
          location?: string | null
          notes?: string | null
          scheduled_on: string
          starts_at?: string | null
          status?: string
          title: string
        }
        Update: {
          assignee_id?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          location?: string | null
          notes?: string | null
          scheduled_on?: string
          starts_at?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_schedule_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_task_assignees: {
        Row: {
          member_id: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          task_id: string
        }
        Update: {
          member_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "workspace_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_tasks: {
        Row: {
          assignee_id: string | null
          client_id: string | null
          completed_at: string | null
          created_at: string
          daily_plan_date: string | null
          daily_plan_member_id: string | null
          daily_plan_position: number | null
          due_on: string | null
          id: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          daily_plan_date?: string | null
          daily_plan_member_id?: string | null
          daily_plan_position?: number | null
          due_on?: string | null
          id?: string
          status?: string
          title: string
        }
        Update: {
          assignee_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          daily_plan_date?: string | null
          daily_plan_member_id?: string | null
          daily_plan_position?: number | null
          due_on?: string | null
          id?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_urgent: {
        Row: {
          created_at: string
          due_on: string | null
          id: string
          is_pinned: boolean
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_on?: string | null
          id?: string
          is_pinned?: boolean
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          due_on?: string | null
          id?: string
          is_pinned?: boolean
          status?: string
          title?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bootstrap_founder: { Args: { _email: string }; Returns: string }
      founder_pin_claim_attempt: {
        Args: { _user_id: string }
        Returns: {
          attempts_left: number
          locked_until_at: string
          result: string
          stored_hash: string
        }[]
      }
      founder_pin_create: {
        Args: { _pin_hash: string; _session_id: string; _user_id: string }
        Returns: boolean
      }
      founder_pin_mark_verified: {
        Args: { _session_id: string; _user_id: string }
        Returns: undefined
      }
      founder_pin_session_active: {
        Args: { _session_id: string; _user_id: string }
        Returns: boolean
      }
      founder_pin_status: {
        Args: { _session_id: string; _user_id: string }
        Returns: {
          has_pin: boolean
          locked_until_at: string
          verified: boolean
        }[]
      }
      founder_pin_touch: {
        Args: { _session_id: string; _user_id: string }
        Returns: boolean
      }
      is_founder: { Args: Record<PropertyKey, never>; Returns: boolean }
      workspace_delete_leave: { Args: { p_id: string }; Returns: undefined }
      workspace_office_clock: {
        Args: { p_action: string; p_member: string }
        Returns: {
          clock_in_at: string | null
          clock_out_at: string | null
          id: string
          member_id: string
          notes: string | null
          recorded_at: string
          recorded_by: string | null
          status: string
          work_date: string
        }[]
        SetofOptions: {
          from: "*"
          to: "workspace_attendance"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      workspace_review_leave: {
        Args: { p_decision: string; p_id: string; p_reviewer: string }
        Returns: undefined
      }
      workspace_submission_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          member_id: string
          pending: number
          reviewed: number
        }[]
      }
      workspace_team_work: {
        Args: Record<PropertyKey, never>
        Returns: {
          done_tasks: number
          member_id: string
          member_name: string
          open_tasks: number
          overdue_tasks: number
          planned_content: number
          recent_work: Json
          upcoming_meetings: number
          upcoming_shoots: number
        }[]
      }
      workspace_weekly_team_work: {
        Args: { p_weeks_ago: number }
        Returns: {
          completed_by_day: Json
          member_id: string
          member_name: string
          pending_work: Json
        }[]
      }
    }
    Enums: {
      app_role: "founder" | "member"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["founder", "member"],
    },
  },
} as const

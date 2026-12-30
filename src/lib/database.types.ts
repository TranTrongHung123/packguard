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
      packing_sessions: {
        Row: {
          created_at: string
          duration_ms: number
          employee_code: string
          employee_id: string
          ended_at: string
          id: string
          outcome: string
          shipment_id: string
          shop_id: string
          started_at: string
        }
        Insert: {
          created_at?: string
          duration_ms: number
          employee_code: string
          employee_id: string
          ended_at: string
          id: string
          outcome: string
          shipment_id: string
          shop_id: string
          started_at: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          employee_code?: string
          employee_id?: string
          ended_at?: string
          id?: string
          outcome?: string
          shipment_id?: string
          shop_id?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "packing_sessions_shop_id_employee_id_fkey"
            columns: ["shop_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["shop_id", "id"]
          },
          {
            foreignKeyName: "packing_sessions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "packing_sessions_shop_id_shipment_id_fkey"
            columns: ["shop_id", "shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["shop_id", "id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          employee_code: string
          id: string
          must_change_password: boolean
          role: string
          shop_id: string
          username: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          employee_code: string
          id: string
          must_change_password?: boolean
          role: string
          shop_id: string
          username?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          employee_code?: string
          id?: string
          must_change_password?: boolean
          role?: string
          shop_id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          created_at: string
          id: string
          shop_id: string
          status: string
          tracking_code: string
        }
        Insert: {
          created_at?: string
          id?: string
          shop_id: string
          status?: string
          tracking_code: string
        }
        Update: {
          created_at?: string
          id?: string
          shop_id?: string
          status?: string
          tracking_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipments_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shops: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      videos: {
        Row: {
          id: string
          mime_type: string
          object_path: string
          session_id: string
          shop_id: string
          size_bytes: number
          sync_status: string
          synced_at: string | null
        }
        Insert: {
          id: string
          mime_type: string
          object_path: string
          session_id: string
          shop_id: string
          size_bytes: number
          sync_status?: string
          synced_at?: string | null
        }
        Update: {
          id?: string
          mime_type?: string
          object_path?: string
          session_id?: string
          shop_id?: string
          size_bytes?: number
          sync_status?: string
          synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "videos_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_shop_id_session_id_fkey"
            columns: ["shop_id", "session_id"]
            isOneToOne: false
            referencedRelation: "packing_sessions"
            referencedColumns: ["shop_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      confirm_shipment: { Args: { p_code: string }; Returns: string }
      confirm_video: { Args: { p_id: string }; Returns: boolean }
      prepare_video: {
        Args: {
          p_code: string
          p_duration_ms: number
          p_id: string
          p_mime_type: string
          p_outcome: string
          p_size_bytes: number
          p_started_at: string
        }
        Returns: {
          id: string
          mime_type: string
          object_path: string
          session_id: string
          shop_id: string
          size_bytes: number
          sync_status: string
          synced_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "videos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_employee_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
      set_video_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const

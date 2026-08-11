/**
 * Hand-authored to match InitialIdeasDiscussion/PROJECT_DATA_MODEL.md and
 * supabase/migrations/0001_init.sql exactly. Replace with
 * `supabase gen types typescript` output once a real Supabase project
 * exists — keep both in sync either way; the SQL migration is the actual
 * source of truth for what's running.
 *
 * Shape (Tables/Views/Functions/Relationships) matches what
 * @supabase/supabase-js's GenericSchema requires structurally — verified
 * against node_modules/@supabase/supabase-js's bundled types, not assumed.
 */
export type TargetTool =
  | "claude"
  | "chatgpt"
  | "gemini"
  | "midjourney"
  | "dalle"
  | "other";

export type SourceFormat = "raw" | "md" | "json" | "txt";

export type ModerationCategory =
  | "illegal_dangerous"
  | "sexual_minors"
  | "hate_bias"
  | "security_injection"
  | "compliance"
  | "vulgar"
  | "check_error";

export type ModerationVerdict = "rejected_content" | "rejected_check_error";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          created_at: string;
        };
        Insert: {
          id: string;
          username: string;
          created_at?: string;
        };
        Update: {
          username?: string;
        };
        Relationships: [];
      };
      prompts: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          body: string;
          source_format: SourceFormat;
          target_tool: TargetTool;
          status: "published";
          download_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          body: string;
          source_format: SourceFormat;
          target_tool: TargetTool;
          status?: "published";
          download_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          body?: string;
          target_tool?: TargetTool;
          download_count?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prompts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tags: {
        Row: {
          id: string;
          label: string;
        };
        Insert: {
          id?: string;
          label: string;
        };
        Update: {
          label?: string;
        };
        Relationships: [];
      };
      prompt_tags: {
        Row: {
          prompt_id: string;
          tag_id: string;
        };
        Insert: {
          prompt_id: string;
          tag_id: string;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "prompt_tags_prompt_id_fkey";
            columns: ["prompt_id"];
            isOneToOne: false;
            referencedRelation: "prompts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prompt_tags_tag_id_fkey";
            columns: ["tag_id"];
            isOneToOne: false;
            referencedRelation: "tags";
            referencedColumns: ["id"];
          },
        ];
      };
      ratings: {
        Row: {
          id: string;
          prompt_id: string;
          user_id: string;
          value: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          prompt_id: string;
          user_id: string;
          value: number;
          created_at?: string;
        };
        Update: {
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "ratings_prompt_id_fkey";
            columns: ["prompt_id"];
            isOneToOne: false;
            referencedRelation: "prompts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ratings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_log: {
        Row: {
          id: string;
          user_id: string;
          submitted_title: string | null;
          submitted_body: string | null;
          target_tool: TargetTool;
          verdict: ModerationVerdict;
          category: ModerationCategory;
          reason: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          submitted_title?: string | null;
          submitted_body?: string | null;
          target_tool: TargetTool;
          verdict: ModerationVerdict;
          category: ModerationCategory;
          reason: string;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "moderation_log_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          user_id: string;
          action: string;
          window_start: string;
          count: number;
        };
        Insert: {
          user_id: string;
          action: string;
          window_start: string;
          count?: number;
        };
        Update: {
          count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "rate_limits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ip_rate_limits: {
        Row: {
          ip: string;
          action: string;
          window_start: string;
          count: number;
        };
        Insert: {
          ip: string;
          action: string;
          window_start: string;
          count?: number;
        };
        Update: {
          count?: number;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      increment_download_count: {
        Args: { p_prompt_id: string };
        Returns: void;
      };
      check_rate_limit: {
        Args: {
          p_user_id: string;
          p_action: string;
          p_window_start: string;
          p_limit: number;
        };
        Returns: boolean;
      };
      check_ip_rate_limit: {
        Args: {
          p_ip: string;
          p_action: string;
          p_window_start: string;
          p_limit: number;
        };
        Returns: boolean;
      };
      leaderboard: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_user_id?: string | null;
        };
        Returns: {
          user_id: string;
          username: string;
          post_count: number;
          total_downloads: number;
          avg_rating: number;
          score: number;
          rank: number;
        }[];
      };
      search_prompts: {
        Args: {
          p_query?: string | null;
          p_target_tool?: string | null;
          p_tag?: string | null;
          p_sort?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: {
          id: string;
          title: string;
          body_preview: string;
          target_tool: TargetTool;
          download_count: number;
          created_at: string;
          poster_username: string;
          avg_rating: number;
          rating_count: number;
          labels: string[] | null;
        }[];
      };
    };
  };
}

export interface Author {
  id: string;
  username: string;
}

export interface Prompt {
  id: string;
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string[];
  status: "draft" | "pending" | "published" | "rejected";
  moderation_reason: string | null;
  score: number;
  upvotes: number;
  downvotes: number;
  views: number;
  comment_count: number;
  author: Author;
  created_at: string;
  updated_at: string;
  my_vote: -1 | 0 | 1;
  is_favorite: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface UserPublic {
  id: string;
  username: string;
  bio: string;
  created_at: string;
  prompt_count: number;
  votes_received: number;
  favorite_count: number;
}

export interface UserMe extends UserPublic {
  email: string;
  is_admin: boolean;
}

export interface Comment {
  id: string;
  content: string;
  author: Author;
  created_at: string;
}

export type Provider = "openai" | "anthropic" | "gemini";

export interface ApiKeyStatus {
  provider: Provider;
  configured: boolean;
  hint: string | null;
  updated_at: string | null;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
}

export interface FacetCount {
  name: string;
  count: number;
}

export interface Facets {
  categories: FacetCount[];
  tags: FacetCount[];
}

export interface VoteResult {
  score: number;
  upvotes: number;
  downvotes: number;
  my_vote: -1 | 0 | 1;
}

export interface HelpRequest {
  id: string;
  title: string;
  body: string;
  status: "open" | "resolved";
  author: Author;
  created_at: string;
  reply_count: number;
}

export interface Reply {
  id: string;
  content: string;
  author: Author;
  created_at: string;
}

export interface AdminStats {
  users: number;
  prompts: number;
  published_prompts: number;
  pending_prompts: number;
  rejected_prompts: number;
  votes: number;
  comments: number;
  open_requests: number;
  open_reports: number;
  new_users_7d: number;
  new_prompts_7d: number;
}

export interface AdminReport {
  id: string;
  reason: string;
  status: string;
  created_at: string;
  reporter: Author;
  prompt: { id: string; title: string; status: string };
}

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  is_admin: boolean;
  is_active: boolean;
  created_at: string;
}

export interface PromptInput {
  title: string;
  description: string;
  content: string;
  category: string;
  tags: string[];
  draft: boolean;
}

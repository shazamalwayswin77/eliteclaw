export type DecisionAreaStatus = "COVERED" | "UNCLEAR" | "MISSING";
export type DeliverableStatus = "CONFIRMED_SCOPE" | "USER_DECIDED" | "BLOCKED";
export type QuestionPriority = "P0" | "P1" | "P2";
export type HighlightKind = "PLAIN" | "CONFIRMED" | "UNCLEAR" | "CONFLICT";

export interface QuoteSpan {
  quote: string;
  start: number;
  end: number;
}

export interface HighlightSegment {
  text: string;
  start: number;
  end: number;
  kind: HighlightKind;
  item_ids: string[];
}

export interface DecisionArea {
  id: string;
  name: string;
  status: DecisionAreaStatus;
  summary: string;
}

export interface ConfirmedItem {
  id: string;
  title: string;
  detail: string;
  area: string;
  area_id?: string | null;
  spans: QuoteSpan[];
}

export type BriefFieldKey =
  | "target_users"
  | "deliverables_and_pages"
  | "core_features"
  | "constraints_and_exclusions"
  | "timeline_deadline"
  | "content_and_responsibilities";

export interface DecisionOption {
  label: string;
  decision: string;
  tradeoff?: string;
}

export interface UnclearItem {
  id: string;
  title: string;
  why_unclear: string;
  area: string;
  area_id?: string | null;
  brief_field?: BriefFieldKey | null;
  spans: QuoteSpan[];
  downgraded_from_confirmed: boolean;
  suggested_options?: DecisionOption[];
}

export interface MissingDecision {
  id: string;
  area: string;
  area_id?: string | null;
  brief_field?: BriefFieldKey | null;
  title: string;
  impact: string;
  suggested_options?: DecisionOption[];
}

export interface ConflictItem {
  id: string;
  summary: string;
  span_a: QuoteSpan;
  span_b: QuoteSpan;
  resolution_question: string;
  area_id?: string | null;
  brief_field?: BriefFieldKey | null;
  suggested_options?: DecisionOption[];
}

export interface DeliverableItem {
  id: string;
  title: string;
  description: string;
  status: DeliverableStatus;
  blocked_by_id: string | null;
  blocked_by_label: string | null;
  unblocked_by_decision?: string;
}

export interface ClientQuestion {
  id: string;
  priority: QuestionPriority;
  area: string;
  question: string;
  why_it_matters: string;
  linked_gap_id: string | null;
}

export interface DraftBrief {
  summary: string;
  target_users: string;
  deliverables_and_pages: string;
  core_features: string;
  constraints_and_exclusions: string;
  timeline_deadline: string;
  content_and_responsibilities: string;
  confirmed_scope_bullets: string[];
  open_risks_note: string;
}

export interface SpecificationCoverage {
  covered_areas: number;
  total_areas: number;
  open_blockers: number;
}

export interface VerificationLog {
  provider: string;
  model: string;
  latency_ms: number;
  used_fallback: boolean;
  repair_attempted: boolean;
  total_quotes_proposed: number;
  verified_quotes_count: number;
  rejected_quotes: string[];
  downgraded_items_count: number;
  dropped_conflicts_count: number;
  ungrounded_brief_fields?: string[];
  checks_passed: string[];
}

export interface AnalyzeResponse {
  source_text: string;
  specification_coverage: SpecificationCoverage;
  decision_areas: DecisionArea[];
  confirmed_items: ConfirmedItem[];
  unclear_items: UnclearItem[];
  missing_decisions: MissingDecision[];
  conflicts: ConflictItem[];
  deliverables: DeliverableItem[];
  client_questions: ClientQuestion[];
  draft_brief: DraftBrief;
  highlight_segments: HighlightSegment[];
  verification_log: VerificationLog;
}

export interface UserDecision {
  id: string;
  targetType: "UNCLEAR" | "MISSING" | "CONFLICT";
  area: string;
  title: string;
  decisionText: string;
}

export interface WorkspaceState {
  baseResult: AnalyzeResponse;
  userDecisions: Record<string, UserDecision>;
  deliverables: DeliverableItem[];
  deliverablesChecked: Record<string, boolean>;
  questions: ClientQuestion[];
  draftBrief: DraftBrief;
}

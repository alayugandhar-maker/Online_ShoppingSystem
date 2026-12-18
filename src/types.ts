export interface ColumnSchema {
  name: string;
  dataType: string;
  udtName: string;
  isNullable: boolean;
  maxLength: number | null;
  isPrimaryKey: boolean;
  foreignKey: { table: string; column: string } | null;
}

export interface ConstraintSchema {
  name: string;
  type: string;
  definition: string;
}

export interface TableSchema {
  name: string;
  type: 'BASE TABLE' | 'VIEW';
  rowCount: number;
  primaryKeyColumn: string | null;
  columns: ColumnSchema[];
  constraints: ConstraintSchema[];
}

export interface OverviewMetrics {
  customers: number;
  sellers: number;
  categories: number;
  products: number;
  orders: number;
  returns: number;
  reviews: number;
  cartItems: number;
  totalOrderValue: number;
  totalRefundValue: number;
  avgProductPrice: number;
}

export interface OverviewProduct {
  product_id: number;
  product_name: string;
  category_name: string;
  shop_name: string;
  price: number;
  discount_pct: number;
  final_price: number;
  stock: number;
}

export interface OverviewOrder {
  order_id: number;
  customer_name: string;
  order_date: string;
  total_amount: number;
  order_status: string;
  estimated_delivery: string;
}

export interface OverviewReturn {
  return_id: number;
  order_id: number;
  customer_name: string;
  reason: string;
  return_date: string;
  status: string;
  refund_amount: number;
}

export interface OverviewReview {
  review_id: number;
  product_name: string;
  customer_name: string;
  rating: number;
  comment_text: string;
  review_date: string;
}

export interface OverviewData {
  metrics: OverviewMetrics;
  products: OverviewProduct[];
  orders: OverviewOrder[];
  returns: OverviewReturn[];
  reviews: OverviewReview[];
}

export interface ParsedQuery {
  id: string;
  number: number;
  title: string;
  phase: string;
  sql: string;
}

export interface SqlStatementResult {
  statementIndex: number;
  fields: string[];
  rows: Record<string, unknown>[];
  affectedRows: number;
}

export interface SqlExecutionResponse {
  ok: boolean;
  durationMs?: number;
  results?: SqlStatementResult[];
  message?: string;
  detail?: string;
  constraint?: string;
  code?: string;
}

export interface RunAllReportItem {
  id: string;
  number: number;
  title: string;
  phase: string;
  ok: boolean;
  rowCount: number;
  affectedRows: number;
  durationMs: number;
  error?: string;
  fields: string[];
  sampleRows: Record<string, unknown>[];
}

export interface RepoFilesData {
  ddl: string;
  dml: string;
  sqlQueries: string;
  readme: string;
  diagrams: { name: string; url: string }[];
  screenshots: { name: string; url: string }[];
}

import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  PackageCheck,
  Search,
  Star,
  Truck,
  XCircle,
} from 'lucide-react';
import type { OverviewData } from '../types';

interface OverviewViewProps {
  refreshSignal: number;
  onNavigateTable: (tableName: string) => void;
  onNavigateSql: () => void;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

function StatusDisplay({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  if (normalized === 'delivered' || normalized === 'refunded' || normalized === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (normalized === 'shipped' || normalized === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
        <Truck className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (normalized === 'placed' || normalized === 'requested' || normalized === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export default function OverviewView({
  refreshSignal,
  onNavigateTable,
  onNavigateSql,
}: OverviewViewProps) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch('/api/overview')
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || 'Failed to load database overview');
        }
        return res.json();
      })
      .then((json: OverviewData) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load overview');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshSignal]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="h-24 rounded-lg border border-slate-200 bg-white p-5 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-lg border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        <p className="font-semibold">Unable to load database overview</p>
        <p className="mt-1 text-red-700">{error || 'Unknown error'}</p>
      </div>
    );
  }

  const categories = ['All', ...Array.from(new Set(data.products.map((p) => p.category_name)))];
  const filteredProducts = data.products.filter((p) => {
    const matchesCat = selectedCategory === 'All' || p.category_name === selectedCategory;
    const q = productSearch.trim().toLowerCase();
    const matchesText =
      !q ||
      p.product_name.toLowerCase().includes(q) ||
      p.shop_name.toLowerCase().includes(q) ||
      p.category_name.toLowerCase().includes(q);
    return matchesCat && matchesText;
  });

  return (
    <div className="space-y-6">
      {/* Page Title & Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Online Shopping System Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live relational dataset across 10 PostgreSQL tables · Customer, Seller, Product, Orders, and Returns
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateSql}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <span>Open SQL Workbench (Q1–Q32)</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Registered Customers</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {data.metrics.customers}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{data.metrics.sellers} sellers</span>
            <span aria-hidden="true">·</span>
            <span>{data.metrics.cartItems} cart items</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Catalog Products</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {data.metrics.products}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{data.metrics.categories} categories</span>
            <span aria-hidden="true">·</span>
            <span>Avg {formatInr(data.metrics.avgProductPrice)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Order Value</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInr(data.metrics.totalOrderValue)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{data.metrics.orders} orders</span>
            <span aria-hidden="true">·</span>
            <span>{data.metrics.reviews} verified reviews</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Return Refunds</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInr(data.metrics.totalRefundValue)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{data.metrics.returns} return requests</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigateTable('return')}
              className="text-blue-600 hover:underline whitespace-nowrap"
            >
              Inspect Return table
            </button>
          </div>
        </div>
      </div>

      {/* Product Catalog Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Product Catalog</h2>
            <p className="text-xs text-slate-500">
              Joined across Product, Category, and Seller tables
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter products..."
                className="w-48 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => onNavigateTable('product')}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Manage Products
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-2.5">ID</th>
                <th className="px-5 py-2.5">Product Name</th>
                <th className="px-5 py-2.5">Category</th>
                <th className="px-5 py-2.5">Seller Shop</th>
                <th className="px-5 py-2.5 text-right">Base Price</th>
                <th className="px-5 py-2.5 text-right">Discount</th>
                <th className="px-5 py-2.5 text-right">Final Price</th>
                <th className="px-5 py-2.5 text-right">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-sm text-slate-500">
                    No products match the active filter.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((item) => (
                  <tr key={item.product_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                      {item.product_id}
                    </td>
                    <td className="px-5 py-2.5 font-medium text-slate-900">{item.product_name}</td>
                    <td className="px-5 py-2.5 text-slate-600">{item.category_name}</td>
                    <td className="px-5 py-2.5 text-slate-600">{item.shop_name}</td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {formatInr(item.price)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {item.discount_pct}%
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatInr(item.final_price)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {item.stock}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Orders & Returns Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Orders */}
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Orders</h2>
              <p className="text-xs text-slate-500">Orders joined with Customer</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTable('orders')}
              className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0"
            >
              Open table
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5">Order</th>
                  <th className="px-5 py-2.5">Customer</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.orders.map((ord) => (
                  <tr key={ord.order_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                      #{ord.order_id}
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="font-medium text-slate-900">{ord.customer_name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {ord.order_date} · Est. {ord.estimated_delivery}
                      </div>
                    </td>
                    <td className="px-5 py-2.5">
                      <StatusDisplay status={ord.order_status} />
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                      {formatInr(ord.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Returns */}
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Returns & Refunds</h2>
              <p className="text-xs text-slate-500">Return records linked to Orders</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTable('return')}
              className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0"
            >
              Open table
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5">Return</th>
                  <th className="px-5 py-2.5">Customer & Reason</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.returns.map((ret) => (
                  <tr key={ret.return_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-600 tabular-nums">
                      #{ret.return_id}
                    </td>
                    <td className="px-5 py-2.5">
                      <div className="font-medium text-slate-900">
                        {ret.customer_name} · Order #{ret.order_id}
                      </div>
                      <div className="text-xs text-slate-500">{ret.reason}</div>
                    </td>
                    <td className="px-5 py-2.5">
                      <StatusDisplay status={ret.status} />
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                      {formatInr(ret.refund_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Customer Reviews */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-slate-500" />
            <h2 className="text-base font-semibold text-slate-900">Customer Reviews</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTable('review')}
            className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0"
          >
            Manage Reviews
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {data.reviews.map((rev) => (
            <div
              key={rev.review_id}
              className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="text-sm font-medium text-slate-900">{rev.product_name}</div>
                <p className="mt-0.5 text-sm text-slate-600">{rev.comment_text}</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                <span className="inline-flex items-center gap-1 font-medium text-slate-900">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  {rev.rating}/5
                </span>
                <span aria-hidden="true">·</span>
                <span>{rev.customer_name}</span>
                <span aria-hidden="true">·</span>
                <span>{rev.review_date}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

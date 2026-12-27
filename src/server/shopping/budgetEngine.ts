import type {
  ProductEvaluationRecord,
  ProductRecord,
  ProductVerdict,
  ProfileRecord,
  PurchasePriority,
} from '@/lib/types';

export interface BudgetLineItem {
  product_id: string;
  name: string;
  brand: string;
  category: string;
  colour: string;
  display_image_url: string | null;
  price: number | null;
  currency: string;
  verdict: ProductVerdict | null;
  purchase_priority: PurchasePriority;
  planned_for_month: boolean;
  within_item_cap: boolean | null;
  percent_of_monthly_budget: number | null;
}

export interface ShoppingBudgetSummary {
  primary_currency: string;
  monthly_budget: number | null;
  max_per_item: number | null;
  wishlist_total_primary: number;
  planned_total_primary: number;
  high_priority_total_primary: number;
  estimated_remaining_after_planned: number | null;
  estimated_remaining_after_wishlist: number | null;
  totals_by_currency: Record<string, number>;
  priced_count: number;
  unpriced_count: number;
  items: BudgetLineItem[];
}

const PRIORITY_RANK: Record<PurchasePriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const VERDICT_RANK: Record<ProductVerdict, number> = {
  BUY: 0,
  CONSIDER: 1,
  SKIP: 2,
};

export function calculateShoppingBudgetSummary(
  profile: ProfileRecord | null,
  products: ProductRecord[],
  evaluations: ProductEvaluationRecord[],
): ShoppingBudgetSummary {
  const primaryCurrency = profile?.shopping_budget_currency || '₹';
  const monthlyBudget =
    profile?.shopping_budget_monthly != null ? Number(profile.shopping_budget_monthly) : null;
  const maxPerItem =
    profile?.shopping_budget_max_item != null ? Number(profile.shopping_budget_max_item) : null;

  const evalByProductId = new Map<string, ProductEvaluationRecord>();
  for (const ev of evaluations) {
    if (!evalByProductId.has(ev.product_id)) {
      evalByProductId.set(ev.product_id, ev);
    }
  }

  const totalsByCurrency: Record<string, number> = {};
  let wishlistTotalPrimary = 0;
  let plannedTotalPrimary = 0;
  let highPriorityTotalPrimary = 0;
  let pricedCount = 0;
  let unpricedCount = 0;

  const items: BudgetLineItem[] = products.map((product) => {
    const evalRec = evalByProductId.get(product.id);
    const priority: PurchasePriority =
      product.purchase_priority ?? evalRec?.purchase_priority ?? 'medium';
    const planned = Boolean(product.planned_for_month);
    const currency = product.currency || primaryCurrency;
    const price =
      product.price != null && Number.isFinite(Number(product.price))
        ? Number(product.price)
        : null;

    if (price != null) {
      pricedCount += 1;
      totalsByCurrency[currency] = Number(
        ((totalsByCurrency[currency] ?? 0) + price).toFixed(2),
      );
      if (currency === primaryCurrency) {
        wishlistTotalPrimary += price;
        if (planned) plannedTotalPrimary += price;
        if (priority === 'high') highPriorityTotalPrimary += price;
      }
    } else {
      unpricedCount += 1;
    }

    const withinItemCap =
      price != null && maxPerItem != null && currency === primaryCurrency
        ? price <= maxPerItem
        : null;

    const percentOfMonthly =
      price != null &&
      monthlyBudget != null &&
      monthlyBudget > 0 &&
      currency === primaryCurrency
        ? Number(((price / monthlyBudget) * 100).toFixed(1))
        : null;

    return {
      product_id: product.id,
      name: product.name,
      brand: product.brand || product.platform,
      category: product.category,
      colour: product.colour,
      display_image_url: product.display_image_url ?? null,
      price,
      currency,
      verdict: evalRec?.verdict ?? null,
      purchase_priority: priority,
      planned_for_month: planned,
      within_item_cap: withinItemCap,
      percent_of_monthly_budget: percentOfMonthly,
    };
  });

  items.sort((a, b) => {
    const pDiff = PRIORITY_RANK[a.purchase_priority] - PRIORITY_RANK[b.purchase_priority];
    if (pDiff !== 0) return pDiff;
    const aVerdict = a.verdict ? VERDICT_RANK[a.verdict] : 3;
    const bVerdict = b.verdict ? VERDICT_RANK[b.verdict] : 3;
    if (aVerdict !== bVerdict) return aVerdict - bVerdict;
    return Number(b.planned_for_month) - Number(a.planned_for_month);
  });

  wishlistTotalPrimary = Number(wishlistTotalPrimary.toFixed(2));
  plannedTotalPrimary = Number(plannedTotalPrimary.toFixed(2));
  highPriorityTotalPrimary = Number(highPriorityTotalPrimary.toFixed(2));

  return {
    primary_currency: primaryCurrency,
    monthly_budget: monthlyBudget,
    max_per_item: maxPerItem,
    wishlist_total_primary: wishlistTotalPrimary,
    planned_total_primary: plannedTotalPrimary,
    high_priority_total_primary: highPriorityTotalPrimary,
    estimated_remaining_after_planned:
      monthlyBudget != null ? Number((monthlyBudget - plannedTotalPrimary).toFixed(2)) : null,
    estimated_remaining_after_wishlist:
      monthlyBudget != null ? Number((monthlyBudget - wishlistTotalPrimary).toFixed(2)) : null,
    totals_by_currency: totalsByCurrency,
    priced_count: pricedCount,
    unpriced_count: unpricedCount,
    items,
  };
}

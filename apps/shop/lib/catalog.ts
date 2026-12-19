import { slotState, type SlotState } from "./domain/delivery"
import { onlineWindowState } from "./domain/order"
import { pickupPointState, type PickupPointState } from "./domain/pickup"
import { saleWindow } from "./domain/product"
import { availability } from "./domain/stock"
import { CATEGORIES, type Bundle, type Campaign, type CampaignOffers, type Category, type PaymentMethod, type Product, type Variant } from "./domain/types"

/*
 * What the buyer's pages send to the browser: no stock counters or caps,
 * only what a buyer needs to choose.
 */

export interface CatalogVariant {
  id: string
  label: string
  priceFen: number
  /** Units an online order can still take. */
  available: number
  /** Units left at all; > 0 with available 0 means "only at the booth". */
  remaining: number
}

export interface CatalogProduct {
  id: string
  name: string
  description: string
  category: Category
  imageUrl?: string
  sizeChart?: CatalogSizeChart
  /** Checkout asks for a custom nickname for every unit. */
  allowNickname?: boolean
  /** Short labels: "New", "Spicy". */
  tags: string[]
  allergens: string[]
  /** ISO date, set while the product isn't on sale yet: shown, not orderable. */
  onSaleFrom?: string
  /** ISO date its sale ends, if it has one. Past it, the product leaves the catalog. */
  onSaleUntil?: string
  /** The pickup points it can be picked up at; missing: any. */
  pickupPointIds?: string[]
  variants: CatalogVariant[]
}

/** A product's size chart: the measurement table, the image, or both. */
export interface CatalogSizeChart {
  /** Column names, in cm. */
  measures: string[]
  /** One row per variant, in the product's order. */
  rows: { label: string; values: string[] }[]
  note: string
  imageUrl?: string
}

/** One product inside a bundle, with the variants a buyer can pick from. */
export interface CatalogComponent {
  productId: string
  name: string
  /** Units of the picked variant in one bundle. */
  qty: number
  sizeChart?: CatalogSizeChart
  /** As on the product. */
  pickupPointIds?: string[]
  variants: CatalogVariant[]
}

export interface CatalogBundle {
  id: string
  name: string
  description: string
  imageUrl?: string
  priceFen: number
  components: CatalogComponent[]
}

/** A delivery slot as checkout shows it. */
export interface CatalogSlot {
  id: string
  /** ISO dates, for the client. */
  startsAt: string
  endsAt: string
  state: SlotState
}

/** A pickup point as checkout shows it. */
export interface CatalogPickupPoint {
  id: string
  place: string
  /** ISO dates, for the client. */
  startsAt: string
  endsAt: string
  state: PickupPointState
}

export interface Catalog {
  campaignId: string
  campaignName: string
  /** The campaign's URL name: its catalog is /[slug], its checkout /[slug]/checkout. */
  slug: string
  tagline: string
  coverImageUrl?: string
  /** Where and when the booth sells. */
  boothInfo: string
  /** ISO dates, for the client; null for no limit. */
  onlineOpensAt: string | null
  onlineClosesAt: string | null
  window: "not_open" | "open" | "closed"
  /** A draft opened by staff: orders placed now are test orders. */
  testOrdering: boolean
  offers: CampaignOffers
  deliveryFeeFen: number
  deliverySlots: CatalogSlot[]
  pickupPoints: CatalogPickupPoint[]
  paymentWindowMinutes: number
  /** Products sold on their own. */
  products: CatalogProduct[]
  bundles: CatalogBundle[]
  /** The catalog's sections, top to bottom; only those with something in them. */
  sections: CatalogSection[]
}

export type CatalogSection = "bundles" | Category

/**
 * Each section sits where its lowest Order puts it, so shop admins can move
 * a whole section from the product and bundle forms. On a tie, bundles come
 * first, then the categories in CATEGORIES order.
 */
export function sectionOrder(products: Pick<Product, "category" | "sortOrder">[], bundles: Pick<Bundle, "sortOrder">[]) {
  const lowest = new Map<CatalogSection, number>()
  const add = (section: CatalogSection, sortOrder: number) =>
    lowest.set(section, Math.min(lowest.get(section) ?? Infinity, sortOrder))
  for (const b of bundles) add("bundles", b.sortOrder)
  for (const p of products) add(p.category, p.sortOrder)
  return (["bundles", ...CATEGORIES] as CatalogSection[])
    .filter((s) => lowest.has(s))
    .sort((a, b) => lowest.get(a)! - lowest.get(b)!)
}

export function mediaUrl(path: string) {
  return `/media/${path.split("/").map(encodeURIComponent).join("/")}`
}

/**
 * `products` must include the inactive ones, since a bundle may contain a
 * product that is not sold on its own. Bundles with a missing product are
 * left out. Products whose sale dates are over are left out too; upcoming
 * ones are listed with their start, for buyers to see what is coming. `slotPlaces` is how many orders each delivery slot holds
 * (store.slotPlaces); without it every slot counts as empty.
 * `staff` opens a draft for test orders.
 */
export function toCatalog(
  campaign: Campaign,
  products: Product[],
  bundles: Bundle[],
  { now = new Date(), slotPlaces = new Map<string, number>(), staff = false } = {}
): Catalog {
  const byId = new Map(products.map((p) => [p.id, p]))
  // Without a booth there are no walk-ins to keep stock for.
  const toCatalogVariant = (v: Variant): CatalogVariant => {
    const a = availability(v, campaign.offers.booth)
    return { id: v.id, label: v.label, priceFen: v.priceFen, available: a.onlineRemaining, remaining: a.remaining }
  }
  const listedProducts = products.filter((p) => p.active && saleWindow(p, now) !== "ended")
  const listedBundles = bundles.filter((b) => b.active && b.components.every((c) => byId.has(c.productId)))
  return {
    campaignId: campaign.id,
    campaignName: campaign.name,
    slug: campaign.slug,
    tagline: campaign.tagline,
    coverImageUrl: campaign.coverImagePath ? mediaUrl(campaign.coverImagePath) : undefined,
    boothInfo: campaign.boothInfo,
    onlineOpensAt: campaign.onlineOpensAt?.toISOString() ?? null,
    onlineClosesAt: campaign.onlineClosesAt?.toISOString() ?? null,
    window: onlineWindowState(campaign, now, { staff }),
    testOrdering: staff && campaign.status === "draft",
    offers: campaign.offers,
    deliveryFeeFen: campaign.deliveryFeeFen,
    deliverySlots: campaign.offers.delivery
      ? campaign.deliverySlots.map((s) => ({
          id: s.id,
          startsAt: s.startsAt.toISOString(),
          endsAt: s.endsAt.toISOString(),
          state: slotState(s, slotPlaces.get(s.id) ?? 0, now),
        }))
      : [],
    pickupPoints: campaign.offers.pickup
      ? campaign.pickupPoints.map((p) => ({
          id: p.id,
          place: p.place,
          startsAt: p.startsAt.toISOString(),
          endsAt: p.endsAt.toISOString(),
          state: pickupPointState(p, now),
        }))
      : [],
    paymentWindowMinutes: campaign.paymentWindowMinutes,
    products: listedProducts.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      imageUrl: p.imagePath ? mediaUrl(p.imagePath) : undefined,
      sizeChart: sizeChartOf(p),
      allowNickname: p.allowNickname || undefined,
      tags: p.tags,
      allergens: p.allergens,
      onSaleFrom: saleWindow(p, now) === "upcoming" ? p.onSaleFrom!.toISOString() : undefined,
      onSaleUntil: p.onSaleUntil?.toISOString(),
      pickupPointIds: campaign.offers.pickup ? p.pickupPointIds : undefined,
      variants: p.variants.map(toCatalogVariant),
    })),
    bundles: listedBundles.map((b) => ({
      id: b.id,
      name: b.name,
      description: b.description,
      imageUrl: b.imagePath ? mediaUrl(b.imagePath) : undefined,
      priceFen: b.priceFen,
      components: b.components.map((component) => {
        const product = byId.get(component.productId)!
        return {
          productId: product.id,
          name: product.name,
          qty: component.qty,
          sizeChart: sizeChartOf(product),
          pickupPointIds: campaign.offers.pickup ? product.pickupPointIds : undefined,
          variants: product.variants.map(toCatalogVariant),
        }
      }),
    })),
    sections: sectionOrder(listedProducts, listedBundles),
  }
}

/** The size chart buyers can open, or undefined when the product has none. */
export function sizeChartOf(product: Product): CatalogSizeChart | undefined {
  const measures = product.sizeChart?.measures ?? []
  const imageUrl = product.sizeChartPath ? mediaUrl(product.sizeChartPath) : undefined
  if (measures.length === 0 && !imageUrl) return undefined
  return {
    measures,
    rows: measures.length
      ? product.variants.map((v) => ({ label: v.label, values: measures.map((_, i) => v.measurements?.[i] ?? "") }))
      : [],
    note: product.sizeChart?.note ?? "",
    imageUrl,
  }
}

export const CATEGORY_LABELS: Record<Category, string> = {
  food: "Food and drinks",
  merch: "Merchandise",
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  wechat: "WeChat Pay",
  alipay: "Alipay",
  bank: "Bank transfer",
  cash: "Cash",
}

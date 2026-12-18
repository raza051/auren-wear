import { z } from 'zod';
import { currencies, id, mediaUrl, slug, type Address, type Currency, type CustomerOrder, type Variant } from './contracts.js';

export type AdminEntry = { _id: string; createdAt: string };
export const staffRoles = ['Super Admin', 'Store Manager', 'Product Manager', 'Order Manager', 'Marketing Manager', 'Customer Support'] as const;

export const campaignInput = z.object({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(['Seasonal', 'Limited drop', 'Newsletter', 'Announcement']),
  copy: z.string().trim().min(1).max(500),
  scheduledAt: z.iso.datetime().nullable(),
});
export type AdminCampaign = AdminEntry & z.infer<typeof campaignInput>;

export const staffInput = z.object({ name: z.string().trim().min(1).max(100), email: z.email().trim().toLowerCase(), role: z.enum(staffRoles) });
export type DemoStaff = AdminEntry & z.infer<typeof staffInput>;
export const appearanceInput = z.object({
  background: z.string().regex(/^#[a-f0-9]{6}$/i),
  foreground: z.string().regex(/^#[a-f0-9]{6}$/i),
  accent: z.string().regex(/^#[a-f0-9]{6}$/i),
  wordmark: z.string().trim().min(1).max(60),
  logo: z.union([mediaUrl, z.literal('')]),
  type: z.enum(['Editorial', 'Studio']),
  announcement: z.string().trim().min(1).max(180),
  showAnnouncement: z.boolean(),
  showFeatured: z.boolean(),
  featuredCollection: z.union([slug,z.literal('')]),
  preloader: z.boolean(),
  motion: z.enum(['Full', 'Reduced']),
});
export const workspaceSettingsInput = z.object({
  businessName:z.string().trim().min(1).max(120), city:z.string().trim().min(1).max(90),
  notificationEmail:z.union([z.email(),z.literal('')]), emailSender:z.string().trim().max(100),
  orderDigest:z.boolean(), lowStockDigest:z.boolean(),
  sessionMinutes:z.number().int().min(15).max(720), requireMfa:z.boolean(),
});
export type WorkspaceSettings = z.infer<typeof workspaceSettingsInput>;
export const defaultWorkspaceSettings:WorkspaceSettings = {
  businessName:'AUREN WEAR',city:'Lahore',notificationEmail:'',emailSender:'AUREN WEAR',
  orderDigest:true,lowStockDigest:true,sessionMinutes:60,requireMfa:false,
};
export type AppearanceDraft = z.infer<typeof appearanceInput>;
export const approvedAppearance: AppearanceDraft = {
  background:'#080808', foreground:'#f4f1ea', accent:'#d7ff00', wordmark:'AUREN WEAR', logo:'', type:'Editorial',
  announcement:'Free shipping on orders over PKR 20,000', showAnnouncement:true, showFeatured:true, featuredCollection:'',
  preloader:true, motion:'Full',
};

export const stockAdjustment = z.object({ variantId:id, stock:z.number().int().min(0).max(1000000), expected:z.number().int().min(0) });
export type StockMovement = AdminEntry & { variantId:string; sku:string; before:number; after:number; actor:string };
export type InventoryRow = Variant & { productId:string; productName:string; reserved:number };
export type LocalMedia = AdminEntry & { url:string; name:string; alt:string; category:string; type:string; bytes:number; width:number; height:number; bundled?:boolean };

export type CustomerSummary = AdminEntry & {
  name:string; email:string; verified:boolean; orders:number; spending:Partial<Record<Currency,number>>;
  lastPurchase?:string; segment:'New'|'Returning'|'Buyer';
};
export type AdminCustomer = CustomerSummary & {
  purchases:CustomerOrder[]; addresses:Address[]; wishlist:{ name:string; slug:string }[]; notes:{ body:string; actor:string; at:string }[];
};

export const couponInput = z.object({
  code:z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,32}$/),
  percent:z.number().int().min(0).max(90).default(0),
  fixed:z.number().int().min(0).max(100000000).default(0),
  currency:z.enum(currencies).default('PKR'),
  minimum:z.number().int().min(0).max(100000000).default(0),
  usageLimit:z.number().int().positive().max(1000000).nullable().optional(),
  products:z.array(slug).max(60).default([]),
  collections:z.array(slug).max(60).default([]),
  active:z.boolean(),
  startsAt:z.iso.datetime().nullable().optional(),
  expiresAt:z.iso.datetime().nullable().optional(),
}).refine(data => Boolean(data.percent) !== Boolean(data.fixed),'Choose either percentage or fixed amount')
  .refine(data => !data.startsAt || !data.expiresAt || data.startsAt < data.expiresAt,'Expiration must follow the start');
export type AdminCoupon = AdminEntry & Partial<Omit<z.input<typeof couponInput>, 'percent' | 'code' | 'active'>> & { code:string; percent:number; active:boolean };

export type AdminExtras = {
  campaigns:AdminCampaign[]; staff:DemoStaff[]; appearance?:AppearanceDraft; movements:StockMovement[];
  media:LocalMedia[]; mediaDetails:Record<string,{alt:string;category:string}>;
  notes:Record<string,AdminCustomer['notes']>;workspaceSettings?:WorkspaceSettings;
};
export const emptyAdminExtras = (): AdminExtras => ({campaigns:[],staff:[],movements:[],media:[],mediaDetails:{},notes:{}});

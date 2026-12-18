import { z } from 'zod';

export const currencies = ['PKR', 'USD'] as const;
export type Currency = typeof currencies[number];
export const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export const statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
export const slug = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
export const id = z.string().regex(/^[a-f0-9]{24}$/i);
export const email = z.email().trim().toLowerCase().max(254);
export const password = z.string().min(10).max(72).refine(value => new TextEncoder().encode(value).length <= 72, 'Password exceeds 72 bytes');
export const loginInput = z.object({email, password: z.string().min(1).max(72).refine(value => new TextEncoder().encode(value).length <= 72)});
export const registrationInput = loginInput.extend({name: z.string().trim().min(2).max(100), password});
const line = (max: number) => z.string().trim().min(1).max(max);
export const mediaUrl = z.string().max(600000).refine(value =>
  /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value) ||
  (value.length <= 500 && (/^\/media\/[a-z0-9/-]+\.(webp|jpg|png|avif|mp4)$/i.test(value) || /^https:\/\/res\.cloudinary\.com\/[a-z0-9_./%,-]+$/i.test(value) ||
    /^(https:\/\/firebasestorage\.googleapis\.com|http:\/\/127\.0\.0\.1:9199)\/v0\/b\/[a-z0-9.-]+\/o\/catalog%2F[0-9a-f-]{36}\.(jpeg|png|webp)\?alt=media&token=[a-z0-9-]+$/i.test(value))),
  'Use a bundled asset or a storefront image URL');
export const addressInput = z.object({name:line(100), line1:line(160),line2:z.string().trim().max(160).optional(),city:line(80),region:line(80),postalCode:z.string().trim().max(16),country:z.enum(['PK','US']),phone:z.string().trim().regex(/^[+0-9 ()-]{7,25}$/)});
export const cartItem = z.object({variantId:id, quantity:z.number().int().min(1).max(10)});
export const cartInput = z.array(cartItem).max(40).refine(items => new Set(items.map(item => item.variantId)).size === items.length, 'Duplicate variants');
export const quoteInput = z.object({items:cartInput.min(1),currency:z.enum(currencies).default('PKR'),country:z.enum(['PK','US']).default('PK'),coupon:z.string().trim().toUpperCase().max(32).optional()});
export const checkoutInput = quoteInput.omit({country:true}).extend({email,address:addressInput,method:z.enum(['cod','stripe']),requestId:z.uuid(),
  orderNotes:z.string().trim().max(600).optional(),shippingMethod:z.literal('standard').optional()});
export const variantInput = z.object({sku:line(48).transform(value=>value.toUpperCase()),size:z.enum(sizes),color:line(48),hex:z.string().regex(/^#[a-f0-9]{6}$/i),price:z.number().int().positive().max(100000000),compareAt:z.number().int().positive().max(100000000).optional(),currency:z.enum(currencies).default('PKR'),stock:z.number().int().min(0).max(1000000),media:z.array(mediaUrl).max(8).default([]),active:z.boolean().default(true)}).refine(v=>v.compareAt===undefined||v.compareAt>=v.price,'Compare-at price must be at least the sale price');
export const productInput = z.object({name:line(120),slug,description:line(5000),summary:line(260),media:z.array(mediaUrl).min(1).max(12),collections:z.array(slug).max(12),category:slug,material:line(120),weight:line(30),fit:line(48),care:line(1000),status:z.enum(['draft','active','archived']).default('draft'),featured:z.boolean().default(false),releaseAt:z.iso.datetime().nullable().optional(),seoTitle:z.string().max(70).optional(),seoDescription:z.string().max(170).optional()});
export const taxonomyInput=z.object({name:line(100),slug,description:line(1000),media:mediaUrl});
export const contactInput=z.object({name:line(100),email,subject:line(120),message:line(4000)});
export const reviewInput=z.object({productId:id,rating:z.number().int().min(1).max(5),title:line(80),body:line(1600)});
export const policyInput=z.object({shipping:line(5000),privacy:line(5000),terms:line(5000)});
export const contentInput=z.object({announcement:line(180),heroTop:line(35),heroBottom:line(35),heroCopy:line(180),heroMedia:mediaUrl,edition:line(40),manifesto:line(180),manifestoMedia:mediaUrl,dropSlug:slug,dropMedia:mediaUrl,lookbookTitle:line(100),lookbook:z.array(z.object({image:mediaUrl,alt:line(160),product:slug,x:z.number().min(3).max(97),y:z.number().min(3).max(97)})).min(1).max(10),newsletterHeadline:line(100)});
export const settingsInput=z.object({brand:line(60),tagline:line(90),contactEmail:email,instagram:z.union([z.url().refine(v=>v.startsWith('https://')),z.literal('')]),defaultCurrency:z.enum(currencies),enabledCurrencies:z.array(z.enum(currencies)).min(1).max(2),cod:z.boolean(),stripe:z.boolean(),taxBps:z.number().int().min(0).max(10000),shipping:z.object({PKR:z.number().int().min(0).max(100000000),USD:z.number().int().min(0).max(100000000)}),freeShipping:z.object({PKR:z.number().int().positive().max(100000000),USD:z.number().int().positive().max(100000000)}),deliveryEstimate:line(100),policies:policyInput}).refine(v=>v.enabledCurrencies.includes(v.defaultCurrency),'Default currency must be enabled');
export const defaults = {
  brand:'AUREN WEAR',tagline:'Beyond Ordinary.',contactEmail:'studio@aurenwear.example',instagram:'',defaultCurrency:'PKR' as const,enabledCurrencies:['PKR'] as Currency[],
  cod:true,stripe:false,taxBps:0,shipping:{PKR:35000,USD:2000},freeShipping:{PKR:2000000,USD:15000},deliveryEstimate:'Pakistan · 3–5 working days',
  policies:{shipping:'Shipping options and charges are shown during checkout. Contact our studio with the order number to request return instructions.',privacy:'We use contact and delivery details to operate the store and fulfill orders. Contact the studio for data inquiries.',terms:'Orders are subject to payment, delivery eligibility and product availability. Contact the studio for help with an order.'}
};
export const campaign = {
  announcement:'FREE SHIPPING ON ORDERS OVER PKR 20,000',heroTop:'NOT MADE',heroBottom:'TO FIT IN.',heroCopy:'Built for the ones who refuse to blend in.',heroMedia:'/media/campaign-hero.webp',edition:'ISSUE 001 / THE ORIGIN EDITION',manifesto:"WE DON’T FOLLOW CULTURE. WE CREATE IT.",manifestoMedia:'/media/editorial-03.webp',dropSlug:'after-hours-01',dropMedia:'/media/editorial-01.webp',lookbookTitle:'AFTER THE CITY SLEEPS.',newsletterHeadline:'STAY IN THE LOOP.',
  lookbook:[{image:'/media/editorial-01.webp',alt:'Black hoodie in an underground concrete garage',product:'auren-01',x:56,y:60},{image:'/media/editorial-02.webp',alt:'Ivory hoodie against a concrete wall',product:'ghost-form',x:46,y:53},{image:'/media/editorial-03.webp',alt:'Graphite hoodie on concrete stairs',product:'concrete-signal',x:59,y:62}]
};
export type CartItem=z.infer<typeof cartItem>;
export type Address=z.infer<typeof addressInput>;
export type Settings=z.infer<typeof settingsInput>;
export type Content=z.infer<typeof contentInput>;
export type Variant=z.infer<typeof variantInput>&{_id:string};
export type Product=z.infer<typeof productInput>&{_id:string;variants:Variant[];createdAt:string;updatedAt?:string};
export type Collection=z.infer<typeof taxonomyInput>&{_id:string;featured?:boolean;releaseAt?:string|null};
export type User={_id:string;name:string;email:string;role:'admin'|'customer';verified:boolean;adminRole?:string;permissions?:string[]};
export type Line={variantId:string;productId:string;slug:string;name:string;media?:string;sku:string;size:string;color:string;quantity:number;unitPrice:number;total:number};
export type Quote={lines:Line[];subtotal:number;discount:number;shipping:number;tax:number;total:number;currency:Currency};
export type CustomerOrder=Quote&{_id:string;number:string;email:string;address:Address;status:typeof statuses[number];paymentStatus:string;method:string;tracking?:string;createdAt:string;history:{status:string;at:string}[];demo?:boolean;emailConfirmation?:'queued'|'unavailable'};
export function money(amount:number, currency:Currency='PKR'){
  return new Intl.NumberFormat('en-PK',{style:'currency',currency,currencyDisplay:'code',maximumFractionDigits:amount%100===0?0:2}).format(amount/100);
}

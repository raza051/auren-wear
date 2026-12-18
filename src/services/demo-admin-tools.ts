import { z } from 'zod';
import { appearanceInput, approvedAppearance, campaignInput, emptyAdminExtras, staffInput, stockAdjustment, type AdminCustomer, type CustomerSummary, type LocalMedia } from '../shared/admin-contracts';
import { id as identifier, mediaUrl } from '../shared/contracts';
import { DEMO_ADMIN, id, publicOrder, timestamp, type LocalUser, type State } from '../mock/store';
import { findVariant, paginate, pagination } from './demo-catalog';
import { problem } from './transport';

type Log = (action: string, target: string) => void;

function customers(data: State): CustomerSummary[] {
  return data.users.filter(user => user.role === 'customer').map(({ _id, name, email, verified, createdAt }) => {
    const orders = data.orders.filter(order => order.owner === _id || order.email === email);
    const spending: CustomerSummary['spending'] = {};
    orders.filter(order => order.paymentStatus === 'paid' && !['cancelled','refunded'].includes(order.status))
      .forEach(order => { spending[order.currency] = (spending[order.currency] ?? 0) + order.total; });
    return {
      _id, name, email, verified, createdAt, spending, orders: orders.length,
      lastPurchase: orders.map(order => order.createdAt).sort().at(-1),
      segment: orders.length >= 2 ? 'Returning' : orders.length ? 'Buyer' : 'New',
    };
  });
}

export function adminTools(section: string, key: string | undefined, method: string, body: unknown, query: Record<string,string>, data: State, actor: LocalUser, log: Log) {
  const admin = data.admin ??= emptyAdminExtras();
  const entry = () => ({ _id: id(), createdAt: timestamp() });
  if (section === 'search' && method === 'GET') {
    const term = (query.q ?? '').trim().toLowerCase().slice(0, 80);
    if (!term) return [];
    const matches = (...fields: string[]) => fields.some(value => value.toLowerCase().includes(term));
    return [
      ...data.products.filter(product => matches(product.name, product.slug, ...product.variants.map(variant => variant.sku))).slice(0, 6).map(product =>
        ({ title:product.name, category:'Products', detail:product.variants[0]?.sku, href:'/products/'+product._id+'/edit' })),
      ...data.orders.filter(order => matches(order.number, order.address.name, order.email)).slice(0, 6).map(order =>
        ({ title:order.number, category:'Orders', detail:order.address.name, href:'/orders/'+order._id })),
      ...customers(data).filter(customer => matches(customer.name, customer.email)).slice(0, 6).map(customer =>
        ({ title:customer.name, category:'Customers', detail:customer.email, href:'/customers/'+customer._id })),
    ];
  }

  if (section === 'alerts' && method === 'GET') {
    return [
      ...data.orders.slice(0, 6).map(order => ({ id:'order:'+order._id, title:order.number, category:'Orders', detail:order.status, href:'/orders/'+order._id, at:order.createdAt })),
      ...data.products.filter(product => product.status === 'active').flatMap(product => product.variants
        .filter(variant => variant.active && variant.stock <= 5).map(variant => ({
          id:'stock:'+variant._id+':'+variant.stock, title:variant.sku, category:'Inventory', detail:variant.stock ? variant.stock+' available' : 'Out of stock', href:'/inventory',
        }))).slice(0, 12),
      ...data.messages.slice(0, 5).map(message => ({ id:'message:'+message._id, title:message.subject, category:'Messages', detail:message.name, href:'/newsletter', at:message.createdAt })),
      ...data.audits.slice(0, 10).map(audit => ({ id:'audit:'+audit._id, title:audit.action+' · '+audit.target, category:'Activity', detail:audit.actor, href:'/audit-logs', at:audit.createdAt })),
    ];
  }

  if (section === 'customers') {
    const rows = customers(data);
    if (!key && method === 'GET') return paginate(rows, pagination.parse(query));
    if (key && ['GET','PATCH'].includes(method)) {
      const customer = rows.find(row => row._id === key) ?? problem(404,'Customer not found.');
      if (method === 'PATCH') {
        const note = z.object({ body:z.string().trim().min(1).max(1000) }).parse(body);
        admin.notes[key] = [...(admin.notes[key] ?? []), {...note, actor:actor.name, at:timestamp()}];
        log('Added note',customer.name);
      }
      const detail: AdminCustomer = {
        ...customer, purchases:data.orders.filter(order => order.owner === key || order.email === customer.email).map(publicOrder),
        addresses:(data.addresses[key] ?? []).map(address => address.details),
        wishlist:data.products.filter(product => data.wishlists[key]?.includes(product._id)).map(({name,slug}) => ({name,slug})),
        notes:admin.notes[key] ?? [],
      };
      return detail;
    }
  }

  if (section === 'inventory' && key === 'history' && method === 'GET') return paginate(admin.movements,pagination.parse(query));
  if (section === 'inventory' && method === 'PATCH') {
    const changes = key
      ? [stockAdjustment.omit({variantId:true}).parse(body)].map(change => ({ ...change, variantId:key }))
      : z.array(stockAdjustment).min(1).max(500).refine(rows => new Set(rows.map(row => row.variantId)).size === rows.length, 'Each SKU can appear only once.').parse(body);
    const checked = changes.map(change => {
      const {variant} = findVariant(data,change.variantId) ?? problem(404,'Variant not found.');
      if (variant.stock !== change.expected) problem(409,variant.sku+' stock changed. Refresh the inventory before retrying.');
      return { variant, stock:change.stock };
    });
    for (const {variant, stock} of checked) {
      if (variant.stock === stock) continue;
      admin.movements.unshift({...entry(),variantId:variant._id,sku:variant.sku,before:variant.stock,after:stock,actor:actor.name});
      variant.stock = stock;
    }
    log('Adjusted stock', key ? checked[0].variant.sku : checked.length+' variants');
    return key ? checked[0].variant : { updated:checked.length };
  }

  if (section === 'marketing') {
    if (method === 'GET') return { items:admin.campaigns, subscribers:data.newsletter.length, releaseSignups:data.notifications.length };
    if (method === 'POST' || method === 'PUT') {
      const input = campaignInput.parse(body);
      const previous = key ? admin.campaigns.find(row => row._id === key) ?? problem(404,'Campaign not found.') : undefined;
      const record = { ...(previous ?? entry()), ...input };
      admin.campaigns = [record, ...admin.campaigns.filter(row => row._id !== record._id)];
      log(previous ? 'Updated' : 'Created', input.name);
      return record;
    }
  }

  if (section === 'appearance') {
    if (method === 'GET') return admin.appearance ?? approvedAppearance;
    if (key === 'publish' && method === 'POST') {
      const {wordmark,announcement} = appearanceInput.pick({wordmark:true,announcement:true}).parse(body);
      data.settings.brand = wordmark;
      data.content.announcement = announcement;
      log('Published appearance copy','Wordmark and announcement');
      return { published:true };
    }
    if (method === 'PUT') {
      admin.appearance = appearanceInput.parse(body);
      log('Saved preview settings','Appearance');
      return admin.appearance;
    }
  }

  if (section === 'staff') {
    if (method === 'GET') return [{...DEMO_ADMIN,role:'Super Admin',owner:true},...admin.staff];
    if (method === 'POST' || method === 'PUT') {
      const input = staffInput.parse(body);
      const existing = key ? admin.staff.find(row => row._id === key) ?? problem(404,'Demo staff entry not found.') : undefined;
      if (input.email === DEMO_ADMIN.email || admin.staff.some(row => row.email === input.email && row._id !== key)) problem(409,'A demo staff entry already uses that email.');
      const staff = {...(existing ?? entry()), ...input};
      admin.staff = [staff,...admin.staff.filter(row => row._id !== staff._id)];
      log(existing ? 'Changed demo role' : 'Recorded demo invitation',staff.email);
      return staff;
    }
  }

  if (section === 'media') {
    const urls = [...new Set([
      data.content.heroMedia,data.content.manifestoMedia,data.content.dropMedia,...data.content.lookbook.map(row => row.image),
      ...data.collections.map(row => row.media), ...data.products.flatMap(product => [...product.media, ...product.variants.flatMap(variant => variant.media)]),
    ])];
    if (method === 'GET') {
      const assets = urls.filter(url => !admin.media.some(image => image.url === url)).map((url): LocalMedia => ({
        _id:url, url, name:url.startsWith('data:') ? 'Saved demo image' : url.split('/').at(-1) ?? 'Image', createdAt:'',
        type:url.endsWith('.mp4') ? 'video/mp4' : 'image', bytes:0,width:0,height:0,bundled:true,
        ...(admin.mediaDetails[url] ?? {alt:'',category:'Campaign'}),
      }));
      return { assets:[...admin.media,...assets] };
    }
    if (method === 'POST') {
      const fields = z.object({
        url:mediaUrl.refine(value => value.startsWith('data:image/')),name:z.string().trim().min(1).max(160),
        bytes:z.number().int().positive().max(440000),width:z.number().int().positive().max(10000),height:z.number().int().positive().max(10000),
        type:z.enum(['image/jpeg','image/png','image/webp']),
      }).parse(body);
      if (!fields.url.startsWith('data:'+fields.type+';')) problem(400,'The image type does not match its data.');
      const media:LocalMedia = {...entry(), ...fields,alt:'',category:'Uploads'};
      admin.media.unshift(media); log('Uploaded',fields.name); return media;
    }
    if (method === 'PATCH') {
      const {url,alt,category} = z.object({url:mediaUrl,alt:z.string().trim().max(200),category:z.string().trim().min(1).max(50)}).parse(body);
      const saved = admin.media.find(item => item.url === url);
      if (saved) Object.assign(saved,{alt,category});
      else if (urls.includes(url)) admin.mediaDetails[url] = {alt,category};
      else problem(404,'Image not found.');
      log('Updated media metadata',saved?.name ?? 'Bundled image'); return {saved:true};
    }
    if (method === 'DELETE') {
      const media = admin.media.find(item => item._id === key) ?? problem(404,'Only browser uploads can be removed.');
      if (urls.includes(media.url)) problem(409,'Remove this image from the storefront and products first.');
      admin.media = admin.media.filter(item => item._id !== key);
      log('Deleted upload',media.name); return {deleted:true};
    }
  }

  if (section === 'collections' && key === 'arrange' && method === 'PATCH') {
    const order = z.array(identifier).max(500).parse(body);
    if (new Set(order).size !== data.collections.length || order.length !== data.collections.length || order.some(key => !data.collections.some(item => item._id === key))) {
      problem(409,'Collections changed. Refresh and try again.');
    }
    data.collections = order.map(key => data.collections.find(item => item._id === key)!);
    log('Reordered','Collections'); return {saved:true};
  }
}

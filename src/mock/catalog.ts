import type { Collection, Product, Variant } from '../shared/contracts';

export const asset = (name: string) => '/media/' + name + '.webp';
export const fixtureId = (index: number) => index.toString(16).padStart(24, '0');
export const fixtureDate = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();
const categories = [
  ['Oversized','oversized','Dropped shoulders and a relaxed body.','obsidian'],
  ['Classic','classic','Straight silhouettes with room to layer.','stone'],
  ['Zip-up','zip-up','Full-length zip closures for layering.','olive'],
  ['Graphic','graphic','Tonal graphics and embroidery.','graphite'],
  ['Limited Edition','limited-edition','Time-bound studio capsules.','editorial-01'],
] as const;
const collections = [
  ['The Essentials','essentials','Heavyweight everyday layers in the studio palette.','obsidian'],
  ['Midnight District','midnight-district','Deep washes and dark seams cut for the late city.','editorial-01'],
  ['Concrete Culture','concrete-culture','Textured silhouettes shaped by brutalist lines.','editorial-03'],
  ['Oversized Society','oversized-society','Dropped shoulders and measured volume.','editorial-02'],
  ['The Archive','archive','Reissues and construction details from the studio.','stone'],
  ['Limited Drops','limited-drops','Capsule releases from the AUREN WEAR studio.','graphite'],
] as const;
const createTaxonomy = (rows: readonly (readonly [string,string,string,string])[], offset: number): Collection[] =>
  rows.map(([name,slug,description,image], i) => ({_id:fixtureId(offset+i),name,slug,description,media:asset(image)}));
export const mockCollections = createTaxonomy(collections, 80);
export const mockCategories = createTaxonomy(categories, 90);

const garments=[
  ['Auren 01 Hoodie','auren-01','obsidian',8950,'oversized-society'],
  ['Concrete Signal Hoodie','concrete-signal','stone',8450,'concrete-culture'],
  ['Ghost Form Hoodie','ghost-form','bone',9250,'essentials'],
  ['Static State Hoodie','static-state','graphite',9450,'midnight-district'],
  ['District Zip Hoodie','district-zip','olive',10850,'midnight-district'],
  ['Dune Weight Hoodie','dune-weight','sand',8950,'essentials'],
  ['Nocturne Hoodie','nocturne','obsidian',10250,'midnight-district'],
  ['Phase Zip Hoodie','phase-zip','olive',11350,'archive'],
  ['Signal Rib Hoodie','signal-rib','stone',8950,'concrete-culture'],
  ['Ash Structure Hoodie','ash-structure','graphite',9680,'oversized-society'],
  ['Cinder Hoodie','cinder','obsidian',9780,'essentials'],
  ['Chalk Room Hoodie','chalk-room','bone',8680,'archive'],
  ['Night Transit Hoodie','night-transit','graphite',9980,'midnight-district'],
  ['Dust Assembly Hoodie','dust-assembly','sand',9650,'concrete-culture'],
  ['Field Research Hoodie','field-research','olive',10150,'archive'],
  ['Pale Signal Hoodie','pale-signal','bone',9650,'oversized-society'],
  ['Empty Avenue Hoodie','empty-avenue','obsidian',9750,'concrete-culture'],
  ['Unmarked Hoodie','unmarked','stone',8350,'essentials'],
  ['Terminal Zip Hoodie','terminal-zip','olive',12450,'oversized-society'],
  ['Soil Study Hoodie','soil-study','sand',9150,'archive'],
  ['Low Light Hoodie','low-light','graphite',10450,'limited-drops'],
  ['Iron Room Hoodie','iron-room','stone',9750,'oversized-society'],
  ['Borderless Hoodie','borderless','bone',9820,'limited-drops'],
  ['Origin Studio Hoodie','origin-studio','obsidian',11750,'limited-drops'],
  ['After Hours 01','after-hours-01','graphite',12950,'limited-drops'],
] as const;
const colors = {
  obsidian: ['Obsidian','#171717'], stone: ['Washed Stone','#666460'], bone: ['Bone','#dbd5c6'],
  graphite: ['Graphite','#383838'], olive: ['Field Olive','#585b47'], sand: ['Sand','#938675'],
};
const fits = ['S','M','L','XL','XXL'] as const;

export const mockProducts: Product[] = garments.map(([name,slug,tone,price,collection], i) => {
  const category = tone==='olive'?'zip-up':i===24?'limited-edition':i%5===3?'graphic':i%4===2?'classic':'oversized';
  const fit = category === 'classic' ? 'Classic' : 'Oversized';
  const weight = i % 3 === 1 ? '420 GSM' : '480 GSM';
  const secondary = tone === 'bone' ? 'stone' : tone === 'obsidian' ? 'graphite' : 'obsidian';
  const construction = category==='zip-up'?'A full-length front zip adjusts the shape for layering.':category==='graphic'?'A tonal chest graphic sits against the washed cotton.':'A double-layer hood and dropped shoulders define the silhouette.';
  const variants: Variant[] = ([tone, secondary] as const).flatMap((key, k) => fits.map((size, j) => {
    const [color, hex] = colors[key];
    const amount = (price + (k ? 300 : 0)) * 100;
    return {
      _id:fixtureId(1000+i*20+k*5+j),sku:'AW-'+String(i+1).padStart(2,'0')+'-'+key.toUpperCase()+'-'+size,
      size,color,hex,price:amount,compareAt:i===1?amount+100000:undefined,currency:'PKR',
      stock:(i+j+k)%17===0?0:(i*4+j*3+k)%18+2,media:[asset(key),asset('fleece-detail')],active:true,
    };
  }));
  return {
    _id:fixtureId(i+1),name,slug,summary:weight+' brushed cotton fleece in '+colors[tone][0].toLowerCase()+'.',
    description:construction+' Ribbed cuffs and hem hold the shape of the '+weight+' fleece.',
    category,collections:[collection],media:[asset(tone),asset('fleece-detail')],material:'Brushed cotton fleece',
    weight,fit,care:'Wash cold inside out. Reshape while damp and dry flat.',status:'active',featured:i<3,
    releaseAt:i===24?fixtureDate(-7):null,seoTitle:name+' — AUREN WEAR',createdAt:fixtureDate(1+i),variants,
  };
});

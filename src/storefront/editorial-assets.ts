import { campaign,type Collection,type Content } from '../shared/contracts';

export const media = (name: string) => '/media/v2/' + name + '.webp';
export const collectionCampaigns = [
  {slug:'oversized-society',title:'Oversized',image:'field-oversized',alt:'Oversized black hoodie photographed on an exposed concrete ramp'},
  {slug:'essentials',title:'The Essentials',image:'field-essentials',alt:'Model in a stone hoodie seated in hard afternoon light'},
  {slug:'midnight-district',title:'Zip-up',image:'field-zip-up',alt:'Olive zip hoodie worn in a dim industrial corridor'},
  {slug:'concrete-culture',title:'Graphic',image:'field-graphic',alt:'Graphic hoodie photographed against dark metal shutters'},
  {slug:'limited-drops',title:'Limited editions',image:'field-limited',alt:'Hooded figure walking through a backlit tunnel after dark'},
] as const;

const defaultCollectionCovers: Record<string,string>={
  'oversized-society':'editorial-02',essentials:'obsidian','midnight-district':'editorial-01',
  'concrete-culture':'editorial-03','limited-drops':'graphite',archive:'stone',
};

export function collectionCover(collection: Collection){
  if(collection.media!=='/media/'+defaultCollectionCovers[collection.slug]+'.webp')return collection.media;
  const campaign=collectionCampaigns.find(item=>item.slug===collection.slug);
  return media(campaign?.image??'field-ivory');
}

const studioNames=new Set(['obsidian','stone','bone','graphite','olive','sand']);

export function studioImage(source: string){
  const name=source.match(/^\/media\/([a-z-]+)\.webp$/)?.[1];
  return name&&studioNames.has(name)?media('studio-'+name):source;
}

export function studyImage(source: string){
  if(source==='/media/obsidian.webp')return {src:media('study-obsidian'),cutout:true};
  if(source==='/media/graphite.webp')return {src:media('study-graphite'),cutout:true};
  return {src:studioImage(source),cutout:false};
}

const editorials: Record<string,Pick<Content['lookbook'][number],'image'|'alt'|'x'|'y'>>={
  '/media/editorial-01.webp':{image:media('field-oversized'),alt:'Black oversized hoodie on a concrete ramp',x:52,y:57},
  '/media/editorial-02.webp':{image:media('field-ivory'),alt:'Ivory hoodie in front of a freight elevator',x:56,y:57},
  '/media/editorial-03.webp':{image:media('field-essentials'),alt:'Stone hoodie in afternoon light',x:55,y:61},
};

export function editorialLookbook(items: Content['lookbook']){
  return items.map(item=>{
    const image=editorials[item.image];
    const original=campaign.lookbook.find(look=>look.image===item.image);
    if(!image||!original)return item;
    return {...item,image:image.image,alt:item.alt===original.alt?image.alt:item.alt,
      x:item.x===original.x?image.x:item.x,y:item.y===original.y?image.y:item.y};
  });
}

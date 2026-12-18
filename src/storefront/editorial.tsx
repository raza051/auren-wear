import { useEffect,useState,type FormEvent } from 'react';
import { Link,useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { contactInput } from '../shared/contracts';
import { post } from '../services/client';
import { useContent,useSettings } from './data';
import { LookbookGrid,PageHeader,SizeTable,TextLink } from './ui';
import { ImageReveal } from './motion';
import { editorialLookbook,media } from './editorial-assets';

const faqs=[
  ['How do AUREN WEAR hoodies fit?','Oversized garments have dropped shoulders and extra room in the body. Classic pieces have a straighter fit. Check the garment measurements in the size guide.'],
  ['How should I wash a heavyweight hoodie?','Wash inside out in cold water and dry it flat. Individual care instructions are on each product page.'],
  ['How can I track my order?','Enter the order number and email on the tracking page. The tracking number appears when the studio adds it.'],
  ['Which payment methods are available?','Checkout shows the available methods based on your shipping destination and the store settings. Cash on delivery is available for eligible orders in Pakistan.'],
];
function Contact(){
  const settings=useSettings().data,[state,setState]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget;setState('');setBusy(true);
    try{await post('/contact',contactInput.parse(Object.fromEntries(new FormData(form))));setState('Your message has been received.');form.reset();}
    catch(e){setState((e as Error).message);}finally{setBusy(false);}
  }
  return <><PageHeader title="CONTACT."/><section className="section-pad narrow"><p>Questions about a garment or order? Send the studio a message.</p>{settings?.contactEmail&&<p><a href={'mailto:'+settings.contactEmail}>{settings.contactEmail}</a></p>}<form className="stack-form" onSubmit={submit}><label>Name<input name="name" autoComplete="name" required maxLength={100}/></label><label>Email<input name="email" type="email" autoComplete="email" required/></label><label>Subject<input name="subject" required maxLength={120}/></label><label>Message<textarea name="message" required maxLength={4000}/></label><button className="button button-lime" disabled={busy}>{busy?'Sending…':'Send message'} <ArrowUpRight size={16}/></button>{state&&<p role="status">{state}</p>}</form></section></>;
}
export default function Editorial(){
  const {pathname}=useLocation(),settings=useSettings().data,data=useContent().data;
  const policy=pathname==='/shipping-returns'?['SHIPPING & RETURNS.',settings?.policies.shipping]:pathname==='/privacy'?['PRIVACY.',settings?.policies.privacy]:pathname==='/terms'?['TERMS & CONDITIONS.',settings?.policies.terms]:null;
  useEffect(()=>{document.title=pathname.slice(1).replaceAll('-',' ').toUpperCase()+' — AUREN WEAR';},[pathname]);
  if(pathname==='/contact')return <Contact/>;
  if(pathname==='/lookbook')return <><PageHeader title={data?.lookbookTitle||'LOOKBOOK.'}><p>Concrete architecture, heavyweight cotton, and silhouettes built to move through the night.</p></PageHeader><section className="section-pad lookbook-section"><LookbookGrid items={editorialLookbook(data?.lookbook||[])}/></section></>;
  if(pathname==='/about')return <><PageHeader title="BEYOND ORDINARY."><p>{data?.manifesto}</p></PageHeader><section className="story section-pad"><ImageReveal src={data?.manifestoMedia&&data.manifestoMedia!=='/media/editorial-03.webp'?data.manifestoMedia:media('field-graphic')} alt="AUREN WEAR hoodie worn on concrete steps"/><div><h2>THE STUDIO.</h2><p>AUREN WEAR draws from the late city. The places between parking decks, train platforms and concrete stairwells inform the palette as much as the cut.</p><p>Our first collection focuses on the hoodie. Brushed cotton, sculpted hoods, dropped shoulders and purposeful volume shape garments made for everyday wear.</p><TextLink to="/collections">Explore collections</TextLink></div></section></>;
  if(pathname==='/faq')return <><PageHeader title="FREQUENTLY ASKED QUESTIONS."/><section className="section-pad narrow faq">{faqs.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}<TextLink to="/contact">Ask the studio</TextLink></section></>;
  if(pathname==='/size-guide')return <><PageHeader title="SIZE GUIDE."/><section className="section-pad narrow"><SizeTable/></section></>;
  if(policy)return <><PageHeader title={policy[0]||''}/><section className="section-pad narrow"><p className="policy-text">{policy[1]}</p><TextLink to="/contact">Contact the studio</TextLink></section></>;
  return <><meta name="robots" content="noindex"/><PageHeader title="404. OUT OF FRAME."/><section className="section-pad narrow"><p>This page moved or is unavailable.</p><Link to="/shop" className="button button-lime">Return to shop <ArrowUpRight size={17}/></Link></section></>;
}

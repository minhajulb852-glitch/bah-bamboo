import {createClient} from '@supabase/supabase-js'
export const db=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
export type Item={id:string;category_id:string|null;name:string;description:string;full_price:number|null;half_price:number|null;veg:boolean;available:boolean;featured:boolean;sort:number;image_url:string|null}
export type Cat={id:string;name:string;sort:number}
export type Settings={id:number;name:string;logo_url:string|null;banner_url:string|null;whatsapp:string;phone:string;hours:string;address:string;delivery_charge:number;currency:string;is_open:boolean}
export async function load(){
  const [s,c,i]=await Promise.all([db.from('restaurant_settings').select().single(),db.from('categories').select().order('sort'),db.from('menu_items').select().order('sort')])
  const error=s.error||c.error||i.error
  if(error)throw error
  return {s:s.data as Settings,cats:c.data as Cat[],items:i.data as Item[]}
}

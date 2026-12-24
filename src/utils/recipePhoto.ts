/** Local pixel-only re-encoding for optional recipe-photo extraction and dish
 * covers. Original file bytes, filename and embedded metadata never form the
 * request payload. No upload happens here. */
export const RECIPE_PHOTO_MIMES = ['image/jpeg','image/png','image/webp'] as const;
const MAX_PHOTO_BYTES=3*1024*1024,MAX_CAMERA_BYTES=15*1024*1024,MAX_PIXELS=40_000_000;
const MAX_ENCODED=2_900_000;
const ascii=(b:Uint8Array,i:number,n:number)=>String.fromCharCode(...b.subarray(i,i+n));
const invalid=()=>new Error('Choose a valid, still JPG, PNG, or WebP photo.');
const bounds=(width:number,height:number)=>{
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>MAX_PIXELS)throw new Error('This photo is too large to process safely.');
  return {width,height};
};
/** Inspect bounded container headers before decoding to cap decompressed
 * pixel allocations and reject animated/malformed inputs. */
export function recipePhotoDimensions(b:Uint8Array,mime:string){
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  if(mime==='image/png'){
    if(b.length<33||![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)||v.getUint32(8)!==13||ascii(b,12,4)!=='IHDR')throw invalid();
    const size=bounds(v.getUint32(16),v.getUint32(20));
    for(let i=8;i+12<=b.length;){const n=v.getUint32(i),k=ascii(b,i+4,4);if(n>b.length-i-12)throw invalid();if(k==='acTL')throw invalid();if(k==='IDAT')return size;if(k==='IEND')break;i+=n+12;}
    throw invalid();
  }
  if(mime==='image/jpeg'){
    if(b.length<4||b[0]!==255||b[1]!==216||b[2]!==255)throw invalid();
    const sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    for(let i=2;i<b.length;){if(b[i++]!==255)throw invalid();while(i<b.length&&b[i]===255)i++;const marker=b[i++];if(marker===0xda||marker===0xd9)break;if(marker===1||marker>=0xd0&&marker<=0xd7)continue;if(i+2>b.length)throw invalid();const n=v.getUint16(i);if(n<2||n>b.length-i)throw invalid();if(sof.has(marker)){if(n<8)throw invalid();return bounds(v.getUint16(i+5),v.getUint16(i+3));}i+=n;}
    throw invalid();
  }
  if(mime==='image/webp'){
    if(b.length<20||ascii(b,0,4)!=='RIFF'||ascii(b,8,4)!=='WEBP'||v.getUint32(4,true)+8!==b.length)throw invalid();
    let size:{width:number;height:number}|undefined;
    for(let i=12;i+8<=b.length;){const k=ascii(b,i,4),n=v.getUint32(i+4,true),p=i+8;if(n>b.length-p)throw invalid();
      if(k==='ANIM'||k==='ANMF')throw invalid();
      if(k==='VP8X'){if(n<10||b[p]&2)throw invalid();size=bounds(1+b[p+4]+256*b[p+5]+65536*b[p+6],1+b[p+7]+256*b[p+8]+65536*b[p+9]);}
      if(k==='VP8 '){if(n<10||b[p+3]!==0x9d||b[p+4]!==1||b[p+5]!==0x2a)throw invalid();const inner=bounds(v.getUint16(p+6,true)&0x3fff,v.getUint16(p+8,true)&0x3fff);return size??inner;}
      if(k==='VP8L'){if(n<5||b[p]!==0x2f)throw invalid();const inner=bounds(1+b[p+1]+256*(b[p+2]&63),1+(b[p+2]>>6)+4*b[p+3]+1024*(b[p+4]&15));return size??inner;}
      i=p+n+(n&1);
    }
  }
  throw invalid();
}
export function recipePhotoOutputPlan(width:number,height:number,dish:boolean){
  bounds(width,height);
  // Keep much more detail for written recipes. A PNG preserves sharp text
  // losslessly if it fits; high-quality JPEG fallback only for large files.
  const scale=Math.min(1,(dish?1280:2400)/Math.max(width,height));
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export async function prepareRecipePhoto(file:File,dish=false):Promise<string>{
  const max=dish?MAX_CAMERA_BYTES:MAX_PHOTO_BYTES;
  if(!RECIPE_PHOTO_MIMES.some(m=>m===file.type)||file.size===0||file.size>max)throw new Error(dish?'Choose a JPG, PNG, or WebP photo up to 15 MB.':'Choose a JPG, PNG, or WebP photo no larger than 3 MB.');
  recipePhotoDimensions(new Uint8Array(await file.arrayBuffer()),file.type);
  let bitmap:ImageBitmap;
  try{bitmap=await createImageBitmap(file);}
  catch{throw new Error('Could not decode this photo safely. Choose another image or enter the recipe manually.');}
  try{
    const plan=recipePhotoOutputPlan(bitmap.width,bitmap.height,dish),canvas=document.createElement('canvas');
    canvas.width=plan.width;canvas.height=plan.height;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Could not prepare photo safely.');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    // The encoder reads only canvas pixels, not the original container.
    const options:readonly (readonly [string,number?])[]=dish?[['image/jpeg',.85]]:[['image/png'],['image/jpeg',.96],['image/jpeg',.92],['image/jpeg',.88]];
    for(const [mime,quality] of options){const encoded=canvas.toDataURL(mime,quality);if(encoded.startsWith('data:'+mime+';base64,')&&encoded.length<=MAX_ENCODED)return encoded;}
    throw new Error('The prepared photo is too large. Crop or retake it more closely, or enter the recipe manually.');
  }finally{bitmap.close();}
}

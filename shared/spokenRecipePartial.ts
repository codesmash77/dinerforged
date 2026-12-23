// A conservative, local English transcript parser. It extracts only explicit
// recipe signals; it does not generate recipes, guess quantities or fill gaps.
const small:Record<string,number>={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const tens:Record<string,number>={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const numberWords=Object.keys({...small,...tens}).join('|');
const fractions:Record<string,number>={half:.5,'a half':.5,quarter:.25,'a quarter':.25,'one quarter':.25,'three quarters':.75,'one third':1/3,'two thirds':2/3};
const unicode:Record<string,string>={'¼':'1/4','½':'1/2','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8'};
const unitAliases:Record<string,string>={
 grams:'g',gram:'g',g:'g',kilograms:'kg',kilogram:'kg',kg:'kg',ounces:'oz',ounce:'oz',oz:'oz',pounds:'lb',pound:'lb',lbs:'lb',lb:'lb',
 milliliters:'ml',millilitres:'ml',milliliter:'ml',millilitre:'ml',ml:'ml',liters:'l',litres:'l',liter:'l',litre:'l',l:'l',
 teaspoons:'tsp',teaspoon:'tsp',tsp:'tsp',tablespoons:'tbsp',tablespoon:'tbsp',tbsp:'tbsp',cups:'cup',cup:'cup',
 cloves:'clove',clove:'clove',slices:'slice',slice:'slice',cans:'can',can:'can',pieces:'piece',piece:'piece',packets:'package',packet:'package',packages:'package',package:'package',
 pinches:'pinch',pinch:'pinch',dashes:'dash',dash:'dash','fluid ounces':'fl oz','fluid ounce':'fl oz','fl oz':'fl oz',pints:'pt',pint:'pt',quarts:'qt',quart:'qt',gallons:'gal',gallon:'gal',
};
const unitsPattern=Object.keys(unitAliases).sort((a,b)=>b.length-a.length).map(k=>k.replace(/ /g,'\\s+')).join('|');
const rangeRest=new RegExp('^(?:to|or|[-–])\\s*(?:\\d|(?:'+numberWords+')\\b)','i');
const unitStart=new RegExp('^('+unitsPattern+')\\b','i');
const compactUnit=new RegExp('^(\\d+(?:\\.\\d+)?|\\.\\d+)('+unitsPattern+')(?=\\s)','i');
const knownVerb=/^(?:preheat|heat|whisk|mix|stir|chop|slice|dice|mince|crush|grate|peel|rinse|wash|drain|sear|fry|saute|sauté|bake|roast|boil|simmer|cook|steam|grill|add|pour|fold|combine|season|serve|plate|cool|rest|knead|roll|spread|blend|beat|melt|reduce|toast|marinate|cover|uncover|remove|transfer|place|put|let|set aside|bring)\b/i;
const titleLead=/^(?:recipe(?: title)?\s*(?:is|:)|i(?:'m| am) making|i make|we(?:'re| are) making|let's make|this is a recipe for)\s+/i;
const stepBoundary=new RegExp('\\s+(?=(?:then|next|finally|lastly)\\s*[,.:;-]?\\s+'+knownVerb.source.slice(1)+')','i');
const stepLead=/^(?:(?:step\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[:.)-]?|first|then|next|finally|lastly)\s*[,.:;-]?\s*)+/i;
const correctionLead=/^(?:actually[, ]+(?:use\s+)?|correction[: ,]+|make that\s+|instead use\s+)/i;
const metadataLead=/^(?:prep(?:aration)?\s+time|cook(?:ing)?\s+time|servings?|serves|makes|cuisine)\b/i;
const normalize=(s:string)=>s.toLowerCase().trim().replace(/\s+/g,' ');
type PartialIngredient={name:string;amount:number|null;unit:string|null;category:'Other'};
export type SpokenPartial={title:string|null;cuisine:string|null;prepTimeMinutes:number|null;cookTimeMinutes:number|null;baseServings:number|null;difficulty:null;ingredients:PartialIngredient[];instructions:string[];};

function parseWords(value:string):number|null{
 const text=normalize(value.replace(/-/g,' '));
 if(Object.hasOwn(fractions,text))return fractions[text];
 if(text==='a'||text==='an')return 1;
 const mixed=text.match(/^(.+) and (a half|half|a quarter|one quarter|three quarters|one third|two thirds)$/);
 if(mixed){const whole=parseWords(mixed[1]);return whole!==null&&Number.isInteger(whole)?whole+fractions[mixed[2]]:null;}
 const words=text.split(' ');
 if(words.length===1)return small[words[0]]??tens[words[0]]??null;
 if(words.length===2&&Object.hasOwn(tens,words[0])&&Object.hasOwn(small,words[1])&&small[words[1]]>0&&small[words[1]]<10)return tens[words[0]]+small[words[1]];
 const hundred=words.indexOf('hundred');
 if(hundred===1&&Object.hasOwn(small,words[0])&&small[words[0]]>=1&&small[words[0]]<=9){
  const tail=words.slice(2).join(' ').replace(/^and\s+/,'');const rest=tail?parseWords(tail):0;
  return rest!==null&&Number.isInteger(rest)&&rest<100?small[words[0]]*100+rest:null;
 }
 const thousand=words.indexOf('thousand');
 if(thousand===1&&Object.hasOwn(small,words[0])&&small[words[0]]>=1&&small[words[0]]<=9){
  const tail=words.slice(2).join(' ').replace(/^and\s+/,'');const rest=tail?parseWords(tail):0;
  return rest!==null&&Number.isInteger(rest)&&rest<1000?small[words[0]]*1000+rest:null;
 }
 return null;
}
function quantity(text:string):{amount:number;rest:string}|null{
 const value=text.trim().replace(/[¼½¾⅓⅔⅛]/g,ch=>' '+unicode[ch]).trim();
 const n=value.match(/^(?:(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)|(\d+(?:\.\d+)?|\.\d+))(?=\s|$)/);
 if(n){const amount=n[4]?Number(n[4]):Number(n[1]||0)+Number(n[2])/Number(n[3]);return Number.isFinite(amount)&&amount>=0&&amount<=100000?{amount,rest:value.slice(n[0].length).trim()}:null;}
 // Try longest recognized contiguous word phrase; never skip over unknown text.
 const words=[...value.matchAll(/[\p{L}]+(?:-[\p{L}]+)?/gu)];
 if(words[0]?.index!==0)return null;
 for(let count=Math.min(words.length,8);count>=1;count--){
   const last=words[count-1],end=(last.index??0)+last[0].length,phrase=value.slice(0,end);
   if(!/^[\p{L}\s-]+$/u.test(phrase))continue;
   const amount=parseWords(phrase);
   if(amount!==null&&amount>=0&&amount<=100000)return {amount,rest:value.slice(end).trim()};
 }
 return null;
}
function ingredient(text:string):PartialIngredient|null{
 let name=text.trim().replace(/^[-*•]\s+/,'').replace(correctionLead,'').replace(/[.!;]+$/,'').trim();
 if(!name||name.length>180||metadataLead.test(name)||knownVerb.test(name)||/^(?:i|we|you|it|this|that)\b/i.test(name))return null;
 let amount:number|null=null,unit:string|null=null;
 // Approximate ranges and vague quantities are left blank rather than turned
 // into an exact measured portion.
 if(/^(?:about|around|roughly|approximately|some|a little|a bit of|a handful of|as needed)\b/i.test(name)){
   name=name.replace(/^(?:some|a little(?: of)?|a bit of|a handful of)\s+/i,'');
 }else{
   const q=quantity(name.replace(compactUnit,'$1 $2'));
   if(q&&q.amount>0&&q.rest&&!rangeRest.test(q.rest)){
    amount=q.amount;name=q.rest;
    const u=name.match(unitStart);
    if(u){unit=unitAliases[normalize(u[1])]??null;name=name.slice(u[0].length).replace(/^\s+of\s+/i,'').trim();}
    // A counted item with a direct count but no measure has unit 'unit'
    // only for a simple noun; compound or ambiguous list remains unknown.
    else if(!/\band\b/i.test(name))unit='unit';
    if(/\band\b/i.test(name)){amount=null;unit=null;}
   }
 }
 name=name.trim();
 if(!name||name.length>160||/^(?:some|a|an|and|of|the)$/i.test(name)||!/[\p{L}]/u.test(name)||/[.!?;]{2}/.test(name))return null;
 return {name,amount,unit,category:'Other'};
}
function splitIngredients(text:string){
 // Conjunctions only separate ingredients when the following piece includes an
 // explicit count, vague amount, or correction. Do not split "mac and cheese"
 // or "one and a half cups". Unresolved conjunctions stay visible for review.
 const numbers=numberWords;
 const separator=new RegExp('\\s+and\\s+(?=(?!a half\\b|a quarter\\b|half\\b|one quarter\\b|three quarters\\b|one third\\b|two thirds\\b)(?:\\d|(?:'+numbers+')\\b|some\\b|a (?!half\\b|quarter\\b)|an\\b|actually\\b))','gi');
 return text.split(/[,;\n]+/).flatMap(chunk=>{
  const pieces:string[]=[];let start=0;separator.lastIndex=0;
  for(const match of chunk.matchAll(separator)){
   const i=match.index??0;
   // Preserve compound spoken numerals, e.g. one hundred and twenty.
   // The preceding quantity phrase has no measured ingredient yet.
   const left=chunk.slice(start,i).trim();
   if(/\b(?:hundred|thousand)$/i.test(left)&&quantity(left)?.rest==='')continue;
   pieces.push(chunk.slice(start,i));start=i+match[0].length;
  }
  pieces.push(chunk.slice(start));return pieces;
 });
}
function duration(input:string,kind:'prep'|'cook'){
 const label=kind==='prep'?'prep(?:aration)? time':'cook(?:ing)? time';
 const match=input.match(new RegExp('\\b'+label+'\\s*(?:is|of|:)?\\s*([\\p{L}\\d. /-]+?)\\s*(hours?|hrs?|minutes?|mins?)\\b','iu'));
 if(!match)return null;
 const q=quantity(match[1]);if(!q||q.rest||q.amount<0)return null;
 let value=q.amount*(/^h/i.test(match[2])?60:1);
 if(/^h/i.test(match[2])){
  const tail=input.slice((match.index??0)+match[0].length).match(/^\s*(?:and\s+)?([\p{L}\d. /-]+?)\s*(?:minutes?|mins?)\b/iu);
  if(tail){const mins=quantity(tail[1]);if(mins&&!mins.rest)value+=mins.amount;}
 }
 return Number.isFinite(value)&&value>=0&&value<=2880?value:null;
}
function servings(input:string){
 const match=input.match(/\b(?:serves|servings\s*(?:are|is|:)?|makes)\s+([\p{L}\d\s-]+?)(?=\s+(?:people|servings?|portions?)\b|[.!?,;\n]|$)/iu);
 if(!match)return null;const q=quantity(match[1]);return q&&!q.rest&&Number.isInteger(q.amount)&&q.amount>=1&&q.amount<=200?q.amount:null;
}
export function spokenRecipePartial(input:string):SpokenPartial|null{
 if(typeof input!=='string'||input.trim().length<20||input.length>12000)return null;
 const initial=input.trim().split(/\r?\n+|(?<=[.!?;])\s+/);
 const segments=initial.flatMap(part=>{
  // Dictation often has no punctuation. Split explicit ingredient heading
  // only after an explicit title signal AND a clear ingredient quantity.
  // Do not split an arbitrary phrase containing the word ingredients.
  const heading=titleLead.test(part)?part.replace(/\s+(?=ingredients\s*(?:are|include)?\s*[:,-]?\s+(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|some\b|a\b|an\b))/i,'\n'):part;
  return heading.split('\n').flatMap(piece=>piece.split(stepBoundary));
 }).map(v=>v.trim()).filter(Boolean);
 let title:string|null=null,cuisine:string|null=null,explicit=false,ingredientMode=false,stepMode=false,explicitStepSection=false;
 if(segments.length>1&&!titleLead.test(segments[0])&&/^ingredients\b/i.test(segments[1])){const first=segments[0].replace(/^#+\s+|^recipe\s*:\s*/i,'').replace(/[.!?]+$/,'').trim();if(first&&first.length<=160&&!metadataLead.test(first)&&!knownVerb.test(first)&&!/^i\b/i.test(first)){title=first;explicit=true;}}
 const ingredients:PartialIngredient[]=[],instructions:string[]=[];
 const add=(raw:string)=>{
  const correction=correctionLead.test(raw.trim());
  for(const part of splitIngredients(correction?raw.trim().replace(correctionLead,''):raw)){
   const item=ingredient(part);if(!item)continue;
   if(correction||correctionLead.test(part.trim())){
    const index=ingredients.findIndex(i=>normalize(i.name)===normalize(item.name));
    if(index>=0){ingredients[index]=item;continue;}
   }
   ingredients.push(item);
  }
 };
 for(const segment of segments){
  if(instructions.length>50||ingredients.length>60)return null;
  const text=segment.replace(/^[-*•]\s+/,'');
  const titled=text.match(/^(?:recipe(?: title)?\s*(?:is|:)|i(?:'m| am) making|i make|we(?:'re| are) making|let's make|this is a recipe for)\s+(.+)$/i);
  if(titled){
   explicit=true;
   const parts=titled[1].split(/\s+(?:with|using)\s+/i,2);
   const name=parts[0].split(/[,;]\s*(?:serves|servings|prep time|cook time)\b/i)[0].replace(/[.!?;]+$/,'').trim();
   if(name&&name.length<=160&&!title)title=name;
   if(parts[1]){add(parts[1]);ingredientMode=false;}
   continue;
  }
  const inline=text.match(/^(?:ingredients\s*(?:are|include)?|you(?:'ll| will)?\s+need|i\s+use|we\s+use|for the ingredients)\s*[:,-]?\s*(.*)$/i);
  if(inline){explicit=true;ingredientMode=true;stepMode=false;explicitStepSection=false;if(inline[1])add(inline[1]);continue;}
  const namedCuisine=text.match(/^cuisine\s*(?:is|:)?\s+([\p{L} -]{1,80})[.!?]?$/iu);if(namedCuisine){cuisine=namedCuisine[1].trim();continue;}
  if(metadataLead.test(text)){explicit=true;continue;}
  if(correctionLead.test(text)){if(ingredients.length)add(text);continue;}
  const instructionHeader=text.match(/^(?:instructions|directions|method|steps)\s*:?\s*(.*)$/i);
  if(instructionHeader){explicit=true;ingredientMode=false;stepMode=true;explicitStepSection=true;if(instructionHeader[1])instructions.push(instructionHeader[1]);continue;}
  const step=text.replace(stepLead,'');
  if(knownVerb.test(step)||stepLead.test(text)){if(step&&step.length<=1500){instructions.push(step);stepMode=true;ingredientMode=false;}continue;}
  if(stepMode&&explicitStepSection&&text&&text.length<=1500){instructions.push(text);continue;}
  if(ingredientMode&&!metadataLead.test(text))add(text);
 }
 const prepTimeMinutes=duration(input,'prep'),cookTimeMinutes=duration(input,'cook'),baseServings=servings(input);
 if(!explicit||(!title&&!ingredients.length&&!instructions.length&&prepTimeMinutes===null&&cookTimeMinutes===null&&baseServings===null&&!cuisine))return null;
 return {title,cuisine,prepTimeMinutes,cookTimeMinutes,baseServings,difficulty:null,ingredients:ingredients.slice(0,60),instructions:instructions.slice(0,50)};
}

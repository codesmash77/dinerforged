import { useEffect, useRef, useState } from 'react';
import { BookOpen, MoveRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import './kitchen-guide.css';

const GUIDE_KEY = 'dinerforged-guide:v1';
const guide = [
  { id:'recipes', title:'Find, save, and cook a recipe', href:'/', link:'Open Recipes',
    body:'Search the recipe library by name or ingredient, or use a cuisine filter. Bookmark a recipe to find it in Favorites. Open a recipe to change servings and recalculate its quantities. Start Cooking Mode to go through each step with Previous and Next; voice is optional on supported browsers.' },
  { id:'create', title:'Make the library your own', href:'/', link:'Open recipe tools',
    body:'Choose Create Custom Recipe to add a dish, its ingredients, and steps. Edit or delete your own cards from their controls. Under Import a draft, paste recipe text or choose a photo. Structured text can work offline; photo and free-form extraction depend on an available online service. Review the draft before saving. You can always enter the recipe by hand.' },
  { id:'discover', title:'Explore more dishes and techniques', href:'/explore', link:'Open Explore',
    body:'Explore searches an online recipe catalog. Techniques covers cooking methods, common mistakes, and equipment care. You can also add your own techniques and utensil notes.' },
  { id:'plan', title:'Plan the week and use what you have', href:'/planner', link:'Open Planner',
    body:'Choose a breakfast, lunch, or dinner slot and add a recipe. Use Pantry Roulette to match ingredients you already have with a dish. Ingredients from scheduled meals appear automatically in Shopping.' },
  { id:'shop', title:'Build and check off your shopping list', href:'/shopping', link:'Open Shopping',
    body:'Review grouped ingredients from the Planner, then add any missing items yourself. Check items as you go. To remove a planned ingredient from the list, remove or change the meal that generated it.' },
  { id:'time', title:'Time a dish or ask a cooking question', href:'/ai-chef', link:'Open AI Chef',
    body:'Open the floating Kitchen timer for presets, start, pause, and adjustments. AI Chef can offer cooking ideas and substitutions when its online service is available; it may also use local substitution suggestions. Treat suggestions as a starting point and check them yourself.' },
  { id:'settings', title:'Theme, install, and backup', href:'/', link:'Return to the kitchen',
    body:'Switch between light and dark in the header. If your browser offers installation, use Install DinerForged or its Add to Home Screen option. This browser keeps your workspace locally. Download a private JSON backup from Workspace backup without signing in. Google Drive is optional. Review the restore prompt before replacing local data.' },
] as const;

function wasDismissed() {
  try { return window.localStorage.getItem(GUIDE_KEY) === 'dismissed'; }
  catch { return false; }
}

export function KitchenGuideHint() {
  const [hidden, setHidden] = useState(wasDismissed);
  const { pathname } = useLocation();
  const dismiss = (restoreFocus=false) => {
    setHidden(true);
    try { window.localStorage.setItem(GUIDE_KEY, 'dismissed'); } catch { /* Keep dismissal for this visit. */ }
    if (restoreFocus) document.querySelector<HTMLElement>('main')?.focus({ preventScroll:true });
  };
  if (hidden || pathname === '/help' || pathname === '/legal') return null;
  return (
    <aside className="df-guide-hint" aria-label="Kitchen help">
      <BookOpen className="df-guide-icon" size={19} aria-hidden="true" />
      <div>
        <strong>New to the kitchen?</strong>
        <span>Find your way around Recipes, Planner, Shopping, and the tools in between.</span>
      </div>
      <div className="df-guide-hint-actions">
        <Link className="df-guide-link" to="/help" onClick={() => dismiss()}>Quick guide <MoveRight size={16} aria-hidden="true"/></Link>
        <button type="button" onClick={() => dismiss(true)}>Dismiss hint</button>
      </div>
    </aside>
  );
}

export function KitchenGuidePage() {
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <div className="df-guide-page">
      <p className="df-guide-kicker"><BookOpen size={16} aria-hidden="true"/> Kitchen guide</p>
      <h1 ref={heading} tabIndex={-1}>How to use DinerForged</h1>
      <p>From finding a dish to checking off the shopping list. Jump to the tools you need.</p>
      <ol className="df-guide-topics">
        {guide.map((topic,index) => <li key={topic.id} id={topic.id}>
          <span className="df-guide-number" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>
          <div><h2>{topic.title}</h2><p>{topic.body}</p>
          <Link className="df-guide-link" to={topic.href}>{topic.link} <MoveRight size={16} aria-hidden="true"/></Link></div>
        </li>)}
      </ol>
    </div>
  );
}

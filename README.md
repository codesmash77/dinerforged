# DinerForged

**A local-first kitchen companion for planning, shopping, and cooking.**

[Open DinerForged](https://dinerforged.netlify.app/) · [Portfolio showcase](https://codesmash77.netlify.app/projects/dinerforged/) · [codesmash77](https://github.com/codesmash77)

[![DinerForged weekly meal planner](https://codesmash77.netlify.app/media/dinerforged-planner.webp)](https://codesmash77.netlify.app/projects/dinerforged/)

The current interface uses an original ink-and-sigil design, with persisted light/dark settings, reduced-motion support, and in-place Privacy and Terms panels.

## What you can do

- **Find and collect recipes.** Search the library, save favourites, and create or edit your own recipes. Serving scaling treats seasonings and leaveners differently from base ingredients.
- **Plan a week.** Assign recipes to meals, compare ingredient reuse, and use pantry matching to find ideas for ingredients you already have.
- **Shop from one list.** Review ingredients generated from your plan, add manual items, check them off, and copy or export the list.
- **Cook from the browser.** Follow recipe steps, browse technique guides, or open the quick kitchen timer. Drag its grip, use the arrow keys, or use its move controls; placement is remembered on this device. The timer stays available as you move between pages in the same tab. Browser speech and sound support varies.
- **Install as a PWA.** The app stores core planning data in your browser. Offline features work after the app has loaded; live AI and optional external integrations require network access and configuration.

## Development

Requires Node.js 20 or newer.

```sh
npm ci
npm run dev
npm run lint
node --test tests/*.test.mjs
npm run build
```

Vite serves the frontend; use `npm run dev:netlify` to exercise the Netlify functions. Configure OPENROUTER_API_KEY locally or in Netlify, never in browser code or Git. AI Chef and photo/text recipe import use the rate-limited OpenRouter free router; online availability depends on provider configuration and quota. AI Chef offers local suggestions when offline, and recipe drafts are always editable before saving. Optional Google Drive backup depends on OAuth configuration.

## Structure

- `src/pages` and `src/components`: recipe browsing, planning, shopping, and cooking UI.
- `src/store` and `src/utils`: local state, ingredient aggregation, serving calculations, and planning helpers.
- `netlify/functions`: server-side AI endpoints.

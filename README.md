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

Use Node.js 24 for the same build environment as Netlify. Vite serves the frontend. Install a maintained [Netlify CLI](https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/) separately if you need `npm run dev:netlify`; the CLI is not shipped or installed as an app dependency.

Configure `OPENROUTER_API_KEY` on the server or in a private local environment, never in browser code or Git. AI Chef and unstructured recipe import use OpenRouter’s free router; online availability depends on provider configuration and quota. Netlify limits each IP per domain to 12 Chef requests and 5 extraction requests per minute. These are per-client limits, not a project-wide quota, authentication, or a billing guarantee. Monitor provider quota and leave paid models disabled.

Clearly labelled recipe text works entirely in the browser: write the title on the first line, then an **Ingredients** heading with measured items, then **Instructions** or **Directions** with steps. Check and edit any draft before saving. Photos and free-form text need the online provider. Offline AI Chef substitutions are separate from recipe extraction. Optional Drive backup depends on a configured `VITE_GOOGLE_CLIENT_ID` and authorized origins. Google Identity loads on opening Cloud Backup, not on regular page loads.

## Structure

- `src/pages` and `src/components`: recipe browsing, planning, shopping, and cooking UI.
- `src/store` and `src/utils`: local state, ingredient aggregation, serving calculations, and planning helpers.
- `netlify/functions`: server-side AI endpoints.

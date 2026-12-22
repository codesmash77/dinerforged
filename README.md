# DinerForged

**A local-first kitchen companion for planning, shopping, and cooking.**

[Open DinerForged](https://dinerforged.netlify.app/) · [Portfolio showcase](https://codesmash77.netlify.app/projects/dinerforged/) · [codesmash77](https://github.com/codesmash77)

[![DinerForged weekly meal planner](https://codesmash77.netlify.app/media/dinerforged-planner.webp)](https://codesmash77.netlify.app/projects/dinerforged/)

The current interface uses an original ink-and-sigil design, with persisted light/dark settings, reduced-motion support, and in-place Privacy and Terms panels.

## What you can do

- **Find and collect recipes.** Search the library, save favourites, and create or edit your own recipes. Serving scaling treats seasonings and leaveners differently from base ingredients.
- **Plan a week.** Assign recipes to meals, compare ingredient reuse, and use pantry matching to find ideas for ingredients you already have.
- **Shop from one list.** Review ingredients generated from your plan, add manual items, check them off, and copy or export the list.
- **Take your workspace with you.** Use Workspace backup to download a JSON file and restore it on another device. Includes custom recipes, favourites, the current week, manual shopping items and checks, techniques, and utensils. No sign-in needed. Keep the file private; it is not encrypted.
- **Ask for local cooking tips.** AI Chef starts in Local tips mode with a small, built-in guide. It does not send your question anywhere. Cloud AI is optional and reports when it falls back to local guidance.
- **Cook from the browser.** Follow recipe steps, browse technique guides, or open the quick kitchen timer. Drag its grip, use the arrow keys, or use its move controls; placement is remembered on this device. The timer stays available as you move between pages in the same tab. The visual timer inside cooking mode stays with that recipe when you close and reopen it in the same tab; it is separate from the floating kitchen timer. Browser speech and sound support varies.
- **Install as a PWA.** The app stores core planning data in your browser. Offline features work after the first complete visit. Updates wait for open kitchen tabs to close; live AI and optional external integrations require network access and configuration.

## Development

Use Node.js 24, which matches CI and Netlify.

```sh
npm ci
npm run dev
npm run lint
node --test tests/*.test.mjs
npm run build
```

Use Node.js 24 for the same build environment as Netlify. Vite serves the frontend. Install a maintained [Netlify CLI](https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/) separately if you need `npm run dev:netlify`; the CLI is not shipped or installed as an app dependency.

Configure `OPENROUTER_API_KEY` on the server or in a private local environment, never in browser code or Git. Explicit Cloud AI replies and unstructured recipe import use OpenRouter’s free router; online availability depends on provider configuration and quota. Netlify limits each IP per domain to 12 Chef requests and 5 extraction requests per minute. These are per-client limits, not a project-wide quota, authentication, or a billing guarantee. Monitor provider quota and leave paid models disabled.

Clearly labelled recipe text works entirely in the browser: write the title on the first line, then an **Ingredients** heading with measured items, then **Instructions** or **Directions** with steps. Check and edit any draft before saving. Photos and free-form text need the online provider. Local Chef tips are separate from recipe extraction and work offline after the first complete visit. Optional Drive backup depends on `VITE_GOOGLE_CLIENT_ID` and authorized origins. Google Identity loads only if you choose **Load optional Google Drive controls**. The local backup preserves the current appearance on restore and does not include an active timer.

## Showcase

![DinerForged Chef answering with on-device cooking tips](docs/local-chef.webp)

[Workspace backup on mobile](docs/workspace-backup.webp) · [More screens in the portfolio](https://codesmash77.netlify.app/projects/dinerforged/)

## Try it

1. Open Recipes and use **Create Custom Recipe → Import from text or photo → Recipe text** with a title, ingredients heading, and instructions heading. Review before saving.
2. Pick that recipe in Planner, then use Shopping to check the generated ingredients or add a manual item.
3. Download a private JSON file through **Workspace backup**. Use **Restore backup file** only when you intend to replace the receiving workspace.
4. Open AI Chef and try **Heavy cream substitute** in Local tips mode.

## Structure

- `src/pages` and `src/components`: recipe browsing, planning, shopping, and cooking UI.
- `src/store` and `src/utils`: local state, ingredient aggregation, serving calculations, and planning helpers.
- `netlify/functions`: server-side AI endpoints.

## App updates
Open **App updates** in the footer. **Check for updates** requests a small same-origin release manifest over the network (it is deliberately not cached by Workbox). **Install update** downloads the newer offline shell and, if an old app window is open, leaves it waiting. Finish cooking, save drafts, close every DinerForged tab and installed window, and reopen to activate naturally. We never send a force-activation message or auto-reload over a kitchen session. Explicit **Reload** is blocked while a recipe dialog, an active or paused kitchen timer, a non-recipe workspace, or a waiting worker is present. This protects unsaved inputs; your persisted recipes, plan, bookmarks and shopping list remain on the device. On browsers without service workers a plain website reload is offered.

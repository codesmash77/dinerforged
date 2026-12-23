# DinerForged

**A local-first kitchen companion for planning, shopping, and cooking.**

[Open DinerForged](https://dinerforged.netlify.app/) · [Portfolio showcase](https://codesmash77.netlify.app/projects/dinerforged/) · [codesmash77](https://github.com/codesmash77)

[![DinerForged weekly meal planner](https://codesmash77.netlify.app/media/dinerforged-planner.webp)](https://codesmash77.netlify.app/projects/dinerforged/)

The current interface uses an original ink-and-sigil design, with persisted light/dark settings, reduced-motion support, and in-place Privacy and Terms panels. Domain geometry, archive sigils, ember paths and branding animate continuously by default in both themes. Decorative loops pause when their artwork scrolls out of view or the tab is hidden; system reduced-motion preferences remain respected. Motion does not alter recipes, timers, or navigation.

## What you can do

- **Find and collect recipes.** Search the library, save favourites, and create or edit your own recipes. Serving scaling treats seasonings and leaveners differently from base ingredients. Cooking mode carries forward your selected servings and scaled ingredient reference; written cooking steps and times remain as originally specified. Manual recipe editing validates quantities and complete recipe steps before save. **Snap, Speak, Save** can make a reviewable draft from a finished dish photo, recipe photo, free-form transcript, or text; unknown values remain blank. Review every inferred ingredient and timing before saving. Unsubmitted recipe and import text, including generated fields, is kept in the same browser tab through refresh. Unsaved source photos, covers and microphone audio are not retained. Reopen Create Custom Recipe to resume; discard explicitly or save to the collection. If a saved recipe changed since a draft was written, the editor requests a choice before applying older text.
- **Plan a week.** Assign recipes to meals on a touch-friendly menu board, compare real planned cuisine counts, and keep an editable pantry inventory with optional quantity, unit and expiry date. Pantry matching excludes items past their recorded expiry; it matches names, not guaranteed quantities or food safety.
- **Shop from one list.** Review planned ingredients, quickly add groceries or expand advanced quantity/category fields, jump between aisles, check items off, and copy or print the list. Saved-pantry match hints use exact names and compatible measured units; all competing matching groceries are counted together. If listed quantities cover the total, tap to check the grocery; nothing is deleted or silently marked. Unclear quantities and past-expiry items never qualify. Convert missing ingredients from recipe details into deduplicated manual groceries.
- **Take your workspace with you.** Use Workspace backup to download a JSON file and restore it on another device. Includes custom recipes, favourites, the current week, manual shopping items and checks, pantry inventory, techniques, and utensils. No sign-in needed. Keep the file private; it is not encrypted. Backup restoration uses an exact guarded write and reports storage conflicts or failures rather than claiming success.
- **Estimate nutrition transparently.** Reference 51 explicit public USDA FoodData Central SR Legacy food records and source-specific portion weights. Matched ingredient quantities contribute linearly. Unknown foods and measures are omitted, with the coverage count and “matched subtotal” label; no invented default values or minimums. Complete totals represent whole recipes, not personal dietary intake. Entry matching treats plain fresh produce as raw, and cooked/processed foods require their own reference. See [USDA FoodData Central datasets](https://fdc.nal.usda.gov/download-datasets/); reproducible extraction via `scripts/extract-nutrition-fdc.py`.
- **Ask for cooking tips.** AI Chef starts with a small offline guide, including heavy-cream substitutions and emulsion repair. Identifiable allergy and food-safety questions use local FDA/USDA references. Optional Cloud AI replies render clean Markdown headings, lists and scrollable comparison tables; generated links, images and raw HTML do not execute or load.
- **Cook from the browser.** Follow recipe steps, browse technique guides, or open the quick kitchen timer. Drag its grip, use the arrow keys, or use its move controls; placement is remembered on this device. Give the floating timer your own name. Its deadline, pause state and name survive a refresh in the same browser tab. Run up to eight extra named countdowns alongside the floating timer, independently pausing, resuming or removing each. Each cooking step has a separate visual countdown; step position, timers and the scaled ingredient prep checklist also persist in that tab; checklist data is scoped to the current recipe and servings. Session timers do not promise background alarms after a tab/browser closes. Browser speech and sound support varies.
- **Move through long kitchen pages.** A discreet floating Top button appears after scrolling. Secondary sections also offer Back to the most recent primary kitchen tab; recipe and cooking dialogs retain their own Close controls. The shortcuts avoid the movable timer and mobile dock, and hide behind active dialogs or editors.
- **Install as a PWA.** The app stores core planning data in your browser. Offline features work after the first complete visit. Legacy updates wait for open kitchen tabs to close; compatible verified releases can automatically update clean idle tabs without closing other kitchens; live AI and optional external integrations require network access and configuration.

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

Configure `OPENROUTER_API_KEY` on the server or in a private local environment, never in browser code or Git. Explicit Cloud AI replies default to OpenRouter’s free router; optional server-only `DINER_CHEF_MODEL` accepts `google/gemma-4-31b-it:free` or `openai/gpt-oss-120b:free` as explicitly configured alternatives. Chef requests disallow paid routing and providers marked as collecting data; this does not guarantee zero retention. Unstructured recipe import uses free-only routing, requests providers not marked as collecting data, and never substitutes a paid model. Availability depends on provider configuration and quota. See [Chef output and safety](CHEF-OUTPUT-SAFETY.md). Netlify limits each IP per domain to 12 Chef requests and 5 extraction requests per minute. These are per-client limits, not a project-wide quota, authentication, or a billing guarantee. Monitor provider quota and leave paid models disabled.

Clearly labelled recipe text and conservative spoken English transcripts work entirely in the browser using local parsing rules, not AI. For example, “I make scrambled eggs with two eggs and some milk. Whisk the eggs and milk.” extracts the explicit title, two eggs, milk with unknown quantity, and the step. Missing times and servings remain blank. Explicit online refinement is optional and keeps the local draft if the provider fails. Structured recipes: write the title on the first line, then an **Ingredients** heading with measured items, then **Instructions** or **Directions** with steps. Check and edit any draft before saving. Finished-dish photo analysis needs the online provider; an offline reference recipe library offers editable standard recipes with a selected photo as cover, explicitly not image recognition or AI. Free-form recipe text is recognized locally when clear recipe signals exist. If local rules cannot recognize it, edit the transcript or explicitly choose online AI refinement. Photos are resized and stripped of embedded metadata locally before an explicit upload; generated recipes are estimates, not measured ingredient lists or nutritional/allergen guarantees. Browser speech recognition, when available, starts and stops only by explicit controls; the transcript is editable before any AI request. Local Chef tips are separate from recipe extraction and work offline after the first complete visit. Optional Drive backup depends on `VITE_GOOGLE_CLIENT_ID` and authorized origins. Google Identity loads only if you choose **Load optional Google Drive controls**. The Drive grant is memory-only, expires explicitly, and uses the app-file scope; a bounded readiness wait handles delayed Google script initialization; late GIS readiness can recover once automatically after timeout; popup/permission failures and revoked sessions prompt reconnection. Backup diagnostics distinguish invalid local data, size, network timeout, Drive quota, disabled API and permissions without exposing provider error bodies; incomplete backup searches never create replacement files. Backups are manual, not continuous sync. The local backup preserves the current appearance on restore and does not include an active timer.

## Showcase

![DinerForged Chef answering with on-device cooking tips](docs/local-chef.webp)

[Workspace backup on mobile](docs/workspace-backup.webp) · [More screens in the portfolio](https://codesmash77.netlify.app/projects/dinerforged/)

## Try it

1. Open Recipes and use **Create Custom Recipe → Snap, Speak, Save → Speak or paste a recipe** with a title, ingredients heading, and instructions heading. Review before saving.
2. Pick that recipe in Planner, then use Shopping to check the generated ingredients or add a manual item.
3. Download a private JSON file through **Workspace backup**. Use **Restore backup file** only when you intend to replace the receiving workspace.
4. Open AI Chef and try **Heavy cream substitute** in Local tips mode.

## Structure

- `src/pages` and `src/components`: recipe browsing, planning, shopping, and cooking UI.
- `src/store` and `src/utils`: local state, ingredient aggregation, serving calculations, and planning helpers.
- `netlify/functions`: server-side AI endpoints.

## App updates
New compatible releases are checked automatically about every 30 seconds while an online kitchen is idle (and on focus/reconnect). The release manifest stays network-only and the complete offline shell is integrity-verified in an immutable cache. A clean idle Recipes, Favorites, Help or Legal view can refresh automatically without a confirmation; the current route/hash and scroll position are preserved where possible. Open recipe forms, searches/filters, active or paused timers, stale unsaved edits and editing-intensive workspaces defer automatic reload. Footer **App updates** keeps explicit check, force and reload controls. Older Workbox installations must finish one normal close-and-reopen migration; Force is available only between verified compatible releases.

Finish cooking and save drafts before forcing or reloading this tab. Force update activates the verified release and lets you explicitly **Reload DinerForged**; other open kitchens keep their current views, timer state and exact older lazy files. Shared kitchen edits in those older tabs are blocked by the write-generation guard rather than overwriting newer recipes. A conflicting tab can download its current kitchen-store backup; unsubmitted form text remains in the open form and should be retained or copied separately before closing.

Repeated verified updates retain bounded older immutable cache generations (up to 12 older shells), resolving each open document against its own exact shell rather than mixing releases. Natural activation after all windows close safely removes old caches. If a chain is missing, corrupt, unsupported or at capacity, save work, finish timers and close all kitchen windows once for normal activation. Never clear saved browser data. Manual Reload retains its existing draft/timer and workspace safeguards. Saved recipes, plan, bookmarks and shopping list stay on the device.

Synthetic Chromium regression gates cover legacy migration, coherent retained shells, racing activation, stale-write prevention, timers, dirty drafts, and automatic no-confirmation updates. With two distinct compatible successor builds, set NEXT_DIST and THIRD_DIST and run `node tests/auto-repeat-focused-browser.cjs` for actual repeated automatic activation, exact route/hash and old-shell isolation; `node tests/auto-cohort-browser.cjs` checks the first automatic update and offline/tamper/scroll safety. `node --test tests/*.test.mjs` verifies the source-level cache-chain bounds and application behavior.

The native offline catalog contains 22 distinct built-in recipes (7 originals plus 15 reference recipes with original illustrated, non-photographic local SVG covers). Reference entries appear in browse, search, planner and favorites; they are not added to the user’s own collection automatically. Create a customizable reference draft with or without a photo. Reference ingredients/quantities are standard starting recipes, not photo inference. Cooking temperatures follow [FoodSafety.gov safe minimum temperatures](https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures); check allergens and cross-contact independently.

### Browser-managed idle updates
A clean kitchen can briefly enter a narrowly scoped, integrity-verified local update page so the browser can naturally activate its verified waiting root worker. No page clears storage or manually deletes root caches. A still-open older window blocks natural activation; the idle page returns to its prior route after a bounded wait, and retries later. Active forms, searches, timers, dialogs, conflicting writes and hidden/offline tabs are not navigated. The root worker rehashes its complete new shell before retiring previous shell caches at natural activation; persistent recipes, planner, pantry, groceries and unrelated offline packs remain untouched. Existing older clients may need one safe adoption of this protocol.

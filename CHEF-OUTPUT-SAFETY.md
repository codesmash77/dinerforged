# AI Chef reply quality and privacy

Local tips remain the default. Cloud mode sends ordinary questions to the server's configured free OpenRouter model, with a 12-second upstream timeout and local fallback. A curated local-only reply intercepts identifiable allergy, storage and safety questions; this keyword guard is intentionally conservative and is not a guarantee that every safety question will be recognized. Application-owned FDA and USDA links are separate from generated output.

Cloud output is rendered as bounded Markdown with semantic headings, lists, bold text and GFM comparison tables. Raw HTML is skipped; generated link and image destinations are never activated or fetched. Horizontally scrollable tables are keyboard-focusable and do not widen the app. Simple omitted table delimiters and whole-response Markdown wrappers are repaired only for bounded, unambiguous cases.

The default model remains `openrouter/free`. Optional server configuration `DINER_CHEF_MODEL` accepts only that router, `google/gemma-4-31b-it:free`, or `openai/gpt-oss-120b:free`. Other values fail closed. Requests specify zero maximum prompt, completion and request price, and deny providers marked as collecting data. Free availability varies and this is not a promise of zero retention or a deterministic model. No paid fallback, frontend access token, or model-controlled URL is introduced. The named models are candidates for controlled synthetic comparison, not a claim of better observed accuracy.

## References
- Culinary heavy cream approximation [Food Network](https://www.foodnetwork.com/how-to/packages/food-network-essentials/what-is-heavy-cream-and-what-is-a-heavy-cream-substitute).
- Broken mayonnaise emulsion [America's Test Kitchen](https://www.americastestkitchen.com/how-tos/13363-how-to-fix-broken-mayo).
- [FDA egg safety](https://www.fda.gov/food/buy-store-serve-safe-food/what-you-need-know-about-egg-safety), [FDA allergy guidance](https://www.fda.gov/food/buy-store-serve-safe-food/food-allergies-what-you-need-know), [USDA temperature danger zone](https://ask.fsis.usda.gov/article/What-is-the-Danger-Zone).
- [OpenRouter model routing](https://openrouter.ai/docs/guides/routing/provider-selection), [free router](https://openrouter.ai/openrouter/free), [Gemma 4 31B](https://openrouter.ai/google/gemma-4-31b-it%3Afree), [GPT-OSS 120B](https://openrouter.ai/openai/gpt-oss-120b%3Afree).
- [React Markdown](https://github.com/remarkjs/react-markdown) and [Remark GFM](https://github.com/remarkjs/remark-gfm).

Verification uses synthetic prompts and mocked provider responses. No real cooking question, secret, or personal data is included.

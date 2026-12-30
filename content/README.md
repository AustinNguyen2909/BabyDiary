# Texts for review

Everything in the first release that needs an expert or a native speaker. Send the file to the reviewer, put the returned file back in the same place, then update the app (below).

| Send to | File | Where it lives in the app |
|---|---|---|
| Pediatrician | `pediatric/weekly-guidance.json` | `mobile/src/content/weeks.json` |
| Clinician, per country | `clinical/vaccines-US_CDC.json`, `-UK_NHS`, `-VN_MOH`, `-AU_NIP` | `mobile/src/content/vaccines/` |
| Clinician | `clinical/app-health-wording.json` | `mobile/src/i18n/locales/en.ts` |
| Lawyer | `legal/privacy_policy.md`, `legal/terms_of_use.md`, `legal/support.md` | the pages on `ttl-apps.com/apps/colly` (portfolio repo) |
| Lawyer | `legal/app-privacy-wording.json` | `mobile/src/i18n/locales/en.ts`, `mobile/locales/en.json` |
| Lawyer | `store/store_listing.md` (privacy answers for both stores) | typed into the store forms |
| Native speaker, per language | `native-speaker/<language>/app.json` | `mobile/src/i18n/locales/`, `mobile/locales/` |
| Native speaker with a medical background | `native-speaker/<language>/health.json` | `mobile/src/content/i18n/<language>/` |
| Native speaker | `store/store_listing_i18n.md`, their language's section | typed into the store forms |

Do the English reviews (pediatric, clinical, legal) first: a changed English text must be translated again.

## For the reviewer

- **JSON files:** open in any text editor. `en` is the English text and `current` is what the app shows now. Change only `reviewed`. Write questions in `comment` (one text) or `notes` (the whole file). Keep words in braces, such as `{name}`. Fill in `reviewedBy` and `reviewedOn` at the end.
- **Markdown files:** edit the text directly. "Owner notes" at the end are open points and are not published.

## Update the app

From the repo root:

```bash
node scripts/review-content.mjs import   # JSON: reviewed texts go into the app; prints comments and texts to translate again
cd mobile && npm test                    # then look at the changed screens
cd .. && node scripts/review-content.mjs export   # refresh the files; also run it before sending them out
```

- Import changes nothing if a file has a mistake (a missing `{name}`, a text the app changed since the export). It says which one.
- Export stops while a file still has edits that are not imported, or comments. Clear a comment once it is handled.
- A new or removed vaccine dose is written in `notes` and added by hand: the country's schedule plus its name in all five languages.
- Markdown files are the only copy in this repo, so there is nothing to import. Copy legal changes to the portfolio repo and store changes to the store forms.

Not here: the texts of `web/`, which is Phase 3.

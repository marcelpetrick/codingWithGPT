# Two ways to save a fanzine

Research and agreed design · 18 December 2026 · Reviewed at `7e2f3c2`

**[One editor, two ways to save](adr/0004-save-to-cloud-or-editable-file.md).** Anyone can download an editable [`.fanzine` file](GLOSSARY.md). New projects started online by signed-in creators autosave privately from the first edit. Explicit imports save immediately. Opening a file directly leaves it in the tab.

**Use IndexedDB only to carry an unsaved zine through Google sign-in.** One temporary snapshot lets the creator leave for Google and return in the same tab. Remove automatic browser drafts for guests and signed-in creators. Outside the sign-in flow, closing an unsaved project loses the edits.

[Canva’s download flow](https://www.canva.com/help/download-or-purchase/) is a useful reference for making a copy. The proposal below concerns Fanzines’ own editable format and makes no assumption about Canva’s internal storage.

## Agreed behavior

| Action                                     | Result                                                                                                                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start online while signed in               | A new fanzine, template or remix autosaves privately on the first edit. Previewing a template creates nothing.                                                                                  |
| Open a `.fanzine` file from the device     | Work in the tab until the creator chooses **Save to cloud** or **Share**.                                                                                                                       |
| **Import to My fanzines**                  | Create a new private cloud fanzine immediately after validation, then autosave.                                                                                                                 |
| Start as a guest or offline                | Edit in memory and download an editable file. Signing in separately or reconnecting never creates a cloud fanzine.                                                                              |
| Reconnect while editing a cloud fanzine    | Resume autosave automatically once the owner and server version are verified.                                                                                                                   |
| **Replace from file**                      | Keep the cloud fanzine’s title, identity, link and sharing preferences. Offer a backup and ask for confirmation before replacing the content.                                                   |
| **Share** a project that has no cloud copy | Explain the private save up front. Guests see **Sign in to save and share**. Save privately, then open the sharing dialog. Canceling there leaves the private cloud fanzine in **My fanzines**. |
| Publish or update the published version    | Require a [separate confirmation](../start/routes.ts#L94-L104). Saving private edits alone leaves the reader link and its contents unchanged.                                                   |
| **Unpublish**                              | [Remove the published version](adr/0003-unpublishing-removes-the-published-version.md) and disable the reader link. Keep the editable fanzine, link address and sharing preferences.            |
| **Remove previous published version**      | Discard a private preview kept under the earlier rules. The reader link stays disabled and the editable fanzine stays intact.                                                                   |
| Reuse an image                             | [Count it once per cloud fanzine](adr/0002-image-storage-per-cloud-fanzine.md), including the editable and published versions. Each other fanzine has its own copy.                             |
| **Download .fanzine**                      | Make an editable copy of the current work. Starting a download leaves the unsaved-changes warning active. Later edits need another download or a cloud save.                                    |

## What the creator experiences

Keep `/editor` available online and offline. Show **Only in this tab** for edits without a confirmed save. Signing in through the ordinary login page, signing out or reconnecting never creates a cloud fanzine on its own. After a successful first cloud save, autosave subsequent edits to that fanzine at `/zines/:id/edit`. Reopen the last confirmed version online as its owner.

**First cloud save.** [New in My fanzines](../inertia/pages/zines/index.vue#L289-L294) and [New on the homepage](../inertia/pages/home.vue#L351-L365) follow the same rule. For signed-in creators starting online, show **Save to cloud** as the default destination before editing. Offer a file-only choice before any upload. Create the private fanzine when the creator first edits a blank project, template or remix. Opening a starter or rendering its fonts and placeholders alone creates nothing.

Use a stable creation key for one project’s first save so a retry after a lost response cannot create another copy. Show **Saving** during upload. If the save fails, keep the full canvas open and offer **Retry** and **Download .fanzine**. Reserve **Saved** for server confirmation of the latest edits.

Use one **Save** menu on desktop and mobile, with **Save to cloud** and **Download .fanzine** visible together. [Mobile Save](../inertia/components/zine/zine_editor.vue#L302-L308) currently follows sign-in status while [Ctrl/Cmd+S](../inertia/components/zine/zine_editor.vue#L838-L846) follows the open document. Let the shortcut open the choices for an unsaved project and save directly for a cloud fanzine.

**On a train**, a creator can start from scratch or open a file in a prepared offline editor, edit, then download another file. If they already had a cloud zine open when the connection dropped, keep it editable with **Offline · Changes only in this tab**, **Retry** and **Download .fanzine**. No offline cloud library, persistent retry queue or automatic conversion to a file. Closing, reloading or [browser tab eviction](https://developer.chrome.com/docs/web-platform/page-lifecycle-api) can lose unsent changes.

**Reconnecting.** Automatically resume autosave for an existing cloud fanzine after confirming its owner and version. If the previous response was lost, check what the server stored. If the latest edits are already there, mark them saved. If the original version is unchanged, retry with its version check. Otherwise stop and offer conflict resolution. Preserve unsent edits while resolving an expired session or a different account. A fresh offline project stays in the tab until the creator chooses a cloud action.

## One image storage allowance

Remove the [10 Free and 200 Pro fanzine limits](../app/values/zine_limits.ts#L7-L14). A creator with room for another project can save, duplicate or share it regardless of library size. Keep the fanzine count as information and show one storage meter.

**Keep 50 MB of image storage per Free account and 1 GB per Pro account.** [Pro Annual and Pro Lifetime](../resources/lang/en/pro.json#L46-L64) keep the same allowance and current regional prices. Count uploaded images per fanzine. Text, layout, generated covers and social previews stay outside the allowance.

Honor the [promise that existing work and public links survive a downgrade](../resources/lang/en/pro.json#L94-L96). The [Pro storage cost analysis](pro-storage-costs.md) identifies files retained after a single annual payment as the main cost risk. Track retained image storage after cancellation, especially in the lowest-priced markets.

### Count each distinct image once per cloud fanzine

**Compare images only within the destination fanzine.** Each cloud fanzine owns its image files. Use the [image contents after metadata removal](../app/fanzine/image_payload.ts#L99-L116) to recognize an identical file, even if it has a different name. Each placement can have its own size, crop or filter. A different file with the same name counts separately.

For example, a creator places a 2 MB photo three times in _Issue 1_. That uses 2 MB. Adding the same photo to _Issue 2_ uses another 2 MB, bringing the account total to **4 MB**. Removing two placements from _Issue 1_ leaves the total unchanged. Deleting _Issue 1_ frees 2 MB and leaves _Issue 2_ intact.

Add the individual fanzine totals to calculate account usage. Show pending uploads separately and count each image toward the intended project only once. A [downloadable archive](../inertia/utils/fanzine_format.ts#L366-L386) also includes the document, manifest and optional preview, so its size can differ from the image total.

- **Copies and retries.** Duplicate, Save as copy and importing into a new cloud fanzine each create independent image files. An autosave, retry or repeated placement within the same fanzine reuses that fanzine’s existing files.
- **Published versions.** A 2 MB photo used in both the editable and published versions counts once. Replacing it in the editor with a 3 MB photo brings usage to 5 MB while readers still see the original. After a [successful publication update](../app/services/zine_publishing_service.ts#L66-L94), usage falls to 3 MB if nothing else in that fanzine needs the old photo. A failed update keeps the original available to readers and usage at 5 MB.
- **At capacity.** Keep text edits and changes that leave usage unchanged or reduce it available. Check the resulting size on save, import, [duplicate](../app/controllers/zine_duplicates_controller.ts#L38-L76) and replacement, even when no new upload occurs. Keep [pending uploads](../tests/functional/image_quota.spec.ts#L83-L106) protected through retries and avoid counting them again on success. If an operation exceeds the allowance, keep the work available and offer **Manage storage**, **Retry** or **Download .fanzine**. Never silently omit an image.
- **Existing accounts.** A creator with the same 2 MB photo in 30 projects could go from 2 MB to 60 MB without editing anything. Check the impact before changing the meter. Preserve existing work and reader links, explain the change and allow usage to fall without forcing deletion.

### When the creator unpublishes

Today [Unpublish](../app/controllers/zine_publications_controller.ts#L56-L66) changes the publication status. The [owner and authorized moderators](../app/policies/zine_policy.ts#L29-L39) can still [preview the old pages](../inertia/pages/zines/show.vue#L353-L362), and [images used only by those pages still count](../tests/functional/image_quota.spec.ts#L130-L141).

Under the [agreed design](adr/0003-unpublishing-removes-the-published-version.md), **Unpublish** disables the reader link and permanently removes the published snapshot, including its private preview. The editable cloud fanzine stays intact. Preserve the address and sharing preferences. Only an explicit **Publish** can [reactivate the same URL](../app/services/zine_publishing_service.ts#L28-L31) with the current saved work.

When the versions differ, show a confirmation even if the only differences are text or layout. In the photo example, usage falls from 5 MB to 3 MB. Show the amount only when it can be calculated reliably.

> **Unpublish this fanzine?**
>
> The reader link will stop working. Your editable fanzine will stay in My fanzines. The previous published version will be permanently removed, freeing 2 MB of image storage.
>
> **Cancel** · **Unpublish**

Release only images used exclusively by the removed snapshot. Protect [images still needed by the editor or a pending save](../app/models/zine_asset.ts#L79-L91). Update the storage meter when removal succeeds. Physical file cleanup can finish later. Canceling before submission or receiving a rejection leaves the publication intact. If the response is lost, check the publication state before reporting the result. A stale tab must never remove a newer publication.

The [publication record](../database/migrations/1797007869503_create_zine_publications_table.ts#L23-L35) currently requires a document alongside the URL and settings. Allow the address and preferences to survive without the old document, cover or social preview. Both [republishing](../app/services/zine_publishing_service.ts#L90-L93) and [deleting the fanzine](../app/controllers/zines_controller.ts#L385-L390) must handle an absent snapshot. Republish from the current saved pages and generate fresh previews.

Keep [moderator takedowns and restorations](../app/controllers/zine_moderations_controller.ts#L16-L25) separate. Restoring a moderated publication also sets its status to unpublished, so the status alone cannot authorize permanent removal.

### Versions already unpublished at release

Keep [previously unpublished versions](adr/0003-unpublishing-removes-the-published-version.md) private. Their creators disabled the reader link without agreeing to lose the old pages. Preserve access for the owner and authorized moderators. Continue counting each distinct image once across that fanzine’s editable and previous published versions. The browser draft migration deadline does not apply to these cloud copies.

Today [Unpublish appears only on live links](../inertia/components/zine/share_zine_modal.vue#L299-L309). Give the creator a private **Remove previous published version** action. Explain what will be lost, show the storage that can be reclaimed and ask for confirmation. Removal keeps the editable fanzine, sharing preferences and inactive link. It frees only images exclusive to the removed copy.

Otherwise, keep the previous version until the creator successfully republishes or deletes the fanzine. A canceled or failed attempt leaves the private preview and its images intact. Never delete existing copies automatically during rollout.

### Changes to storage accounting

**What changes in the app.** The [file format](../inertia/utils/fanzine_format.ts#L321-L339) and [editor upload](../inertia/composables/use_cloud_zine.ts#L189-L216) already recognize identical images within one document. Today the server goes further and [reuses an image across the owner’s library](../app/models/zine_asset.ts#L143-L163). The [database uniqueness rule](../database/migrations/1797007868928_create_zine_assets_table.ts#L16-L25), [draft lookup](../app/controllers/zine_draft_assets_controller.ts#L8-L22), [reader lookup](../app/controllers/published_zine_assets_controller.ts#L20-L29) and [cleanup](../app/models/zine_asset.ts#L79-L91) all rely on that behavior.

Keep the owner checks and limit matching to the target fanzine. Before its first save, group uploads by the specific creation attempt. Once the fanzine exists, keep those images with it. For existing shared images, verify that each fanzine and its publication can load their own copy before retiring the shared original. This uses more physical storage but lets the app remove one fanzine’s images without checking unrelated fanzines.

**Cost of this choice.** The [current meter](../app/models/zine_asset.ts#L93-L115) excludes document data, [copied covers](../app/controllers/zine_duplicates_controller.ts#L38-L76) and [published previews](../app/services/zine_publishing_service.ts#L98-L117). Text-only fanzines can add zero metered bytes while using real space. Keep the [per-file limits](../app/values/zine_limits.ts#L11-L17) and [write throttles](../start/limiter.ts#L5-L36). Neither bounds total storage. Check how document and preview storage grows before launch.

**Implementation impact.** Remove the count checks [before creation](../app/controllers/zines_controller.ts#L122-L129), [inside the transaction](../app/controllers/zines_controller.ts#L170-L186) and [when duplicating](../app/controllers/zine_duplicates_controller.ts#L24-L59). Preserve image checks and retries. Replace the count meters in [My fanzines](../inertia/pages/zines/index.vue#L289-L304) and the [admin directory](../inertia/pages/admin/users/index.vue#L78-L83) with plain totals. Retire the [draft-limit message](../resources/lang/en/zines.json#L69-L74), including for pending sign-in attempts that failed under the old rules. Align [pricing](../app/controllers/show_pricing_controller.ts#L26-L38), [plan terms](../resources/lang/en/legal.json#L130-L137), [public product information](../public/llms.txt#L17-L20) and all four locales.

## Where IndexedDB belongs

Two application modules use the [database helper](../inertia/utils/draft_transaction.ts#L1-L38). Keep only the Google sign-in handoff after migration.

| Current use                                                                                                                                               | Proposed change                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fanzines-local` (upstream path drift) stores [one guest draft and one per account](../inertia/utils/draft_session.ts#L5-L15), with images and revisions. | Remove local writes and promotion (upstream path drift), browser save status, local conflicts and [Home’s Continue draft](../inertia/pages/home.vue#L345-L364). Keep undo and unsaved content in the live tab. |
| [`fanzines-cloud-handoff`](../inertia/utils/cloud_handoff_idb.ts#L3-L68) stores project bytes for Google sign-in and Reader Remix.                        | Keep one snapshot per sign-in attempt, its tab’s session storage key and the two-hour expiry check. Remove the dependency on a guest draft revision. Move Remix to memory.                                     |

The PWA can still cache the application. Keep project bytes out of local storage, session storage, history and the service worker cache. Keep the existing [session cookie](../config/session.ts#L5-L16), [private history protection](../app/controllers/zines_controller.ts#L77-L98) and [cloud version checks](../app/controllers/zines_controller.ts#L258-L275).

## Google sign-in with unsaved edits

Keep the existing [same-tab redirect](../inertia/composables/use_cloud_zine.ts#L604-L635) and [restore on return](../inertia/composables/use_cloud_zine.ts#L686-L731). The handoff protects the snapshot taken **before** leaving for Google. Edits made after returning stay in memory until saved.

1. **Prepare the snapshot.** When a guest chooses [Save to cloud or Share](../inertia/components/zine/zine_editor.vue#L450-L475), commit any text still being typed. Pack the project and images into a `.fanzine` and [validate it with the importer](../inertia/utils/fanzine_browser.ts#L204-L220). Store the bytes, requested action and creation time under a random key. Put only that key in session storage. Redirect once both writes succeed. If preparation fails, keep the editor open and offer retry or file download.
2. **Match the return.** Keep the [OAuth state checks](../app/controllers/social_auth_controller.ts#L62-L77). Today the server records [a yes-or-no flag for editor sign-in](../app/controllers/social_auth_controller.ts#L26-L43). Tie that intent to the specific handoff key and check it against the returning tab’s key. Restore the unexpired snapshot and bind the save to the authenticated account. An unrelated login or another tab must never claim it.
3. **Finish the requested action.** Save privately using the existing [per-account create key](../database/migrations/1797552240751_alter_zines_table.ts#L6-L10). Reuse it for retries so a [lost response cannot create a duplicate](../tests/functional/zine_handoff_idempotency.spec.ts#L17-L75). Verify the intended account for [image uploads](../app/controllers/zine_assets_controller.ts#L12-L30) and [creation](../app/controllers/zines_controller.ts#L100-L128). For Share, [open the sharing dialog](../inertia/components/zine/zine_editor.vue#L989-L1000) after saving and let the creator decide whether to publish.
4. **Clear the matching handoff.** Remove its record and tab key after the server confirms the save, including [edits made during upload](../inertia/composables/use_cloud_zine.ts#L591-L601). Today [cleanup happens on the first successful response](../inertia/composables/use_cloud_zine.ts#L483-L511), before conflict handling and follow-up saves. Move cleanup past those checks. Never write subsequent edits back into the snapshot.

### If the handoff is interrupted

| What happened                                               | What the editor should do                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google sign-in was canceled or failed                       | [The current callback returns to login](../app/controllers/social_auth_controller.ts#L51-L70). For an editor attempt, return to the editor instead. Cancel the upload intent, restore the snapshot in memory and clear the handoff after restoration succeeds. A later login cannot upload it. |
| Sign-in succeeded but the save failed or reached quota      | Keep the snapshot within its original expiry window. Offer **Retry** and **Download .fanzine** for the current canvas. A same-account reload may recover only the pre-redirect snapshot. Do not automatically retry a known failure.                                                           |
| The account changed or the attempt does not match           | Block restoration and uploads into the other account. Lock an open private cloud zine until its owner returns.                                                                                                                                                                                 |
| The snapshot expired or the creator explicitly discarded it | Remove the matching record and key. Explain when recovery is unavailable. The [existing two-hour check](../inertia/utils/cloud_handoff_idb.ts#L26-L68) runs on access or cleanup, so physical deletion can happen later.                                                                       |

## Make the file option dependable

- **Check that the file can reopen.** Ordinary [export](../inertia/utils/fanzine_browser.ts#L204-L248) skips the importer check used before discard. Use that check for every editable save. The [importer](../inertia/utils/fanzine_format.ts#L508-L525) enforces a [100 MiB archive limit](../inertia/types/fanzine_file.ts#L35-L41). Even [an oversized text box](../tests/browser/draft_backup.spec.ts#L113-L134) can make a backup unusable. Keep work open and explain what failed. If cloud images were never loaded, [missing bytes can block export](../inertia/utils/fanzine_browser.ts#L82-L112). [Loaded originals](../tests/browser/r2_images.spec.ts#L147-L173) can support offline export.
- **Confirm before discarding.** The app [clicks a download link](../inertia/utils/download.ts#L1-L11). The [browser or creator can cancel](https://html.spec.whatwg.org/multipage/links.html#downloading-resources). Say **Download started · Check your files**. When leaving through the app with changes protected only by that download, ask the creator to confirm they have the file. Let them stay, download again or explicitly discard. Any later edit makes the earlier file out of date. A fully saved cloud fanzine needs no warning just because the creator downloaded a copy.
- **Protect the last copy.** Guard New, replacement, Back, language changes and [PWA updates](../inertia/layouts/fanzines.vue#L61-L96), including [title and print settings](../inertia/composables/use_zine_store.ts#L248-L259) and unfinished text. [Unload warnings alone are unreliable on mobile](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event).

## Open, import or replace a cloud fanzine

**Open** starts an independent project in the tab. The [file picker, drops and device launches](../tests/browser/independent_projects.spec.ts) all leave the source file untouched. Creators can edit and download another file. Only **Save to cloud** or **Share** creates a cloud fanzine. Signing in separately or reconnecting never uploads it automatically.

**Import to My fanzines.** For a signed-in creator online, make the destination explicit before file selection. Validate the file and images, then immediately create a new private cloud fanzine. No first edit or second Save click is needed. Open the confirmed copy with autosave active. Leave the source file untouched. The [file metadata](../types/fanzine.ts#L126-L146) has no cloud identity, so a matching title never selects an existing fanzine for replacement.

Each intentional import creates a new copy whose images count toward the account’s allowance. Give retries of one import the same key so a lost response cannot create two copies. Today [only sign-in saves send a creation key](../inertia/composables/use_cloud_zine.ts#L435-L446). Reuse the [server’s account-scoped check](../app/controllers/zines_controller.ts#L107-L120) with a key held in memory for the import. If the file opens but the cloud rejects it, explain why and offer **Open in this tab**.

For both actions, protect current edits and validate the incoming content before switching projects. Detach the prior cloud destination and undo history before loading the new pages. Apply the same separation to starter links, the template picker and Remix. Canceling before the switch leaves the original open.

The [editor](../inertia/components/zine/zine_editor.vue) checks for an existing cloud fanzine even when all eight pages are blank. It [decodes the incoming images](../inertia/composables/use_fanzine_file.ts) before offering to switch. Opening a file or choosing a starter clears the previous project’s Undo history. Canceling keeps that history and the current edits.

[Reader Remix](../inertia/pages/zines/show.vue#L198-L211) already prepares an archive and checks permission. Consume it once in the new editor. Clear the in-memory transfer on cancellation or failure. If a full reload is necessary, offer [download and reopen](../inertia/pages/zines/show.vue#L184-L196) where allowed.

**Replace from file** deliberately updates an existing cloud fanzine. For example, a creator downloads _Issue 3_, edits it offline and brings the file back. Opening it makes a separate project. Choosing **Replace from file** on _Issue 3_ puts the new pages in that same library entry. Readers keep seeing the [previously published version](../tests/functional/zine_images.spec.ts#L184-L212) until the creator updates it.

### Safeguards for replacement

1. **Name both sides.** Offer the action on the open cloud fanzine while online. Validate the [archive and images](../inertia/utils/fanzine_browser.ts#L244-L281) separately from the live canvas. Show the destination title and incoming filename. Offer a validated download of the original. The backup is optional. Require explicit confirmation before overwriting the cloud fanzine. The [cloud update](../app/controllers/zines_controller.ts#L309-L332) overwrites the editable document in place.
2. **Protect the destination.** Resolve any pending edits first. On confirmation, use the [owner-scoped update and expected version](../app/controllers/zines_controller.ts#L258-L275). Keep the original open until the server confirms the replacement. Stop on conflict, a changed account or a rejected upload. If the response is lost, check what the server stored before retrying.
3. **Explain storage limits.** A file can contain a [30 MiB image](../inertia/types/fanzine_file.ts#L35-L39) while [cloud uploads allow 15 MiB per image](../app/values/zine_limits.ts#L7-L15). [New images upload first](../inertia/composables/use_cloud_zine.ts#L350-L357), so [storage checks](../app/models/zine_asset.ts#L143-L159) can fail even when the replacement is smaller. Images used by the [published version](../app/models/zine_asset.ts#L15-L22) still count. On rejection, offer **Open as a separate project**.
4. **Publish only the version the creator reviewed.** Suppose tab A replaces _Issue 3_ while tab B still shows its old pages as saved. Today [tab B sends no version when publishing](../inertia/components/zine/share_zine_modal.vue#L63-L100) and the [server loads the latest draft](../app/controllers/zine_publications_controller.ts#L19-L35). The [existing check](../app/services/zine_publishing_service.ts#L53-L55) only catches changes after that fetch. Require the version reviewed in tab B and stop for review if it has changed.

**Keep the library title.** The [importer reads the file’s title, pages, styles and print settings](../inertia/utils/fanzine_format.ts#L646-L686). For replacement, retain the cloud fanzine’s title and ID, use the incoming pages, images, styles and print settings, and preserve the reader link and sharing preferences. Any existing published version stays unchanged until the creator publishes again or unpublishes.

## Offline access without browser drafts

[The worker](../public/sw.js#L12-L40) caches a fallback and static assets at install. [Route warming](../inertia/composables/use_pwa.ts#L179-L192) requests the current path, which [excludes cloud routes](../public/sw.js#L74-L96). After visiting only a cloud zine, the editor HTML may be missing. The [PDF exporter and template images](../inertia/components/zine/zine_editor.vue#L1059-L1065) load later. [An active worker](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/ready) alone cannot establish offline readiness.

Cache an anonymous editor with the required scripts, translations, styles, fonts, template images and export dependencies. Verify a fresh offline launch before claiming readiness. Preserve requested template and [file-launch intent](../public/manifest.webmanifest#L59-L64) despite [path-only keys](../public/sw.js#L36-L40). Use an available locale for unprefixed launches. Show a clear first-use message if assets are missing or [evicted](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

Exclude personalized HTML and Inertia responses. [Shared properties](../app/middleware/inertia_middleware.ts#L53-L93) can contain [name and email](../app/transformers/user_transformer.ts#L7-L10) and the [Cache API ignores HTTP cache directives](https://developer.mozilla.org/en-US/docs/Web/API/Cache). An offline launch needs no identity to edit a file. Recheck the session before cloud actions or revealing [restored private tabs](https://web.dev/articles/bfcache). [Connectivity](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine) cannot confirm an account.

## Transition and evidence

**Read-only browser draft recovery lasts 30 days.** Start the window when the release stops writing to `fanzines-local`. During that period, guests and verified account owners can open their respective existing drafts in the original browser for validated download or explicit cloud save. Preserve originals through cancellation, quota failures and incomplete saves. Never merge drafts, auto-upload them or delete databases on startup. Communicate the cutoff before removing the legacy draft reader. Creators who miss it cannot recover those drafts in the app.

Keep [pending sign-in attempts and their account checks](../inertia/composables/use_cloud_zine.ts#L643-L731) working across the release. Allow previously started remixes to finish during the transition. Once the legacy readers are retired, only a Google sign-in handoff may access IndexedDB.

**Observed usage.** In [PostHog Trends](https://us.posthog.com/project/809090/insights/new), both guest and signed-in identities recorded edits after a local opening. Reproduce with unique identities for `zine_first_edit` on `$host = fanzines.app`, 12–17 December 2026 inclusive (UTC), test accounts excluded. Split by `signed_in` and repeat with `origin = local`. [Origin](../inertia/components/zine/zine_editor.vue#L958-L1008) can include an owner remix and [persists across replacements](../inertia/composables/use_zine_analytics.ts#L107-L146). The groups can overlap. This short sample cannot measure offline use, same-document recovery or how often removing recovery would cause loss.

## Before release

Update [privacy disclosures](../resources/lang/en/legal.json#L33-L36), [sharing guidance](../resources/lang/en/legal.json#L39-L41), [storage details](../resources/lang/en/legal.json#L62), [homepage FAQ](../resources/lang/en/home.json#L166-L174), [printing guide](../resources/lang/en/guide.json#L136-L139), [offline guidance](../resources/lang/en/app.json#L18-L20) and editor copy in all four locales. Describe the temporary sign-in snapshot, its two-hour validity and the loss of automatic browser recovery. Explain which copy survives unpublishing and that previously downloaded copies cannot be recalled.

- **Ordinary editing.** In a fresh profile, verify zero IndexedDB access during editing, file import and export, Remix, offline launch, ordinary login and signed-in cloud saves. Replace reload recovery expectations (upstream path drift) with file round trips. Check mobile tab loss, canceled downloads and missing images.
- **First edit and reconnect.** Check that previewing a starter creates nothing and that the first edit creates just one private fanzine for a signed-in online creator. Verify that only existing cloud fanzines resume saving on reconnect. Test a lost response, an account switch and a conflicting edit from a second tab.
- **Browser draft transition.** Verify that guests and account owners can recover only their own eligible drafts throughout the 30 days. Test the cutoff without deleting the database or losing pending sign-in attempts.
- **Storage.** Keep the [single upload for identical files within a fanzine](../tests/browser/cloud_autosave.spec.ts#L757-L784). Replace the [account-wide sharing expectation](../tests/functional/image_quota.spec.ts#L34-L59) with the two-issue example above. Verify separate stored files, independent deletion, retained published images, concurrent saves and a downgrade. Create, duplicate and complete a Google sign-in save beyond the old counts. Test a large library because [cards are paginated](../app/controllers/zines_controller.ts#L43-L66) while [storage details span the account](../app/models/zine_asset.ts#L60-L77).
- **Publication storage.** Extend the [published image retention test](../tests/functional/image_quota.spec.ts#L62-L81) with the 2 MB and 3 MB photos. Verify the total after publishing, replacing the draft photo, a failed publication update and a successful retry. Check the image readers see at each step.
- **Unpublish.** Replace the [current retention expectation](../tests/functional/image_quota.spec.ts#L130-L141) for creator-initiated unpublishing. Verify cancellation, changes to text only, shared images, publication-only images, pending uploads, stale tabs and a lost response. Confirm that the old preview is gone, the editable version is intact and republishing uses the same URL with the current saved pages and retained preferences. Keep [moderation behavior](../tests/browser/cloud_zines.spec.ts#L768-L790) covered separately.
- **Previously unpublished versions.** Start with a private preview from before rollout that has one image in common with the editable fanzine and one unique image. Verify that migration preserves access, storage usage and the disabled link. Test confirmed removal, successful republishing and deletion separately. Check that cancellation and failed operations preserve the preview. Private removal must never expose the fanzine or release the shared image.
- **Import.** Confirm an explicit import creates one private cloud fanzine without editing. Retry after a lost response and verify a single charge. Import the same file intentionally a second time and check the new copy and its size. Reject an over-limit import without damaging the file or the open project.
- **Open and replace.** From a cloud fanzine, try Open, drag-and-drop, a file launch, a starter and Remix. Verify the original remains intact. Confirm replacement both with and without a backup. Check that the library title, ID, reader link and sharing preferences stay intact while pages and print settings change. Try publishing from a stale tab. Exercise cancellation, invalid files, image quota, concurrent edits and a lost response.
- **Share and leave.** Cancel sharing after a successful private save and verify that the fanzine stays in the library without a new publication. Confirm that starting a download never silently dismisses a leave warning and that editing again invalidates the previously downloaded copy as a backup of the latest changes.
- **Google sign-in.** Exercise Save and Share with pending text and images. Confirm the snapshot is written before redirect and cleared after success. With [storage disabled](../tests/browser/local_drafts.spec.ts#L262-L276), keep the only copy open. Cancel sign-in, verify restoration without upload, then [log in separately](../tests/browser/local_drafts.spec.ts#L730-L753) and verify no upload.
- **Interrupted saves.** Cover an expired snapshot, another tab, a different account, a quota failure and [a lost create response](../tests/browser/local_drafts.spec.ts#L585-L684). Verify retry creates at most one zine, [later edits are saved](../tests/browser/local_drafts.spec.ts#L755-L792) and a newer server version triggers a conflict. Keep [cloud navigation checks](../tests/browser/cloud_autosave.spec.ts#L63-L149).

This is a source review and aggregate analysis. No application behavior was changed or tested in a browser.

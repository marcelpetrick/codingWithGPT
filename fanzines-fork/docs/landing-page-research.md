# Can visitors tell where to start a fanzine?

Research · 20 December 2026 · Reviewed at `1c883fe`

**Give “Make my zine” its own space. Keep the folding example.** On the [live homepage](https://fanzines.app/en), the orange button is easy to spot. What’s less clear is whether the numbered steps are required to get started and what “Print this sheet” will print. I’d test moving the demo controls and a clearly labeled sample download next to the sheet. No visitors were interviewed for this review.

## What visitors see

**Six of seven controls in the opening section operate on the example.** [One link opens the editor and one button generates the sample PDF](../inertia/pages/home.vue#L329-L348). [Four numbered buttons](../inertia/pages/home.vue#L371-L385) select a stage and [one more advances it](../inertia/pages/home.vue#L540-L547). This counts the initial sheet, including the selected stage, and excludes the header and [optional install button](../inertia/pages/home.vue#L357-L367).

**The lesson takes over the headline.** On desktop, the [header shortcut](../inertia/components/site_header.vue#L88-L95), [“Fold” and “See how it folds”](../resources/lang/en/home.json#L39-L52) all [open the same step](../inertia/pages/home.vue#L119-L145) from the initial view. When I tapped Fold on mobile, “Free online A4 zine maker” became “Lengthwise first, then into quarters.” [The introduction changed too](../inertia/pages/home.vue#L319-L327), while both buttons stayed in place.

**On a phone, visitors see instructions before the object they describe.** At 390 × 844 the creation button was visible in [English](https://fanzines.app/en), [Spanish](https://fanzines.app/), [French](https://fanzines.app/fr) and [Brazilian Portuguese](https://fanzines.app/pt-br). The sample began 621–696 px down, after the [two rows of steps](../inertia/pages/home.vue#L1698-L1710). In English the first button began at 380 px, the sheet at 621 px and “See how it folds” at 906 px. At 1440 × 900 the [side-by-side layout](../inertia/pages/home.vue#L817-L825) put the sheet at 109 px.

**The page is long, but visitors can start before scrolling.** At 390 × 844 in English, the [templates section](../inertia/pages/home.vue#L1803-L1813) and [eight expanded FAQs](../inertia/pages/home.vue#L607-L638) together occupied 4,647 px, about 5½ screens. I’d keep both sections for the first test.

These are measurements of the public guest pages in Chromium on 20 December with the recovery notice visible, no install prompt and analytics requests blocked. I also reviewed the **Pliego Vivo · Móvil (390px)** concept in pen.dev (`fanzinesapp.pen`, page **Exploración · El Pliego Vivo**, frame `R6TN30`). Its cover gives creation a prominent place before the sheet map. Borrow that order while keeping the live page’s recognizable green cutting mat and real print layout.

## What visitors did

[PostHog project 809090](https://us.posthog.com/project/809090/sql) recorded **748 sessions** starting on a production homepage from 13–19 December 2026 UTC. This includes return visits. The [change to draft recovery](https://github.com/krthr/fanzines/commit/c899a42879bc98803cbb73f73cd39b140c9209dc) came later, so these numbers cannot measure the current notice’s effect.

| Device  | Started on Home |   Opened editor | Made a first edit | Started sample PDF |
| ------- | --------------: | --------------: | ----------------: | -----------------: |
| Desktop |             465 |     233 (50.1%) |       124 (26.7%) |                 18 |
| Mobile  |             274 |     110 (40.1%) |        68 (24.8%) |                  6 |
| Tablet  |               9 |               8 |                 4 |                  0 |
| **All** |         **748** | **351 (46.9%)** |   **196 (26.2%)** |      **24 (3.2%)** |

Fourteen of the 24 sessions that started a sample PDF also opened the editor. The data cannot show whether either action encouraged or discouraged the other. The desktop and mobile gap was 10 percentage points for reaching the editor and just under 2 points for making a first edit. Traffic mix, intent and loading problems could also explain those differences.

Percentages use all homepage entries in each row. [Opening the editor](../inertia/components/zine/zine_editor.vue#L1414-L1431) counts any route to it. Simply loading a template [doesn’t count as an edit](../README.md#L171). The [PDF event](../inertia/pages/home.vue#L245-L267) records an attempt. [Click tracking](../inertia/utils/zine_analytics_client.ts#L102-L110) doesn’t tell us which homepage button was used, which steps visitors explored or why they left.

## What to try first

1. **Keep one clear invitation.** Try “Make an 8-page zine on one A4 sheet” and “Add photos and text in your browser. Download a PDF to print or read on screen.” Keep “Free · No sign-up” and **Make my zine** visible as the demo changes. Use the same creation label at the bottom.
2. **Put the sample actions with the sheet.** Label it “Example · Print-ready sheet”. Offer **See how it folds** and **Download sample PDF** there. Reveal the stage controls and instructions when someone starts the demo. Preserve [direct links to Fold](../inertia/pages/home.vue#L123-L139). This costs an extra tap to jump straight to Cut or Read. The [U.S. Web Design System](https://designsystem.digital.gov/components/button/#guidance) recommends clear action labels and visually distinguishing the most important action.
3. **Keep return paths easy to find.** Keep **My fanzines** and the recovery deadline. Introduce the temporary notice with “Have an old draft?” so new visitors can skip it. Keep the file-opening option in the editor.

## How to tell if it helps

Give first-time visitors on phones and desktops either the current page or the simpler opening. Give both groups the same [neutral task](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing#design-the-tasks).

> You have a photo for a zine about your neighborhood. Put it on the cover.

Record the first click, expected result and whether the photo reaches the cover unaided. Ask what prompted any detour. Count deliberate exploration separately from a belief that folding is required. If people reach the editor promptly and stall there, investigate the editor choices next.

Prefer the revision if more people reach a first edit unaided and fewer mistake the demo for a prerequisite. Separately check that visitors can still get the sample for printing and that returning creators can reopen a supplied file or cloud fanzine. In a live comparison, use first edits per homepage entry as the main outcome and watch sample exports alongside it.

## Where the current actions lead

The [opening](../inertia/pages/home.vue#L329-L348) and [closing](../inertia/pages/home.vue#L664-L681) offer the same two outcomes under different names. The editor link [keeps the language](../inertia/components/localized_link.vue#L47-L57). Both print buttons [build Issue 0](../inertia/pages/home.vue#L245-L262) and [start an A4 PDF download](../inertia/utils/export_pdf.ts#L98-L109).

| [Locale](../app/values/locales.ts#L15-L22) | Opening · editor / sample PDF                                                        | Closing · editor / sample PDF                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| ES                                         | [Crear mi fanzine / Imprimir esta hoja](../resources/lang/es/home.json#L27-L29)      | [Hacer mi fanzine / Imprimir la hoja de la casa](../resources/lang/es/home.json#L198-L199)  |
| EN                                         | [Make my zine / Print this sheet](../resources/lang/en/home.json#L28-L30)            | [Start my zine / Print the house sheet](../resources/lang/en/home.json#L198-L199)           |
| FR                                         | [Créer mon fanzine / Imprimer cette feuille](../resources/lang/fr/home.json#L27-L29) | [Faire mon fanzine / Imprimer la planche maison](../resources/lang/fr/home.json#L198-L199)  |
| PT-BR                                      | [Criar meu fanzine / Imprimir esta folha](../resources/lang/pt-br/home.json#L27-L29) | [Fazer meu fanzine / Imprimir a folha da casa](../resources/lang/pt-br/home.json#L198-L199) |

**Starting a zine.** The [public editor](../start/routes.ts#L35-L39) offers [photos, a template, a blank start or an editable file](../inertia/components/zine/page_canvas.vue#L1481-L1510). The [four homepage cards](../inertia/pages/home.vue#L80-L85) each [open a specific template](../inertia/pages/home.vue#L568-L575). To edit the example itself, go to [Templates](../resources/lang/en/templates.json#L33-L38) and choose [Use this template](../inertia/pages/templates.vue#L249-L263). That [opens all eight pages in the editor](../tests/browser/fanzines.spec.ts#L1364-L1379).

**Returning with work.** Signed-in creators can follow [My fanzines](../inertia/components/site_header.vue#L97-L105) to [a saved cover or title](../inertia/pages/zines/index.vue#L505-L531). Someone with a file goes through the editor to [Open .fanzine](../resources/lang/en/editor.json#L51-L60). [Opening a file keeps it in the tab](adr/0004-save-to-cloud-or-editable-file.md#L3-L5). During the [30-day recovery window](../app/fanzine/browser_draft_deadline.ts#L8-L18), even a newcomer can see the [browser draft deadline](../inertia/pages/home.vue#L350-L355). The [server supplies the date by route](../app/middleware/inertia_middleware.ts#L70-L74). The [editor checks for an actual draft](../inertia/components/zine/browser_draft_recovery.vue#L23-L39).

<details>
<summary>Reproduce the session counts in PostHog</summary>

Use the SQL editor with the project’s test-account filter enabled through `{filters}` and no other global filters. Group by session, require a homepage view and allow events through noon UTC on 20 December for visits spanning midnight. The sample and editor counts can overlap. Counts are specific to this review.

```sql
SELECT device, count() AS entries, countIf(opened_at >= home_at) AS opens,
  countIf(edited_at >= opened_at AND opened_at >= home_at) AS edits,
  countIf(sample_at >= home_at) AS samples,
  countIf(sample_at >= home_at AND opened_at >= home_at) AS both
FROM (
  SELECT $session_id AS sid,
    argMinIf(properties.$device_type, timestamp, event = '$pageview') AS device,
    minIf(timestamp, event = '$pageview' AND properties.$pathname IN ('/', '/en', '/fr', '/pt-br')) AS home_at,
    minIf(timestamp, event = 'zine_editor_opened') AS opened_at,
    minIf(timestamp, event = 'zine_first_edit') AS edited_at,
    minIf(timestamp, event = 'zine_pdf_export_started' AND properties.surface = 'home_page') AS sample_at
  FROM events
  WHERE {filters} AND properties.$host = 'fanzines.app' AND session.$entry_hostname = 'fanzines.app'
    AND session.$entry_pathname IN ('/', '/en', '/fr', '/pt-br')
    AND timestamp >= toDateTime('2026-12-13 00:00:00', 'UTC')
    AND timestamp < toDateTime('2026-12-20 12:00:00', 'UTC')
    AND session.$start_timestamp >= toDateTime('2026-12-13 00:00:00', 'UTC')
    AND session.$start_timestamp < toDateTime('2026-12-20 00:00:00', 'UTC')
    AND event IN ('$pageview', 'zine_editor_opened', 'zine_first_edit', 'zine_pdf_export_started')
  GROUP BY sid
  HAVING home_at > toDateTime(0)
)
GROUP BY device
ORDER BY entries DESC
```

</details>

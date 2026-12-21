# Is 1 GB too much for Fanzines Pro?

18 December 2026 · Decision recorded in [editor saving](editor-saving-research.md#one-image-storage-allowance) · USD unless specified

**Decision — keep 1 GB for both Pro Annual and Pro Lifetime at the current prices.** Filling the entire allowance costs about **$0.24 per year** in image storage at the announced 2027 rate. Halving it saves at most **$0.12 per full account per year** and saves nothing for an account that would stay under 512 MiB anyway. Keeping 1 GB also honors the [allowance already offered to Lifetime buyers](../resources/lang/en/pro.json#L13-L19).

The tightest case is a creator who pays the lowest annual price once, fills the allowance and cancels. [Existing projects stay editable and public links stay online](../resources/lang/en/pro.json#L66-L69), so storage costs can continue long after payments stop. This model measures storage affordability. It cannot establish profit or whether a smaller allowance would affect purchases.

## What one payment covers

These scenarios use the [live Fanzines prices](https://fanzines.app/pricing.md) and [Polar Starter fees](https://polar.sh/docs/merchant-of-record/fees) for a card issued outside the US. The comparison holds tax at zero to isolate the price difference. The payment appendix below shows other tax and fee assumptions. The estimates exclude payout fees, support, infrastructure beyond R2 and any cost of capital.

| Purchase                                                |  Price | After transaction fees | Image storage during period | Share of proceeds |
| ------------------------------------------------------- | -----: | ---------------------: | --------------------------: | ----------------: |
| Regional Annual, one paid year                          |  $3.99 |                  $3.23 |                       $0.24 |              7.4% |
| Default Annual, one paid year                           |  $9.99 |                  $8.84 |                       $0.24 |              2.7% |
| Regional Lifetime, ten years                            | $11.99 |                 $10.71 |                       $2.38 |             22.3% |
| Default Lifetime, ten years                             | $29.99 |                 $27.54 |                       $2.38 |              8.7% |
| Regional Annual, one payment and ten years of retention |  $3.99 |                  $3.23 |                       $2.38 |             73.8% |
| Default Annual, one payment and ten years of retention  |  $9.99 |                  $8.84 |                       $2.38 |             27.0% |

Ten years is a stress test. There is no assumed expiration. At a constant full allowance, a single regional Annual payment covers about **13.6 years** of image storage alone, versus **44.9 years** for regional Lifetime. If the $3.99 price includes an illustrative 25% tax, proceeds fall to $2.43 and only **$0.05** remains after ten years of image storage.

Usage matters as much as the limit. Ten years at 256 MiB costs about $0.60 under either allowance. A creator who would otherwise fill 1 GB costs $2.38 over that period, or $1.19 if limited to 512 MiB. An annual renewal brings another payment while the storage allowance stays the same.

## How storage was priced

Fanzines [serves images from Cloudflare R2](../README.md#L378-L384). The [Pro cap](../app/values/zine_limits.ts#L7-L14) is 1,073,741,824 bytes, advertised as 1 GB. This is 1 GiB or 1.07374 [decimal GB](https://developers.cloudflare.com/r2/platform/limits/). R2 Standard currently lists $0.015 per GB-month for existing pay-as-you-go users. Cloudflare’s [announced increase to $0.0185](https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/) starts January 1, 2027 for new subscriptions and March 15, 2027 for existing ones. Contract terms can differ.

Use the higher rate for every modeled month. Full-year storage costs 1.073741824 × $0.0185 × 12 = **$0.23837**. At the old rate the same calculation gives $0.19327. For every 1,000 full Pro allowances the new rate implies about $238 a year. A full [Free allowance of 50 MiB](../app/values/zine_limits.ts#L7-L10) costs $0.01164 a year, so 100 full free accounts cost about $1.16 a year.

[Cloudflare bills](https://developers.cloudflare.com/r2/pricing/) from daily peak storage averaged over a billing period. It rounds aggregate billable units up and includes 10 GB-months, one million Class A operations and ten million Class B operations per month on Standard. The model uses marginal costs at scale, before those shared allowances and aggregate rounding. Actual invoices depend on total account usage. Direct R2 egress is free.

**Operations can matter more than capacity.** At $4.50 per million Class A requests and $0.36 per million Class B requests, an illustrative 1,000 writes and 10,000 reads a month add $0.0972 a year. That puts ten years at full storage and sustained activity at **$3.36**, above the $3.23 from one regional Annual payment. A million reads per month alone would cost $4.32 per year at marginal rates. Cutting image capacity would not cap those reads.

## Regional price check

The [public price list](https://fanzines.app/pricing.md) matched the [repository catalog](../resources/pricing/pro.json) on December 18. The [checkout](../app/pricing/pro_pricing.ts#L49-L66) uses minor units. These conversions use [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) for December 17, 2026 and [Colombia’s official TRM](https://www.datos.gov.co/resource/32sa-8pi3.json?vigenciadesde=2026-12-17T00:00:00.000) for the same date. One euro bought 1.0711 USD, 6.1274 BRL, 21.2684 MXN, 98.8640 INR or 0.83848 GBP. One USD bought 3,476.11 COP. [Actual settlement](https://polar.sh/docs/features/finance/payouts) depends on the transaction date.

| Market                  |     Annual |   Lifetime | Annual USD equivalent | Lifetime USD equivalent |
| ----------------------- | ---------: | ---------: | --------------------: | ----------------------: |
| 15 regional USD markets |      $3.99 |     $11.99 |                 $3.99 |                  $11.99 |
| India                   |    INR 399 |  INR 1,199 |                 $4.32 |                  $12.99 |
| Brazil                  |  BRL 24.90 |  BRL 74.90 |                 $4.35 |                  $13.09 |
| Mexico                  |     MXN 99 |    MXN 299 |                 $4.99 |                  $15.06 |
| Colombia                | COP 19,900 | COP 59,900 |                 $5.72 |                  $17.23 |
| Default                 |      $9.99 |     $29.99 |                 $9.99 |                  $29.99 |
| EUR markets             |   EUR 9.99 |  EUR 29.99 |                $10.70 |                  $32.12 |
| United Kingdom          |   GBP 8.99 |  GBP 24.99 |                $11.48 |                  $31.92 |

## What could change the decision

- **Retention after cancellation.** Check actual bytes retained at renewal and after lapse by original price, alongside transaction proceeds. For the lowest Annual tier, ten full years use nearly three quarters of one payment before tax. Revisit the regional annual price for future sales if long-lived, near-full lapsed accounts are common.
- **Storage outside the allowance.** [Each fanzine owns its images](adr/0002-image-storage-per-cloud-fanzine.md). Duplicating full projects can therefore bring creators to the cap sooner. The [image meter](../app/models/zine_asset.ts) excludes [generated covers](../app/controllers/zines_controller.ts), [publication previews](../app/services/zine_publishing_service.ts#L98-L116) and the database. Compare total bytes to metered images after removing the fanzine count limit, particularly for many text-only projects. Keep backups, database hosting and support in a separate cost budget.
- **Evidence limits.** The 30-day check ending December 17 UTC returned only five days of [R2 storage observations](https://developers.cloudflare.com/r2/platform/metrics-analytics/) and six days of [new upload events](../app/controllers/zine_assets_controller.ts#L75-L88) for the production hostname. These aggregate signals cannot tell us typical paid usage, age of stored images or renewal rates. Recheck retained image bytes, storage outside the allowance and operations by cohort after the change. Upload volume alone overstates retained bytes after deletions and misses reused images under the old rules.

## Release assessment for uncapped libraries

On December 19, a local Chromium run saved an eight-page fanzine with one text element (“For our readers”) and published it through Share. The editable JSON took 1,225 bytes and the generated cover 2,832 bytes. Publishing retained another 1,225 bytes of JSON, a 2,832-byte cover and a 60,952-byte social preview. The image meter stayed at zero by design.

| Retained state | JSON and previews per fanzine | 10,000 similar fanzines |
| --- | ---: | ---: |
| Private only | 4,057 bytes | 38.7 MiB |
| Editable and published | 69,066 bytes | 658.7 MiB |

This is a synthetic example. Fonts, cover detail, language and text density change the result. It excludes SQLite row and index overhead, backups, temporary files and object operations. A stress budget using the [2 MiB input limits](../app/values/zine_limits.ts) for each document, cover and social preview comes to 4 MiB private or 10 MiB published per fanzine, roughly 98 GiB for 10,000 published fanzines. Normalization can change the stored JSON size. [Write throttles](../start/limiter.ts) slow bursts but do not bound retained bytes. Repeated duplication of a text-only fanzine can grow both SQLite and cover storage indefinitely.

Before rollout, baseline the following on a read-only database snapshot and matching object inventory. Repeat weekly for the first month and monthly thereafter.

- Sum UTF-8 bytes with `length(CAST(document AS BLOB))` separately for `zines` and non-null `zine_publications` documents, including retained private versions. Record database and backup size, library counts and the largest per-account changes. Watch library response time because storage accounting spans every page.
- Sum object counts and bytes under `zine-covers/` and `zine-published/`, separating covers and social previews. For new previews, compare the inventory with the stored `cover_bytes` and `og_image_bytes` after metadata removal. A key with no recorded size needs an inventory lookup. These sizes never count toward an account limit. Compare live keys with the inventory and deletion queue to distinguish growth from delayed cleanup. Review write volume, projected disk headroom and backup duration alongside image costs. Investigate sustained growth in unreferenced objects or concentrated creation before changing allowances.

### Retention after Annual cancellation

1. Group paid Annual subscriptions by the actual order amount and currency in Polar, linked by subscription ID. Keep the $3.99 regional group separate from $9.99 USD and break out INR, BRL, MXN and COP. Use the original sale market where recorded. Keep missing prices or markets separate. The [entitlement](../app/models/user_entitlement.ts) alone cannot reconstruct purchase prices or prior subscriptions.
2. Take a baseline when renewal is canceled and again at the actual end of paid access. Follow the lapse cohort after 30, 90, 180 and 365 days, then annually. Separate renewals, resumed subscriptions, Lifetime conversions and refunds. Count closed accounts as zero retained bytes when deletion is confirmed. Report unavailable measurements separately.
3. On each snapshot, use [the library’s accounting](../app/models/zine_asset.ts) per owner. Report active image bytes, pending bytes separately, the share still above 50 MB and bytes over that allowance. For storage attributable to the original cohort, follow the files retained at lapse separately from later uploads. Reconcile physical bytes with R2 inventory, including legacy originals and files awaiting cleanup.
4. Keep joins inside the restricted reporting environment. Report only grouped account counts, total, median and 95th percentile bytes, byte-months and storage plus operation costs against net proceeds. Review the lowest-price groups first if costs approach proceeds. This is a measurement plan. No production data was sampled for this assessment.

## Payment assumptions

Count [Pro Annual once per paid year and Pro Lifetime once in total](../resources/lang/en/pro.json#L30-L44). The [checkout catalog](../resources/pricing/pro.json#L1-L25) gives regional and default USD prices in [cents](../README.md#regional-pro-pricing). These estimates assume Polar Starter with no fee credits. Fanzines’ actual Polar plan and tax settings are unverified.

### Proceeds before payout

Subtract [tax remitted by Polar and transaction fees](https://polar.sh/docs/concepts/money-flow) from the buyer’s total. [Polar charges its percentages on that total, including tax](https://polar.sh/docs/merchant-of-record/fees). The table shows net proceeds under four scenarios. The 25% rate is illustrative, taken from [Polar’s example](https://polar.sh/docs/merchant-of-record/fees#example).

| Fanzines Pro      |  Price | US card, no tax | Non-US card, no tax | Non-US, 25% included | Non-US, 25% added |
| ----------------- | -----: | --------------: | ------------------: | -------------------: | ----------------: |
| Regional Annual   |  $3.99 |           $3.29 |               $3.23 |                $2.43 |             $3.17 |
| Regional Lifetime | $11.99 |          $10.89 |              $10.71 |                $8.31 |            $10.52 |
| Default Annual    |  $9.99 |           $8.99 |               $8.84 |                $6.84 |             $8.68 |
| Default Lifetime  | $29.99 |          $27.99 |              $27.54 |               $21.54 |            $27.06 |

For **$3.99 with 25% included**, tax is $3.99 × 25/125 ≈ $0.80. Subtract $0.70 (5% plus $0.50) and $0.06 (1.5%) as well, leaving **$2.43**. With tax added, the buyer pays $4.99 and fees rise to $0.82. The model rounds tax to cents and follows Polar’s [separate fee calculations](https://github.com/polarsource/polar/blob/c9ebec080d646d98df8708f5409de511fd7c2cec/server/polar/transaction/service/platform_fee.py#L185-L225), rounding [base and subscription](https://github.com/polarsource/polar/blob/c9ebec080d646d98df8708f5409de511fd7c2cec/server/polar/models/account.py#L124-L134) and [international fees](https://github.com/polarsource/polar/blob/c9ebec080d646d98df8708f5409de511fd7c2cec/server/polar/transaction/fees/stripe/__init__.py#L37-L42) individually to the nearest cent, [half up](https://github.com/polarsource/polar/blob/c9ebec080d646d98df8708f5409de511fd7c2cec/server/polar/kit/math.py#L26-L36).

The [checkout request](../app/services/polar_gateway_service.ts#L14-L35) sends a fixed amount and currency without a tax override. [Polar’s location-based default](https://polar.sh/docs/features/tax-inclusive-pricing) adds tax for US, Canadian and Indian billing addresses and includes it elsewhere. Organization and per-currency settings can override this.

### Other payment costs

[Polar’s fee schedule](https://polar.sh/docs/merchant-of-record/fees) adds 1.5% for cards issued outside the US, including through Link. Only Early Member adds 0.5% on subscriptions. Organizations created before May 27, 2026 retain that rate until upgrading. Allocate any monthly charge across sales.

| Polar plan   | Monthly | Per payment before extras |
| ------------ | ------: | ------------------------: |
| Starter      |      $0 |                5% + $0.50 |
| Pro          |     $20 |              3.8% + $0.40 |
| Growth       |    $100 |              3.6% + $0.35 |
| Scale        |    $400 |              3.4% + $0.30 |
| Early Member |      $0 |                4% + $0.40 |

Budget [payout fees](https://polar.sh/docs/features/finance/payouts#payout-fees) per withdrawal. Allow 0.25% + $0.25, a country-dependent 0–1.25% cross-border fee and $2 if there was no payout in the previous 30 days. Model [refunds and disputes](https://polar.sh/docs/merchant-of-record/fees#refunds) separately. Polar keeps the original transaction fees on refunds and charges $15 per dispute regardless of outcome.

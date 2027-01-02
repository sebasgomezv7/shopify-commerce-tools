# Shopify commerce tools

[![Portfolio checks](https://github.com/sebasgomezv7/shopify-commerce-tools/actions/workflows/checks.yml/badge.svg)](https://github.com/sebasgomezv7/shopify-commerce-tools/actions/workflows/checks.yml)

**[Run the Shopify API demo](https://sebasgomezv7.github.io/shopify-commerce-tools/storefront.html) · [Test restock alerts](https://sebasgomezv7.github.io/shopify-commerce-tools/restock-lab.html) · [Try the seven offline demos](https://sebasgomezv7.github.io/shopify-commerce-tools/) · [LinkedIn](https://www.linkedin.com/in/sebasgomezv7/) · [Download the offline version](https://github.com/sebasgomezv7/shopify-commerce-tools/archive/refs/heads/main.zip)**

I’m Sebastián Gómez Velásquez. I run Zenzo Perfumes in Medellín, Colombia. One problem I kept coming back to was how to recommend a cheaper fragrance when the original bottle ships free.

[![A bottle listed for COP 240,000 comes to COP 255,000 after shipping and exceeds the original budget](storefront-preview.jpg)](https://sebasgomezv7.github.io/shopify-commerce-tools/#cart)

**Try this in 30 seconds.** [Open the cart](https://sebasgomezv7.github.io/shopify-commerce-tools/#cart) and set shipping to COP 10,000. Cielo now fits the budget. Raise the fee by COP 1,000 and the recommendation disappears. The price on the product page never changed.

## Live integration with a development catalog

[Open the price check](https://sebasgomezv7.github.io/shopify-commerce-tools/storefront.html) and choose **Load sample catalog**. The browser sends one fixed, read-only GraphQL query to Shopify’s [mock.shop](https://shopify.dev/docs/storefronts/headless/mock-shop) service. Choose a fragrance to compare available USD sizes. It never sends your selections or connects to Zenzo. The API call is real and the catalog is fictional.

A listing can show the same price for 10 mL and 50 mL. The tool compares prices per milliliter and flags the listing for a merchant to verify. The larger bottle's apparent saving could come from a variant mapping issue.

The [adapter and CLI](storefront.js) reject other currencies, unsupported sizes and unusable prices. They compare whole cents before rounding, label truncated responses and limit the request to 30 products and 12 variants each. The [browser view](shelf-view.js) clears previous prices on a failed refresh. The [contract tests](storefront-api.test.js) use fixtures so an external outage cannot break CI.

To run the live read from a terminal with Node.js 24, use `node storefront.js`. It prints counts without storing the catalog. The [Storefront products query](https://shopify.dev/docs/api/storefront/2026-10/queries/products) was checked against the 2026-10 schema.

## One request, one stock alert

[Open the offline lab](https://sebasgomezv7.github.io/shopify-commerce-tools/restock-lab.html). Process the first update twice. Next, change the event ID to E02 and its sequence to 2. The same request has already been fulfilled even though the event is new. Reset to test the other variant or a shopper who has opted out.

The [single-file demo](restock-lab.html) runs 15 checks and keeps its queue in memory. Nothing is sent. A real worker would verify inventory and permission again before delivery, store each alert with a unique key for the request and variant, and track retries separately from delivery.

The SQL section below the simulator counts unique buyers among everyone assigned to a group. Run `python3 -m unittest test_buyers` to exercise that exact query in SQLite. The fictional data includes a duplicate, a repeat buyer and an unassigned shopper.

## Measuring the storefront

[Try the interactive comparison](https://sebasgomezv7.github.io/shopify-commerce-tools/measurement.html). Change purchases in period B from 5 to 2. More sessions end in a purchase, yet the conversion rate drops from 0.83% to 0.67%. The change is −0.17 percentage points because the calculator subtracts the rates before rounding. All example counts are fictional.

[The Python script](funnel.py) reads a single ShopifyQL aggregate row with a previous-period comparison. Compare equal date windows using the same time zone and traffic filters. It reports the share of sessions with each event independently. A purchase can bypass the cart. Run this example from the repository root.

```sh
python3 funnel.py <<'JSON'
{
  "sessions": 300,
  "sessions_with_cart_additions": 30,
  "sessions_that_completed_checkout": 5,
  "comparison_sessions__previous_period": 120,
  "comparison_sessions_with_cart_additions__previous_period": 8,
  "comparison_sessions_that_completed_checkout__previous_period": 1
}
JSON
```

The [browser calculator](measurement.js) works offline and uses integer fractions. The [Python tests](test_funnel.py) check the same example using decimal arithmetic. Both reject missing, impossible or zero-denominator inputs. Keep exports outside the repository and feed only aggregate counts to the script.

## Explore the work

These seven examples run on synthetic data without sign-in or a store connection. The separate API demonstration only makes a network request after a click.

| Example | Decision | Implementation |
| --- | --- | --- |
| [Cart](https://sebasgomezv7.github.io/shopify-commerce-tools/#cart) | Which fragrances fit the budget after shipping? | [Ranking](recommendations.js) · [Shopify Liquid](delivery-progress.liquid) |
| [Search](https://sebasgomezv7.github.io/shopify-commerce-tools/#search) | Can a typed size safely become a variant filter? | [Query parser and async checks](search.js) |
| [Sourcing](https://sebasgomezv7.github.io/shopify-commerce-tools/#sourcing) | Which sealed quote survives a promotion? | [Python comparison](sourcing.py) · [Synthetic quotes](quotes.csv) |
| [AI assistant](https://sebasgomezv7.github.io/shopify-commerce-tools/#assistant) | Should a draft include a discount or go to support? | [Spanish intent classifier and pricing rules](assistant.js) |
| [SEO migration](https://sebasgomezv7.github.io/shopify-commerce-tools/#seo) | Which legacy URLs loop, break or take multiple hops? | [Redirect graph](operations.js) |
| [Content](https://sebasgomezv7.github.io/shopify-commerce-tools/#content) | Which approved clips can fill two slots without duplication? | [Scheduling logic](operations.js) |
| [Analytics](https://sebasgomezv7.github.io/shopify-commerce-tools/#analytics) | Which sales channel contributes more after product costs and ads? | [Weighted metrics](operations.js) |

## How I made the decisions

### Protect the shopper’s budget

The cart excludes unavailable items, testers, duplicates and the current basket. It checks the price before and after delivery, then ranks matches by notes, fragrance family, audience and favorites. This demo compares one bottle at a time. A checkout integration would need the full basket, currency, shipping destination and discounts.

Search handles Spanish accents and sizes like `Ámbar Norte100ml`. It keeps the original query for kits and unconfirmed sizes. A late response cannot overwrite a more recent search. The browser uses a [small catalog](demo.js). A Shopify adapter would need to confirm both the selected filter and a populated product grid.

### Make a purchasing decision auditable

For ALBA-100, the COP 99,000 quote is for the wrong size. The cheapest comparable supplier wins by COP 14,000. For LAGO-050, a 10% discount changes gross margin from 7.6% to −2.6%. The Python report keeps rejection reasons and the exact peso difference so that a small loss is still visible after rounding. Freight, fees and taxes are excluded.

Edition, volume and packaging are verified input flags. The example groups suppliers by case-insensitive names. A production feed should have stable supplier IDs.

### Put limits on automated replies

The shopping assistant trains a multinomial naive Bayes model on 26 synthetic Spanish messages. A rules layer sends billing complaints, negative messages and ambiguous requests to human review. A verified eligibility flag is required before the pricing function can offer a discount. Replies use templates.

**13 of 14 development examples matched their expected route.** One message about a carrier missing a delivery contained no recognized terms. It went to review. The [demo](https://sebasgomezv7.github.io/shopify-commerce-tools/#assistant) includes that miss. This small, hand-written set checks behavior during development. It cannot estimate performance on customer traffic.

### Keep operations reversible

The SEO example checks a map of exact local paths offline. It never crawls a live site. The content planner checks approval, captions, duplicate asset IDs and Bogotá time slots without publishing anything. Analytics aggregates orders, sessions, spend and revenue before calculating ratios. In the sample, Social generates more orders and a negative contribution after ad spend.

## Run locally

Open `index.html` after extracting the ZIP. No build is needed. For development, use Node.js 24 with npm, Python 3.9+ and Ruby with the Liquid gem.

```sh
npm ci --ignore-scripts
npm test
python3 -m unittest -v
python3 sourcing.py quotes.csv --discount 10
gem install liquid -v 5.14.1
ruby test_liquid.rb
```

The [checks workflow](.github/workflows/checks.yml) runs the [storefront tests](storefront.test.js), [operations and model tests](operations.test.js), [interface tests](interface.test.js), [Python tests](test_sourcing.py) and [Liquid rendering checks](test_liquid.rb). The interface tests exercise the offline DOM using jsdom. The budget and pricing suites include 1,736 shipping combinations and 800 discount cases.

### Shopify theme example

Copy [the snippet](delivery-progress.liquid) into a development theme’s snippets directory. For a COP-only offer, pass the threshold in the same currency subunits as the cart subtotal. Use a merchant-controlled threshold and refresh the section after cart changes.

```liquid
{% render 'delivery-progress',
  subtotal: cart.total_price,
  threshold: settings.free_shipping_threshold_subunits,
  currency: cart.currency.iso_code,
  offer_currency: 'COP'
%}
```

The test harness substitutes a formatting filter for Shopify’s money filter. This is a standalone rendering test. Store-specific shipping configuration, translations and checkout behavior need separate validation.

## Project background

I defined the customer problems, store policies and edge cases through my work at Zenzo. I used AI coding tools to implement, test and document these standalone adaptations. This repository contains an independent demonstration of those decisions. It does not include a production theme, customer conversations, commercial supplier files or measured store results.

**Data boundary.** Keep real quotes outside the repository. Both `quotes.csv` and `scenarios.js` are public. Run `python3 build_scenarios.py` only with the included fictional fixture to refresh the browser examples. The CLI accepts a separate local CSV path for offline work.

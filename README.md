# Shopify commerce tools

**Sebastián Gómez Velásquez · Medellín, Colombia**

JavaScript · Python · E-commerce operations

I run Zenzo Perfumes, a fragrance store on Shopify. One problem I ran into was that a cheaper bottle could cost more by the time it reached the customer. Shipping changed the answer. That became one of three storefront and purchasing decisions I wanted to make easier to check.

**[Try the interactive demo](https://sebasgomezv7.github.io/shopify-commerce-tools/)** · [View the test cases](storefront.test.js) · [Run a quote comparison](sourcing.py)

**[Download for offline use](https://github.com/sebasgomezv7/shopify-commerce-tools/archive/refs/heads/main.zip)** · Unzip the folder and open [index.html](index.html) in a browser. All products and quotes in the demo are fictional. All amounts are in Colombian pesos.

## Three things to try

| Try this | What happens | Code |
| --- | --- | --- |
| Search for `Ámbar Norte 100ml`, then `Lago 75 ml` | The first query gets a size filter. The second stays intact because the catalog only has Lago in 50 ml. | [Search](search.js) |
| In Cart, lower shipping from 15,000 to 10,000 | Cielo joins the results when its delivered price drops to the shopper’s 250,000 budget. | [Recommendations](recommendations.js) |
| In Sourcing, switch the discount from 0% to 10% | The gross margin for LAGO-050 drops from 7.6% to −2.6%. CEDRO-075 still needs a manual check. | [Quote comparison](sourcing.py) |

## How the decisions work

**Search.** The parser recognizes a trailing bottle size and builds a Shopify search path with the Spanish option name `tamaño`. A catalog check has to confirm both the filter and a populated result. Kits, unsupported sizes and failed requests keep the original search. If a shopper types again, a slower response cannot overwrite the newer result. The [demo](demo.js) uses a small in-memory catalog in place of a store request.

**Cart.** Each cart item sets a budget for a possible replacement. Sold-out products, testers and items already in the basket are skipped. Remaining products must fit both the sticker price and the delivered budget. Fragrance family, shared notes and saved items affect ranking. This estimates a single bottle shipped alone. A full checkout would need the whole basket and the destination.

**Sourcing.** The [sample CSV](quotes.csv) records whether each quote matches the expected edition, volume and packaging. These are inputs a buyer verifies. For ALBA-100, the lowest quote is for the wrong size. Excluding it leaves Studio B at 154,000, which beats the next eligible supplier by 14,000. The report also lists rejected quotes and calculates gross margin after a discount. It excludes delivery, transaction fees and taxes.

## Run the checks

Use Node.js 20+ and Python 3.9+ from the repository root. Both suites use the standard library.

```sh
node --test storefront.test.js
python3 -m unittest -v
python3 sourcing.py quotes.csv --discount 10
```

The last command prints a JSON report. After editing the sample quotes, run `python3 build_scenarios.py` to refresh the three discount scenarios in the browser. A test checks that the saved results agree with Python.

## Project background

I defined the storefront behavior, purchasing rules and edge cases through my work on Zenzo. I used AI coding tools for implementation and testing. These standalone versions reproduce the decisions with synthetic data. The production theme, customer records and supplier files stay private.

# SQLite shop example

Run the CLI against a local shop database with 120 customers, 20 products, 600 orders and 20 sessions. The [seed script](seed.mjs) generates the same data on each machine and leaves an existing `shop.db` untouched.

## Run it

From the repository root with Node.js 22.16 or newer, run

```sh
npm install
npm run example
```

Open [127.0.0.1:8019](http://127.0.0.1:8019). Press Ctrl+C to stop. The example uses its own port so you can keep another explorer running on 8018.

## Things to try

- Open **Schema diagram** and hover over `orders.customerId` to trace its link to `customers.id`. Click a table heading to see its schema.
- Open **orders**, filter by `{ status: "shipped" }` and sort by `{ id: -1 }`. There are 172 matches. Select a row to see every column.
- Open an order and click the underlined `customerId` value to open that customer. Use Back to return and try `productId`.
- Switch to **Schema** to see the index on `status` and `placedAt`.
- Open **products** to inspect 64-bit barcodes without losing digits.
- Open **customers** to see masked password hashes. The example excludes **sessions** and hides views while those restrictions are active.

To explore the **sales** view and all the sample tables, use the CLI without visibility options.

```sh
npm run example:db
npm run build
npx @sqlite-explorer/cli --path examples/shop/shop.db --port 0
```

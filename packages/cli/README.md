# @sqlite-explorer/cli

Browse an existing SQLite file read-only in your browser. Requires Node.js 22.16 or newer.

```sh
npx @sqlite-explorer/cli --path ./shop.db
npx @sqlite-explorer/cli --path "./data/my shop.sqlite" --port 0
npx @sqlite-explorer/cli --path shop.db --include orders,customers --redact passwordHash,token
SQLITE_FILE=shop.db npx @sqlite-explorer/cli --exclude sessions
```

Open the printed URL. Press Ctrl+C to stop.

## Options

| Option | Behavior |
| --- | --- |
| `--path` | Path to an existing SQLite file. Defaults to `SQLITE_FILE`. |
| `-p`, `--port` | Defaults to 8018. Use 0 for a free port. |
| `-H`, `--host` | Defaults to 127.0.0.1. There is no authentication. Anyone who can reach the server can read visible data. |
| `--include` | Show only the named tables. |
| `--exclude` | Hide named tables, even if included. |
| `--redact` | Mask matching columns across all tables and prevent filtering or sorting on them. |
| `-h`, `--help` / `-v`, `--version` | Print help or the version. |

Repeat list options or separate names with commas. Table names are case-sensitive. Column masking ignores case. Any visibility option hides views and virtual tables because they can expose data under aliases. Redaction also masks generated columns. Masking cannot detect copies of sensitive data in other columns.

## Browse

Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to search table, view and column names. Try `customerId` or `orders.customerId`. Select a table to browse its rows or a column to highlight it in **Schema**.

- In table view, use ↑ and ↓ to move between rows, including across pages. Enter opens the focused row. The drawer follows as you move. Escape closes it.
- Use Home and End for the first and last rows on the current page, or Page Up and Page Down to move by a page.
- Enter `{ status: "paid", deleted_at: null }` in **Filter**. Each column must match. Use null for SQL NULL and quote large integers to preserve precision.
- Click column headers to cycle through ascending, descending and unsorted results. For multiple columns enter `{ placedAt: -1, id: 1 }` in **Sort**.
- Click an underlined foreign key value to open the referenced row. The target filter includes every key component in the URL. Hidden tables, masked key columns and null keys have no links.
- Open a row to copy its JSON or link. Escape closes the drawer. Links include the query and row position, so results can shift when data changes.
- Integers beyond JavaScript’s safe range appear as decimal strings. BLOBs use a `$blob` object containing base64.

Pages contain up to 100 rows. Counts and queries run synchronously, so large tables and complex views can take time.

## Storage

The explorer measures SQLite pages in the background using `dbstat`. **Data** is the record payload, including record headers. **Table pages** include this payload, internal structures and unused space. **Total size** adds index pages. The database total includes reusable free pages and metadata and excludes separate WAL and journal files.

Only visible regular tables are listed. Storage outside those tables is grouped under **Other**. Views do not store their own rows. Use the refresh button to measure changes made by another application.

## License

MIT © Anoop M D

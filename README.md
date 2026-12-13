<p align="center">
  <img src="packages/ui/src/assets/feather.svg" width="96" height="96" alt="" />
</p>

<h1 align="center">SQLite Explorer</h1>

<p align="center">View SQLite tables and rows in your browser.</p>

<p align="center">
  <img src="docs/sqlite-explorer.png" width="780" alt="SQLite Explorer showing shipped orders sorted by ID with one row open beside the results" />
</p>

SQLite Explorer lists the tables and views in a database, lets you filter, sort and page through their rows, and opens any row in full. Open **Schema diagram** in the sidebar to see how tables connect. Select a table to focus on its neighbors, or click a table heading to inspect its columns and indexes. The explorer opens the file read-only.

## Usage

With Node.js 22.16 or newer, pass the path to an existing SQLite file and open the address printed in your terminal.

```sh
npx @sqlite-explorer/cli --path ./shop.db
```

```
  Database   /path/to/shop.db
  Open       http://127.0.0.1:8018
```

Press Ctrl+C to stop. Quote paths that contain spaces.

Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to search table, view and column names. Try `customerId` or `orders.customerId`. Select a table to browse its rows or a column to highlight it in **Schema**.

Follow a foreign key by selecting its underlined value in the grid, JSON view or row drawer. The referenced row opens in its own table. Use your browser’s Back button to return to the original selection.

Open **Storage** to see which tables and indexes use the most space. Each table header shows the size of its row data and the total space allocated to the table and its indexes. Use **Show bytes** for exact numbers or refresh to measure again.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `--path` | `SQLITE_FILE` environment variable | Path to an existing SQLite database |
| `-p`, `--port` | `8018` | Port to serve on. Use `0` for a free port. |
| `-H`, `--host` | `127.0.0.1` | Address to listen on |
| `--redact` | | Column names to mask, comma-separated |
| `--exclude` | | Tables to hide, comma-separated |
| `--include` | | Show only these tables, comma-separated |
| `-h`, `--help` | | Show help |
| `-v`, `--version` | | Show the version |

Keep the default host for local use. Anyone who can reach the server can read the visible data. See the [CLI guide](packages/cli/README.md) for masking rules and query examples.

## Development

The npm workspaces separate the [browser UI](packages/ui), [SQLite queries and HTTP handler](packages/core), and [CLI](packages/cli).

```sh
npm ci
npm run build
npm test
npm run typecheck
npm run example    # seed and open the shop database on port 8019
npm run dev:ui     # start the UI dev server with the CLI running on port 8018
```

See the [shop example](examples/shop) for sample queries and database setup.

To rehearse a release, run `npm run release -- 0.1.0 --dry-run`. To publish, sign in to npm with publish access to `@sqlite-explorer` and run `npm run release`. The script asks for a version and confirmation, then builds, tests and publishes the UI, core and CLI in order.

## Credits

The feather is the [OpenMoji feather emoji](https://github.com/hfg-gmuend/openmoji/blob/master/color/svg/1FAB6.svg), used unmodified under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## License

[MIT](LICENSE) © Anoop M D

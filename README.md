# Pautio

Visual feedback for WordPress and Astro sites. Clients click the part of the page they want to change and leave a comment, without an account or a browser extension. You resolve each comment in your own dashboard.

Free and open source, with every feature included. [Website](https://pautio.com/en/) · [En español](https://pautio.com/)

## WordPress

Requires WordPress 6.5 and PHP 8.0 or later.

1. Download the WordPress ZIP from the [latest release](https://github.com/DiamonDesign/pautio/releases/latest).
2. In WordPress, go to Plugins → Add New Plugin → Upload Plugin, then install and activate it.
3. Open a review round and invite your client.

Comments stay in your site's database.

## Astro

You run the Pautio server yourself. It needs Node 24.12 or later and stores reviews in SQLite.

```sh
git clone https://github.com/DiamonDesign/pautio.git
cd pautio
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4320 and choose your own username and password (at least 12 characters) before you put the dashboard online. The [Astro guide](https://pautio.com/en/astro/) covers HTTPS, the integration and inviting clients.

The dashboard has one administrator per installation. Reviewers use invitation links. No hosted account, activation server or shared credentials are required.

### Updating a self-hosted dashboard

Stop the server and back up the entire `.local/` directory, including SQLite sidecar files. Keep this directory in place when updating the source. Run `npm ci`, `npm run build` and `npm start` again. On the first sign-in after upgrading a password-only installation, choose a username and enter your **existing** password. The dashboard saves the username once the password is verified. Usernames are case-insensitive.

For a new installation, finish setup on loopback before configuring your HTTPS reverse proxy. Set `PAUTIO_ORIGIN` to the public HTTPS origin when starting the server behind that proxy. Run `npm run pack:astro` to build the integration locally. Install the resulting tarball in the Astro project and set the integration's `server` to your dashboard origin.

## Repository

| Path | Contents |
|---|---|
| `wordpress/pautio` | WordPress plugin |
| `packages/astro` | Astro integration |
| `packages/server`, `panel` | Self-hosted server and dashboard |
| `packages/widget`, `inspect` | Comment widget and shared Inspect source |
| `packages/mcp` | Local MCP server |

## Development

Browser tests need Google Chrome.

```sh
npm test
npm run test:parity
npm run test:browser
npm run test:inspect
```

After editing `inspect/`, run `npm run inspect:sync` to regenerate both widgets and the embed.

## Help and security

Report bugs in [Issues](https://github.com/DiamonDesign/pautio/issues). Report security problems privately to contact@pautio.com.

## License

GPL-2.0-or-later, see [LICENSE](LICENSE). The bundled Ubuntu and Unbounded fonts keep their own licenses, next to the font files. The Pautio name and logo are not covered by the GPL.

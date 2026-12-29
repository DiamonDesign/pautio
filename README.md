# Pautio

**Collect visual feedback directly on WordPress and Astro websites.** Send a review link to a client. They click a headline, image or button and leave a comment right there. You see the page, the selected element and the device they used, all in one inbox.

[Try the interactive demo](https://pautio.com/en/#demo) · [Install for WordPress](#wordpress) · [Set up Astro](#astro) · [Download releases](https://github.com/DiamonDesign/pautio/releases)

![A reviewer pins a comment to a heading and suggests shortening it to “A tidy build”.](docs/images/leave-a-comment.webp)

Pautio is free and open source. All features are included. You host the feedback yourself, with no subscription or license key. Reviewers only need a browser and their invitation link.

## How a review works

A **round** groups feedback on one version of a site. A designer might open a round for the first homepage draft, then start another after the client has checked the changes.

1. **Invite your client.** Open a round and create a personal review link for each reviewer. Send it privately.
2. **Leave a comment.** The reviewer opens the link, selects **Comment** or presses **C**, clicks the part of the page they want to discuss, writes a note and selects **Comment** to post it.
3. **Discuss the change.** A numbered pin marks the conversation. The reviewer can open the pin to follow replies or use **List** to find other comments.
4. **Finish the round.** Open the thread in your dashboard, make the change in your editor and mark the thread as resolved. Close the round when the review is complete.

For example, “Can we change this to *Book a visit*?” stays attached to the exact button the client clicked, even if the page has several calls to action.

> Anyone with a review link can use it as that reviewer. Reviewers in the same round can see shared comments. Revoke a link if it reaches the wrong person. If the site itself is password-protected, reviewers still need access to it.

## Choose your setup

| Your site | What to install | Where feedback lives |
| --- | --- | --- |
| [WordPress](#wordpress) | One plugin on the site | In the WordPress database, managed from WP Admin |
| [Astro](#astro) | An Astro integration and a self-hosted dashboard | In SQLite on your dashboard server, with a project for each site |

## WordPress

Requires WordPress 6.5 or later and PHP 8.0 or later.

1. Open the [latest release](https://github.com/DiamonDesign/pautio/releases/latest) and download the `pautio-<version>.zip` plugin under **Assets**. GitHub’s **Source code (zip)** contains the entire repository.
2. In WP Admin, go to **Plugins → Add New Plugin → Upload Plugin**. Choose the plugin ZIP, install it and activate Pautio.
3. Open **Pautio** and select **Open round**. Give the round a name your client will recognize, such as *Homepage review*.
4. Under **Rounds → Invite a client**, enter a name, choose an expiry and select **Create link**. Copy the review link and share it with that person.
5. Check **Pautio → Inbox** for new comments. You can try the link yourself in a private browser window to see the client view.

Your existing WordPress login gives administrators access to Pautio. WordPress handles the whole review, so you can skip the Astro setup.

## Astro

The integration adds the review tools to your site. The dashboard manages invitations and stores comments. You can run one dashboard for multiple Astro sites.

### 1. Start the dashboard

Use Node.js 24.12 or later. Run these commands in a directory separate from your Astro site.

```sh
git clone https://github.com/DiamonDesign/pautio.git
cd pautio
npm ci
npm run build
npm start
```

Open [the local dashboard](http://127.0.0.1:4320) **before exposing it to the internet**. Choose a username and a password of at least 12 characters. Each installation has one administrator. Reviewers sign in through their links.

For a public review, keep `.local/` on persistent storage and put an HTTPS reverse proxy in front of `127.0.0.1:4320`. Restart the server with your public dashboard address, replacing the example domain below.

```sh
PAUTIO_ORIGIN=https://reviews.example.com npm start
```

### 2. Connect your Astro site

In the dashboard, select **New project** and enter the exact origin of the **site being reviewed**, such as `https://www.example.com`. Include the scheme and any nonstandard port. Leave out page paths.

Download the Astro `.tgz` from the [latest release](https://github.com/DiamonDesign/pautio/releases/latest) into your **Astro site’s project root**. Run the following command there, matching the filename to your download.

```sh
npm install ./pautio-astro-0.7.1.tgz
```

Add Pautio to the existing integrations in `astro.config.mjs`. Set `server` to the **dashboard** address.

```js
import { defineConfig } from 'astro/config'
import pautio from '@pautio/astro'

export default defineConfig({
  integrations: [
    pautio({
      server: 'https://reviews.example.com',
      lang: 'en',
      components: true,
    }),
  ],
})
```

### 3. Test the invitation

Rebuild and deploy the Astro site. Open its project in the dashboard, select **Invite** and open the review link in a private browser window. Post a test comment and check that it appears in the project. Ordinary visitors should see the site without the review toolbar.

See the [Astro deployment guide](https://pautio.com/en/astro/) and the [example configuration](example/astro.config.mjs).

### Updating a self-hosted dashboard

Stop the server and back up the entire `.local/` directory, including SQLite sidecar files. Keep this directory in place when updating the source. Run `npm ci`, `npm run build` and `npm start` again with your existing environment settings.

On the first sign-in after upgrading a password-only installation, choose a username and enter your **existing** password. The dashboard saves the username once the password is verified. Usernames are case-insensitive.

## Repository

| Path | Contents |
|---|---|
| `wordpress/pautio` | WordPress plugin |
| `packages/astro` | Astro integration |
| `packages/server`, `panel` | Self-hosted server and dashboard |
| `packages/widget`, `inspect` | Comment widget and shared Inspect source |
| `packages/mcp` | Local MCP server |

## Development

After `npm ci`, run `npm run demo` to explore sample projects at http://127.0.0.1:4319 with a separate demo database. Use `npm run pack:astro` to build the integration tarball locally.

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

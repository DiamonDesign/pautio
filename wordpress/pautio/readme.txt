=== Pautio – Visual Website Feedback ===
Contributors: gorkaguirre
Donate link: https://pautio.com/en/pricing
Tags: visual feedback, website review, annotations, client feedback, design review
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 8.0
Stable tag: 1.0.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Let clients pin comments to your website, review design changes and resolve feedback in WordPress. Free and open source.

== Description ==

Pautio lets your client click the part of the page they want to change and write a comment right there. You get each comment in your WordPress dashboard with the page, the element and the device it was written on.

Everything runs on your own site. There is no Pautio account, no license key and no paid version.

**How a review works**

1. You open a review round.
2. You create a personal link for your client. They need no WordPress user and no browser extension.
3. Your client opens the site, presses Comment and clicks what they want to change.
4. You reply, change the status or merge duplicates from the Pautio inbox.
5. You close the round and the comment bar disappears from the site.

Visitors without a link never see the comment bar.

**What is included**

* Comments pinned to an element, on desktop, tablet and mobile.
* An inbox with status, priority, category, assignee, search and a preview of the page.
* Personal guest links that expire and can be revoked or replaced at any time.
* Inspect: your team can try spacing, type and color changes on the live page and save them as a proposal. Nothing is published.
* Your own name and logo in the comment bar and in the invitation emails.
* An activity log with who did what.
* JSON export of each round.
* Optional webhook notifications for Slack, Zapier, Make or n8n.
* An optional MCP server, so an AI assistant you already use can read and organize the comments.

Pautio adds block and Elementor details to a comment when the page has them.

The plugin is written in English and includes a Spanish translation.

**Source code**

The plugin ships its JavaScript and CSS unminified. Development happens on [GitHub](https://github.com/DiamonDesign/pautio), where you can also report bugs.

== Installation ==

1. In WordPress, go to Plugins → Add New Plugin and search for "Pautio", or upload the ZIP file.
2. Activate the plugin.
3. Go to Pautio → Rounds & guests and open a round.
4. Create a link for your client and send it to them.

To try it alone, open a round and visit your site while logged in as an administrator. The comment bar appears at the bottom of the page.

== Frequently Asked Questions ==

= Does my client need an account? =

No. They open the personal link you send them. The link expires on the date you choose and you can revoke it earlier.

= Can visitors see the comments? =

No. The comment bar only loads for people with a valid guest link and for users with permission to comment, and only while a round is open.

= Does it work with page caching? =

Yes. The page contains a small loader that checks for the guest cookie in the browser, so cached pages also work for guests.

= Does Inspect change my site? =

No. It shows the change in your browser and saves it as a proposal in a comment. You apply the final change yourself.

= Do I need an AI service? =

No. The MCP server is optional and does nothing until you create a credential for it. That credential only works for Pautio: it cannot edit content, users, plugins or settings.

= What happens to my data if I delete the plugin? =

Your rounds, comments and settings stay in the database, so you can reinstall it later. To remove everything, go to Pautio → Settings → Data and tick the box before you delete the plugin. Download the JSON of any round you want to keep first.

= Is there a paid version? =

No. Every feature is in this plugin. If it helps you, you can make a voluntary contribution from the donate link. Contributions do not unlock anything.

== Screenshots ==

1. A client pins a comment to an element of the page.
2. The same review on a phone.
3. The inbox, with the comments of the open round.
4. Inspect: a design change proposed on the live page.
5. Your own name and logo, and webhook notifications.
6. The connection for an AI assistant through MCP.

== External services ==

Pautio does not contact any server unless you set up one of these options.

**Webhook.** If you save a webhook URL in Pautio → Settings, or define the `PAUTIO_WEBHOOK` constant, Pautio sends a POST request to that address. You choose the address, so the terms and privacy policy that apply are those of the service you enter, for example [Slack](https://slack.com/terms-of-service) ([privacy](https://slack.com/privacy-policy)) or [Zapier](https://zapier.com/legal) ([privacy](https://zapier.com/privacy)).

* The URL saved in Settings receives a notice when one of the events you ticked happens, or when you press the test button. It contains the event, the site name, the name of the person, the round, the page, the status, the first 300 characters of the comment and a link to the dashboard. It never contains guest email addresses.
* The `PAUTIO_WEBHOOK` address receives the design proposals of a page, with their comments and author names, when you press send in Inspect. If you also set `PAUTIO_WEBHOOK_AUTO` to `true`, it receives each new proposal when it is saved.

**Logo.** If you enter a logo URL hosted elsewhere, the browser of each person reviewing the site downloads the image from that address.

**AI assistant.** If you create a credential in Pautio → AI connection, the assistant you connect can read and manage the comments of your site. Pautio does not call any AI service. The data your assistant reads is handled under the terms of its provider.

== Privacy ==

Pautio stores the following in your own database:

* Rounds, comments, replies and an activity log with the name of each author.
* The name and, if you enter it, the email address of each guest, and when they last opened the link. The link itself is stored only as a hash.
* Technical details of each comment: page address, element, screen size, browser and recent console errors of the page.

Guests get two cookies, `pau_guest` and `pau_on`, which last until the link expires. They are needed to recognize the guest. Pautio does not track visitors.

Deleting a round removes its comments, guests and activity.

== Credits ==

Pautio bundles two fonts, each with its license next to the font files: Unbounded (SIL Open Font License 1.1) and Ubuntu (Ubuntu Font Licence 1.0).

== Changelog ==

= 1.0.0 =
* First version on WordPress.org.
* Deleting the plugin now keeps your data unless you ask to remove it in Settings.
* Internal names now use the `pautio_` prefix. Data, roles and settings from earlier versions are moved automatically, and guest links already sent keep working.
* Developers: the hooks are now `pautio_event`, `pautio_inspect_enabled` and `pautio_builder_preview_params`.
* Invalid design proposals are rejected instead of causing an error.

== Upgrade Notice ==

= 1.0.0 =
Moves your data to new internal names. Make a backup before updating from 0.9.0 or earlier, because older versions cannot read the updated data.

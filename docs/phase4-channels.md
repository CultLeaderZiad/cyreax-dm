# Phase 4 channels

The website widget sits on the phase 3 adapter pipeline. (WhatsApp and TikTok were removed from the product.)
Migrations are files only. Nothing in this change was applied to a live database,
and none of the live Meta calls were exercised.

## Website chat

Each workspace copies:

```html
<script src="{NEXT_PUBLIC_APP_URL}/widget.js" data-cyreax-key="wk_..." async></script>
```

`data-dir="rtl"` forces RTL. Otherwise the bubble follows `dir` or an `ar`/`fa`/`he`/`ur` lang on the page, and a locale of `ar` from the widget settings.

The visitor id and secret live in `localStorage`. The server stores only
`sha256(secret)`. Requests must present the secret. Knowing another visitor id
is not enough, and the messages route loads one conversation for that visitor.

Visitors poll `POST /api/webchat/messages`. They do not subscribe to Supabase
Realtime. An anon realtime policy on `messages` could show other visitors.
Agents keep the existing inbox realtime subscription.

An empty allowed-domain list denies every origin. `*.example.com` matches that
host and its subdomains. Sends are limited to 20 per minute per visitor. Polls
use a separate 120-per-minute bucket.

Automations and AI use the `webchat` adapter. Deliveries are rows in
`messages`, which is what the poll returns and what the unified inbox shows.

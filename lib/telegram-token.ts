/** What BotFather hands out: the bot's numeric id, a colon, then a long secret. Pure, so the browser can use it too. */
export const TELEGRAM_TOKEN_PATTERN = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/

export const TELEGRAM_TOKEN_HELP = "That does not look like a bot token. It looks like 123456789:ABC... and comes from @BotFather."

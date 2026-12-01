# AI crawler visits

Are AI assistants reading your site? Fills `crawlers`. Free.

AI companies send crawlers to your site. They come in three kinds, and the hub groups them:

| Tier | Meaning | Bots counted |
|---|---|---|
| `train` | Collecting text to train models | GPTBot, ClaudeBot, Google-Extended |
| `search` | Building the index that answers are drawn from | OAI-SearchBot, PerplexityBot |
| `user` | Fetching a page live because a person asked | ChatGPT-User, Claude-User |

(Google-Extended is a robots.txt setting rather than a bot with its own user agent, so it usually shows zero in logs. The script also counts CCBot, Claude-SearchBot and Perplexity-User if they appear.)

## Get a log

You need your web server's or CDN's access log in the common **combined** format (nginx and Apache both write it by default). Ask your host for "access logs" or download them from your CDN. Many website builders and some hosts do not give you logs at all; in that case this section stays "not connected", which is fine.

## Run it

```
node scripts/crawlers-from-log.mjs --brand my-business --log /var/log/nginx/access.log --days 30
node tools/build.mjs
```

Repeat `--log` for rotated files (`.gz` is fine). To compare with the previous period the logs need to cover about twice `--days`. Requests that got an error answer (400 and above) are ignored. The result is reads per day, per bot and tier, and your most-read pages.

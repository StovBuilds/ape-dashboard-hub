# AI answers

When someone asks ChatGPT, Claude, Gemini or Perplexity for a local business, are you named? Fills `ai`.

## Write the questions

Write **6 to 10 questions a real customer would ask**, in their words, with your town in them. For a plumber:

- Best plumber in Fernley Cross
- Emergency plumber open now near Fernley Cross
- Who can fix a leaking boiler today in Fernley Cross?
- Affordable plumber for a dripping tap

Mix "best", "emergency", "cheap" and a specific job. Do not put your own business name in the questions.

## Ask and record (free, by hand)

Ask each question to each assistant you care about. Turn **web search on**, ask **each question once**, and expect noise: answers change from one asking to the next, so one answer is a hint, not a fact. Repeating the check monthly and watching the trend is worth more than any single run.

For each answer, write one row in a CSV:

```
question,engine,named,position,brands
Best plumber in Fernley Cross,chatgpt,yes,2,Brightwater Plumbing|Example Plumbing Co.
Best plumber in Fernley Cross,claude,no,,Brightwater Plumbing|Swift Flow Plumbers
```

`named` is yes or no. `position` is where you appear in the list of businesses (blank if not named). `brands` is every business the answer named, separated by `|`. Use quotes around a question that contains a comma.

```
node scripts/ai-answers.mjs --brand my-business --from answers.csv
node tools/build.mjs
```

## Let the script ask (costs money)

If you have your own API keys you can have the script ask for you. **This is billed to your own OpenAI and Anthropic accounts, and each call uses the provider's web search tool, which is charged on top of the tokens.** Check current pricing, start with a few questions, and use `--dry-run` to count the calls first.

Put your keys in `.env` (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`). `OPENAI_MODEL` picks the OpenAI model (default `gpt-5`); the Anthropic model defaults to `claude-sonnet-5-5`.

```
node scripts/ai-answers.mjs --brand my-business --questions questions.txt --openai --anthropic --dry-run
node scripts/ai-answers.mjs --brand my-business --questions questions.txt --openai --anthropic
```

`questions.txt` has one question per line. The script asks each model for its answer plus a numbered list of the businesses it recommends, then checks the answer text for your business name (add `--alias "Other Name"` for variants). Gemini and Perplexity are not built in; record those by hand in a CSV and pass `--from` too. Rows are merged by question and engine.

## Going further

Dedicated AEO and GEO tools score the same thing more rigorously: the share of answers that name you, your position in the list, who else gets named, and which pages the assistants cite. Look for open-source scorers if you want to repeat this on a schedule at scale. The CSV format above is simple enough to export their results into.

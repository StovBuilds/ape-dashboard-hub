# Reviews

Your Google star rating and review count, and optionally one rival to compare. Fills `reviews`.

## By hand (free, 30 seconds)

Look yourself up on Google Maps, then:

```
node scripts/reviews.mjs --brand my-business --rating 4.8 --count 63
```

Add a rival if you like, and how many reviews you gained in the last 30 days if you counted:

```
node scripts/reviews.mjs --brand my-business --rating 4.8 --count 63 --gained30d 4 \
  --rival-name "Other Plumbing Co." --rival-rating 4.6 --rival-count 112
```

## From the Google Places API (New)

1. In Google Cloud, enable **Places API (New)** and create an **API key**. Restrict the key to that API.
2. Put it in `.env` as `GOOGLE_PLACES_API_KEY`.
3. Find your place id (Google's Place ID Finder, or the `place_id` column in a rank tracker).
4. Run:

```
node scripts/reviews.mjs --brand my-business --place-id YOUR_PLACE_ID
```

It asks Place Details for just `rating` and `userRatingCount`. Google bills Place Details by the field group you request, and these two fields sit in a paid group, so check the current Places pricing and set a budget alert on the project. One run a week costs very little. For a rival, add `--rival-place-id`.

Then `node tools/build.mjs`.

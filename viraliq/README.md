# ViralIQ

ViralIQ takes data from the top most liked posts of any given timeframe and any given topic, and generates a tweet or post based off that data to try and maximize the ability to go viral. 

ViralIQ is a React Native and Expo studio for researching public Bluesky posts, comparing saved samples, and drafting original posts for Bluesky or X. Public research requires internet access and a reachable Bluesky search endpoint. There is no paid API subscription, Bluesky account, API key, or separate backend required.

## Wireframe

![Original ViralIQ wireframe showing the Analyze, Home, and Generate screens](documentation/images/X_wireframe.png)

## HUMAN WRITTEN

## Design principles

The first design principle is in using typography to assignm importance to certain titles and roles, and brining the focus of the user to more important features and crucial functions of the app. For example, large screen titles helps the user identify what page they are on, and understanding what step they are affecting. Smaller and uniform words are for the smaller labels, the optional buttons, and other keys. The smallest text is reserved for the sample tweets and descriptions. This is all refernced in the M3 Typography section, especially in the Roles section. 

The app clearly has consistent color roles. It's supposed to be minimul and helpful for the user to navigate, and choose the proper buttons that they want as they are interacting with the app as the chosen buttons ar eclearly highlighted in a different color. The app has a uniform background throughout to give the app a cleaner look and helps it's readability. Both dark and light themes are consistent in the button color difference and otherwise. This is all mentions in the color roles section in M3. Since buttons were so important on this app it was crucial to find a good distinction between button colors and the rest of the app. 

To help navigation through the app given that it has quite a bit of info, there is a navigation bar at the bottom. As a user goes through the motions and steps of the app, the navigation bar also indicates where the user is giving a clear map of where they are at any time. This helps the app not be claustrophobic, and help the flow as well. This is all found in the navigation bar section in M3. Each section also has a small image emoji to help ease of use. 

End of human writing.

## Run on a phone

Use Node.js 22.13+ and npm.

~~~powershell
npm ci
npx expo start
~~~

Scan the QR code using a client compatible with this project's **Expo SDK 58**. If the installed Expo Go release reports an SDK mismatch, use an SDK 58 development build. See [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/) and [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/). Native Android and iOS are the supported targets. If your device cannot reach Metro over the local network, use:

~~~powershell
npx expo start --tunnel
~~~

The tunnel connects your phone to Metro. The phone still reaches Bluesky directly.

## Collect and compare research

1. Select **Live Research · Bluesky** on Home, then open Analyze.
2. Pick a category or enter a keyword. An entered keyword becomes the Bluesky query. Choose a timeframe from one hour to 30 days, a requested size of 25, 50, 100, 250, 500 or 1,000, and a sampling method. Media choices include text only, images, video and external links.
3. **Top-performing** collects Bluesky’s top search results. **Recent** collects the latest results. **Mixed engagement** collects from both and samples across three equally sized groups of measured engagement where possible. The sort control orders the resulting candidates or mixed sample. Low engagement can be explored explicitly through the lowest engagement sort or the mixed sample.
4. Results shows the requested and actual counts, engagement statistics, text patterns, media comparisons and source links. Research saves automatically to SQLite.
5. Collect another sample and open **History → Compare**. Compare coverage, sample characteristics and within-source engagement. History also lets you reactivate or delete datasets.

The [search lexicon](https://raw.githubusercontent.com/bluesky-social/atproto/main/packages/api/lexicons/app/bsky/feed/searchPosts.json) defines top/latest ordering, date bounds and optional cursors. ViralIQ requests up to 100 rows per page sequentially, with a default candidate budget of 500 that expands to fit a larger request and has a hard limit of 2,000. It deduplicates AT URIs and verifies post creation time locally because the indexed search time may differ. Media filters are local. Missing or rejected cursors can reduce coverage, and later request failures are shown on partial live results. When the public hostname denies access at the start of a search, the app tries the same anonymous search on Bluesky’s official AppView. Failed live searches surface an error.

Search results depend on keyword matching, index coverage, provider limits and ranking. The 30-day option requests that date window. These are search-derived samples with no guarantee of complete, random or representative coverage. Sample counts can fall below targets. Request timeouts and bounded retries handle temporary failures. For long rate-limit waits, the app stops and asks you to try again later.

Engagement totals sum available likes, reposts, replies and quotes. Missing counts are distinct from observed zeroes and are excluded from their respective averages. Bluesky impressions and views are unavailable. Results reports engagement per hour separately, using a one-hour minimum post age. The optional profile lookup makes at most two requests of up to 25 distinct authors each. It reports engagement per follower separately for posts with a positive known follower count. These measures describe observations and do not establish causation. Compare suppresses engagement changes across platforms.

## Generate drafts

Open Generate from any saved dataset and choose **Local templates** or **Hosted AI**. Local templates use the saved aggregate, direction, tone, length and variation count. They run offline and are labeled as templates. Select Bluesky or X/Twitter, then edit, save, copy or share using the phone’s Share Sheet. Review drafts before sharing.

Bluesky targets 300 graphemes and the lexicon’s UTF-8 byte cap. The counter uses Unicode grapheme segmentation where supported and a conservative code point count otherwise. X targets 280 weighted characters with approximate URL recognition. [Bluesky post lexicon](https://raw.githubusercontent.com/bluesky-social/atproto/main/packages/api/lexicons/app/bsky/feed/post.json) · [X counting rules](https://docs.x.com/fundamentals/counting-characters)

### Optional hosted AI

Only Hosted AI needs the existing server. Copy the sample environment files and set the server-side AI settings:

~~~powershell
Copy-Item .env.example .env
Copy-Item server/.env.example server/.env
npm run server
~~~

Set the mobile app’s public **URL** in EXPO_PUBLIC_API_URL and restart Expo. For a phone on a trusted LAN, use the computer’s LAN address and set server HOST=0.0.0.0. For the Android emulator, try http://10.0.2.2:3001. Keep AI_BASE_URL, AI_MODEL and AI_API_KEY in server/.env. The provider must support the OpenAI-compatible chat completions interface. For a publicly reachable deployment, use HTTPS and an authenticated gateway. The local server defaults to loopback.

Hosted generation receives summary statistics and user instructions. It excludes source records, verbatim opening fragments and phrase samples. Hosted AI output still requires review. The legacy X server adapter remains available for existing callers. The mobile research workflow uses Bluesky.

## Storage and source content

Expo SQLite persists research metadata, aggregate analytics, drafts, theme and the active dataset. Existing schema v1 accepts the additional JSON fields without a migration. Historical Live payloads display as **Legacy X Live**. Dataset deletion clears related source rows and preserves associated drafts.

Bluesky post text and media metadata are used in memory during analysis. Saved research contains aggregate results and up to five source links with AT URIs and engagement totals. The app does not download media files. History can remove a source reference by ID or clear all saved live references and previously retained live content. These actions preserve aggregate results. Legacy X expiry continues to apply. ViralIQ does not synchronize local records with author deletions.

The Expo Router screens live in app/. Networking and normalization are in src/bluesky.ts, pure analytics in src/analytics.ts, workflow adapters in src/services.ts and persistence in src/database.ts.

## Verification

~~~powershell
npm run typecheck
npm test
npx expo install --check
npx expo export --platform android
~~~

See [build verification](documentation/VERIFICATION.md) and the [Android and iOS device checklist](documentation/ACCEPTANCE.md).

# Search setup for Ghar One

These steps need the owner's accounts and DNS access, so they are not automated. Nothing here is verified against live search engines yet. Complete the checks in section 1 before submitting anything.

## 1. Before you submit anything

1. **Canonical host: `https://gharone.in` (apex).** `www.gharone.in` must redirect to it permanently (301).
2. **Create the www redirect in Cloudflare.** In the Cloudflare dashboard for `gharone.in`, go to **Rules → Redirect Rules → Create rule → Single Redirect**:
   - Custom filter expression: `http.host eq "www.gharone.in"`
   - Dynamic redirect URL: `concat("https://gharone.in", http.request.uri.path)`
   - Status code: **301**
   - Preserve query string: **on**

   The `www` record must be proxied (orange cloud) for the rule to run. The Pages middleware also redirects `www` for paths served by Functions, but the Cloudflare rule is the control for every path, including static files.
3. **Set the canonical origin on Cloudflare Pages.** In **Workers & Pages → your project → Settings → Variables and Secrets**, add `PUBLIC_SITE_ORIGIN` as a plain variable with the value `https://gharone.in` for **Production**. Leave **Preview** pointing to the same value, so preview URLs stay `noindex` while canonical URLs still point to production. Redeploy the current source after changing it. The default in code is `https://gharone.in`, so the variable is needed only if the canonical host changes.
4. **Deploy and check the live site.** Open these URLs in a private window and confirm the results:
   - `https://gharone.in/sitemap.xml` returns XML listing the home, services, projects, contact, privacy and terms pages, and each published service. Localized URLs appear only after they are approved (section 5).
   - `https://gharone.in/robots.txt` allows crawling and names the sitemap.
   - `https://gharone.in/services/plumbing` shows a title containing "in Visakhapatnam" and a visible heading. Right-click and view the page source to confirm the heading is in the HTML.
   - A draft or unknown slug such as `https://gharone.in/services/does-not-exist` returns HTTP 404.
   - `https://www.gharone.in/services/plumbing` returns 301 to `https://gharone.in/services/plumbing`.
   - `https://<preview>.pages.dev/services/plumbing` returns `X-Robots-Tag: noindex, nofollow`.
   - `https://gharone.in/te/services/plumbing` returns 404 until the Telugu pages are approved (section 5). That is intended.

## 2. Google Search Console

1. Go to **Search Console → Add property → Domain** and enter `gharone.in`. Domain properties cover the apex, `www` and subdomains.
2. Verify ownership with the DNS TXT record Search Console shows. Add it at the DNS provider where the domain is managed. It is a one-time step and costs nothing.
   - Alternative if DNS access is unavailable: an HTML meta tag on the home page. This needs a small change to `frontend/index.html`, so ask for it rather than adding it blindly.
3. Open **Sitemaps**, enter `sitemap.xml` and select **Submit**. The status should show "Success" with the number of discovered URLs. The count should match the published services and completed projects plus the static pages.
4. Use **URL Inspection** on `https://gharone.in/services/plumbing` and select **Test live URL**. Check that the rendered HTML shows the same title, description and heading as the source. Then select **Request indexing** for the most important service pages. Do not request indexing for every page at once.
5. Check the **Pages** (Indexing) report after a few weeks. Pages showing "Discovered – currently not indexed" are normal early on. Addresses shown as "Alternate page with proper canonical tag" or "Duplicate" should be investigated.
6. Check **Core Web Vitals** and **Mobile usability** once Chrome has collected enough field data. Lab results are not a substitute.

Search Console only reports what Google has crawled. Ranking changes are not guaranteed, and no ranking position is claimed by this setup.

## 3. Bing Webmaster Tools

1. Go to **bing.com/webmasters** and choose **Import from Google Search Console** if the Search Console property is verified. This is the quickest route.
2. If importing is not used, add the site and verify it with a DNS TXT record, meta tag or XML file.
3. Submit `https://gharone.in/sitemap.xml` under **Sitemaps**.
4. IndexNow is not implemented. Adding it would need a key file and an automatic submission step, which is a separate change.

## 4. Google Business Profile

Ghar One travels to customers, so it is a **service-area business**. Use these settings. Do not add an address, branch or showroom that does not exist, and do not add reviews or ratings that customers did not leave.

1. **Create or claim the profile** under the owner's Google account. Verification uses Google's own code process, which the owner completes in Google Business Profile.
2. **Business name**: use the name exactly as it appears on the business's registration, which the owner must confirm. The site uses "Ghar One". Do not add keywords to the name.
3. **Address**: choose "I deliver goods and services to my customers" or "I serve customers at their location", and hide the address. Enter the service area as Visakhapatnam, Andhra Pradesh. Do not use Andhra University, Mohammadia Masjid or any other landmark as the business address. They are landmarks only.
4. **Service areas**: add Visakhapatnam and the localities that are genuinely served. The source list is the locality table in the admin API (`GET /api/admin/seo`), in priority order. Add only localities the business actually works in, and confirm the priority order with the owner first.
5. **Website**: `https://gharone.in/`.
6. **Categories**: choose the categories that fit the work, such as those for construction, interior design, plumbing and electrical contractors. Pick the closest real category; do not stack unrelated ones.
7. **Services**: add the published services with the same names as the website. Use the descriptions from the site, and keep prices to what the owner has confirmed.
8. **Photos**: upload photos of real completed work with the owner's permission. Do not use stock images as proof of work.
9. **Hours**: set the real operating hours. Leave them out if they are not confirmed.
10. **Reviews**: ask real customers to leave reviews through the profile's share link. Reply to every review. Never write reviews on the business's behalf or offer incentives for them.
11. **Posts and updates**: publish genuine project updates. Do not publish copies of the same text for different areas.

## 5. Telugu and Hindi pages

The localized pages are `/te/` and `/hi/`, with `/te/services`, `/hi/services` and one page per service under each. They are **not live yet**. Each locale is published in two steps, and both must be done by a person who has reviewed the content:

1. **Review the words.** A native speaker checks every string in `shared/i18n.js` for the locale, and the translations for each service in the admin API (`PUT /api/admin/services/:id/translations/:locale`). Translations are saved as drafts. Publishing a translation requires every sub-service, step and question to be translated, and it is tied to the current English revision. If the English service is edited later, its translation is hidden until it is reviewed and published again.
2. **Approve the locale.** Set the locale's review status to `approved` in `shared/i18n.js` (`UI_REVIEW`), open a pull request, and deploy after the browser checks pass. Only then do the localized pages, their `hreflang` links and their sitemap entries go live.

Until both steps are done, no Telugu or Hindi page is public, no alternate language is advertised, and the English pages carry no `hreflang` links to them.

**Rollback:** set the locale back to `pending-review` and redeploy. The localized pages return 404 and the alternates are removed from the English pages and the sitemap. Search engines may keep old results for a while.

Before approving a locale, check the localized pages in a browser on desktop and mobile, with JavaScript on and off. Confirm that the Telugu or Hindi localities appear and that no English locality names appear on the page.

## 6. Ongoing checks

- After a service is published or unpublished, or its SEO overrides change, the sitemap and page status update within about five minutes, because of the Pages caching window. Check `sitemap.xml` after bulk changes.
- Watch for 503 responses in Pages Function logs. These mean the API could not be read, and search engines retry them. Sustained 503s need the Render service checked.
- Review the Search Console Pages report monthly and fix any "Soft 404" or "Duplicate" entries.
- Keep the locality priorities and the Telugu and Hindi names under review. They are an estimate until the owner has confirmed them.

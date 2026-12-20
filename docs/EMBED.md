# Put VOTR on your site

Newsrooms, libraries, schools and civic groups can show a small VOTR card on their own pages. The card names the next voting deadline and links to the voter's ballot. It's free.

## Paste this

```html
<iframe
  id="votr-embed"
  src="https://vjreo.github.io/votr/embed.html"
  title="VOTR: see what's on your Mecklenburg ballot"
  style="width: 100%; max-width: 440px; height: 330px; border: 0;"
  loading="lazy"
></iframe>
<script>
  // Optional: let the card set its own height.
  window.addEventListener('message', function (e) {
    if (e.origin === 'https://vjreo.github.io' && e.data && e.data.type === 'votr:height') {
      document.getElementById('votr-embed').style.height = e.data.height + 'px';
    }
  });
</script>
```

Or link to it without an iframe:

```html
<a href="https://vjreo.github.io/votr/" target="_blank" rel="noopener">See what's on your Mecklenburg ballot (VOTR, nonpartisan)</a>
```

## What the card does and doesn't do

- It **never asks for an address**. "Look up my ballot" opens VOTR in a new tab, and the voter types the address there, so your page never sees it.
- It sets no cookies and loads nothing from other sites. Everything comes from VOTR's own address.
- It shows the next registration or voting deadline from the same data as the app. After an election it points to the ballot record and the official results.
- VOTR is nonpartisan. The card and the app never tell anyone how to vote. Please don't put the card next to endorsements in a way that suggests VOTR made them.

The page that serves the card is `web/embed.html`, rendered by `web/src/embed/EmbedCard.tsx`.

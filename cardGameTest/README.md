# Card Game Test

A browser experiment with a 52-card deck: shuffle it, draw cards into a hand and flip them. It tests card handling in plain JavaScript with [GSAP](https://gsap.com/) animation.

## Usage

Open `index.html` in a browser. There is no build step. The page loads GSAP 3.10.4 from `cdnjs.cloudflare.com`, so it needs network access.

1. Click the deck area to draw a random card into the hand.
2. Click a card in the hand to flip it.

| File | Content |
| --- | --- |
| `index.html` | Page with the deck and hand containers |
| `script.js` | Deck creation, shuffle, draw, flip and match check |
| `style.css` | Table and card styles |

## Known limits

- The styles do not load. `index.html` links `styles.css`, but the file is `style.css`. Cards then show as plain text, and a flip has no visible effect.
- The card back image is a placeholder path, `path_to_card_back_image.png`. No image file exists.
- A match needs the same value and the same suit. The deck has each card only once, so two different cards never match.
- If you click one card twice, the page reports "Match found!".

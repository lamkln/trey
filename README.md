# Trey

A free, original triple-match puzzle you can play in the browser.

Tokens sit in a layered pile. Tap one that isn’t covered and it goes into a tray of seven. Three of a kind clear. If the tray is full and the next token wouldn’t complete a set, the run ends.

## Play

**[Play Trey](https://lamkln.github.io/trey/)** in the browser.

Or open `index.html` from any static server:

```bash
python3 -m http.server 4178
```

Works with a mouse or a finger. No rotation, no drag — just tap.

## The other loop

Trey recreates the **ad-harvest game loop** described in a 2026 investigation of ad-supported mobile puzzles (the same systems used in [Plonk](https://github.com/lamkln/plonk)). It is not affiliated with any commercial game and does not copy their names, art, or assets.

On your device only:

- A local **value model** from device hints, region/timezone, past simulated ad revenue, and vibration availability.
- **Boost then kill** — easier layouts until about your average run length.
- **High value ad harvest** — after three rewarded views, if a staged ad is worth at least 3.5× your last one, the game can help you climb 1,000 points past your high score, then a **death algorithm** buries the third copies you need so the tray fills.
- On a loss, the first action is **Watch to continue**. The ads are fake.
- After a continue, a **secret bump** of 10% of your high score is added to the current run.
- **Loss-timing experiments** remember, locally, which delay you accepted.

Open **What happened?** after a run to see which rules fired. Nothing is sent off the device.

## License

MIT. Original work.

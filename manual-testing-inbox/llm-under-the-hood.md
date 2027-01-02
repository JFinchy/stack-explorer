# LLMs tab, and eval diagrams

Branch: `JFinchy/oystercatcher`
Files changed: `js/catalog/content/ai-llm.js`, `js/catalog/structure-llm.js`, `js/app/widgets-llm.js`, `js/app/ai-start.js`

## What to verify

A new LLMs tab (tokens, transformer, training, serving) with four pictures and six widgets, and an evals picture with three charts on the AI tab. A learner should read it, and its claims about real models should be checked.

## Steps

1. Run `open index.html` and click LLMs.
2. At the top, open "Text to tokens", "Inside the transformer", "How it learns" and "Inside the model service", and play every flow.
3. In "Build a tokenizer", press "Glue the top pair" four times; "lowest" should become low + est. Type your own word and an emoji.
4. In the attention widget, choose "it", then try each head. Open "Show the arithmetic".
5. Drag Temperature to 0 and to 2, then lower Top-p. The slider should move smoothly.
6. Press "Train 25 steps" twice; the loss should fall and "cat" should lead after "the".
7. On the AI tab, play "How evals work". Under "Ten evaluation ideas", drag every slider in the first three charts.
8. Repeat steps 2 to 7 at phone width. No chart should need sideways scrolling.

## Pass criteria

You can explain tokens, attention, sampling and training in your own words afterwards, and nothing reads as wrong.

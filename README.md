# NaijaNotes

Open a PDF or text file in English and ask about it in Yorùbá, Hausa, Igbo, Nigerian Pidgin or English. The app shows the line that answers the question, with its page number, or says the answer is not there.

Built for a group NLP capstone at Babcock University.

## How it works

1. PDF.js reads the text. Passages of up to 110 words are cut at sentence ends and never cross a page.
2. `multilingual-e5-small` turns passages and the question into vectors. BM25 matches words. Reciprocal rank fusion joins the two lists.
3. `multilingual-reranker-small` reads the question against the top eight passages and scores each one. If the best score is below the threshold, the app refuses.
4. If it passes, the same model picks the closest sentence, which is underlined in the quote.

Nothing is generated: every answer is a quote from the file. The topic list and key lines are also taken from the text. Both models run in the browser, about 300 MB on first use, and the file is never uploaded.

## Status

The code around the models has tests, and the interface has been run with stand-in models. **The refusal threshold in `models.js` is a placeholder until `eval.html` has been run with the real ones.** That page measures search and refusal on Hausa, Igbo and Yorùbá questions from AfriQA's train and dev files. AfriQA has no Nigerian Pidgin, so Pidgin is unmeasured.

The answer lines and sample questions in Yorùbá, Hausa, Igbo and Pidgin still need a check by a fluent speaker. They are in the `LANG` table in `app.js`.

## Known limits

- Scanned pages have no text and cannot be read.
- Answers are quoted in English and not translated.
- Tables and equations often come out of PDFs in the wrong order.

## Run it

```
npm start     # http://localhost:8000
npm test      # needs Node 20 or later
```

There is no build step. The site is the repository folder.

## Credits

Models: [multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), [multilingual-reranker-small](https://huggingface.co/sno-lab/multilingual-reranker-small-int8) (Apache 2.0). Libraries: Transformers.js and PDF.js (Apache 2.0). Fonts: Andika and Gentium Book Plus by SIL (Open Font License). Data for measuring: [AfriQA](https://github.com/masakhane-io/afriqa) (CC BY 4.0).

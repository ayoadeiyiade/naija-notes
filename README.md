# NaijaNotes

Open a PDF or text file in English and ask about it in Yorùbá, Hausa, Igbo, Nigerian Pidgin or English. The app shows the line that answers the question, with its page number, or says the answer is not there.

Built for a group NLP capstone at Babcock University.

## How it works

1. PDF.js reads the text. Passages of up to 110 words are cut at sentence ends and never cross a page.
2. `multilingual-e5-small` turns passages and the question into vectors. BM25 matches words. Reciprocal rank fusion joins the two lists.
3. `multilingual-reranker-small` reads the question against the top eight passages and scores each one. The score decides whether the app says yes, says it is unsure, or refuses.
4. If it passes, the same model picks the closest sentence, which is underlined in the quote.

Nothing is generated: every answer is a quote from the file. The topic list and key lines are also taken from the text. Both models run in the browser, about 300 MB on first use, and the file is never uploaded.

## Measured results

22 December 2026, `eval.html?n=40`: 120 questions from AfriQA's train and dev files (40 each in Hausa, Igbo and Yorùbá) and their English translations, 356 passages. The table covers the 60 questions held out from the automatic threshold search.

| | Right passage in top 8 | Ranked first |
|---|---|---|
| Hausa (20) | 70% | 55% |
| Igbo (20) | 95% | 80% |
| Yorùbá (20) | 75% | 60% |
| All three (60) | 80% | 65% |
| Same questions in English (60) | 93% | 92% |

One cut-off refused too many good answers outside English, so the app uses two. At 0.5 or above it says the answer is there. From 0.1 to 0.5 it shows the line and says it is unsure. Below 0.1 it says the answer is not there. For the 60 questions asked in the three languages:

| | Right passage shown | Wrong passage shown | Refused when the right passage was removed |
|---|---|---|---|
| Sure (0.5) | 28% | 10% | 88% |
| Sure or unsure (0.1) | 52% | 20% | 72% |

The two cut-offs were picked by hand after looking at these results, so expect somewhat lower figures on new questions. With 20 questions per language, differences between languages are rough. AfriQA has no Nigerian Pidgin, so Pidgin is unmeasured. A removed passage may leave another that also answers, which makes refusal look worse than it is.

The answer lines and sample questions in Yorùbá, Hausa, Igbo and Pidgin still need a check by a fluent speaker. They are in the `LANG` table in `app.js`.

## Known limits

- Scanned pages have no text and cannot be read.
- Answers are quoted in English and not translated.
- A question takes about 8 seconds on a slow two-core machine. More cores help.
- Tables and equations often come out of PDFs in the wrong order.

## Run it

```
npm start     # http://localhost:8000
npm test      # needs Node 20 or later
```

There is no build step. The site is the repository folder.

## Credits

Models: [multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), [multilingual-reranker-small](https://huggingface.co/sno-lab/multilingual-reranker-small-int8) (Apache 2.0). Libraries: Transformers.js and PDF.js (Apache 2.0). Fonts: Andika and Gentium Book Plus by SIL (Open Font License). Data for measuring: [AfriQA](https://github.com/masakhane-io/afriqa) (CC BY 4.0).

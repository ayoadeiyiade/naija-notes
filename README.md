# NaijaNotes

Open a PDF or text file in English and ask about it in Yorùbá, Hausa, Igbo, Nigerian Pidgin or English. The app shows the line that answers the question, with its page number, or says the answer is not there.

Built for a group NLP capstone at Babcock University.

## How it works

1. PDF.js reads the text. Passages of up to 110 words are cut at sentence ends and never cross a page.
2. If the visitor ticks the box, NLLB-200 (600M, distilled) translates a Yorùbá, Hausa or Igbo question to English. The search then uses both versions, and the page shows how the question was read. Pidgin goes through a short word list instead.
3. `multilingual-e5-small` turns passages and the question into vectors. BM25 matches words. Reciprocal rank fusion joins the two lists.
4. `multilingual-reranker-small` reads the question against the top eight passages and scores each one. The score decides whether the app says yes, says it is unsure, or refuses.
5. If it passes, the same model picks the closest sentence, which is underlined in the quote.

Nothing is generated: every answer is a quote from the file. The topic list and key lines are also taken from the text. The models run in the browser: about 300 MB on first use, and about 900 MB more if translation is turned on. The file is never uploaded.

## Measured results

22 December 2026, `eval.html?n=40`: 120 questions from AfriQA's train and dev files (40 each in Hausa, Igbo and Yorùbá) and their English translations, 356 passages. The tables cover the second half of the sample, 60 questions.

| Right passage ranked first, held-out half | Translation off | Translation on |
|---|---|---|
| Hausa (20) | 55% (34 to 74) | 90% (70 to 97) |
| Igbo (20) | 80% (58 to 92) | 85% (64 to 95) |
| Yorùbá (20) | 60% (39 to 78) | 80% (58 to 92) |
| All three (60) | 65% (52 to 76) | 85% (74 to 92) |

Brackets are 95% Wilson intervals. With 20 questions per language they are wide, so the language rows cannot be ranked against each other; the all-three row is the one to read. `node report.js` recomputes this table from the raw files in `results/`, and `npm test` checks that it still matches.

The right passage was in the top eight for 80% with translation off and 95% with it on. The same 60 questions asked in English ranked first 92% of the time.

One cut-off refused too many good answers outside English, so the app uses two. At 0.5 or above it says the answer is there. From 0.1 to 0.5 it shows the line and says it is unsure. Below 0.1 it says the answer is not there. For the 60 questions in the three languages:

| | Right passage shown | Wrong passage shown | Refused when the right passage was removed |
|---|---|---|---|
| Translation off, sure (0.5) | 28% | 10% | 88% |
| Translation off, sure or unsure (0.1) | 52% | 20% | 72% |
| Translation on, sure (0.5) | 67% | 5% | 92% |
| Translation on, sure or unsure (0.1) | 82% | 10% | 73% |

The two cut-offs were picked by hand after looking at the results with translation off, and were not changed afterwards. Adding translation was also a choice made after seeing those results, so expect somewhat lower figures on new questions. With 20 questions per language, differences between languages are rough. AfriQA has no Nigerian Pidgin, so Pidgin is unmeasured. A removed passage may leave another that also answers, which makes refusal look worse than it is.

The answer lines and sample questions in Yorùbá, Hausa, Igbo and Pidgin still need a check by a fluent speaker. They are in the `LANG` table in `app.js`.

## Known limits

- The translator misreads some words. It read the Hausa for soil erosion as “the earth's crust” and the Igbo “mbuze” as “measles”. The sample questions were chosen from ones it reads correctly.
- NLLB-200 is licensed for non-commercial use only (CC BY-NC 4.0), and its authors describe it as a research model. A paid version of this app would need another translator.
- Scanned pages have no text and cannot be read.
- Answers are quoted in English and not translated.
- A question takes about 8 seconds on a slow two-core machine, and longer with translation on. More cores help.
- Tables and equations often come out of PDFs in the wrong order.

## Run it

```
npm start     # http://localhost:8000
npm test      # needs Node 20 or later
node report.js  # results table with confidence intervals
```

There is no build step. The site is the repository folder.

## Credits

Models: [multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), [multilingual-reranker-small](https://huggingface.co/sno-lab/multilingual-reranker-small-int8) (Apache 2.0), [NLLB-200 distilled 600M](https://huggingface.co/Xenova/nllb-200-distilled-600M) (CC BY-NC 4.0). Libraries: Transformers.js and PDF.js (Apache 2.0). Fonts: Andika and Gentium Book Plus by SIL (Open Font License). Data for measuring: [AfriQA](https://github.com/masakhane-io/afriqa) (CC BY 4.0).

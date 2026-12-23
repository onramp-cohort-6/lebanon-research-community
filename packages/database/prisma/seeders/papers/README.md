# Demo papers

The full text of these papers ships in this public repo because their authors published them under a licence that allows it. Each licence was read on the paper's own arXiv page, and `npm run demo:papers -- extract` reads it again and refuses anything but CC BY 4.0 or CC0.

| Paper                                                                                                                                                  | Authors                  | Licence                                                   | Source                                             | In the library of            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | --------------------------------------------------------- | -------------------------------------------------- | ---------------------------- |
| Chain-of-Thought Prompting Elicits Reasoning in Large Language Models                                                                                  | Jason Wei and 8 others   | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [2201.11903v6](https://arxiv.org/abs/2201.11903v6) | Beirut AI Paper Reading Club |
| Evaluation of Semantic Search and its Role in Retrieved-Augmented-Generation (RAG) for Arabic Language                                                 | Ali Mahboub and 5 others | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [2403.18350v2](https://arxiv.org/abs/2403.18350v2) | Beirut AI Paper Reading Club |
| A Prospective Observational Study to Investigate Performance of a Chest X-ray Artificial Intelligence Diagnostic Support Tool Across 12 U.S. Hospitals | Ju Sun and 16 others     | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [2106.02118v2](https://arxiv.org/abs/2106.02118v2) | LAU Biomedical Journal Club  |
| RecurFormer: Not All Transformer Heads Need Self-Attention                                                                                             | Ruiqing Yan and 5 others | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [2410.12850v1](https://arxiv.org/abs/2410.12850v1) | AUB AI & Data Science Lab    |

Every author is listed in the paper's file. **Changes made:** the text was extracted from the PDF and split into sections, paragraphs and chunks by CedarScholar's own indexing code; figures and page layout are left out. The authors do not endorse CedarScholar.

## Files

- `<arXiv id>.json`: details, licence, the PDF's SHA-256, the reader's sections and the chunks.
- `<arXiv id>.vectors.json`: the embedding of each chunk. **Not made yet**: it needs a `GEMINI_API_KEY`.

To make the vectors, put the team's key in `apps/api/.env`, start the services, run `npm run demo:papers -- embed` once (one metered call for all papers, well under a cent), commit the new files, then run `npm run db:seed`, which fills them in on a database already seeded. The command refuses to run without a key: the fake provider's vectors would never match a real question.

## What works without a key

| Feature                           | No key (fake AI)                                                                           | With a key                  |
| --------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------- |
| Opening and reading a paper       | Works                                                                                      | Works                       |
| Plain English, Summary, Technical | Streams placeholder text                                                                   | Real answers                |
| Library search and Ask on a paper | Nothing found, even once the vectors ship: a fake question vector does not match real ones | Works once the vectors ship |

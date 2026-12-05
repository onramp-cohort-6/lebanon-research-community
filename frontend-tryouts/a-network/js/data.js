/* CedarScholar sample data. People and their achievements are fictional samples; institutions and public papers are real.
   A real paper is never attributed to a fictional person. Every page renders from this object (window.CS_DATA). */
window.CS_DATA = {
  me: 'karim-nassar',
  lastVisit: 'Tuesday',

  institutions: {
    AUB: { name: 'American University of Beirut', verified12m: 214 },
    LAU: { name: 'Lebanese American University', verified12m: 131 },
    USJ: { name: 'Université Saint-Joseph', verified12m: 97 },
    LU: { name: 'Lebanese University', verified12m: 88 },
    'CNRS-L': { name: 'CNRS Lebanon', verified12m: 41 },
    UOB: { name: 'University of Balamand', verified12m: 36 },
  },

  people: {
    'karim-nassar': { name: 'Karim Nassar', head: 'PhD student in Computer Science', inst: 'LAU', city: 'Byblos', field: 'NLP', color: 0,
      interests: ['NLP', 'Arabic NLP', 'Machine learning'], connections: 84 },
    'rima-haddad': { name: 'Dr. Rima Haddad', head: 'Associate Professor of Computer Science', inst: 'AUB', city: 'Beirut', field: 'NLP', color: 1,
      interests: ['Arabic NLP', 'Dialects', 'Social media text'], orcid: '0000-0002-1825-0097', scholar: true,
      mutual: { count: 12, faces: ['nadine-abi-rached', 'omar-itani', 'hadi-saab'] } },
    'maya-khoury': { name: 'Maya Khoury', head: 'Postdoctoral researcher, climate modelling', inst: '', city: 'Montréal', abroad: true, field: 'Climate science', color: 2,
      interests: ['Climate modelling', 'Rainfall', 'Heat extremes'] },
    'hadi-saab': { name: 'Hadi Saab', head: 'Independent researcher', inst: '', city: 'Tripoli', field: 'Bioinformatics', color: 3,
      interests: ['Bioinformatics', 'Text mining'], mutual: { count: 1, faces: ['omar-itani'] } },
    'lea-frem': { name: 'Lea Frem', head: 'PhD student, biomedical engineering', inst: 'USJ', city: 'Beirut', field: 'Biomedical engineering', color: 4,
      interests: ['Clinical notes', 'Biomedical signals'], mutual: { count: 2, faces: ['nadine-abi-rached', 'omar-itani'] } },
    'omar-itani': { name: 'Omar Itani', head: 'Lecturer in physics', inst: 'LU', city: 'Hadath', field: 'Quantum information', color: 5,
      interests: ['Quantum information', 'Physics teaching'] },
    'nadine-abi-rached': { name: 'Nadine Abi Rached', head: 'Research engineer, remote sensing', inst: 'CNRS-L', city: 'Beirut', field: 'Remote sensing', color: 6,
      interests: ['Remote sensing', 'Land cover', 'Coastlines'] },
  },

  /* s: v = verified, p = pending, s = self-reported. Fictional titles only. */
  achievements: {
    'karim-nassar': [
      { k: 'Publication', y: 2026, t: 'Tokenising Lebanese Arabizi for small language models', s: 'v', by: 'LAU', d: 'Sep 2026' },
      { k: 'Conference talk', y: 2026, t: 'Arabic NLP with little labelled data', s: 'p', by: 'LAU' },
    ],
    'rima-haddad': [
      { k: 'Grant', y: 2026, t: 'Dialect-aware language models for Lebanese Arabic', s: 'v', by: 'AUB', d: 'Dec 2026' },
      { k: 'Publication', y: 2026, t: 'Code-switching in Lebanese social media text', s: 'v', by: 'AUB', d: 'Mar 2026' },
      { k: 'Publication', y: 2025, t: 'Sentiment cues in Lebanese Arabic product reviews', s: 'v', by: 'AUB', d: 'Oct 2025' },
      { k: 'Award', y: 2025, t: 'Faculty award for excellence in teaching', s: 'v', by: 'AUB', d: 'Jun 2025' },
      { k: 'Supervision', y: 2025, t: 'MSc thesis supervision in natural language processing', s: 'v', by: 'AUB', d: 'Feb 2025' },
      { k: 'Publication', y: 2024, t: 'Transliterating Arabizi with little labelled data', s: 'v', by: 'AUB', d: 'Sep 2024' },
      { k: 'Conference talk', y: 2026, t: 'Dialect identification for Lebanese social media', s: 'p', by: 'AUB' },
      { k: 'Service', y: 2025, t: 'Programme committee member, Arabic NLP workshop', s: 's' },
    ],
    'maya-khoury': [
      { k: 'Fellowship', y: 2026, t: 'Postdoctoral fellowship in regional climate modelling', s: 'v', by: 'AUB', d: 'Jan 2026' },
      { k: 'Dataset', y: 2025, t: 'Station rainfall records for Mount Lebanon, cleaned and documented', s: 'v', by: 'AUB', d: 'Jul 2025' },
      { k: 'Conference talk', y: 2025, t: 'Heat extremes in coastal Levantine cities', s: 'v', by: 'AUB', d: 'Apr 2025' },
      { k: 'Service', y: 2026, t: 'Mentor for Lebanese climate science students', s: 's' },
    ],
    'hadi-saab': [
      { k: 'Software', y: 2025, t: 'Open toolkit for mining gene mentions in medical abstracts', s: 'v', by: 'UOB', d: 'Nov 2025' },
      { k: 'Workshop', y: 2026, t: 'Bioinformatics evenings for students in Tripoli', s: 's' },
    ],
    'lea-frem': [
      { k: 'Poster', y: 2026, t: 'Reading Arabic clinical notes with simple text tools', s: 'p', by: 'USJ' },
      { k: 'Teaching', y: 2025, t: 'Lab assistant, biomedical signals course', s: 's' },
    ],
    'omar-itani': [
      { k: 'Teaching', y: 2026, t: 'New undergraduate course in quantum information', s: 'v', by: 'LU', d: 'Feb 2026' },
      { k: 'Grant', y: 2025, t: 'Small grant for a quantum computing teaching lab', s: 'v', by: 'LU', d: 'Sep 2025' },
    ],
    'nadine-abi-rached': [
      { k: 'Project', y: 2026, t: 'Coastline change maps for Lebanon from satellite images', s: 'v', by: 'CNRS-L', d: 'Jun 2026' },
      { k: 'Dataset', y: 2026, t: 'Land cover maps of the Bekaa valley', s: 'v', by: 'CNRS-L', d: 'Mar 2026' },
      { k: 'Report', y: 2025, t: 'Wildfire scars in North Lebanon, mapped from space', s: 'v', by: 'CNRS-L', d: 'Nov 2025' },
      { k: 'Award', y: 2025, t: 'Young researcher award', s: 'v', by: 'CNRS-L', d: 'May 2025' },
    ],
  },

  /* Starting relationships with Karim */
  connections: { 'hadi-saab': 'yes', 'nadine-abi-rached': 'yes', 'omar-itani': 'yes', 'maya-khoury': 'incoming', 'rima-haddad': 'none', 'lea-frem': 'none' },

  /* Fair score: v/(v+m)·R + m/(v+m)·C. Always computed in app.js, never typed. */
  fair: { m: 10, C: 4.1 },
  clubs: {
    'beirut-ai': { name: 'Beirut AI Paper Reading Club', ini: 'BA', v: 25, R: 4.8, members: 142, policy: 'approval',
      cadence: 'Weekly, Thursdays 18:30', cadShort: 'Weekly', place: 'Beirut + online', tags: ['Machine learning', 'NLP'],
      founder: 'rima-haddad', know: { count: 7, faces: ['nadine-abi-rached', 'omar-itani', 'hadi-saab'] },
      about: 'A weekly club for machine learning and NLP papers. Everyone reads ahead, one member leads, and the discussion stays on the paper.',
      next: { when: 'Thursday 18:30', title: 'Why attention works', host: 'rima-haddad', paper: 'attention', place: 'AUB (College Hall) and online' },
      lists: [['all', 'All papers'], ['thu', 'Thursday sessions'], ['ar', 'Arabic NLP']] },
    'diaspora-climate': { name: 'Diaspora Climate Science Club', ini: 'DC', v: 9, R: 4.6, members: 61, policy: 'invite',
      cadence: 'Monthly', cadShort: 'Monthly', place: 'Online', tags: ['Climate', 'Earth science'],
      about: 'A monthly online club for climate and Earth science papers, open to Lebanese researchers at home and abroad by invitation.' },
    'cedar-nlp': { name: 'Cedar NLP Circle', ini: 'CN', v: 6, R: 4.7, members: 23, policy: 'approval',
      cadence: 'Every two weeks', cadShort: 'Every two weeks', place: 'Online', tags: ['Arabic NLP'], founder: 'karim-nassar',
      about: 'A small circle for Arabic NLP papers, with a focus on Lebanese Arabic and Arabizi. It meets online every two weeks.' },
    'tripoli-bioinformatics': { name: 'Tripoli Bioinformatics Circle', ini: 'TB', v: 12, R: 4.5, members: 38, policy: 'open',
      cadence: 'Monthly', cadShort: 'Monthly', place: 'Tripoli', tags: ['Bioinformatics', 'Genomics'],
      about: 'A monthly circle in Tripoli for bioinformatics and genomics papers. Anyone can join and come to the next meeting.' },
    'byblos-quantum': { name: 'Byblos Quantum Reading Group', ini: 'BQ', v: 1, R: 5.0, members: 9, policy: 'open',
      cadence: 'Monthly', cadShort: 'Monthly', place: 'Byblos', tags: ['Quantum information'],
      about: 'A monthly reading group in Byblos for quantum information papers. Anyone can join.' },
  },
  /* Karim's starting place in each club */
  membership: { 'beirut-ai': 'member', 'cedar-nlp': 'founder' },
  labs: { 'aub-lab': { name: 'AUB AI & Data Science Lab', ini: 'AL' } },

  /* Cedar NLP Circle: the admin's queue and the members Karim can see */
  joinRequests: {
    'lea-frem': { club: 'cedar-nlp', msg: "I'm working on Arabic clinical notes and want to learn the NLP side. I'd like to join the readings." },
    'hadi-saab': { club: 'cedar-nlp', msg: 'I do bioinformatics text mining on my own and would like to follow the Arabic NLP sessions.' },
  },
  cedarMembers: [['karim-nassar', 'Admin'], ['rima-haddad', 'Moderator'], ['nadine-abi-rached', 'Member'], ['omar-itani', 'Member']],

  /* The finite feed: everything since the last visit, then it ends */
  feed: [
    { id: 'grant', type: 'verified', person: 'rima-haddad', ach: 0, when: 'Yesterday' },
    { id: 'requests', type: 'requests', club: 'cedar-nlp', when: 'Yesterday' },
    { id: 'indexed', type: 'indexed', club: 'beirut-ai', papers: ['arabert', 'bert'], when: 'Today, 09:12' },
    { id: 'maya', type: 'connect', person: 'maya-khoury', when: '2 days ago' },
  ],

  modes: [['summary', 'Summary'], ['plain', 'Plain English'], ['tech', 'Technical'], ['gaps', 'Gaps & limits'], ['ask', 'Ask this paper']],
  aiFallback: "I couldn't find that in this paper, so I won't guess. Try asking about something its text covers.",

  papers: {
    attention: {
      title: 'Attention Is All You Need', short: 'Vaswani et al.', year: 2017, ref: 'arXiv 1706.03762', ws: ['beirut-ai'], status: 'indexed', lists: ['thu'],
      authors: 'Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin',
      snippet: 'Proposes the Transformer, a network based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.',
      concepts: ['attention', 'transformer', 'translation', 'word order', 'position', 'recurren', 'encoder', 'decoder', 'sequence'],
      saved: ['summary'], progress: 40, stoppedAt: '3.2',
      sections: [
        ['abs', 'Abstract', 'The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.'],
        ['3.1', 'Encoder and Decoder Stacks', 'The encoder is composed of a stack of N = 6 identical layers. Each layer has two sub-layers: a multi-head self-attention mechanism, and a simple, position-wise fully connected feed-forward network. The decoder is also composed of a stack of N = 6 identical layers.'],
        ['3.2', 'Attention', 'An attention function can be described as mapping a query and a set of key-value pairs to an output, where the query, keys, values, and output are all vectors. The output is computed as a weighted sum of the values.'],
        ['3.2.1', 'Scaled Dot-Product Attention', 'We compute the dot products of the query with all keys, divide each by √dk, and apply a softmax function to obtain the weights on the values. We suspect that for large values of dk, the dot products grow large in magnitude, pushing the softmax function into regions where it has extremely small gradients.'],
        ['3.2.2', 'Multi-Head Attention', 'Multi-head attention allows the model to jointly attend to information from different representation subspaces at different positions. In this work we employ h = 8 parallel attention layers, or heads.'],
        ['3.5', 'Positional Encoding', 'Since our model contains no recurrence and no convolution, in order for the model to make use of the order of the sequence, we must inject some information about the relative or absolute position of the tokens in the sequence. In this work, we use sine and cosine functions of different frequencies.'],
        ['4', 'Why Self-Attention', 'A self-attention layer connects all positions with a constant number of sequentially executed operations, whereas a recurrent layer requires O(n) sequential operations. To improve computational performance for tasks involving very long sequences, self-attention could be restricted to considering only a neighborhood of size r in the input sequence.'],
        ['5', 'Training', 'We trained our models on one machine with 8 NVIDIA P100 GPUs. The base models were trained for 100,000 steps, or 12 hours; the big models were trained for 300,000 steps (3.5 days).'],
        ['6', 'Results', 'On the WMT 2014 English-to-German translation task, the big transformer model outperforms the best previously reported models (including ensembles) by more than 2.0 BLEU, establishing a new state-of-the-art BLEU score of 28.4. On English-to-French, the big model reaches 41.8 BLEU. The Transformer also generalizes well to English constituency parsing.'],
        ['7', 'Conclusion', 'In this work, we presented the Transformer, the first sequence transduction model based entirely on attention. We plan to extend the Transformer to problems involving input and output modalities other than text and to investigate local, restricted attention mechanisms to efficiently handle large inputs and outputs such as images, audio and video.'],
      ],
      ai: {
        summary: 'The paper introduces the Transformer, a model for sequence tasks such as translation that drops recurrence and convolutions and relies only on attention [abs]. Its encoder and decoder are each a stack of 6 identical layers [3.1]. The core operation is scaled dot-product attention [3.2.1], run as several heads in parallel so the model can attend to different things at once [3.2.2]. Since nothing in it reads word by word, it adds positional encodings to keep track of order [3.5]. It reaches 28.4 BLEU on WMT 2014 English–German and 41.8 BLEU on English–French [6], trained on 8 P100 GPUs, the big model for 3.5 days [5].',
        plain: "Older translation systems read a sentence one word at a time. The Transformer looks at all the words at once and lets each word weigh how much every other word matters to it. That weighing is called attention [3.2]. It runs eight of these weighings side by side, each free to notice something different [3.2.2]. Because it reads everything at once, it adds a signal for each word's position so the order isn't lost [3.5]. It translated English into German and French better than earlier systems [6], after training for 3.5 days on 8 graphics cards [5].",
        tech: 'Attention(Q, K, V) = softmax(QKᵀ / √dk) V. Scaling by √dk keeps large dot products from pushing the softmax into regions with tiny gradients [3.2.1]. Multi-head attention runs h = 8 heads, each with its own learned projections of queries, keys and values, and concatenates the results [3.2.2]. Encoder and decoder each stack N = 6 identical layers; an encoder layer pairs multi-head self-attention with a position-wise feed-forward network [3.1]. Positions are encoded with sine and cosine functions of different frequencies [3.5]. Self-attention connects any two positions in a constant number of sequential operations, against O(n) for a recurrent layer [4].',
        gaps: 'Self-attention compares every position with every other, so its cost per layer grows with the square of the sequence length. The authors note this and suggest restricting attention to a neighbourhood for very long inputs [4]. The experiments cover machine translation (WMT 2014 English–German and English–French) and English constituency parsing only [6]. Other kinds of input, such as images, audio and video, are left to future work [7].',
      },
      qa: [
        { k: ['√', 'sqrt', 'scal', 'divid', 'dk'], q: 'Why divide by √dk?', a: 'For large dk the dot products grow large in magnitude, which pushes the softmax into regions with extremely small gradients. Dividing by √dk counteracts that [3.2.1].' },
        { k: ['order', 'position'], q: 'How does it keep track of word order?', a: 'It has no recurrence and no convolution, so it adds positional encodings to the input embeddings, built from sine and cosine functions of different frequencies [3.5].' },
        { k: ['bleu', 'score', 'result', 'german', 'french', 'perform'], q: 'What scores did it reach?', a: '28.4 BLEU on WMT 2014 English–German, more than 2 BLEU above the best earlier results including ensembles, and 41.8 BLEU on English–French [6].' },
        { k: ['head', 'multi'], q: 'Why use several attention heads?', a: 'Multi-head attention lets the model attend to information from different representation subspaces at different positions at once. The paper uses h = 8 heads [3.2.2].' },
        { k: ['gpu', 'train', 'hardware', 'day', 'hour', 'long'], q: 'How long did training take?', a: 'On one machine with 8 NVIDIA P100 GPUs: the base models trained for 12 hours, the big models for 3.5 days [5].' },
      ],
      fallback: "I couldn't find that in this paper, so I won't guess. It covers the model (§3), why self-attention (§4), training (§5) and results (§6).",
    },
    arabert: {
      title: 'AraBERT: Transformer-based Model for Arabic Language Understanding', short: 'Antoun, Baly, Hajj', year: 2020, ref: 'arXiv 2003.00104',
      ws: ['beirut-ai', 'cedar-nlp'], status: 'indexed', lists: ['ar'], authors: 'Wissam Antoun, Fady Baly, Hazem Hajj (American University of Beirut)',
      snippet: 'Pre-trains BERT specifically for Arabic and compares it with multilingual BERT on Arabic language tasks.',
      concepts: ['arabic', 'dialect', 'sentiment', 'named entit', 'question answer', 'lebanese', 'bert'], saved: ['summary'],
      sections: [['abs', 'Abstract (excerpt)', 'The Arabic language is a morphologically rich language with relatively few resources and a less explored syntax compared to English. In this paper, we pre-trained BERT specifically for the Arabic language in the pursuit of achieving the same success that BERT did for the English language. The performance of AraBERT is compared to multilingual BERT from Google and other state-of-the-art approaches. The results showed that the newly developed AraBERT achieved state-of-the-art performance on most tested Arabic NLP tasks.']],
      ai: {
        summary: 'AraBERT is BERT pre-trained specifically for Arabic, a morphologically rich language with relatively few resources [abs]. The authors compare it with multilingual BERT from Google and other approaches, and report state-of-the-art results on most of the Arabic tasks they tested [abs].',
        plain: 'Models trained mostly on English text do less well on Arabic. The authors trained the same kind of model from scratch on Arabic text [abs]. On most of the Arabic tasks they tried, it did better than a model built to cover many languages at once [abs].',
      },
    },
    bert: {
      title: 'BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding', short: 'Devlin et al.', year: 2019, ref: 'arXiv 1810.04805',
      ws: ['beirut-ai'], status: 'indexed', lists: ['thu'], authors: 'Jacob Devlin, Ming-Wei Chang, Kenton Lee, Kristina Toutanova',
      snippet: 'Pre-trains deep bidirectional representations from unlabelled text by conditioning on both left and right context in all layers.',
      concepts: ['pre-train', 'pretrain', 'bidirectional', 'masked', 'fine-tun', 'context', 'representation'], saved: ['summary'],
      sections: [['abs', 'Abstract (excerpt)', 'Unlike recent language representation models, BERT is designed to pre-train deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers. As a result, the pre-trained BERT model can be fine-tuned with just one additional output layer to create state-of-the-art models for a wide range of tasks. It obtains new state-of-the-art results on eleven natural language processing tasks, including pushing the GLUE score to 80.5% and SQuAD v1.1 question answering Test F1 to 93.2.']],
      ai: {
        summary: 'BERT pre-trains deep bidirectional representations from unlabelled text, conditioning on both left and right context in every layer [abs]. The pre-trained model is fine-tuned with one additional output layer for each task [abs]. It set new state-of-the-art results on eleven NLP tasks, including a GLUE score of 80.5% and SQuAD v1.1 Test F1 of 93.2 [abs].',
        plain: 'BERT learns language by reading plain text and looking at the words on both sides of each word at once [abs]. To use it for a specific job, you add one small layer on top and train briefly [abs]. When it came out, that recipe beat the best results on eleven language tasks [abs].',
      },
    },
    gpt3: {
      title: 'Language Models are Few-Shot Learners', short: 'Brown et al.', year: 2020, ref: 'arXiv 2005.14165', ws: ['beirut-ai'], status: 'indexing', done: 38, total: 112, lists: ['thu'],
      authors: 'Tom B. Brown, Benjamin Mann, Nick Ryder and others',
      snippet: 'Trains a 175-billion-parameter language model and tests it in the few-shot setting, with tasks given as text, without gradient updates.',
      concepts: ['few-shot', 'few shot', 'prompt', 'scale', 'large', 'in-context'],
      sections: [['abs', 'Abstract (excerpt)', 'Specifically, we train GPT-3, an autoregressive language model with 175 billion parameters, 10x more than any previous non-sparse language model, and test its performance in the few-shot setting. For all tasks, GPT-3 is applied without any gradient updates or fine-tuning, with tasks and few-shot demonstrations specified purely via text interaction with the model.']],
    },
    lora: {
      title: 'LoRA: Low-Rank Adaptation of Large Language Models', short: 'Hu et al.', year: 2021, ref: 'arXiv 2106.09685', ws: ['beirut-ai'], status: 'failed', lists: [],
      why: "Text couldn't be extracted from pages 7–9 (scanned images)", authors: 'Edward J. Hu, Yelong Shen, Phillip Wallis and others',
      snippet: 'Freezes the pre-trained weights and injects trainable low-rank matrices into each Transformer layer, cutting the number of trainable parameters.',
      concepts: ['fine-tun', 'efficient', 'low-rank', 'adapt', 'parameter', 'memory', 'cheap'],
      sections: [['abs', 'Abstract (excerpt)', 'We propose Low-Rank Adaptation, or LoRA, which freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Transformer architecture, greatly reducing the number of trainable parameters for downstream tasks. Compared to GPT-3 175B fine-tuned with Adam, LoRA can reduce the number of trainable parameters by 10,000 times and the GPU memory requirement by 3 times.']],
      ai: {
        summary: 'LoRA freezes the pre-trained weights and adds small trainable rank decomposition matrices to each layer of the Transformer [abs]. Compared with fine-tuning GPT-3 175B with Adam, it cuts the number of trainable parameters by 10,000 times and the GPU memory needed by 3 times [abs].',
        plain: 'Instead of retraining a whole large model, LoRA leaves it untouched and trains a few small add-on pieces in each layer [abs]. That makes adapting a very large model far cheaper: far fewer numbers to train and a third of the graphics memory [abs].',
      },
    },
    'lab-draft': {
      title: 'Lebanese Arabic speech recognition with limited data', short: 'AUB AI & Data Science Lab', year: 'Private draft', ref: '', ws: ['aub-lab'], status: 'indexed', lists: [], draft: true,
      authors: 'AUB AI & Data Science Lab (unpublished draft)',
      snippet: 'An unpublished lab draft on speech recognition for Lebanese Arabic when little transcribed speech is available.',
      concepts: ['speech', 'arabic', 'lebanese', 'recognition', 'limited data'],
      sections: [['abs', 'Abstract (draft)', 'Speech recognition for Lebanese Arabic has little transcribed audio to learn from. This draft compares ways to adapt a recogniser trained on other Arabic varieties using a few hours of Lebanese speech, and lists the errors that remain.']],
      ai: {
        summary: 'The draft looks at speech recognition for Lebanese Arabic, where little transcribed audio exists [abs]. It compares ways to adapt a recogniser trained on other Arabic varieties with a few hours of Lebanese speech, and lists the errors that remain [abs].',
      },
    },
  },
};

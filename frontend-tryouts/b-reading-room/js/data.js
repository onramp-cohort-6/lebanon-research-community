/* CedarScholar sample data. People, clubs and achievements are fictional; institutions and the
   public papers are real. Pages read everything from here by id (?id=...). */
window.CS_DATA = (function () {
  const me = 'karim-nassar';

  const people = [
    { id: 'karim-nassar', name: 'Karim Nassar', first: 'Karim', ini: 'KN', head: 'PhD student in Computer Science', inst: 'LAU', city: 'Byblos', field: 'NLP', interests: ['NLP', 'Arabic NLP', 'Machine learning'], ver: 1, col: '#4a4a52', connections: 84, email: 'karim.nassar@lau.edu.lb' },
    { id: 'rima-haddad', name: 'Dr. Rima Haddad', first: 'Rima', ini: 'RH', head: 'Associate Professor of Computer Science', inst: 'AUB', city: 'Beirut', field: 'NLP', ver: 6, col: '#8a4b2f', mutual: 12, orcid: true },
    { id: 'maya-khoury', name: 'Maya Khoury', first: 'Maya', ini: 'MK', head: 'Postdoctoral researcher, climate modelling', inst: 'Abroad', city: 'Montréal', field: 'Climate science', ver: 3, col: '#2f5d73', connected: true },
    { id: 'hadi-saab', name: 'Hadi Saab', first: 'Hadi', ini: 'HS', head: 'Independent researcher', inst: 'Independent', city: 'Tripoli', field: 'Bioinformatics', ver: 1, col: '#5d5a2e', mutual: 4 },
    { id: 'lea-frem', name: 'Lea Frem', first: 'Lea', ini: 'LF', head: 'PhD student, biomedical engineering', inst: 'USJ', city: 'Beirut', field: 'Biomedical engineering', ver: 0, col: '#7a3e5c', mutual: 2 },
    { id: 'omar-itani', name: 'Omar Itani', first: 'Omar', ini: 'OI', head: 'Lecturer in physics', inst: 'LU', city: 'Hadath', field: 'Quantum information', ver: 2, col: '#3d4f7a', connected: true },
    { id: 'nadine-abi-rached', name: 'Nadine Abi Rached', first: 'Nadine', ini: 'NA', head: 'Research engineer, remote sensing', inst: 'CNRS-L', city: 'Beirut', field: 'Remote sensing', ver: 4, col: '#2f6b5b', connected: true },
  ];

  const institutions = [
    { id: 'AUB', name: 'American University of Beirut', n: 214 },
    { id: 'LAU', name: 'Lebanese American University', n: 131 },
    { id: 'USJ', name: 'Université Saint-Joseph', n: 97 },
    { id: 'LU', name: 'Lebanese University', n: 88 },
    { id: 'CNRS-L', name: 'National Council for Scientific Research', n: 41 },
    { id: 'UOB', name: 'University of Balamand', n: 36 },
  ];

  /* Achievement status: ver (verified by an institution), pend (waiting), self (self-reported) */
  const achievements = {
    'rima-haddad': [
      { k: 'Publication', t: 'Code-switching in Lebanese social media text', st: 'ver', by: 'AUB', when: 'March 2026' },
      { k: 'Grant', t: 'Arabic dialect corpus for low-resource NLP', st: 'ver', by: 'AUB', when: 'January 2026' },
      { k: 'Publication', t: 'Sentiment in Arabizi product reviews', st: 'ver', by: 'AUB', when: 'October 2025' },
      { k: 'Award', t: 'Faculty teaching excellence award', st: 'ver', by: 'AUB', when: 'June 2025' },
      { k: 'Supervision', t: 'Three master’s theses in Arabic NLP', st: 'ver', by: 'AUB', when: 'May 2025' },
      { k: 'Publication', t: 'Named entities in Lebanese news transcripts', st: 'ver', by: 'AUB', when: 'February 2025' },
      { k: 'Conference talk', t: 'Tokenizing Arabizi: what Lebanese tweets teach us', st: 'pend', by: 'AUB' },
      { k: 'Peer review', t: 'Reviewer for a regional NLP workshop', st: 'self' },
    ],
    'karim-nassar': [
      { k: 'Publication', t: 'Dialect-aware tokenization for Lebanese Arabizi', st: 'ver', by: 'LAU', when: 'November 2025' },
      { k: 'Conference talk', t: 'What subword tokenizers miss in Lebanese Arabic', st: 'pend', by: 'LAU' },
    ],
  };

  /* Clubs. Fair score is computed in app.js from v and R, never typed. */
  const clubs = [
    { id: 'beirut-ai', name: 'Beirut AI Paper Reading Club', mono: 'BAI', col: '#2c4a40', v: 25, R: 4.8, members: 142, policy: 'Approval required', cad: 'Weekly, Thursdays 18:30', place: 'Beirut + online', tags: ['Machine learning', 'NLP'], founder: 'rima-haddad',
      about: 'A weekly club for machine learning and NLP papers. One paper a session, read beforehand, then discussed together at AUB and online.',
      known: { count: 7, ids: ['rima-haddad', 'nadine-abi-rached', 'omar-itani'] },
      roster: [['rima-haddad', 'Founder'], ['nadine-abi-rached', 'Member'], ['omar-itani', 'Member'], ['karim-nassar', 'Member']],
      session: { title: 'Why attention works', when: 'Thursday 18:30', where: 'AUB, College Hall, and online', host: 'rima-haddad', paper: 'attention' } },
    { id: 'diaspora-climate', name: 'Diaspora Climate Science Club', mono: 'DCS', col: '#2f4f63', v: 9, R: 4.6, members: 61, policy: 'Invite only', cad: 'Monthly', place: 'Online', tags: ['Climate', 'Earth science'],
      about: 'Lebanese climate scientists, wherever they work, reading one paper a month together online.',
      roster: [['maya-khoury', 'Member']] },
    { id: 'cedar-nlp', name: 'Cedar NLP Circle', mono: 'CNC', col: '#3b5a2e', v: 6, R: 4.7, members: 23, policy: 'Approval required', cad: 'Every two weeks', place: 'Online', tags: ['Arabic NLP'], founder: 'karim-nassar',
      about: 'A small circle reading Arabic NLP papers, from tokenization to dialects.',
      roster: [['karim-nassar', 'Founder'], ['rima-haddad', 'Admin'], ['nadine-abi-rached', 'Moderator'], ['omar-itani', 'Member'], ['maya-khoury', 'Member']] },
    { id: 'tripoli-bioinformatics', name: 'Tripoli Bioinformatics Circle', mono: 'TBC', col: '#4d4a26', v: 12, R: 4.5, members: 38, policy: 'Open', cad: 'Monthly', place: 'Tripoli', tags: ['Bioinformatics', 'Genomics'],
      about: 'Bioinformatics and genomics papers, read and discussed once a month in Tripoli.',
      roster: [['hadi-saab', 'Member']] },
    { id: 'byblos-quantum', name: 'Byblos Quantum Reading Group', mono: 'BQG', col: '#353f66', v: 1, R: 5.0, members: 9, policy: 'Open', cad: 'Monthly', place: 'Byblos', tags: ['Quantum information'],
      about: 'A small group reading quantum information papers in Byblos, once a month.',
      roster: [['omar-itani', 'Member']] },
  ];

  /* Karim's starting place in each club (founder, member) and the lab */
  const membership = { 'beirut-ai': 'member', 'cedar-nlp': 'founder', 'aub-lab': 'member' };
  const labs = [{ id: 'aub-lab', name: 'AUB AI & Data Science Lab', mono: 'AUB', col: '#5a3a2a' }];

  /* Join requests waiting for Cedar NLP Circle */
  const requests = [
    { id: 'hadi-saab', club: 'cedar-nlp', mutual: 4, msg: 'I build tools for Arabic biomedical text and would like to follow your tokenization sessions.', when: '2 hours ago' },
    { id: 'lea-frem', club: 'cedar-nlp', mutual: 2, msg: 'I’m starting a project on Arabic clinical notes and want a group that reads Arabic NLP closely.', when: 'Yesterday' },
  ];

  /* The featured paper: short, faithful excerpts of the real sections */
  const sections = [
    { id: 'abs', h: 'Abstract', ps: ['The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. The best performing models also connect the encoder and decoder through an attention mechanism. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.', 'Our model achieves 28.4 BLEU on the WMT 2014 English-to-German translation task, improving over the existing best results, including ensembles, by over 2 BLEU. On the WMT 2014 English-to-French translation task, our model establishes a new single-model state-of-the-art BLEU score of 41.8 after training for 3.5 days on eight GPUs.'] },
    { id: '3.1', h: 'Encoder and Decoder Stacks', ps: ['The encoder is composed of a stack of <i>N</i> = 6 identical layers. Each layer has two sub-layers. The first is a multi-head self-attention mechanism, and the second is a simple, position-wise fully connected feed-forward network.', 'The decoder is also composed of a stack of <i>N</i> = 6 identical layers. In addition to the two sub-layers in each encoder layer, the decoder inserts a third sub-layer, which performs multi-head attention over the output of the encoder stack.'] },
    { id: '3.2', h: 'Attention', ps: ['An attention function can be described as mapping a query and a set of key-value pairs to an output, where the query, keys, values, and output are all vectors. The output is computed as a weighted sum of the values, where the weight assigned to each value is computed by a compatibility function of the query with the corresponding key.'] },
    { id: '3.2.1', h: 'Scaled Dot-Product Attention', ps: ['We compute the dot products of the query with all keys, divide each by √<i>d</i><sub>k</sub>, and apply a softmax function to obtain the weights on the values.', 'F:Attention(<i>Q</i>, <i>K</i>, <i>V</i>) = softmax(<i>QK</i><sup>T</sup> / √<i>d</i><sub>k</sub>) <i>V</i>', 'We suspect that for large values of <i>d</i><sub>k</sub>, the dot products grow large in magnitude, pushing the softmax function into regions where it has extremely small gradients. To counteract this effect, we scale the dot products by 1/√<i>d</i><sub>k</sub>.'] },
    { id: '3.2.2', h: 'Multi-Head Attention', ps: ['Multi-head attention allows the model to jointly attend to information from different representation subspaces at different positions. With a single attention head, averaging inhibits this.', 'In this work we employ <i>h</i> = 8 parallel attention layers, or heads.'] },
    { id: '3.5', h: 'Positional Encoding', ps: ['Since our model contains no recurrence and no convolution, in order for the model to make use of the order of the sequence, we must inject some information about the relative or absolute position of the tokens in the sequence.', 'In this work, we use sine and cosine functions of different frequencies.'] },
    { id: '4', h: 'Why Self-Attention', ps: ['A self-attention layer connects all positions with a constant number of sequentially executed operations, whereas a recurrent layer requires <i>O</i>(<i>n</i>) sequential operations.', 'To improve computational performance for tasks involving very long sequences, self-attention could be restricted to considering only a neighborhood of size <i>r</i> in the input sequence.'] },
    { id: '5', h: 'Training', ps: ['We trained on the standard WMT 2014 English-German dataset consisting of about 4.5 million sentence pairs.', 'We trained our models on one machine with 8 NVIDIA P100 GPUs. The base models were trained for a total of 100,000 steps or 12 hours. The big models were trained for 300,000 steps (3.5 days).'] },
    { id: '6', h: 'Results', ps: ['On the WMT 2014 English-to-German translation task, the big transformer model outperforms the best previously reported models (including ensembles) by more than 2.0 BLEU, establishing a new state-of-the-art BLEU score of 28.4.', 'On the WMT 2014 English-to-French translation task, our big model achieves a BLEU score of 41.8, outperforming all of the previously published single models.', 'To evaluate if the Transformer can generalize to other tasks we performed experiments on English constituency parsing.'] },
    { id: '7', h: 'Conclusion', ps: ['In this work, we presented the Transformer, the first sequence transduction model based entirely on attention, replacing the recurrent layers most commonly used in encoder-decoder architectures with multi-headed self-attention.', 'We plan to extend the Transformer to problems involving input and output modalities other than text and to investigate local, restricted attention mechanisms to efficiently handle large inputs and outputs such as images, audio and video.'] },
  ];

  /* Papers. Only "attention" has the full reader; the others show their real abstract and index state. */
  const papers = [
    { id: 'attention', title: 'Attention Is All You Need', short: 'Vaswani et al., 2017', authors: 'Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin', venue: 'NeurIPS 2017', arxiv: '1706.03762', ws: 'beirut-ai', st: 'ok', reader: true, minutes: 22, lists: ['thu', 'found'] },
    { id: 'arabert', title: 'AraBERT: Transformer-based Model for Arabic Language Understanding', short: 'Antoun, Baly, Hajj, 2020', authors: 'Wissam Antoun, Fady Baly, Hazem Hajj (American University of Beirut)', venue: 'OSACT 2020', arxiv: '2003.00104', ws: 'beirut-ai', also: ['cedar-nlp'], st: 'ok', lists: ['ar'],
      abstract: ['In this paper, we pre-trained BERT specifically for the Arabic language in the pursuit of achieving the same success that BERT did for the English language.', 'The performance of AraBERT is compared to multilingual BERT from Google and other state-of-the-art approaches. The results showed that the newly developed AraBERT achieved state-of-the-art performance on most tested Arabic NLP tasks.'] },
    { id: 'bert', title: 'BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding', short: 'Devlin et al., 2019', authors: 'Jacob Devlin, Ming-Wei Chang, Kenton Lee, Kristina Toutanova', venue: 'NAACL 2019', arxiv: '1810.04805', ws: 'beirut-ai', st: 'ok', lists: ['found'],
      abstract: ['We introduce a new language representation model called BERT, which stands for Bidirectional Encoder Representations from Transformers.', 'Unlike recent language representation models, BERT is designed to pre-train deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers.'] },
    { id: 'gpt3', title: 'Language Models are Few-Shot Learners', short: 'Brown et al., 2020', authors: 'Tom B. Brown, Benjamin Mann, Nick Ryder, Melanie Subbiah and 27 others', venue: 'NeurIPS 2020', arxiv: '2005.14165', ws: 'beirut-ai', st: 'run', done: 38, pages: 112, lists: ['found'],
      abstract: ['Here we show that scaling up language models greatly improves task-agnostic, few-shot performance, sometimes even reaching competitiveness with prior state-of-the-art fine-tuning approaches.'] },
    { id: 'lora', title: 'LoRA: Low-Rank Adaptation of Large Language Models', short: 'Hu et al., 2021', authors: 'Edward J. Hu, Yelong Shen, Phillip Wallis, Zeyuan Allen-Zhu, Yuanzhi Li, Shean Wang, Lu Wang, Weizhu Chen', venue: 'ICLR 2022', arxiv: '2106.09685', ws: 'beirut-ai', st: 'fail', why: 'Text couldn’t be extracted from pages 7–9 (scanned images).', lists: [],
      abstract: ['We propose Low-Rank Adaptation, or LoRA, which freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Transformer architecture, greatly reducing the number of trainable parameters for downstream tasks.'] },
    { id: 'lab-draft', title: 'Lebanese Arabic speech recognition with limited data', short: 'Private draft', authors: 'AUB AI & Data Science Lab', venue: 'Unpublished draft', ws: 'aub-lab', st: 'ok', draft: true,
      abstract: ['A working draft from the lab on recognising spoken Lebanese Arabic when only a small amount of transcribed audio is available.'] },
  ];

  const lists = [{ id: 'all', name: 'All papers' }, { id: 'thu', name: 'Thursday’s session' }, { id: 'found', name: 'Foundations' }, { id: 'ar', name: 'Arabic NLP' }];

  /* Meaning search: ideas matched to real passages */
  const ideas = [
    { re: /order|position|sequence/i, idea: 'word order', hits: [
      { p: 'attention', s: '3.5', pre: 'Since our model contains no recurrence and no convolution, in order for the model to ', m: 'make use of the order of the sequence', post: ', we must inject some information about the relative or absolute position of the tokens in the sequence.' }] },
    { re: /attend|attention|focus|matter|relevan|weigh/i, idea: 'deciding which words matter', hits: [
      { p: 'attention', s: '3.2', pre: 'The output is computed as a ', m: 'weighted sum of the values', post: ', where the weight assigned to each value is computed by a compatibility function of the query with the corresponding key.' },
      { p: 'attention', s: '3.2.2', pre: 'Multi-head attention allows the model to ', m: 'jointly attend to information from different representation subspaces', post: ' at different positions.' }] },
    { re: /arab|dialect|morpholog/i, idea: 'Arabic language models', hits: [
      { p: 'arabert', s: 'Abstract', pre: 'In this paper, we ', m: 'pre-trained BERT specifically for the Arabic language', post: ' in the pursuit of achieving the same success that BERT did for the English language.' }] },
    { re: /bidirect|both sides|left and right|pre-?train|context/i, idea: 'reading context from both sides', hits: [
      { p: 'bert', s: 'Abstract', pre: 'BERT is designed to pre-train deep bidirectional representations from unlabeled text by ', m: 'jointly conditioning on both left and right context', post: ' in all layers.' }] },
    { re: /few|example|scal|bigger/i, idea: 'learning from a few examples', hits: [
      { p: 'gpt3', s: 'Abstract', note: '38 of 112 pages indexed so far', pre: 'Here we show that ', m: 'scaling up language models greatly improves task-agnostic, few-shot performance', post: ', sometimes even reaching competitiveness with prior state-of-the-art fine-tuning approaches.' }] },
    { re: /translat|bleu|result/i, idea: 'translation quality', hits: [
      { p: 'attention', s: '6', pre: 'On the WMT 2014 English-to-German translation task, the big transformer model outperforms the best previously reported models (including ensembles) by more than 2.0 BLEU, ', m: 'establishing a new state-of-the-art BLEU score of 28.4', post: '.' }] },
  ];

  /* AI help on the featured paper: accurate to the real paper, each sentence tied to its section */
  const modes = [
    { id: 'summary', label: 'Summary', d: 'The paper in a few sentences' },
    { id: 'plain', label: 'Plain English', d: 'No jargon, for any field' },
    { id: 'technical', label: 'Technical', d: 'The method, the equation, the design choices' },
    { id: 'gaps', label: 'Gaps & limits', d: 'What the paper doesn’t show' },
    { id: 'ask', label: 'Ask', d: 'Your question, answered from the text' },
  ];
  const answers = {
    summary: [
      ['The paper introduces the Transformer, a model for tasks like translation that drops recurrence and convolutions and relies entirely on attention.', '7'],
      ['Its encoder and decoder are each a stack of 6 identical layers, built from multi-head self-attention and a small feed-forward network.', '3.1'],
      ['Because nothing in it reads words in sequence, positional encodings tell the model where each word sits.', '3.5'],
      ['\n'],
      ['It reached 28.4 BLEU on WMT 2014 English to German and 41.8 BLEU on English to French,', '6'],
      ['training on 8 P100 GPUs, the big model for 3.5 days.', '5'],
    ],
    plain: [
      ['Older translation models read a sentence one word at a time, like a note passed down a line. The Transformer looks at every word at once and lets each word decide which other words matter to it. That weighing is what the paper calls attention.', '3.2'],
      ['It runs several of these weighings side by side, so different ones can pick up different kinds of links between words.', '3.2.2'],
      ['Since it reads everything at once, each word gets a position stamp so the order isn’t lost.', '3.5'],
      ['\n'],
      ['The payoff: better translation scores than earlier models', '6'],
      ['and faster training, because the work runs in parallel instead of word by word.', '4'],
      ['\n'],
      ['For Thursday, be ready to say in your own words what a query, a key and a value are.', '3.2'],
    ],
    technical: [
      ['Scaled dot-product attention computes softmax(QKᵀ/√dₖ)V. The 1/√dₖ factor keeps large dot products from pushing the softmax into regions with extremely small gradients.', '3.2.1'],
      ['Multi-head attention runs h = 8 heads in parallel on separate projections of the queries, keys and values, then concatenates them, so the model can attend to different representation subspaces at different positions.', '3.2.2'],
      ['\n'],
      ['Encoder and decoder each stack N = 6 layers; each decoder layer adds a sub-layer that attends over the encoder’s output.', '3.1'],
      ['Sine and cosine positional encodings carry word order.', '3.5'],
      ['A self-attention layer links all positions in a constant number of sequential operations, where a recurrent layer needs O(n).', '4'],
    ],
    gaps: [
      ['Self-attention compares every position with every other, so its cost per layer grows with the square of the sequence length. The authors note this and suggest restricting attention to a neighbourhood for very long inputs.', '4'],
      ['\n'],
      ['The evaluation covers translation (WMT 2014 English to German and English to French) and English constituency parsing only.', '6'],
      ['Inputs other than text, such as images, audio and video, are left as future work.', '7'],
    ],
  };
  const steps = { summary: ['abs', '3.1', '6'], plain: ['3.2', '3.5', '6'], technical: ['3.2.1', '3.2.2', '4'], gaps: ['4', '6', '7'] };
  const suggestions = ['Why divide by √dₖ?', 'How long did training take?', 'What does multi-head attention add?'];
  const askRules = [
    [/√|sqrt|divide|scal/i, [['When dₖ is large, the dot products grow large and push the softmax into regions with extremely small gradients. Dividing by √dₖ counteracts that.', '3.2.1']]],
    [/limit|weak|quadratic|cost|long seq|memory/i, [['Self-attention compares every position with every other, so very long inputs get expensive. The authors suggest restricting attention to a neighbourhood of size r.', '4']]],
    [/train|gpu|hours|days|p100|how long/i, [['On one machine with 8 NVIDIA P100 GPUs. The base models trained for 100,000 steps, about 12 hours; the big models for 300,000 steps, 3.5 days.', '5']]],
    [/head|multi/i, [['Instead of one attention function, the model runs 8 heads in parallel on different projections and combines them. With a single head, averaging blurs things together; several heads can attend to different kinds of information at different positions.', '3.2.2']]],
    [/order|position/i, [['The model has no recurrence or convolution, so it adds positional encodings, built from sine and cosine functions, to tell it where each token sits.', '3.5']]],
    [/bleu|result|score|translat/i, [['28.4 BLEU on WMT 2014 English to German, more than 2 BLEU above the best earlier results, and 41.8 BLEU on English to French.', '6']]],
    [/layer|encoder|decoder|stack/i, [['Both the encoder and the decoder are stacks of 6 identical layers. The decoder adds a third sub-layer that attends over the encoder’s output.', '3.1']]],
  ];
  const askFallback = [['I couldn’t find a direct answer to that in this paper. The closest passages are on how attention works', '3.2'], ['and why the authors chose self-attention.', '4']];

  /* Notifications: history, newest first. Unread ones are the first two until read. */
  const notifications = [
    { id: 'n-requests', who: ['hadi-saab', 'lea-frem'], html: '<b>Hadi Saab</b> and <b>Lea Frem</b> asked to join <b>Cedar NLP Circle</b>', when: '2 h ago', href: 'members.html?id=cedar-nlp', unread: true },
    { id: 'n-focus', who: ['rima-haddad'], html: '<b>Dr. Rima Haddad</b> set Thursday’s focus paper: <i>Attention Is All You Need</i>', when: 'Yesterday', href: 'club.html?id=beirut-ai', unread: true },
    { id: 'n-indexed', icon: 'check', html: '<b>AraBERT</b> and <b>BERT</b> are indexed in Beirut AI Paper Reading Club', when: 'Yesterday', href: 'library.html?ws=beirut-ai' },
    { id: 'n-nadine', who: ['nadine-abi-rached'], html: '<b>Nadine Abi Rached</b> accepted your connection request', when: 'Monday', href: 'profile.html?id=nadine-abi-rached' },
    { id: 'n-verified', icon: 'seal', html: 'AUB verified a publication by <b>Dr. Rima Haddad</b>: “Code-switching in Lebanese social media text”', when: 'Mar 2026', href: 'profile.html?id=rima-haddad' },
  ];

  return { me, people, institutions, achievements, clubs, membership, labs, requests, sections, papers, lists, ideas, modes, answers, steps, suggestions, askRules, askFallback, notifications, M: 10, C: 4.1, quotaMax: 20, quotaStart: 3 };
})();

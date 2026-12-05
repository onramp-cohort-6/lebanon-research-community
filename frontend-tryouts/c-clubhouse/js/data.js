/* CedarScholar sample data. A classic script that sets one global, window.CS_DATA,
   so every page works from file:// with no fetch. People and their achievements are fictional;
   the institutions and the public papers are real. Fair scores are never stored: js/app.js computes
   them from v (number of ratings) and R (their average). */
window.CS_DATA = (() => {
  const M = 10, C = 4.1; // fair score = v/(v+M)·R + M/(v+M)·C, where C is the platform average

  // The signed-in user comes first. st: verified | pending | self
  const PEOPLE = [
    { id: 'karim-nassar', name: 'Karim Nassar', ini: 'KN', col: 'cedar', headline: 'PhD student in Computer Science', inst: 'LAU', city: 'Byblos', field: 'Computer science', me: true, connections: 84,
      interests: ['NLP', 'Arabic NLP', 'Machine learning'],
      ach: [
        { type: 'Publication', title: 'Dialect identification for Lebanese Arabic tweets', st: 'verified', by: 'LAU', when: 'Sep 2026' },
        { type: 'Conference talk', title: 'Transfer learning for low-resource Arabic dialects', st: 'pending', by: 'LAU' }
      ] },
    { id: 'rima-haddad', name: 'Dr. Rima Haddad', ini: 'RH', col: 'sea', headline: 'Associate Professor of Computer Science', inst: 'AUB', city: 'Beirut', field: 'NLP', links: true,
      interests: ['NLP', 'Arabic dialects', 'Teaching'], mutual: 12, mutualIds: ['nadine-abi-rached', 'omar-itani', 'lea-frem'],
      ach: [
        { type: 'Publication', title: 'Code-switching in Lebanese social media text', st: 'verified', by: 'AUB', when: 'Oct 2026', fresh: true },
        { type: 'Grant', title: 'Dialect-aware language tools for Lebanese Arabic', st: 'verified', by: 'AUB', when: 'Jun 2026' },
        { type: 'Publication', title: 'A small benchmark for Arabizi transliteration', st: 'verified', by: 'AUB', when: 'Mar 2026' },
        { type: 'Award', title: 'Faculty teaching award', st: 'verified', by: 'AUB', when: 'Dec 2025' },
        { type: 'Supervision', title: "Master's thesis on Arabic sentiment analysis", st: 'verified', by: 'AUB', when: 'Sep 2025' },
        { type: 'Workshop', title: 'Co-organiser of a regional Arabic NLP workshop', st: 'verified', by: 'AUB', when: 'May 2025' },
        { type: 'Conference talk', title: 'Reading groups as a way to teach NLP', st: 'pending', by: 'AUB' },
        { type: 'Peer review', title: 'Reviewer for an NLP workshop', st: 'self' }
      ] },
    { id: 'maya-khoury', name: 'Maya Khoury', ini: 'MK', col: 'clay', headline: 'Postdoctoral researcher, climate modelling', inst: '', city: 'Montréal', abroad: true, field: 'Climate science', mutual: 5,
      interests: ['Climate models', 'Rainfall', 'Eastern Mediterranean'],
      ach: [
        { type: 'Publication', title: 'Heatwave trends over the Levant in regional climate models', st: 'verified', by: 'AUB', when: 'Aug 2026' },
        { type: 'Dataset', title: 'A gridded rainfall record for Lebanon, 1990 to 2020', st: 'verified', by: 'AUB', when: 'Feb 2026' },
        { type: 'Thesis', title: 'Rainfall variability over the Eastern Mediterranean', st: 'verified', by: 'AUB', when: 'Jun 2025' }
      ] },
    { id: 'hadi-saab', name: 'Hadi Saab', ini: 'HS', col: 'saffron', headline: 'Independent researcher', inst: 'Independent', city: 'Tripoli', field: 'Bioinformatics', mutual: 2,
      interests: ['Genomics', 'Text mining'],
      ach: [
        { type: 'Talk', title: 'Mining biomedical abstracts on a laptop', st: 'verified', by: 'UOB', when: 'Apr 2026' },
        { type: 'Software', title: 'An open-source tool for biomedical text mining', st: 'self' }
      ] },
    { id: 'lea-frem', name: 'Lea Frem', ini: 'LF', col: 'plum', headline: 'PhD student, biomedical engineering', inst: 'USJ', city: 'Beirut', field: 'Biomedical engineering', mutual: 4,
      interests: ['Signal processing', 'Clinical NLP'],
      ach: [
        { type: 'Publication', title: 'Denoising ECG signals with small wavelet models', st: 'pending', by: 'USJ' },
        { type: 'Poster', title: 'Arabic clinical notes as a source of patient history', st: 'self' }
      ] },
    { id: 'omar-itani', name: 'Omar Itani', ini: 'OI', col: 'slate', headline: 'Lecturer in physics', inst: 'LU', city: 'Hadath', field: 'Quantum information',
      interests: ['Quantum information', 'Teaching physics'],
      ach: [
        { type: 'Publication', title: 'Entanglement witnesses for two-qubit noise models', st: 'verified', by: 'LU', when: 'Mar 2026' },
        { type: 'Course', title: 'Introduction to quantum information', st: 'verified', by: 'LU', when: 'Sep 2025' }
      ] },
    { id: 'nadine-abi-rached', name: 'Nadine Abi Rached', ini: 'NA', col: 'cedar', headline: 'Research engineer, remote sensing', inst: 'CNRS-L', city: 'Beirut', field: 'Remote sensing',
      interests: ['Remote sensing', 'Wildfires', 'Land cover'],
      ach: [
        { type: 'Publication', title: 'Mapping coastal change in Lebanon from Sentinel-2 imagery', st: 'verified', by: 'CNRS-L', when: 'Jul 2026' },
        { type: 'Dataset', title: 'Land cover labels for Mount Lebanon', st: 'verified', by: 'CNRS-L', when: 'Apr 2026' },
        { type: 'Grant', title: 'Wildfire risk mapping for northern Lebanon', st: 'verified', by: 'CNRS-L', when: 'Jan 2026' },
        { type: 'Talk', title: 'Remote sensing for forest fire monitoring', st: 'verified', by: 'CNRS-L', when: 'Oct 2025' }
      ] },
    // Members of Cedar NLP Circle who are not in the main directory
    { id: 'sami-aoun', name: 'Sami Aoun', ini: 'SA', col: 'saffron', headline: 'MSc student, computer science', inst: 'LAU', city: 'Byblos', field: 'NLP', extra: true, interests: ['NLP'], ach: [] },
    { id: 'joelle-matar', name: 'Joelle Matar', ini: 'JM', col: 'plum', headline: 'Research assistant, NLP', inst: 'AUB', city: 'Beirut', field: 'NLP', extra: true, interests: ['Arabic NLP'],
      ach: [{ type: 'Dataset', title: 'Annotated Lebanese Arabic product reviews', st: 'verified', by: 'AUB', when: 'May 2026' }] },
    { id: 'tarek-hamdan', name: 'Tarek Hamdan', ini: 'TH', col: 'clay', headline: 'PhD student, linguistics', inst: 'LU', city: 'Hadath', field: 'Linguistics', extra: true, interests: ['Phonology'], ach: [] }
  ];
  const ME = 'karim-nassar';
  // Karim's connections at the start (they are also Dr. Rima Haddad's mutual connections)
  const CONNECTED = ['nadine-abi-rached', 'omar-itani', 'lea-frem'];

  // Verified achievements in the last 12 months (sample counts)
  const INST = [
    { id: 'AUB', name: 'American University of Beirut', n: 214 },
    { id: 'LAU', name: 'Lebanese American University', n: 131 },
    { id: 'USJ', name: 'Université Saint-Joseph', n: 97 },
    { id: 'LU', name: 'Lebanese University', n: 88 },
    { id: 'CNRS-L', name: 'National Council for Scientific Research', n: 41 },
    { id: 'UOB', name: 'University of Balamand', n: 36 }
  ];
  const FIELDS = ['NLP', 'Climate science', 'Bioinformatics', 'Biomedical engineering', 'Quantum information', 'Remote sensing', 'Computer science'];
  const CITIES = ['Beirut', 'Byblos', 'Tripoli', 'Hadath', 'Abroad'];

  const POLICY = {
    approval: { label: 'Approval required', icon: 'user-plus' },
    invite: { label: 'Invite only', icon: 'mail' },
    open: { label: 'Open to join', icon: 'door' }
  };

  // Karim's relationship at the start: beirut-ai member, cedar-nlp founder, the rest not joined
  const CLUBS = [
    { id: 'beirut-ai', name: 'Beirut AI Paper Reading Club', short: 'Beirut AI', mono: 'BA', col: 'sea', v: 25, R: 4.8, members: 142, policy: 'approval',
      cadence: 'Weekly, Thursdays 18:30', place: 'Beirut + online', tags: ['Machine learning', 'NLP'], founder: 'rima-haddad', start: 'member',
      known: ['nadine-abi-rached', 'omar-itani', 'lea-frem'], knownCount: 7,
      about: 'We read one machine learning paper a week, slowly and together. Students are welcome, and every session has a host who walks through the hard parts.',
      session: { day: 'Thu', date: '10', mon: 'Dec', long: 'Thursday 10 December', time: '18:30', title: 'Why attention works', host: 'rima-haddad', paper: 'attention', place: 'AUB, College Hall', online: true, going: 24, goingKnown: ['nadine-abi-rached', 'omar-itani'] } },
    { id: 'diaspora-climate', name: 'Diaspora Climate Science Club', short: 'Diaspora Climate', mono: 'DC', col: 'clay', v: 9, R: 4.6, members: 61, policy: 'invite',
      cadence: 'Monthly', place: 'Online', tags: ['Climate', 'Earth science'], founder: 'maya-khoury', start: 'none',
      known: ['maya-khoury', 'nadine-abi-rached'], knownCount: 2,
      about: 'Lebanese climate and Earth scientists, abroad and at home, reading one paper a month together online.' },
    { id: 'cedar-nlp', name: 'Cedar NLP Circle', short: 'Cedar NLP', mono: 'CN', col: 'cedar', v: 6, R: 4.7, members: 23, policy: 'approval',
      cadence: 'Every two weeks', place: 'Online', tags: ['Arabic NLP'], founder: 'karim-nassar', start: 'founder',
      known: ['nadine-abi-rached'], knownCount: 1,
      about: 'A small circle reading Arabic NLP papers every two weeks, with a soft spot for Lebanese and other dialects.',
      session: { day: 'Tue', date: '15', mon: 'Dec', long: 'Tuesday 15 December', time: '19:00', title: 'Reading AraBERT together', host: 'karim-nassar', paper: 'arabert', place: 'Online', online: true, going: 9, goingKnown: ['nadine-abi-rached'] } },
    { id: 'tripoli-bioinformatics', name: 'Tripoli Bioinformatics Circle', short: 'Tripoli Bioinformatics', mono: 'TB', col: 'saffron', v: 12, R: 4.5, members: 38, policy: 'open',
      cadence: 'Monthly', place: 'Tripoli', tags: ['Bioinformatics', 'Genomics'], founder: 'hadi-saab', start: 'none',
      known: ['hadi-saab'], knownCount: 1,
      about: 'Bioinformatics and genomics papers, read once a month in Tripoli. Open to anyone curious.' },
    { id: 'byblos-quantum', name: 'Byblos Quantum Reading Group', short: 'Byblos Quantum', mono: 'BQ', col: 'plum', v: 1, R: 5.0, members: 9, policy: 'open',
      cadence: 'Monthly', place: 'Byblos', tags: ['Quantum information'], founder: 'omar-itani', start: 'none',
      known: ['omar-itani'], knownCount: 1,
      about: 'A new monthly group in Byblos working through quantum information papers.' }
  ];

  // Workspaces that are not clubs. Club workspaces come from the clubs Karim belongs to.
  const SPACES = [
    { id: 'personal', name: 'Personal', short: 'Personal', mono: 'KN', col: 'ink', kind: 'Personal', role: 'Owner' },
    { id: 'aub-ai-lab', name: 'AUB AI & Data Science Lab', short: 'AUB AI Lab', mono: 'AL', col: 'slate', kind: 'Lab', role: 'Member' }
  ];

  // Cedar NLP Circle: join requests and the first members shown (Karim founded it)
  const REQUESTS = [
    { id: 'lea-frem', msg: 'I work with Arabic clinical notes at USJ and want to learn the NLP side properly.' },
    { id: 'maya-khoury', msg: "I'm building a dataset of Arabic climate news and would love a group to read the methods with." },
    { id: 'hadi-saab', msg: 'Independent researcher in Tripoli. I mine biomedical papers and want to follow the online sessions.' }
  ];
  const MEMBERS = [
    { id: 'karim-nassar', role: 'Admin' }, { id: 'nadine-abi-rached', role: 'Moderator' },
    { id: 'sami-aoun', role: 'Member' }, { id: 'joelle-matar', role: 'Member' }, { id: 'tarek-hamdan', role: 'Member' }
  ];

  // Papers: real public papers, plus one fictional lab draft. sum: a short summary that uses only the abstract.
  const PAPERS = {
    attention: { title: 'Attention Is All You Need', by: 'Vaswani et al.', year: 2017, ref: 'arXiv 1706.03762', url: 'https://arxiv.org/abs/1706.03762', full: true,
      abs: 'The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. The authors propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.' },
    arabert: { title: 'AraBERT: Transformer-based Model for Arabic Language Understanding', by: 'Antoun, Baly, Hajj (AUB)', year: 2020, ref: 'arXiv 2003.00104', url: 'https://arxiv.org/abs/2003.00104',
      abs: 'Pre-trains BERT specifically for the Arabic language and evaluates it on Arabic sentiment analysis, named entity recognition and question answering.',
      sum: 'AraBERT is BERT pre-trained for Arabic {abs}. The authors test it on three kinds of Arabic tasks: sentiment analysis, named entity recognition and question answering {abs}.' },
    bert: { title: 'BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding', by: 'Devlin et al.', year: 2019, ref: 'arXiv 1810.04805', url: 'https://arxiv.org/abs/1810.04805',
      abs: 'Pre-trains deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers. The pre-trained model can be fine-tuned with one additional output layer for a wide range of tasks.',
      sum: 'BERT learns from unlabeled text by reading the context on both sides of each word, in every layer {abs}. After pre-training, one extra output layer is enough to fine-tune it for many different tasks {abs}.' },
    gpt3: { title: 'Language Models are Few-Shot Learners', by: 'Brown et al.', year: 2020, ref: 'arXiv 2005.14165', url: 'https://arxiv.org/abs/2005.14165',
      abs: 'Trains GPT-3, an autoregressive language model with 175 billion parameters, and tests it in the few-shot setting, where tasks are given as text with a few examples and no gradient updates.',
      sum: 'GPT-3 is a language model with 175 billion parameters {abs}. It is tested on tasks described in plain text with a few examples, without any fine-tuning {abs}.' },
    lora: { title: 'LoRA: Low-Rank Adaptation of Large Language Models', by: 'Hu et al.', year: 2021, ref: 'arXiv 2106.09685', url: 'https://arxiv.org/abs/2106.09685',
      abs: 'Freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Transformer, greatly reducing the number of trainable parameters for downstream tasks.',
      sum: 'LoRA keeps the pre-trained weights frozen and adds small trainable low-rank matrices to each Transformer layer {abs}. That greatly cuts the number of parameters to train for each new task {abs}.' },
    'lab-draft': { title: 'Lebanese Arabic speech recognition with limited data', by: 'AUB AI & Data Science Lab', year: 'Private draft', ref: 'Not published',
      abs: 'A lab draft on recognising Lebanese Arabic speech when only a small amount of transcribed audio is available.',
      sum: 'This draft is about recognising Lebanese Arabic speech when there is only a little transcribed audio to learn from {abs}.' }
  };
  // Each workspace's library. st: indexed | indexing | failed
  const LIB = {
    'beirut-ai': [
      { id: 'attention', st: 'indexed', focus: true, lists: ['thursday', 'foundations'] },
      { id: 'arabert', st: 'indexed', isNew: true, lists: ['arabic'] },
      { id: 'bert', st: 'indexed', isNew: true, lists: ['foundations'] },
      { id: 'gpt3', st: 'indexing', done: 38, total: 112, lists: [] },
      { id: 'lora', st: 'failed', reason: "Text couldn't be extracted from pages 7–9 (scanned images).", lists: [] }
    ],
    'cedar-nlp': [{ id: 'arabert', st: 'indexed', focus: true, lists: [] }, { id: 'bert', st: 'indexed', lists: [] }],
    'aub-ai-lab': [{ id: 'lab-draft', st: 'indexed', lists: [] }],
    personal: []
  };
  const LISTS = [['all', 'All'], ['thursday', "Thursday's reading"], ['foundations', 'Foundations'], ['arabic', 'Arabic NLP']];
  // Meaning search, simulated: which papers a query is close to
  const MEANING = [
    [/arab|leban|dialect/i, ['arabert', 'lab-draft']],
    [/fine.?tun|adapt|cheap|efficien|low.?rank|fewer param/i, ['lora']],
    [/attention|transformer|translat|word order|position|recurren/i, ['attention', 'bert', 'arabert']],
    [/pre.?train|masked|bidirection|context/i, ['bert', 'arabert']],
    [/few.?shot|prompt|large language|scale|gpt/i, ['gpt3']],
    [/speech|audio|asr|voice/i, ['lab-draft']]
  ];

  // The featured paper: real section excerpts, and AI answers that use only facts from the paper.
  // {id} in an answer is a citation to that section.
  const SECS = [
    { id: 'abs', n: 'Abstract', s: 'Abstract' },
    { id: 's31', n: '3.1 Encoder and Decoder Stacks', s: '§3.1', t: 'The encoder is a stack of N = 6 identical layers. Each layer has two sub-layers: multi-head self-attention, and a simple, position-wise fully connected feed-forward network, each wrapped in a residual connection followed by layer normalization. The decoder is also a stack of N = 6 identical layers, with a third sub-layer that performs multi-head attention over the output of the encoder stack. Masking stops a position from attending to later positions.' },
    { id: 's32', n: '3.2 Attention', s: '§3.2', t: 'An attention function maps a query and a set of key-value pairs to an output. The output is a weighted sum of the values, where the weight given to each value comes from how compatible the query is with the matching key.' },
    { id: 's321', n: '3.2.1 Scaled Dot-Product Attention', s: '§3.2.1', t: 'The dot products of the query with all keys are each divided by √dk, and a softmax turns them into the weights on the values: Attention(Q, K, V) = softmax(QKᵀ / √dk) V. For large dk the dot products grow large in magnitude, pushing the softmax into regions with extremely small gradients; the scaling counteracts this.' },
    { id: 's322', n: '3.2.2 Multi-Head Attention', s: '§3.2.2', t: 'Instead of a single attention function, queries, keys and values are projected h times with different learned projections, and attention runs on each projection in parallel; the outputs are concatenated and projected again. This lets the model jointly attend to information from different representation subspaces at different positions. The paper uses h = 8 heads.' },
    { id: 's35', n: '3.5 Positional Encoding', s: '§3.5', t: 'Because the model has no recurrence and no convolution, it needs information about the position of each token. Positional encodings, sine and cosine functions of different frequencies, are added to the input embeddings. Learned positional embeddings gave nearly identical results; the sinusoidal version was chosen because it may allow the model to extrapolate to sequences longer than those seen in training.' },
    { id: 's4', n: '4 Why Self-Attention', s: '§4', t: 'Self-attention connects all positions with a constant number of sequentially executed operations, where a recurrent layer needs O(n). It is faster than a recurrent layer when the sequence length n is smaller than the representation dimension d. For very long sequences, self-attention could be restricted to a neighbourhood around each position, which the authors plan to investigate in future work.' },
    { id: 's5', n: '5 Training', s: '§5', t: 'Training used WMT 2014 English-German (about 4.5 million sentence pairs) and the larger WMT 2014 English-French (36 million sentences), on one machine with 8 NVIDIA P100 GPUs. The base models trained for 100,000 steps, about 12 hours; the big models for 300,000 steps, 3.5 days.' },
    { id: 's6', n: '6 Results', s: '§6', t: 'On WMT 2014 English-to-German, the big Transformer reaches 28.4 BLEU, more than 2.0 BLEU above the best previously reported models, ensembles included. On English-to-French it reaches 41.8 BLEU, at a fraction of the training cost of the best earlier models. It also performs well on English constituency parsing.' },
    { id: 's7', n: '7 Conclusion', s: '§7', t: 'The Transformer is the first sequence transduction model based entirely on attention, replacing the recurrent layers most commonly used in encoder-decoder architectures with multi-headed self-attention. The authors plan to apply it to problems with inputs and outputs other than text, such as images, audio and video.' }
  ];
  const MODES = [['summary', 'Summary'], ['plain', 'Plain English'], ['technical', 'Technical'], ['gaps', 'Gaps & limits'], ['ask', 'Ask this paper']];
  const ANS = {
    summary: 'The Transformer translates text with attention alone, dropping recurrence and convolutions {abs}. Its encoder and decoder are each a stack of 6 layers built from multi-head self-attention and a small feed-forward network {s31}. Positional encodings give it word order {s35}. It reached 28.4 BLEU on English-to-German and 41.8 on English-to-French {s6}, and the big model trained in 3.5 days on 8 P100 GPUs {s5}.',
    plain: 'Older translation systems read a sentence one word at a time. The Transformer looks at all the words at once and learns which words matter to each other: that is attention {s32}. Since it no longer reads in order, each word gets a small signal saying where it sits {s35}. Reading everything at once makes training much faster on graphics cards {s4}, and its translations beat the best systems of the time {s6}.',
    technical: 'Scaled dot-product attention computes softmax(QKᵀ/√dk)V; the 1/√dk factor stops large dot products from pushing the softmax into regions with tiny gradients {s321}. Multi-head attention runs h = 8 projected attention functions in parallel and concatenates them {s322}. Encoder and decoder are N = 6 layers with residual connections and layer normalization, and the decoder masks later positions {s31}. Self-attention needs a constant number of sequential operations per layer, against O(n) for a recurrent layer {s4}.',
    gaps: "Self-attention's cost grows with the square of the sequence length; for very long inputs the paper suggests limiting attention to a neighbourhood and leaves that to future work {s4}. The evaluation covers translation and English constituency parsing only {s6}. The sinusoidal encodings 'may' extrapolate to longer sequences: the paper gives this as a reason for the choice, not a measured result {s35}. Inputs beyond text, such as images, audio and video, are named as future work {s7}."
  };
  // What the AI says it is reading before it answers
  const STEPS = {
    summary: ['Reading the abstract…', 'Reading §3 Model Architecture…', 'Checking §6 Results…'],
    plain: ['Reading §3.2 Attention…', 'Reading §3.5 Positional Encoding…', 'Putting it in plain words…'],
    technical: ['Reading §3.2.1 Scaled Dot-Product Attention…', 'Reading §3.2.2 Multi-Head Attention…', 'Reading §4 Why Self-Attention…'],
    gaps: ['Reading §4 Why Self-Attention…', 'Checking §6 Results…', 'Reading §7 Conclusion…'],
    ask: ['Searching this paper…', 'Reading the closest passages…']
  };
  // Ask this paper: the first pattern that matches the question picks the answer
  const ASK = [
    [/scal|√|sqrt|root|divide/i, 'Without scaling, dot products grow large when dk is large, which pushes the softmax into regions with extremely small gradients. Dividing by √dk keeps the values in a range where learning still works {s321}.'],
    [/position|order|sinus/i, 'The model has no recurrence or convolution, so it gets word order from positional encodings: sine and cosine functions of different frequencies added to the input embeddings {s35}. Learned positions gave nearly identical results {s35}.'],
    [/train|gpu|long|hours|days|cost/i, 'Training ran on one machine with 8 NVIDIA P100 GPUs. The base models trained for about 12 hours and the big model for 3.5 days {s5}, a fraction of the training cost of the best earlier models {s6}.'],
    [/bleu|result|score|translat|accura/i, 'The big model scored 28.4 BLEU on WMT 2014 English-to-German and 41.8 BLEU on English-to-French {s6}. The English-to-German result beat the best earlier models, ensembles included, by more than 2 BLEU {s6}.'],
    [/head|multi/i, 'Multi-head attention runs several attention functions in parallel on different learned projections, 8 heads in the paper, and joins their outputs {s322}. That lets the model attend to information from different representation subspaces at different positions {s322}.'],
    [/layer|encoder|decoder|stack|architect/i, 'Both the encoder and the decoder are stacks of 6 identical layers {s31}. Each encoder layer has multi-head self-attention and a feed-forward network; the decoder adds a third sub-layer that attends over the encoder output {s31}.'],
    [/why|recurr|rnn|lstm|parallel|faster/i, 'Self-attention links every position to every other in a constant number of sequential steps, where a recurrent layer needs one step per position {s4}. That makes training far more parallel, and §4 notes it is faster than recurrence when the sequence is shorter than the representation dimension {s4}.']
  ];
  const ASK_DEFAULT = "This paper doesn't answer that directly. The closest passage explains how attention weighs each value by how well a query matches its key {s32}.";
  const SUGG = ['Why divide by √dk?', 'How long did training take?', 'What does multi-head attention add?'];
  // Karim has used 17 of his 20 questions this hour
  const QUOTA = { max: 20, left: 3, windowMin: 60, usedMinAgo: 40 };

  // Notifications at the start (the newest first)
  const NOTIFS = [
    { id: 'n-requests', icon: 'user-plus', text: '3 people asked to join Cedar NLP Circle', href: 'members.html?id=cedar-nlp', when: '2h', unread: true },
    { id: 'n-verified', icon: 'shield-check', text: 'AUB verified Dr. Rima Haddad’s publication “Code-switching in Lebanese social media text”', href: 'profile.html?id=rima-haddad', when: '1d', unread: true },
    { id: 'n-indexed', icon: 'check-circle', text: 'AraBERT and BERT are ready to read in Beirut AI Paper Reading Club', href: 'library.html?ws=beirut-ai', when: '1d' },
    { id: 'n-session', icon: 'calendar', text: 'Thursday 18:30: Why attention works, hosted by Dr. Rima Haddad', href: 'club.html?id=beirut-ai', when: '3d' }
  ];

  // Where Karim stopped reading (continue where you left off)
  const READING = { paper: 'attention', ws: 'beirut-ai', pct: 40, at: '§3.2 Attention', sec: 's32' };

  return { M, C, PEOPLE, ME, CONNECTED, INST, FIELDS, CITIES, POLICY, CLUBS, SPACES, REQUESTS, MEMBERS, PAPERS, LIB, LISTS, MEANING,
    SECS, MODES, ANS, STEPS, ASK, ASK_DEFAULT, SUGG, QUOTA, NOTIFS, READING };
})();

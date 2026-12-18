#!/usr/bin/env python3
import json
import re
import sys

LET = 'ABCD'

CLOZE_SENT = [
    ('Every Saturday morning, a group of students in our town meets at the old car park, ', 'which', ['which', 'who', 'where', 'whose'], 'grammar', 'relative pronoun'),
    ('has recently been turned into a community garden. The project was ', 'set up', ['set up', 'set off', 'set out', 'set back'], 'vocabulary', 'phrasal verb'),
    ('by a teacher who wanted young people to spend less time on their phones. ', 'Instead', ['Instead', 'Although', 'Unless', 'Despite'], 'grammar', 'connector'),
    ('of scrolling online, the volunteers now grow vegetables and share them with ', 'elderly', ['elderly', 'elder', 'eldest', 'old-aged'], 'vocabulary', 'word form'),
    ('neighbours. The garden has also become a place where people of all ages can ', 'make', ['make', 'do', 'take', 'have'], 'vocabulary', 'collocation'),
    ('friends and learn practical skills that schools rarely teach. ', 'Thanks to', ['Thanks to', 'In spite of', 'Instead of', 'Apart from'], 'grammar', 'connector'),
]
CLOZE_TAIL = 'the success of the project, the town council plans to open two more gardens next year.'

POSTER = {
    'notice': {
        'kind': 'advertisement', 'title': 'JOIN THE GREEN SCHOOL ENGLISH CLUB!', 'subtitle': 'Speak, share and grow with us',
        'blocks': [
            ('heading', 'Why join?'),
            ('bullet', 'Practise speaking with students (1) ______ love English as much as you do.', 'who', ['who', 'which', 'whom', 'whose'], 'grammar', 'relative pronoun'),
            ('bullet', 'Take part (2) ______ debates, quizzes and drama nights every month.', 'in', ['in', 'on', 'at', 'of'], 'grammar', 'preposition'),
            ('bullet', 'Build the (3) ______ you need to speak in public.', 'confidence', ['confidence', 'confident', 'confidently', 'confide'], 'vocabulary', 'word form'),
            ('heading', 'How to sign up'),
            ('text', 'Fill in the form (4) ______ in the school library before 20 March.', 'available', ['available', 'availability', 'availably', 'avail'], 'vocabulary', 'word form'),
            ('text', 'Members who attend regularly will (5) ______ a certificate at the end of the term.', 'be given', ['be given', 'give', 'giving', 'have given'], 'grammar', 'passive voice'),
            ('text', 'Do not miss this (6) ______ to improve your English!', 'chance', ['chance', 'luck', 'fortune', 'occasion'], 'vocabulary', 'word choice'),
        ],
        'footer': 'Contact: englishclub@example.com · Room 204, every Friday 4:30 pm',
    },
    'leaflet': {
        'kind': 'leaflet', 'title': 'STAY SAFE ONLINE', 'subtitle': 'A quick guide for students',
        'blocks': [
            ('text', 'Young people spend (1) ______ time online than ever before, so safety matters.', 'more', ['more', 'much', 'many', 'most'], 'grammar', 'comparison'),
            ('heading', 'Protect your accounts'),
            ('bullet', 'Use (2) ______ number of different passwords for different sites.', 'a large', ['a large', 'a great deal of', 'much', 'a little'], 'grammar', 'quantifier'),
            ('bullet', 'Never (3) ______ personal details with strangers.', 'share', ['share', 'sharing', 'to share', 'shared'], 'grammar', 'verb form'),
            ('heading', 'Think before you post'),
            ('bullet', '(4) ______ addition to photos, posts can reveal where you live.', 'In', ['In', 'On', 'With', 'By'], 'grammar', 'linking phrase'),
            ('bullet', 'If someone makes you feel uncomfortable, (5) ______ it to a teacher or parent.', 'report', ['report', 'reporting', 'reported', 'reports'], 'grammar', 'imperative'),
            ('text', 'Remember: what goes online can (6) ______ there forever.', 'stay', ['stay', 'keep', 'hold', 'last out'], 'vocabulary', 'word choice'),
        ],
        'footer': 'More tips: www.example.com/safe',
    },
}

READ = {
    'r1': ('Learning Beyond the Classroom', [
        'In many countries, including Vietnam, learning is no longer limited to the four walls of a classroom. Online platforms, educational videos and digital libraries now allow students to study at any time and from almost anywhere. For teenagers who live far from big cities, this change has opened doors that were firmly closed only a decade ago. A student in a mountain village can now attend a live lesson given by a teacher hundreds of kilometres away.',
        'However, the shift has not been entirely smooth. Students need a stable internet connection and a suitable device, and __they__ also need the self-discipline to study without a teacher watching over them. Surveys show that many learners start online courses with enthusiasm but stop after a few weeks because they feel lonely or lose motivation.',
        'Teachers have responded by combining online and face-to-face lessons. In this so-called blended model, students watch short videos at home and use class time for discussion and practical tasks. __Supporters claim that this approach makes lessons more active and gives shy students more chances to speak.__',
        'Experts believe that the most important skill for the future is not memorising facts but knowing how to find, evaluate and use information. Schools that teach students to learn independently are therefore preparing them for a world in which jobs and technologies change rapidly. Learning, in short, has become a lifelong journey rather than a stage that ends at graduation.',
    ]),
    'r2': ('Why Cities Need Trees', [
        'As cities grow taller and denser, urban planners are paying closer attention to something surprisingly simple: trees. [I] Research from several Asian cities shows that streets lined with trees can be up to five degrees cooler on hot afternoons than streets without them. [II] This difference matters more each year as heatwaves become longer and more frequent. [III] Planners also point out that cooler streets encourage people to spend more time outdoors. [IV]',
        'Trees also improve air quality by trapping dust and absorbing some pollutants. In addition, people who live near green spaces report lower levels of stress and tend to walk more, which benefits their health. For these reasons, many city governments now set targets for the number of trees that must be planted each year.',
        'Yet planting trees is only the first step. Young trees need water, protection and space for their roots, and __they__ often die when they are squeezed between buildings and pavements. Some cities have learned this lesson the hard way, losing thousands of newly planted trees within a few years.',
        'The most successful programmes involve local residents, who adopt a tree, water it during dry months and report damage. __When people feel responsible for the trees outside their homes, the trees are far more likely to survive.__ Greener cities, it seems, depend as much on communities as on budgets. Even a single street can make a difference when neighbours work together.',
    ]),
    'p5': ('The Return of the Bicycle', [
        'Not long ago, the bicycle seemed old-fashioned in many fast-growing cities. Motorbikes and cars were faster, and owning one was often seen as a sign of success. Families saved for years to buy their first motorbike, and bicycles were left in the corner of the yard. Today, however, more and more young people are choosing to cycle again, especially for short trips to school, to the market or to work.',
        'There are several reasons for this change. Cycling is cheap, it does not cause air pollution, and it helps people stay fit without paying for a gym. Bike-sharing schemes have also made it easy to __borrow__ a bicycle for a few minutes without buying one. Users simply scan a code with their phone, ride to their destination and leave the bicycle at the nearest station.',
        'Some challenges remain. Many roads still lack safe cycle lanes, so cyclists often have to share the road with heavy traffic. Summer heat and sudden rain can also make cycling tiring or uncomfortable. Even so, as cities build better infrastructure and more people care about their health and the environment, the humble bicycle may play an important role in the future of urban transport.',
    ]),
}

R_QS = {
    'r1': [
        ('Which of the following could be the best title for the passage?', 'Learning Beyond the Classroom', ['Learning Beyond the Classroom', 'The End of Traditional Schools', 'How to Buy a Good Laptop', 'Teachers Who Work Online'], 'main idea', 'Learning, in short, has become a lifelong journey rather than a stage that ends at graduation.'),
        ('According to paragraph 1, online learning has especially helped ______.', 'teenagers living far from big cities', ['teenagers living far from big cities', 'teachers in large schools', 'students who dislike videos', 'parents who work from home'], 'detail', 'For teenagers who live far from big cities, this change has opened doors that were firmly closed only a decade ago. A student in a mountain village can now attend a live lesson given by a teacher hundreds of kilometres away.'),
        ('Which of the following is NOT mentioned as something students need for online learning?', 'a private tutor', ['a private tutor', 'a stable internet connection', 'a suitable device', 'self-discipline'], 'not mentioned', 'Students need a stable internet connection and a suitable device, and they also need the self-discipline to study.'),
        ('The word __they__ in paragraph 2 refers to ______.', 'students', ['students', 'devices', 'teachers', 'surveys'], 'reference', 'Students need a stable internet connection and a suitable device, and they also need the self-discipline to study.'),
        ('Why do many learners stop online courses, according to paragraph 2?', 'They feel lonely or lose motivation.', ['They feel lonely or lose motivation.', 'The courses are too expensive.', 'Their teachers stop the videos.', 'They have already finished school.'], 'detail', 'many learners start online courses with enthusiasm but stop after a few weeks because they feel lonely or lose motivation.'),
        ('Which of the following best paraphrases the underlined sentence in paragraph 3?', 'Supporters say the method makes classes more active and helps quiet students talk more.', ['Supporters say the method makes classes more active and helps quiet students talk more.', 'Supporters admit that shy students prefer lessons without discussion.', 'Supporters claim that active lessons are only suitable for confident students.', 'Supporters believe shy students should study only at home.'], 'paraphrase', 'Supporters claim that this approach makes lessons more active and gives shy students more chances to speak.'),
        ('The word "blended" in paragraph 3 is closest in meaning to ______.', 'combined', ['combined', 'separated', 'shortened', 'cancelled'], 'synonym', 'Teachers have responded by combining online and face-to-face lessons. In this so-called blended model'),
        ('The word "rapidly" in paragraph 4 is OPPOSITE in meaning to ______.', 'slowly', ['slowly', 'quickly', 'suddenly', 'widely'], 'antonym', 'a world in which jobs and technologies change rapidly.'),
        ('Which of the following can be inferred from the passage?', 'Knowing how to learn will matter more than memorising facts.', ['Knowing how to learn will matter more than memorising facts.', 'Online learning will completely replace schools soon.', 'Teachers are no longer necessary in blended lessons.', 'Students in big cities do not use online platforms.'], 'inference', 'the most important skill for the future is not memorising facts but knowing how to find, evaluate and use information.'),
        ('In which paragraph does the writer mention a combination of online and face-to-face teaching?', 'Paragraph 3', ['Paragraph 3', 'Paragraph 1', 'Paragraph 2', 'Paragraph 4'], 'paragraph', 'Teachers have responded by combining online and face-to-face lessons.'),
    ],
    'r2': [
        ('Where in paragraph 1 does the following sentence best fit? "As a result, families who live on these streets spend less on air conditioning."', '[III]', ['[I]', '[II]', '[III]', '[IV]'], 'insertion', 'streets lined with trees can be up to five degrees cooler on hot afternoons than streets without them.'),
        ('The word __they__ in paragraph 3 refers to ______.', 'young trees', ['young trees', 'city governments', 'pavements', 'residents'], 'reference', 'Young trees need water, protection and space for their roots, and they often die'),
        ('The phrase "the hard way" in paragraph 3 is closest in meaning to ______.', 'through painful experience', ['through painful experience', 'by working very hard', 'in a difficult school', 'with expensive tools'], 'vocabulary', 'Some cities have learned this lesson the hard way, losing thousands of newly planted trees within a few years.'),
        ('Which of the following best paraphrases the underlined sentence in paragraph 4?', 'Trees survive better when local people feel they are responsible for them.', ['Trees survive better when local people feel they are responsible for them.', 'People should not be allowed to touch trees near their homes.', 'Trees near homes are more likely to be damaged by residents.', 'Only trees planted by the government can survive.'], 'paraphrase', 'When people feel responsible for the trees outside their homes, the trees are far more likely to survive.'),
        ('What can be inferred about streets without trees?', 'They are likely to be hotter in summer.', ['They are likely to be hotter in summer.', 'They have cleaner air than other streets.', 'They are usually in small towns.', 'They are preferred by most walkers.'], 'inference', 'streets lined with trees can be up to five degrees cooler on hot afternoons than streets without them.'),
        ('What does paragraph 3 suggest about tree-planting programmes?', 'Planting alone does not guarantee that trees will survive.', ['Planting alone does not guarantee that trees will survive.', 'Most trees die because of heavy rain.', 'Cities should stop planting young trees.', 'Pavements help roots grow faster.'], 'relation', 'Yet planting trees is only the first step.'),
        ("What is the writer's main purpose in the passage?", 'To explain why trees matter in cities and what helps them survive', ['To explain why trees matter in cities and what helps them survive', 'To criticise city governments for planting too many trees', 'To describe the history of a famous park', 'To advertise a new tree-planting company'], 'purpose', 'Greener cities, it seems, depend as much on communities as on budgets.'),
        ('Which of the following best summarises the passage?', 'Urban trees bring many benefits, but they survive best with community care.', ['Urban trees bring many benefits, but they survive best with community care.', 'Trees cool cities by exactly five degrees in all seasons.', 'Building more pavements is the key to greener cities.', 'Residents usually damage the trees outside their homes.'], 'summary', 'The most successful programmes involve local residents'),
    ],
    'p5': [
        ('Which of the following could be the best title for the passage?', 'The Return of the Bicycle', ['The Return of the Bicycle', 'Why Motorbikes Are Faster', 'A History of Car Factories', 'Summer Weather in Cities'], 'main idea', 'more and more young people are choosing to cycle again'),
        ('According to the passage, cycling is popular again because it is ______.', 'cheap and healthy', ['cheap and healthy', 'faster than motorbikes', 'a sign of success', 'easy in summer heat'], 'detail', 'Cycling is cheap, it does not cause air pollution, and it helps people stay fit.'),
        ('The word __borrow__ in paragraph 2 is closest in meaning to ______.', 'use for a short time', ['use for a short time', 'buy cheaply', 'repair quickly', 'sell to others'], 'vocabulary', 'Bike-sharing schemes have also made it easy to borrow a bicycle for a few minutes without buying one.'),
        ('The word "it" in paragraph 2 ("it helps people stay fit") refers to ______.', 'cycling', ['cycling', 'air pollution', 'a motorbike', 'the city'], 'reference', 'Cycling is cheap, it does not cause air pollution, and it helps people stay fit.'),
        ('What can be inferred from the last paragraph?', 'Better cycle lanes could encourage more people to cycle.', ['Better cycle lanes could encourage more people to cycle.', 'Cities will ban motorbikes next year.', 'Cycling is impossible in summer.', 'Bike-sharing schemes are too expensive.'], 'inference', 'as cities build better infrastructure, the humble bicycle may play an important role'),
    ],
}

ORDER = [
    ('dialogue3', '', [('a', 'Lan: Thanks! I practised every evening for a month.'), ('b', 'Minh: Your presentation today was excellent, Lan.'), ('c', 'Minh: That really shows. Well done!')], '', 'b – a – c'),
    ('dialogue5', '', [('a', 'Tom: Great. Shall we meet at the bus stop at eight?'), ('b', 'Anna: Are you free this Sunday? The science museum has a new robot exhibition.'), ('c', 'Anna: Perfect. I will bring some snacks for the trip.'), ('d', 'Tom: Yes, I am. That sounds really interesting!'), ('e', 'Anna: Eight is fine for me.')], '', 'b – d – a – e – c'),
    ('letter', 'Hi Minh,', [('a', 'I hope you can come and help us plant the trees.'), ('b', 'I am writing to tell you about our class project.'), ('c', 'We are going to plant trees around the school next Saturday.'), ('d', 'Please let me know by Thursday so that I can prepare the tools.'), ('e', 'The event will start at 7 am and finish before lunch.')], 'Best wishes,\nHoa', 'b – c – e – a – d'),
    ('paragraph', '', [('a', 'As a result, many students now use them to check facts quickly.'), ('b', 'However, this habit can make them less careful readers.'), ('c', 'Smartphones have changed the way teenagers look for information.'), ('d', 'Teachers therefore encourage students to compare several sources.'), ('e', 'They often accept the first answer they find without questioning it.')], '', 'c – a – b – e – d'),
    ('paragraph', '', [('a', 'First, it improves memory and helps the brain process new information.'), ('b', 'Sleep is one of the most important habits for successful learning.'), ('c', 'Finally, well-rested students are usually in a better mood in class.'), ('d', 'Second, it gives the body energy to concentrate the next day.'), ('e', 'For these reasons, students should try to sleep at least eight hours.')], '', 'b – a – d – c – e'),
]

VI_EX = 'Phương án đúng phù hợp với ngữ cảnh: {why}. Đây là kiến thức thường gặp trong đề tốt nghiệp THPT.'
VI_WRONG = 'Không phù hợp về nghĩa hoặc cấu trúc trong câu này.'


def mk_q(opts, key_text, extra=None, diff=0, letter_index=None):
    opts = list(opts)
    if letter_index is not None:
        key = opts.pop(opts.index(key_text))
        opts.insert(letter_index, key)
    k = LET[opts.index(key_text)]
    q = {'options': {LET[i]: o for i, o in enumerate(opts)}, 'correct': k, 'difficulty': ['basic', 'understanding', 'application'][diff % 3],
         'explanation_vi': VI_EX.format(why='"' + key_text + '"'), 'wrong_reason_vi': {x: VI_WRONG for x in LET if x != k},
         'notes_vi': 'Ghi nhớ: "' + key_text + '".'}
    q.update(extra or {})
    return q


def cloze(n, variant=0):
    parts, qs = [], []
    for i in range(n):
        text, key, opts, skill, focus = CLOZE_SENT[i % len(CLOZE_SENT)]
        parts.append(text + '(%d) ______ ' % (i + 1))
        qs.append(mk_q(opts, key, {'blank': i + 1, 'skill': skill, 'focus': focus}, i, letter_index=(i + variant) % 4))
    passage = ''.join(parts) + CLOZE_TAIL
    return {'title': 'A Garden That Brings People Together', 'passage': passage, 'questions': qs}


def poster(kind, n, variant=0):
    P = POSTER['notice' if kind == 'notice' else 'leaflet']
    blocks, qs, k = [], [], 0
    for b in P['blocks']:
        if len(b) == 2:
            blocks.append({'type': b[0], 'text': b[1]})
            continue
        t, text, key, opts, skill, focus = b
        if k < n:
            k += 1
            qs.append(mk_q(opts, key, {'blank': k, 'skill': skill, 'focus': focus}, k, letter_index=(k + variant) % 4))
            blocks.append({'type': t, 'text': text})
        else:
            blocks.append({'type': t, 'text': re.sub(r'\(\d\) _+', key, text)})
    return {'kind': P['kind'], 'title': P['title'], 'subtitle': P['subtitle'], 'blocks': blocks, 'footer': P['footer'], 'questions': qs}


def reading(mix, n, variant=0):
    title, paras = READ[mix]
    src = R_QS[mix]
    qs = []
    for i in range(n):
        prompt, key, opts, focus, evi = src[i % len(src)]
        li = None if focus == 'insertion' else (i + variant) % 4
        qs.append(mk_q(opts, key, {'prompt_en': prompt, 'skill': 'reading', 'focus': focus, 'evidence_en': evi}, i, letter_index=li))
    return {'title': title, 'paragraphs': paras, 'questions': qs}


def ordering(n, variant=0):
    qs = []
    for i in range(n):
        typ, intro, items, outro, right = ORDER[i % len(ORDER)]
        keys = [k for k, _ in items]
        rk = right.replace(' ', '').split('–')
        alts = [rk, rk[::-1], keys[1:] + keys[:1], keys[2:] + keys[:2], keys[::-1]]
        seen, opts = [], []
        for a in alts:
            s = ' – '.join(a)
            if s not in seen and len(opts) < 4:
                seen.append(s); opts.append(s)
        j = 0
        while len(opts) < 4:
            p = keys[j:] + keys[:j]; s = ' – '.join(p[::-1])
            if s not in seen:
                seen.append(s); opts.append(s)
            j += 1
        q = mk_q(opts, ' – '.join(rk), {'type': typ, 'intro': intro, 'outro': outro, 'items': [{'key': k, 'text': t} for k, t in items], 'skill': 'writing', 'focus': 'coherence'}, i, letter_index=(i + variant) % 4)
        q['explanation_vi'] = 'Thứ tự hợp lý: mở đầu, phát triển ý bằng từ nối và đại từ thay thế, rồi kết thúc tự nhiên.'
        qs.append(q)
    return {'questions': qs}


def unit(kind, n, mix='', variant=0):
    if kind == 'cloze':
        return cloze(n, variant)
    if kind in ('notice', 'leaflet'):
        return poster(kind, n, variant)
    if kind == 'reading':
        return reading(mix or ('r1' if n >= 10 else 'r2' if n == 8 else 'p5'), n, variant)
    return ordering(n, variant)


def spec(s):
    p = (s.split(':') + ['', '0'])[:4]
    return unit(p[0], int(p[1]), p[2], int(p[3] or 0))


if __name__ == '__main__':
    print(json.dumps({s: spec(s) for s in sys.argv[1:]}, ensure_ascii=False))

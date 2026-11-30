from __future__ import annotations

import difflib
import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Pattern:
    id: str
    label: str
    error_type: str
    keywords: tuple
    example_wrong: str
    example_right: str


_P = Pattern
PATTERNS = (
    _P('3sg_s', 'third person -s', 'grammar', ('third person', '3rd person', 'he/she/it', 'he she it', 'subject-verb agreement',
       'subject verb agreement', 'verb -s', 'verb+s', 'singular verb', 'third-person'), 'She go to work.', 'She goes to work.'),
    _P('past_irregular', 'past simple: irregular verbs', 'tense', ('irregular',), 'Yesterday I go home.', 'Yesterday I went home.'),
    _P('past_regular_ed', 'past simple: -ed endings', 'tense', ('-ed ending', 'ed ending', 'regular past', 'regular verb', 'past -ed', 'add -ed'),
       'Yesterday I watch TV.', 'Yesterday I watched TV.'),
    _P('past_tense_missing', 'past tense for finished past actions', 'tense', ('past tense', 'past simple', 'present instead of past',
       'tense for past', 'use the past'), 'Last year I live in Hue.', 'Last year I lived in Hue.'),
    _P('present_perfect', 'present perfect vs past simple', 'tense', ('present perfect', 'have been', 'have done', 'since/for'),
       'I live here since 2020.', "I've lived here since 2020."),
    _P('continuous_misuse', 'continuous tenses (stative verbs, habits)', 'tense', ('continuous tense', 'present continuous', 'progressive tense',
       'stative verb', 'stative'),
       'I am knowing him.', 'I know him.'),
    _P('future_forms', 'future: will / going to', 'tense', ('future tense', 'future form', 'will/going to', 'will vs going to'), 'Tomorrow I go to Da Nang.', "Tomorrow I'm going to Da Nang."),
    _P('be_omission', 'missing "be" (She is beautiful)', 'grammar', ('missing be', 'omitted be', 'be omission', 'missing is', 'missing are',
       'missing am', 'copula', 'without be'), 'She very beautiful.', 'She is very beautiful.'),
    _P('be_plus_verb', 'be + verb (am agree -> agree)', 'vietnamese_interference', ('am agree', 'is agree', 'be + verb', 'be plus verb',
       'am + verb', 'unnecessary be', 'extra be', 'agree is a verb', 'be before a verb'), 'I am agree with you.', 'I agree with you.'),
    _P('plural_s', 'plural nouns (-s)', 'grammar', ('plural', 'countable noun'), 'I have two book.', 'I have two books.'),
    _P('uncountable', 'uncountable nouns (information, advice)', 'grammar', ('uncountable', 'informations', 'advices', 'furnitures',
       'homeworks'), 'He gave me many advices.', 'He gave me a lot of advice.'),
    _P('article_a_an', 'articles: a vs an', 'article', ('a/an', 'a or an', 'a vs an', 'an vs a', 'a versus an'), 'She is a engineer.', 'She is an engineer.'),
    _P('article_the', 'article "the"', 'article', ('definite article', 'article the', 'the article', 'missing the', 'extra the',
       'zero article', 'unnecessary the', '"the"'), 'I like the music.', 'I like music.'),
    _P('article_missing', 'missing article (a/an/the)', 'article', ('missing article', 'article missing', 'no article', 'articles',
       'article'), 'I am teacher.', 'I am a teacher.'),
    _P('question_form', 'question form (do/does, word order)', 'sentence_structure', ('question form', 'question formation', 'do/does',
       'question word order', 'auxiliary in questions'), 'Where you live?', 'Where do you live?'),
    _P('negative_form', "negatives (don't / doesn't)", 'sentence_structure', ('negative form', 'negative sentence', 'negation', 'not like',
       "don't/doesn't"), 'I not like it.', "I don't like it."),
    _P('subject_missing', 'missing subject (It is hot)', 'vietnamese_interference', ('missing subject', 'subject omission', 'dummy it',
       'no subject', 'omitted subject'), 'Is very hot today.', 'It is very hot today.'),
    _P('double_subject', 'repeated subject (My mother she...)', 'sentence_structure', ('double subject', 'repeated subject'),
       'My mother she is a nurse.', 'My mother is a nurse.'),
    _P('there_is_have', 'there is/are (not "have") for existence', 'vietnamese_interference', ('there is', 'there are', 'there is/are',
       'have for exist', 'existential'), 'In my room have a bed.', 'There is a bed in my room.'),
    _P('adjective_noun_order', 'adjective before the noun', 'word_order', ('adjective order', 'noun adjective', 'adjective after noun',
       'adjective position', 'noun-adjective'), 'I live in a house big.', 'I live in a big house.'),
    _P('very_like', 'really like (not very like)', 'vietnamese_interference', ('very like', 'really like', 'very love', 'very + verb',
       'very want'), 'I very like it.', 'I really like it.'),
    _P('adverb_position', 'adverb position (like it very much)', 'word_order', ('adverb position', 'adverb placement', 'very much position',
       'frequency adverb', 'position of adverb'), 'I like very much it.', 'I like it very much.'),
    _P('gerund_infinitive', 'verb patterns: -ing or to + verb', 'grammar', ('gerund', 'infinitive', 'verb pattern', '-ing form', 'enjoy doing'),
       'I enjoy to swim.', 'I enjoy swimming.'),
    _P('ed_ing_adjectives', '-ed / -ing adjectives (bored / boring)', 'word_choice', ('bored/boring', '-ed/-ing', 'ed/ing', 'interested/interesting',
       'excited/exciting', 'participle adjective'), 'The film was very bored.', 'The film was very boring.'),
    _P('comparatives', 'comparatives and superlatives', 'grammar', ('comparative', 'superlative', 'more cheaper', 'most best'),
       'This phone is more cheaper.', 'This phone is cheaper.'),
    _P('conjunction_pairs', 'although/because without but/so', 'vietnamese_interference', ('although but', 'although...but', 'because so',
       'because...so', 'though but', 'double conjunction'), 'Although it rained, but we went out.', 'Although it rained, we went out.'),
    _P('conditionals', 'conditionals (if-clauses)', 'grammar', ('conditional', 'if clause', 'if-clause'), 'If I will have time, I call you.',
       "If I have time, I'll call you."),
    _P('pronoun_gender', 'he / she, his / her', 'grammar', ('he/she', 'pronoun gender', 'gender pronoun', 'his/her', 'him/her'),
       'My sister is a doctor. He works at night.', 'My sister is a doctor. She works at night.'),
    _P('pronoun_case', 'subject and object pronouns (I / me)', 'grammar', ('object pronoun', 'subject pronoun', 'pronoun case', 'me/i', 'i/me'),
       'My friend and me went out.', 'My friend and I went out.'),
    _P('possessive_s', "possessive 's", 'grammar', ("possessive 's", 'possessive s', 'possessive'), 'the house of my mother', "my mother's house"),
    _P('modal_verb_form', 'modal verb + base form (can swim)', 'grammar', ('modal', 'can to', 'must to', 'should to'), 'I can to swim.', 'I can swim.'),
    _P('relative_clause', 'relative clauses (who / which / that)', 'sentence_structure', ('relative clause', 'relative pronoun', 'who/which', 'which/that'),
       'The man which lives here is kind.', 'The man who lives here is kind.'),
    _P('sentence_fragment', 'incomplete or run-on sentences', 'sentence_structure', ('fragment', 'run-on', 'incomplete sentence', 'comma splice'),
       'Because I was tired.', 'I went home early because I was tired.'),
    _P('prep_time', 'prepositions of time (in / on / at)', 'preposition', ('preposition of time', 'prepositions of time', 'time preposition'),
       'I was born on 1998.', 'I was born in 1998.'),
    _P('prep_place', 'prepositions of place and movement', 'preposition', ('preposition of place', 'prepositions of place', 'go to home',
       'arrive to', 'preposition of movement', 'place preposition'), 'I go to home.', 'I go home.'),
    _P('prep_extra', 'unnecessary preposition (discuss about)', 'preposition', ('discuss about', 'unnecessary preposition', 'extra preposition',
       'enter into', 'marry with', 'married with', 'contact with', 'mention about'), "Let's discuss about it.", "Let's discuss it."),
    _P('prep_missing', 'missing preposition (listen to)', 'preposition', ('listen to', 'listen music', 'missing preposition', 'wait for', 'look at',
       'depend on'), 'I listen music every day.', 'I listen to music every day.'),
    _P('preposition_general', 'prepositions', 'preposition', ('preposition', 'prepositions'), 'I am good in English.', 'I am good at English.'),
    _P('make_do', 'make vs do', 'collocation', ('make/do', 'make vs do', 'do a mistake', 'make homework', 'make a mistake', 'do homework'),
       'I did a mistake.', 'I made a mistake.'),
    _P('say_tell_speak', 'say / tell / speak / talk', 'word_choice', ('say/tell', 'say vs tell', 'speak/talk', 'tell me', 'say me'),
       'He said me the truth.', 'He told me the truth.'),
    _P('see_look_watch', 'see / look / watch, hear / listen', 'word_choice', ('see/look', 'look/watch', 'see/watch', 'hear/listen', 'look vs watch'),
       'I see TV every night.', 'I watch TV every night.'),
    _P('learn_study_teach', 'learn / study / teach', 'word_choice', ('learn/study', 'learn vs study', 'teach/learn', 'learn/teach'),
       'She learns me English.', 'She teaches me English.'),
    _P('borrow_lend', 'borrow / lend', 'word_choice', ('borrow/lend', 'borrow vs lend', 'lend/borrow'), 'Can you borrow me a pen?', 'Can you lend me a pen?'),
    _P('open_turn_on', 'turn on / off (not open / close the light)', 'vietnamese_interference', ('open the light', 'close the light', 'turn on',
       'turn off', 'open the tv', 'open the air', 'close the tv'), 'Please open the light.', 'Please turn on the light.'),
    _P('play_hang_out', 'hang out (not "play") with friends', 'vietnamese_interference', ('play with friends', 'hang out', 'go out with friends'),
       'I play with my friends at the weekend.', 'I hang out with my friends at the weekend.'),
    _P('verb_collocations', 'verb collocations (take a photo, catch a cold)', 'collocation', ('take a photo', 'take a shower', 'verb collocation',
       'collocation'), 'I made a photo.', 'I took a photo.'),
    _P('fun_funny', 'fun / funny and other confusable words', 'word_choice', ('fun/funny', 'fun vs funny', 'confusable', 'false friend'),
       'The party was very funny.', 'The party was a lot of fun.'),
    _P('word_choice_general', 'word choice', 'word_choice', ('word choice', 'wrong word', 'vocabulary choice', 'word-choice'), '', ''),
    _P('unnatural_phrasing', 'unnatural or literal phrasing', 'unnatural_expression', ('unnatural', 'literal', 'direct translation', 'more natural',
       'awkward', 'not idiomatic'), '', ''),
    _P('pron_final_consonants', 'pronunciation: final consonants', 'pronunciation', ('final consonant', 'ending sound', 'final sound',
       'dropped final', 'final /t/', 'final /s/', 'final /k/', 'final /d/'), 'mar(ket) without the final /t/', 'market with a clear final /t/'),
    _P('pron_clusters', 'pronunciation: consonant clusters', 'pronunciation', ('consonant cluster', 'cluster'), '', ''),
    _P('pron_th', 'pronunciation: th sounds', 'pronunciation', ('th sound', '/θ/', '/ð/', 'think/sink', 'th-sound'), '', ''),
    _P('pron_s_sh_z', 'pronunciation: /s/, /ʃ/ and /z/', 'pronunciation', ('/ʃ/', 'sh sound', 's/sh', '/z/ sound'), '', ''),
    _P('pron_endings', 'pronunciation of -ed and -s endings', 'pronunciation', ('-ed pronunciation', '-s pronunciation', 'plural ending',
       'ending pronunciation'), '', ''),
    _P('pron_vowels', 'pronunciation: vowel sounds', 'pronunciation', ('vowel', 'ship/sheep', 'minimal pair'), '', ''),
    _P('pron_consonants', 'pronunciation: consonant sounds', 'pronunciation', ('consonant sound',), '', ''),
    _P('word_stress', 'word stress', 'word_stress', ('word stress', 'syllable stress'), '', ''),
    _P('sentence_stress', 'sentence stress and rhythm', 'sentence_stress', ('sentence stress', 'rhythm', 'intonation', 'linking',
       'connected speech'), '', ''),
    _P('pron_general', 'pronunciation: other', 'pronunciation', ('pronunciation',), '', ''),
    _P('listening_detail', 'listening: missed key details', 'listening_comprehension', ('listening comprehension', 'misheard',
       'misunderstood the question', 'did not catch'), '', ''),
)

BY_ID = {p.id: p for p in PATTERNS}
BY_LABEL = {p.label.lower(): p for p in PATTERNS}
GENERIC = {'article_missing', 'preposition_general', 'word_choice_general', 'unnatural_phrasing', 'pron_general', 'past_tense_missing',
           'verb_collocations'}
PRON_TYPE_IDS = {
    'final_consonant': 'pron_final_consonants', 'consonant_cluster': 'pron_clusters', 'vowel': 'pron_vowels',
    'consonant': 'pron_consonants', 'word_stress': 'word_stress', 'sentence_stress': 'sentence_stress',
    'intonation': 'sentence_stress', 'connected_speech': 'sentence_stress', 'other': 'pron_general',
}

IRREGULAR_PAST = {
    'be': {'was', 'were'}, 'become': {'became'}, 'begin': {'began'}, 'break': {'broke'}, 'bring': {'brought'}, 'build': {'built'},
    'buy': {'bought'}, 'catch': {'caught'}, 'choose': {'chose'}, 'come': {'came'}, 'cost': {'cost'}, 'cut': {'cut'}, 'do': {'did'},
    'draw': {'drew'}, 'drink': {'drank'}, 'drive': {'drove'}, 'eat': {'ate'}, 'fall': {'fell'}, 'feel': {'felt'}, 'fight': {'fought'},
    'find': {'found'}, 'fly': {'flew'}, 'forget': {'forgot'}, 'get': {'got'}, 'give': {'gave'}, 'go': {'went'}, 'grow': {'grew'},
    'have': {'had'}, 'hear': {'heard'}, 'hide': {'hid'}, 'hit': {'hit'}, 'hold': {'held'}, 'hurt': {'hurt'}, 'keep': {'kept'},
    'know': {'knew'}, 'leave': {'left'}, 'lend': {'lent'}, 'let': {'let'}, 'lose': {'lost'}, 'make': {'made'}, 'mean': {'meant'},
    'meet': {'met'}, 'pay': {'paid'}, 'put': {'put'}, 'read': {'read'}, 'ride': {'rode'}, 'ring': {'rang'}, 'rise': {'rose'},
    'run': {'ran'}, 'say': {'said'}, 'see': {'saw'}, 'sell': {'sold'}, 'send': {'sent'}, 'set': {'set'}, 'shoot': {'shot'},
    'show': {'showed'}, 'shut': {'shut'}, 'sing': {'sang'}, 'sit': {'sat'}, 'sleep': {'slept'}, 'speak': {'spoke'}, 'spend': {'spent'},
    'stand': {'stood'}, 'steal': {'stole'}, 'swim': {'swam'}, 'take': {'took'}, 'teach': {'taught'}, 'tell': {'told'},
    'think': {'thought'}, 'throw': {'threw'}, 'understand': {'understood'}, 'wake': {'woke'}, 'wear': {'wore'}, 'win': {'won'},
    'write': {'wrote'}, 'lie': {'lay'}, 'light': {'lit'}, 'feed': {'fed'}, 'bite': {'bit'}, 'blow': {'blew'}, 'dig': {'dug'},
    'hang': {'hung'}, 'lead': {'led'}, 'shake': {'shook'}, 'shine': {'shone'}, 'sink': {'sank'}, 'spin': {'spun'},
    'stick': {'stuck'}, 'sting': {'stung'}, 'strike': {'struck'}, 'swear': {'swore'}, 'tear': {'tore'},
}
PAST_TO_BASE = {past: base for base, pasts in IRREGULAR_PAST.items() for past in pasts if past != base}
COMMON_VERBS = set(IRREGULAR_PAST) | {
    'like', 'love', 'want', 'need', 'work', 'live', 'play', 'watch', 'study', 'learn', 'cook', 'clean', 'walk', 'talk', 'listen',
    'look', 'help', 'start', 'finish', 'try', 'use', 'call', 'ask', 'answer', 'open', 'close', 'visit', 'travel', 'enjoy', 'hate',
    'prefer', 'wash', 'stay', 'move', 'change', 'wait', 'hope', 'plan', 'decide', 'agree', 'remember', 'cry', 'carry', 'worry',
    'miss', 'fix', 'kiss', 'pass', 'teach', 'reach', 'push', 'touch', 'relax', 'dance', 'drive', 'smile', 'laugh', 'feel', 'seem',
    'happen', 'belong', 'contain', 'depend', 'exist', 'explain', 'follow', 'improve', 'include', 'offer', 'order', 'own', 'practise',
    'practice', 'rain', 'snow', 'share', 'shop', 'stop', 'support', 'turn', 'wish', 'wonder', 'jog', 'run', 'stay',
}
THIRD_SUBJECTS = {'he', 'she', 'it', 'mother', 'father', 'mom', 'mum', 'dad', 'sister', 'brother', 'friend', 'wife', 'husband',
                  'boss', 'teacher', 'son', 'daughter', 'everyone', 'everybody', 'nobody', 'somebody', 'someone', 'who', 'company'}
PLURAL_DETERMINERS = {'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'many', 'some', 'few', 'several',
                      'these', 'those', 'all', 'both', 'various', 'numerous', 'of', 'twenty', 'hundred', 'thousand', 'million', 'lots'}
PREPOSITIONS = {'in', 'on', 'at', 'to', 'for', 'with', 'about', 'of', 'from', 'by', 'into', 'onto', 'up', 'out'}
_ADJ_CONTEXT = {'am', 'is', 'are', 'was', 'were', "'m", "'s", "'re", 'very', 'so', 'too', 'really', 'feel', 'felt', 'get', 'got',
                'become', 'became', 'be', 'been', 'look', 'looked', 'seem', 'seemed'}
TIME_WORDS = {'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'morning', 'afternoon', 'evening',
              'night', 'weekend', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
              'november', 'december', 'summer', 'winter', 'spring', 'autumn', 'christmas', 'tet', 'noon', 'midnight', 'birthday'}
BE_FORMS = {'am', 'is', 'are', 'was', 'were', "'m", "'s", "'re"}
PRONOUN_GENDER = [{'he', 'she'}, {'him', 'her'}, {'his', 'her'}]
PRONOUN_CASE = [{'i', 'me'}, {'he', 'him'}, {'she', 'her'}, {'they', 'them'}, {'we', 'us'}]
_SAY = {'say', 'said', 'says', 'saying', 'speak', 'spoke', 'speaks', 'talk', 'talked', 'talks'}
_TELL = {'tell', 'told', 'tells', 'telling', 'talk', 'talks', 'speak', 'speaks', 'say', 'says'}
_PERCEIVE = {'see', 'saw', 'sees', 'seen', 'look', 'looked', 'looks', 'watch', 'watched', 'watches', 'hear', 'heard', 'hears',
             'listen', 'listened', 'listens'}
_LEARN = {'learn', 'learned', 'learnt', 'learns', 'study', 'studied', 'studies', 'teach', 'taught', 'teaches'}
WORD_PAIRS = (
    ('make_do', {'make', 'made', 'makes', 'making'}, {'do', 'did', 'does', 'doing', 'done'}),
    ('say_tell_speak', _SAY, _TELL),
    ('see_look_watch', _PERCEIVE, _PERCEIVE),
    ('learn_study_teach', _LEARN, _LEARN),
    ('borrow_lend', {'borrow', 'borrowed', 'borrows', 'lend', 'lent', 'lends'}, {'borrow', 'borrowed', 'borrows', 'lend', 'lent', 'lends'}),
    ('fun_funny', {'fun', 'funny'}, {'fun', 'funny'}),
)
_TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?|\d+")


def _tokens(text) -> list:
    return _TOKEN.findall(str(text or '').lower())


def _norm_label(text) -> str:
    return ' '.join(str(text or '').lower().replace('_', ' ').split())


def _past_regular(base: str, word: str) -> bool:
    if word in (base + 'ed', base + 'd'):
        return True
    if base.endswith('y') and word == base[:-1] + 'ied':
        return True
    return len(base) >= 3 and word == base + base[-1] + 'ed'


def _third_person(base: str, word: str) -> bool:
    if (base, word) in (('have', 'has'), ('do', 'does'), ('go', 'goes'), ('be', 'is')):
        return True
    if word in (base + 's', base + 'es'):
        return True
    return base.endswith('y') and word == base[:-1] + 'ies'


def _replace_rule(x: str, y: str, prev: str, nxt: str) -> str | None:
    if y in IRREGULAR_PAST.get(x, set()) and y != x:
        return 'past_irregular'
    if _past_regular(x, y):
        return 'ed_ing_adjectives' if prev in _ADJ_CONTEXT else 'past_regular_ed'
    if _third_person(x, y):
        if prev in PLURAL_DETERMINERS:
            return 'plural_s'
        if prev in THIRD_SUBJECTS or x in COMMON_VERBS:
            return '3sg_s'
        return 'plural_s'
    if {x, y} == {'a', 'an'}:
        return 'article_a_an'
    if x == 'very' and y in ('really', 'love'):
        return 'very_like'
    if x in PREPOSITIONS and y in PREPOSITIONS:
        return 'prep_time' if nxt in TIME_WORDS or nxt.isdigit() or prev in TIME_WORDS else 'prep_place' if nxt in (
            'home', 'school', 'work', 'the') else 'preposition_general'
    if (x.endswith('ed') and y == x[:-2] + 'ing') or (x.endswith('ing') and y == x[:-3] + 'ed'):
        return 'ed_ing_adjectives'
    for pair in PRONOUN_GENDER:
        if {x, y} == pair:
            return 'pronoun_gender'
    for pair in PRONOUN_CASE:
        if {x, y} == pair:
            return 'pronoun_case'
    for pid, left, right in WORD_PAIRS:
        if x != y and ((x in left and y in right) or (x in right and y in left)):
            return pid
    if x in ('open', 'opened', 'close', 'closed') and y in ('turn', 'turned', 'switch', 'switched'):
        return 'open_turn_on'
    return None


def _diff_rule(wrong: str, right: str) -> str | None:
    w, c = _tokens(wrong), _tokens(right)
    if not w or not c or w == c:
        return None
    ops = [op for op in difflib.SequenceMatcher(None, w, c, autojunk=False).get_opcodes() if op[0] != 'equal']
    joined_w, joined_c = ' '.join(w), ' '.join(c)
    if re.search(r'\bvery (like|love|want|enjoy|hate)\b', joined_w) and not re.search(r'\bvery (like|love|want|enjoy|hate)\b', joined_c):
        return 'very_like'
    if re.search(r'\b(am|is|are) (agree|disagree|like|love|want|go|know|think)\b', joined_w) and not re.search(
            r'\b(am|is|are) (agree|disagree|like|love|want|go|know|think)\b', joined_c):
        return 'be_plus_verb'
    if re.search(r'\bmore \w+er\b', joined_w) or re.search(r'\bmost \w+est\b', joined_w):
        return 'comparatives'
    if re.search(r'\balthough\b.*\bbut\b', joined_w) and not re.search(r'\balthough\b.*\bbut\b', joined_c):
        return 'conjunction_pairs'
    if re.search(r'\bbecause\b.*\bso\b', joined_w) and not re.search(r'\bbecause\b.*\bso\b', joined_c):
        return 'conjunction_pairs'
    if re.search(r'\b(open|close) the (light|lights|tv|fan|air|computer)\b', joined_w):
        return 'open_turn_on'
    if re.search(r'\bplay(s|ed|ing)? with (my |his |her |our |their )?friends\b', joined_w) and 'hang out' in joined_c:
        return 'play_hang_out'
    if re.search(r'\bhave\b', joined_w) and re.search(r'\bthere (is|are)\b', joined_c) and not re.search(r'\bthere (is|are)\b', joined_w):
        return 'there_is_have'
    if len(ops) != 1:
        return None
    tag, i1, i2, j1, j2 = ops[0]
    removed, added = w[i1:i2], c[j1:j2]
    prev = c[j1 - 1] if j1 > 0 else ''
    nxt = c[j2] if j2 < len(c) else ''
    if tag == 'replace' and len(removed) == 1 and len(added) == 1:
        if removed[0] == 'not' and added[0] in ("don't", "doesn't", "didn't"):
            return 'negative_form'
        return _replace_rule(removed[0], added[0], prev, nxt)
    if tag == 'insert' and len(added) == 1:
        a = added[0]
        if a in ('a', 'an'):
            return 'article_missing'
        if a == 'the':
            return 'article_the'
        if a in BE_FORMS:
            return 'be_omission'
        if a in ('do', 'does', 'did') and (j1 == 0 or prev in ('what', 'where', 'when', 'why', 'how', 'who', 'which')):
            return 'question_form'
        if a == 'it' and j1 == 0:
            return 'subject_missing'
        if a in PREPOSITIONS:
            return 'prep_missing'
    if tag == 'delete' and len(removed) == 1:
        r = removed[0]
        if r == 'the':
            return 'article_the'
        if r in ('am', 'is', 'are') and nxt and nxt in COMMON_VERBS:
            return 'be_plus_verb'
        if r == 'to' and i1 > 0 and w[i1 - 1] in ('can', 'could', 'must', 'should', 'will', 'would', 'may', 'might'):
            return 'modal_verb_form'
        if r == 'to' and nxt in ('home', 'here', 'there', 'abroad', 'downtown', 'overseas'):
            return 'prep_place'
        if r in PREPOSITIONS:
            return 'prep_extra'
        if r in ('she', 'he', 'they', 'it') and i1 > 0:
            return 'double_subject'
    if tag == 'replace' and removed == ['not'] and added and added[0] in ("don't", "doesn't", "didn't", 'do', 'does', 'did'):
        return 'negative_form'
    if tag == 'replace' and len(removed) == 2 and removed[0] == 'not' and added and added[0] in ("don't", "doesn't", "didn't"):
        return 'negative_form'
    return None


def _keyword_rule(label: str) -> str | None:
    norm = _norm_label(label)
    text = f' {norm} '
    best, best_len, generic, generic_len = None, 0, None, 0
    for p in PATTERNS:
        for kw in p.keywords:
            k = kw.lower()
            hit = (f' {k} ' in text) if re.fullmatch(r"[a-z ]+", k) else (k in text)
            if not hit:
                continue
            if p.id in GENERIC:
                if len(k) > generic_len:
                    generic, generic_len = p.id, len(k)
            elif len(k) > best_len:
                best, best_len = p.id, len(k)
    if best:
        return best
    if generic and len(norm) <= generic_len + 3:
        return generic
    return None


def classify(label: str = '', wrong: str = '', corrected: str = '', error_type: str = '') -> str | None:
    norm = _norm_label(label)
    if norm in BY_LABEL:
        return BY_LABEL[norm].id
    if norm.replace(' ', '_') in BY_ID:
        return norm.replace(' ', '_')
    by_diff = _diff_rule(wrong, corrected)
    if by_diff:
        return by_diff
    by_kw = _keyword_rule(label)
    if by_kw:
        return by_kw
    return None


def get(pattern_id: str) -> Pattern | None:
    return BY_ID.get(str(pattern_id or ''))


def prompt_list(limit: int = 70) -> str:
    return '; '.join(p.label for p in PATTERNS[:limit])

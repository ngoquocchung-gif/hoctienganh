import json
from .common import *
from appchat.types import InlineKeyboardButton, InlineKeyboardMarkup
from system import language

router = Router()
learner.init_db()

MODE_LABELS = {
    'paragraph': 'Đoạn văn',
    'email': 'Email',
    'opinion': 'Nêu quan điểm',
    'story': 'Kể chuyện',
    'practical': 'Viết thực tế',
}


def _challenge_prompt(student, mode, recent):
    recent_text='\n'.join(f"- {x['title']}: {x['prompt_en']}" for x in recent) or '(none)'
    focus={
        'paragraph':'short structured paragraphs about everyday life, experiences or familiar topics',
        'email':'realistic personal or professional emails with appropriate tone',
        'opinion':'clear opinions with reasons, examples and a simple conclusion',
        'story':'short narratives with sequence, detail and natural connectors',
        'practical':'real-world writing such as requests, messages, reviews, plans or explanations',
    }.get(mode,'practical English writing')
    return f'''Create one genuinely new English writing challenge for a Vietnamese learner.
Level: {student['level']}
Goal: {student['goal']}
Mode: {mode}
Focus: {focus}

The learner has already seen these challenges. Do not repeat or lightly paraphrase them:
{recent_text}

Return exactly one JSON object with:
title: short title
prompt_en: clear English writing task
prompt_vi: concise Vietnamese instruction
requirements: array of 3-5 concrete requirements, including suggested length appropriate for the level
vocabulary: array of 3-6 useful words or phrases
 grammar_focus: one useful grammar focus

Make the task genuinely different. Do not merely rename people, places or dates.'''


async def _new_challenge(chat_id, mode):
    student=learner.get_student(chat_id)
    existing=learner.claim_writing_challenge(chat_id,student['level'],mode)
    if existing:return existing
    recent=learner.recent_writing_challenges(chat_id,student['level'],mode,15)
    prompt=_challenge_prompt(student,mode,recent)
    for _ in range(3):
        data=await asyncio.to_thread(ai.generate_json,prompt,75,None,4096)  # đề bài ngắn: trần 4096 token (GĐ6)
        title=str(data.get('title') or '').strip()
        prompt_en=str(data.get('prompt_en') or '').strip()
        if not title or not prompt_en:continue
        challenge=learner.create_writing_challenge(student['level'],mode,title,prompt_en,data.get('prompt_vi',''),data.get('requirements',[]),data.get('vocabulary',[]),data.get('grammar_focus',''))
        if challenge:return challenge
        prompt+='\nThe previous candidate was too similar to an existing challenge. Generate a clearly different task.'
    raise RuntimeError('No unique writing challenge generated')


def _task_text(challenge):
    requirements=challenge.get('requirements') or []
    vocabulary=challenge.get('vocabulary') or []
    text=(f"✍️ <b>LUYỆN VIẾT — {html.escape(MODE_LABELS.get(challenge.get('mode',''),challenge.get('mode','').title()))}</b>\n\n"
          f"🎯 <b>{html.escape(challenge.get('title',''))}</b>\n\n"
          f"🇬🇧 <b>Writing task</b>\n{html.escape(challenge.get('prompt_en',''))}\n\n"
          f"🇻🇳 {html.escape(challenge.get('prompt_vi') or 'Hãy viết bằng tiếng Anh.')}")
    if requirements:text+='\n\n📌 <b>Yêu cầu</b>\n'+'\n'.join(f'• {html.escape(str(x))}' for x in requirements[:6])
    if vocabulary:text+='\n\n🧠 <b>Từ/cụm từ gợi ý:</b> '+', '.join(html.escape(str(x)) for x in vocabulary[:6])
    if challenge.get('grammar_focus'):text+=f"\n\n📖 <b>Ngữ pháp:</b> {html.escape(str(challenge['grammar_focus']))}"
    text+='\n\n📝 <b>Hãy gửi bài viết bằng tin nhắn văn bản.</b>'
    return text


@router.callback_query(F.data == 'menu:writing')
async def cb_writing_menu(c: CallbackQuery):
    await c.answer()
    text='✍️ <b>LUYỆN VIẾT</b>\n\nChọn dạng bài bạn muốn luyện. Bot sẽ lưu lịch sử, tránh đề trùng và chấm bài theo trình độ của bạn.'
    markup=InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='📝 Đoạn văn',callback_data='writing:new:paragraph'),InlineKeyboardButton(text='📧 Email',callback_data='writing:new:email')],
        [InlineKeyboardButton(text='💭 Nêu quan điểm',callback_data='writing:new:opinion'),InlineKeyboardButton(text='📖 Kể chuyện',callback_data='writing:new:story')],
        [InlineKeyboardButton(text='🧾 Viết thực tế',callback_data='writing:new:practical')],
        [InlineKeyboardButton(text='📊 Thống kê',callback_data='writing:stats'),InlineKeyboardButton(text='🎯 Level',callback_data='writing:level')],
        [InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')],
    ])
    await c.message.edit_text(text,reply_markup=markup,parse_mode='HTML')


@router.callback_query(F.data.startswith('writing:new:'))
async def cb_writing_new(c: CallbackQuery):
    await c.answer()
    if not c.message:return
    mode=c.data.split(':',2)[2] or 'paragraph'
    if mode not in MODE_LABELS:mode='paragraph'
    try:
        challenge=await _new_challenge(c.message.chat.id,mode)
        aid=learner.start_writing_attempt(c.message.chat.id,challenge)
        text=_task_text(challenge)+f"\n\n🔖 <i>Phiên #{aid}</i>"
        markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text='🔄 Đề khác',callback_data=f'writing:new:{mode}'),InlineKeyboardButton(text='📊 Thống kê',callback_data='writing:stats')],
            [InlineKeyboardButton(text='✍️ Menu Luyện viết',callback_data='menu:writing'),InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')],
        ])
        await c.message.edit_text(text,reply_markup=markup,parse_mode='HTML')
    except Exception as e:
        config.logger.exception('[Writing] new challenge failed: %s',e)


@router.callback_query(F.data == 'writing:stats')
async def cb_writing_stats(c: CallbackQuery):
    await c.answer()
    s=learner.writing_stats(c.message.chat.id)
    text=(f"📊 <b>THỐNG KÊ LUYỆN VIẾT</b>\n\n📝 Lượt viết: <b>{s['attempts']}</b>\n"
          f"✅ Hoàn thành: <b>{s['completed']}</b>\n⭐ Trung bình: <b>{s['avg']:.1f}/10</b>\n🏆 Cao nhất: <b>{s['best']:.1f}/10</b>")
    if s['recent']:
        text+='\n\n🕘 <b>Gần đây</b>\n'+'\n'.join(f"• {html.escape(str(x['title']))} — {float(x['score'] or 0):.1f}/10" for x in s['recent'])
    await c.message.edit_text(text,reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🎯 Bài mới',callback_data='writing:new:paragraph')],[InlineKeyboardButton(text='◀️ Luyện viết',callback_data='menu:writing')]]),parse_mode='HTML')


@router.callback_query(F.data == 'writing:level')
async def cb_writing_level(c: CallbackQuery):
    await c.answer()
    await c.message.edit_text('🎯 <b>CHỌN LEVEL VIẾT</b>\n\nThay đổi level trong Hồ sơ & cài đặt để Writing dùng đúng trình độ hiện tại.',reply_markup=menu.level_menu(),parse_mode='HTML')


@router.message(Command('writing'))
async def writing_cmd(m: Message):
    await m.answer('✍️ <b>LUYỆN VIẾT</b>\n\nChọn dạng bài:',reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='📝 Đoạn văn',callback_data='writing:new:paragraph'),InlineKeyboardButton(text='📧 Email',callback_data='writing:new:email')],[InlineKeyboardButton(text='💭 Quan điểm',callback_data='writing:new:opinion'),InlineKeyboardButton(text='📖 Kể chuyện',callback_data='writing:new:story')],[InlineKeyboardButton(text='🧾 Viết thực tế',callback_data='writing:new:practical')],[InlineKeyboardButton(text='📊 Thống kê',callback_data='writing:stats')]]),parse_mode='HTML')


def _writing_active(m):
    # Chỉ nhận tin khi đang có bài viết dở; nếu không, để tin rơi xuống Hội thoại AI (chat.py).
    try:
        return bool(learner.get_active_writing_attempt(m.chat.id))
    except Exception:
        return False


@router.message(F.text, ~F.text.startswith('/'), _writing_active)
async def cb_writing_submission(m: Message):
    attempt=learner.get_active_writing_attempt(m.chat.id)
    if not attempt:return
    submission=(m.text or '').strip()
    if len(submission)<3:return
    if len(submission)>12000:
        await m.answer('Bài viết quá dài cho một lượt chấm. Hãy chia thành đoạn nhỏ hơn.')
        return
    student=learner.get_student(m.chat.id)
    prompt=f'''You are an expert English writing coach for a Vietnamese learner.
Level: {student['level']}
Goal: {student['goal']}
Task: {attempt['prompt_en']}

Learner submission:
{submission}

Evaluate the writing fairly for the stated level. Do not rewrite the entire text unless needed for correction. Return exactly one JSON object with:
corrected: minimally corrected version preserving the learner's meaning
natural_version: more natural version, only if useful
grammar_feedback: concise Vietnamese explanation of meaningful grammar issues
vocabulary_feedback: concise Vietnamese feedback on word choice and useful alternatives
structure_feedback: concise Vietnamese feedback on organization, cohesion and paragraph structure
style_feedback: concise Vietnamese feedback on tone/register appropriate to the task
spelling_feedback: concise Vietnamese feedback on spelling/punctuation
strengths: concise Vietnamese description of 2-3 strengths
improvements: concise Vietnamese description of 2-3 priorities
model_answer: a strong example appropriate to the learner level, not excessively advanced
next_task: one short targeted retry task based on the learner's weaknesses
score_10: overall score from 0 to 10

Be specific. Do not invent errors. Keep English examples in English and explanations in Vietnamese.'''
    try:
        result=await asyncio.to_thread(ai.generate_json,prompt,90,'newest')  # chấm bài viết: hồ sơ newest (models.json)
        saved=learner.save_writing_feedback(attempt['id'],submission,result)
        score=float(saved.get('score') or 0)
        learner.update_writing_score(m.chat.id,score)
        for cat,key in [('grammar','grammar_feedback'),('vocabulary','vocabulary_feedback'),('structure','structure_feedback'),('style','style_feedback'),('spelling','spelling_feedback')]:
            if str(result.get(key) or '').strip():
                learner.add_mistake(m.chat.id,'writing_'+cat,submission,result.get('corrected',''),result.get(key,''))
        text=(f"✍️ <b>KẾT QUẢ BÀI VIẾT</b>\n\n⭐ <b>{score:.1f}/10</b>\n\n"
              f"📝 <b>Bạn viết</b>\n{html.escape(submission)}\n\n"
              f"✏️ <b>Sửa lỗi</b>\n{html.escape(saved.get('corrected',''))}\n\n"
              f"✨ <b>Tự nhiên hơn</b>\n{html.escape(saved.get('natural_version',''))}\n\n"
              f"📖 <b>Grammar</b>\n{html.escape(saved.get('grammar_feedback',''))}\n\n"
              f"🧠 <b>Vocabulary</b>\n{html.escape(saved.get('vocabulary_feedback',''))}\n\n"
              f"🧱 <b>Structure</b>\n{html.escape(saved.get('structure_feedback',''))}\n\n"
              f"🎨 <b>Style</b>\n{html.escape(saved.get('style_feedback',''))}\n\n"
              f"🔤 <b>Spelling</b>\n{html.escape(saved.get('spelling_feedback',''))}\n\n"
              f"💪 <b>Điểm mạnh</b>\n{html.escape(saved.get('strengths',''))}\n\n"
              f"🎯 <b>Cần cải thiện</b>\n{html.escape(saved.get('improvements',''))}\n\n"
              f"📚 <b>Bài mẫu</b>\n{html.escape(saved.get('model_answer',''))}\n\n"
              f"🔁 <b>Luyện lại</b>\n{html.escape(saved.get('next_task',''))}")
        markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🎯 Bài viết mới',callback_data=f"writing:new:{attempt['mode']}"),InlineKeyboardButton(text='📊 Thống kê',callback_data='writing:stats')],[InlineKeyboardButton(text='✍️ Menu Luyện viết',callback_data='menu:writing'),InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')]])
        await m.answer(text,reply_markup=markup,parse_mode='HTML')
    except Exception as e:
        config.logger.exception('[Writing] submission failed: %s',e)
